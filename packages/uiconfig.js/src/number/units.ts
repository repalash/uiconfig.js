/**
 * A unit of a numeric value: how to convert it to and from the base unit of its type (metres for `distance`, radians for
 * `angle`, ...). Ported from uiconfig-blueprint's numberUnits.
 */
export interface NumberUnit {
    /** The name to show, like "Centimeters" */
    name: string
    /** The short text after a value, like "cm" or "°" */
    symbol: string
    /** Other texts a person can type after a value for this unit (the id and the symbol always work) */
    aliases?: string[]
    /** A value in this unit, in the base unit of the type */
    toBase: (value: number) => number
    /** A value in the base unit of the type, in this unit */
    fromBase: (value: number) => number
}

const own = <T>(o: Record<string, T> | undefined, key: string): T | undefined =>
    o && Object.prototype.hasOwnProperty.call(o, key) ? o[key] : undefined

const scale = (name: string, symbol: string, factor: number, aliases?: string[]): NumberUnit =>
    ({name, symbol, aliases, toBase: v => v * factor, fromBase: v => v / factor})

/**
 * The units, by type and then by id. The first unit of a type is its base unit. Add a type or a unit by assigning to it
 * (`numberUnits.distance.um = {...}`), before the UI that uses it is drawn.
 */
export const numberUnits: Record<string, Record<string, NumberUnit>> = {
    distance: {
        m: scale('Meters', 'm', 1),
        cm: scale('Centimeters', 'cm', 0.01),
        mm: scale('Millimeters', 'mm', 0.001),
        km: scale('Kilometers', 'km', 1000),
        in: scale('Inches', 'in', 0.0254, ['"']),
        ft: scale('Feet', 'ft', 0.3048, ['\'']),
        mi: scale('Miles', 'mi', 1609.344),
    },
    angle: {
        rad: scale('Radians', 'rad', 1),
        deg: scale('Degrees', '°', Math.PI / 180, ['°']),
        grad: scale('Gradians', 'grad', Math.PI / 200),
        turn: scale('Turns', 'turn', 2 * Math.PI),
    },
    /* eslint-disable @typescript-eslint/naming-convention */
    temperature: {
        C: {name: 'Celsius', symbol: '°C', aliases: ['celsius'], toBase: v => v, fromBase: v => v},
        F: {name: 'Fahrenheit', symbol: '°F', aliases: ['fahrenheit'], toBase: v => (v - 32) * 5 / 9, fromBase: v => v * 9 / 5 + 32},
        K: {name: 'Kelvin', symbol: 'K', aliases: ['kelvin'], toBase: v => v - 273.15, fromBase: v => v + 273.15},
    },
    /* eslint-enable @typescript-eslint/naming-convention */
    pixel: {
        px: scale('Pixels', 'px', 1),
        dp: {
            name: 'Density-independent pixels', symbol: 'dp',
            toBase: v => v * (globalThis.devicePixelRatio || 1),
            fromBase: v => v / (globalThis.devicePixelRatio || 1),
        },
    },
}

/** A unit found in {@link numberUnits}: its id, its type and the unit */
export interface FoundNumberUnit {
    id: string
    type: string
    unit: NumberUnit
}

/**
 * Finds a unit by its id, or also by its symbol or an alias with `byText`.
 * @param id - the id (or typed text)
 * @param type - only in this type; else the first type that has it
 * @param byText - also match the symbol and the aliases (for typed values)
 */
export function findNumberUnit(id: string | undefined, type?: string, byText = false): FoundNumberUnit | undefined {
    if (!id) return undefined
    const types = type ? own(numberUnits, type) ? [type] : [] : Object.keys(numberUnits)
    for (const t of types) {
        const unit = own(numberUnits[t], id)
        if (unit) return {id, type: t, unit}
    }
    if (!byText) return undefined
    for (const t of types) {
        for (const [uid, unit] of Object.entries(numberUnits[t]))
            if (unit.symbol === id || unit.aliases?.includes(id)) return {id: uid, type: t, unit}
    }
    return undefined
}

/**
 * Converts a value between two units of the same type. Returns the value as it is when a unit is unknown or the types
 * differ.
 */
export function convertNumberUnit(value: number, from: string | undefined, to: string | undefined, type?: string): number {
    if (!from || !to || from === to) return value
    const f = findNumberUnit(from, type)
    const t = findNumberUnit(to, f?.type ?? type)
    if (!f || !t || f.type !== t.type) return value
    return t.unit.fromBase(f.unit.toBase(value))
}

/**
 * The unit that each type is shown in, as the person picked it (for example centimetres for every `distance` field).
 * Kept in `localStorage` (key {@link StorageKey}) when it is there and {@link Persist} is true. Renderers read
 * {@link ShownUnit} and listen with {@link Subscribe} to draw the fields again.
 */
export class NumberUnitPreferences {
    /** Keep the picks in `localStorage` */
    static Persist = true
    static StorageKey = 'uiconfig.numberUnits'
    private static _cache?: Record<string, string>
    private static _listeners = new Set<(type: string) => void>()

    private static get _picks(): Record<string, string> {
        if (this._cache) return this._cache
        let stored: Record<string, string> = {}
        try {
            if (this.Persist && typeof localStorage !== 'undefined') stored = JSON.parse(localStorage.getItem(this.StorageKey) || '{}') || {}
        } catch {
            stored = {}
        }
        if (typeof stored !== 'object') stored = {}
        return this._cache = stored
    }

    /** The unit picked for a type, if any */
    static Get(type: string): string | undefined {
        const id = own(this._picks, type)
        return typeof id === 'string' && own(own(numberUnits, type), id) ? id : undefined
    }

    /** Picks the unit that a type is shown in (undefined: each field shows its own unit) */
    static Set(type: string, id: string | undefined) {
        if (id === undefined) delete this._picks[type]
        else this._picks[type] = id
        try {
            if (this.Persist && typeof localStorage !== 'undefined') localStorage.setItem(this.StorageKey, JSON.stringify(this._picks))
        } catch {
            // storage full or blocked: the pick stays for this page
        }
        this._listeners.forEach(l => l(type))
    }

    /**
     * The unit to show a value in: the pick for its type, else its own unit.
     * @param unit - the unit of the value (config.unit)
     * @param type - config.unitType
     */
    static ShownUnit(unit: string | undefined, type?: string): string | undefined {
        const found = findNumberUnit(unit, type)
        if (!found) return unit
        return this.Get(found.type) ?? found.id
    }

    /** Calls the listener with the type when a pick changes. Returns the function that removes it. */
    static Subscribe(listener: (type: string) => void): () => void {
        this._listeners.add(listener)
        return () => this._listeners.delete(listener)
    }

    /** Forgets the picks of this page (the stored ones are read again) */
    static Reset() {
        this._cache = undefined
    }
}
