import {describe, expect, test, vi} from 'vitest'
import {Color, Vector3} from 'three'
import {JSUndoManager} from 'ts-browser-helpers'
import {UiObjectConfig} from 'uiconfig.js'
import {UiConfigPanel, View} from '../src'

const q = <T extends Element = HTMLInputElement>(root: Element, sel: string) => root.querySelector(sel) as T
const qa = <T extends Element = HTMLInputElement>(root: Element, sel: string) => Array.from(root.querySelectorAll(sel)) as T[]
const fire = (el: Element, type: string) => el.dispatchEvent(new Event(type, {bubbles: true}))
const undoManager = () => new JSUndoManager({bindHotKeys: false, limit: 100})
/** the row of a label */
const row = (root: Element, label: string) => qa<HTMLElement>(root, '.ucp-row').find(r => r.querySelector('.ucp-label')?.textContent === label)!

function makeObject() {
    return {visible: true, name: 'cube', intensity: 1, count: 4, mode: 'b', color: new Color(0xff8800), position: new Vector3(1, 2, 3), tint: 0x00ff00}
}
function makeConfig(o = makeObject(), expanded = true) {
    const onChange = vi.fn()
    const config: UiObjectConfig = {
        type: 'folder', label: 'Object', expanded, onChange,
        children: [
            {type: 'checkbox', label: 'Visible', property: [o, 'visible']},
            {type: 'input', label: 'Name', property: [o, 'name']},
            {type: 'slider', label: 'Intensity', bounds: [0, 10], stepSize: 0.01, property: [o, 'intensity']},
            {type: 'number', label: 'Count', stepSize: 1, property: [o, 'count']},
            {type: 'dropdown', label: 'Mode', property: [o, 'mode'], children: [{label: 'A', value: 'a'}, {label: 'B', value: 'b'}]},
            {type: 'color', label: 'Color', property: [o, 'color']},
            {type: 'color', label: 'Tint', property: [o, 'tint']},
            {type: 'vec3', label: 'Position', property: [o, 'position']},
            {type: 'monitor', label: 'Info', property: [o, 'name']},
        ],
    }
    return {o, config, onChange}
}

/** every config in a tree (children that are functions are called) */
function allConfigs(c: UiObjectConfig, out: UiObjectConfig[] = []): UiObjectConfig[] {
    out.push(c)
    const ch = typeof c.children === 'function' ? (c.children as any)() : c.children
    for (const x of ch ?? []) {
        const v = typeof x === 'function' ? x() : x
        for (const y of [v].flat(2)) if (y) allConfigs(y, out)
    }
    return out
}

describe('binding', () => {
    test('reads the values into the controls', () => {
        const {config} = makeConfig()
        const panel = new UiConfigPanel()
        panel.appendChild(config)
        const el = panel.element
        expect(q(row(el, 'Visible'), 'input').checked).toBe(true)
        expect(q(row(el, 'Name'), 'input').value).toBe('cube')
        expect(q(row(el, 'Intensity'), '.ucp-slider').value).toBe('1')
        expect(q(row(el, 'Intensity'), '.ucp-number').value).toBe('1.00') // the decimals of stepSize
        expect(q(row(el, 'Count'), 'input').value).toBe('4')
        expect(q<HTMLSelectElement>(row(el, 'Mode'), 'select').selectedOptions[0].textContent).toBe('B')
        expect(q(row(el, 'Color'), '.ucp-input').value).toBe('#ff8800')
        expect(q(row(el, 'Tint'), '.ucp-input').value).toBe('#00ff00')
        expect(qa(row(el, 'Position'), '.ucp-input').map(i => i.value)).toEqual(['1.00', '2.00', '3.00'])
        expect(q(row(el, 'Info'), 'output').textContent).toBe('cube')
        panel.dispose()
    })

    test('writes through the binding and calls onChange of the config and of each parent', async() => {
        const {o, config, onChange} = makeConfig()
        const childChange = vi.fn()
        ;(config.children![0] as UiObjectConfig).onChange = childChange
        const root: UiObjectConfig = {type: 'panel', label: 'Root', onChange: vi.fn(), children: [config]}
        const panel = new UiConfigPanel()
        panel.appendChild(root)
        const el = panel.element
        const check = q(row(el, 'Visible'), 'input')
        check.checked = false
        fire(check, 'change')
        expect(o.visible).toBe(false)
        expect(childChange).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange.mock.calls[0][0]).toMatchObject({config: config.children![0], target: config, last: true, value: false, lastValue: true})
        expect(onChange.mock.calls[0][0].configPath).toEqual([config, config.children![0]])
        expect((root.onChange as any).mock.calls[0][0].configPath).toEqual([root, config, config.children![0]])

        const name = q(row(el, 'Name'), 'input')
        name.value = 'sphere'
        fire(name, 'change')
        expect(o.name).toBe('sphere')

        const count = q(row(el, 'Count'), 'input')
        count.value = '7.6'
        fire(count, 'change')
        expect(o.count).toBe(8) // a whole step: rounded
        count.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowUp', shiftKey: true}))
        expect(o.count).toBe(18)

        const sel = q<HTMLSelectElement>(row(el, 'Mode'), 'select')
        sel.value = '0'
        fire(sel, 'change')
        expect(o.mode).toBe('a')

        const color = o.color
        const hex = q(row(el, 'Color'), '.ucp-input')
        hex.value = '00ff00'
        fire(hex, 'change')
        expect(o.color).toBe(color) // changed in place
        expect(o.color.getHexString()).toBe('00ff00')
        const tint = q(row(el, 'Tint'), '.ucp-input')
        tint.value = '#123456'
        fire(tint, 'change')
        expect(o.tint).toBe(0x123456)

        const pos = o.position
        const y = qa(row(el, 'Position'), '.ucp-input')[1]
        y.value = '5'
        fire(y, 'change')
        expect(o.position).toBe(pos)
        expect(o.position.toArray()).toEqual([1, 5, 3])

        const slider = q(row(el, 'Intensity'), '.ucp-slider')
        slider.value = '20'
        fire(slider, 'input')
        expect(o.intensity).toBe(10) // bounds
        panel.dispose()
    })

    test('an input bound to a number or boolean gets a number field or a checkbox; unknown types by value', () => {
        const o = {a: 2, b: true, c: 'x', d: new Color(1, 0, 0), e: [1, 2]}
        const panel = new UiConfigPanel()
        panel.appendChild({type: 'folder', label: 'F', expanded: true, children: [
            {type: 'input', label: 'A', property: [o, 'a']},
            {type: 'input', label: 'B', property: [o, 'b']},
            {type: 'whatever', label: 'C', property: [o, 'c']},
            {type: 'whatever', label: 'D', property: [o, 'd']},
            {type: 'whatever', label: 'E', property: [o, 'e']},
            {type: 'input', label: 'T', rows: 4, property: [o, 'c']},
        ]})
        const el = panel.element
        expect(q(row(el, 'A'), 'input').classList.contains('ucp-number')).toBe(true)
        expect(q(row(el, 'B'), 'input').type).toBe('checkbox')
        expect(q(row(el, 'C'), 'input').value).toBe('x')
        expect(q(row(el, 'D'), 'input[type=color]')).toBeTruthy()
        expect(qa(row(el, 'E'), '.ucp-vec input').length).toBe(2)
        expect(Number(q<HTMLTextAreaElement>(row(el, 'T'), 'textarea').rows)).toBe(4)
        panel.dispose()
    })
})

describe('undo', () => {
    test('one undo step per edit; a drag (last: false ... last: true) is one step; undo calls onChange of the parents', () => {
        const um = undoManager()
        const {o, config, onChange} = makeConfig()
        const panel = new UiConfigPanel({undoManager: um})
        panel.appendChild(config)
        const slider = q(row(panel.element, 'Intensity'), '.ucp-slider')
        for (const v of ['2', '3', '4']) {
            slider.value = v
            fire(slider, 'input')
        }
        fire(slider, 'change')
        const name = q(row(panel.element, 'Name'), 'input')
        name.value = 'a'
        fire(name, 'change')
        name.value = 'b'
        fire(name, 'change')
        expect(o.intensity).toBe(4)
        expect(o.name).toBe('b')
        // the two names are two edits; the drag is one
        expect(um.stack.length).toBe(3)
        onChange.mockClear()
        um.undo()
        um.undo()
        expect(o.name).toBe('cube')
        um.undo()
        expect(o.intensity).toBe(1)
        return Promise.resolve().then(() => new Promise(r => setTimeout(r, 0))).then(() => {
            // onUndoRedo of the steps: the folder hears the undo too
            expect(onChange).toHaveBeenCalled()
            um.redo()
            expect(o.name).toBe('cube') // the first redo is the drag
            expect(o.intensity).toBe(4)
            panel.dispose()
        })
    })

    test('no undo manager by default, and no hotkeys', () => {
        const panel = new UiConfigPanel()
        expect(panel.undoManager).toBeUndefined()
        panel.dispose()
    })
})

describe('refresh', () => {
    test('uiRefresh(true) on the root refreshes everything in the next frame; a value that did not change is not written', async() => {
        const {o, config} = makeConfig()
        const root: UiObjectConfig = {type: 'panel', label: 'Root', children: [config]}
        const panel = new UiConfigPanel()
        panel.appendChild(root)
        const el = panel.element
        const name = q(row(el, 'Name'), 'input')
        let writes = 0
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!
        Object.defineProperty(name, 'value', {get() { return desc.get!.call(this) }, set(v) { writes++; desc.set!.call(this, v) }})
        o.intensity = 5
        o.position.set(7, 8, 9)
        o.color.set(0x0000ff)
        root.uiRefresh!(false)
        panel.flush()
        // not deep: the fields did not refresh
        expect(q(row(el, 'Intensity'), '.ucp-number').value).toBe('1.00')
        root.uiRefresh!(true)
        expect(q(row(el, 'Intensity'), '.ucp-number').value).toBe('1.00') // queued
        await new Promise(r => requestAnimationFrame(r))
        await new Promise(r => setTimeout(r, 20))
        expect(q(row(el, 'Intensity'), '.ucp-number').value).toBe('5.00')
        expect(q(row(el, 'Intensity'), '.ucp-slider').style.getPropertyValue('--ucp-fill')).toBe('50%')
        expect(qa(row(el, 'Position'), '.ucp-input').map(i => i.value)).toEqual(['7.00', '8.00', '9.00'])
        expect(q(row(el, 'Color'), '.ucp-input').value).toBe('#0000ff')
        expect(writes).toBe(0) // the name did not change
        root.uiRefresh!(true, 'immediate')
        expect(writes).toBe(0)
        o.name = 'cone'
        root.uiRefresh!(true, 'immediate')
        expect(writes).toBe(1)
        expect(q(row(el, 'Info'), 'output').textContent).toBe('cone')
        panel.dispose()
    })

    test('label, hidden, disabled and readOnly are re-evaluated (values and functions); a disabled folder disables its fields', () => {
        const s = {label: 'One', hidden: false, disabled: false, ro: false, folderDisabled: false}
        const o = {a: 1, t: 'x'}
        const a: UiObjectConfig = {type: 'number', label: () => s.label, hidden: () => s.hidden, disabled: () => s.disabled, property: [o, 'a']}
        const t: UiObjectConfig = {type: 'input', label: 'T', readOnly: () => s.ro, property: [o, 't']}
        const later: UiObjectConfig = {type: 'number', label: 'Later', hidden: true, property: [o, 'missing']}
        const folder: UiObjectConfig = {type: 'folder', label: 'F', expanded: true, disabled: () => s.folderDisabled, children: [a, t, later]}
        const panel = new UiConfigPanel()
        panel.appendChild(folder)
        const el = panel.element
        expect(row(el, 'One')).toBeTruthy()
        expect(row(el, 'Later')).toBeUndefined() // hidden at the start: not drawn
        s.label = 'Two'
        s.disabled = true
        s.ro = true
        folder.uiRefresh!(true, 'immediate')
        const r = row(el, 'Two')
        expect(r).toBeTruthy()
        expect(q(r, 'input').disabled).toBe(true)
        expect(r.classList.contains('ucp-disabled')).toBe(true)
        expect(q(row(el, 'T'), 'input').readOnly).toBe(true)
        s.hidden = true
        a.uiRefresh!(false, 'immediate')
        expect(r.hidden).toBe(true)
        s.hidden = false
        s.disabled = false
        s.ro = false
        later.hidden = false
        folder.uiRefresh!(true, 'immediate')
        expect(r.hidden).toBe(false)
        expect(q(r, 'input').disabled).toBe(false)
        expect(row(el, 'Later')).toBeTruthy() // drawn now, in its place
        expect(qa<HTMLElement>(el, '.ucp-label').map(l => l.textContent)).toEqual(['Two', 'T', 'Later'])
        s.folderDisabled = true
        folder.uiRefresh!(false, 'immediate')
        expect(q(row(el, 'T'), 'input').disabled).toBe(true)
        panel.dispose()
    })

    test('function children are re-read on refresh: diffed by identity, kept, added, removed, ordered', () => {
        const o = {a: 1, b: 2, c: 3}
        const A: UiObjectConfig = {type: 'number', label: 'A', property: [o, 'a']}
        const B: UiObjectConfig = {type: 'number', label: 'B', property: [o, 'b']}
        const C: UiObjectConfig = {type: 'number', label: 'C', property: [o, 'c']}
        let list = [A, B]
        let extra: UiObjectConfig[] = []
        const folder: UiObjectConfig = {type: 'folder', label: 'F', expanded: true, children: [() => list, () => extra]}
        const panel = new UiConfigPanel()
        panel.appendChild(folder)
        const el = panel.element
        const labels = () => qa<HTMLElement>(el, '.ucp-label').map(l => l.textContent)
        expect(labels()).toEqual(['A', 'B'])
        const rowA = row(el, 'A')
        const rowB = row(el, 'B')
        list = [B, A]
        extra = [C]
        folder.uiRefresh!(false, 'immediate')
        expect(labels()).toEqual(['B', 'A', 'C'])
        expect(row(el, 'A')).toBe(rowA) // the same elements, moved
        expect(row(el, 'B')).toBe(rowB)
        list = [A]
        folder.uiRefresh!(false, 'immediate')
        expect(labels()).toEqual(['A', 'C'])
        expect(rowB.isConnected).toBe(false)
        // B left: its refresh listener is gone
        expect(B.uiRefresh).toBeUndefined()
        // the same config twice in one folder: two views
        list = [A, A]
        extra = []
        folder.uiRefresh!(false, 'immediate')
        expect(labels()).toEqual(['A', 'A'])
        o.a = 9
        A.uiRefresh!(false, 'immediate')
        expect(qa(el, '.ucp-number').map(i => i.value)).toEqual(['9', '9']) // no stepSize: as it is
        panel.dispose()
    })
})

describe('lazy folders', () => {
    test('a closed folder builds nothing until opened; refreshes skip it while closed; opening refreshes it; onExpand', () => {
        const {o, config} = makeConfig(undefined, false)
        const onExpand = vi.fn()
        config.onExpand = onExpand
        const keys = Object.keys(config)
        const panel = new UiConfigPanel()
        panel.appendChild(config)
        const el = panel.element
        const head = q<HTMLButtonElement>(el, '.ucp-head-button')
        expect(head.getAttribute('aria-expanded')).toBe('false')
        expect(qa(el, 'input').length).toBe(0)
        expect((config.children![1] as UiObjectConfig).uiRefresh).toBeUndefined() // not even a listener
        head.click()
        expect(onExpand).toHaveBeenCalledWith(config)
        expect(head.getAttribute('aria-expanded')).toBe('true')
        expect(q(row(el, 'Name'), 'input').value).toBe('cube')
        const input = q(row(el, 'Name'), 'input')
        head.click()
        expect(el.contains(input)).toBe(true) // kept
        o.name = 'cone'
        ;(config.children![1] as UiObjectConfig).uiRefresh!(false, 'immediate')
        expect(input.value).toBe('cube') // skipped while closed
        head.click()
        expect(input.value).toBe('cone') // refreshed on open
        expect(q(row(el, 'Name'), 'input')).toBe(input)
        expect(Object.keys(config).filter(k => !keys.includes(k))).toEqual(['uuid']) // `expanded` is not written
        expect(config.expanded).toBe(false)
        panel.dispose()
    })

    test('expanded as a function is re-read on refresh', () => {
        let open = false
        const folder: UiObjectConfig = {type: 'folder', label: 'F', expanded: () => open, children: [{type: 'input', label: 'X', value: 'x'}]}
        const panel = new UiConfigPanel()
        panel.appendChild(folder)
        expect(qa(panel.element, 'input').length).toBe(0)
        open = true
        folder.uiRefresh!(false, 'immediate')
        expect(qa(panel.element, 'input').length).toBe(1)
        panel.dispose()
    })
})

describe('several views of one config', () => {
    test('two panels both update, and the second keeps working after the first is disposed', () => {
        const {o, config} = makeConfig()
        const a = new UiConfigPanel()
        const b = new UiConfigPanel()
        a.appendChild(config)
        b.appendChild(config)
        o.name = 'one'
        config.uiRefresh!(true, 'immediate')
        expect(q(row(a.element, 'Name'), 'input').value).toBe('one')
        expect(q(row(b.element, 'Name'), 'input').value).toBe('one')
        // an edit in one panel shows in the other at the next frame
        const inA = q(row(a.element, 'Name'), 'input')
        inA.value = 'two'
        fire(inA, 'change')
        b.flush()
        expect(q(row(b.element, 'Name'), 'input').value).toBe('two')
        a.dispose()
        o.name = 'three'
        config.uiRefresh!(true, 'immediate')
        expect(q(row(b.element, 'Name'), 'input').value).toBe('three')
        const inB = q(row(b.element, 'Name'), 'input')
        inB.value = 'four'
        fire(inB, 'change')
        expect(o.name).toBe('four')
        b.dispose()
    })

    test('one panel showing a config twice: both views update', () => {
        const {o, config} = makeConfig()
        const panel = new UiConfigPanel()
        panel.appendChild(config)
        panel.appendChild(config)
        o.intensity = 3
        config.uiRefresh!(true, 'immediate')
        expect(qa(panel.element, '.ucp-slider').map(s => s.value)).toEqual(['3', '3'])
        panel.removeChild(config)
        expect(qa(panel.element, '.ucp-slider').length).toBe(0)
        expect(config.uiRefresh).toBeUndefined()
        panel.dispose()
    })
})

describe('no renderer state on the configs', () => {
    test('mount, edits, refresh, menus and dispose add only `uuid` (the binding normalisation of uiconfig.js)', async() => {
        const {config} = makeConfig()
        const menuAction = vi.fn()
        const tree: UiObjectConfig = {type: 'panel', label: 'Root', children: [
            config,
            {type: 'tabs', label: 'Tabs', children: [
                {type: 'folder', label: 'T1', children: [{type: 'input', label: 'In tab', value: 'v'}]},
                {type: 'folder', label: 'T2', children: [{type: 'checkbox', label: 'Flag', value: false}]},
            ]},
            {type: 'folder', label: 'Menu', expanded: true, children: [
                {type: 'button', label: 'Delete', tags: ['context-menu'], value: menuAction},
                {type: 'button', label: 'Inline', tags: ['context-menu', 'inline'], value: () => undefined},
            ]},
        ]}
        const configs = allConfigs(tree)
        const before = new Map(configs.map(c => [c, Object.keys(c)]))
        const um = undoManager()
        const panel = new UiConfigPanel({undoManager: um})
        const other = new UiConfigPanel()
        panel.appendChild(tree)
        other.appendChild(tree)
        for (const input of qa(panel.element, 'input[type=text]')) {
            input.value = input.value + '1'
            fire(input, 'change')
        }
        for (const b of qa<HTMLButtonElement>(panel.element, '.ucp-head-button')) b.click()
        for (const b of qa<HTMLButtonElement>(panel.element, '.ucp-tab')) b.click()
        q<HTMLButtonElement>(panel.element, '.ucp-menu-button').click()
        q<HTMLButtonElement>(panel.element, '.ucp-menu-item').click()
        await new Promise(r => setTimeout(r, 0))
        expect(menuAction).toHaveBeenCalledTimes(1)
        tree.uiRefresh!(true, 'immediate')
        um.undo()
        panel.dispose()
        other.dispose()
        const forbidden = /^(uiRef|uiRefType|parentOnChange|parentProperty)$|^__/
        for (const c of configs) {
            const keys = Object.keys(c)
            const added = keys.filter(k => !before.get(c)!.includes(k))
            expect(added.filter(k => k !== 'uuid'), String(c.label)).toEqual([])
            expect(Object.getOwnPropertyNames(c).filter(k => forbidden.test(k)), String(c.label)).toEqual([])
            expect(c.uiRefresh, String(c.label)).toBeUndefined()
        }
    })
})

describe('dispose', () => {
    test('removes the DOM, the refresh listeners, queued refreshes and timers', async() => {
        const {o, config} = makeConfig()
        const host = document.createElement('div')
        document.body.appendChild(host)
        const panel = new UiConfigPanel({container: host})
        panel.appendChild(config)
        expect(host.children.length).toBe(1)
        config.uiRefresh!(true) // queued
        config.uiRefresh!(true, 'postFrame', 50) // a timer
        panel.dispose()
        expect(host.children.length).toBe(0)
        expect(panel.element.childNodes.length).toBe(0)
        for (const c of allConfigs(config)) expect(c.uiRefresh).toBeUndefined()
        o.name = 'x'
        await new Promise(r => setTimeout(r, 80))
        panel.flush() // nothing to run, no error
        host.remove()
    })

    test('a disposed panel is garbage collected while its configs live on', async() => {
        const gc = (globalThis as any).gc as undefined | (() => void)
        expect(gc, 'run with --expose-gc (vite.config.js sets it)').toBeTypeOf('function')
        if (!gc) return
        const {config} = makeConfig()
        let ref: WeakRef<UiConfigPanel>
        let elRef: WeakRef<HTMLElement>
        ;(() => {
            const panel = new UiConfigPanel({undoManager: undoManager()})
            panel.appendChild(config)
            const input = q(row(panel.element, 'Name'), 'input')
            input.value = 'edited'
            fire(input, 'change')
            ref = new WeakRef(panel)
            elRef = new WeakRef(panel.element)
            panel.dispose()
        })()
        for (let i = 0; i < 10 && (ref!.deref() || elRef!.deref()); i++) {
            await new Promise(r => setTimeout(r, 10))
            gc()
        }
        expect(ref!.deref()).toBeUndefined()
        expect(elRef!.deref()).toBeUndefined()
        expect(config.children!.length).toBe(9) // the config is still alive here
    })
})

describe('types', () => {
    test('a custom type from the registry, per panel or for every panel', () => {
        const o = {ref: 'mat-1'}
        const seen: string[] = []
        UiConfigPanel.Types.reference = ctx => {
            const el = document.createElement('div')
            el.className = 'my-ref'
            let shown: string | undefined
            const view: View = {element: el, update() {
                const v = ctx.value()
                if (v !== shown) {
                    seen.push(v)
                    el.textContent = shown = v
                }
            }}
            return view
        }
        const panel = new UiConfigPanel()
        delete UiConfigPanel.Types.reference
        panel.types.image = ctx => ({element: Object.assign(document.createElement('canvas'), {className: 'my-image', id: ctx.id})})
        panel.appendChild({type: 'folder', label: 'F', expanded: true, children: [
            {type: 'reference', label: 'Ref', property: [o, 'ref']},
            {type: 'image', label: 'Map', value: 'x.png'},
        ]})
        expect(q(panel.element, '.my-ref').textContent).toBe('mat-1')
        expect(q(panel.element, '.my-image')).toBeTruthy()
        o.ref = 'mat-2'
        panel.flush() // no refresh asked: nothing read
        expect(seen).toEqual(['mat-1'])
        const folder = (panel as any)._roots[0].config as UiObjectConfig
        folder.uiRefresh!(true, 'immediate')
        folder.uiRefresh!(true, 'immediate')
        expect(seen).toEqual(['mat-1', 'mat-2'])
        expect(UiConfigPanel.Types.reference).toBeUndefined()
        panel.dispose()
    })

    test('tabs: one tab open at a time, the others not built until selected', () => {
        const panel = new UiConfigPanel()
        panel.appendChild({type: 'tabs', label: 'Tabs', children: [
            {type: 'folder', label: 'One', children: [{type: 'input', label: 'A', value: 'a'}]},
            {type: 'folder', label: 'Two', children: [{type: 'input', label: 'B', value: 'b'}]},
        ]})
        const el = panel.element
        const tabs = qa<HTMLButtonElement>(el, '[role=tab]')
        expect(tabs.map(t => t.textContent)).toEqual(['One', 'Two'])
        expect(tabs[0].getAttribute('aria-selected')).toBe('true')
        expect(row(el, 'A')).toBeTruthy()
        expect(row(el, 'B')).toBeUndefined()
        tabs[1].click()
        expect(row(el, 'B')).toBeTruthy()
        expect(row(el, 'A').closest<HTMLElement>('[role=tabpanel]')!.hidden).toBe(true)
        q(el, '[role=tablist]').dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}))
        expect(tabs[0].getAttribute('aria-selected')).toBe('true')
        panel.dispose()
    })

    test('context-menu buttons go to a keyboard menu in the folder header; inline ones stay in the body', async() => {
        const del = vi.fn()
        const onChange = vi.fn()
        const folder: UiObjectConfig = {type: 'folder', label: 'Obj', expanded: false, onChange, children: [
            {type: 'button', label: 'Duplicate', tags: ['context-menu'], value: vi.fn()},
            {type: 'button', label: 'Delete', tags: ['context-menu'], value: del},
            {type: 'button', label: 'Center', tags: ['context-menu', 'inline'], value: vi.fn()},
        ]}
        const panel = new UiConfigPanel()
        document.body.appendChild(panel.element)
        panel.appendChild(folder)
        const el = panel.element
        const menuButton = q<HTMLButtonElement>(el, '.ucp-menu-button') // also on a closed folder
        expect(menuButton.getAttribute('aria-haspopup')).toBe('menu')
        menuButton.click()
        const items = qa<HTMLButtonElement>(el, '[role=menuitem]')
        expect(items.map(i => i.textContent)).toEqual(['Duplicate', 'Delete'])
        expect(document.activeElement).toBe(items[0])
        q(el, '[role=menu]').dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}))
        expect(document.activeElement).toBe(items[1])
        q(el, '[role=menu]').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))
        expect(q(el, '[role=menu]')).toBeNull()
        expect(document.activeElement).toBe(menuButton)
        menuButton.click()
        document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}))
        expect(q(el, '[role=menu]')).toBeNull()
        menuButton.click()
        qa<HTMLButtonElement>(el, '[role=menuitem]')[1].click()
        await new Promise(r => setTimeout(r, 0))
        expect(del).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledTimes(1)
        q<HTMLButtonElement>(el, '.ucp-head-button').click()
        expect(qa<HTMLButtonElement>(el, '.ucp-body .ucp-button').map(b => b.textContent)).toEqual(['Center'])
        panel.dispose()
    })

    test('a button whose function returns a promise is disabled until it settles', async() => {
        let resolve!: () => void
        const fn = vi.fn(() => new Promise<void>(r => resolve = r))
        const panel = new UiConfigPanel()
        panel.appendChild({type: 'button', label: 'Load', value: fn})
        const b = q<HTMLButtonElement>(panel.element, 'button')
        b.click()
        b.click()
        await Promise.resolve()
        expect(fn).toHaveBeenCalledTimes(1)
        expect(b.disabled).toBe(true)
        resolve()
        await new Promise(r => setTimeout(r, 0))
        expect(b.disabled).toBe(false)
        panel.dispose()
    })

    test('accessibility: every field has a name, folder headers are buttons with aria-expanded', () => {
        const {config} = makeConfig()
        const panel = new UiConfigPanel()
        panel.appendChild(config)
        const el = panel.element
        for (const input of qa<HTMLElement>(el, 'input, select, textarea, output')) {
            const label = input.id ? el.querySelector(`label[for="${input.id}"]`) : null
            expect(!!label?.textContent || !!input.getAttribute('aria-label'), input.outerHTML).toBe(true)
        }
        const head = q<HTMLButtonElement>(el, '.ucp-head-button')
        expect(head.tagName).toBe('BUTTON')
        expect(head.getAttribute('aria-expanded')).toBe('true')
        panel.dispose()
    })
})

describe('edge cases', () => {
    test('a dispatchMode of a config: the edit waits for a frame of the panel, which asks for one', async() => {
        const o = {a: 'x'}
        const onChange = vi.fn()
        const panel = new UiConfigPanel()
        panel.appendChild({type: 'folder', label: 'F', expanded: true, onChange, children: [
            {type: 'input', label: 'A', dispatchMode: 'postFrame', property: [o, 'a']},
        ]})
        const input = q(row(panel.element, 'A'), 'input')
        input.value = 'y'
        fire(input, 'change')
        expect(o.a).toBe('x') // not yet
        await new Promise(r => setTimeout(r, 50))
        expect(o.a).toBe('y')
        expect(onChange).toHaveBeenCalledTimes(1)
        panel.dispose()
    })

    test('disposeUiConfig removes the views and writes nothing on the config', () => {
        const {config} = makeConfig()
        const panel = new UiConfigPanel()
        panel.appendChild(config)
        panel.disposeUiConfig(config)
        expect(panel.element.children.length).toBe(0)
        expect(Object.getOwnPropertyNames(config)).not.toContain('uiRef')
        expect(Object.getOwnPropertyNames(config)).not.toContain('uiRefType')
        panel.dispose()
    })

    test('a type function that throws is reported once; the other views work', () => {
        const onError = vi.fn()
        const o = {a: 1}
        const panel = new UiConfigPanel({onError})
        panel.types.broken = () => { throw new Error('no') }
        const folder: UiObjectConfig = {type: 'folder', label: 'F', expanded: true, children: [
            {type: 'broken', label: 'B', property: [o, 'a']},
            {type: 'number', label: 'A', property: [o, 'a']},
        ]}
        panel.appendChild(folder)
        expect(onError).toHaveBeenCalledTimes(1)
        o.a = 2
        folder.uiRefresh!(true, 'immediate')
        expect(onError).toHaveBeenCalledTimes(1)
        expect(q(row(panel.element, 'A'), 'input').value).toBe('2')
        panel.dispose()
    })
})
