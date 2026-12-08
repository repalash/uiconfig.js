import {getOrCall, JSUndoManager} from 'ts-browser-helpers'
import {UiConfigRendererBase} from '../UiConfigRendererBase'
import {UiConfigMethods} from '../UiConfigMethods'
import {UiObjectConfig, UiRefreshListener} from '../types'
import {SetValueCommand} from '../undo_commands'

/** An undo step as the agent reads it: a set-value step of uiconfig, or any other command */
type Step = Partial<SetValueCommand> & {label?: string}

/** A helper of {@link UiConfigRendererAgent}, as an agent reads about it ({@link UiConfigRendererAgent.help}) */
export interface AgentHelperDoc {
    name: string
    signature: string
    description: string
}

/**
 * The helpers that an agent's scripts call, written once: {@link UiConfigRendererAgent.help} prints them, and an app
 * can put the same text in its tool descriptions.
 */
export const agentHelperDocs: AgentHelperDoc[] = [
    {name: 'outline', signature: 'outline(path?: string, depth = 1): string', description: 'The settings under a folder (all roots without a path), one per line: path · label: value (type, bounds, unit). Folders deeper than depth show only their size.'},
    {name: 'find', signature: 'find(query: string, limit = 20): string', description: 'The settings whose label or path contains every word of the query, as outline lines.'},
    {name: 'get', signature: 'get(path: string): any', description: 'The value of a setting (a copy).'},
    {name: 'set', signature: 'set(path: string, value: any) | set({[path]: value}): Promise<string[]>', description: 'Changes settings as the panel does: change handlers run, undo records it. A color takes "#rrggbb", a vector [x, y, z], a dropdown an option\'s label or value. One result line per setting.'},
    {name: 'press', signature: 'press(path: string): Promise<void>', description: 'Presses a button.'},
    {name: 'info', signature: 'info(path: string): object', description: 'All about one setting: path, label, type, value, bounds, step, unit, options, readOnly, hidden.'},
    {name: 'changes', signature: 'changes(limit = 8): string', description: 'What changed since the last seen(): each setting from → to, by the agent or the person; many changes as counts per folder and the undo steps.'},
    {name: 'seen', signature: 'seen(): void', description: 'Marks the current values as known (called at each turn): changes() then reports only what changes after.'},
    {name: 'history', signature: 'history(limit = 10): string', description: 'The last undo steps, newest last: what changed, from → to, by whom; undone steps marked.'},
    {name: 'undo', signature: 'undo(n = 1) / redo(n = 1): Promise<string[]>', description: 'Undoes or redoes steps, the person\'s and the agent\'s alike; one line per step.'},
    {name: 'help', signature: 'help(name?: string): string', description: 'This list, or one helper.'},
]

interface Node {
    path: string
    config: UiObjectConfig
}

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item'

/** A value as short text: numbers to 4 significant digits, colors as #rrggbb, vectors as [x, y, z] */
export function agentValueText(v: any): string {
    if (v === undefined) return '—'
    if (v === null) return 'null'
    if (typeof v === 'number') return Number.isFinite(v) ? String(Number(v.toPrecision(4))) : String(v)
    if (typeof v === 'string') return JSON.stringify(v.length > 80 ? v.slice(0, 80) + '…' : v)
    if (typeof v === 'boolean') return String(v)
    if (typeof v === 'function') return '(function)'
    if (typeof v.getHexString === 'function') return '#' + v.getHexString()
    if (typeof v.x === 'number' && typeof v.y === 'number') return '[' + ['x', 'y', 'z', 'w'].filter(k => typeof v[k] === 'number').map(k => agentValueText(v[k])).join(', ') + ']'
    if (v.isTexture || v.isMaterial || v.isObject3D) return `(${v.type ?? 'object'}${v.name ? ' ' + JSON.stringify(v.name) : ''})`
    try {
        const s = JSON.stringify(v)
        return s.length > 80 ? s.slice(0, 80) + '…' : s
    } catch {
        return '(object)'
    }
}

/**
 * A uiconfig renderer for an AI agent: it draws no UI, and gives the agent's scripts helpers that read and change the
 * settings as a panel does (`outline`, `find`, `get`, `set`, `press`, `history`, `undo`, …, {@link agentHelperDocs}).
 * A change goes through {@link UiConfigMethods}, so change handlers run and the undo manager records it: pass the
 * undo manager of the app (the one its panels use) so the person and the agent share one history.
 *
 * Settings are addressed by paths of label slugs, `Diamond/dispersion`. The renderer keeps no copy of the tree:
 * every call reads the live configs. Its one piece of state is what the agent last saw ({@link seen}): refreshes of
 * the configs mark them, and {@link changes} reports their values against what the agent saw.
 *
 * ```ts
 * const agent = new UiConfigRendererAgent(viewer.getPlugin(UndoManagerPlugin)?.undoManager)
 * agent.appendChild(viewer.uiConfig)
 * agent.outline()                              // the top-level folders
 * await agent.set('diamond/dispersion', 0.04)  // undoable, change handlers run
 * ```
 */
export class UiConfigRendererAgent extends UiConfigRendererBase {
    readonly roots: UiObjectConfig[] = []
    private _baseline = new Map<UiObjectConfig, string>()
    private _marked = new Set<UiObjectConfig>()
    private _agentSteps = new WeakSet<object>()
    // the undo manager's sp (the index of the last step done, -1 for none) at seen()
    private _seenSp = -1

    constructor(undoManager?: JSUndoManager | false, methods?: UiConfigMethods) {
        // no frames: the agent asks, and a change dispatches its frame events itself (see _tick)
        super(false, methods, undoManager ?? new JSUndoManager({bindHotKeys: false, limit: 1000, debug: false}))
        this._seenSp = this.undoManager?.sp ?? -1
    }

    appendChild(config?: UiObjectConfig) {
        if (config && !this.roots.includes(config)) this.roots.push(config)
    }

    removeChild(config: UiObjectConfig) {
        const i = this.roots.indexOf(config)
        if (i < 0) return
        this.roots.splice(i, 1)
        this.disposeUiConfig(config)
    }

    // ---- the tree ----

    /** Visits the configs depth first (hidden ones only with `hidden`); `visit` returns false to skip the children */
    private _walk(visit: (n: Node, depth: number) => boolean | void, hidden = false) {
        const go = (configs: UiObjectConfig[], parent: UiObjectConfig | undefined, prefix: string, depth: number) => {
            const used = new Set<string>()
            for (const c of configs) {
                if (!c) continue
                if (parent) UiConfigMethods.SetupPropertyForwarding(c, parent)
                UiConfigMethods.InitUiConfig(c)
                this.addRefreshListener(c)
                if (!hidden && getOrCall(c.hidden, c)) continue
                let seg = slug(UiConfigMethods.GetLabel(c))
                for (let i = 2; used.has(seg); i++) seg = seg.replace(/-\d+$/, '') + '-' + i
                used.add(seg)
                const path = prefix + seg
                if (visit({path, config: c}, depth) === false) continue
                if (this._isFolder(c)) go(UiConfigMethods.GetChildren(c), c, path + '/', depth + 1)
            }
        }
        go(this.roots, undefined, '', 0)
    }

    private _isFolder(c: UiObjectConfig) {
        return c.type === 'folder' || c.type === 'panel' || c.type === undefined && Array.isArray(c.children)
    }

    private _node(path: string): Node {
        const want = path.replace(/^\/+|\/+$/g, '')
        let found: Node | undefined
        this._walk((n) => {
            if (found) return false
            if (n.path === want) { found = n; return false }
            return want.startsWith(n.path + '/')
        }, true)
        if (!found) throw new Error(`no setting at "${path}": outline() or find() list the paths`)
        return found
    }

    private _read(c: UiObjectConfig) {
        return this.methods.getValue(c as UiObjectConfig<any>, undefined)
    }

    private _line(n: Node): string {
        const c = n.config, type = String(c.type ?? 'folder'), label = UiConfigMethods.GetLabel(c)
        if (this._isFolder(c)) return `${n.path}/ · ${label} (${type}, ${UiConfigMethods.GetChildren(c).length})`
        if (type === 'button') return `${n.path} · ${label} (button)`
        const value = agentValueText(this._read(c))
        this._baseline.set(c, value)
        const extra: string[] = [type]
        if (['slider', 'number'].includes(type) && c.bounds !== undefined) {
            const {min, max} = UiConfigMethods.GetBounds(c, type !== 'slider')
            extra.push(`${agentValueText(min)}…${agentValueText(max)}`)
        }
        const unit = getOrCall(c.unit, c)
        if (unit) extra.push(String(unit))
        if (type === 'dropdown') extra.push('options: ' + this._options(c).map(o => o.label).join(' | '))
        if (getOrCall(c.readOnly, c) || getOrCall(c.disabled, c)) extra.push('read-only')
        return `${n.path} · ${label}: ${value} (${extra.join(', ')})`
    }

    private _options(c: UiObjectConfig) {
        return UiConfigMethods.GetChildren(c).map(o => ({label: UiConfigMethods.GetLabel(o), value: o.value ?? UiConfigMethods.GetLabel(o)}))
    }

    // ---- the helpers ----

    outline(path = '', depth = 1): string {
        const lines: string[] = []
        if (!path) this._walk((n, d) => { lines.push('  '.repeat(d) + this._line(n)); return d < depth - 1 })
        else {
            const top = this._node(path)
            lines.push(this._line(top))
            const base = top.path.split('/').length
            this._walk((n) => {
                if (n.path === top.path) return true
                if (!n.path.startsWith(top.path + '/')) return top.path.startsWith(n.path + '/')
                const d = n.path.split('/').length - base
                lines.push('  '.repeat(d) + this._line(n))
                return d < depth
            })
        }
        return lines.join('\n') || '(nothing to show)'
    }

    find(query: string, limit = 20): string {
        const q = query.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean)
        const found: {n: Node, rank: number}[] = []
        this._walk((n) => {
            const label = UiConfigMethods.GetLabel(n.config).toLowerCase()
            if (!words.every(w => (n.path + ' ' + label).includes(w))) return
            // the label itself first, then labels that start with the query, then the rest, each in tree order
            found.push({n, rank: label === q ? 0 : label.startsWith(q) ? 1 : 2})
        })
        found.sort((a, b) => a.rank - b.rank)
        const lines = found.slice(0, limit).map(f => this._line(f.n))
        const more = found.length - lines.length
        return (lines.join('\n') || `(nothing matches "${query}")`) + (more > 0 ? `\n(and ${more} more)` : '')
    }

    get(path: string): any {
        const n = this._node(path)
        const v = this._read(n.config)
        this._baseline.set(n.config, agentValueText(v))
        return v
    }

    info(path: string): Record<string, unknown> {
        const n = this._node(path), c = n.config, type = String(c.type ?? 'folder')
        const out: Record<string, unknown> = {path: n.path, label: UiConfigMethods.GetLabel(c), type}
        if (!this._isFolder(c) && type !== 'button') {
            out.value = agentValueText(this.get(path))
            if (['slider', 'number'].includes(type)) Object.assign(out, UiConfigMethods.GetBounds(c, type !== 'slider'))
            if (type === 'dropdown') out.options = this._options(c)
        } else if (this._isFolder(c)) out.children = UiConfigMethods.GetChildren(c).length
        out.unit = getOrCall(c.unit, c)
        out.readOnly = !!(getOrCall(c.readOnly, c) || getOrCall(c.disabled, c))
        out.hidden = !!getOrCall(c.hidden, c)
        return out
    }

    async set(pathOrValues: string | Record<string, any>, value?: any): Promise<string[]> {
        const writes = typeof pathOrValues === 'string' ? {[pathOrValues]: value} : pathOrValues
        const out: string[] = []
        for (const [path, v] of Object.entries(writes)) {
            try {
                const {config: c, path: p} = this._node(path)
                if (getOrCall(c.readOnly, c) || getOrCall(c.disabled, c)) throw new Error('read-only')
                const before = this._read(c)
                const next = this._convert(c, before, v)
                const um = this.undoManager, top = um?.stack[um.sp]
                const done = this.methods.setValue(c as UiObjectConfig<any>, next, {last: true})
                this._tick()
                await done
                // the step it recorded: a new one on top, or the last one replaced (an edit of the same setting)
                const step = um?.stack[um.sp]
                if (step && step !== top) this._agentSteps.add(step)
                const now = agentValueText(this._read(c))
                this._baseline.set(c, now)
                out.push(`${p}: ${agentValueText(before)} → ${now}`)
            } catch (e: any) {
                out.push(`${path}: not set (${e?.message ?? e})`)
            }
        }
        return out
    }

    async press(path: string): Promise<void> {
        const {config} = this._node(path)
        const done = this.methods.clickButton(config)
        this._tick()
        await done
    }

    changes(limit = 8): string {
        const changed: {path: string, from?: string, to: string, by?: string}[] = []
        // refreshed configs, and the configs of the undo steps since seen() (a panel may change a value without a refresh)
        const byConfig = this._stepsSinceSeen()
        const marked = new Set([...this._marked, ...byConfig.keys()])
        if (marked.size) {
            this._walk((n) => {
                if (!marked.has(n.config) || this._isFolder(n.config) || n.config.type === 'button') return
                // the value the agent saw, else the first undo step's: a refresh alone says only "maybe changed"
                const step = byConfig.get(n.config)
                const from = this._baseline.get(n.config) ?? step?.from
                const to = agentValueText(this._read(n.config))
                if (from === undefined || from === to) return
                changed.push({path: n.path, from, to, by: step?.by})
            }, true)
        }
        if (!changed.length) return 'No changes since your last turn.'
        if (changed.length <= limit) {
            return 'Changed since your last turn:\n' + changed.map(c => `- ${c.path}: ${c.from ?? '?'} → ${c.to}${c.by ? ` (by ${c.by})` : ''}`).join('\n')
        }
        const groups = new Map<string, number>()
        for (const c of changed) {
            const g = c.path.split('/')[0]
            groups.set(g, (groups.get(g) ?? 0) + 1)
        }
        const steps = this._stepLabels()
        return `${changed.length} settings changed since your last turn: ` + [...groups].map(([g, n]) => `${g} ${n}`).join(', ') +
            (steps.length ? `\nSteps: ${steps.join('; ')}` : '') + '\noutline() or get() read what you need.'
    }

    seen(): void {
        for (const c of new Set([...this._marked, ...this._stepsSinceSeen().keys()])) if (this._baseline.has(c)) this._baseline.set(c, agentValueText(this._read(c)))
        this._marked.clear()
        this._seenSp = this.undoManager?.sp ?? -1
    }

    history(limit = 10): string {
        const um = this.undoManager
        if (!um || !um.stack.length) return 'No undo steps.'
        const paths = this._pathsOf()
        const from = Math.max(0, um.stack.length - limit)
        return (um.stack.slice(from) as Step[]).map((s, i) => {
            const k = from + i
            return `#${k} ${this._stepText(s, paths)}${k > um.sp ? ' (undone)' : ''}`
        }).join('\n')
    }

    async undo(n = 1): Promise<string[]> {
        return this._undoRedo(n, true)
    }

    async redo(n = 1): Promise<string[]> {
        return this._undoRedo(n, false)
    }

    /** Undoes or redoes n steps; the agent then knows their values (its baseline), and gets one line per step */
    private async _undoRedo(n: number, undo: boolean): Promise<string[]> {
        const um = this.undoManager
        if (!um) return []
        const paths = this._pathsOf(), steps: Step[] = []
        for (let i = 0; i < n; i++) {
            const s = (undo ? um.stack[um.sp] : um.stack[um.sp + 1]) as Step | undefined
            if (!s) break
            if (undo) um.undo(); else um.redo()
            steps.push(s)
        }
        this._tick()
        await new Promise(r => setTimeout(r, 0)) // the undo presets set the value asynchronously
        for (const s of steps) if (s.uid && this._baseline.has(s.uid)) this._baseline.set(s.uid, agentValueText(this._read(s.uid)))
        return steps.map(s => (undo ? 'undid ' : 'redid ') + this._stepText(s, paths))
    }

    help(name?: string): string {
        const docs = name ? agentHelperDocs.filter(d => d.name === name) : agentHelperDocs
        return docs.map(d => `${d.signature}\n  ${d.description}`).join('\n') || `no helper "${name}"`
    }

    // ---- internals ----

    /** A value as the setting takes it: of the current value's type; an object value (a color, a vector) on a copy */
    private _convert(c: UiObjectConfig, current: any, v: any) {
        if (c.type === 'dropdown') {
            const option = this._options(c).find(o => o.label === v || o.value === v)
            if (option) return option.value
        }
        if (typeof current === 'boolean' && typeof v !== 'boolean') throw new Error(`a true/false setting, not ${agentValueText(v)}`)
        if (typeof current === 'number' && typeof v !== 'number') {
            const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
            if (!Number.isFinite(n)) throw new Error(`a number setting, not ${agentValueText(v)}`)
            return n
        }
        if (typeof current === 'string' && typeof v !== 'string' && c.type !== 'dropdown') throw new Error(`a text setting, not ${agentValueText(v)}`)
        if (current && typeof current === 'object' && typeof current.clone === 'function' && !(v && v.constructor === current.constructor)) {
            const copy = current.clone()
            if (typeof v === 'string' && typeof copy.set === 'function') copy.set(v)
            else if (Array.isArray(v) && typeof copy.fromArray === 'function') copy.fromArray(v)
            else if (v && typeof v === 'object') Object.assign(copy, v)
            else throw new Error(`a ${current.constructor?.name ?? 'object'} value: give "#rrggbb", [x, y, z] or an object`)
            return copy
        }
        return v
    }

    /** Runs the frame events once, for a config whose changes wait for a frame (`dispatchMode`) */
    private _tick() {
        for (const type of ['preFrame', 'preRender', 'postRender', 'postFrame'] as const) this.dispatchEvent({type})
    }

    private _pathsOf() {
        const paths = new Map<UiObjectConfig, string>()
        this._walk((n) => { paths.set(n.config, n.path) }, true)
        return paths
    }

    private _stepText(s: Step | undefined, paths: Map<UiObjectConfig, string>) {
        const by = s && this._agentSteps.has(s) ? 'agent' : 'person'
        if (s && 'val' in s && s.uid) return `${paths.get(s.uid) ?? UiConfigMethods.GetLabel(s.uid)}: ${agentValueText(s.lastVal)} → ${agentValueText(s.val)} (by ${by})`
        return `${s?.label ?? (s?.uid ? UiConfigMethods.GetLabel(s.uid) : s?.type) ?? 'step'} (by ${by})`
    }

    /** The configs of the undo steps since seen(): who changed each last, and its value before the first step */
    private _stepsSinceSeen() {
        const steps = new Map<UiObjectConfig, {by: string, from?: string}>()
        const um = this.undoManager
        if (um) for (const s of um.stack.slice(this._seenSp + 1, um.sp + 1) as Step[]) {
            if (!s?.uid) continue
            const first = steps.get(s.uid)
            steps.set(s.uid, {by: this._agentSteps.has(s) ? 'agent' : 'person', from: first ? first.from : 'lastVal' in s ? agentValueText(s.lastVal) : undefined})
        }
        return steps
    }

    private _stepLabels() {
        const um = this.undoManager
        if (!um) return []
        const paths = this._pathsOf()
        return (um.stack.slice(this._seenSp + 1, um.sp + 1) as Step[]).slice(-5).map(s => this._stepText(s, paths))
    }

    /** A refresh of a config marks it (and its settings, for a deep refresh) as maybe changed */
    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener {
        return (deep = false) => {
            this._marked.add(config)
            if (deep && this._isFolder(config)) {
                const mark = (c: UiObjectConfig) => { this._marked.add(c); if (this._isFolder(c)) UiConfigMethods.GetChildren(c).forEach(mark) }
                UiConfigMethods.GetChildren(config).forEach(mark)
            }
        }
    }

    protected _refreshUiConfigObject(): void {
        // nothing is drawn: refreshes only mark (see _createRefreshListener)
    }
}
