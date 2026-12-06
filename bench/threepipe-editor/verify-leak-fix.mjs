// Checks the leak's cause: tweakpane 3 removes a disposed blade from its rack (Rack.onChildDispose_) without setting
// its parent to null, so the child's listener on the parent's `globalDisabled` emitter stays, and the parent (a live
// pane or folder) keeps the disposed blade and its DOM. uiconfig's disposeUiConfig calls `config.uiRef.dispose()`
// without removing the blade from its parent first. This patches the two renderer instances of the page (in memory
// only) to remove the blade from its rack before the dispose, then runs the select/deselect rounds.
// Usage: node verify-leak-fix.mjs [classic] [rackpatch] [scrub]
//   rackpatch: remove the blade from its rack before uiconfig disposes it (tested: does not stop the leak)
//   scrub: after each deselect, delete what a disposed blade leaves on the configs of the objects and materials
//          (__uiParent, __proxy, __tpMonitor, parentOnChange): what the uiconfig.js branch fix-tweakpane-unmount-release does
import {createRequire} from 'module'
import path from 'path'
import {fileURLToPath} from 'url'
const {chromium} = createRequire(import.meta.url)('playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE || 'http://localhost:5199'
const MODEL = 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf'
const classic = process.argv.includes('classic'), patch = process.argv.includes('rackpatch'), scrub = process.argv.includes('scrub')
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1280, height: 800}})
await page.addInitScript({path: path.join(dir, 'rafTimer.js')})
await page.goto(`${BASE}/examples/tweakpane-editor/index.html?m=${encodeURIComponent(MODEL)}${classic ? '&layout=classic' : ''}`)
await page.waitForSelector('body._testFinish', {timeout: 300000})
await page.addScriptTag({path: path.join(dir, 'pageHelpers.js')})
await page.evaluate(() => B.init())
if (patch) console.log('patched', await page.evaluate(() => {
    const renderers = [B.inspector?._ui, threeViewers[0].getPlugin('TweakpaneUi')].filter(Boolean)
    for (const r of renderers) {
        const orig = r.disposeUiConfig.bind(r)
        r.disposeUiConfig = (config, performDispose = true) => {
            const bc = config?.uiRef?.controller_
            if (performDispose && bc?.parent) bc.parent.remove(bc) // parent = null: its listener on the parent goes
            return orig(config, performDispose)
        }
    }
    return renderers.length
}))
if (scrub) await page.evaluate(() => {
    const seen = new WeakSet()
    window.__scrub = c => {
        if (!c || typeof c !== 'object' || seen.has(c)) return
        seen.add(c)
        if (!c.uiRef) for (const k of ['__uiParent', '__proxy', '__tpMonitor', 'parentOnChange']) if (k in c) delete c[k]
        if (Array.isArray(c.children)) c.children.forEach(window.__scrub)
        setTimeout(() => seen.delete(c))
    }
})
const cdp = await page.context().newCDPSession(page)
await cdp.send('Performance.enable')
const mem = async () => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
    const {metrics} = await cdp.send('Performance.getMetrics')
    const m = Object.fromEntries(metrics.map(x => [x.name, x.value]))
    return {nodes: m.Nodes, listeners: m.JSEventListeners, heapMB: +(m.JSHeapUsedSize / 1e6).toFixed(1)}
}
const m0 = await mem()
console.log(classic ? 'classic' : 'frame', (patch ? 'rackpatch ' : '') + (scrub ? 'scrub' : ''), 'start', JSON.stringify(m0))
for (let round = 1; round <= 3; round++) {
    const errs = await page.evaluate(async () => {
        const e = []
        for (let k = 0; k < 20; k++) {
            try {
                await B.select(B.objs[k]); await B.select(undefined)
                if (window.__scrub) for (const c of [B.objs[k].uiConfig, B.objs[k].material?.uiConfig]) window.__scrub(c)
            } catch (x) { e.push(String(x)) }
        }
        return e
    })
    const m = await mem()
    console.log('round', round, JSON.stringify({dNodes: m.nodes - m0.nodes, dListeners: m.listeners - m0.listeners, dHeapMB: +(m.heapMB - m0.heapMB).toFixed(1)}), errs.slice(0, 2).join(' '))
}
// the inspector still works after the patch: select the helmet, count its rows
console.log('helmet rows', await page.evaluate(async () => { await B.select(B.helmet); return document.querySelectorAll('.tp-lblv').length }))
await browser.close()
