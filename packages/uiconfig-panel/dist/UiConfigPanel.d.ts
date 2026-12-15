import { TUiRefreshModes, UiConfigRendererBase, UiObjectConfig, UiRefreshListener } from 'uiconfig.js';
import { IEvent, JSUndoManager } from 'ts-browser-helpers';
import { ViewFactory } from './types.js';
/** Options of {@link UiConfigPanel} */
export interface UiConfigPanelOptions {
    /** An element to append the panel to. Default: none (append {@link UiConfigPanel.element} yourself). */
    container?: HTMLElement;
    /** One undo step per edit, with this undo manager. Default: none (no undo, and no hotkeys bound by the panel). */
    undoManager?: JSUndoManager;
    /** The colours: `light` (default) or `dark`. Changes with {@link UiConfigPanel.theme}. */
    theme?: 'light' | 'dark';
    /** Called when a refresh, an edit or a button fails. Default: `console.error`. */
    onError?: (error: unknown, config: UiObjectConfig) => void;
}
declare const FRAME_EVENTS: readonly ["preFrame", "preRender", "postRender", "postFrame"];
type FrameEvent = typeof FRAME_EVENTS[number];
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
export declare class UiConfigPanel extends UiConfigRendererBase {
    /** The types of the panels made from now on: add one here for every panel, or in {@link types} for one panel */
    static Types: Record<string, ViewFactory>;
    /** Adds the stylesheet ({@link uiConfigPanelStyles}) to the document of the first panel. Off: the page styles the `ucp-` classes. */
    static InjectStyles: boolean;
    /** The types of this panel: `panel.types[type] = (ctx) => view`. A copy of {@link UiConfigPanel.Types} when the panel is made. */
    readonly types: Record<string, ViewFactory>;
    /** The root element of the panel */
    readonly element: HTMLDivElement;
    private _roots;
    /** The nodes of each config drawn here: a config drawn twice has two */
    private _nodes;
    /** The configs to refresh in the next frame, and whether deep */
    private _queue;
    private _frame;
    private _timers;
    private _stamp;
    private _disposed;
    private _onError?;
    constructor(options?: UiConfigPanelOptions);
    /** The colours of the panel; the `--ucp-*` CSS variables change them further */
    get theme(): 'light' | 'dark';
    set theme(theme: 'light' | 'dark');
    /** Draws a config at the end of the panel (a folder, a panel, or any field). A config can be added more than once. */
    appendChild(config: UiObjectConfig): void;
    /** Removes the views of a config that {@link appendChild} added, with everything in them */
    removeChild(config: UiObjectConfig): void;
    /** Runs the queued refreshes now, instead of in the next animation frame (and the frame events that edits wait for) */
    flush(): void;
    /**
     * Removes the panel: its element, the refresh listeners on the configs, the queued refreshes and timers. The
     * configs keep nothing of the panel.
     */
    dispose(): void;
    /** The listener that this panel adds to `config.uiRefresh` (see `UiConfigRendererBase.addRefreshListener`) */
    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener;
    /** `UiConfigRendererBase.addToRefreshQueue` (the base walks `uiRef`, which this panel does not set): this panel's queue */
    addToRefreshQueue(mode: TUiRefreshModes | 'immediate', config: UiObjectConfig, deep: boolean, delay: number): void;
    private _queueRefresh;
    /** The base class refreshes through this (`refreshQueue`): a refresh of the views of a config, not deep */
    protected _refreshUiConfigObject(config: UiObjectConfig): void;
    private _requestFrame;
    private _dispatchFrame;
    /**
     * uiconfig.js waits for a frame event of the renderer for a `dispatchMode`: the panel asks for a frame then. A
     * disposed panel has no frames: the event is sent at once (an undo step that runs through this panel's methods).
     */
    addEventListener(type: FrameEvent, listener: (event: IEvent<FrameEvent>) => void): void;
    /**
     * Removes the views of a config that {@link appendChild} added (`UiConfigRendererBase.disposeUiConfig` would clear
     * `uiRef` and `uiRefType` on the config, which this panel never sets)
     */
    disposeUiConfig(config?: UiObjectConfig): void;
    private _refreshConfig;
    private _isBlocked;
    /**
     * Refreshes a node once per round (see {@link Node.stamp}): `hidden`, then label, flags and value, then the children
     * of an open container (re-read and diffed), and deep, or when the flags of the container changed, their views.
     */
    private _refreshNode;
    /** The label, flags and value of a view; returns whether disabled or readOnly changed */
    private _refreshSelf;
    private _createNode;
    /** Makes the view of a node (the first time it shows), puts it in place of the placeholder, and fills it */
    private _buildView;
    private _buildKids;
    /** Re-reads the children of a container and adds, removes and orders their views by config identity */
    private _syncKids;
    /** @param detach - remove its element from the page (not needed for the nodes inside a node that is removed) */
    private _disposeNode;
    /** Opens or closes the children of a container node: the first open builds them, a later one refreshes them */
    private _setOpen;
    /**
     * The type of a config: its `type` (after aliases), `textarea` for an `input` with `rows`, and the type of the value
     * for an `input` or a type that the panel does not know, as `uiconfig.js/dom` does
     */
    private _resolveType;
    private _context;
    private _set;
    private _click;
    private _error;
}
export {};
