import {findNumberUnit, numberUnits, NumberUnitPreferences} from './units'
import {roundDecimals, stepDecimals, suitableNumberStep} from './numberDrag'

/** A number with 12 significant digits */
const precise = (v: number) => Number.isFinite(v) ? Number(v.toPrecision(12)) : v

/** A unit that a person can pick for a field (see {@link NumberFieldUnit.choices}) */
export interface NumberUnitChoice {
    id: string
    name: string
    symbol: string
}

/**
 * The unit of a numeric field, for a renderer: the unit it shows (the person's pick for the type, see
 * {@link NumberUnitPreferences}) and the conversions between it and the unit of the value (`config.unit`).
 */
export interface NumberFieldUnit {
    /** The unit of the value (`config.unit`) */
    unit?: string
    /** The type of the unit in `numberUnits`, when it is one of them */
    type?: string
    /** The unit the field shows */
    shown?: string
    /** The text after the value: the symbol of the shown unit (or `config.unit` as it is, when it is not in `numberUnits`) */
    symbol?: string
    /** The units the person can pick from (the units of the type; empty for a unit that is not in `numberUnits`) */
    choices: NumberUnitChoice[]
    /** A value of the property in the shown unit (converted: with 12 significant digits) */
    toShown(value: number): number
    /** A value in the shown unit for the property (converted: with 12 significant digits) */
    fromShown(value: number): number
    /** A difference (a step) of the property in the shown unit, rounded to 12 significant digits */
    stepToShown(step: number): number
}

/**
 * The unit of a numeric field (see {@link NumberFieldUnit}). Read it again when the pick changes
 * ({@link NumberUnitPreferences.Subscribe}).
 * @param unit - `config.unit`
 * @param unitType - `config.unitType`
 */
export function numberFieldUnit(unit?: string, unitType?: string): NumberFieldUnit {
    const found = findNumberUnit(unit, unitType)
    if (!found) {
        const same = (v: number) => v
        return {unit, symbol: unit || undefined, shown: unit, choices: [], toShown: same, fromShown: same, stepToShown: same}
    }
    const shownId = NumberUnitPreferences.ShownUnit(found.id, found.type) ?? found.id
    const shown = numberUnits[found.type][shownId] ?? found.unit
    // a converted value has 12 significant digits: no float noise (120 cm is 1.2 m, not 1.2000000000000002)
    const toShown = (v: number) => shownId === found.id ? v : precise(shown.fromBase(found.unit.toBase(v)))
    const fromShown = (v: number) => shownId === found.id ? v : precise(found.unit.fromBase(shown.toBase(v)))
    return {
        unit: found.id, type: found.type, shown: shownId, symbol: shown.symbol,
        choices: Object.entries(numberUnits[found.type]).map(([id, u]) => ({id, name: u.name, symbol: u.symbol})),
        toShown, fromShown,
        // a difference: no offset (temperature)
        stepToShown: step => shownId === found.id ? step : precise(Math.abs(toShown(step) - toShown(0))),
    }
}

/**
 * The change of a number for a key press in its field: ArrowUp and ArrowDown change it by the step, 10 steps with
 * Shift, a tenth with Alt. Returns undefined for other keys.
 * @param value - the value now
 * @param step - the step of the field
 */
export function numberKeyStep(e: KeyboardEvent, value: number, step: number): number | undefined {
    const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    if (!dir) return undefined
    const s = (step || 1) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1)
    return roundDecimals(value + dir * s, stepDecimals(s))
}

/**
 * The step of a drag of a numeric field (one step per 10 pixels, see `attachNumberDrag`), in the unit the field shows:
 * the `stepSize` of the config, else 1 for whole numbers, else a step for the value at the start of the drag and the
 * bounds ({@link suitableNumberStep}, in the shown unit: 0.1 cm for 1.5 cm).
 * @param start - the value at the start of the drag, in the shown unit
 * @param unit - the unit of the field
 * @param stepSize - the `stepSize` of the config (in the unit of the property)
 * @param min - the lower bound, in the unit of the property
 * @param max - the upper bound, in the unit of the property
 * @param integer - the field takes whole numbers
 */
export function numberDragStep(start: number, unit: NumberFieldUnit, stepSize?: number, min = -Infinity, max = Infinity, integer = false): number {
    if (integer) return unit.stepToShown(Math.max(1, stepSize || 1))
    if (stepSize) return unit.stepToShown(stepSize)
    return suitableNumberStep(start, unit.toShown(min), unit.toShown(max))
}
