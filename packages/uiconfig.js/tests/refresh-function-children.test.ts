import {describe, expect, test} from 'vitest'
import {UiConfigMethods, UiConfigRendererBase, UiObjectConfig} from '../src'

/** A renderer that records what it refreshes */
class TestRenderer extends UiConfigRendererBase {
    refreshed: UiObjectConfig[] = []
    constructor() {
        super(false, undefined, false)
    }
    protected _refreshUiConfigObject(config: UiObjectConfig) {
        this.refreshed.push(config)
    }
}
/** As drawn: a renderer sets uiRef (and the uuid the queue keys on) on what it draws */
const drawn = (c: UiObjectConfig) => { c.uiRef = {}; c.uuid = c.label as string; return c }

describe('deep refresh and children from functions', () => {
    test('refreshes the children a function gave when they were drawn, without calling it again', () => {
        const r = new TestRenderer()
        const a = drawn({type: 'number', label: 'a'}), b = drawn({type: 'number', label: 'b'})
        let calls = 0
        const folder = drawn({type: 'folder', label: 'f', children: [() => { calls++; return [a, b] }]})
        UiConfigMethods.GetChildren(folder) // what a renderer does when it draws the folder
        expect(calls).toBe(1)
        r.addToRefreshQueue('postFrame', folder, true, 0)
        r.refreshQueue('postFrame')
        expect(r.refreshed).toEqual([folder, a, b])
        expect(calls).toBe(1)
    })

    test('nested: a folder from a function, with children of its own', () => {
        const r = new TestRenderer()
        const x = drawn({type: 'number', label: 'x'})
        const inner = drawn({type: 'folder', label: 'inner', children: [x]})
        const root = drawn({type: 'folder', label: 'root', children: [drawn({type: 'number', label: 'plain'}), () => inner]})
        UiConfigMethods.GetChildren(root)
        r.addToRefreshQueue('postFrame', root, true, 0)
        r.refreshQueue('postFrame')
        expect(r.refreshed.map(c => c.label)).toEqual(['root', 'plain', 'inner', 'x'])
    })

    test('children given directly are walked as before, and a function not drawn yet is not called', () => {
        const r = new TestRenderer()
        let calls = 0
        const a = drawn({type: 'number', label: 'a'})
        const folder = drawn({type: 'folder', label: 'f', children: [a, () => { calls++; return [] }]})
        r.addToRefreshQueue('postFrame', folder, true, 0)
        r.refreshQueue('postFrame')
        expect(r.refreshed).toEqual([folder, a])
        expect(calls).toBe(0)
    })

    test('children replaced by an array after a function gave them: the refresh walks the array', () => {
        const r = new TestRenderer()
        const old = drawn({type: 'number', label: 'old'}), next = drawn({type: 'number', label: 'next'})
        const folder: UiObjectConfig = drawn({type: 'folder', label: 'f', children: [() => [old]]})
        UiConfigMethods.GetChildren(folder)
        folder.children = [next]
        // before any renderer resolves the folder again
        r.addToRefreshQueue('postFrame', folder, true, 0)
        r.refreshQueue('postFrame')
        expect(r.refreshed).toEqual([folder, next])
        // and after: nothing kept from the function
        UiConfigMethods.GetChildren(folder)
        expect(UiConfigMethods.GetResolvedChildren(folder)).toBeUndefined()
    })
})
