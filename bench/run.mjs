// Benchmark runner: npm run bench -w uiconfig-bench -- [renderers] [folders]
// Needs a build first (npm run build -w uiconfig-bench) and the packages built (npm run build at the root).
import {createRequire} from 'module'
const {chromium} = createRequire(import.meta.url)('playwright')
import {spawn} from 'child_process'
import fs from 'fs'
import path from 'path'
import {fileURLToPath} from 'url'

const renderers = (process.argv[2] || 'dom,tweakpane,blueprint,react,shadcn').split(',')
const sizes = (process.argv[3] || '20,100,400').split(',').map(Number)
const URL = 'http://localhost:4719/'
const dir = path.dirname(fileURLToPath(import.meta.url))
const server = spawn('npx', ['vite', 'preview', '--strictPort'], {stdio: 'ignore', cwd: dir, detached: true})
await new Promise(r => setTimeout(r, 2500))

const browser = await chromium.launch({args: ['--enable-precise-memory-info']})
const results = []

async function metrics(cdp) {
    const {metrics} = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map(m => [m.name, m.value]))
}
async function gc(cdp) { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage') }
const diff = (a, b, keys) => Object.fromEntries(keys.map(k => [k, b[k] - a[k]]))
const TIME = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration']
const MEM = ['JSHeapUsedSize', 'Nodes', 'JSEventListeners']

async function openPage(r) {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}})
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    await page.goto(URL + '?r=' + r)
    await page.waitForFunction(() => window.benchReady, null, {timeout: 30000})
    return {page, cdp, errors}
}

for (const r of renderers) for (const n of sizes) {
    const res = {renderer: r, folders: n, controls: n * 12}
    const {page, cdp, errors} = await openPage(r)
    try {
        await gc(cdp); const m0 = await metrics(cdp)
        res.mount = await page.evaluate(n => bench.mount(n), n)
        const m1 = await metrics(cdp)
        res.mountCost = diff(m0, m1, TIME)
        await gc(cdp); const m2 = await metrics(cdp)
        res.memAfterMount = diff(m0, m2, MEM)

        const F = 240
        let a = await metrics(cdp)
        res.idle = await page.evaluate(F => bench.updateLoop(F, 0), 120)
        let b = await metrics(cdp)
        res.idlePerFrame = Object.fromEntries(Object.entries(diff(a, b, TIME)).map(([k, v]) => [k, v * 1000 / res.idle.frames]))

        a = await metrics(cdp)
        res.update5 = await page.evaluate(F => bench.updateLoop(F, Math.min(5, bench.data.length)), F)
        b = await metrics(cdp)
        res.update5PerFrame = Object.fromEntries(Object.entries(diff(a, b, TIME)).map(([k, v]) => [k, v * 1000 / res.update5.frames]))

        const F2 = n >= 400 ? 30 : 60
        a = await metrics(cdp)
        res.updateAllRoot = await page.evaluate(([F, k]) => bench.updateLoop(F, k, true), [F2, n])
        b = await metrics(cdp)
        res.updateAllRootPerFrame = Object.fromEntries(Object.entries(diff(a, b, TIME)).map(([k, v]) => [k, v * 1000 / res.updateAllRoot.frames]))

        await gc(cdp); const m3 = await metrics(cdp)
        res.memAfterUpdates = diff(m0, m3, MEM)
        await page.evaluate(() => bench.disposeAll())
        await page.evaluate(() => bench.settle(10))
        await gc(cdp); const m4 = await metrics(cdp)
        res.memAfterDispose = diff(m0, m4, MEM)
        // leak: 5 more mount / dispose cycles
        for (let i = 0; i < 5; i++) {
            await page.evaluate(n => bench.mount(n), n)
            await page.evaluate(() => { bench.disposeAll(); return bench.settle(5) })
        }
        await gc(cdp); const m5 = await metrics(cdp)
        res.memAfter6Cycles = diff(m0, m5, MEM)
        // drop the app's references to the last config and data: what stays now is held by the renderer itself
        await page.evaluate(() => { bench.config = null; bench.data = []; return bench.settle(5) })
        await gc(cdp); const m6 = await metrics(cdp)
        res.memAfterDropRefs = diff(m0, m6, MEM)
    } catch (e) { res.error = String(e).slice(0, 300) }
    res.errors = [...new Set(errors)].slice(0, 5)
    results.push(res)
    console.log(JSON.stringify(res))
    await page.close()
}

// same config in two panels
for (const r of renderers) {
    const {page, errors} = await openPage(r)
    const res = {renderer: r, test: 'same-config-two-panels'}
    try {
        res.out = await page.evaluate(async() => {
            await bench.mount(2, 'a')
            await bench.mount(2, 'b', true, true)
            const has = (w, s) => bench.inputValues(w).includes(s)
            bench.data[0].name = 'CHANGED_1'
            bench.config.uiRefresh?.(true, 'postFrame')
            await bench.settle(5)
            const o = {afterRefresh: {a: has('a', 'CHANGED_1'), b: has('b', 'CHANGED_1')}}
            bench.mounted[0].dispose(); bench.mounted.shift()
            bench.data[0].name = 'CHANGED_2'
            bench.config.uiRefresh?.(true, 'postFrame')
            await bench.settle(5)
            o.afterDisposeA = {b: has('b', 'CHANGED_2')}
            o.inputsB = document.getElementById('b').querySelectorAll('input').length
            return o
        })
    } catch (e) { res.error = String(e).slice(0, 300) }
    res.errors = [...new Set(errors)].slice(0, 5)
    results.push(res)
    console.log(JSON.stringify(res))
    await page.close()
}

fs.writeFileSync(process.env.OUT || path.join(dir, 'results.json'), JSON.stringify(results, null, 2))
await browser.close()
try { process.kill(-server.pid) } catch {}
