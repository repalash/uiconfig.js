import {describe, expect, test, vi} from 'vitest'
import {JSUndoManager} from 'ts-browser-helpers'
import {UiConfigMethods, UiConfigRendererBase, UiObjectConfig} from '../../src'
import {undoCommandTypes} from '../../src/undo_commands'
import {agentHelperDocs, agentSetValueType, agentSocketTools, agentValueText, UiConfigRendererAgent} from '../../src/agent'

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
        // the second FOV shows the same property as the first: one setting at two paths
        expect(all).toContain('scene/camera/fov-2 · FOV: 25 (number, same as scene/camera/fov)')
        expect(all).not.toContain('Secret')
        expect(agent.outline('scene', 1)).toBe('scene/ · Scene (folder, 2)\n  scene/diamond/ · Diamond (folder, 6)\n  scene/camera/ · Camera (folder, 3)')
        expect(() => agent.outline('nope')).toThrow(/no setting at "nope"/)
    })

    test('set: refreshes a config of an older renderer, whose uiRefresh takes the mode first (webgi v0)', async() => {
        const {agent, root, diamond} = scene()
        const dispersion = (root.children![0] as UiObjectConfig).children![0] as UiObjectConfig
        const modes: unknown[] = []
        const queues: Record<string, unknown[]> = {preFrame: [], postFrame: []}
        // as webgi v0's Tweakpane renderer: uiRefresh(mode = 'postFrame', deep = false, delay = 0), a queue per mode
        dispersion.uiRefresh = ((mode: any = 'postFrame') => { modes.push(mode); queues[mode].find(() => false) }) as any
        expect(await agent.set('scene/diamond/dispersion', 0.05)).toEqual(['scene/diamond/dispersion: 0.02 → 0.05'])
        expect(diamond.dispersion).toBe(0.05)
        expect(modes).toEqual(['postFrame'])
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

    test('a monitor is read-only, as in the panels', async() => {
        const stats = {fps: 60}
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'monitor', label: 'FPS', property: [stats, 'fps']})
        expect(await a.set('fps', 1)).toEqual(['fps: not set (read-only)'])
        expect(stats.fps).toBe(60)
        expect(a.info('fps')).toMatchObject({readOnly: true, value: '60'})
    })

    test('set: a color kept as a number takes "#rrggbb" (or "#rgb")', async() => {
        const light = {color: 0xffffff}
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'color', label: 'Color', property: [light, 'color']})
        await a.set('color', '#ff0000')
        expect(light.color).toBe(0xff0000)
        await a.set('color', '#0f0')
        expect(light.color).toBe(0x00ff00)
        expect(await a.set('color', 'red')).toEqual(['color: not set (a color "#rrggbb", not "red")'])
        await a.set('color', 255)
        expect(light.color).toBe(255)
    })

    test('set: a value outside the bounds is kept at the nearest one, as the fields do; the result line says so', async() => {
        const {diamond, camera, agent} = scene()
        expect(await agent.set('scene/diamond/dispersion', 0.5)).toEqual(['scene/diamond/dispersion: 0.02 → 0.1 (0.5 is outside 0…0.1)'])
        expect(diamond.dispersion).toBe(0.1)
        expect(await agent.set('scene/diamond/dispersion', '-1')).toEqual(['scene/diamond/dispersion: 0.1 → 0 (-1 is outside 0…0.1)'])
        expect(await agent.set('scene/diamond/dispersion', 0.05)).toEqual(['scene/diamond/dispersion: 0 → 0.05'])
        // not a number: refused, also as a number
        expect(await agent.set('scene/camera/fov-2', NaN)).toEqual(['scene/camera/fov-2: not set (a number setting, not NaN)'])
        expect(await agent.set('scene/camera/fov-2', Infinity)).toEqual(['scene/camera/fov-2: not set (a number setting, not Infinity)'])
        // a number without bounds takes any value
        expect(await agent.set('scene/camera/fov-2', 500)).toEqual(['scene/camera/fov-2: 25 → 500'])
        expect(camera.fov).toBe(500)

        // a slider without bounds is 0 to 1; a vector keeps each component in the bounds, and the value given is not changed
        const light = {intensity: 0.5, offset: new Vector3(0, 0, 0)}
        const given = [2, -3, 0.5]
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'folder', label: 'Light', children: [
            {type: 'slider', label: 'Intensity', property: [light, 'intensity']},
            {type: 'vec3', label: 'Offset', property: [light, 'offset'], bounds: [-1, 1]},
        ]})
        expect(await a.set('light/intensity', 3)).toEqual(['light/intensity: 0.5 → 1 (3 is outside 0…1)'])
        const [line] = await a.set('light/offset', given)
        expect(line).toMatch(/is outside -1…1\)$/)
        expect([light.offset.x, light.offset.y, light.offset.z]).toEqual([1, -1, 0.5])
        expect(given).toEqual([2, -3, 0.5])
        expect(await a.set('light/offset', [0.2, 0.3, 0.4])).toEqual([expect.not.stringMatching(/outside/)])
    })

    test('set: a vector or a color takes all its numbers, or some by name; another length or a non-number is refused', async() => {
        const {camera, diamond, agent} = scene()
        const position = camera.position
        expect(await agent.set('scene/camera/position', [1, 2])).toEqual(['scene/camera/position: not set (3 numbers [x, y, z], not 2: [1,2])'])
        expect(await agent.set('scene/camera/position', [1, null, 3])).toEqual(['scene/camera/position: not set (y is not a number: null)'])
        expect(await agent.set('scene/camera/position', [1, 'a', 3])).toEqual(['scene/camera/position: not set (y is not a number: "a")'])
        expect(await agent.set('scene/camera/position', {q: 1})).toEqual(['scene/camera/position: not set (no component q; it has x, y, z)'])
        expect(await agent.set('scene/camera/position', 7)).toEqual(['scene/camera/position: not set ([x, y, z] as numbers, not 7)'])
        expect(await agent.set('scene/camera/position', new Vector3(1, NaN, 3))).toEqual(['scene/camera/position: not set (y is not a number: NaN)'])
        expect([position.x, position.y, position.z]).toEqual([0, 1, 5])
        // a number as text is a number, as in a field
        expect(await agent.set('scene/camera/position', ['1', 2, 3])).toEqual(['scene/camera/position: [0, 1, 5] → [1, 2, 3]'])
        expect(await agent.set('scene/camera/position', {y: 4})).toEqual(['scene/camera/position: [1, 2, 3] → [1, 4, 3]'])
        expect(await agent.set('scene/diamond/color', [1, 0])).toEqual(['scene/diamond/color: not set (3 numbers [r, g, b], not 2: [1,0])'])
        expect(await agent.set('scene/diamond/color', [1, 0, 0])).toEqual(['scene/diamond/color: #ffffff → #ff0000'])
        expect(diamond.color.getHexString()).toBe('ff0000')

        // a plain object ({x, y}): some components by name, the others kept
        const pt = {at: {x: 1, y: 2}}
        const p = new UiConfigRendererAgent()
        p.appendChild({type: 'vec2', label: 'At', property: [pt, 'at']})
        expect(await p.set('at', {y: 4})).toEqual(['at: [1, 2] → [1, 4]'])
        expect(pt.at).toEqual({x: 1, y: 4})
        expect(await p.set('at', {y: 'b'})).toEqual(['at: not set (y is not a number: "b")'])

        // a tuple of numbers
        const s = {size: [1, 2]}
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'vec2', label: 'Size', property: [s, 'size']})
        expect(await a.set('size', [3])).toEqual(['size: not set (2 numbers [0, 1], not 1: [3])'])
        expect(await a.set('size', [3, 4])).toEqual(['size: [1,2] → [3,4]'])
    })

    test('changes: a change the short text does not show is found, with all of both values', async() => {
        const {agent, root, um} = scene()
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        agent.outline('scene', 2)
        agent.seen()
        await UiConfigMethods.SetValue(fov, 25.00001, {last: true}, false, true, undefined, um) // the person
        expect(agent.changes()).toBe('Changed since your last turn:\n- scene/camera/fov: 25 → 25.00001 (by person)')
        agent.seen()
        expect(agent.changes()).toBe('No changes since your last turn.')

        // a long text that changes past what the short text shows
        const doc = {text: 'a'.repeat(100)}
        const a = new UiConfigRendererAgent()
        const config: UiObjectConfig = {type: 'input', label: 'Text', property: [doc, 'text']}
        a.appendChild(config)
        a.outline()
        a.seen()
        doc.text = 'a'.repeat(99) + 'b'
        config.uiRefresh?.() // a plugin, with a refresh
        expect(a.changes()).toMatch(/^Changed since your last turn:\n- text: "a{80}…" → "a{80}…"$/)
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

    test('app helpers: help lists them, call and scripts reach them; built-in names are taken', async() => {
        const {agent} = scene()
        const render = vi.fn(async(size = 512) => ({type: 'image', data: 'AAAA', mimeType: 'image/jpeg', size}))
        agent.addHelper({name: 'render', signature: 'render(size = 512): image', description: 'A render of the view.'}, render)
        expect(agent.help('render')).toBe('render(size = 512): image\n  A render of the view.')
        expect(agent.help()).toContain('render(size = 512)')
        expect(await agent.call('render', [256])).toMatchObject({type: 'image', size: 256})
        await expect(agent.call('nope')).rejects.toThrow(/no helper "nope"/)
        expect(() => agent.addHelper({name: 'set', signature: '', description: ''}, () => 0)).toThrow(/built-in/)
        agent.removeHelper('render')
        expect(agent.help()).not.toContain('render(')
    })

    test('code mode off (the default): no scripts; one tool that calls a helper', async() => {
        const {agent, diamond} = scene()
        expect(agent.codeMode).toBe(false)
        await expect(agent.run('return 1')).rejects.toThrow(/scripts are off/)
        const tools = agent.tools()
        expect(tools.map(t => t.name)).toEqual(['ui_call'])
        expect(tools[0].description).toContain('set(path: string, value: any)')
        expect(tools[0].inputSchema.properties.helper).toMatchObject({enum: expect.arrayContaining(['outline', 'set', 'undo', 'redo'])})
        const r = await agent.callTool('ui_call', {helper: 'set', args: ['scene/diamond/dispersion', 0.07]})
        expect(r.isError).toBeUndefined()
        expect(r.content[0].type === 'text' && r.content[0].text).toContain('0.02 → 0.07')
        expect(diamond.dispersion).toBe(0.07)
        expect((await agent.callTool('ui_script', {code: 'return 1'})).isError).toBe(true)
        expect((await agent.callTool('ui_call', {helper: 'nope'})).isError).toBe(true)
    })

    test('code mode on: a script with h and the scope; images as image blocks; what changed comes first', async() => {
        const {agent, root, diamond} = scene()
        agent.codeMode = true
        agent.scope = {viewer: {name: 'v1'}}
        agent.addHelper({name: 'render', signature: 'render(): image', description: 'A render.'}, () => ({type: 'image', data: 'AAAA', mimeType: 'image/jpeg'}))
        expect(agent.tools().map(t => t.name)).toEqual(['ui_script'])
        expect(agent.tools()[0].description).toContain('viewer are in scope')
        const r = await agent.callTool('ui_script', {code: `await h.set('scene/diamond/dispersion', 0.08); return [viewer.name, h.get('scene/diamond/dispersion'), h.render()]`})
        expect(r.content).toEqual([{type: 'text', text: '[\n "v1",\n 0.08\n]'}, {type: 'image', data: 'AAAA', mimeType: 'image/jpeg'}])
        expect(diamond.dispersion).toBe(0.08)
        // the person changes something between two calls: the next result starts with it
        diamond.ior = 2.6
        ;((root.children![0] as UiObjectConfig).children![1] as UiObjectConfig).uiRefresh?.()
        agent.get('scene/diamond/ior') // seen earlier by the agent? not yet: read now, so it is known
        diamond.ior = 2.7
        ;((root.children![0] as UiObjectConfig).children![1] as UiObjectConfig).uiRefresh?.()
        const r2 = await agent.callTool('ui_script', {code: 'return 1'})
        expect(r2.content[0]).toEqual({type: 'text', text: 'Changed since your last turn:\n- scene/diamond/ior: 2.6 → 2.7'})
        expect(r2.content[1]).toEqual({type: 'text', text: '1'})
        const bad = await agent.callTool('ui_script', {code: 'throw new Error("boom")'})
        expect(bad).toEqual({content: [{type: 'text', text: 'boom'}], isError: true})
    })

    test('a script\'s changes are one undo step, by the agent', async() => {
        const {agent, diamond, camera, um} = scene()
        agent.codeMode = true
        await agent.run(`await h.set({'scene/diamond/dispersion': 0.05, 'scene/camera/fov': 30}); await h.set('scene/diamond/cut', 'Oval')`, 'warmer look')
        expect(um.stack).toHaveLength(1)
        expect(agent.history()).toBe('#0 script: warmer look (3 changes) (by agent)')
        expect([diamond.dispersion, camera.fov, diamond.cut]).toEqual([0.05, 30, 'oval'])
        await agent.undo()
        expect([diamond.dispersion, camera.fov, diamond.cut]).toEqual([0.02, 25, 'round'])
        await agent.redo()
        expect([diamond.dispersion, camera.fov, diamond.cut]).toEqual([0.05, 30, 'oval'])
        // one change stays its own step; a failing script still groups what it changed
        await expect(agent.run(`await h.set('scene/diamond/dispersion', 0.06); await h.set('scene/camera/fov', 31); throw new Error('half')`, 'half')).rejects.toThrow('half')
        expect(agent.history()).toContain('#1 script: half (2 changes) (by agent)')
    })

    test('a script\'s undo steps hold only its own changes, in order: the person\'s while it waits stay theirs, between; recordStep() is the agent\'s', async() => {
        const {agent, root, diamond, camera, um} = scene()
        agent.codeMode = true
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        const ior = (root.children![0] as UiObjectConfig).children![5] as UiObjectConfig
        const light = {on: false}
        // an app helper that records its own undo step, and one that waits (a render) while the person edits in a panel
        agent.addHelper({name: 'lightOn', signature: 'lightOn()', description: ''}, () => {
            light.on = true
            agent.recordStep({label: 'light on', undo: () => { light.on = false }, redo: () => { light.on = true }})
        })
        agent.addHelper({name: 'render', signature: 'render()', description: ''}, async() => {
            await UiConfigMethods.SetValue(fov, 40, {last: true}, false, true, undefined, um)
            await UiConfigMethods.SetValue(ior, 2.6, {last: true}, false, true, undefined, um)
        })
        // the person changes the fov while the script waits, and the script changes it after
        await agent.run(`await h.set('scene/diamond/dispersion', 0.05); h.lightOn(); await h.render(); await h.set('scene/diamond/cut', 'Oval'); await h.set('scene/camera/fov', 50)`, 'look')
        expect(agent.history()).toBe([
            '#0 script: look, part 1 of 2 (2 changes) (by agent)',
            '#1 scene/camera/fov: 25 → 40 (by person)',
            '#2 scene/diamond/secret: 2.42 → 2.6 (by person)',
            '#3 script: look, part 2 of 2 (2 changes) (by agent)',
        ].join('\n'))
        const state = () => [diamond.dispersion, light.on, camera.fov, diamond.ior, diamond.cut]
        await agent.undo()
        expect(state()).toEqual([0.05, true, 40, 2.6, 'round']) // the person's value is back, not the one before it
        await agent.undo(2)
        expect(state()).toEqual([0.05, true, 25, 2.42, 'round'])
        await agent.undo()
        expect(state()).toEqual([0.02, false, 25, 2.42, 'round'])
        await agent.redo(4)
        expect(state()).toEqual([0.05, true, 50, 2.6, 'oval'])

        // outside a script: a recorded step and a press are the agent's, a person's edit is not
        agent.recordStep({label: 'light off', undo: () => { light.on = true }, redo: () => { light.on = false }})
        await agent.press('scene/diamond/reset')
        await UiConfigMethods.SetValue(fov, 51, {last: true}, false, true, undefined, um)
        expect(agent.history(3).split('\n').slice(-2)).toEqual(['#4 light off (by agent)', '#5 scene/camera/fov: 50 → 51 (by person)'])

        // a press of a button with an undo, with args or without (sendArgs: false)
        const b = new UiConfigRendererAgent(um)
        const flip = () => { light.on = !light.on; return () => { light.on = !light.on } }
        b.appendChild({type: 'folder', label: 'Light', children: [
            {type: 'button', label: 'Flip', onClick: flip},
            {type: 'button', label: 'Flip quiet', onClick: flip, sendArgs: false},
        ]})
        await b.press('light/flip')
        await b.press('light/flip-quiet')
        expect(b.history(2).split('\n')).toEqual(['#6 Flip (by agent)', '#7 Flip quiet (by agent)'])
    })

    test('scripts run one at a time: two at once are two undo steps, each with its own changes', async() => {
        const {agent, diamond, camera} = scene()
        agent.codeMode = true
        agent.addHelper({name: 'render', signature: 'render()', description: ''}, async() => new Promise(r => setTimeout(r, 20)))
        const order: string[] = []
        agent.addHelper({name: 'log', signature: 'log(s)', description: ''}, (x: string) => { order.push(x) })
        const a = agent.run(`h.log('a'); await h.set('scene/diamond/dispersion', 0.05); await h.render(); await h.set('scene/camera/fov', 30); h.log('a done')`, 'a')
        const b = agent.callTool('ui_script', {code: `h.log('b'); await h.set('scene/diamond/cut', 'Oval'); await h.set('scene/camera/fov', 40)`, why: 'b'})
        await Promise.all([a, b])
        expect(order).toEqual(['a', 'a done', 'b'])
        expect(agent.history()).toBe('#0 script: a (2 changes) (by agent)\n#1 script: b (2 changes) (by agent)')
        await agent.undo()
        expect([diamond.dispersion, camera.fov, diamond.cut]).toEqual([0.05, 30, 'round'])
        // a failing script does not stop the next
        await expect(agent.run('throw new Error("x")')).rejects.toThrow('x')
        expect(await agent.run('return 1')).toBe(1)
    })

    test('a script is one undo step also when the history is full (its oldest steps dropped)', async() => {
        const {agent, root, diamond, camera} = scene()
        const um = new JSUndoManager({bindHotKeys: false, limit: 3, debug: false})
        agent.undoManager = um
        agent.codeMode = true
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        for (const v of [26, 27, 28]) await UiConfigMethods.SetValue(fov, v, {last: true}, false, true, undefined, um)
        expect(um.stack).toHaveLength(3)
        await agent.run(`await h.set('scene/diamond/dispersion', 0.05); await h.set('scene/diamond/cut', 'Oval'); await h.set('scene/camera/fov', 40)`, 'full')
        expect(agent.history(1)).toMatch(/script: full \(3 changes\) \(by agent\)$/)
        await agent.undo()
        expect([diamond.dispersion, diamond.cut, camera.fov]).toEqual([0.02, 'round', 28])
    })

    test('a script that waits for the person\'s yes does not hold up the next calls', async() => {
        const {agent, diamond} = scene()
        agent.codeMode = true
        let answer: (yes: boolean) => void = () => undefined
        agent.approveScript = ({code}) => code.includes('later') ? new Promise<boolean>(r => { answer = r }) : true
        const waiting = agent.callTool('ui_script', {code: `await h.set('scene/diamond/cut', 'Oval') // later`})
        const next = await agent.callTool('ui_script', {code: `await h.set('scene/diamond/dispersion', 0.05)`})
        expect(next.isError).toBeFalsy()
        expect(diamond.dispersion).toBe(0.05)
        expect(diamond.cut).toBe('round')
        answer(false)
        expect((await waiting).content.at(-1)).toMatchObject({text: 'Not run: the person refused the script.'})
        expect((await waiting).isError).toBe(true)
    })

    test('set() refuses a folder and a button; press() refuses a setting', async() => {
        const {agent, diamond, reset} = scene()
        expect(await agent.set('scene/diamond', {})).toEqual(['scene/diamond: not set (a folder: outline() lists its settings)'])
        expect(await agent.set('scene/diamond/reset', true)).toEqual(['scene/diamond/reset: not set (a button: press() it)'])
        await expect(agent.press('scene/diamond/dispersion')).rejects.toThrow(/not a button/)
        expect(diamond.dispersion).toBe(0.02)
        expect(reset).not.toHaveBeenCalled()
    })

    test('what the agent undoes or redoes is not the person\'s change; the person\'s undo of a script is', async() => {
        const {agent, um} = scene()
        agent.codeMode = true
        // a setting the agent never read
        await agent.set('scene/camera/fov', 30)
        agent.seen()
        await agent.undo()
        expect(agent.changes()).toBe('No changes since your last turn.')
        await agent.redo()
        expect(agent.changes()).toBe('No changes since your last turn.')
        // a script's step: the agent's undo knows its settings, the person's undo is told
        await agent.run(`await h.set('scene/diamond/dispersion', 0.05); await h.set('scene/diamond/cut', 'Oval')`, 'look')
        agent.seen()
        await agent.undo()
        expect(agent.changes()).toBe('No changes since your last turn.')
        await agent.redo()
        agent.seen()
        um.undo() // the person
        await new Promise(r => setTimeout(r, 10))
        expect(agent.changes()).toBe('Changed since your last turn:\n- scene/diamond/dispersion: 0.05 → 0.02 (by person)\n- scene/diamond/cut: "oval" → "round" (by person)')
    })

    test('another undo manager: its steps are not changes; outline and info show the bounds of a vector', async() => {
        const {agent, root} = scene()
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        await UiConfigMethods.SetValue(fov, 33, {last: true}, false, true, undefined, um)
        agent.undoManager = um
        expect(agent.changes()).toBe('No changes since your last turn.')
        const p = {at: [0, 0]}
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'vec2', label: 'At', property: [p, 'at'], bounds: [-1, 1]})
        expect(a.outline()).toBe('at · At: [0,0] (vec2, -1…1)')
        expect(a.info('at')).toMatchObject({min: -1, max: 1})
    })

    test('children made by a function (new objects with the same uuid each time) are followed by their uuid', async() => {
        const light = {intensity: 1}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const root: UiObjectConfig = {type: 'folder', label: 'Light', children: [() => ({type: 'number', label: 'Intensity', uuid: 'light-intensity', property: [light, 'intensity']})]}
        const a = new UiConfigRendererAgent(um)
        a.appendChild(root)
        a.outline('', 2)
        a.seen()
        light.intensity = 3 // a plugin, with a refresh
        root.uiRefresh?.(true)
        expect(a.changes()).toBe('Changed since your last turn:\n- light/intensity: 1 → 3')
        a.seen()
        // the person's step names an object made before
        const field = UiConfigMethods.GetChildren(root)[0]
        await UiConfigMethods.SetValue(field, 5, {last: true}, false, true, undefined, um)
        expect(a.changes()).toBe('Changed since your last turn:\n- light/intensity: 3 → 5 (by person)')
        expect(a.history()).toBe('#0 light/intensity: 3 → 5 (by person)')
    })

    test('a press that waits: the person\'s press of the same button meanwhile stays theirs', async() => {
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const light = {n: 0}
        let release: () => void = () => undefined
        const button: UiObjectConfig = {type: 'button', label: 'Add', onClick: async() => {
            light.n++
            if (light.n === 1) await new Promise<void>(r => { release = r }) // the agent's press waits
            return () => { light.n-- }
        }}
        const a = new UiConfigRendererAgent(um)
        a.codeMode = true
        a.appendChild(button)
        const run = a.run(`await h.press('add'); await h.press('add')`, 'two')
        await new Promise(r => setTimeout(r, 10))
        // the person presses it meanwhile, with their own args (a click event)
        await UiConfigMethods.PerformAction(undefined, button.onClick as any, [{}] as any, button, undefined, um)
        release()
        await run
        expect(a.history()).toBe('#0 Add (by person)\n#1 script: two (2 changes) (by agent)')
    })

    test('undo goes through a manager that runs its commands in order (settled()), after what is running there', async() => {
        const {agent, diamond, um} = scene()
        await agent.set('scene/diamond/dispersion', 0.05)
        await agent.set('scene/diamond/dispersion', 0.07)
        // a manager with settled() (ts-browser-helpers 0.25): the agent calls its undo() and waits for settled()
        const calls: string[] = []
        const undo = um.undo.bind(um)
        ;(um as any).undo = () => { calls.push('undo'); return undo() }
        ;(um as any).settled = async() => { calls.push('settled'); await new Promise(r => setTimeout(r, 0)) }
        expect(await agent.undo(2)).toHaveLength(2)
        expect(calls).toEqual(['settled', 'undo', 'settled', 'undo', 'settled'])
        expect(diamond.dispersion).toBe(0.02)
    })

    test('a tool call tells what the person changed while it ran, before that is seen', async() => {
        const {agent, root, um} = scene()
        const fov = (root.children![1] as UiObjectConfig).children![1] as UiObjectConfig
        agent.addHelper({name: 'render', signature: 'render()', description: ''}, async() => {
            await UiConfigMethods.SetValue(fov, 40, {last: true}, false, true, undefined, um) // the person, while it waits
            return 'rendered'
        })
        agent.outline('scene', 2)
        agent.seen()
        const r = await agent.callTool('ui_call', {helper: 'render'})
        expect(r.content.map(c => (c as any).text)).toEqual(['rendered', 'Changed while it ran:\n- scene/camera/fov: 25 → 40 (by person)'])
        expect(agent.changes()).toBe('No changes since your last turn.')
        // the agent's own changes are not told back
        const r2 = await agent.callTool('ui_call', {helper: 'set', args: ['scene/camera/fov', 45]})
        expect(r2.content).toHaveLength(1)
    })

    test('a select (a dropdown, as uiconfig.js/dom takes it) takes only its options; a vector alias keeps its bounds', async() => {
        const card = {side: 0, at: {x: 0, y: 0}}
        const a = new UiConfigRendererAgent()
        a.appendChild({type: 'folder', label: 'Card', children: [
            {type: 'select', label: 'Side', property: [card, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}]},
            {type: 'vector', label: 'At', property: [card, 'at'], bounds: [-1, 1]},
        ]})
        expect(await a.set('card/side', 'Back')).toEqual(['card/side: 0 → 1'])
        expect(await a.set('card/side', 99)).toEqual(['card/side: not set (not an option: 99; options: Front | Back)'])
        expect(card.side).toBe(1)
        expect(a.outline('card')).toMatch(/card\/side · Side: 1 \(select, options: Front \| Back\)/)
        await a.set('card/at', [5, 0])
        expect(card.at).toEqual({x: 1, y: 0})
    })

    test('a script the person edited: its image results stay images, after the note', async() => {
        const {agent} = scene()
        agent.codeMode = true
        agent.approveScript = ({code}) => ({run: true, code: code + ' // edited'})
        agent.addHelper({name: 'render', signature: 'render()', description: ''}, () => ({type: 'image', data: 'AAAA', mimeType: 'image/png'}))
        const r = await agent.callTool('ui_script', {code: 'return [1, h.render()]'})
        expect(r.content.filter(c => c.type === 'image')).toEqual([{type: 'image', data: 'AAAA', mimeType: 'image/png'}])
        const text = r.content.filter(c => c.type === 'text').map(c => (c as any).text).join('\n')
        expect(text).toContain('The person edited the script before it ran')
        expect(text).not.toContain('AAAA')
    })

    test('approveScript: refuse with a note, run as edited, the reason reaches it; the tool asks for a reason', async() => {
        const {agent, diamond} = scene()
        agent.codeMode = true
        const asked: {code: string, why: string}[] = []
        agent.approveScript = (s) => { asked.push(s); return {run: false, note: 'keep the cut'} }
        expect(agent.tools()[0].inputSchema.properties.why).toMatchObject({description: expect.stringContaining('approves it')})
        const no = await agent.callTool('ui_script', {code: `await h.set('scene/diamond/cut', 'Oval')`, why: 'oval cut'})
        expect(no).toEqual({content: [{type: 'text', text: 'Not run: the person refused the script: keep the cut'}], isError: true})
        expect(asked).toEqual([{code: `await h.set('scene/diamond/cut', 'Oval')`, why: 'oval cut'}])
        expect(diamond.cut).toBe('round')
        agent.approveScript = () => ({run: true, code: `await h.set('scene/diamond/dispersion', 0.03); return 'ok'`})
        const edited = await agent.callTool('ui_script', {code: `await h.set('scene/diamond/dispersion', 0.09)`})
        expect(edited.content[0].type === 'text' && edited.content[0].text).toMatch(/^\[\n "The person edited the script before it ran; what ran:/)
        expect(diamond.dispersion).toBe(0.03)
        agent.approveScript = async() => true
        expect((await agent.callTool('ui_script', {code: 'return 2'})).content).toEqual([{type: 'text', text: '2'}])
    })

    test('agentSocketTools: the tools for agent-socket\'s SDK; replies in MCP\'s tool-result shape; a slow call answers 202 and completes later', async() => {
        const {agent} = scene()
        agent.codeMode = true
        agent.addHelper({name: 'render', signature: 'render(): image', description: 'A render.'}, () => ({type: 'image', data: 'AAAA', mimeType: 'image/jpeg'}))
        const {agentsMd, tools} = agentSocketTools(agent)
        expect(tools.map(t => [t.method, t.path])).toEqual([['POST', '/ui_script']])
        expect(agentsMd).toContain('## POST /ui_script')
        expect(await tools[0].handler({body: JSON.stringify({code: 'return [1, h.render()]'})})).toEqual({status: 200, body: {content: [{type: 'text', text: '[\n 1\n]'}, {type: 'image', data: 'AAAA', mimeType: 'image/jpeg'}]}})
        expect(await tools[0].handler({body: '{nope'})).toMatchObject({status: 400})
        expect(await tools[0].handler({body: JSON.stringify({code: 'throw new Error("x")'})})).toEqual({status: 422, body: {content: [{type: 'text', text: 'x'}]}})
        // a person takes long to approve: 202, then completeTask
        let release!: (v: boolean) => void
        agent.approveScript = () => new Promise<boolean>(r => { release = r })
        const done: unknown[] = []
        const slow = agentSocketTools(agent, {waitMs: 10, completeTask: (id, r) => done.push([id, r])})
        const first = await slow.tools[0].handler({body: JSON.stringify({code: 'return 5'})}) as {status: number, taskId: string}
        expect(first.status).toBe(202)
        expect(first.taskId).toMatch(/^ui-/)
        release(true)
        await new Promise(r => setTimeout(r, 10))
        expect(done).toEqual([[first.taskId, {status: 200, body: {content: [{type: 'text', text: '5'}]}}]])
    })

    test('a hidden setting and a visible one with the same label: outline, find and get agree on the paths', async() => {
        const a = {v: 1}, b = {v: 2}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'number', label: 'Size', property: [a, 'v'], hidden: true},
            {type: 'number', label: 'Size', property: [b, 'v']},
        ]})
        expect(agent.outline('r')).toBe('r/ · R (folder, 2)\n  r/size-2 · Size: 2 (number)')
        // find() lists the hidden one too, after the shown ones and marked
        expect(agent.find('size')).toBe('r/size-2 · Size: 2 (number)\nr/size · Size: 1 (number, hidden)')
        expect(agent.get('r/size-2')).toBe(2) // the path outline gave reads the visible one
        expect(agent.get('r/size')).toBe(1) // the hidden one, by its own path
        await agent.set('r/size-2', 5)
        expect([a.v, b.v]).toEqual([1, 5])
    })

    test('find() also lists the settings of a hidden folder (another mode of an app), last and marked; set() works on them', async() => {
        const bloom = {radius: 0.6}, scene = {intensity: 1}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'Viewer', children: [{type: 'number', label: 'Bloom radius', property: [bloom, 'radius']}, {type: 'number', label: 'Intensity', property: [scene, 'intensity']}]})
        agent.appendChild({type: 'folder', label: 'Bloom', hidden: true, children: [{type: 'slider', label: 'Radius', property: [bloom, 'radius'], bounds: [0, 1]}]})
        expect(agent.outline()).not.toMatch(/^bloom/m)
        expect(agent.find('radius')).toBe([
            'viewer/bloom-radius · Bloom radius: 0.6 (number)',
            'bloom/radius · Radius: 0.6 (slider, 0…1, hidden, same as viewer/bloom-radius)',
        ].join('\n'))
        await agent.set('bloom/radius', 0.7)
        expect(bloom.radius).toBe(0.7)
    })

    test('one config at two places in the tree: the second path says same as the first, the first says nothing', () => {
        const pass = {radius: 0.6}
        const radius: UiObjectConfig = {type: 'slider', label: 'Radius', property: [pass, 'radius']}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'Viewer', children: [{type: 'folder', label: 'Bloom', children: [radius]}]})
        agent.appendChild({type: 'folder', label: 'Bloom plugin', children: [radius]})
        expect(agent.find('radius')).toBe([
            'viewer/bloom/radius · Radius: 0.6 (slider)',
            'bloom-plugin/radius · Radius: 0.6 (slider, same as viewer/bloom/radius)',
        ].join('\n'))
    })

    test('a change by the agent runs onChange of the folders that hold it, also on undo and redo', async() => {
        const obj = {x: 1}
        const folderChange = vi.fn(), rootChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const f: UiObjectConfig = {type: 'folder', label: 'F', onChange: folderChange, children: [x]}
        const root: UiObjectConfig = {type: 'folder', label: 'R', onChange: rootChange, children: [f]}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.appendChild(root)
        await agent.set('r/f/x', 2)
        expect(folderChange).toHaveBeenCalledTimes(1)
        expect(folderChange.mock.calls[0][0]).toMatchObject({config: x, configPath: [f, x], value: 2})
        expect(rootChange).toHaveBeenCalledTimes(1)
        expect(rootChange.mock.calls[0][0]).toMatchObject({config: x, configPath: [root, f, x]})
        await agent.undo()
        expect(obj.x).toBe(1)
        expect(folderChange).toHaveBeenCalledTimes(2)
        um.redo() // the person
        await new Promise(r => setTimeout(r, 0))
        expect(obj.x).toBe(2)
        expect(folderChange).toHaveBeenCalledTimes(3)
        expect(rootChange).toHaveBeenCalledTimes(3)
        // removed from the agent: its handlers go
        agent.removeChild(root)
        expect(x.parentOnChange).toBeUndefined()
        expect(f.parentOnChange).toBeUndefined()
    })

    test('a folder handler that another renderer set (as Tweakpane does) is kept, and runs once', async() => {
        const obj = {x: 1}
        const folderChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const f: UiObjectConfig = {type: 'folder', label: 'F', onChange: folderChange, children: [x]}
        const panelHandler = (ev: any, ...args: any[]) => UiConfigMethods.DispatchOnChangeSync(f, {...ev}, ...args)
        x.parentOnChange = panelHandler
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild(f)
        agent.appendChild({type: 'folder', label: 'Other', children: [f]})
        await agent.set('f/x', 2)
        expect(folderChange).toHaveBeenCalledTimes(1)
        expect(x.parentOnChange).toBe(panelHandler)
        agent.removeChild(f)
        expect(x.parentOnChange).toBe(panelHandler)
    })

    test('press and set wait for the frame events of a dispatchMode, as many as the change needs; the person\'s undo too', async() => {
        const obj = {x: 1}
        const onClick = vi.fn(), onChange = vi.fn()
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'button', label: 'Go', dispatchMode: 'postFrame', onClick, onChange},
            {type: 'number', label: 'X', property: [obj, 'x'], dispatchMode: 'preRender'},
        ]})
        const within = <T, >(p: Promise<T>) => Promise.race([p.then(() => 'done'), new Promise(r => setTimeout(() => r('stuck'), 100))])
        expect(await within(agent.press('r/go'))).toBe('done')
        expect(onClick).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledTimes(1) // after a second postFrame
        expect(await within(agent.set('r/x', 2))).toBe('done')
        expect(obj.x).toBe(2)
        um.undo() // the person, through the undo manager alone
        await new Promise(r => setTimeout(r, 0))
        expect(obj.x).toBe(1)
    })

    test('press refuses a disabled or read-only button, as set refuses a read-only setting', async() => {
        const onClick = vi.fn()
        let off = true
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'button', label: 'Off', disabled: () => off, onClick},
            {type: 'button', label: 'Locked', readOnly: true, onClick},
        ]})
        await expect(agent.press('r/off')).rejects.toThrow(/read-only/)
        await expect(agent.press('r/locked')).rejects.toThrow(/read-only/)
        expect(onClick).not.toHaveBeenCalled()
        off = false
        await agent.press('r/off')
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    test('removing a config from the agent leaves the UI of another renderer, and detaches the agent from its settings', () => {
        const obj = {x: 1}
        const blade = {dispose: vi.fn()}, childBlade = {dispose: vi.fn()}
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x'], uiRef: childBlade, uiRefType: 'number'}
        const root: UiObjectConfig = {type: 'folder', label: 'R', children: [x], uiRef: blade, uiRefType: 'folder'}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild(root)
        agent.outline('r') // the agent listens to the refreshes of what it walked
        const removed = vi.spyOn(agent, 'removeRefreshListener')
        agent.removeChild(root)
        expect(blade.dispose).not.toHaveBeenCalled()
        expect(childBlade.dispose).not.toHaveBeenCalled()
        expect(root.uiRef).toBe(blade)
        expect(x.uiRef).toBe(childBlade)
        expect(root.uiRefType).toBe('folder')
        expect(removed.mock.calls.map(c => c[0])).toEqual(expect.arrayContaining([root, x]))
    })

    test('a script\'s step replays its changes in order: an async action finishes before the settings after it', async() => {
        const log: string[] = []
        const state = {made: false, size: 1}
        const later = () => new Promise(r => setTimeout(r, 10))
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.codeMode = true
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'button', label: 'Make', onClick: async() => {
                await later(); state.made = true; log.push('make')
                return {undo: async() => { await later(); state.made = false; log.push('unmake') }, redo: async() => { await later(); state.made = true; log.push('remake') }}
            }},
            {type: 'number', label: 'Size', property: [state, 'size'], onChange: () => log.push(`size ${state.size}${state.made ? '' : ' (no object)'}`)},
        ]})
        await agent.run(`await h.press('r/make'); await h.set('r/size', 2)`, 'make one')
        expect(um.stack).toHaveLength(1)
        expect(log).toEqual(['make', 'size 2'])
        await agent.undo() // waits for the whole step
        expect(log.slice(2)).toEqual(['size 1', 'unmake'])
        await agent.redo()
        expect(log.slice(4)).toEqual(['remake', 'size 2'])
    })

    test('a config with children and no type is a folder', async() => {
        const o = {a: 1}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({label: 'R', children: [{type: 'number', label: 'A', property: [o, 'a']}]})
        expect(agent.outline('', 2)).toBe('r/ · R (folder, 1)\n  r/a · A: 1 (number)')
        expect(agent.find('a')).toContain('r/a · A: 1 (number)')
        expect(agent.get('r/a')).toBe(1)
        await agent.set('r/a', 3)
        expect(o.a).toBe(3)
    })

    test('an agent made after a panel on the same undo manager keeps the panel\'s undo presets', async() => {
        class Panel extends UiConfigRendererBase {
            constructor(um: JSUndoManager) { super(false, undefined, um) }
            protected _refreshUiConfigObject() { /* nothing drawn */ }
        }
        const obj = {x: 1}
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x'], dispatchMode: 'postFrame'}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const panel = new Panel(um)
        const preset = um.presets[undoCommandTypes.setValue]
        const agent = new UiConfigRendererAgent(um)
        expect(um.presets[undoCommandTypes.setValue]).toBe(preset)
        agent.appendChild({type: 'folder', label: 'R', children: [x]})
        await agent.set('r/x', 2)
        um.undo() // the person, in the panel: the panel's frame applies it
        panel.dispatchEvent({type: 'postFrame'})
        await new Promise(r => setTimeout(r, 0))
        expect(obj.x).toBe(1)
    })

    test('a config in two folders: a change and its undo run the handlers of the folder it was changed in', async() => {
        const obj = {x: 1}
        const aChange = vi.fn(), bChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.appendChild({type: 'folder', label: 'A', onChange: aChange, children: [x]})
        agent.appendChild({type: 'folder', label: 'B', onChange: bChange, children: [x]})
        await agent.set('a/x', 2)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([1, 0])
        agent.outline() // a walk of the whole tree (undo and history walk it too)
        await agent.undo()
        await agent.redo()
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([3, 0])
        um.undo() // the person
        await new Promise(r => setTimeout(r, 0))
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([4, 0])
        // through the other path: B's handlers
        await agent.set('b/x', 5)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([4, 1])
    })

    test('a config in two folders: the person\'s undo of the agent\'s changes runs the handlers of the folder each was made in', async() => {
        const obj = {x: 1}
        const aChange = vi.fn(), bChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.appendChild({type: 'folder', label: 'A', onChange: aChange, children: [x]})
        agent.appendChild({type: 'folder', label: 'B', onChange: bChange, children: [x]})
        await agent.set('a/x', 2)
        await agent.set('b/x', 3)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([1, 1])
        um.undo() // the person: the change made in B
        await new Promise(r => setTimeout(r, 0))
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([1, 2])
        um.undo() // the change made in A
        await new Promise(r => setTimeout(r, 0))
        expect(obj.x).toBe(1)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([2, 2])
        expect(um.stack[0].type).toBe(agentSetValueType)
        expect(agent.history()).toMatch(/^#0 [ab]\/x: 1 → 2 \(by agent\) \(undone\)/)
    })

    test('a setting moved out of its folder to be a root runs no folder handler any more; another renderer\'s stays', async() => {
        const obj = {x: 1}
        const aChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const a: UiObjectConfig = {type: 'folder', label: 'A', onChange: aChange, children: [x]}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild(a)
        await agent.set('a/x', 2)
        expect(aChange).toHaveBeenCalledTimes(1)
        a.children = []
        agent.appendChild(x)
        await agent.set('x', 3)
        expect(aChange).toHaveBeenCalledTimes(1)
        expect(x.parentOnChange).toBeUndefined()
        // a handler another renderer set is kept
        const panel = vi.fn()
        x.parentOnChange = panel
        await agent.set('x', 4)
        expect(x.parentOnChange).toBe(panel)
        expect(panel).toHaveBeenCalledTimes(1)
    })

    test('the undo of a change in a root folder that was put in another folder since runs the new parent\'s handlers', async() => {
        const obj = {x: 1}
        const aChange = vi.fn(), bChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const a: UiObjectConfig = {type: 'folder', label: 'A', onChange: aChange, children: [x]}
        const b: UiObjectConfig = {type: 'folder', label: 'B', onChange: bChange, children: []}
        const agent = new UiConfigRendererAgent(new JSUndoManager({bindHotKeys: false, limit: 100, debug: false}))
        agent.appendChild(a)
        agent.appendChild(b)
        await agent.set('a/x', 2)
        // A goes into B
        agent.removeChild(a)
        b.children = [a]
        await agent.undo()
        expect(obj.x).toBe(1)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([2, 1])
    })

    test('a setting moved to another folder runs the handlers of its new folder', async() => {
        const obj = {x: 1}
        const aChange = vi.fn(), bChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const a: UiObjectConfig = {type: 'folder', label: 'A', onChange: aChange, children: [x]}
        const b: UiObjectConfig = {type: 'folder', label: 'B', onChange: bChange, children: []}
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'R', children: [a, b]})
        await agent.set('r/a/x', 2)
        expect(aChange).toHaveBeenCalledTimes(1)
        a.children = []
        b.children = [x]
        await agent.set('r/b/x', 3)
        expect(bChange).toHaveBeenCalledTimes(1)
        expect(aChange).toHaveBeenCalledTimes(1)
    })

    test('a setting moved to another folder after the agent changed it: the undo runs the handlers of its new folder', async() => {
        const obj = {x: 1}
        const aChange = vi.fn(), bChange = vi.fn()
        const x: UiObjectConfig = {type: 'number', label: 'X', property: [obj, 'x']}
        const a: UiObjectConfig = {type: 'folder', label: 'A', onChange: aChange, children: [x]}
        const b: UiObjectConfig = {type: 'folder', label: 'B', onChange: bChange, children: []}
        const agent = new UiConfigRendererAgent(new JSUndoManager({bindHotKeys: false, limit: 100, debug: false}))
        agent.appendChild({type: 'folder', label: 'R', children: [a, b]})
        await agent.set('r/a/x', 2)
        a.children = []
        b.children = [x]
        await agent.undo()
        expect(obj.x).toBe(1)
        expect([aChange.mock.calls.length, bChange.mock.calls.length]).toEqual([1, 1])
    })

    test('a disabled folder makes what is in it read-only for the agent, as in the panels', async() => {
        const obj = {x: 1}
        const onClick = vi.fn()
        let off = true
        const agent = new UiConfigRendererAgent(false)
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'folder', label: 'F', disabled: () => off, children: [
                {type: 'folder', label: 'G', children: [{type: 'number', label: 'X', property: [obj, 'x']}]},
                {type: 'button', label: 'Go', onClick},
            ]},
        ]})
        expect(agent.outline('r/f', 2)).toContain('r/f/g/x · X: 1 (number, read-only)')
        expect(agent.info('r/f/g/x').readOnly).toBe(true)
        expect(await agent.set('r/f/g/x', 2)).toEqual(['r/f/g/x: not set (read-only)'])
        await expect(agent.press('r/f/go')).rejects.toThrow(/read-only/)
        expect([obj.x, onClick.mock.calls.length]).toEqual([1, 0])
        off = false
        expect(await agent.set('r/f/g/x', 2)).toEqual(['r/f/g/x: 1 → 2'])
        await agent.press('r/f/go')
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    test('undo and redo wait for an async action\'s undo and redo, one step after the other', async() => {
        const state = {made: 0}
        const log: string[] = []
        const later = () => new Promise(r => setTimeout(r, 10))
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'button', label: 'Make', onClick: async() => {
                const n = ++state.made
                return {undo: async() => { log.push('undo ' + n + ' start'); await later(); state.made--; log.push('undo ' + n + ' end') },
                    redo: async() => { await later(); state.made++ }}
            }},
        ]})
        await agent.press('r/make')
        await agent.press('r/make')
        expect(state.made).toBe(2)
        await agent.undo(2)
        expect(state.made).toBe(0)
        expect(log).toEqual(['undo 2 start', 'undo 2 end', 'undo 1 start', 'undo 1 end'])
        await agent.redo()
        expect(state.made).toBe(1)
    })

    test('a dropdown takes only its options', async() => {
        const {agent, diamond, onChange} = scene()
        expect(await agent.set('scene/diamond/cut', 'Princess')).toEqual(['scene/diamond/cut: not set (not an option: "Princess"; options: Round | Oval)'])
        expect(await agent.set('scene/diamond/cut', {shape: 'round'})).toEqual([expect.stringMatching(/^scene\/diamond\/cut: not set \(not an option/)])
        expect(diamond.cut).toBe('round')
        expect(await agent.set('scene/diamond/cut', 'oval')).toEqual(['scene/diamond/cut: "round" → "oval"'])
        expect(onChange).not.toHaveBeenCalled()
    })

    test('an undoable press is the agent\'s step in the history', async() => {
        const um = new JSUndoManager({bindHotKeys: false, limit: 100, debug: false})
        const agent = new UiConfigRendererAgent(um)
        const state = {n: 0}
        agent.appendChild({type: 'folder', label: 'R', children: [
            {type: 'button', label: 'Add', onClick: () => { state.n++; return () => { state.n-- } }},
        ]})
        await agent.press('r/add')
        expect(agent.history()).toBe('#0 Add (by agent)')
        expect(await agent.undo()).toEqual(['undid Add (by agent)'])
        expect(state.n).toBe(0)
    })

    test('agentValueText', () => {
        expect(agentValueText(0.123456)).toBe('0.1235')
        expect(agentValueText(new Color(0, 0, 1))).toBe('#0000ff')
        expect(agentValueText({x: 1, y: 2})).toBe('[1, 2]')
        expect(agentValueText('x'.repeat(100))).toMatch(/…"$/)
        expect(agentValueText(undefined)).toBe('—')
    })
})
