import {adapters, Mounted} from './adapters'
import {animate, makeConfig, makeData, BenchObject} from './config'

const raf = () => new Promise<number>(r => requestAnimationFrame(r))
const settle = async(n = 3) => { for (let i = 0; i < n; i++) await raf() }
const q = new URLSearchParams(location.search)
const name = q.get('r') || 'tweakpane'

/** querySelectorAll that also looks inside shadow roots (web-component renderers) */
function deepAll(root: Element | ShadowRoot, sel: string, out: Element[] = []): Element[] {
    for (const e of Array.from(root.querySelectorAll('*'))) {
        if (e.matches(sel)) out.push(e)
        if (e.shadowRoot) deepAll(e.shadowRoot, sel, out)
    }
    return out
}
const deepText = (el: Element) => (el.textContent || '')

function countControls(el: HTMLElement) {
    return {
        inputs: deepAll(el, 'input').length,
        selects: deepAll(el, 'select,[role=combobox]').length,
        buttons: deepAll(el, 'button').length,
        nodes: deepAll(el, '*').length,
        unknown: (deepText(el).match(/Unknown type/g) || []).length,
    }
}

const api = {
    name,
    adapter: null as any,
    data: [] as BenchObject[],
    config: null as any,
    mounted: [] as Mounted[],
    async init() { api.adapter = await adapters[name]() },
    async mount(n: number, where = 'a', expanded = true, reuse = false) {
        if (!reuse) {
            api.data = makeData(n)
            api.config = makeConfig(api.data, expanded)
        }
        const el = document.getElementById(where)!
        const t0 = performance.now()
        const m = await api.adapter(el, api.config)
        const tSync = performance.now() - t0
        // wait for the DOM to stop growing (React commits async, tweakpane renders on the next postFrame)
        let last = -1, stable = 0
        for (let i = 0; i < 600 && stable < 3; i++) {
            await raf()
            const c = deepAll(el, '*').length
            stable = c === last && c > 10 ? stable + 1 : 0
            last = c
        }
        const tSettled = performance.now() - t0
        api.mounted.push(m)
        return {tSync, tSettled, ...countControls(el)}
    },
    disposeAll() { for (const m of api.mounted.splice(0)) m.dispose() },
    /** k objects animate each frame and their folders are refreshed, like a selected object being moved */
    async updateLoop(frames: number, k: number, deepRoot = false, maxMs = 8000) {
        const dts: number[] = []
        let last = await raf()
        const t0 = performance.now()
        for (let f = 0; f < frames; f++) {
            const t = f / 60
            for (let i = 0; i < k; i++) animate(api.data[i], t + i)
            if (deepRoot) api.config.uiRefresh?.(true, 'postFrame')
            else for (let i = 0; i < k; i++) api.config.children[i].uiRefresh?.(true, 'postFrame')
            const now = await raf()
            dts.push(now - last); last = now
            if (now - t0 > maxMs) break
        }
        const total = performance.now() - t0
        frames = dts.length
        dts.sort((a, b) => a - b)
        const p = (x: number) => dts[Math.min(dts.length - 1, Math.floor(x * dts.length))]
        return {frames, total, avgFrame: total / frames, p50: p(0.5), p95: p(0.95), max: dts[dts.length - 1]}
    },
    /** Does a change show in the panel? reads all input values of a container */
    inputValues(where: string) {
        return deepAll(document.getElementById(where)!, 'input').map(i => (i as HTMLInputElement).value)
    },
    raf, settle, countControls,
}
;(window as any).bench = api
api.init().then(() => { (window as any).benchReady = true })
