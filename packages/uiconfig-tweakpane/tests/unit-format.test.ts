// @vitest-environment happy-dom
import {afterEach, describe, expect, it} from 'vitest'
import type {UiObjectConfig} from 'uiconfig.js'
import {NumberUnitPreferences} from 'uiconfig.js/number'
import {UiConfigRendererTweakpane} from '../src'

/** The text of the first number field of the panel */
const fieldText = (renderer: UiConfigRendererTweakpane) => ((renderer as any)._root.element as HTMLElement).querySelector('input')!.value

describe('a number field with a unit and no stepSize', () => {
    afterEach(() => NumberUnitPreferences.Reset())

    it('shows small values in the picked unit, and no conversion noise', () => {
        NumberUnitPreferences.Persist = false
        const target = {d: 1, a: Math.PI * 2}
        NumberUnitPreferences.Set('distance', 'km')
        const renderer = new UiConfigRendererTweakpane(document.body, {autoPostFrame: false}, false)
        const config: UiObjectConfig = {type: 'number', label: 'd', property: [target, 'd'], unit: 'm'}
        renderer.appendChild(config)
        renderer.refreshQueue('postFrame')
        expect(fieldText(renderer)).toBe('0.001') // 1 m in km; was 0.00
        renderer.removeChild(config)
        NumberUnitPreferences.Set('distance', 'cm')
        const config2: UiObjectConfig = {type: 'number', label: 'a', property: [target, 'a'], unit: 'm'}
        renderer.appendChild(config2)
        renderer.refreshQueue('postFrame')
        expect(fieldText(renderer)).toBe('628.319') // 2π m in cm: not 628.318530718
        renderer.unmount()
    })
})
