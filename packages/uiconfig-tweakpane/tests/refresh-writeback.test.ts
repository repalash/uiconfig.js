// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest'
import {JSUndoManager} from 'ts-browser-helpers'
import type {UiObjectConfig} from 'uiconfig.js'
import {UiConfigRendererTweakpane} from '../src'

describe('a refresh of a field', () => {
    it('does not write back the value that the step makes of it, and records no undo step', () => {
        const target = {radius: 0.6}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const config: UiObjectConfig = {type: 'slider', label: 'Radius', property: [target, 'radius'], bounds: [0, 1], stepSize: 0.01}
        const renderer = new UiConfigRendererTweakpane(document.body, {autoPostFrame: false}, um)
        renderer.appendChild(config)
        renderer.refreshQueue('postFrame')
        // the app changes the value (0.7 is 0.7000000000000001 on a step of 0.01), then refreshes its config
        target.radius = 0.7
        config.uiRefresh?.(false, 'postFrame')
        renderer.refreshQueue('postFrame')
        expect(target.radius).toBe(0.7)
        expect(um.stack).toHaveLength(0)

        // an edit in the field still sets the property, with an undo step
        const field = ((renderer as any)._root.element as HTMLElement).querySelector('input')!
        field.value = '0.5'
        field.dispatchEvent(new Event('change'))
        expect(target.radius).toBe(0.5)
        expect(um.stack).toHaveLength(1)
    })

    it('keeps every digit the field allows: large integers, small steps, a max off the step; no noise with a min off it', () => {
        const target = {big: 0, small: 0, off: 0, top: 0}
        const renderer = new UiConfigRendererTweakpane(document.body, {autoPostFrame: false}, false)
        const fields: UiObjectConfig[] = [
            {type: 'slider', label: 'Big', property: [target, 'big'], bounds: [0, 2e12], stepSize: 1},
            {type: 'slider', label: 'Small', property: [target, 'small'], bounds: [0, 1], stepSize: 1e-13},
            {type: 'slider', label: 'Off', property: [target, 'off'], bounds: [0.005, 1], stepSize: 0.01},
            {type: 'slider', label: 'Top', property: [target, 'top'], bounds: [0, 0.96], stepSize: 0.1},
        ]
        fields.forEach(f => renderer.appendChild(f))
        renderer.refreshQueue('postFrame')
        const inputs = ((renderer as any)._root.element as HTMLElement).querySelectorAll('input')
        const type = (i: number, text: string) => { inputs[i].value = text; inputs[i].dispatchEvent(new Event('change')) }
        type(0, '1000000000001')
        type(1, '0.1234567890123')
        type(2, '0.705')
        type(3, '0.99') // clamped to the max, 0.96, which is not on the step
        // Tweakpane snaps to the multiples of the step (from 0, not from the min): 0.705 is 0.71, without noise
        expect(target).toEqual({big: 1000000000001, small: 0.1234567890123, off: 0.71, top: 0.96})
    })
})
