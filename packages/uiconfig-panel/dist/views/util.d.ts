import { UiObjectConfig } from 'uiconfig.js';
/** A colour object, like a three.js `Color` */
export interface ColorLike {
    isColor: true;
    clone(): ColorLike;
    set(css: string): ColorLike;
    getHexString(): string;
}
export declare const isColorLike: (v: any) => v is ColorLike;
/** A vector: an object with numbers x and y (z, w), or an array of numbers */
export declare const isVectorLike: (v: any) => boolean;
/** The label of a config: one from the key of the binding gets spaces (roughnessMap: roughness Map), as in `uiconfig.js/dom` */
export declare function labelOf(c: UiObjectConfig): string;
/** Whether a config has a tag (`tags` is a string or a list) */
export declare function hasTag(c: UiObjectConfig, tag: string): boolean;
/** A colour value as a CSS colour: a three.js colour or a number as `#rrggbb`, a string as it is */
export declare function colorText(v: any): string;
/** A number with 12 significant digits: no float noise (0.30000000000000004) */
export declare function fmt(v: any): string;
/**
 * A number for a field: with the decimals of the step (0.01: 2 decimals, as Tweakpane shows it; the value itself is
 * not rounded); without a step, {@link fmt}
 */
export declare function fmtStep(v: any, step?: number): string;
/** A short text of any value, for a monitor */
export declare function valueText(v: any): string;
/** A name of a count (segments, sides, steps...): its number field takes whole numbers, as in `uiconfig.js/dom` */
export declare function isIntegerName(name: string): boolean;
/** Creates an element with a class */
export declare function h<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className?: string): HTMLElementTagNameMap[K];
