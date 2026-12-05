import {describe, expect, it} from 'vitest'
import * as ours from '../src/components/numericInputUtils'
import * as blueprint from '@blueprintjs/core/src/components/forms/numericInputUtils'

// The cached copy must give the same results as Blueprint's
const locales = [undefined, 'en-US', 'de-DE', 'fr-FR', 'ar-EG', 'hi-IN-u-nu-deva', 'ja-JP', 'ru-RU']
const numbers = [0, 1, -1, 1.9, 0.1 + 0.2, 1234567.891, -0.000123, 1e21, 5.2394873, Number.MAX_SAFE_INTEGER]
const strings = ['', '1', '1.5', '1,5', '1e6', '-3.25', 'abc', '١٢٣', '１２３', '12 345,6', '1.234.567,89', '+.', 'E']

describe('numericInputUtils', () => {
    for (const locale of locales) {
        it(`matches Blueprint for ${locale}`, () => {
            for (const n of numbers) {
                expect(ours.toLocaleString(n, locale)).toBe(blueprint.toLocaleString(n, locale))
                for (const [min, max] of [[undefined, undefined], [0, 1], [-10, 10]] as const)
                    expect(ours.clampValue(n, min, max)).toBe(blueprint.clampValue(n, min, max))
            }
            const all = [...strings, ...numbers.map(n => blueprint.toLocaleString(n, locale))]
            for (const s of all) {
                expect(ours.parseStringToStringNumber(s, locale)).toBe(blueprint.parseStringToStringNumber(s, locale))
                expect(ours.isValueNumeric(s, locale)).toBe(blueprint.isValueNumeric(s, locale))
                expect(ours.sanitizeNumericInput(s, locale)).toBe(blueprint.sanitizeNumericInput(s, locale))
                const e = {key: s.slice(0, 1) || 'Backspace'} as any
                expect(ours.isValidNumericKeyboardEvent(e, locale)).toBe(blueprint.isValidNumericKeyboardEvent(e, locale))
            }
            expect(ours.getValueOrEmptyValue(undefined)).toBe(blueprint.getValueOrEmptyValue(undefined))
        })
    }
    it('throws like Blueprint when max < min', () => {
        expect(() => ours.clampValue(1, 2, 0)).toThrow()
    })
})
