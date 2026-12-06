// The number inputs of uiconfig.js/number in Tweakpane: typed expressions with units, the endless drag of the knobs,
// and the unit that the person picks for a type.
import type {BladeController, View} from '@tweakpane/core'
import type {BladeApi} from 'tweakpane'
import {createStyles, css, getOrCall} from 'ts-browser-helpers'
import {UiConfigMethods, UiObjectConfig} from 'uiconfig.js'
import {
    attachNumberDrag,
    NumberExpression,
    numberFieldUnit,
    NumberFieldUnit,
    NumberUnitPreferences,
    suitableNumberStep,
} from 'uiconfig.js/number'

/** The unit of a config's field now (its `unit`, in the unit picked for the type), or undefined without a `unit` */
export function tpFieldUnit(config: UiObjectConfig): NumberFieldUnit | undefined {
    const unit = getOrCall(config.unit)
    if (unit === undefined) return undefined
    return numberFieldUnit(unit, getOrCall(config.unitType))
}

/** The components of a vector value that Tweakpane edits */
const AXES = ['x', 'y', 'z', 'w'] as const

/**
 * A value of the property in the unit the field shows: a number, or the components of a vector in `into` (a plain
 * object that Tweakpane binds, kept between refreshes: Tweakpane writes the components into it)
 */
export function tpToShown(raw: any, u: NumberFieldUnit, into?: Record<string, number>): any {
    if (typeof raw === 'number') return u.toShown(raw)
    if (!raw || typeof raw !== 'object') return raw
    const out = into ?? {}
    for (const a of AXES) if (typeof raw[a] === 'number') out[a] = u.toShown(raw[a])
    return out
}

/**
 * A value in the unit the field shows, for the property: a number, or a new vector (a clone of `raw`, the value of the
 * property) with the components of `shown`
 */
export function tpFromShown(shown: any, raw: any, u: NumberFieldUnit): any {
    if (typeof shown === 'number') return u.fromShown(shown)
    if (!shown || typeof shown !== 'object' || !raw || typeof raw !== 'object') return shown
    const v: any = typeof raw.clone === 'function' ? raw.clone() : {...raw}
    for (const a of AXES) if (typeof shown[a] === 'number' && typeof raw[a] === 'number') v[a] = u.fromShown(shown[a])
    return v
}

/** A key for the unit a field shows: the blade is made again when it changes (its step, format and bounds) */
export function tpUnitKey(config: UiObjectConfig): string {
    const u = tpFieldUnit(config)
    return u ? `${u.unit}|${u.shown}` : ''
}

/** The number text controllers in a value controller of Tweakpane (a number, a slider's text, the axes of a point) */
function numberTextControllers(root: any): any[] {
    const out: any[] = []
    const seen = new Set<any>()
    const visit = (o: any, depth: number) => {
        if (!o || typeof o !== 'object' || seen.has(o) || depth > 4) return
        seen.add(o)
        // a NumberTextController (by its shape: Tweakpane does not export the class from tweakpane)
        if (o.view?.knobElement instanceof HTMLElement && typeof o.value?.setRawValue === 'function') {
            out.push(o)
            return
        }
        for (const [k, v] of Object.entries(o)) {
            if (k === 'view' || k === 'viewProps' || k === 'props' || k === 'value' || k === 'doc') continue
            if (Array.isArray(v)) v.forEach(x => visit(x, depth + 1))
            else visit(v, depth + 1)
        }
    }
    visit(root, 0)
    return out
}

/**
 * Adds the number features to a blade of a number, a slider or a vector (once per blade):
 * - a typed value is evaluated with `NumberExpression.Evaluate` (`2*pi`, `1m 20cm`) before Tweakpane reads it;
 * - the knob of each number (the drag handle on the left of the field) drags endlessly (pointer lock), a step per 10
 *   pixels (the `stepSize`, else a step for the value), Shift 10x, Alt 0.1x, Escape restores the value;
 * - a config with a `unit` gets a select after the field, to pick the unit that the fields of its type show.
 * @param blade - the input blade
 * @param config - its config
 */
export function tpAddNumberFeatures(blade: BladeApi<BladeController<View>>, config: UiObjectConfig) {
    const controller: any = blade.controller_
    const element: HTMLElement = controller.view.element
    if (element.dataset.ucNumber) return
    element.dataset.ucNumber = '1'
    const unit = () => tpFieldUnit(config)

    // typed values: evaluated before Tweakpane's own change listener (on the input) parses them
    element.addEventListener('change', (e: Event) => {
        const input = e.target as HTMLInputElement
        if (!input?.classList?.contains('tp-txtv_i') || !input.closest('.tp-txtv-num')) return
        const u = unit()
        const n = NumberExpression.Evaluate(input.value, {unit: u?.shown, unitType: u?.type})
        if (n !== undefined && isFinite(n)) input.value = String(n)
    }, true)

    // the drag of the knobs, in place of Tweakpane's (which moves from the middle of the knob, and stops at the edges)
    const controllers = numberTextControllers(controller.valueController)
    for (const tc of controllers) {
        const knob: HTMLElement = tc.view.knobElement
        const stop = (e: Event) => {
            if (knob.contains(e.target as Node)) e.stopPropagation()
        }
        // Tweakpane listens to these on the knob (its PointerHandler); a pointerdown that the drag handles prevents the
        // mouse events, but not the touch events
        for (const type of ['mousedown', 'touchstart', 'touchmove', 'touchend'])
            tc.view.element.addEventListener(type, stop, true)
        attachNumberDrag(knob, {
            get: () => tc.value.rawValue,
            set: (v, last) => tc.value.setRawValue(v, {forceEmit: last, last}),
            step: start => {
                const u = unit()
                const step = getOrCall(config.stepSize)
                if (step) return u ? u.stepToShown(step) : step
                const [min, max] = bounds(config, u)
                return suitableNumberStep(start, min, max)
            },
            bounds: () => {
                const [min, max] = bounds(config, unit())
                return min > -Infinity || max < Infinity ? [min, max] : undefined
            },
            disabled: () => !!(controller.viewProps.get('disabled') || getOrCall(config.readOnly)),
        })
    }

    // the unit after the field
    if (config.unit === undefined) return
    const host: HTMLElement | null = controller.view.valueElement ?? element.querySelector('.tp-lblv_v')
    if (!host) return
    const u = unit()
    if (!u?.symbol) return
    addUnitStyles()
    element.classList.add('tp-uc-unit-row')
    const sel = document.createElement('select')
    sel.className = 'tp-uc-unit'
    sel.setAttribute('aria-label', 'Unit')
    const choices = u.choices.length ? u.choices : [{id: '', name: u.symbol, symbol: u.symbol}]
    for (const ch of choices) {
        const o = document.createElement('option')
        o.value = ch.id
        o.textContent = ch.symbol
        o.title = ch.name
        sel.appendChild(o)
    }
    sel.value = u.choices.length ? u.shown ?? '' : ''
    sel.title = u.choices.find(ch => ch.id === u.shown)?.name ?? u.symbol
    sel.disabled = u.choices.length < 2
    // another pick: the renderer draws the fields of the type again (see UiConfigRendererTweakpane)
    sel.addEventListener('change', () => {
        const now = unit()
        if (now?.type && sel.value) NumberUnitPreferences.Set(now.type, sel.value)
    })
    host.appendChild(sel)
}

/** The bounds of a config in the unit its field shows: unbounded without `bounds`, except a slider (0 to 1) */
function bounds(config: UiObjectConfig, u?: NumberFieldUnit): [number, number] {
    const {min, max} = UiConfigMethods.GetBounds(config, config.type !== 'slider')
    return u ? [u.toShown(min), u.toShown(max)] : [min, max]
}

/** The style of the unit select, added to the document once */
function addUnitStyles() {
    if (document.querySelector('style[data-uiconfig-tweakpane=unit]')) return
    createStyles(css`
      .tp-uc-unit-row > .tp-lblv_v { display: flex; align-items: center; gap: 2px; }
      .tp-uc-unit-row > .tp-lblv_v > :first-child { flex: 1; min-width: 0; }
      .tp-uc-unit {
        flex: none; max-width: 44px; height: var(--bld-us, 20px); padding: 0 2px; border: 0; border-radius: var(--elm-br, 2px);
        background: transparent; color: var(--lbl-fg, var(--tp-label-foreground-color, #aaa)); font: inherit; font-size: 11px;
        text-align: center; text-align-last: center; appearance: none; -webkit-appearance: none; cursor: pointer; outline: none;
      }
      .tp-uc-unit:hover:not(:disabled), .tp-uc-unit:focus-visible { background: var(--in-bg, var(--tp-input-background-color, #333));
        color: var(--in-fg, var(--tp-input-foreground-color, #eee)); }
      .tp-uc-unit:disabled { cursor: default; opacity: 1; }
      .tp-uc-unit option { color: initial; }
    `).dataset.uiconfigTweakpane = 'unit'
}
