import {UiConfigMethods, UiObjectConfig} from 'uiconfig.js'
import {getOrCall} from 'ts-browser-helpers'

/** A colour object, like a three.js `Color` */
export interface ColorLike {
    isColor: true
    clone(): ColorLike
    set(css: string): ColorLike
    getHexString(): string
}
export const isColorLike = (v: any): v is ColorLike => !!v && typeof v === 'object' && !!v.isColor

/** A vector: an object with numbers x and y (z, w), or an array of numbers */
export const isVectorLike = (v: any): boolean => !!v && typeof v === 'object' &&
    (Array.isArray(v) ? v.length > 0 && v.length <= 4 && v.every(n => typeof n === 'number') : typeof v.x === 'number' && typeof v.y === 'number')

/** The label of a config: one from the key of the binding gets spaces (roughnessMap: roughness Map), as in `uiconfig.js/dom` */
export function labelOf(c: UiObjectConfig): string {
    const label = getOrCall(c.label, c)
    if (label !== undefined && label !== null && label !== '') return String(label)
    const key = UiConfigMethods.GetBinding(c)[1]
    return key === '' || key === undefined ? '' : String(key).replace(/([a-z])([A-Z])/g, '$1 $2')
}

/** Whether a config has a tag (`tags` is a string or a list) */
export function hasTag(c: UiObjectConfig, tag: string) {
    const tags = c.tags
    return Array.isArray(tags) ? tags.includes(tag) : tags === tag
}

/** A colour value as a CSS colour: a three.js colour or a number as `#rrggbb`, a string as it is */
export function colorText(v: any): string {
    if (isColorLike(v)) return '#' + v.getHexString()
    if (typeof v === 'number') return '#' + (v & 0xffffff).toString(16).padStart(6, '0')
    return v === undefined || v === null ? '' : String(v)
}

/** A number with 12 significant digits: no float noise (0.30000000000000004) */
export function fmt(v: any): string {
    return typeof v === 'number' ? String(+v.toPrecision(12)) : v === undefined || v === null ? '' : String(v)
}

/**
 * A number for a field: with the decimals of the step (0.01: 2 decimals, as Tweakpane shows it; the value itself is
 * not rounded); without a step, {@link fmt}
 */
export function fmtStep(v: any, step?: number): string {
    if (typeof v !== 'number' || !step || !isFinite(v)) return fmt(v)
    const decimals = Math.min(10, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)))
    return v.toFixed(decimals)
}

/** A short text of any value, for a monitor */
export function valueText(v: any): string {
    if (v === undefined || v === null) return ''
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toPrecision(4))
    if (isColorLike(v)) return colorText(v)
    if (typeof v === 'object' && isVectorLike(v)) {
        const parts = Array.isArray(v) ? v : ['x', 'y', 'z', 'w'].filter(a => typeof v[a] === 'number').map(a => v[a])
        return parts.map(valueText).join(', ')
    }
    return String(v)
}

/** A name of a count (segments, sides, steps...): its number field takes whole numbers, as in `uiconfig.js/dom` */
export function isIntegerName(name: string) {
    return /segment|count|sides|detail|points|tubular|radial|steps/i.test(name)
}

/** Creates an element with a class */
export function h<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className?: string): HTMLElementTagNameMap[K] {
    const el = doc.createElement(tag)
    if (className) el.className = className
    return el
}
