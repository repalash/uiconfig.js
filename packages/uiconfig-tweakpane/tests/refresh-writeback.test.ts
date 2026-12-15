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
})
