/** An item of a {@link openMenu} */
export interface MenuItem {
    label: string;
    disabled?: boolean;
    run: () => void;
}
/**
 * Opens a small menu (`role="menu"`) below its button, inside `host` (positioned relatively). Arrow keys, Home and End
 * move between the items, Enter or Space runs one, Escape closes and gives the focus back to the button; a click
 * outside or Tab closes it.
 * @returns a function that closes the menu (and removes its document listeners)
 */
export declare function openMenu(anchor: HTMLElement, host: HTMLElement, items: MenuItem[], onClose?: () => void): () => void;
