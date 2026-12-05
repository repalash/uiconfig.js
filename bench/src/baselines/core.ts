// The part that the baseline renderers share: binding, refresh and per-view state. Each framework only draws.
// State is kept per view in the renderer, never on the config, so one config can show in several panels.
import {getOrCall} from 'ts-browser-helpers'
import {UiConfigMethods, UiConfigRendererBase, UiObjectConfig, UiRefreshListener} from 'uiconfig.js'

export type Kind = 'folder' | 'checkbox' | 'text' | 'range' | 'number' | 'select' | 'color' | 'vec' | 'monitor' | 'button'
/** A primitive picture of a value: what a control shows; compared to skip updates that change nothing */
export type Snap = string | number | boolean | number[] | undefined

export function kindOf(c: UiObjectConfig): Kind {
    switch (c.type) {
    case 'folder': case 'panel': return 'folder'
    case 'checkbox': case 'toggle': return 'checkbox'
    case 'slider': return 'range'
    case 'number': return 'number'
    case 'dropdown': return 'select'
    case 'color': return 'color'
    case 'vec': case 'vec2': case 'vec3': case 'vec4': return 'vec'
    case 'monitor': return 'monitor'
    case 'button': return 'button'
    default: return 'text'
    }
}

const AXES = ['x', 'y', 'z', 'w']
export function snapOf(kind: Kind, v: any): Snap {
    if (kind === 'color') return v?.isColor ? '#' + v.getHexString() : typeof v === 'number' ? '#' + v.toString(16).padStart(6, '0') : v
    if (kind === 'vec') return AXES.filter(a => typeof v?.[a] === 'number').map(a => v[a])
    if (kind === 'button' || kind === 'folder') return undefined
    return v
}
export const sameSnap = (a: Snap, b: Snap) => Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b

export const optionsOf = (c: UiObjectConfig) => UiConfigMethods.GetChildren(c).map(o => String(o.value ?? o.label))
export const boundsOf = (c: UiObjectConfig) => (getOrCall(c.bounds) as number[] | undefined) ?? [0, 1]

/** One drawn control or folder. `refresh` reads the config and pushes what changed into the framework. */
export interface View { config: UiObjectConfig; refresh(): void }

export class BaselineRenderer extends UiConfigRendererBase {
    private _views = new Map<UiObjectConfig, Set<View>>()
    private _queue = new Set<UiObjectConfig>()
    private _frame = 0

    constructor() { super(false, undefined, false) }

    label(c: UiObjectConfig) { return this.methods.getLabel(c) }
    children(c: UiObjectConfig) { return this.methods.getChildren(c) }
    read(c: UiObjectConfig, kind = kindOf(c)): Snap {
        if (kind === 'button' || kind === 'folder') return undefined
        return snapOf(kind, this.methods.getValue(c as any, undefined, false))
    }
    /** Writes a value from the UI to the binding: a copy of a color or vector, or the primitive */
    write(c: UiObjectConfig, kind: Kind, value: any, last = true) {
        const cur: any = this.methods.getValue(c as any, undefined, false)
        let v = value
        if (kind === 'color' && cur?.isColor) v = cur.clone().set(value)
        else if (kind === 'vec' && cur?.clone) { v = cur.clone(); (value as number[]).forEach((x, i) => v[AXES[i]] = x) }
        this.methods.setValue(c as any, v, {last})
    }
    click(c: UiObjectConfig) { this.methods.clickButton(c) }

    register(view: View) {
        let s = this._views.get(view.config)
        if (!s) { s = new Set(); this._views.set(view.config, s); this.addRefreshListener(view.config) }
        s.add(view)
    }
    unregister(view: View) {
        const s = this._views.get(view.config)
        if (!s) return
        s.delete(view)
        if (!s.size) { this._views.delete(view.config); this.removeRefreshListener(view.config) }
    }

    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener {
        return (deep = false) => { this._enqueue(config, deep); this._schedule() }
    }
    private _enqueue(c: UiObjectConfig, deep: boolean) {
        this._queue.add(c)
        if (deep && kindOf(c) === 'folder') for (const ch of this.children(c)) if (this._views.has(ch) || kindOf(ch) === 'folder') this._enqueue(ch, true)
    }
    private _schedule() {
        if (this._frame) return
        this._frame = requestAnimationFrame(() => { this._frame = 0; this.flush() })
    }
    flush() {
        const q = [...this._queue]; this._queue.clear()
        for (const c of q) this._refreshUiConfigObject(c)
    }
    protected _refreshUiConfigObject(c: UiObjectConfig) {
        const s = this._views.get(c)
        if (s) for (const v of s) v.refresh()
    }
    dispose() {
        if (this._frame) cancelAnimationFrame(this._frame)
        for (const c of this._views.keys()) this.removeRefreshListener(c)
        this._views.clear(); this._queue.clear()
    }
}

export const css = `
.ucb{font:11px/1.4 system-ui,sans-serif;color:#ddd;background:#28292e;padding:4px}
.ucb details{margin:2px 0}.ucb summary{cursor:pointer;padding:2px 4px;background:#333;border-radius:3px}
.ucb .row{display:flex;align-items:center;gap:6px;padding:1px 4px}.ucb .row>label{flex:0 0 35%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ucb .row>.v{flex:1;display:flex;gap:2px;min-width:0}.ucb input,.ucb select,.ucb button{font:inherit;min-width:0;flex:1;background:#3a3b40;color:#ddd;border:0;border-radius:2px}
`
