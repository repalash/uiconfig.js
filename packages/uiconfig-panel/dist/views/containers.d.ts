import { ViewFactory } from '../types.js';
/** The tag of a button that a folder shows in the ⋮ menu of its header, not in its body (as uiconfig-tweakpane and uiconfig-blueprint do) */
export declare const CONTEXT_MENU_TAG = "context-menu";
/** With {@link CONTEXT_MENU_TAG}: the button stays in the body of the folder */
export declare const INLINE_TAG = "inline";
/**
 * `folder` and `panel`: a header button (chevron, label, `aria-expanded`) and a body for the children. A `panel` is
 * open by default and has the larger title of a top-level pane; a folder follows `expanded` (default closed), and
 * re-reads it on refresh when it is a function. The panel builds the children the first time the folder opens.
 * Toggling calls `onExpand` of the config and writes nothing on it.
 *
 * Direct `button` children with the tag `context-menu` (and not `inline`) go to a ⋮ menu in the header.
 * A folder in a `tabs` is the panel of a tab instead (no header).
 */
export declare const folderView: ViewFactory;
/**
 * `tabs`: a tab bar over its child folders, one shown at a time (the first at the start). Only the open tab builds
 * its content. Arrow keys move between the tabs.
 */
export declare const tabsView: ViewFactory;
