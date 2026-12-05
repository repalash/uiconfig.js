import {
    ChangeEvent,
    TUiRefreshModes,
    UiConfigMethods,
    UiConfigRendererBase,
    UiObjectConfig,
    UiRefreshListener,
    undoCommandTypes,
} from 'uiconfig.js'
import {getOrCall, IEvent, JSUndoManager, PrimitiveVal, setValueUndoCommand} from 'ts-browser-helpers'
import {setControlsDisabled, View, ViewContext, ViewFactory} from './types'
import {uiConfigPanelStyles} from './styles'
import {builtinTypes, isColorLike, isVectorLike, labelOf} from './views'

/** Options of {@link UiConfigPanel} */
export interface UiConfigPanelOptions {
    /** An element to append the panel to. Default: none (append {@link UiConfigPanel.element} yourself). */
    container?: HTMLElement
    /** One undo step per edit, with this undo manager. Default: none (no undo, and no hotkeys bound by the panel). */
    undoManager?: JSUndoManager
    /** The colours: `light` (default) or `dark`. Changes with {@link UiConfigPanel.theme}. */
    theme?: 'light' | 'dark'
    /** Called when a refresh, an edit or a button fails. Default: `console.error`. */
    onError?: (error: unknown, config: UiObjectConfig) => void
}

/**
 * One drawn config in one place of a panel. All the state of a view lives here (and in the view), never on the config,
 * so the same config can be drawn in several places and several panels.
 */
interface Node {
    config: UiObjectConfig
    parent?: Node
    /** The configs of the containers above, the outermost first */
    parents: readonly UiObjectConfig[]
    id: string
    view?: View
    /** The element in the parent body: the view's element, or an empty placeholder until a hidden config shows */
    el: ChildNode
    // what the view shows now: compared on each refresh
    label?: string
    hidden: boolean
    disabled: boolean
    readOnly: boolean
    // containers
    open: boolean
    /** The child nodes, once built (a folder builds them when first opened) */
    kids?: Node[]
    kidConfigs?: UiObjectConfig[]
    /** The refresh round that refreshed this node (and its children, deep) last: a node refreshes once per round */
    stamp: number
    deepStamp: number
}

const FRAME_EVENTS = ['preFrame', 'preRender', 'postRender', 'postFrame'] as const
type FrameEvent = typeof FRAME_EVENTS[number]
const TYPE_ALIASES: Record<string, string> = {select: 'dropdown', vector: 'vec', text: 'input', string: 'input', boolean: 'checkbox'}
const styledDocuments = new WeakSet<Document>()
let uid = 0

/**
 * A framework-free panel for uiconfig.js configs, made for the inspectors of 3D editors: plain DOM, no shadow DOM, one
 * stylesheet, no state on the configs.
 *
 * - **State**: everything that a view shows (snapshots of the value, label, flags, folder open or closed) is kept in
 *   the panel. The panel never reads or writes `uiRef`, `uiRefType`, `parentOnChange`, `parentProperty` or `__*` keys,
 *   so one config can be drawn in several panels, or twice in one, and they all update.
 * - **Values**: an edit goes through `this.methods.setValue` (one undo step per edit with the `undoManager` option),
 *   then `onChange` of each container above it in this view. Reads go through the binding of uiconfig.js.
 * - **Refresh**: `config.uiRefresh(deep, mode, delay)` queues the config (a refresh listener of this panel); the queue
 *   runs once per animation frame, or at once with the mode `immediate`. A refresh re-reads the value, label, `hidden`,
 *   `disabled` and `readOnly` and touches the DOM only on a change; a container re-reads its children (functions too)
 *   and adds, removes and orders their views by config identity.
 * - **Lazy folders**: a closed folder builds nothing inside until first opened; refreshes skip what is in a closed
 *   folder, and opening it refreshes it.
 * - **Types**: {@link types} maps a type to a function that draws it ({@link ViewFactory}); apps add their own.
 *
 * ```ts
 * const panel = new UiConfigPanel({container: document.body, undoManager, theme: 'dark'})
 * panel.appendChild(object.uiConfig)
 * object.uiConfig.uiRefresh?.(true) // after a change from code
 * panel.dispose()
 * ```
 */
export class UiConfigPanel extends UiConfigRendererBase {
    /** The types of the panels made from now on: add one here for every panel, or in {@link types} for one panel */
    static Types: Record<string, ViewFactory> = {...builtinTypes}
    /** Adds the stylesheet ({@link uiConfigPanelStyles}) to the document of the first panel. Off: the page styles the `ucp-` classes. */
    static InjectStyles = true

    /** The types of this panel: `panel.types[type] = (ctx) => view`. A copy of {@link UiConfigPanel.Types} when the panel is made. */
    readonly types: Record<string, ViewFactory>
    /** The root element of the panel */
    readonly element: HTMLDivElement

    private _roots: Node[] = []
    /** The nodes of each config drawn here: a config drawn twice has two */
    private _nodes = new Map<UiObjectConfig, Set<Node>>()
    /** The configs to refresh in the next frame, and whether deep */
    private _queue = new Map<UiObjectConfig, boolean>()
    private _frame: number | ReturnType<typeof setTimeout> | null = null
    private _timers = new Set<ReturnType<typeof setTimeout>>()
    private _stamp = 1
    private _disposed = false
    private _onError?: (error: unknown, config: UiObjectConfig) => void

    constructor(options: UiConfigPanelOptions = {}) {
        // no frame loop of its own (it asks for a frame when it needs one) and no undo manager unless one is given
        super(false, new PanelMethods(), options.undoManager ?? false)
        ;(this.methods as PanelMethods).attach(this)
        this.types = {...UiConfigPanel.Types}
        this._onError = options.onError
        const doc = options.container?.ownerDocument ?? document
        if (UiConfigPanel.InjectStyles && !styledDocuments.has(doc)) {
            styledDocuments.add(doc)
            const style = doc.createElement('style')
            style.dataset.uiconfigPanel = ''
            style.textContent = uiConfigPanelStyles
            doc.head.appendChild(style)
        }
        this.element = doc.createElement('div')
        this.element.className = 'ucp'
        this.theme = options.theme ?? 'light'
        options.container?.appendChild(this.element)
    }

    /** The colours of the panel; the `--ucp-*` CSS variables change them further */
    get theme(): 'light' | 'dark' {
        return this.element.classList.contains('ucp-dark') ? 'dark' : 'light'
    }
    set theme(theme: 'light' | 'dark') {
        this.element.classList.toggle('ucp-dark', theme === 'dark')
    }

    /** Draws a config at the end of the panel (a folder, a panel, or any field). A config can be added more than once. */
    appendChild(config: UiObjectConfig) {
        if (this._disposed || !config) return
        const node = this._createNode(config)
        this._roots.push(node)
        this.element.appendChild(node.el)
    }

    /** Removes the views of a config that {@link appendChild} added, with everything in them */
    removeChild(config: UiObjectConfig) {
        this._roots = this._roots.filter(n => {
            if (n.config !== config) return true
            this._disposeNode(n, true)
            return false
        })
    }

    /** Runs the queued refreshes now, instead of in the next animation frame (and the frame events that edits wait for) */
    flush() {
        if (this._frame !== null) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._frame as number)
            clearTimeout(this._frame as ReturnType<typeof setTimeout>)
            this._frame = null
        }
        if (this._disposed) return
        this._dispatchFrame()
        if (!this._queue.size) return
        const queue = [...this._queue]
        this._queue.clear()
        this._stamp++
        for (const [config, deep] of queue) this._refreshConfig(config, deep)
    }

    /**
     * Removes the panel: its element, the refresh listeners on the configs, the queued refreshes and timers. The
     * configs keep nothing of the panel.
     */
    dispose() {
        if (this._disposed) return
        for (const n of this._roots) this._disposeNode(n, false)
        this._roots = []
        // what waits for a frame event of this panel (a `dispatchMode` of a config) runs now
        this._dispatchFrame()
        this._disposed = true
        if (this._frame !== null) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._frame as number)
            clearTimeout(this._frame as ReturnType<typeof setTimeout>)
            this._frame = null
        }
        for (const t of this._timers) clearTimeout(t)
        this._timers.clear()
        this._queue.clear()
        this._nodes.clear()
        this.element.remove()
        this.element.replaceChildren()
        this.undoManager = undefined
    }

    // region refresh

    /** The listener that this panel adds to `config.uiRefresh` (see `UiConfigRendererBase.addRefreshListener`) */
    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener {
        return (deep = false, mode = 'postFrame', delay = 0) => this._queueRefresh(config, !!deep, mode, delay)
    }

    /** `UiConfigRendererBase.addToRefreshQueue` (the base walks `uiRef`, which this panel does not set): this panel's queue */
    addToRefreshQueue(mode: TUiRefreshModes | 'immediate', config: UiObjectConfig, deep: boolean, delay: number) {
        this._queueRefresh(config, deep, mode, delay)
    }

    private _queueRefresh(config: UiObjectConfig, deep: boolean, mode: TUiRefreshModes | 'immediate', delay: number) {
        if (this._disposed) return
        if (delay > 0) {
            const t = setTimeout(() => {
                this._timers.delete(t)
                this._queueRefresh(config, deep, mode, 0)
            }, delay)
            this._timers.add(t)
            return
        }
        if (mode === 'immediate') {
            this._stamp++
            this._refreshConfig(config, deep)
            return
        }
        this._queue.set(config, deep || !!this._queue.get(config))
        this._requestFrame()
    }

    /** The base class refreshes through this (`refreshQueue`): a refresh of the views of a config, not deep */
    protected _refreshUiConfigObject(config: UiObjectConfig) {
        this._stamp++
        this._refreshConfig(config, false)
    }

    private _requestFrame() {
        if (this._frame !== null || this._disposed) return
        const run = () => {
            this._frame = null
            this.flush()
        }
        this._frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 16)
    }

    private _dispatchFrame() {
        for (const type of FRAME_EVENTS) this.dispatchEvent({type})
    }

    /**
     * uiconfig.js waits for a frame event of the renderer for a `dispatchMode`: the panel asks for a frame then. A
     * disposed panel has no frames: the event is sent at once (an undo step that runs through this panel's methods).
     */
    addEventListener(type: FrameEvent, listener: (event: IEvent<FrameEvent>) => void) {
        super.addEventListener(type, listener)
        if (!FRAME_EVENTS.includes(type)) return
        if (this._disposed) this.dispatchEvent({type})
        else this._requestFrame()
    }

    /**
     * Removes the views of a config that {@link appendChild} added (`UiConfigRendererBase.disposeUiConfig` would clear
     * `uiRef` and `uiRefType` on the config, which this panel never sets)
     */
    disposeUiConfig(config?: UiObjectConfig) {
        if (config) this.removeChild(config)
    }

    private _refreshConfig(config: UiObjectConfig, deep: boolean) {
        const nodes = this._nodes.get(config)
        if (!nodes) return
        for (const node of nodes) {
            // inside a closed folder or a hidden container: refreshed when that opens or shows
            if (this._isBlocked(node)) continue
            this._refreshNode(node, deep)
        }
    }

    private _isBlocked(node: Node) {
        for (let p = node.parent; p; p = p.parent) if (!p.open || p.hidden) return true
        return false
    }

    /**
     * Refreshes a node once per round (see {@link Node.stamp}): `hidden`, then label, flags and value, then the children
     * of an open container (re-read and diffed), and deep, or when the flags of the container changed, their views.
     */
    private _refreshNode(node: Node, deep: boolean, force = false) {
        const s = this._stamp
        const selfDone = node.stamp === s && !force
        if (selfDone && (!deep || node.deepStamp === s)) return
        let flags = false
        if (!selfDone) {
            node.stamp = s
            let hidden: boolean
            try {
                hidden = !!getOrCall(node.config.hidden)
            } catch (e) {
                this._error(e, node.config)
                return
            }
            if (hidden !== node.hidden) {
                node.hidden = hidden
                if (!hidden && !node.view) {
                    // drawn the first time it shows: its value can be missing while it is hidden
                    this._buildView(node)
                    return
                }
                if (node.view) node.view.element.hidden = hidden
                // shown again: what is in it did not refresh while it was hidden
                if (!hidden) deep = true
            }
            // hidden, or its type function failed (reported when it was made)
            if (hidden || !node.view) return
            flags = this._refreshSelf(node, force)
        } else if (node.hidden) return
        if (!node.view?.body || !node.open || !node.kids) return
        if (!selfDone) this._syncKids(node)
        if (deep || flags) {
            if (deep) node.deepStamp = s
            for (const k of node.kids) this._refreshNode(k, deep, force)
        }
    }

    /** The label, flags and value of a view; returns whether disabled or readOnly changed */
    private _refreshSelf(node: Node, force: boolean): boolean {
        const view = node.view!
        const c = node.config
        try {
            const label = labelOf(c)
            if (label !== node.label) {
                node.label = label
                view.setLabel?.(label)
            }
            const disabled = !!getOrCall(c.disabled) || !!node.parent?.disabled
            const readOnly = !!getOrCall(c.readOnly)
            let changed = false
            if (disabled !== node.disabled || readOnly !== node.readOnly) {
                node.disabled = disabled
                node.readOnly = readOnly
                changed = true
                if (view.setDisabled) view.setDisabled(disabled, readOnly)
                else if (!view.body) setControlsDisabled(view.element, disabled, readOnly)
            }
            view.update?.(force)
            return changed
        } catch (e) {
            this._error(e, c)
            return false
        }
    }

    // endregion

    // region nodes

    private _createNode(config: UiObjectConfig, parent?: Node): Node {
        // the binding normalisation of uiconfig.js, as in the other renderers: a uuid, `property` for getValue/setValue,
        // and a child with only a `path` gets the binding of its folder
        UiConfigMethods.InitUiConfig(config)
        if (parent) UiConfigMethods.SetupPropertyForwarding(config, parent.config)
        const node: Node = {
            config, parent,
            parents: parent ? [...parent.parents, parent.config] : [],
            id: 'ucp' + (++uid),
            el: this.element.ownerDocument.createComment(''),
            hidden: false, disabled: false, readOnly: false, open: false,
            stamp: this._stamp, deepStamp: 0,
        }
        let nodes = this._nodes.get(config)
        if (!nodes) {
            nodes = new Set()
            this._nodes.set(config, nodes)
            this.addRefreshListener(config)
        }
        nodes.add(node)
        try {
            node.hidden = !!getOrCall(config.hidden)
        } catch (e) {
            this._error(e, config)
        }
        if (!node.hidden) this._buildView(node)
        return node
    }

    /** Makes the view of a node (the first time it shows), puts it in place of the placeholder, and fills it */
    private _buildView(node: Node) {
        const type = this._resolveType(node.config)
        const factory = this.types[type] ?? this.types.input
        let view: View
        try {
            view = factory(this._context(node, type))
        } catch (e) {
            this._error(e, node.config)
            return
        }
        node.view = view
        node.el.replaceWith(view.element)
        node.el = view.element
        node.stamp = this._stamp
        this._refreshSelf(node, true)
        if (view.body && node.open) this._buildKids(node)
    }

    private _buildKids(node: Node) {
        node.kids = []
        node.kidConfigs = []
        this._syncKids(node)
    }

    /** Re-reads the children of a container and adds, removes and orders their views by config identity */
    private _syncKids(node: Node) {
        const view = node.view!
        let next: UiObjectConfig[]
        try {
            next = UiConfigMethods.GetChildren(node.config)
            if (view.filterChildren) next = view.filterChildren(next)
        } catch (e) {
            this._error(e, node.config)
            return
        }
        const prev = node.kidConfigs!
        if (next.length === prev.length && next.every((c, i) => c === prev[i])) return
        const pool = new Map<UiObjectConfig, Node[]>()
        for (const k of node.kids!) {
            const list = pool.get(k.config)
            if (list) list.push(k)
            else pool.set(k.config, [k])
        }
        const kids = next.map(c => pool.get(c)?.shift() ?? this._createNode(c, node))
        for (const list of pool.values()) for (const k of list) this._disposeNode(k, true)
        const body = view.body!
        let before: ChildNode | null = null
        for (const k of kids) {
            const want: ChildNode | null = before ? before.nextSibling : body.firstChild
            if (k.el !== want) body.insertBefore(k.el, want)
            before = k.el
        }
        node.kids = kids
        node.kidConfigs = next
        view.childrenChanged?.(next)
    }

    /** @param detach - remove its element from the page (not needed for the nodes inside a node that is removed) */
    private _disposeNode(node: Node, detach: boolean) {
        if (node.kids) for (const k of node.kids) this._disposeNode(k, false)
        try {
            node.view?.dispose?.()
        } catch (e) {
            this._error(e, node.config)
        }
        if (detach) node.el.remove()
        const nodes = this._nodes.get(node.config)
        if (nodes) {
            nodes.delete(node)
            if (!nodes.size) {
                this._nodes.delete(node.config)
                this.removeRefreshListener(node.config)
            }
        }
        node.view = undefined
        node.kids = undefined
        node.parent = undefined
    }

    /** Opens or closes the children of a container node: the first open builds them, a later one refreshes them */
    private _setOpen(node: Node, open: boolean) {
        if (node.open === open) return
        node.open = open
        // during the type function: _buildView builds the children after it
        if (!open || !node.view?.body) return
        if (!node.kids) {
            this._buildKids(node)
            return
        }
        this._stamp++
        node.stamp = this._stamp
        this._syncKids(node)
        for (const k of node.kids) this._refreshNode(k, true)
    }

    /**
     * The type of a config: its `type` (after aliases), `textarea` for an `input` with `rows`, and the type of the value
     * for an `input` or a type that the panel does not know, as `uiconfig.js/dom` does
     */
    private _resolveType(c: UiObjectConfig): string {
        let t = String(getOrCall(c.type) ?? 'input')
        t = TYPE_ALIASES[t] ?? t
        if (t === 'input' && (c.rows ?? 0) > 1) return 'textarea'
        if (t !== 'input' && this.types[t]) return t
        const v = UiConfigMethods.GetRawValue(c)
        if (typeof v === 'boolean') return 'checkbox'
        if (typeof v === 'number') return 'number'
        if (t === 'input' || typeof v === 'string') return 'input'
        if (isColorLike(v)) return 'color'
        if (isVectorLike(v)) return 'vec'
        return 'monitor'
    }

    private _context(node: Node, type: string): ViewContext {
        const c = node.config
        const doc = this.element.ownerDocument
        return {
            panel: this,
            config: c,
            type,
            parents: node.parents,
            parentView: node.parent?.view,
            id: node.id,
            label: () => node.label ??= labelOf(c),
            value: () => UiConfigMethods.GetRawValue(c),
            set: (value, last = true) => this._set(node, value, last),
            click: (event, child) => this._click(node, event, child),
            isDisabled: () => node.disabled || node.readOnly,
            setOpen: (open) => this._setOpen(node, open),
            isOpen: () => node.open,
            children: () => UiConfigMethods.GetChildren(c),
            row: () => {
                const row = doc.createElement('div')
                row.className = 'ucp-row'
                const label = doc.createElement('label')
                label.className = 'ucp-label'
                label.htmlFor = node.id
                const control = doc.createElement('div')
                control.className = 'ucp-control'
                row.append(label, control)
                return {row, label, control}
            },
        }
    }

    // endregion

    // region edits

    private async _set(node: Node, value: any, last: boolean): Promise<boolean> {
        const c = node.config
        try {
            return await (this.methods as PanelMethods).setValue(c, value, {last}, false, true, node.parents)
        } catch (e) {
            this._error(e, c)
            return false
        }
    }

    private async _click(node: Node, event?: Event, child?: UiObjectConfig) {
        const c = child ?? node.config
        const parents = child ? [...node.parents, node.config] : node.parents
        if (child) UiConfigMethods.InitUiConfig(child)
        try {
            await this.methods.clickButton(c, {args: event ? [event] : []})
        } catch (e) {
            this._error(e, c)
            return
        }
        bubbleChange(c, parents, {last: true})
        // a button usually changes the object of its folder
        const folder = parents[parents.length - 1]
        folder?.uiRefresh?.(true, 'postFrame')
    }

    private _error(e: unknown, config: UiObjectConfig) {
        if (this._onError) this._onError(e, config)
        else console.error('uiconfig-panel:', e, config)
    }

    // endregion
}

/**
 * `methods` of {@link UiConfigPanel}: `setValue` takes the containers above the config in the view (`parents`), and
 * calls their `onChange` after the change and after its undo and redo, instead of the `parentOnChange` that other
 * renderers set on the configs. Without `parents` (the undo presets call it so), it is `UiConfigMethods.setValue`.
 */
class PanelMethods extends UiConfigMethods {
    constructor() {
        super(null as unknown as UiConfigRendererBase)
    }

    attach(renderer: UiConfigRendererBase) {
        this._renderer = renderer
    }

    async setValue<T extends PrimitiveVal>(config: UiObjectConfig<T>, value: T, props: {last?: boolean, lastValue?: any}, forceOnChange?: boolean, trackUndo = true, parents?: readonly UiObjectConfig[]): Promise<boolean> {
        if (!parents) return super.setValue(config, value, props, forceOnChange, trackUndo)
        const renderer = this._renderer
        // as UiConfigMethods.SetValue, with an onUndoRedo for the parents (SetValue of uiconfig.js does not take one)
        return UiConfigMethods.RunAtEvent(config, () => {
            const binding = UiConfigMethods.GetBinding(config) as [any, any]
            const onUndoRedo = parents.length ? () => bubbleChange(config, parents, {last: true, value: UiConfigMethods.GetRawValue(config)}) : undefined
            const ev = setValueUndoCommand(renderer.undoManager, binding, value, props, config, undoCommandTypes.setValue, trackUndo, this.undoEditingWaitTime, false, onUndoRedo)
            if (!ev.undoable && !forceOnChange) return false
            UiConfigMethods.DispatchOnChangeSync(config, {...props, ...ev})
            bubbleChange(config, parents, ev)
            // the other views of the config (in this panel, in other panels and renderers) show the change next frame
            config.uiRefresh?.(false, 'postFrame')
            return true
        }, renderer)
    }
}

/** `onChange` of each container above a config, the nearest first, with the change events that the other renderers send */
function bubbleChange(config: UiObjectConfig, parents: readonly UiObjectConfig[], ev: {last?: boolean, value?: any, lastValue?: any}) {
    const path = [...parents, config]
    for (let i = path.length - 2; i >= 0; i--) {
        const target = path[i]
        const on = target.onChange
        if (!on) continue
        const event: ChangeEvent = {type: 'change', last: ev.last ?? true, config, configPath: path.slice(i), target, value: ev.value, lastValue: ev.lastValue}
        if (typeof on === 'function') on.call(target, event)
        else if (Array.isArray(on)) on.flat().forEach(f => typeof f === 'function' && f(event))
    }
}
