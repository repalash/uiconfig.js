import {AnyOptions, createDiv, createStyles, css, getOrCall, JSUndoManager} from 'ts-browser-helpers'
import {BladeApi, FolderApi, Pane, TabPageApi} from 'tweakpane'
import {TUiRefreshModes, UiConfigMethods, UiConfigRenderer, UiObjectConfig, UiRefreshListener} from 'uiconfig.js'
import {BladeController, View} from '@tweakpane/core'
import {NumberUnitPreferences} from 'uiconfig.js/number'
import {
    tpButtonInputGenerator,
    tpDropdownInputGenerator,
    tpFolderGenerator,
    tpInputGenerator, tpSeparatorGenerator,
    tpSliderInputGenerator,
    tpTabGenerator, tpTextAreaInputGenerator,
    tpVecInputGenerator,
} from './tpGenerators'
import {THREE, tpColorInputGenerator} from './tpGeneratorsThree'
import * as TextareaPlugin from '@pangenerator/tweakpane-textarea-plugin'
import {HeaderButtons, isFolderMenuButton, layoutMountedActions, mountFolderActions, openButtonMenu, removeMountedActions, type MountedFolderActions} from './tpFolderMenu'

/** Color modes of the theme in `uiconfig-tweakpane/theme.css`. */
export const tweakpaneThemeModes = ['light', 'dark', 'blue', 'white', 'black'] as const
export type TweakpaneThemeMode = typeof tweakpaneThemeModes[number]

/**
 * Applies a color mode of the theme in `uiconfig-tweakpane/theme.css` to an element and the Tweakpane panels in it,
 * by setting the classes `tpTheme` and `tpTheme-<mode>`. Import the stylesheet once. `null` removes the theme.
 * @param element - the panel's container, or any ancestor of the panels
 * @param mode - the color mode, or null for the default Tweakpane look
 */
export function applyTweakpaneTheme(element: HTMLElement, mode: TweakpaneThemeMode | null) {
    element.classList.remove('tpTheme', ...tweakpaneThemeModes.map(m => 'tpTheme-' + m))
    if (mode) element.classList.add('tpTheme', 'tpTheme-' + mode)
}

export class UiConfigRendererTweakpane extends UiConfigRenderer {

    protected _root?: Pane
    protected _container?: HTMLDivElement

    /**
     * A folder shows its direct `button` children with the `context-menu` tag in a menu, from a ⋮ button in its header,
     * instead of in its body, as the blueprint renderer does. A button that also has the `inline` tag stays in the body.
     * Set `false` (before the folders render) to show all the buttons in the body.
     */
    folderMenus = true

    /** The menu buttons of a folder config ({@link folderMenus}): its direct `context-menu` buttons; the menu leaves out the hidden ones */
    folderMenuButtons(config: UiObjectConfig): UiObjectConfig[] {
        return this.folderMenus ? UiConfigMethods.GetChildren(config).filter(isFolderMenuButton) : []
    }

    /**
     * Opens the menu of a folder config at an element, like a click on the ⋮ button of its header: for a folder whose
     * header the app hides, or another button for the same menu.
     * @returns false when the folder has no menu button that is shown, and no menu opens
     */
    openFolderMenu(config: UiObjectConfig, anchor: HTMLElement): boolean {
        return openButtonMenu(this, this.folderMenuButtons(config), anchor)
    }

    /**
     * Draws the actions of a folder config in another element, as in its header: as many buttons as fit in the element's
     * width, and a ⋮ button with a menu of the rest. For a folder whose header the app hides (the actions of a hidden
     * header are not shown there), like a panel with its own title row. The bar follows each render of the folder.
     * @returns `refresh()` (draw again from the config) and `remove()`
     */
    mountFolderActions(config: UiObjectConfig, element: HTMLElement): MountedFolderActions {
        return mountFolderActions(this, config, element)
    }

    /**
     * Applies a color mode of the theme in `uiconfig-tweakpane/theme.css` to this renderer's panel; `null` removes it.
     * Import the stylesheet once (`import 'uiconfig-tweakpane/theme.css'`).
     */
    setTheme(mode: TweakpaneThemeMode | null) {
        if (this._container) applyTweakpaneTheme(this._container, mode)
        layoutMountedActions(this) // they copy the theme of their folder
    }

    /** @internal */
    readonly headerButtons = new HeaderButtons(this)

    /** Configs whose blade was disposed and that are not drawn since: a refresh queued before does not draw them again */
    private _disposedBlades = new WeakSet<UiObjectConfig>()

    /** Blades that {@link renderUiObject} has added its dispose handler to */
    private _bladesWithDisposeHandler = new WeakSet<BladeApi<BladeController<View>>>()

    /**
     * The configs drawn with a unit (a number or a vector with `unit`): drawn again when the person picks another unit for
     * a type (`NumberUnitPreferences` of `uiconfig.js/number`)
     */
    readonly unitConfigs = new Set<UiObjectConfig>()
    private _offUnits = NumberUnitPreferences.Subscribe(() => {
        for (const c of this.unitConfigs) this.addToRefreshQueue('postFrame', c, false, 0)
    })

    /** Disposes the panel and removes the bars mounted with {@link mountFolderActions} and their refresh listeners */
    unmount() {
        this._offUnits()
        this.unitConfigs.clear()
        removeMountedActions(this)
        this._root?.dispose()
        this.headerButtons.clear()
        super.unmount()
    }

    /**
     * Removes the blade from its parent before the dispose. Tweakpane 3 takes a disposed blade out of its parent's list
     * (`BladeRack.onChildDispose_`) but keeps the blade's `parent`, so the blade stays subscribed to the parent's
     * `globalDisabled` and a live parent (the panel, a folder) keeps the disposed blade and its DOM. `removeChild` and a
     * redraw with another type dispose blades this way.
     */
    disposeUiConfig(config?: UiObjectConfig, performDispose = true) {
        const controller = performDispose ? (config?.uiRef as BladeApi<BladeController<View>> | undefined)?.controller_ : undefined
        controller?.parent?.remove(controller)
        super.disposeUiConfig(config, performDispose)
    }

    /**
     * The title in the header of the panel, 'Configuration' by default. An empty title hides the header, for an app that
     * shows its own title row (see {@link mountFolderActions}), and opens the panel, since the header holds the button
     * that folds it.
     */
    get title(): string {
        return this._root?.title ?? ''
    }
    set title(title: string) {
        if (!this._root) return
        // Tweakpane hides the header for no title (undefined), not for an empty one
        this._root.title = title || undefined
        if (!title) this._root.expanded = true
    }

    /**
     * @param container - the element of the panel
     * @param options - `expanded`: the panel is open (default true); `autoPostFrame`: refresh after each frame (default
     * true); `title`: the title of the panel header, '' for no header ({@link title})
     * @param undoManager - the undo manager, or false for none
     */
    constructor(container: HTMLElement = document.body, {expanded = true, autoPostFrame = true, title}: {expanded?: boolean, autoPostFrame?: boolean, title?: string} = {}, undoManager?: JSUndoManager|false) {
        super(container, autoPostFrame, undefined, undoManager)
        if (this._root) this._root.expanded = expanded
        if (title !== undefined) this.title = title
    }

    protected _createUiContainer(): HTMLDivElement {
        const container = createDiv({id: 'tweakpaneUiContainer', addToBody: false})
        // added to the document once, not for each renderer
        if (!document.querySelector('style[data-uiconfig-tweakpane]')) {
            createStyles(css`
              :root{
                --tweakpane-ui-container-width: 300px;
              }
              @media only screen and (min-width: 1500px) {
                :root{
                  --tweakpane-ui-container-width: 300px;
                }
              }
              @media only screen and (min-width: 2500px) {
                :root{
                  --tweakpane-ui-container-width: 500px;
                }
              }
              #tweakpaneUiContainer {
                position: fixed;
                top: 1rem;
                padding-right: 4px;
                padding-bottom: 20px;
                right: 1rem;
                width: var(--tweakpane-ui-container-width);
                height: auto;
                overflow-y: scroll;
                z-index: 100;
                pointer-events: auto;
                max-height: calc(100% - 3rem);
                border-radius: 0.5rem;
                font-family: -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji";
              }
            `).dataset.uiconfigTweakpane = 'container'
        }

        this._container = container
        this._root = new Pane({title: 'Configuration', container})
        this._root.registerPlugin(TextareaPlugin)
        return container
    }


    appendChild(config?: UiObjectConfig, params?: UiObjectConfig) {
        if (!config) return
        super.appendChild(config, params)
        this.renderUiConfig(config)
    }

    renderUiConfig(uiConfig: UiObjectConfig): void {
        this.renderUiObject(uiConfig)
    }

    renderUiObject(uiConfig: UiObjectConfig, parent?: FolderApi | TabPageApi) {
        parent = parent ?? this._root
        if (!uiConfig.type) return
        // console.log(`Render ui ${uiConfig.label} in ${parent?.title}`)
        this.headerButtons.drop(uiConfig) // drawn as a control, not in a folder header
        this.methods.initUiConfig(uiConfig)
        if (uiConfig.uiRef && uiConfig.uiRefType !== uiConfig.type) {
            // console.log('Removing UI object because of type mismatch', uiConfig.uiRef)
            this.disposeUiConfig(uiConfig)
        }
        const ui = uiConfig.type ? this.typeGenerators[uiConfig.type]?.(parent, uiConfig, this) as BladeApi<BladeController<View>> | undefined : undefined
        if (ui) {
            ui.hidden = getOrCall(uiConfig.hidden) ?? false
            if (uiConfig.type !== 'button') ui.disabled = getOrCall(uiConfig.disabled) ?? false // todo: also see if property is writable?
            ;(ui as any).srcUiConfig = uiConfig
        }
        uiConfig.uiRef = ui
        uiConfig.uiRefType = ui ? uiConfig.type : undefined
        uiConfig.__uiParent = parent
        this._disposedBlades.delete(uiConfig)
        // config.uiRefresh() refreshes it here, and in the other renderers that draw it
        this.addRefreshListener(uiConfig)
        // once per blade: each call of handleDispose adds a listener, and a refresh renders the blade again
        if (ui && !this._bladesWithDisposeHandler.has(ui)) {
            this._bladesWithDisposeHandler.add(ui)
            ui.controller_.viewProps.handleDispose(()=>{
                // a blade that the config no longer shows (it has a newer one) leaves the config as it is
                if (uiConfig.uiRef && uiConfig.uiRef !== ui) return
                uiConfig.uiRef = undefined
                uiConfig.uiRefType = undefined
                this.unitConfigs.delete(uiConfig)
                this._disposedBlades.add(uiConfig)
                this.removeRefreshListener(uiConfig)
            })
        }
    }

    protected _createRefreshListener(config: UiObjectConfig): UiRefreshListener {
        // a deep refresh skips configs without a blade, which a header button is; it has no children anyway
        return (deep = false, mode: TUiRefreshModes | 'immediate' = 'postFrame', delay = 0) =>
            this.addToRefreshQueue(mode, config, deep && !this.headerButtons.folderOf(config), delay)
    }

    protected _refreshUiConfigObject(config: UiObjectConfig) {
        // a button in a folder header or a mounted bar: what shows it draws it
        if (this.headerButtons.folderOf(config)) return this.headerButtons.refresh(config)
        if (this.headerButtons.released(config) || this._disposedBlades.has(config)) return
        if (!config.__uiParent) {
            console.error('No parent for ui object', config)
        }
        this.renderUiObject(config, config.__uiParent)
    }

    // eslint-disable-next-line @typescript-eslint/naming-convention
    THREE: THREE|undefined = (window as any).THREE

    readonly typeGenerators: typeof defaultGenerators & AnyOptions = {
        ...defaultGenerators,
    }

}

const defaultGenerators = {
    panel: tpFolderGenerator,
    folder: tpFolderGenerator,
    tab: tpTabGenerator,
    tabs: tpTabGenerator,
    input: tpInputGenerator,
    number: tpInputGenerator,
    slider: tpSliderInputGenerator,
    separator: tpSeparatorGenerator,
    divider: tpSeparatorGenerator,
    dropdown: tpDropdownInputGenerator,
    select: tpDropdownInputGenerator,
    checkbox: tpInputGenerator,
    toggle: tpInputGenerator,
    button: tpButtonInputGenerator,
    vec: tpVecInputGenerator,
    vector: tpVecInputGenerator,
    vec2: tpVecInputGenerator,
    vec3: tpVecInputGenerator,
    vec4: tpVecInputGenerator,
    textarea: tpTextAreaInputGenerator,
    textArea: tpTextAreaInputGenerator,
    multiline: tpTextAreaInputGenerator,

    // three
    color: tpColorInputGenerator,

    // others
    monitor: (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, params?: any) => {
        config.readOnly = true
        return tpInputGenerator(parent, config, plugin, params)
    },
    // dummy for creating new ones, do not remove.
    dummy: (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, params?: any) => {
        return tpInputGenerator(parent, config, plugin, params)
    },
}
