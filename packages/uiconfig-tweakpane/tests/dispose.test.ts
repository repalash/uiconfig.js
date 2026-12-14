// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest'
import type {UiObjectConfig} from 'uiconfig.js'
import {UiConfigRendererTweakpane} from '../src'

/** The listeners on the panel's `globalDisabled`: one per blade whose parent is the panel */
function rootObservers(renderer: UiConfigRendererTweakpane) {
    const emitter = (renderer as any)._root.controller_.viewProps.globalDisabled.emitter
    return (emitter.observers_.change ?? []).length as number
}

function folder(label: string): UiObjectConfig {
    const target = {a: 1, b: true}
    return {type: 'folder', label, children: [
        {type: 'number', label: 'a', property: [target, 'a']},
        {type: 'checkbox', label: 'b', property: [target, 'b']},
    ]}
}

describe('dispose of a blade', () => {
    it('removeChild leaves no listener of the disposed folder on the panel', () => {
        const renderer = new UiConfigRendererTweakpane(document.body, {autoPostFrame: false}, false)
        const base = rootObservers(renderer)
        for (let i = 0; i < 5; i++) {
            const config = folder('f' + i)
            renderer.appendChild(config)
            renderer.refreshQueue('postFrame')
            expect(config.uiRef).toBeTruthy()
            expect(rootObservers(renderer)).toBe(base + 1)
            const blade = config.uiRef
            renderer.removeChild(config)
            expect(blade.controller_.viewProps.get('disposed')).toBe(true)
            expect(blade.controller_.parent).toBe(null)
            expect(rootObservers(renderer)).toBe(base)
        }
        renderer.unmount()
    })

    it('a redraw with another type removes the old blade from the panel', () => {
        const renderer = new UiConfigRendererTweakpane(document.body, {autoPostFrame: false}, false)
        const target = {v: 1}
        const config: UiObjectConfig = {type: 'number', label: 'v', property: [target, 'v']}
        renderer.appendChild(config)
        renderer.refreshQueue('postFrame')
        const base = rootObservers(renderer)
        const before = config.uiRef
        config.type = 'slider'
        config.bounds = [0, 2]
        renderer.renderUiObject(config)
        expect(before.controller_.parent).toBe(null)
        expect(config.uiRef).not.toBe(before)
        expect(rootObservers(renderer)).toBe(base)
        renderer.unmount()
    })
})
