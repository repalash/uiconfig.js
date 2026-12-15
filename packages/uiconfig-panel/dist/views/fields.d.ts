import { ViewFactory } from '../types.js';
/** `input` (text): sets on change; with `liveUpdate`, also on each key (`last: false`) */
export declare const inputView: ViewFactory;
/** `textarea` (or an `input` with `rows`): a multi-line text field */
export declare const textareaView: ViewFactory;
/** `number`: a text field; drag the label to scrub (Shift ×10), arrow keys by `stepSize` (Shift ×10), `bounds` clamp */
export declare const numberView: ViewFactory;
/** `slider`: a track (native range, keyboard accessible) and a number field; `bounds` (default 0..1) and `stepSize` */
export declare const sliderView: ViewFactory;
/** `checkbox` and `toggle` (a switch) */
export declare const checkboxView: ViewFactory;
/** `dropdown`: a native select of the children (`{label, value}`; the value defaults to the label); children can change */
export declare const dropdownView: ViewFactory;
/**
 * `color`: a swatch over the native picker, and the hex code. A three.js `Color` (anything with `isColor`) stays a
 * colour, a number stays a number (0xrrggbb), a string a string.
 */
export declare const colorView: ViewFactory;
/**
 * `vec`, `vec2`, `vec3`, `vec4`: a number field per component of an object with x, y, z, w (a three.js vector) or of an
 * array. Arrow keys by `stepSize` (default 0.01, Shift ×10); `bounds` apply to each component.
 */
export declare const vecView: ViewFactory;
/**
 * `button`: runs `methods.clickButton` (the function of `value` / `property` / `onClick`, with undo when it returns
 * one); disabled while a returned promise runs. Full width, the label is its text.
 */
export declare const buttonView: ViewFactory;
/** `monitor`: the value as text, read only */
export declare const monitorView: ViewFactory;
/** `separator`: a line */
export declare const separatorView: ViewFactory;
/**
 * `image`: a preview slot. The default shows a URL (a string, or an object with `src`) in an `<img>`, and draws an
 * image, canvas or bitmap in a canvas. An app replaces it for its own image types (a texture):
 * `UiConfigPanel.Types.image = ctx => myTexturePreview(ctx)`.
 */
export declare const imageView: ViewFactory;
