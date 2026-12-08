import {describe, expect, test, vi} from 'vitest'
import {JSUndoManager} from 'ts-browser-helpers'
import {UiConfigMethods, UiObjectConfig} from '../../src'
import {agentHelperDocs, agentValueText, UiConfigRendererAgent} from '../../src/agent'

// three.js-like values, as the configs of a viewer bind them
class Color {
    constructor(public r = 1, public g = 1, public b = 1) {}
    clone() { return new Color(this.r, this.g, this.b) }
    copy(c: Color) { this.r = c.r; this.g = c.g; this.b = c.b; return this }
    equals(c: Color) { return c.r === this.r && c.g === this.g && c.b === this.b }
    set(hex: string) { const n = parseInt(hex.slice(1), 16); this.r = (n >> 16 & 255) / 255; this.g = (n >> 8 & 255) / 255; this.b = (n & 255) / 255; return this }
    getHexString() { return [this.r, this.g, this.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('') }
}
class Vector3 {
    constructor(public x = 0, public y = 0, public z = 0) {}
    clone() { return new Vector3(this.x, this.y, this.z) }
    copy(v: Vector3) { this.x = v.x; this.y = v.y; this.z = v.z; return this }
    equals(v: Vector3) { return v.x === this.x && v.y === this.y && v.z === this.z }
    fromArray(a: number[]) { [this.x, this.y, this.z] = a; return this }
}

function scene() {
    const diamond = {dispersion: 0.02, ior: 2.42, color: new Color(1, 1, 1), cut: 'round'}
    const camera = {position: new Vector3(0, 1, 5), fov: 25}
    const onChange = vi.fn()
    const reset = vi.fn()
    const root: UiObjectConfig = {type: 'folder', label: 'Scene', children: [
        {type: 'folder', label: 'Diamond', children: [
            {type: 'slider', label: 'Dispersion', property: [diamond, 'dispersion'], bounds: [0, 0.1], stepSize: 0.001, onChange},
            {type: 'number', label: 'IOR', property: [diamond, 'ior'], readOnly: true},
            {type: 'color', label: 'Color', property: [diamond, 'color']},
            {type: 'dropdown', label: 'Cut', property: [diamond, 'cut'], children: [{label: 'Round', value: 'round'}, {label: 'Oval', value: 'oval'}]},
            {type: 'button', label: 'Reset', onClick: reset},
            {type: 'number', label: 'Secret', property: [diamond, 'ior'], hidden: true},
        ]},
        {type: 'folder', label: 'Camera', children: [
            {type: 'vec3', label: 'Position', property: [camera, 'position']},
            {type: 'number', label: 'FOV', property: [camera, 'fov'], unit: 'deg'} as UiObjectConfig,
            {type: 'number', label: 'FOV', property: [camera, 'fov']},
        ]},
    ]}
    const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
    const agent = new UiConfigRendererAgent(um)
    agent.appendChild(root)
    return {diamond, camera, root, um, agent, onChange, reset}
}

describe('UiConfigRendererAgent', () => {
    test('outline: folders to a depth, settings with value, bounds, unit, options; paths of label slugs, made unique', () => {
        const {agent} = scene()
        expect(agent.outline()).toBe('scene/ · Scene (folder, 2)')
        const all = agent.outline('scene', 2)
        expect(all).toContain('scene/diamond/dispersion · Dispersion: 0.02 (slider, 0…0.1)')
        expect(all).toContain('scene/diamond/ior · IOR: 2.42 (number, read-only)')
        expect(all).toContain('scene/diamond/color · Color: #ffffff (color)')
        expect(all).toContain('scene/diamond/cut · Cut: "round" (dropdown, options: Round | Oval)')
        expect(all).toContain('scene/diamond/reset · Reset (button)')
        expect(all).toContain('scene/camera/position · Position: [0, 1, 5] (vec3)')
        expect(all).toContain('scene/camera/fov · FOV: 25 (number, deg)')
        expect(all).toContain('scene/camera/fov-2 · FOV: 25 (number)')
        expect(all).not.toContain('Secret')
        expect(agent.outline('scene', 1)).toBe('scene/ · Scene (folder, 2)\n  scene/diamond/ · Diamond (folder, 6)\n  scene/camera/ · Camera (folder, 3)')
        expect(() => agent.outline('nope')).toThrow(/no setting at "nope"/)
    })

    test('find: every word, in the path or the label; a limit', () => {
        const {agent} = scene()
        expect(agent.find('diamond disp')).toBe('scene/diamond/dispersion · Dispersion: 0.02 (slider, 0…0.1)')
        expect(agent.find('fov', 1)).toBe('scene/camera/fov · FOV: 25 (number, deg)\n(and 1 more)')
        expect(agent.find('zzz')).toBe('(nothing matches "zzz")')
        expect(agent.find('color').split('\n')[0]).toBe('scene/diamond/color · Color: #ffffff (color)') // the label itself first
    })

    test('get, info; a hidden setting is reachable by its path', () => {
        const {agent} = scene()
        expect(agent.get('scene/diamond/dispersion')).toBe(0.02)
        expect(agent.get('scene/diamond/secret')).toBe(2.42)
        expect(agent.info('scene/diamond/dispersion')).toMatchObject({type: 'slider', value: '0.02', min: 0, max: 0.1, step: 0.001, readOnly: false, hidden: false})
        expect(agent.info('scene/diamond/cut').options).toEqual([{label: 'Round', value: 'round'}, {label: 'Oval', value: 'oval'}])
        expect(agent.info('scene/diamond')).toMatchObject({type: 'folder', children: 6})
    })

    test('set: as the panel does (onChange, undo), colors, vectors, dropdown labels, read-only refused', async() => {
        const {agent, diamond, camera, onChange, um} = scene()
        const color = diamond.color, position = camera.position
        expect(await agent.set('scene/diamond/dispersion', 0.04)).toEqual(['scene/diamond/dispersion: 0.02 → 0.04'])
        expect(diamond.dispersion).toBe(0.04)
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(await agent.set({'scene/diamond/color': '#ff0000', 'scene/camera/position': [1, 2, 3], 'scene/diamond/cut': 'Oval'})).toEqual([
            'scene/diamond/color: #ffffff → #ff0000', 'scene/camera/position: [0, 1, 5] → [1, 2, 3]', 'scene/diamond/cut: "round" → "oval"'])
        expect(diamond.color).toBe(color) // copied in place: three.js keeps its references
        expect(diamond.color.getHexString()).toBe('ff0000')
        expect(camera.position).toBe(position)
        expect(diamond.cut).toBe('oval')
        expect(await agent.set('scene/diamond/ior', 3)).toEqual(['scene/diamond/ior: not set (read-only)'])
        expect(await agent.set('scene/diamond/dispersion', '#ff0000')).toEqual(['scene/diamond/dispersion: not set (a number setting, not "#ff0000")'])
        expect(await agent.set('scene/diamond/dispersion', '0.06')).toEqual(['scene/diamond/dispersion: 0.04 → 0.06'])
        expect(diamond.dispersion).toBe(0.06)
        expect(await agent.set('scene/nope', 1)).toEqual([expect.stringMatching(/^scene\/nope: not set \(no setting/)])
        expect(um.sp).toBe(4) // the index of the 5th step
    })

    test('press a button', async() => {
        const {agent, reset} = scene()
        await agent.press('scene/diamond/reset')
        expect(reset).toHaveBeenCalledTimes(1)
    })

    test('history: the steps, by the agent or the person; undo and redo', async() => {
        const {agent, root, diamond, um} = scene()
        await agent.set('scene/diamond/dispersion', 0.05)
        // the person, in a panel that shares the undo manager
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        await UiConfigMethods.SetValue(fov, 30, {last: true}, false, true, undefined, um)
        expect(agent.history()).toBe('#0 scene/diamond/dispersion: 0.02 → 0.05 (by agent)\n#1 scene/camera/fov: 25 → 30 (by person)')
        expect(await agent.undo()).toEqual(['undid scene/camera/fov: 25 → 30 (by person)'])
        expect(agent.history()).toBe('#0 scene/diamond/dispersion: 0.02 → 0.05 (by agent)\n#1 scene/camera/fov: 25 → 30 (by person) (undone)')
        expect(await agent.undo()).toEqual(['undid scene/diamond/dispersion: 0.02 → 0.05 (by agent)'])
        expect(diamond.dispersion).toBe(0.02)
        expect(await agent.redo(5)).toHaveLength(2)
        expect(diamond.dispersion).toBe(0.05)
    })

    test('changes: what the person changed since seen(), from what the agent saw; its own changes are known', async() => {
        const {agent, root, diamond, um} = scene()
        agent.outline('scene', 2) // the agent sees the values
        agent.seen()
        expect(agent.changes()).toBe('No changes since your last turn.')
        await agent.set('scene/diamond/dispersion', 0.05)
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        await UiConfigMethods.SetValue(fov, 30, {last: true}, false, true, undefined, um) // the person, no refresh
        diamond.ior = 2.5 // a plugin, with a refresh
        ;((root.children![0] as UiObjectConfig).children![1] as UiObjectConfig).uiRefresh?.()
        expect(agent.changes()).toBe('Changed since your last turn:\n- scene/diamond/ior: 2.42 → 2.5\n- scene/camera/fov: 25 → 30 (by person)')
        agent.seen()
        expect(agent.changes()).toBe('No changes since your last turn.')
    })

    test('changes: many settings as counts per folder and the undo steps; a deep refresh marks a folder\'s settings', async() => {
        const {agent, root, diamond, camera} = scene()
        agent.outline('scene', 2)
        agent.seen()
        diamond.dispersion = 0.09; diamond.cut = 'oval'; diamond.color.set('#00ff00'); camera.fov = 40
        root.uiRefresh?.(true)
        expect(agent.changes(3)).toBe('5 settings changed since your last turn: scene 5\noutline() or get() read what you need.')
        expect(agent.changes(8).split('\n')).toHaveLength(6)
    })

    test('help: the helpers from one list', () => {
        const {agent} = scene()
        expect(agent.help()).toContain('set(path: string, value: any)')
        expect(agent.help('press')).toBe('press(path: string): Promise<void>\n  Presses a button.')
        expect(agentHelperDocs.map(d => d.name)).toContain('changes')
    })

    test('agentValueText', () => {
        expect(agentValueText(0.123456)).toBe('0.1235')
        expect(agentValueText(new Color(0, 0, 1))).toBe('#0000ff')
        expect(agentValueText({x: 1, y: 2})).toBe('[1, 2]')
        expect(agentValueText('x'.repeat(100))).toMatch(/…"$/)
        expect(agentValueText(undefined)).toBe('—')
    })
})
