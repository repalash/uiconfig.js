import type {UiObjectConfig} from 'uiconfig.js'
import type {UiConfigPanel} from './UiConfigPanel'

/**
 * What a type of {@link UiConfigPanel} draws for one config in one place: an element, and how a refresh updates it.
 * A view keeps its own state (what it shows now) and never writes anything on the config.
 *
 * The panel handles `hidden`, the label, `disabled` and `readOnly` of every view (it compares them on each refresh and
 * calls {@link setLabel} / {@link setDisabled} only on a change), the children of containers, and the refresh listener.
 */
export interface View {
    /** The element of the view, placed by the panel in the body of the parent container */
    readonly element: HTMLElement
    /**
     * Reads the value of the config and changes the DOM only when what it shows changes (compare a primitive snapshot:
     * a string, a number, an array of numbers). Called on mount and on each refresh while the view is shown.
     * @param force - also a field that has the focus (an undo or redo replaces what it shows)
     */
    update?(force?: boolean): void
    /** The label changed (a label function, or the key of the binding). Default: nothing. */
    setLabel?(label: string): void
    /**
     * `disabled` (of the config or of a folder above it) or `readOnly` changed. Default ({@link setControlsDisabled}):
     * the inputs, selects and buttons in {@link element} are disabled, text fields are read only.
     */
    setDisabled?(disabled: boolean, readOnly: boolean): void
    /**
     * Containers only: the element that holds the views of the children. The panel adds, removes and orders the views of
     * the children in it; nothing else should be in it.
     */
    readonly body?: HTMLElement
    /** Containers only: the children to draw in {@link body}, from all the children of the config (a folder leaves out its menu buttons) */
    filterChildren?(children: UiObjectConfig[]): UiObjectConfig[]
    /** Containers only: the children drawn in {@link body} changed (added, removed, ordered). Called after the DOM changes. */
    childrenChanged?(children: UiObjectConfig[]): void
    /** Removes listeners that are outside the element (document, window); the panel removes the element */
    dispose?(): void
}

/**
 * What a type function gets: the config, its place in the panel, and the helpers to read and write its value.
 * One context per view: a config drawn twice gets two.
 */
export interface ViewContext {
    readonly panel: UiConfigPanel
    readonly config: UiObjectConfig
    /** The type that was resolved for the config (after aliases, and the value type for `input` and unknown types) */
    readonly type: string
    /** The containers above the config in this view, the outermost first; their `onChange` gets the changes of the config */
    readonly parents: readonly UiObjectConfig[]
    /** The view of the parent container, if any */
    readonly parentView?: View
    /** A unique id for this view, for `id` / `for` / `aria-*` attributes */
    readonly id: string
    /** The label of the config now */
    label(): string
    /** The value of the binding now (not a copy: do not change it), through the binding of uiconfig.js */
    value(): any
    /**
     * Sets the value through `panel.methods.setValue`: one undo step per edit with the undo manager of the panel (edits
     * with `last: false` merge until one with `last: true`), then `onChange` of the config and of each parent.
     * @param last - false while the value still changes (a drag), true at the end
     * @returns whether the value changed
     */
    set(value: any, last?: boolean): Promise<boolean>
    /**
     * Runs a button: `panel.methods.clickButton`, then `onChange` of each parent.
     * @param event - the click event, given to the function of the button (unless its `sendArgs` is false)
     * @param child - a button config in this container to run instead (a menu button of a folder); its parents are
     * this config and the parents of this config
     */
    click(event?: Event, child?: UiObjectConfig): Promise<void>
    /** Whether the view is disabled or read only now (the config, or a folder above it) */
    isDisabled(): boolean
    /** Containers only: opens or closes the children; the first open builds them. Calls nothing on the config. */
    setOpen(open: boolean): void
    /** Containers only: whether the children are open */
    isOpen(): boolean
    /** The children of the config now (functions called), see `UiConfigMethods.GetChildren` */
    children(): UiObjectConfig[]
    /**
     * A row: a label element (for the control with id {@link id}) on the left, a control box on the right. The panel
     * does not update the label: return {@link View.setLabel} (see the built-in types).
     */
    row(): {row: HTMLDivElement, label: HTMLLabelElement, control: HTMLDivElement}
}

/** A type of the panel: draws a config. Register with `panel.types[type] = fn`, or `UiConfigPanel.Types[type] = fn` for every panel made after. */
export type ViewFactory = (ctx: ViewContext) => View

/**
 * The default of {@link View.setDisabled}: disables the controls in an element, or makes the text fields read only.
 * @param element - the element of the view
 * @param disabled - disabled (greyed out, no input)
 * @param readOnly - read only: text fields can be selected and copied, other controls are disabled
 */
export function setControlsDisabled(element: HTMLElement, disabled: boolean, readOnly: boolean) {
    element.classList.toggle('ucp-disabled', disabled)
    element.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button').forEach(el => {
        const text = el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' && ['text', 'search', ''].includes((el as HTMLInputElement).type)
        if (text) {
            el.disabled = disabled
            ;(el as HTMLInputElement).readOnly = readOnly
        } else el.disabled = disabled || readOnly
    })
}
