import {equalsPrimitive, UiConfigMethods, UiObjectConfig} from 'uiconfig.js'
import {getOrCall} from 'ts-browser-helpers'
import type {View, ViewContext, ViewFactory} from '../types'
import {colorText, fmtStep, h, isColorLike, isIntegerName, valueText} from './util'

/** A row with the label: the view's element, the control box, and a setLabel that updates the label */
function labelled(ctx: ViewContext) {
    const {row, label, control} = ctx.row()
    label.textContent = ctx.label()
    return {row, label, control, setLabel: (l: string) => label.textContent = l}
}

/** A text field (also for numbers: no spinner), with the accessible name from the label of the row */
function textField(ctx: ViewContext, id = ctx.id) {
    const input = h(ctx.panel.element.ownerDocument, 'input', 'ucp-input')
    input.type = 'text'
    input.id = id
    input.spellcheck = false
    input.autocomplete = 'off'
    return input
}

const isFocused = (el: HTMLElement) => el.ownerDocument.activeElement === el

/** Whether a number config takes whole numbers: a whole stepSize of 1 or more, or a name of a count */
function isInteger(c: UiObjectConfig, label: string) {
    const step = getOrCall(c.stepSize)
    if (typeof step === 'number' && step >= 1 && Number.isInteger(step)) return true
    return isIntegerName(String(getOrCall(c.property)?.[1] ?? label))
}

/**
 * The editing of a number field: commit on change (Enter, blur), arrow keys by the step (Shift ×10)
 * @param get - the number now
 * @param set - sets a number (already clamped by the caller)
 */
function numberKeys(input: HTMLInputElement, step: () => number, get: () => number, set: (n: number, last: boolean) => void, show: () => void) {
    input.inputMode = 'decimal'
    input.addEventListener('change', () => {
        const n = parseFloat(input.value)
        if (isFinite(n)) set(n, true)
        show()
    })
    input.addEventListener('keydown', e => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        const cur = parseFloat(input.value)
        const base = isFinite(cur) ? cur : get()
        set(base + (e.key === 'ArrowUp' ? 1 : -1) * step() * (e.shiftKey ? 10 : 1), true)
        show()
    })
    // a refresh skips a focused field: show the value again when it loses the focus
    input.addEventListener('blur', show)
}

/**
 * Drag a handle (the label) left or right to change a number, Shift ×10. One undo step per drag (`last` on release).
 * @param perPixel - the change per pixel for the value at the start of the drag
 */
function scrub(handle: HTMLElement, ctx: ViewContext, get: () => number, perPixel: (v: number) => number, set: (n: number, last: boolean) => void) {
    handle.classList.add('ucp-scrub')
    handle.addEventListener('pointerdown', e => {
        if (e.button !== 0 || ctx.isDisabled()) return
        e.preventDefault()
        handle.setPointerCapture?.(e.pointerId)
        const x0 = e.clientX
        const v0 = get()
        const step = perPixel(v0)
        let moved = false
        let last = v0
        const move = (ev: PointerEvent) => {
            if (!moved && Math.abs(ev.clientX - x0) < 2) return
            moved = true
            last = v0 + (ev.clientX - x0) * step * (ev.shiftKey ? 10 : 1)
            set(last, false)
        }
        const up = () => {
            handle.removeEventListener('pointermove', move)
            handle.removeEventListener('pointerup', up)
            handle.removeEventListener('pointercancel', up)
            if (moved) set(last, true)
            // a click without a drag: the label focuses its field
            else (handle.ownerDocument.getElementById((handle as HTMLLabelElement).htmlFor) as HTMLElement | null)?.focus()
        }
        handle.addEventListener('pointermove', move)
        handle.addEventListener('pointerup', up)
        handle.addEventListener('pointercancel', up)
    })
}

/** `input` (text): sets on change; with `liveUpdate`, also on each key (`last: false`) */
export const inputView: ViewFactory = ctx => {
    const {row, control, setLabel} = labelled(ctx)
    const input = textField(ctx)
    if (ctx.config.placeholder) input.placeholder = ctx.config.placeholder
    return textLike(ctx, row, control, input, setLabel)
}

/** `textarea` (or an `input` with `rows`): a multi-line text field */
export const textareaView: ViewFactory = ctx => {
    const {row, control, setLabel} = labelled(ctx)
    row.classList.add('ucp-row-top')
    const input = h(ctx.panel.element.ownerDocument, 'textarea', 'ucp-textarea')
    input.id = ctx.id
    input.rows = ctx.config.rows ?? 3
    if (ctx.config.placeholder) input.placeholder = ctx.config.placeholder
    return textLike(ctx, row, control, input, setLabel)
}

function textLike(ctx: ViewContext, row: HTMLElement, control: HTMLElement, input: HTMLInputElement | HTMLTextAreaElement, setLabel: (l: string) => void): View {
    control.appendChild(input)
    input.addEventListener('input', () => {
        if (getOrCall(ctx.config.liveUpdate)) void ctx.set(input.value, false)
    })
    input.addEventListener('change', () => void ctx.set(input.value, true))
    let shown: any = {}
    const update = (force?: boolean) => {
        const v = ctx.value()
        if (v === shown || !force && isFocused(input)) return
        shown = v
        input.value = v === undefined || v === null ? '' : String(v)
    }
    input.addEventListener('blur', () => update(true))
    return {element: row, update, setLabel}
}

/** `number`: a text field; drag the label to scrub (Shift ×10), arrow keys by `stepSize` (Shift ×10), `bounds` clamp */
export const numberView: ViewFactory = ctx => numberLike(ctx, false)

/** `slider`: a track (native range, keyboard accessible) and a number field; `bounds` (default 0..1) and `stepSize` */
export const sliderView: ViewFactory = ctx => numberLike(ctx, true)

function numberLike(ctx: ViewContext, slider: boolean): View {
    const c = ctx.config
    const {row, label, control, setLabel} = labelled(ctx)
    const input = textField(ctx)
    input.classList.add('ucp-number')
    const bounds = () => UiConfigMethods.GetBounds(c, !slider)
    const int = isInteger(c, ctx.label())
    const clamp = (n: number) => {
        const {min, max} = bounds()
        return Math.min(max, Math.max(min, int ? Math.round(n) : n))
    }
    const get = () => +ctx.value() || 0
    let shown: any = {}
    let range: HTMLInputElement | undefined
    const update = (force?: boolean) => {
        const v = ctx.value()
        if (v === shown) return
        if (range) {
            const {min, max, step} = bounds()
            range.min = String(min)
            range.max = String(max)
            range.step = String(step)
            range.value = String(v)
            range.style.setProperty('--ucp-fill', (max > min ? Math.min(100, Math.max(0, (v - min) / (max - min) * 100)) : 0) + '%')
        }
        if (!force && isFocused(input)) return
        shown = v
        input.value = fmtStep(v, int ? 1 : getOrCall(c.stepSize) || (slider ? bounds().step : undefined))
    }
    const set = (n: number, last: boolean) => {
        void ctx.set(clamp(n), last)
        // the field and the track show the edit now (the other views of the config refresh in the next frame)
        shown = {}
        update(true)
    }
    if (slider) {
        range = h(ctx.panel.element.ownerDocument, 'input', 'ucp-slider')
        range.type = 'range'
        range.setAttribute('aria-label', ctx.label())
        range.addEventListener('input', () => set(+range!.value, false))
        range.addEventListener('change', () => set(+range!.value, true))
        control.appendChild(range)
    }
    control.appendChild(input)
    numberKeys(input, () => int ? Math.max(1, getOrCall(c.stepSize) || 1) : bounds().step, get, set, () => {
        shown = {}
        update(true)
    })
    // per pixel: the stepSize (as in Tweakpane), else 1% of the value, at most 1% of the bounds
    scrub(label, ctx, get, v => {
        if (int) return 0.25
        const step = getOrCall(c.stepSize)
        if (step) return step
        const {min, max} = bounds()
        return Math.min(Math.max(0.001, Math.abs(v) * 0.01 || 0.01), isFinite(max - min) ? (max - min) / 100 : Infinity)
    }, set)
    return {
        element: row,
        update,
        setLabel(l) {
            setLabel(l)
            range?.setAttribute('aria-label', l)
        },
    }
}

/** `checkbox` and `toggle` (a switch) */
export const checkboxView: ViewFactory = ctx => {
    const {row, control, setLabel} = labelled(ctx)
    const input = h(ctx.panel.element.ownerDocument, 'input', ctx.type === 'toggle' ? 'ucp-check ucp-toggle' : 'ucp-check')
    input.type = 'checkbox'
    input.id = ctx.id
    if (ctx.type === 'toggle') input.setAttribute('role', 'switch')
    input.addEventListener('change', () => void ctx.set(input.checked))
    control.appendChild(input)
    let shown: boolean | undefined
    return {
        element: row,
        setLabel,
        update() {
            const v = !!ctx.value()
            if (v !== shown) input.checked = shown = v
        },
    }
}

/** `dropdown`: a native select of the children (`{label, value}`; the value defaults to the label); children can change */
export const dropdownView: ViewFactory = ctx => {
    const doc = ctx.panel.element.ownerDocument
    const {row, control, setLabel} = labelled(ctx)
    const select = h(doc, 'select', 'ucp-select')
    select.id = ctx.id
    control.appendChild(select)
    let optionConfigs: UiObjectConfig[] = []
    let values: any[] = []
    let shown = -2
    select.addEventListener('change', () => void ctx.set(values[+select.value]))
    return {
        element: row,
        setLabel,
        update() {
            const children = ctx.children()
            if (children.length !== optionConfigs.length || children.some((o, i) => o !== optionConfigs[i])) {
                optionConfigs = children
                values = children.map(o => o.value ?? getOrCall(o.label, o))
                select.replaceChildren(...children.map((o, i) => Object.assign(doc.createElement('option'), {value: String(i), textContent: String(getOrCall(o.label, o) ?? o.value)})))
                shown = -2
            }
            const v = ctx.value()
            const i = values.findIndex(o => o === v || equalsPrimitive(o, v))
            if (i !== shown) select.value = String(shown = i)
        },
    }
}

/**
 * `color`: a swatch over the native picker, and the hex code. A three.js `Color` (anything with `isColor`) stays a
 * colour, a number stays a number (0xrrggbb), a string a string.
 */
export const colorView: ViewFactory = ctx => {
    const doc = ctx.panel.element.ownerDocument
    const {row, control, setLabel} = labelled(ctx)
    const swatch = h(doc, 'span', 'ucp-swatch')
    const picker = h(doc, 'input')
    picker.type = 'color'
    picker.setAttribute('aria-label', ctx.label() + ' picker')
    swatch.appendChild(picker)
    const hex = textField(ctx)
    control.append(swatch, hex)
    /** a value of the type of the binding from a CSS colour */
    const make = (css: string) => {
        const cur = ctx.value()
        if (isColorLike(cur)) return cur.clone().set(css)
        if (typeof cur === 'number') return parseInt(css.slice(1), 16)
        return css
    }
    picker.addEventListener('input', () => void ctx.set(make(picker.value), false))
    picker.addEventListener('change', () => void ctx.set(make(picker.value), true))
    hex.addEventListener('change', () => {
        let t = hex.value.trim()
        if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) {
            if (t[0] !== '#') t = '#' + t
            if (t.length === 4) t = '#' + t[1] + t[1] + t[2] + t[2] + t[3] + t[3]
            void ctx.set(make(t))
        } else if (t && typeof ctx.value() !== 'number') void ctx.set(make(t)) // a CSS colour name
        shown = undefined
        update(true)
    })
    let shown: string | undefined
    const update = (force?: boolean) => {
        const v = colorText(ctx.value())
        if (v === shown) return
        swatch.style.background = v
        if (/^#[0-9a-f]{6}$/i.test(v)) picker.value = v.toLowerCase()
        if (!force && isFocused(hex)) return
        shown = v
        hex.value = v
    }
    return {
        element: row,
        update,
        setLabel(l) {
            setLabel(l)
            picker.setAttribute('aria-label', l + ' picker')
        },
    }
}

const AXES = ['x', 'y', 'z', 'w']

/**
 * `vec`, `vec2`, `vec3`, `vec4`: a number field per component of an object with x, y, z, w (a three.js vector) or of an
 * array. Arrow keys by `stepSize` (default 0.01, Shift ×10); `bounds` apply to each component.
 */
export const vecView: ViewFactory = ctx => {
    const c = ctx.config
    const doc = ctx.panel.element.ownerDocument
    const {row, control, setLabel} = labelled(ctx)
    const v0 = ctx.value()
    const isArray = Array.isArray(v0)
    const n = /^vec([234])$/.exec(ctx.type)?.[1]
    const axes: (string | number)[] = isArray ? v0.map((_: any, i: number) => i)
        : v0 && typeof v0 === 'object' ? AXES.filter(a => typeof v0[a] === 'number') : AXES.slice(0, n ? +n : 3)
    const wrap = h(doc, 'div', 'ucp-vec')
    control.appendChild(wrap)
    const bounds = () => UiConfigMethods.GetBounds(c, true)
    const shown: any[] = axes.map(() => ({}))
    const inputs = axes.map((a, i) => {
        const input = textField(ctx, i === 0 ? ctx.id : ctx.id + '-' + a)
        input.setAttribute('aria-label', ctx.label() + ' ' + (isArray ? a : String(a).toUpperCase()))
        wrap.appendChild(input)
        const set = (value: number) => {
            const {min, max} = bounds()
            const cur = ctx.value()
            const next = Math.min(max, Math.max(min, value))
            if (!cur || cur[a] === next) return
            // a new value: an array copy, a clone (a three.js vector), or a plain object copy ({x, y})
            const v: any = Array.isArray(cur) ? [...cur] : typeof cur.clone === 'function' ? cur.clone() : {...cur}
            v[a] = next
            void ctx.set(v)
        }
        numberKeys(input, () => bounds().step, () => +ctx.value()?.[a] || 0, set, () => {
            shown[i] = {}
            update(true)
        })
        return input
    })
    const update = (force?: boolean) => {
        const v = ctx.value()
        for (let i = 0; i < axes.length; i++) {
            const x = v?.[axes[i]]
            if (x === shown[i] || !force && isFocused(inputs[i])) continue
            shown[i] = x
            inputs[i].value = fmtStep(x, bounds().step)
        }
    }
    return {
        element: row,
        update,
        setLabel(l) {
            setLabel(l)
            inputs.forEach((input, i) => input.setAttribute('aria-label', l + ' ' + (isArray ? axes[i] : String(axes[i]).toUpperCase())))
        },
    }
}

/**
 * `button`: runs `methods.clickButton` (the function of `value` / `property` / `onClick`, with undo when it returns
 * one); disabled while a returned promise runs. Full width, the label is its text.
 */
export const buttonView: ViewFactory = ctx => {
    const doc = ctx.panel.element.ownerDocument
    const row = h(doc, 'div', 'ucp-row')
    const button = h(doc, 'button', 'ucp-button')
    button.type = 'button'
    button.id = ctx.id
    button.textContent = ctx.label()
    row.appendChild(button)
    let busy = false
    let disabled = false
    button.addEventListener('click', e => {
        if (busy) return
        busy = true
        button.disabled = true
        button.setAttribute('aria-busy', 'true')
        ctx.click(e).finally(() => {
            busy = false
            button.disabled = disabled
            button.removeAttribute('aria-busy')
        })
    })
    return {
        element: row,
        setLabel: l => button.textContent = l,
        setDisabled(d, ro) {
            disabled = d || ro
            row.classList.toggle('ucp-disabled', d)
            button.disabled = busy || disabled
        },
    }
}

/** `monitor`: the value as text, read only */
export const monitorView: ViewFactory = ctx => {
    const {row, control, setLabel} = labelled(ctx)
    const out = h(ctx.panel.element.ownerDocument, 'output', 'ucp-monitor')
    out.id = ctx.id
    control.appendChild(out)
    let shown: any = {}
    return {
        element: row,
        setLabel,
        update() {
            const v = ctx.value()
            // a primitive that did not change: no text made; an object (a vector) is compared by its text
            if (v === shown && (v === null || typeof v !== 'object')) return
            shown = v
            const t = valueText(v)
            if (out.textContent !== t) out.textContent = t
        },
    }
}

/** `separator`: a line */
export const separatorView: ViewFactory = ctx => {
    const el = h(ctx.panel.element.ownerDocument, 'div', 'ucp-separator')
    el.setAttribute('role', 'separator')
    return {element: el}
}

/**
 * `image`: a preview slot. The default shows a URL (a string, or an object with `src`) in an `<img>`, and draws an
 * image, canvas or bitmap in a canvas. An app replaces it for its own image types (a texture):
 * `UiConfigPanel.Types.image = ctx => myTexturePreview(ctx)`.
 */
export const imageView: ViewFactory = ctx => {
    const doc = ctx.panel.element.ownerDocument
    const {row, control, setLabel} = labelled(ctx)
    row.classList.add('ucp-row-top')
    const slot = h(doc, 'div')
    slot.style.flex = '1'
    slot.style.minWidth = '0'
    slot.id = ctx.id
    slot.setAttribute('role', 'img')
    slot.setAttribute('aria-label', ctx.label())
    control.appendChild(slot)
    let shown: any = {}
    return {
        element: row,
        setLabel(l) {
            setLabel(l)
            slot.setAttribute('aria-label', l)
        },
        update() {
            const v = ctx.value()
            if (v === shown) return
            shown = v
            const src = typeof v === 'string' ? v : typeof v?.src === 'string' && !(v instanceof HTMLImageElement) ? v.src : undefined
            const drawable = typeof v === 'object' && v && (v instanceof HTMLCanvasElement || v instanceof HTMLImageElement ||
                typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap)
            if (src) {
                const img = h(doc, 'img', 'ucp-image')
                img.alt = ''
                img.src = src
                slot.replaceChildren(img)
            } else if (drawable) {
                const canvas = h(doc, 'canvas', 'ucp-image')
                const w = (v as any).naturalWidth || v.width || 1
                const hgt = (v as any).naturalHeight || v.height || 1
                const s = Math.min(1, 256 / Math.max(w, hgt))
                canvas.width = Math.max(1, Math.round(w * s))
                canvas.height = Math.max(1, Math.round(hgt * s))
                canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height)
                slot.replaceChildren(canvas)
            } else {
                const empty = h(doc, 'div', 'ucp-image ucp-image-empty')
                empty.textContent = 'No image'
                slot.replaceChildren(empty)
            }
        },
    }
}
