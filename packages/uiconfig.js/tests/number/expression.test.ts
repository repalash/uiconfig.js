import {afterEach, describe, expect, test} from 'vitest'
import {
    convertNumberUnit,
    evaluateNumberExpression as ev,
    findNumberUnit,
    NumberExpression,
    NumberUnitPreferences,
    numberFieldUnit,
    numberKeyStep,
    numberDragStep,
    numberUnits,
} from '../../src/number'

describe('evaluateNumberExpression', () => {
    test('plain numbers', () => {
        expect(ev('42')).toBe(42)
        expect(ev(' -1.5 ')).toBe(-1.5)
        expect(ev('.5')).toBe(0.5)
        expect(ev('1e3')).toBe(1000)
        expect(ev('2.5E-2')).toBe(0.025)
        expect(ev('1,5')).toBe(1.5) // a decimal comma
        expect(ev('-0,25')).toBe(-0.25)
        expect(ev('max(1,5)')).toBe(5)
        expect(ev('1,5,2')).toBeUndefined()
    })
    test('empty and invalid text', () => {
        expect(ev('')).toBeUndefined()
        expect(ev('   ')).toBeUndefined()
        expect(ev('abc')).toBeUndefined()
        expect(ev('2 +')).toBeUndefined()
        expect(ev('3 4')).toBeUndefined() // a compound, not a value
        expect(ev('0/0')).toBeUndefined() // NaN
        expect(ev('"text"')).toBeUndefined()
        expect(ev('true')).toBeUndefined()
    })
    test('precedence, not left to right', () => {
        expect(ev('2+3*4')).toBe(14)
        expect(ev('(2+3)*4')).toBe(20)
        expect(ev('10-4-3')).toBe(3)
        expect(ev('2**3')).toBe(8)
        expect(ev('7 % 4')).toBe(3)
        expect(ev('6 × 2 ÷ 3')).toBe(4)
    })
    test('^ is a power, before a sign and from the right', () => {
        expect(ev('2^10')).toBe(1024)
        expect(ev('-2^2')).toBe(-4)
        expect(ev('-2**2')).toBe(-4)
        expect(ev('(-2)^2')).toBe(4)
        expect(ev('2^3^2')).toBe(512)
        expect(ev('2*-3^2')).toBe(-18)
        expect(ev('2^-1')).toBe(0.5)
    })
    test('constants and functions', () => {
        expect(ev('pi')).toBe(Math.PI)
        expect(ev('2π')).toBeUndefined() // no implicit multiplication
        expect(ev('2*pi')).toBe(2 * Math.PI)
        expect(ev('tau/4')).toBe(Math.PI / 2)
        expect(ev('sqrt(16) + abs(-2)')).toBe(6)
        expect(ev('max(1, 5, 3)')).toBe(5)
        expect(ev('clamp(5, 0, 1)')).toBe(1)
        expect(ev('mod(-1, 3)')).toBe(2)
        expect(ev('log2(8)')).toBe(3)
        expect(ev('atan2(1, 1)')).toBe(Math.PI / 4)
        expect(ev('lerp(0, 10, 0.25)')).toBe(2.5)
        expect(ev('min (2, 3)')).toBe(2)
    })
    test('functions can be added', () => {
        NumberExpression.Functions.double = v => v * 2
        try {
            expect(ev('double(4)')).toBe(8)
        } finally {
            delete NumberExpression.Functions.double
        }
        expect(ev('double(4)')).toBeUndefined()
    })
    test('abbreviations', () => {
        expect(ev('2k')).toBe(2000)
        expect(ev('1.5K')).toBe(1500)
        expect(ev('3M')).toBe(3e6)
        expect(ev('3m')).toBe(3e6)
        expect(ev('1b')).toBe(1e9)
        expect(ev('2k + 500')).toBe(2500)
        expect(ev('2k^2')).toBe(4e6)
        expect(ev('-2k')).toBe(-2000)
    })
    test('no access to anything but numbers', () => {
        for (const t of [
            'constructor', 'toString', '__proto__', 'Math.PI', 'this', 'globalThis', 'window', 'alert(1)', 'x.y',
            '[1]', '1 ? 2 : 3', 'process.exit()', 'pi.constructor', 'Function("return 1")()', 'max.call(0, 1)',
            '__unit(2, "constructor")', '__unit(2, 5)', '__group(1, 2)', 'a = 1', '1, 2', '!0', '~1', '1 | 2',
            '1 == 1', 'hasOwnProperty("pi")',
        ]) expect(ev(t, {unit: 'm'}), t).toBeUndefined()
    })
})

describe('units in typed values', () => {
    test('distance', () => {
        expect(ev('2.5cm', {unit: 'm'})).toBeCloseTo(0.025)
        expect(ev('2.5 cm', {unit: 'm'})).toBeCloseTo(0.025)
        expect(ev('1m', {unit: 'cm'})).toBeCloseTo(100)
        expect(ev('3', {unit: 'cm'})).toBe(3) // no unit: the field's unit
        expect(ev('1in', {unit: 'mm'})).toBeCloseTo(25.4)
        expect(ev('1"', {unit: 'mm'})).toBeCloseTo(25.4)
        expect(ev('2\'', {unit: 'in'})).toBeCloseTo(24)
        expect(ev('1km + 50m', {unit: 'm'})).toBeCloseTo(1050)
        expect(ev('2cm * 3', {unit: 'mm'})).toBeCloseTo(60)
    })
    test('units side by side add up', () => {
        expect(ev('1m 20cm', {unit: 'cm'})).toBeCloseTo(120)
        expect(ev('1m20cm', {unit: 'cm'})).toBeCloseTo(120)
        expect(ev('5\'10"', {unit: 'in'})).toBeCloseTo(70)
        expect(ev('2 * 1m 20cm', {unit: 'cm'})).toBeCloseTo(220) // 2*100 + 20: the sum is not grouped
        expect(ev('max(1, 2) 3cm', {unit: 'cm'})).toBeUndefined()
    })
    test('m is a metre in a distance field, a million elsewhere', () => {
        expect(ev('2m', {unit: 'cm'})).toBeCloseTo(200)
        expect(ev('2m', {unit: 'deg'})).toBe(2e6)
        expect(ev('2mm', {unit: 'm'})).toBeCloseTo(0.002)
        expect(ev('2k', {unit: 'm'})).toBe(2000) // still an abbreviation
    })
    test('angle', () => {
        expect(ev('180deg', {unit: 'rad'})).toBeCloseTo(Math.PI)
        expect(ev('90°', {unit: 'rad'})).toBeCloseTo(Math.PI / 2)
        expect(ev('pi rad', {unit: 'deg'})).toBeUndefined() // a unit goes after a number
        expect(ev('1rad', {unit: 'deg'})).toBeCloseTo(180 / Math.PI)
        expect(ev('0.5turn', {unit: 'deg'})).toBeCloseTo(180)
        expect(ev('degrees(pi)', {unit: 'deg'})).toBeCloseTo(180) // not deg + rees
    })
    test('temperature', () => {
        expect(ev('212F', {unit: 'C'})).toBeCloseTo(100)
        expect(ev('0°C', {unit: 'K'})).toBeCloseTo(273.15)
    })
    test('a signed temperature converts with its sign (the conversion has an offset)', () => {
        expect(ev('-40F', {unit: 'C'})).toBeCloseTo(-40)
        expect(ev('-40°F', {unit: 'C'})).toBeCloseTo(-40)
        expect(ev('+50F', {unit: 'C'})).toBeCloseTo(10)
        expect(ev('2 * -40F', {unit: 'C'})).toBeCloseTo(-80)
        expect(ev('-(212F)', {unit: 'C'})).toBeCloseTo(-100) // a group is converted first, then negated
        expect(ev('-2cm', {unit: 'm'})).toBeCloseTo(-0.02)
    })
    test('a unit of another type does not parse', () => {
        expect(ev('2cm', {unit: 'deg'})).toBeUndefined()
        expect(ev('2cm')).toBeUndefined()
        expect(ev('45deg', {unit: 'm'})).toBeUndefined()
    })
    test('names that end in a digit are not numbers with a unit', () => {
        expect(ev('log2(8)', {unit: 'm'})).toBe(3)
        expect(ev('log10(100)k')).toBeUndefined()
    })
    test('the evaluator can be replaced', () => {
        const evaluate = NumberExpression.Evaluate
        NumberExpression.Evaluate = text => text === 'answer' ? 42 : undefined
        try {
            expect(NumberExpression.Evaluate('answer')).toBe(42)
        } finally {
            NumberExpression.Evaluate = evaluate
        }
        expect(NumberExpression.Evaluate('1+1')).toBe(2)
    })
})

describe('NumberUnits', () => {
    test('findNumberUnit', () => {
        expect(findNumberUnit('cm')).toMatchObject({id: 'cm', type: 'distance'})
        expect(findNumberUnit('°')).toBeUndefined()
        expect(findNumberUnit('°', undefined, true)).toMatchObject({id: 'deg', type: 'angle'})
        expect(findNumberUnit('cm', 'angle')).toBeUndefined()
        expect(findNumberUnit('toString')).toBeUndefined()
        expect(findNumberUnit('m', 'constructor')).toBeUndefined()
        expect(findNumberUnit(undefined)).toBeUndefined()
    })
    test('convertNumberUnit', () => {
        expect(convertNumberUnit(1, 'm', 'cm')).toBeCloseTo(100)
        expect(convertNumberUnit(Math.PI, 'rad', 'deg')).toBeCloseTo(180)
        expect(convertNumberUnit(5, 'm', 'deg')).toBe(5) // other types: as it is
        expect(convertNumberUnit(5, 'x', 'cm')).toBe(5)
        expect(convertNumberUnit(5, undefined, 'cm')).toBe(5)
        // round trip
        expect(convertNumberUnit(convertNumberUnit(12.34, 'ft', 'mm'), 'mm', 'ft')).toBeCloseTo(12.34, 10)
    })
    test('a unit can be added', () => {
        numberUnits.distance.um = {name: 'Micrometers', symbol: 'µm', toBase: v => v * 1e-6, fromBase: v => v / 1e-6}
        try {
            expect(ev('500um', {unit: 'mm'})).toBeCloseTo(0.5)
            expect(ev('500µm', {unit: 'mm'})).toBeCloseTo(0.5)
        } finally {
            delete numberUnits.distance.um
        }
    })
})

describe('NumberUnitPreferences', () => {
    const store = new Map<string, string>()
    const g = globalThis as any
    afterEach(() => {
        delete g.localStorage
        store.clear()
        NumberUnitPreferences.Persist = true
        NumberUnitPreferences.Reset()
    })
    const fakeStorage = () => {
        g.localStorage = {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
        }
    }
    test('the shown unit is the pick for the type, else the own unit', () => {
        expect(NumberUnitPreferences.ShownUnit('m')).toBe('m')
        NumberUnitPreferences.Set('distance', 'cm')
        expect(NumberUnitPreferences.ShownUnit('m')).toBe('cm')
        expect(NumberUnitPreferences.ShownUnit('mm')).toBe('cm')
        expect(NumberUnitPreferences.ShownUnit('deg')).toBe('deg')
        expect(NumberUnitPreferences.ShownUnit('custom')).toBe('custom') // not in NumberUnits
        expect(NumberUnitPreferences.ShownUnit(undefined)).toBeUndefined()
        NumberUnitPreferences.Set('distance', undefined)
        expect(NumberUnitPreferences.ShownUnit('mm')).toBe('mm')
    })
    test('an unknown pick is ignored', () => {
        NumberUnitPreferences.Set('distance', 'parsec')
        expect(NumberUnitPreferences.Get('distance')).toBeUndefined()
        expect(NumberUnitPreferences.Get('toString')).toBeUndefined()
    })
    test('listeners', () => {
        const calls: string[] = []
        const off = NumberUnitPreferences.Subscribe(t => calls.push(t))
        NumberUnitPreferences.Set('angle', 'deg')
        off()
        NumberUnitPreferences.Set('angle', 'rad')
        expect(calls).toEqual(['angle'])
    })
    test('kept in localStorage', () => {
        fakeStorage()
        NumberUnitPreferences.Reset()
        NumberUnitPreferences.Set('distance', 'mm')
        expect(JSON.parse(store.get(NumberUnitPreferences.StorageKey)!)).toEqual({distance: 'mm'})
        NumberUnitPreferences.Reset()
        expect(NumberUnitPreferences.Get('distance')).toBe('mm')
    })
    test('not kept with persist false, and broken storage is ignored', () => {
        fakeStorage()
        NumberUnitPreferences.Persist = false
        NumberUnitPreferences.Reset()
        NumberUnitPreferences.Set('distance', 'mm')
        expect(store.size).toBe(0)
        NumberUnitPreferences.Persist = true
        store.set(NumberUnitPreferences.StorageKey, '{bad json')
        NumberUnitPreferences.Reset()
        expect(NumberUnitPreferences.Get('distance')).toBeUndefined()
        g.localStorage.setItem = () => {
            throw new Error('full')
        }
        expect(() => NumberUnitPreferences.Set('distance', 'cm')).not.toThrow()
        expect(NumberUnitPreferences.Get('distance')).toBe('cm')
    })
})

describe('numberFieldUnit', () => {
    afterEach(() => NumberUnitPreferences.Reset())
    test('a unit in numberUnits, shown in the pick', () => {
        let f = numberFieldUnit('m')
        expect(f).toMatchObject({unit: 'm', type: 'distance', shown: 'm', symbol: 'm'})
        expect(f.choices.map(c => c.id)).toEqual(['m', 'cm', 'mm', 'km', 'in', 'ft', 'mi'])
        expect(f.toShown(2)).toBe(2)
        NumberUnitPreferences.Set('distance', 'cm')
        f = numberFieldUnit('m')
        expect(f).toMatchObject({shown: 'cm', symbol: 'cm'})
        expect(f.toShown(2)).toBeCloseTo(200)
        expect(f.fromShown(50)).toBeCloseTo(0.5)
        expect(f.stepToShown(0.01)).toBe(1)
        expect(f.fromShown(120)).toBe(1.2) // no float noise
        expect(f.fromShown(-83)).toBe(-0.83)
        expect(f.toShown(0.07)).toBe(7)
        NumberUnitPreferences.Set('distance', undefined)
    })
    test('a step has no offset', () => {
        NumberUnitPreferences.Set('temperature', 'F')
        const f = numberFieldUnit('C')
        expect(f.toShown(100)).toBeCloseTo(212)
        expect(f.stepToShown(1)).toBe(1.8)
        NumberUnitPreferences.Set('temperature', undefined)
    })
    test('another unit: shown as it is', () => {
        const f = numberFieldUnit('kg')
        expect(f).toMatchObject({unit: 'kg', symbol: 'kg', choices: []})
        expect(f.toShown(3)).toBe(3)
        expect(numberFieldUnit()).toMatchObject({symbol: undefined, choices: []})
    })
})

describe('numberKeyStep', () => {
    const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({key: k, shiftKey: false, altKey: false, ...mods}) as KeyboardEvent
    test('arrows, Shift and Alt', () => {
        expect(numberKeyStep(key('ArrowUp'), 1, 0.1)).toBe(1.1)
        expect(numberKeyStep(key('ArrowDown'), 1, 0.1)).toBe(0.9)
        expect(numberKeyStep(key('ArrowUp', {shiftKey: true}), 1, 0.1)).toBe(2)
        expect(numberKeyStep(key('ArrowUp', {altKey: true}), 1, 0.1)).toBe(1.01)
        expect(numberKeyStep(key('ArrowUp'), 0.2, 0.1)).toBe(0.3) // no float noise
        expect(numberKeyStep(key('Enter'), 1, 0.1)).toBeUndefined()
    })
})

describe('numberDragStep', () => {
    afterEach(() => NumberUnitPreferences.Reset())
    test('the stepSize, 1 for whole numbers, else a step for the value, in the shown unit', () => {
        NumberUnitPreferences.Persist = false
        const m = numberFieldUnit('m')
        expect(numberDragStep(1.5, m, 0.01)).toBe(0.01)
        expect(numberDragStep(1.5, m)).toBe(0.1)
        expect(numberDragStep(1.5, m, undefined, 0, 1)).toBe(0.1)
        expect(numberDragStep(0, m, undefined, 0, 0.1)).toBe(0.01)
        expect(numberDragStep(4, m, 0.5, -Infinity, Infinity, true)).toBe(1)
        NumberUnitPreferences.Set('distance', 'cm')
        const cm = numberFieldUnit('m')
        expect(numberDragStep(150, cm, 0.01)).toBe(1)
        expect(numberDragStep(150, cm)).toBe(10) // nice in centimetres
        expect(numberDragStep(150, cm, undefined, 0, 0.5)).toBe(1) // a tenth of 50 cm, as a power of 10
        NumberUnitPreferences.Set('distance', undefined)
        NumberUnitPreferences.Persist = true
    })
})
