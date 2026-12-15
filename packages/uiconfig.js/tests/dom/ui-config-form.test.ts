// Ported from threepipe (tests/unit/ui-config-form.test.ts), where the form was UiConfigForm of
// @threepipe/plugin-tweakpane-editor; the tests of the parts that are new in uiconfig.js/dom are at the end.
import {afterAll, beforeAll, describe, expect, test, vi} from 'vitest'
import {Color, Vector3} from 'three'
import {JSUndoManager} from 'ts-browser-helpers'
import {UiConfigMethods, UiObjectConfig} from '../../src'
import {addIcons, isIntegerName, lucideIcon, lucideIcons, UiConfigForm, UiConfigFormTooltip} from '../../src/dom'
import {NumberUnitPreferences} from '../../src/number'

// Node has no DOM: a small element with what the form uses
class FakeElement {
    children: FakeElement[] = []
    parent?: FakeElement
    className = ''
    style: Record<string, any> = {setProperty: (k: string, v: string) => this.style[k] = v}
    textContent = ''
    value = ''
    checked = false
    disabled = false
    type = ''
    title = ''
    min = ''
    max = ''
    step = ''
    private _listeners = new Map<string, ((e: any) => void)[]>()
    innerHTML = ''
    attributes: Record<string, string> = {}
    classList = {
        add: (...c: string[]) => this.className = [...new Set([...this.className.split(' ').filter(Boolean), ...c])].join(' '),
        remove: (...c: string[]) => this.className = this.className.split(' ').filter(x => x && !c.includes(x)).join(' '),
        contains: (c: string) => this.className.split(' ').includes(c),
        toggle: (c: string, on: boolean) => on ? this.classList.add(c) : this.classList.remove(c),
    }
    constructor(readonly tagName: string) {}
    setAttribute(name: string, value: string) {
        this.attributes[name] = String(value)
    }
    removeAttribute(name: string) {
        delete this.attributes[name]
    }
    getAttribute(name: string) {
        return this.attributes[name] ?? null
    }
    insertBefore(c: FakeElement, ref: FakeElement) {
        c.remove()
        c.parent = this
        this.children.splice(this.children.indexOf(ref), 0, c)
        return c
    }
    get lastChild() {
        return this.children[this.children.length - 1] ?? null
    }
    appendChild(c: FakeElement) {
        c.parent = this
        this.children.push(c)
        return c
    }
    remove() {
        if (!this.parent) return
        this.parent.children = this.parent.children.filter(x => x !== this)
        this.parent = undefined
    }
    addEventListener(type: string, f: (e: any) => void) {
        this._listeners.set(type, [...this._listeners.get(type) ?? [], f])
    }
    removeEventListener(type: string, f: (e: any) => void) {
        this._listeners.set(type, (this._listeners.get(type) ?? []).filter(x => x !== f))
    }
    setPointerCapture() {}
    hasPointerCapture() {
        return false
    }
    releasePointerCapture() {}
    get ownerDocument() {
        return globalThis.document
    }
    fire(type: string, e: any = {}) {
        for (const f of this._listeners.get(type) ?? []) f({preventDefault: () => {}, pointerId: 1, clientX: 0, button: 0, ...e})
    }
    /** The elements below this one with one of the tag names of a selector like 'input, select' */
    querySelectorAll(selector: string) {
        const tags = selector.split(',').map(t => t.trim())
        return this.all().filter(e => tags.includes(e.tagName))
    }
    getBoundingClientRect() {
        return {left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0}
    }
    querySelector(selector: string) {
        return this.querySelectorAll(selector)[0] ?? null
    }
    focus() {}
    contains(e: unknown) {
        return e === this || this.all().includes(e as FakeElement)
    }
    get isConnected() {
        return !!this.parent
    }
    /** All elements below this one, depth first */
    all(): FakeElement[] {
        return this.children.flatMap(c => [c, ...c.all()])
    }
}

// a document with what the form uses, when there is none (Node)
const hadDocument = typeof globalThis.document !== 'undefined'
if (!hadDocument) {
    (globalThis as any).document = {
        createElement: () => {
            throw new Error('replaced in beforeAll')
        },
        activeElement: null,
        fullscreenElement: null,
        body: new FakeElement('body'),
        addEventListener() {},
        removeEventListener() {},
    }
}
const doc = globalThis.document as any
const createElement = doc.createElement
beforeAll(() => {
    UiConfigForm.InjectStyles = false
    UiConfigForm.Tooltips = false
    doc.createElement = (tag: string) => new FakeElement(tag)
    doc.activeElement = null
})
afterAll(() => {
    doc.createElement = createElement
    UiConfigForm.InjectStyles = true
    UiConfigForm.Tooltips = true
    if (!hadDocument) delete (globalThis as any).document
})

/** The row of a label, and its inputs */
function row(form: UiConfigForm, label: string) {
    const root = form.element as any as FakeElement
    const r = root.all().find(e => e.className.includes('ucf-row') && e.children[0]?.textContent === label)
    if (!r) throw new Error('no row ' + label)
    return {row: r, inputs: r.all().filter(e => e.tagName === 'input' || e.tagName === 'select')}
}

describe('UiConfigForm', () => {
    test('a slider shows its value in the range and in the number field', () => {
        const target = {size: 2.5}
        const form = new UiConfigForm([{type: 'slider', label: 'Size', property: [target, 'size'], bounds: [0, 4], stepSize: 0.1}])
        const [range, input] = row(form, 'Size').inputs
        expect(range.type).toBe('range')
        expect(range.value).toBe('2.5')
        expect(input.value).toBe('2.5')
    })

    test('a number change sets the binding, clamps it and calls onChange of the config, its folders and the form', () => {
        const target = {radius: 1}
        const own = vi.fn()
        const parent = vi.fn()
        const onChange = vi.fn()
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius'], bounds: [0, 10], onChange: own}
        const form = new UiConfigForm([{type: 'folder', label: 'Shape', children: [field], onChange: parent}], {onChange})
        const [input] = row(form, 'Radius').inputs
        input.value = '25'
        input.fire('change')
        expect(target.radius).toBe(10)
        expect(own).toHaveBeenCalledTimes(1)
        expect(parent).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledWith(field)
        expect(input.value).toBe('10')
    })

    test('change events carry the new and the previous value, also on undo and redo', () => {
        const target = {radius: 1}
        const events: [string, any, any][] = []
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius'], onChange: (e: any) => events.push(['field', e.value, e.lastValue])}
        const folder: UiObjectConfig = {type: 'folder', label: 'Shape', children: [field], onChange: (e: any) => events.push(['folder', e.value, e.lastValue])}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([folder], {undoManager})
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        expect(events).toEqual([['field', 4, 1], ['folder', 4, 1]])
        events.length = 0
        undoManager.undo()
        expect(events).toEqual([['field', 1, 4], ['folder', 1, 4]])
        events.length = 0
        undoManager.redo()
        expect(events).toEqual([['field', 4, 1], ['folder', 4, 1]])
    })

    test('its undo steps name the setting and its values: the agent renderer sees the person\'s edits', async() => {
        const {UiConfigRendererAgent} = await import('../../src/agent')
        const target = {radius: 1}
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const folder: UiObjectConfig = {type: 'folder', label: 'Shape', children: [field]}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([folder], {undoManager})
        const agent = new UiConfigRendererAgent(undoManager)
        agent.appendChild(folder)
        agent.outline('', 2)
        agent.seen()
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        expect(agent.changes()).toBe('Changed since your last turn:\n- shape/radius: 1 → 4 (by person)')
        expect(agent.history()).toBe('#0 shape/radius: 1 → 4 (by person)')
        expect(undoManager.stack[0]).toMatchObject({uid: field, lastVal: 1, val: 4})
    })

    test('the agent renderer sees a form edit that merges into the step it saw; an undo of a form step can be awaited', async() => {
        const {UiConfigRendererAgent} = await import('../../src/agent')
        const target = {radius: 1}
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([field], {undoManager})
        const agent = new UiConfigRendererAgent(undoManager)
        agent.appendChild(field)
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        agent.get('radius')
        agent.seen()
        // the same field again within a second: the form replaces its last step (one step from the first value)
        input.value = '5'
        input.fire('change')
        expect(undoManager.stack).toHaveLength(1)
        expect(agent.changes()).toBe('Changed since your last turn:\n- radius: 4 → 5 (by person)')

        // with a dispatchMode, the undo of a form step waits for the event that writes the value
        const t2 = {size: 1}
        const um2 = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form2 = new UiConfigForm([{type: 'number', label: 'Size', property: [t2, 'size'], dispatchMode: 'postFrame'}], {undoManager: um2})
        const [size] = row(form2, 'Size').inputs
        size.value = '3'
        size.fire('change')
        await new Promise(r => setTimeout(r, 20))
        expect(t2.size).toBe(3)
        await (um2.stack[0] as any).undo()
        expect(t2.size).toBe(1)
    })

    test('the agent renderer sees a form edit that the person undid or redid since it saw the value', async() => {
        const {UiConfigRendererAgent} = await import('../../src/agent')
        const target = {radius: 1}
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([field], {undoManager})
        const agent = new UiConfigRendererAgent(undoManager)
        agent.appendChild(field)
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        agent.get('radius')
        agent.seen()
        undoManager.undo() // the person, with the form's undo
        expect(target.radius).toBe(1)
        expect(agent.changes()).toBe('Changed since your last turn:\n- radius: 4 → 1 (by person)')
        agent.seen()
        undoManager.redo()
        expect(agent.changes()).toBe('Changed since your last turn:\n- radius: 1 → 4 (by person)')
        agent.seen()
        // an undo and a new edit: the undone step is gone from the stack
        undoManager.undo()
        input.value = '7'
        input.fire('change')
        expect(agent.changes()).toBe('Changed since your last turn:\n- radius: 4 → 7 (by person)')
    })

    test('a form that shares a config with the agent renderer shows the value the agent set', async() => {
        const {UiConfigRendererAgent} = await import('../../src/agent')
        const target = {radius: 1}
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const form = new UiConfigForm([field])
        const agent = new UiConfigRendererAgent()
        agent.appendChild(field)
        const [input] = row(form, 'Radius').inputs
        expect(input.value).toBe('1')
        await agent.set('radius', 6)
        await new Promise(r => setTimeout(r, 50))
        expect(row(form, 'Radius').inputs[0].value).toBe('6')
    })

    test('children with only a path use the binding of their folder, also in a nested folder', () => {
        const person = {name: {first: 'Ada'}, born: {year: 1815}}
        const form = new UiConfigForm([{type: 'folder', label: 'Person', value: person, children: [
            {type: 'input', label: 'First name', path: 'name.first'},
            {type: 'folder', label: 'Born', children: [{type: 'number', label: 'Year', path: 'born.year'}]},
        ]}])
        expect(row(form, 'First name').inputs[0].value).toBe('Ada')
        const [year] = row(form, 'Year').inputs
        expect(year.value).toBe('1815')
        year.value = '1816'
        year.fire('change')
        expect(person.born.year).toBe(1816)
    })

    test('a method-style onChange of a field in a folder is called on its config', () => {
        const target = {radius: 1}
        const seen: unknown[] = []
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius'], onChange(this: UiObjectConfig) {
            seen.push(this)
        }}
        const form = new UiConfigForm([{type: 'folder', label: 'Shape', children: [field]}])
        const [input] = row(form, 'Radius').inputs
        input.value = '2'
        input.fire('change')
        expect(seen).toEqual([field])
    })

    test('a vector bound to a plain object: an edit assigns a new value through the binding, and undo restores it', () => {
        const target = {offset: {x: 0, y: 0.5}}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'vec2', label: 'Offset', property: [target, 'offset']}], {undoManager})
        const inputs = row(form, 'Offset').inputs
        expect(inputs.map(i => i.value)).toEqual(['0', '0.5'])
        inputs[0].value = '2'
        inputs[0].fire('change')
        expect(target.offset).toEqual({x: 2, y: 0.5})
        undoManager.undo()
        expect(target.offset).toEqual({x: 0, y: 0.5})
    })

    test('a vector with getValue / setValue (a new object from each get): an edit and its undo call the setter', () => {
        const state = {x: 0, y: 0.5}
        const set = vi.fn((v: {x: number, y: number}) => Object.assign(state, v))
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'vec2', label: 'Offset', getValue: () => ({x: state.x, y: state.y}), setValue: set}], {undoManager})
        const inputs = row(form, 'Offset').inputs
        inputs[1].value = '3'
        inputs[1].fire('change')
        expect(set).toHaveBeenCalledTimes(1)
        expect(state).toEqual({x: 0, y: 3})
        undoManager.undo()
        expect(state).toEqual({x: 0, y: 0.5})
    })

    test('a folder\'s onChange can be a list of functions', () => {
        const target = {radius: 1}
        const parent = vi.fn()
        const form = new UiConfigForm([{type: 'folder', label: 'Shape', onChange: [parent], children: [
            {type: 'number', label: 'Radius', property: [target, 'radius']},
        ]}])
        const [input] = row(form, 'Radius').inputs
        input.value = '2'
        input.fire('change')
        expect(parent).toHaveBeenCalledTimes(1)
    })

    test('configs that a Tweakpane panel also draws: each onChange is called once, with the path of the change', () => {
        const target = {radius: 1}
        const outer = vi.fn()
        const parent = vi.fn()
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const folder: UiObjectConfig = {type: 'folder', label: 'Shape', children: [field], onChange: parent}
        const object: UiObjectConfig = {type: 'folder', label: 'Object', children: [folder], onChange: outer}
        // what the Tweakpane renderer sets on the children of a folder that it draws (tpFolderGenerator)
        for (const [p, ch] of [[object, folder], [folder, field]]) {
            ch.parentOnChange = (ev, ...args) => UiConfigMethods.DispatchOnChangeSync(p, {...ev}, ...args)
        }
        const form = new UiConfigForm([folder]) // the form draws the children of the object
        const [input] = row(form, 'Radius').inputs
        input.value = '2'
        input.fire('change')
        expect(parent).toHaveBeenCalledTimes(1)
        expect(parent.mock.calls[0][0]).toMatchObject({config: field, target: folder, configPath: [folder, field], last: true})
        expect(outer).toHaveBeenCalledTimes(1)
        expect(outer.mock.calls[0][0]).toMatchObject({config: field, target: object, configPath: [object, folder, field]})
    })

    test('a count takes whole numbers', () => {
        const target = {radialSegments: 8, width: 1, n: 1}
        const form = new UiConfigForm([
            {type: 'number', label: 'Radial Segments', property: [target, 'radialSegments']},
            {type: 'number', label: 'Width', property: [target, 'width']},
            {type: 'number', label: 'N', property: [target, 'n'], stepSize: 1},
        ])
        for (const [label, key] of [['Radial Segments', 'radialSegments'], ['Width', 'width'], ['N', 'n']] as const) {
            const [input] = row(form, label).inputs
            input.value = '3.4'
            input.fire('change')
            expect(target[key]).toBe(key === 'width' ? 3.4 : 3)
        }
        expect(isIntegerName('heightSegments')).toBe(true)
        expect(isIntegerName('radius')).toBe(false)
    })

    test('quick edits of one field are one undo step; another field is a new step', () => {
        const target = {a: 1, b: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([
            {type: 'number', label: 'A', property: [target, 'a']},
            {type: 'number', label: 'B', property: [target, 'b']},
        ], {undoManager})
        const [a] = row(form, 'A').inputs
        const [b] = row(form, 'B').inputs
        for (const v of ['2', '3', '4']) {
            a.value = v
            a.fire('change')
        }
        b.value = '5'
        b.fire('change')
        undoManager.undo()
        expect(target).toEqual({a: 4, b: 1})
        undoManager.undo()
        expect(target).toEqual({a: 1, b: 1})
        expect(a.value).toBe('1') // the form reads the value again after the undo
        undoManager.redo()
        expect(target.a).toBe(4)
    })

    test('checkbox, dropdown, vector, color and text', () => {
        const target = {visible: true, side: 0, position: new Vector3(1, 2, 3), color: new Color('#ff0000'), name: 'Box'}
        const onStructureChange = vi.fn()
        const form = new UiConfigForm([
            {type: 'checkbox', label: 'Visible', property: [target, 'visible']},
            {type: 'dropdown', label: 'Side', property: [target, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}]},
            {type: 'vec3', label: 'Position', property: [target, 'position']},
            {type: 'color', label: 'Color', property: [target, 'color']},
            {type: 'input', label: 'Name', property: [target, 'name']},
        ], {onStructureChange})

        const [check] = row(form, 'Visible').inputs
        expect(check.checked).toBe(true)
        check.checked = false
        check.fire('change')
        expect(target.visible).toBe(false)

        const [select] = row(form, 'Side').inputs
        expect(select.value).toBe('0')
        select.value = '1'
        select.fire('change')
        expect(target.side).toBe(1)
        expect(onStructureChange).toHaveBeenCalledTimes(1)

        const vec = row(form, 'Position').inputs
        expect(vec.map(i => i.value)).toEqual(['1', '2', '3'])
        const position = target.position
        vec[1].value = '7'
        vec[1].fire('change')
        expect(target.position).toBe(position) // set in place
        expect(position.toArray()).toEqual([1, 7, 3])

        const [color] = row(form, 'Color').inputs
        expect(color.value).toBe('#ff0000')
        color.value = '#00ff00'
        color.fire('input')
        expect(target.color.getHexString()).toBe('00ff00')

        const [text] = row(form, 'Name').inputs
        expect(text.value).toBe('Box')
        text.value = 'Ring'
        text.fire('change')
        expect(target.name).toBe('Ring')
    })

    test('a hidden config is not drawn until it shows; a config in the list twice is drawn once', () => {
        const target = {a: 1, b: 2}
        const a: UiObjectConfig = {type: 'number', label: 'A', property: [target, 'a']}
        const form = new UiConfigForm([a, a, {type: 'number', label: 'B', property: [target, 'b'], hidden: () => true}])
        const rows = (form.element as any as FakeElement).all().filter(e => e.className === 'ucf-row')
        expect(rows.map(r => r.children[0].textContent)).toEqual(['A'])
    })

    test('a button calls its function, then onChange and onStructureChange', async() => {
        const target = {reset: vi.fn()}
        const onChange = vi.fn()
        const onStructureChange = vi.fn()
        const form = new UiConfigForm([{type: 'button', label: 'Reset', property: [target, 'reset']}], {onChange, onStructureChange})
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(target.reset).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onStructureChange).toHaveBeenCalledTimes(1)
    })

    test('scrub: a drag of the name changes the number; the next drag is a new undo step', () => {
        const target = {width: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'number', label: 'Width', property: [target, 'width']}], {undoManager})
        const name = row(form, 'Width').row.children[0]
        const drag = (dx: number) => {
            name.fire('pointerdown', {clientX: 0})
            name.fire('pointermove', {clientX: dx})
            name.fire('pointerup')
        }
        drag(100) // no stepSize: a step for the value (0.1 from 1) per 10 px
        expect(target.width).toBeCloseTo(2)
        drag(100)
        expect(target.width).toBeCloseTo(3)
        undoManager.undo()
        expect(target.width).toBeCloseTo(2)
    })

    test('a slider, a colour and a scrub end with a final change (last: true)', () => {
        const target = {size: 1, color: new Color('#ff0000'), width: 1}
        const lasts: Record<string, boolean[]> = {size: [], color: [], width: []}
        const on = (k: string) => (e: any) => lasts[k].push(e.last)
        const form = new UiConfigForm([
            {type: 'slider', label: 'Size', property: [target, 'size'], bounds: [0, 4], onChange: on('size')},
            {type: 'color', label: 'Color', property: [target, 'color'], onChange: on('color')},
            {type: 'number', label: 'Width', property: [target, 'width'], onChange: on('width')},
        ])
        const [range] = row(form, 'Size').inputs
        range.value = '2'
        range.fire('input')
        range.value = '3'
        range.fire('input')
        range.fire('change') // released on the last value
        expect(lasts.size).toEqual([false, false, true])

        const [color] = row(form, 'Color').inputs
        color.value = '#00ff00'
        color.fire('input')
        color.fire('change') // the picker closes
        expect(lasts.color).toEqual([false, true])

        const name = row(form, 'Width').row.children[0]
        name.fire('pointerdown', {clientX: 0})
        name.fire('pointermove', {clientX: 50})
        name.fire('pointerup')
        expect(lasts.width).toEqual([false, true])
        name.fire('pointerdown', {clientX: 0}) // a click without a move: no change
        name.fire('pointerup')
        expect(lasts.width).toEqual([false, true])
    })

    test('the undo and redo of a dropdown call onStructureChange', () => {
        const target = {type: 'a'}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const onStructureChange = vi.fn()
        const form = new UiConfigForm([{type: 'dropdown', label: 'Type', property: [target, 'type'], children: [{label: 'A', value: 'a'}, {label: 'B', value: 'b'}]}], {undoManager, onStructureChange})
        const [select] = row(form, 'Type').inputs
        select.value = '1'
        select.fire('change')
        expect(onStructureChange).toHaveBeenCalledTimes(1)
        undoManager.undo()
        expect(target.type).toBe('a')
        expect(onStructureChange).toHaveBeenCalledTimes(2)
        undoManager.redo()
        expect(onStructureChange).toHaveBeenCalledTimes(3)
    })

    test('a committed number shows the clamped value, also while the field has the focus', () => {
        const target = {radius: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Radius', property: [target, 'radius'], bounds: [0, 10]}])
        const [input] = row(form, 'Radius').inputs
        doc.activeElement = input
        try {
            input.value = '25'
            input.fire('change') // Enter or the spinner, the focus stays
            expect(target.radius).toBe(10)
            expect(input.value).toBe('10')
        } finally {
            doc.activeElement = null
        }
    })

    test('an input field takes the type of its value: boolean, number or text', () => {
        const target = {autoNearFar: true, near: 0.5, name: 'Box'}
        const form = new UiConfigForm([
            {type: 'input', label: 'Auto Near Far', property: [target, 'autoNearFar']},
            {type: 'input', label: 'Near', property: [target, 'near']},
            {type: 'input', label: 'Name', property: [target, 'name']},
        ])
        const [check] = row(form, 'Auto Near Far').inputs
        expect(check.type).toBe('checkbox')
        check.checked = false
        check.fire('change')
        expect(target.autoNearFar).toBe(false)
        const [near] = row(form, 'Near').inputs
        expect(near.type).toBe('text') // a text field: it takes typed expressions (2*pi, 1m 20cm)
        expect((near as any).inputMode).toBe('decimal')
        near.value = '0.25'
        near.fire('change')
        expect(target.near).toBe(0.25)
        expect(row(form, 'Name').inputs[0].type).toBe('text')
    })

    test('a button runs the action it returns, as one undo step', async() => {
        const target = {x: 0}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([
            {type: 'button', label: 'Center', value: () => ({action: () => target.x = 5, undo: () => target.x = 0})},
            {type: 'button', label: 'Add', value: () => {
                target.x += 1
                return () => target.x -= 1 // an undo function: redo runs the button again
            }},
        ], {undoManager})
        const buttons = (form.element as any as FakeElement).all().filter(e => e.tagName === 'button')
        const click = async(b: FakeElement) => {
            b.fire('click')
            await new Promise(r => setTimeout(r, 0))
        }
        await click(buttons[0])
        expect(target.x).toBe(5)
        await click(buttons[1])
        expect(target.x).toBe(6)
        undoManager.undo()
        await new Promise(r => setTimeout(r, 0))
        expect(target.x).toBe(5)
        undoManager.undo()
        await new Promise(r => setTimeout(r, 0))
        expect(target.x).toBe(0)
        undoManager.redo()
        await new Promise(r => setTimeout(r, 0))
        expect(target.x).toBe(5)
    })

    test('disabled and readOnly callbacks apply again on refresh, also to the scrub', () => {
        const camera = {autoNearFar: true, near: 0.5}
        const form = new UiConfigForm([
            {type: 'checkbox', label: 'Auto Near Far', property: [camera, 'autoNearFar']},
            {type: 'number', label: 'Near', property: [camera, 'near'], readOnly: () => camera.autoNearFar},
        ])
        const [near] = row(form, 'Near').inputs
        const name = row(form, 'Near').row.children[0]
        expect(near.disabled).toBe(true)
        name.fire('pointerdown', {clientX: 0})
        name.fire('pointermove', {clientX: 50})
        name.fire('pointerup')
        expect(camera.near).toBe(0.5) // no scrub while read only
        const [check] = row(form, 'Auto Near Far').inputs
        check.checked = false
        check.fire('change') // the change refreshes the form
        expect(near.disabled).toBe(false)
        name.fire('pointerdown', {clientX: 0})
        name.fire('pointermove', {clientX: 50})
        name.fire('pointerup')
        expect(camera.near).not.toBe(0.5)
    })

    test('a refresh with no change writes nothing to the DOM', () => {
        const target = {n: 1, on: true, side: 0, color: new Color('#ff0000'), name: 'Box', size: 0.5, p: new Vector3(), tris: 12}
        const form = new UiConfigForm([
            {type: 'number', label: 'N', property: [target, 'n'], disabled: () => false},
            {type: 'checkbox', label: 'On', property: [target, 'on']},
            {type: 'dropdown', label: 'Side', property: [target, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}]},
            {type: 'color', label: 'Color', property: [target, 'color']},
            {type: 'input', label: 'Name', property: [target, 'name']},
            {type: 'slider', label: 'Size', property: [target, 'size']},
            {type: 'vec3', label: 'P', property: [target, 'p']},
            {type: 'monitor', label: 'Tris', property: [target, 'tris']},
            {type: 'button', label: 'Go', onClick: () => {}},
        ])
        const writes: string[] = []
        for (const el of (form.element as any as FakeElement).all()) {
            for (const key of ['value', 'checked', 'disabled', 'textContent'] as const) {
                let v = el[key]
                Object.defineProperty(el, key, {get: () => v, set: (x) => {
                    writes.push(key)
                    v = x
                }})
            }
        }
        form.refresh()
        form.refresh(true)
        expect(writes).toEqual([])
        target.tris = 14
        form.refresh()
        expect(writes).toEqual(['textContent'])
    })

    test('a method-style onClick is called on the config, as clickButton of uiconfig.js does', async() => {
        const seen: unknown[] = []
        const config: UiObjectConfig = {type: 'button', label: 'Go', onClick(this: UiObjectConfig) {
            seen.push(this)
        }}
        const form = new UiConfigForm([config])
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(seen).toEqual([config])
    })

    test('button callbacks get the click event, unless sendArgs is false', async() => {
        const got: unknown[][] = []
        const target = {go: (...a: unknown[]) => void got.push(['value', ...a])}
        const form = new UiConfigForm([
            {type: 'button', label: 'A', property: [target, 'go'], onClick: (...a: unknown[]) => void got.push(['onClick', ...a])},
            {type: 'button', label: 'B', sendArgs: false, onClick: (...a: unknown[]) => void got.push(['noArgs', ...a])},
        ])
        const [a, b] = (form.element as any as FakeElement).all().filter(e => e.tagName === 'button')
        const event = {shiftKey: true}
        a.fire('click', event)
        await new Promise(r => setTimeout(r, 0))
        b.fire('click', event)
        await new Promise(r => setTimeout(r, 0))
        expect(got.map(g => g.length)).toEqual([2, 2, 1])
        expect(got.map(g => g[0])).toEqual(['value', 'onClick', 'noArgs'])
        expect(got[0][1]).toMatchObject(event)
        expect(got[1][1]).toMatchObject(event)
    })

    test('a disabled folder disables the fields and buttons in it (also in a nested folder), and a refresh applies a change', () => {
        const state = {off: true}
        const target = {radius: 1}
        const onClick = vi.fn()
        const form = new UiConfigForm([{type: 'folder', label: 'Shape', disabled: () => state.off, children: [
            {type: 'number', label: 'Radius', property: [target, 'radius']},
            {type: 'folder', label: 'More', children: [{type: 'button', label: 'Go', onClick}]},
        ]}])
        const [input] = row(form, 'Radius').inputs
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        expect(input.disabled).toBe(true)
        expect(button.disabled).toBe(true)
        state.off = false
        form.refresh()
        expect(input.disabled).toBe(false)
        expect(button.disabled).toBe(false)
    })

    test('a field with a dispatchMode: the edit, its onChange and its undo run at that event', async() => {
        const target = {radius: 1}
        const onChange = vi.fn()
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'number', label: 'Radius', property: [target, 'radius'], dispatchMode: 'postFrame', onChange}], {undoManager})
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        expect(target.radius).toBe(1)
        expect(onChange).not.toHaveBeenCalled()
        await new Promise(r => setTimeout(r, 20))
        expect(target.radius).toBe(4)
        expect(onChange).toHaveBeenCalledTimes(1)
        undoManager.undo()
        expect(target.radius).toBe(4)
        await new Promise(r => setTimeout(r, 20))
        expect(target.radius).toBe(1)
    })

    test('a field with a dispatchMode: edits before the event run in order (back to the first value is kept)', async() => {
        const target = {radius: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Radius', property: [target, 'radius'], dispatchMode: 'postFrame'}])
        const [input] = row(form, 'Radius').inputs
        input.value = '2'
        input.fire('change')
        input.value = '1'
        input.fire('change')
        await new Promise(r => setTimeout(r, 20))
        expect(target.radius).toBe(1)
    })

    test('a vector with a dispatchMode: edits of two components before the event both apply', async() => {
        const target = {offset: [0, 0]}
        const form = new UiConfigForm([{type: 'vec2', label: 'Offset', property: [target, 'offset'], dispatchMode: 'postFrame'}])
        const inputs = row(form, 'Offset').inputs
        inputs[0].value = '1'
        inputs[0].fire('change')
        inputs[1].value = '2'
        inputs[1].fire('change')
        await new Promise(r => setTimeout(r, 20))
        expect(target.offset).toEqual([1, 2])
    })

    test('a focused number field with a dispatchMode shows the committed value after the edit runs', async() => {
        const target = {radius: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Radius', property: [target, 'radius'], bounds: [0, 10], dispatchMode: 'postFrame'}])
        const [input] = row(form, 'Radius').inputs
        doc.activeElement = input
        try {
            input.value = '25'
            input.fire('change')
            await new Promise(r => setTimeout(r, 20))
            expect(target.radius).toBe(10)
            expect(input.value).toBe('10')
        } finally {
            doc.activeElement = null
        }
    })

    test('a slider with a dispatchMode: the release still sends the final change (last), after the moves', async() => {
        const target = {size: 1}
        const lasts: boolean[] = []
        const form = new UiConfigForm([{type: 'slider', label: 'Size', property: [target, 'size'], bounds: [0, 4], dispatchMode: 'postFrame', onChange: (e: any) => lasts.push(e.last)}])
        const [range] = row(form, 'Size').inputs
        range.value = '2'
        range.fire('input')
        range.value = '3'
        range.fire('input')
        range.fire('change') // released in the same task as the last move
        await new Promise(r => setTimeout(r, 20))
        expect(target.size).toBe(3)
        expect(lasts).toEqual([false, false, true])
    })

    test('a focused number field with a dispatchMode shows the scrubbed value after the edit runs', async() => {
        const target = {width: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Width', property: [target, 'width'], dispatchMode: 'postFrame'}])
        const r = row(form, 'Width')
        const [input] = r.inputs
        doc.activeElement = input
        try {
            const name = r.row.children[0]
            name.fire('pointerdown', {clientX: 0})
            name.fire('pointermove', {clientX: 100})
            name.fire('pointerup')
            await new Promise(res => setTimeout(res, 20))
            expect(target.width).toBeCloseTo(2)
            expect(input.value).toBe('2')
        } finally {
            doc.activeElement = null
        }
    })

    test('a button with a dispatchMode: a second click before the event does not run it twice', async() => {
        const onClick = vi.fn()
        const form = new UiConfigForm([{type: 'button', label: 'Once', dispatchMode: 'postFrame', onClick}])
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        button.fire('click')
        await new Promise(r => setTimeout(r, 20))
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    test('a field with a dispatchMode: an error of the edit goes to onError', async() => {
        const onError = vi.fn()
        const error = new Error('no')
        const form = new UiConfigForm([{type: 'number', label: 'Bad', getValue: () => 1, setValue: () => {
            throw error
        }, dispatchMode: 'postFrame'}], {onError})
        const [input] = row(form, 'Bad').inputs
        input.value = '2'
        input.fire('change')
        await new Promise(r => setTimeout(r, 20))
        expect(onError).toHaveBeenCalledWith(error, expect.anything())
    })

    test('a field with a dispatchMode: the undo of an edit runs after the form was made again in onStructureChange', async() => {
        const target = {radius: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const configs: UiObjectConfig[] = [
            {type: 'number', label: 'Radius', property: [target, 'radius'], dispatchMode: 'postFrame'},
            {type: 'button', label: 'Rebuild', onClick: () => {}},
        ]
        let form: UiConfigForm
        const options = {undoManager, onStructureChange: () => {
            form.dispose()
            form = new UiConfigForm(configs, options)
        }}
        form = new UiConfigForm(configs, options)
        const [input] = row(form, 'Radius').inputs
        input.value = '4'
        input.fire('change')
        await new Promise(r => setTimeout(r, 20))
        expect(target.radius).toBe(4)
        ;(form.element as any as FakeElement).all().find(e => e.tagName === 'button')!.fire('click') // the form is made again
        await new Promise(r => setTimeout(r, 20))
        undoManager.undo()
        await new Promise(r => setTimeout(r, 20))
        expect(target.radius).toBe(1)
    })

    test('a toggle in a bar with a dispatchMode: two clicks before the event toggle twice', async() => {
        const target = {on: false}
        const form = new UiConfigForm([{type: 'checkbox', label: 'On', property: [target, 'on'], dispatchMode: 'postFrame'}], {layout: 'bar'})
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        button.fire('click')
        await new Promise(r => setTimeout(r, 20))
        expect(target.on).toBe(false)
        button.fire('click')
        await new Promise(r => setTimeout(r, 20))
        expect(target.on).toBe(true)
    })

    test('scrub with a dispatchMode: a second drag within a second is a new undo step', async() => {
        const target = {width: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'number', label: 'Width', property: [target, 'width'], dispatchMode: 'postFrame'}], {undoManager})
        const name = row(form, 'Width').row.children[0]
        const frame = () => new Promise(r => setTimeout(r, 20))
        name.fire('pointerdown', {clientX: 0})
        name.fire('pointermove', {clientX: 100})
        name.fire('pointerup') // released before the move runs
        await frame()
        expect(target.width).toBeCloseTo(2)
        name.fire('pointerdown', {clientX: 0})
        name.fire('pointermove', {clientX: 100})
        await frame()
        name.fire('pointerup')
        await frame()
        expect(target.width).toBeCloseTo(3)
        undoManager.undo()
        await frame()
        expect(target.width).toBeCloseTo(2)
    })

    test('quick edits of a field whose property changed its target between them are separate undo steps', () => {
        const a = {v: 1}, b = {v: 10}
        let target = a
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'number', label: 'V', property: () => [target, 'v']}], {undoManager})
        const [input] = row(form, 'V').inputs
        input.value = '2'
        input.fire('change')
        target = b
        input.value = '20'
        input.fire('change')
        expect([a.v, b.v]).toEqual([2, 20])
        undoManager.undo()
        expect([a.v, b.v]).toEqual([2, 10])
        undoManager.undo()
        expect([a.v, b.v]).toEqual([1, 10])
    })

    test('a dropdown with object values sets the option itself, and undo and the select follow it', () => {
        const optA = {id: 'a'}, optB = {id: 'b'}
        const target = {shape: optA as {id: string}}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'dropdown', label: 'Shape', property: [target, 'shape'], children: [
            {label: 'A', value: optA}, {label: 'B', value: optB},
        ]}], {undoManager})
        const [select] = row(form, 'Shape').inputs
        select.value = '1'
        select.fire('change')
        expect(target.shape).toBe(optB)
        form.refresh(true)
        expect(select.value).toBe('1')
        undoManager.undo()
        expect(target.shape).toBe(optA)
        expect(select.value).toBe('0')
    })

    test('a button with a dispatchMode runs at that event, not during the click', async() => {
        const onClick = vi.fn()
        const form = new UiConfigForm([{type: 'button', label: 'Later', dispatchMode: 'postFrame', onClick}])
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        expect(onClick).not.toHaveBeenCalled()
        await new Promise(r => setTimeout(r, 20))
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    test('the undo result of an onClick is one undo step', async() => {
        const target = {count: 0}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'button', label: 'Add', onClick: () => {
            target.count++
            return {undo: () => target.count--, redo: () => target.count++}
        }}], {undoManager})
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        button.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(target.count).toBe(1)
        undoManager.undo()
        await new Promise(r => setTimeout(r, 0))
        expect(target.count).toBe(0)
    })

    test('a button action: undo and redo read its current callbacks and call onStructureChange', async() => {
        const ids: number[] = []
        let next = 1
        const onStructureChange = vi.fn()
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        // like EntityComponentPlugin.addComponent: its undo replaces its redo, so a redo brings back the same id
        const add = () => {
            const id = next++
            ids.push(id)
            const action: any = {
                undo: () => {
                    ids.splice(ids.indexOf(id), 1)
                    action.redo = () => ids.push(id)
                },
                redo: () => ids.push(next++),
            }
            return action
        }
        const form = new UiConfigForm([{type: 'button', label: 'Add', onClick: add}], {undoManager, onStructureChange})
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        const wait = () => new Promise(r => setTimeout(r, 0))
        button.fire('click')
        await wait()
        expect(ids).toEqual([1])
        expect(onStructureChange).toHaveBeenCalledTimes(1)
        undoManager.undo()
        await wait()
        expect(ids).toEqual([])
        undoManager.redo()
        await wait()
        expect(ids).toEqual([1]) // the same id, from the redo that the undo set
        expect(onStructureChange).toHaveBeenCalledTimes(3)
    })

    test('a returned undo function: undo after a redo undoes the run of the redo', async() => {
        const objects: number[] = []
        let next = 1
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'button', label: 'Add', value: () => {
            const id = next++
            objects.push(id)
            return () => {
                const i = objects.indexOf(id)
                if (i >= 0) objects.splice(i, 1)
            }
        }}], {undoManager})
        const button = (form.element as any as FakeElement).all().find(e => e.tagName === 'button')!
        const wait = () => new Promise(r => setTimeout(r, 0))
        button.fire('click')
        await wait()
        undoManager.undo()
        await wait()
        undoManager.redo() // adds object 2
        await wait()
        expect(objects).toEqual([2])
        undoManager.undo()
        await wait()
        expect(objects).toEqual([])
    })

    test('small numbers keep their digits; float noise is not shown', () => {
        const target = {bias: 0.00001, sum: 0.1 + 0.2}
        const form = new UiConfigForm([
            {type: 'number', label: 'Bias', property: [target, 'bias'], stepSize: 0.00001},
            {type: 'number', label: 'Sum', property: [target, 'sum']},
        ])
        expect(row(form, 'Bias').inputs[0].value).toBe('0.00001')
        expect(row(form, 'Sum').inputs[0].value).toBe('0.3')
    })

    test('a vector bound to a tuple of numbers; vector bounds apply to each component', () => {
        const target = {clip: [1, 2, 3, 4], noise: new Vector3(0.5, 0.5, 0.5)}
        const form = new UiConfigForm([
            {type: 'vec4', label: 'Clip', property: [target, 'clip']},
            {type: 'vec3', label: 'Noise', property: [target, 'noise'], bounds: [0, 1]},
        ])
        const clip = row(form, 'Clip').inputs
        expect(clip.map(i => i.value)).toEqual(['1', '2', '3', '4'])
        clip[2].value = '7'
        clip[2].fire('change')
        expect(target.clip).toEqual([1, 2, 7, 4])
        const noise = row(form, 'Noise').inputs
        noise[0].value = '5'
        noise[0].fire('change')
        noise[1].value = '-1'
        noise[1].fire('change')
        expect(target.noise.toArray()).toEqual([1, 0, 0.5])
    })

    test('undo and redo show the value also in the field that has the focus', () => {
        const target = {radius: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'number', label: 'Radius', property: [target, 'radius']}], {undoManager})
        const [input] = row(form, 'Radius').inputs
        doc.activeElement = input
        try {
            input.value = '3'
            input.fire('change') // the spinner: the focus stays
            undoManager.undo()
            expect(target.radius).toBe(1)
            expect(input.value).toBe('1')
            undoManager.redo()
            expect(input.value).toBe('3')
            input.value = '3.5' // typing, not committed: a refresh from elsewhere keeps it
            form.refresh()
            expect(input.value).toBe('3.5')
        } finally {
            doc.activeElement = null
        }
    })

    test('after a rebuild, undo and redo of an older edit show in the form made in its place', () => {
        const target = {type: 'a', radius: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const configs: UiObjectConfig[] = [
            {type: 'dropdown', label: 'Type', property: [target, 'type'], children: [{label: 'A', value: 'a'}, {label: 'B', value: 'b'}]},
            {type: 'number', label: 'Radius', property: [target, 'radius']},
        ]
        // the page makes the form again on a structure change
        let form: UiConfigForm | undefined
        const make = () => {
            form?.dispose()
            form = new UiConfigForm(configs, {undoManager, onStructureChange: make})
        }
        make()
        const radius = () => row(form!, 'Radius').inputs[0]
        radius().value = '2'
        radius().fire('change')
        const select = row(form!, 'Type').inputs[0]
        select.value = '1'
        select.fire('change') // the form is made again
        undoManager.undo() // the dropdown: made again
        expect(target.type).toBe('a')
        undoManager.undo() // the radius, an edit of the first form
        expect(target.radius).toBe(1)
        expect(radius().value).toBe('1')
        undoManager.redo()
        expect(radius().value).toBe('2')
    })

    test('a slider drag with a pause is one undo step; a later drag is another', () => {
        const target = {size: 1}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const form = new UiConfigForm([{type: 'slider', label: 'Size', property: [target, 'size'], bounds: [0, 4]}], {undoManager})
        const [range] = row(form, 'Size').inputs
        let time = 1000
        const now = vi.spyOn(performance, 'now').mockImplementation(() => time)
        try {
            const move = (v: string) => {
                range.value = v
                range.fire('input')
            }
            move('2')
            time += 1500 // a pause in the drag
            move('3')
            range.fire('change') // released
            time += 1500
            move('4') // a new drag
            range.fire('change')
            undoManager.undo()
            expect(target.size).toBe(3)
            undoManager.undo()
            expect(target.size).toBe(1)
        } finally {
            now.mockRestore()
        }
    })

    test('a scrub shows the value in the number field also when the field has the focus', () => {
        const target = {width: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Width', property: [target, 'width']}])
        const {row: r, inputs: [input]} = row(form, 'Width')
        const name = r.children[0]
        doc.activeElement = input // the scrub prevents the default of the pointer down: the focus stays
        try {
            name.fire('pointerdown', {clientX: 0})
            name.fire('pointermove', {clientX: 50})
            expect(input.value).toBe(String(target.width))
            name.fire('pointermove', {clientX: 100})
            name.fire('pointerup')
            expect(target.width).toBeCloseTo(2)
            expect(input.value).toBe(String(target.width))
        } finally {
            doc.activeElement = null
        }
    })

    test('a drag with another button than the main one is not a scrub', () => {
        const target = {width: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Width', property: [target, 'width']}])
        const name = row(form, 'Width').row.children[0]
        name.fire('pointerdown', {clientX: 0, button: 2}) // the right button: the page can show its menu
        name.fire('pointermove', {clientX: 50})
        name.fire('pointerup')
        expect(target.width).toBe(1)
    })

    test('a scrub moves by the stepSize per 10 pixels, else by a step for the value and the bounds', () => {
        const target = {bias: 0, small: 0}
        const form = new UiConfigForm([
            {type: 'number', label: 'Bias', property: [target, 'bias'], bounds: [-0.001, 0.001], stepSize: 0.00001},
            {type: 'number', label: 'Small', property: [target, 'small'], bounds: [0, 0.1]},
        ])
        const scrub = (label: string, dx: number) => {
            const name = row(form, label).row.children[0]
            name.fire('pointerdown', {clientX: 0})
            name.fire('pointermove', {clientX: dx})
            name.fire('pointerup')
        }
        scrub('Bias', 30)
        expect(target.bias).toBeCloseTo(0.00003, 10)
        scrub('Small', 20) // no stepSize: 0.01 (a tenth of the bounds, for a value of 0) per 10 px
        expect(target.small).toBeCloseTo(0.02, 10)
    })

    test('the arrow keys step by the stepSize (Shift 10x, Alt 0.1x); without one, by 1; a typed value off the step is kept', () => {
        const target = {bias: 0, size: 0.5, n: 0, offset: new Vector3()}
        const form = new UiConfigForm([
            {type: 'number', label: 'Bias', property: [target, 'bias'], bounds: [-0.001, 0.001], stepSize: 0.00001},
            {type: 'slider', label: 'Size', property: [target, 'size'], bounds: [0, 1], stepSize: () => 0.05},
            {type: 'number', label: 'N', property: [target, 'n']},
            {type: 'vec3', label: 'Offset', property: [target, 'offset'], stepSize: 0.1},
        ])
        const key = (el: FakeElement, k: string, mods = {}) => el.fire('keydown', {key: k, ...mods})
        const bias = row(form, 'Bias').inputs[0]
        key(bias, 'ArrowUp')
        expect(target.bias).toBe(0.00001)
        expect(bias.value).toBe('0.00001')
        const size = row(form, 'Size').inputs[1]
        key(size, 'ArrowUp')
        expect(target.size).toBe(0.55)
        key(size, 'ArrowDown', {altKey: true})
        expect(target.size).toBe(0.545)
        const n = row(form, 'N').inputs[0]
        key(n, 'ArrowUp', {shiftKey: true})
        expect(target.n).toBe(10)
        key(n, 'ArrowLeft')
        expect(target.n).toBe(10)
        const [, y] = row(form, 'Offset').inputs
        key(y, 'ArrowDown')
        expect(target.offset.y).toBe(-0.1)
        // a typed value off the step is kept
        bias.value = '0.000015'
        bias.fire('change')
        expect(target.bias).toBe(0.000015)
    })

    test('a number field takes expressions; an invalid one shows the value again', () => {
        const target = {a: 1, offset: new Vector3()}
        const form = new UiConfigForm([
            {type: 'number', label: 'A', property: [target, 'a'], bounds: [0, 100]},
            {type: 'vec3', label: 'Offset', property: [target, 'offset']},
        ])
        const [a] = row(form, 'A').inputs
        a.value = '2 + 3 * 4'
        a.fire('change')
        expect(target.a).toBe(14)
        a.value = '2^10' // clamped to the bounds
        a.fire('change')
        expect(target.a).toBe(100)
        expect(a.value).toBe('100')
        a.value = 'alert(1)'
        a.fire('change')
        expect(target.a).toBe(100)
        expect(a.value).toBe('100')
        const [x] = row(form, 'Offset').inputs
        x.value = 'sqrt(2)/2'
        x.fire('change')
        expect(target.offset.x).toBeCloseTo(Math.SQRT1_2)
    })

    test('a vector component changes with a drag of its axis name, as one undo step', () => {
        const target = {offset: new Vector3(1, 2, 3)}
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const lasts: boolean[] = []
        const form = new UiConfigForm([{type: 'vec3', label: 'Offset', property: [target, 'offset'], stepSize: 0.5, onChange: (e: any) => lasts.push(e.last)}], {undoManager})
        const axes = (form.element as any as FakeElement).all().filter(e => e.className === 'ucf-axis')
        expect(axes.map(e => e.textContent)).toEqual(['X', 'Y', 'Z'])
        const [, yAxis] = axes
        yAxis.fire('pointerdown', {clientX: 0})
        yAxis.fire('pointermove', {clientX: 20})
        yAxis.fire('pointermove', {clientX: 40})
        yAxis.fire('pointerup')
        expect(target.offset.toArray()).toEqual([1, 4, 3])
        expect(row(form, 'Offset').inputs[1].value).toBe('4')
        expect(lasts).toEqual([false, false, true])
        undoManager.undo()
        expect(target.offset.toArray()).toEqual([1, 2, 3])
    })
    test('a unit: the person picks the unit the fields of its type show; typed values can carry a unit', () => {
        NumberUnitPreferences.Persist = false
        NumberUnitPreferences.Reset()
        try {
            const target = {height: 1.5, depth: 0.2, angle: Math.PI / 2, mass: 3, offset: new Vector3(1, 0, 0)}
            const form = new UiConfigForm([
                {type: 'number', label: 'Height', property: [target, 'height'], unit: 'm', bounds: [0, 2]},
                {type: 'slider', label: 'Depth', property: [target, 'depth'], unit: 'm', bounds: [0, 1], stepSize: 0.01},
                {type: 'number', label: 'Angle', property: [target, 'angle'], unit: 'rad'},
                {type: 'number', label: 'Mass', property: [target, 'mass'], unit: 'kg'},
                {type: 'vec3', label: 'Offset', property: [target, 'offset'], unit: 'm'},
            ])
            const [height, unit] = row(form, 'Height').inputs
            expect(height.value).toBe('1.5')
            expect(unit.className).toContain('ucf-unit')
            expect(unit.children.map(o => o.textContent)).toEqual(['m', 'cm', 'mm', 'km', 'in', 'ft', 'mi'])
            expect(unit.value).toBe('m')
            // a unit that is not in numberUnits: a label
            const mass = row(form, 'Mass').inputs[1]
            expect(mass.children.map(o => o.textContent)).toEqual(['kg'])
            expect(mass.className).toContain('ucf-unit-fixed')

            unit.value = 'cm'
            unit.fire('change')
            expect(NumberUnitPreferences.Get('distance')).toBe('cm')
            // every distance field shows centimetres
            expect(height.value).toBe('150')
            expect(row(form, 'Depth').inputs[1].value).toBe('20')
            expect(row(form, 'Offset').inputs.slice(0, 3).map(i => i.value)).toEqual(['100', '0', '0'])
            expect(row(form, 'Offset').inputs[3].value).toBe('cm')
            expect(row(form, 'Angle').inputs[0].value).toBe(String(+(Math.PI / 2).toPrecision(12)))
            // typed in the shown unit, stored in the unit of the property
            height.value = '120'
            height.fire('change')
            expect(target.height).toBeCloseTo(1.2)
            height.value = '1in'
            height.fire('change')
            expect(target.height).toBeCloseTo(0.0254)
            height.value = '1m 20cm'
            height.fire('change')
            expect(target.height).toBeCloseTo(1.2)
            height.value = '5m' // the bounds are in the unit of the property
            height.fire('change')
            expect(target.height).toBe(2)
            expect(height.value).toBe('200')
            // the keys step by the stepSize in the shown unit
            row(form, 'Depth').inputs[1].fire('keydown', {key: 'ArrowUp'})
            expect(target.depth).toBeCloseTo(0.21)
            expect(row(form, 'Depth').inputs[1].value).toBe('21')
            // the drag too: 1 cm per 10 px
            const name = row(form, 'Depth').row.children[0]
            name.fire('pointerdown', {clientX: 0})
            name.fire('pointermove', {clientX: 30})
            name.fire('pointerup')
            expect(target.depth).toBeCloseTo(0.24)
            expect(row(form, 'Depth').inputs[1].value).toBe('24')
            // an angle field takes degrees
            const angle = row(form, 'Angle').inputs[0]
            angle.value = '45deg'
            angle.fire('change')
            expect(target.angle).toBeCloseTo(Math.PI / 4)
            form.dispose()
        } finally {
            NumberUnitPreferences.Set('distance', undefined)
            NumberUnitPreferences.Persist = true
            NumberUnitPreferences.Reset()
        }
    })

    test('a bar shows the value of a field in the unit picked for its type', () => {
        NumberUnitPreferences.Persist = false
        NumberUnitPreferences.Reset()
        try {
            const target = {height: 1.5, angle: Math.PI}
            const form = new UiConfigForm([
                {type: 'number', label: 'Height', property: [target, 'height'], unit: 'm'},
                {type: 'monitor', label: 'Angle', property: [target, 'angle'], unit: 'rad'},
            ], {layout: 'bar'})
            const values = () => (form.element as any as FakeElement).all().filter(e => e.className === 'ucf-value' || e.className.startsWith('ucf-value ')).map(e => e.textContent)
            expect(values()).toEqual(['1.5 m', '3.142 rad'])
            NumberUnitPreferences.Set('distance', 'mm')
            NumberUnitPreferences.Set('angle', 'deg')
            expect(values()).toEqual(['1500 mm', '180°'])
            form.dispose()
        } finally {
            NumberUnitPreferences.Set('distance', undefined)
            NumberUnitPreferences.Set('angle', undefined)
            NumberUnitPreferences.Persist = true
            NumberUnitPreferences.Reset()
        }
    })

    test('a disposed form does not listen to the unit picks', () => {
        NumberUnitPreferences.Persist = false
        const target = {height: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Height', property: [target, 'height'], unit: 'm'}])
        const [height] = row(form, 'Height').inputs
        form.dispose()
        NumberUnitPreferences.Set('distance', 'cm')
        expect(height.value).toBe('1')
        NumberUnitPreferences.Set('distance', undefined)
        NumberUnitPreferences.Persist = true
    })

    test('dispose removes the form', () => {
        const host = new FakeElement('div')
        const form = new UiConfigForm([])
        host.appendChild(form.element as any)
        form.dispose()
        expect(host.children).toEqual([])
    })
})

/** The element below the form with a class, and a text (the label) when given */
function find(form: UiConfigForm, cls: string, label?: string) {
    const root = form.element as any as FakeElement
    const el = root.all().find(e => e.className.split(' ').includes(cls) &&
        (label === undefined || e.textContent === label || e.children.some(c => c.className === 'ucf-label' && c.textContent === label)))
    if (!el) throw new Error(`no .${cls} ${label ?? ''}`)
    return el
}

describe('UiConfigForm bar and stack layouts', () => {
    test('a bar is a toolbar; a button with an icon has the icon and the label, one without an icon the label as text', () => {
        const form = new UiConfigForm([
            {type: 'button', label: 'Snapshot', icon: 'camera', value: () => {}},
            {type: 'button', label: 'Plain', value: () => {}},
        ], {layout: 'bar'})
        const root = form.element as any as FakeElement
        expect(root.className).toBe('ucf ucf-bar')
        expect(root.getAttribute('role')).toBe('toolbar')
        const snap = find(form, 'ucf-button', 'Snapshot')
        expect(snap.className).toContain('ucf-has-icon')
        expect(snap.children.map(c => c.className)).toEqual(['ucf-icon', 'ucf-label'])
        expect(snap.children[0].innerHTML).toMatch(/^<svg[^>]*viewBox="0 0 24 24".*aria-hidden="true"/)
        // the accessible name is the label also when only the icon shows
        expect(snap.getAttribute('aria-label')).toBe('Snapshot')
        expect(find(form, 'ucf-button', 'Plain').children).toEqual([])
    })

    test('an icon: SVG markup is drawn inline, a URL as an image, an unknown name draws nothing', () => {
        const form = new UiConfigForm([
            {type: 'button', label: 'A', icon: '<svg viewBox="0 0 1 1"></svg>', value: () => {}},
            {type: 'button', label: 'B', icon: 'https://example.com/i.png', value: () => {}},
            {type: 'button', label: 'C', icon: 'no-such-icon', value: () => {}},
        ], {layout: 'bar'})
        expect(find(form, 'ucf-button', 'A').children[0].innerHTML).toBe('<svg viewBox="0 0 1 1"></svg>')
        const img = find(form, 'ucf-button', 'B').children[0].children[0]
        expect(img.tagName).toBe('img')
        expect((img as any).src).toBe('https://example.com/i.png')
        // an unknown name is no icon: the label shows, without the icon layout (a phone bar would show a blank button)
        const c = find(form, 'ucf-button', 'C')
        expect(c.children).toEqual([])
        expect(c.className).not.toContain('ucf-has-icon')
    })

    test('markup that does not start with <svg (an XML prolog, a comment) is drawn inline, not as an image', () => {
        const form = new UiConfigForm([
            {type: 'button', label: 'X', icon: '<?xml version="1.0"?><svg viewBox="0 0 1 1"></svg>', value: () => {}},
            {type: 'button', label: 'Y', icon: '<!-- icon --><svg viewBox="0 0 1 1"></svg>', value: () => {}},
        ], {layout: 'bar'})
        for (const l of ['X', 'Y']) {
            const icon = find(form, 'ucf-button', l).children[0]
            expect(icon.innerHTML).toContain('<svg')
            expect(icon.children).toEqual([])
        }
    })

    test('a synchronous button is never disabled (it keeps the focus); a failed run sends no change events', async() => {
        const sets: boolean[] = []
        const onChange = vi.fn()
        const onStructureChange = vi.fn()
        const fail: UiObjectConfig = {type: 'button', label: 'Fail', onChange, value: async() => {
            throw new Error('nope')
        }}
        const form = new UiConfigForm([
            {type: 'button', label: 'Sync', value: () => {}},
            fail,
        ], {layout: 'bar', onStructureChange, onError: () => {}})
        const b = find(form, 'ucf-button', 'Sync')
        let disabled = false
        Object.defineProperty(b, 'disabled', {get: () => disabled, set: (v: boolean) => {
            sets.push(v)
            disabled = v
        }})
        b.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(sets).not.toContain(true)
        expect(onStructureChange).toHaveBeenCalledTimes(1) // the sync button ran fine
        find(form, 'ucf-button', 'Fail').fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(onChange).not.toHaveBeenCalled()
        expect(onStructureChange).toHaveBeenCalledTimes(1)
    })

    test('a monitor shows whole numbers as they are, fractions short, and a three.js colour as its hex code', () => {
        const s = {big: 1234567, frac: 0.123456, mid: 1234.567, color: new Color('#ff8800')}
        const form = new UiConfigForm([
            {type: 'monitor', label: 'Big', property: [s, 'big']},
            {type: 'monitor', label: 'Frac', property: [s, 'frac']},
            {type: 'monitor', label: 'Mid', property: [s, 'mid']},
            {type: 'monitor', label: 'Color', property: [s, 'color']},
        ], {layout: 'stack'})
        const v = (l: string) => find(form, 'ucf-readout', l).children.find(c => c.className === 'ucf-value')!.textContent
        expect(v('Big')).toBe('1234567')
        expect(v('Frac')).toBe('0.1235')
        expect(v('Mid')).toBe('1235')
        expect(v('Color')).toBe('#ff8800')
    })

    test('an icon that is a function is drawn again on refresh when it changes', () => {
        const state = {playing: false}
        const form = new UiConfigForm([
            {type: 'button', label: 'Play', icon: () => state.playing ? 'pause' : 'play', value: () => {}},
        ], {layout: 'bar'})
        const icon = find(form, 'ucf-icon')
        const before = icon.innerHTML
        state.playing = true
        form.refresh()
        expect(icon.innerHTML).not.toBe(before)
        expect(icon.innerHTML).toContain('<svg')
    })

    test('a label that is a function is drawn again on refresh, also the accessible name', () => {
        const state = {running: false}
        const form = new UiConfigForm([
            {type: 'button', label: () => state.running ? 'Pause' : 'Play', icon: () => state.running ? 'pause' : 'play', value: () => {}},
            {type: 'button', label: () => state.running ? 'Stop' : 'Go', value: () => {}},
        ], {layout: 'bar'})
        const b = find(form, 'ucf-button', 'Play')
        const plain = find(form, 'ucf-button', 'Go')
        state.running = true
        form.refresh()
        expect(b.children[1].textContent).toBe('Pause')
        expect(b.getAttribute('aria-label')).toBe('Pause')
        expect(plain.textContent).toBe('Stop')
    })

    test('a field button without an icon keeps its value when its label changes', () => {
        const state = {r: 0.5, unit: 'm'}
        const form = new UiConfigForm([{type: 'number', label: () => 'Size ' + state.unit, property: [state, 'r']}], {layout: 'bar'})
        const b = find(form, 'ucf-more', 'Size m')
        state.unit = 'cm'
        form.refresh()
        expect(b.children.map(c => [c.className, c.textContent])).toEqual([['ucf-label', 'Size cm'], ['ucf-value', '0.5']])
        expect(b.getAttribute('aria-label')).toBe('Size cm')
    })

    test('an icon that is a function can come and go: the icon element and ucf-has-icon follow it', () => {
        const state = {icon: ''}
        const form = new UiConfigForm([{type: 'button', label: 'Go', icon: () => state.icon, value: () => {}}], {layout: 'bar'})
        const b = find(form, 'ucf-button', 'Go')
        expect(b.children.map(c => c.className)).toEqual(['ucf-label'])
        expect(b.className).not.toContain('ucf-has-icon')
        state.icon = 'play'
        form.refresh()
        expect(b.children.map(c => c.className)).toEqual(['ucf-icon', 'ucf-label'])
        expect(b.className).toContain('ucf-has-icon')
        expect(b.children[0].innerHTML).toContain('<svg')
        state.icon = ''
        form.refresh()
        expect(b.children.map(c => c.className)).toEqual(['ucf-label'])
        expect(b.className).not.toContain('ucf-has-icon')
        expect(b.getAttribute('aria-label')).toBe('Go')
    })

    test('a checkbox in a bar is a toggle button: a click flips the binding, aria-pressed follows, also after a change elsewhere', () => {
        const target = {autoRotate: false}
        const onChange = vi.fn()
        const form = new UiConfigForm([
            {type: 'checkbox', label: 'Auto rotate', icon: 'rotate-3d', property: [target, 'autoRotate'], onChange},
        ], {layout: 'bar'})
        const b = find(form, 'ucf-toggle', 'Auto rotate')
        expect(b.tagName).toBe('button')
        expect(b.getAttribute('aria-pressed')).toBe('false')
        b.fire('click')
        expect(target.autoRotate).toBe(true)
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(b.getAttribute('aria-pressed')).toBe('true')
        target.autoRotate = false
        form.refresh()
        expect(b.getAttribute('aria-pressed')).toBe('false')
    })

    test('an async button is disabled and busy until its promise settles; a rejection goes to onError and enables it again', async() => {
        let resolve!: () => void
        const onError = vi.fn()
        const fail: UiObjectConfig = {type: 'button', label: 'Fail', value: async() => {
            throw new Error('nope')
        }}
        const form = new UiConfigForm([
            {type: 'button', label: 'Export', value: () => new Promise<void>(r => resolve = r)},
            fail,
        ], {layout: 'bar', onError})
        const b = find(form, 'ucf-button', 'Export')
        b.fire('click')
        await Promise.resolve()
        expect(b.disabled).toBe(true)
        expect(b.className).toContain('ucf-busy')
        // a refresh while it runs keeps it disabled
        form.refresh()
        expect(b.disabled).toBe(true)
        resolve()
        await new Promise(r => setTimeout(r, 0))
        expect(b.disabled).toBe(false)
        expect(b.className).not.toContain('ucf-busy')

        const f = find(form, 'ucf-button', 'Fail')
        f.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(onError).toHaveBeenCalledTimes(1)
        expect(onError.mock.calls[0][0]).toBeInstanceOf(Error)
        expect(onError.mock.calls[0][1]).toBe(fail)
        expect(f.disabled).toBe(false)
    })

    test('the form layout: a button that throws also goes to onError (no unhandled rejection)', async() => {
        const onError = vi.fn()
        const form = new UiConfigForm([{type: 'button', label: 'Fail', value: () => {
            throw new Error('nope')
        }}], {onError})
        const b = find(form, 'ucf-button', 'Fail')
        b.fire('click')
        await new Promise(r => setTimeout(r, 0))
        expect(onError).toHaveBeenCalledTimes(1)
        expect(b.disabled).toBe(false)
    })

    test('a folder in a bar is a group with its label as the accessible name', () => {
        const form = new UiConfigForm([{type: 'folder', label: 'Views', children: [
            {type: 'button', label: 'Top', value: () => {}},
            {type: 'button', label: 'Left', value: () => {}},
        ]}], {layout: 'bar'})
        const g = find(form, 'ucf-group')
        expect(g.getAttribute('role')).toBe('group')
        expect(g.getAttribute('aria-label')).toBe('Views')
        expect(g.children.map(c => c.textContent)).toEqual(['Views', 'Top', 'Left'])
        // the name as a heading (shown in a stack by the CSS), hidden from screen readers: the group's name has it
        expect(g.children[0].className).toBe('ucf-group-head')
        expect(g.children[0].getAttribute('aria-hidden')).toBe('true')
    })

    test('a hidden config is drawn, and shown or hidden on refresh as hidden changes (stack)', () => {
        const state = {mode: 'normal', uv: 0}
        const form = new UiConfigForm([
            {type: 'button', label: 'Always', value: () => {}},
            {type: 'number', label: 'UV Set', property: [state, 'uv'], hidden: () => state.mode !== 'uv'},
            {type: 'folder', label: 'Extra', hidden: () => state.mode !== 'uv', children: [{type: 'button', label: 'In extra', value: () => {}}]},
        ], {layout: 'stack'})
        expect(() => find(form, 'ucf-more', 'UV Set')).toThrow()
        expect(() => find(form, 'ucf-group')).toThrow()
        expect(find(form, 'ucf-button', 'Always').style.display).toBe('')
        state.mode = 'uv'
        form.refresh()
        const uv = find(form, 'ucf-more', 'UV Set')
        const extra = find(form, 'ucf-group')
        expect(uv.style.display).toBe('')
        expect(extra.style.display).toBe('')
        expect(extra.all().some(e => e.textContent === 'In extra')).toBe(true)
        state.mode = 'normal'
        form.refresh()
        expect(uv.style.display).toBe('none')
        expect(extra.style.display).toBe('none')
        state.mode = 'uv'
        form.refresh()
        expect(uv.style.display).toBe('')
    })

    test('the form layout shows or hides a config on refresh too', () => {
        const state = {on: false, v: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Value', property: [state, 'v'], hidden: () => !state.on}])
        state.on = true
        form.refresh()
        const r = row(form, 'Value').row
        expect(r.style.display).toBe('')
        state.on = false
        form.refresh()
        expect(r.style.display).toBe('none')
    })

    test.each(['form', 'bar', 'stack'] as const)('%s: a field hidden while its object is missing is drawn when it shows, in its place', (layout) => {
        const state: {obj: {x: number} | null} = {obj: null}
        const form = new UiConfigForm([
            {type: 'button', label: 'First', value: () => {}},
            {type: 'number', label: 'X', hidden: () => !state.obj, getValue: () => state.obj!.x, setValue: (v: number) => state.obj!.x = v},
            {type: 'button', label: 'Last', value: () => {}},
        ], {layout})
        const root = form.element as any as FakeElement
        const labels = () => root.children.filter(e => e.style.display !== 'none').map(e => e.textContent || e.children.map(c => c.textContent).join(''))
        expect(labels().length).toBe(2)
        state.obj = {x: 7}
        form.refresh()
        expect(labels().length).toBe(3)
        expect(root.children.length).toBe(3)
        expect(root.all().some(e => e.tagName === 'input' && e.value === '7') || root.all().some(e => e.textContent === '7')).toBe(true)
        expect(labels()[1]).toMatch(/X/)
    })

    test('a hidden field whose value throws when it shows goes to onError and leaves nothing half drawn', () => {
        const state = {on: false}
        const onError = vi.fn()
        const form = new UiConfigForm([
            {type: 'input', label: 'X', hidden: () => !state.on, getValue: () => { throw new Error('no value') }, setValue: () => {}},
            {type: 'button', label: 'Last', value: () => {}},
        ], {onError})
        const root = form.element as any as FakeElement
        const count = root.all().length
        state.on = true
        form.refresh()
        expect(onError).toHaveBeenCalledTimes(1)
        expect(root.all().length).toBe(count)
    })

    test.each(['form', 'stack'] as const)('%s: a field (or a folder) hidden again is not read on refresh; it updates when it shows', (layout) => {
        const state: {obj: {x: number} | null} = {obj: {x: 1}}
        const onError = vi.fn()
        const field = (label: string) => ({type: 'number', label, hidden: () => !state.obj, getValue: () => state.obj!.x, setValue: () => {}})
        const form = new UiConfigForm([
            field('X'),
            {type: 'folder', label: 'More', hidden: () => !state.obj, children: [{...field('Y'), hidden: undefined}]},
        ], {layout, onError})
        const root = form.element as any as FakeElement
        state.obj = null
        form.refresh()
        form.refresh(true)
        expect(onError).not.toHaveBeenCalled()
        state.obj = {x: 4}
        form.refresh()
        expect(onError).not.toHaveBeenCalled()
        const shown = root.all().filter(e => e.tagName === 'input' && e.value === '4').length + root.all().filter(e => e.className.includes('ucf-value') && e.textContent === '4').length
        expect(shown).toBe(2)
    })

    test('a hidden callback that throws on refresh goes to onError; the other fields still update', () => {
        const state = {fail: false, b: 2}
        const onError = vi.fn()
        const form = new UiConfigForm([
            {type: 'number', label: 'A', property: [state, 'b'], hidden: () => {
                if (state.fail) throw new Error('no hidden')
                return false
            }},
            {type: 'number', label: 'B', property: [state, 'b']},
        ], {onError})
        state.fail = true
        state.b = 5
        form.refresh()
        expect(onError).toHaveBeenCalled()
        expect(onError.mock.calls[0][0].message).toBe('no hidden')
        expect(row(form, 'B').inputs.map(i => i.value)).toContain('5')
    })

    test('a field whose value throws on refresh goes to onError; the other fields still update', () => {
        const state = {fail: false, a: 1, b: 2}
        const onError = vi.fn()
        const form = new UiConfigForm([
            {type: 'number', label: 'A', getValue: () => {
                if (state.fail) throw new Error('no value')
                return state.a
            }, setValue: () => {}},
            {type: 'number', label: 'B', property: [state, 'b']},
        ], {onError})
        state.fail = true
        state.b = 5
        form.refresh()
        expect(onError).toHaveBeenCalledTimes(1)
        expect(onError.mock.calls[0][0].message).toBe('no value')
        expect(row(form, 'B').inputs.map(i => i.value)).toContain('5')
    })

    test('a field that hides closes its open popover', () => {
        const state = {on: true, v: 1}
        const form = new UiConfigForm([{type: 'number', label: 'Value', property: [state, 'v'], hidden: () => !state.on}], {layout: 'bar'})
        const b = find(form, 'ucf-more', 'Value')
        const hadWindow = typeof globalThis.window !== 'undefined'
        if (!hadWindow) (globalThis as any).window = {innerWidth: 800, innerHeight: 600}
        try {
            b.fire('click')
        } finally {
            if (!hadWindow) delete (globalThis as any).window
        }
        const body = doc.body as FakeElement
        const pop = body.children[body.children.length - 1]
        expect(pop.getAttribute('role')).toBe('dialog')
        expect(pop.isConnected).toBe(true)
        state.on = false
        form.refresh()
        expect(pop.isConnected).toBe(false)
        expect(b.getAttribute('aria-expanded')).toBe('false')
    })

    test('a dropdown in a bar is a select with the label as its name; a change sets the binding', () => {
        const target = {side: 0}
        const form = new UiConfigForm([{type: 'dropdown', label: 'Side', icon: 'layers', property: [target, 'side'], children: [
            {label: 'Front', value: 0}, {label: 'Back', value: 1},
        ]}], {layout: 'bar'})
        const chip = find(form, 'ucf-chip', 'Side')
        const sel = chip.all().find(e => e.tagName === 'select')!
        expect(sel.getAttribute('aria-label')).toBe('Side')
        expect(sel.value).toBe('0')
        sel.value = '1'
        sel.fire('change')
        expect(target.side).toBe(1)
    })

    test('a dropdown without an icon keeps its select when its label changes', () => {
        const state = {side: 0, n: 1}
        const form = new UiConfigForm([{type: 'dropdown', label: () => 'Side ' + state.n, property: [state, 'side'], children: [
            {label: 'Front', value: 0}, {label: 'Back', value: 1},
        ]}], {layout: 'bar'})
        const chip = find(form, 'ucf-chip', 'Side 1')
        state.n = 2
        form.refresh()
        expect(chip.children.map(c => c.tagName)).toEqual(['span', 'select'])
        expect(chip.children[0].textContent).toBe('Side 2')
        const sel = chip.children[1]
        sel.value = '1'
        sel.fire('change')
        expect(state.side).toBe(1)
    })

    test('a slider in a bar is a button with its value; the field is drawn for the popover', () => {
        const target = {roughness: 0.25}
        const form = new UiConfigForm([{type: 'slider', label: 'Roughness', property: [target, 'roughness'], bounds: [0, 1]}], {layout: 'bar'})
        const b = find(form, 'ucf-more', 'Roughness')
        expect(b.getAttribute('aria-expanded')).toBe('false')
        const value = b.children.find(c => c.className === 'ucf-value')!
        expect(value.textContent).toBe('0.25')
        target.roughness = 0.5
        form.refresh()
        expect(value.textContent).toBe('0.5')
    })

    test('a given label stays as it is; a label from the key of the property gets spaces', () => {
        const target = {roughnessMap: 1}
        const form = new UiConfigForm([
            {type: 'button', label: 'camera.fitObject', value: () => {}},
            {type: 'number', property: [target, 'roughnessMap']},
        ], {layout: 'bar'})
        expect(find(form, 'ucf-button', 'camera.fitObject')).toBeTruthy()
        expect(find(form, 'ucf-more', 'roughness Map')).toBeTruthy()
    })

    test('a colour in a bar shows its hex code and a swatch: a three.js colour or a number', () => {
        const target = {c: new Color('#ff8800'), n: 0x00ff00}
        const form = new UiConfigForm([
            {type: 'color', label: 'C', property: [target, 'c']},
            {type: 'color', label: 'N', property: [target, 'n']},
        ], {layout: 'bar'})
        for (const [label, hex] of [['C', '#ff8800'], ['N', '#00ff00']]) {
            const value = find(form, 'ucf-more', label).children.find(c => c.className.includes('ucf-value'))!
            expect(value.textContent).toBe(hex)
            expect(value.className).toContain('ucf-swatch')
            expect(value.style['--ucf-swatch']).toBe(hex)
        }
    })

    test('a button shows the key of shortcutOf at the end of its row, and follows a change', () => {
        let key = 'S'
        const snap: UiObjectConfig = {type: 'button', label: 'Snapshot', icon: 'camera', value: () => {}}
        const form = new UiConfigForm([snap, {type: 'button', label: 'Other', value: () => {}}], {
            layout: 'stack', shortcutOf: c => c === snap ? key : undefined,
        })
        const b = find(form, 'ucf-button', 'Snapshot')
        expect(b.children.map(c => c.className)).toEqual(['ucf-icon', 'ucf-label', 'ucf-key'])
        expect(b.children[2].textContent).toBe('S')
        expect(b.children[2].getAttribute('aria-hidden')).toBe('true')
        expect(find(form, 'ucf-button', 'Other').children.map(c => c.className)).toEqual(['ucf-label'])
        key = 'Shift+S'
        form.refresh()
        expect(b.children[2].textContent).toBe('Shift+S')
        key = ''
        form.refresh()
        expect(b.children.map(c => c.className)).toEqual(['ucf-icon', 'ucf-label'])
    })

    test('a monitor in a stack is a read-only row with the value, updated on refresh', () => {
        const stats = {triangles: 1200}
        const form = new UiConfigForm([{type: 'monitor', label: 'Triangles', property: [stats, 'triangles']}], {layout: 'stack'})
        const r = find(form, 'ucf-readout', 'Triangles')
        expect(r.tagName).toBe('div')
        const value = r.children.find(c => c.className === 'ucf-value')!
        expect(value.textContent).toBe('1200')
        stats.triangles = 46000
        form.refresh()
        expect(value.textContent).toBe('46000')
    })

    test('layout: a class that the page added stays when the layout changes (also through form)', () => {
        const form = new UiConfigForm([{type: 'button', label: 'A', value: () => {}}], {layout: 'bar'})
        const el = form.element as any as FakeElement
        el.classList.add('my-toolbar')
        form.layout = 'stack'
        expect(el.className.split(' ').sort()).toEqual(['my-toolbar', 'ucf', 'ucf-stack'])
        form.layout = 'form'
        expect(el.className.split(' ').sort()).toEqual(['my-toolbar', 'ucf'])
        form.layout = 'bar'
        expect(el.className.split(' ').sort()).toEqual(['my-toolbar', 'ucf', 'ucf-bar'])
    })

    test('layout: bar to stack keeps the elements; to form draws rows', () => {
        const target = {on: true}
        const form = new UiConfigForm([{type: 'checkbox', label: 'On', property: [target, 'on']}], {layout: 'bar'})
        const b = find(form, 'ucf-toggle', 'On')
        form.layout = 'stack'
        expect((form.element as any).className).toBe('ucf ucf-stack')
        expect(find(form, 'ucf-toggle', 'On')).toBe(b)
        form.layout = 'form'
        expect((form.element as any).className).toBe('ucf')
        expect((form.element as any).getAttribute('role')).toBe(null)
        expect(row(form, 'On').inputs[0].type).toBe('checkbox')
        expect(() => find(form, 'ucf-toggle')).toThrow()
    })
})

// the parts that are new in uiconfig.js/dom
describe('UiConfigForm in uiconfig.js/dom', () => {
    const frame = () => new Promise(r => setTimeout(r, 0)) // Node has no requestAnimationFrame: a timeout

    test('config.uiRefresh refreshes the form: at once with immediate, else in the next frame', async() => {
        const target = {radius: 1}
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const form = new UiConfigForm([field])
        const [input] = row(form, 'Radius').inputs
        target.radius = 2
        field.uiRefresh?.(false, 'immediate')
        expect(input.value).toBe('2')
        target.radius = 3
        field.uiRefresh?.()
        expect(input.value).toBe('2')
        await frame()
        expect(input.value).toBe('3')
        form.dispose()
    })

    test('a refresh of a folder refreshes the fields in it; refresh() still reads every field', () => {
        const target = {a: 1, b: 1}
        const folder: UiObjectConfig = {type: 'folder', label: 'F', children: [{type: 'number', label: 'A', property: [target, 'a']}]}
        const form = new UiConfigForm([folder, {type: 'number', label: 'B', property: [target, 'b']}])
        target.a = 5
        target.b = 5
        folder.uiRefresh?.(true, 'immediate')
        expect(row(form, 'A').inputs[0].value).toBe('5')
        expect(row(form, 'B').inputs[0].value).toBe('1')
        form.refresh()
        expect(row(form, 'B').inputs[0].value).toBe('5')
    })

    test('the refresh of the form is one listener of the config: another renderer and an assigned function keep theirs; dispose removes only its own', () => {
        const target = {radius: 1}
        const other = vi.fn()
        const assigned = vi.fn()
        const field: UiObjectConfig = {type: 'number', label: 'Radius', property: [target, 'radius']}
        const removeOther = UiConfigMethods.AddRefreshListener(field, other)
        field.uiRefresh = assigned
        const form = new UiConfigForm([field])
        const [input] = row(form, 'Radius').inputs
        target.radius = 4
        field.uiRefresh?.(false, 'immediate')
        expect(input.value).toBe('4')
        expect(other).toHaveBeenCalledTimes(1)
        expect(assigned).toHaveBeenCalledTimes(1)
        const uiRef = {}
        field.uiRef = uiRef
        form.dispose()
        expect(field.uiRef).toBe(uiRef) // the uiRef of another renderer stays
        target.radius = 6
        field.uiRefresh?.(false, 'immediate')
        expect(input.value).toBe('4') // the disposed form does not listen
        expect(other).toHaveBeenCalledTimes(2)
        expect(assigned).toHaveBeenCalledTimes(2)
        removeOther()
        expect(field.uiRefresh).toBe(assigned)
    })

    test('a form made again (the layout to form and back) listens once per config', () => {
        const target = {on: true}
        const field: UiObjectConfig = {type: 'checkbox', label: 'On', property: [target, 'on']}
        const form = new UiConfigForm([field], {layout: 'bar'})
        form.layout = 'form'
        form.layout = 'bar'
        const b = find(form, 'ucf-toggle', 'On')
        target.on = false
        field.uiRefresh?.(false, 'immediate')
        expect(b.getAttribute('aria-pressed')).toBe('false')
        form.dispose()
        expect(field.uiRefresh).toBeUndefined()
    })

    test('the select and vector aliases: a dropdown and a vector', () => {
        const target = {side: 0, p: new Vector3(1, 2, 3)}
        const form = new UiConfigForm([
            {type: 'select', label: 'Side', property: [target, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}]},
            {type: 'vector', label: 'P', property: [target, 'p']},
        ])
        const [sel] = row(form, 'Side').inputs
        expect(sel.tagName).toBe('select')
        sel.value = '1'
        sel.fire('change')
        expect(target.side).toBe(1)
        const p = row(form, 'P').inputs
        expect(p.map(i => i.value)).toEqual(['1', '2', '3'])
        const bar = new UiConfigForm([{type: 'select', label: 'Side', property: [target, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}]}], {layout: 'bar'})
        expect(find(bar, 'ucf-chip', 'Side').all().some(e => e.tagName === 'select')).toBe(true)
    })

    test('the tooltip hook: a bar button with an icon or a key; the text follows the label and the key; no tooltip in a stack', () => {
        UiConfigForm.Tooltips = true
        try {
            const state = {playing: false}
            let key = 'S'
            const shown = new Map<string, string>()
            const removed: string[] = []
            const tooltip: UiConfigFormTooltip = (el, text, info) => {
                shown.set(info.label, text)
                return () => removed.push(text)
            }
            const snap: UiObjectConfig = {type: 'button', label: 'Snapshot', value: () => {}}
            const form = new UiConfigForm([
                {type: 'button', label: () => state.playing ? 'Pause' : 'Play', icon: 'play', value: () => {}},
                snap,
                {type: 'button', label: 'Plain', value: () => {}},
            ], {layout: 'bar', tooltip, shortcutOf: c => c === snap ? key : undefined})
            expect([...shown.entries()]).toEqual([['Play', 'Play'], ['Snapshot', 'Snapshot (S)']])
            state.playing = true
            key = 'Shift+S'
            form.refresh()
            expect(shown.get('Pause')).toBe('Pause')
            expect(shown.get('Snapshot')).toBe('Snapshot (Shift+S)')
            expect(removed).toEqual(['Play', 'Snapshot (S)'])
            form.layout = 'stack' // the row shows the label and the key
            expect(removed).toEqual(['Play', 'Snapshot (S)', 'Pause', 'Snapshot (Shift+S)'])
            form.layout = 'bar'
            expect(shown.size).toBe(3)
            form.dispose()
            expect(removed.length).toBe(6)
        } finally {
            UiConfigForm.Tooltips = false
        }
    })

    test('the default tooltip is the native title; tooltip: false turns it off; the accessible name stays the label', () => {
        UiConfigForm.Tooltips = true
        try {
            const configs = (): UiObjectConfig[] => [{type: 'button', label: 'Snapshot', icon: 'camera', value: () => {}}]
            const form = new UiConfigForm(configs(), {layout: 'bar'})
            const b = find(form, 'ucf-button', 'Snapshot')
            expect(b.title).toBe('Snapshot')
            expect(b.getAttribute('aria-label')).toBe('Snapshot')
            const off = new UiConfigForm(configs(), {layout: 'bar', tooltip: false})
            expect(find(off, 'ucf-button', 'Snapshot').title).toBe('')
        } finally {
            UiConfigForm.Tooltips = false
        }
    })

    test('icons: the Lucide set by name, and icons that the app adds by name', () => {
        expect(lucideIcon('camera')).toMatch(/^<svg[^>]*viewBox="0 0 24 24"/)
        expect(lucideIcon('no-such-icon')).toBeUndefined()
        expect(Object.keys(lucideIcons)).toContain('chevron-down')
        addIcons({logo: '<svg viewBox="0 0 2 2"></svg>', camera: '<svg id="my-camera"></svg>'})
        try {
            const form = new UiConfigForm([
                {type: 'button', label: 'Logo', icon: 'logo', value: () => {}},
                {type: 'button', label: 'Cam', icon: 'camera', value: () => {}},
            ], {layout: 'bar'})
            expect(find(form, 'ucf-button', 'Logo').children[0].innerHTML).toBe('<svg viewBox="0 0 2 2"></svg>')
            expect(find(form, 'ucf-button', 'Cam').children[0].innerHTML).toBe('<svg id="my-camera"></svg>') // the app's takes the place of the Lucide one
        } finally {
            addIcons({logo: undefined, camera: undefined})
        }
        const form = new UiConfigForm([{type: 'button', label: 'Cam', icon: 'camera', value: () => {}}], {layout: 'bar'})
        expect(find(form, 'ucf-button', 'Cam').children[0].innerHTML).toBe(lucideIcon('camera'))
    })

    test('a button runs through methods.performAction: the undo manager of the form gets one step', async() => {
        const undoManager = new JSUndoManager({limit: 100, debug: false, bindHotKeys: false})
        const target = {x: 0}
        const form = new UiConfigForm([{type: 'button', label: 'Add', value: () => {
            target.x++
            return () => target.x--
        }}], {undoManager})
        expect(form.undoManager).toBe(undoManager)
        const perform = vi.spyOn(form.methods, 'performAction')
        find(form, 'ucf-button', 'Add').fire('click')
        await frame()
        expect(perform).toHaveBeenCalledTimes(1)
        expect(target.x).toBe(1)
        undoManager.undo()
        await frame()
        expect(target.x).toBe(0)
    })

    test('without an undoManager, the form makes none (no key bindings of its own)', () => {
        const form = new UiConfigForm([])
        expect(form.undoManager).toBeUndefined()
    })

    test('something that waits for a frame event of the form (a dispatchMode) gets one', async() => {
        const form = new UiConfigForm([])
        const postFrame = vi.fn()
        form.addEventListener('postFrame', postFrame)
        await frame()
        expect(postFrame).toHaveBeenCalledTimes(1)
        form.removeEventListener('postFrame', postFrame)
    })
})
