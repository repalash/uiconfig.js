// UI cost of the threepipe Tweakpane editor (examples/tweakpane-editor), measured in the real editor page.
// Needs the threepipe examples dev server (`npm run dev -- --port 5199 --strictPort` in the threepipe repo).
// Usage: node run.mjs [ui,noui] ; env BASE (default http://localhost:5199), FRAMES (300), MAXMS (8000), OUT dir
import {createRequire} from 'module'
import fs from 'fs'
import path from 'path'
import {fileURLToPath} from 'url'
import {aggregateProfile} from './profile.mjs'

const {chromium} = createRequire(import.meta.url)('playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE || 'http://localhost:5199'
const FRAMES = +(process.env.FRAMES || 300)
const MAXMS = +(process.env.MAXMS || 8000)
const OUT = process.env.OUT || path.join(dir, 'results')
const variants = (process.argv[2] || 'ui,noui').split(',')
const MODEL = 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf'
const RENDER_SCALE = process.env.RENDER_SCALE || ''
// variant `classic`: the editor with ?layout=classic (no frame: the inspector is out of the page, and the PickingPlugin
// shows the selection in the main Tweakpane panel). Only the select/deselect timing and leak check run there.
const urlFor = variant => `${BASE}/examples/tweakpane-editor/index.html?m=${encodeURIComponent(MODEL)}` +
    (RENDER_SCALE ? `&benchRenderScale=${RENDER_SCALE}` : '') + (variant === 'classic' ? '&layout=classic' : '')
fs.mkdirSync(OUT, {recursive: true})

const TIME = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration']
const MEM = ['JSHeapUsedSize', 'Nodes', 'JSEventListeners', 'Documents', 'LayoutObjects']
async function metrics(cdp) {
    const {metrics} = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map(m => [m.name, m.value]))
}
async function gc(cdp) { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage') }
const diff = (a, b, keys, scale = 1) => Object.fromEntries(keys.map(k => [k, (b[k] - a[k]) * scale]))
const pick = (m, keys) => Object.fromEntries(keys.map(k => [k, m[k]]))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const browser = await chromium.launch({args: ['--enable-precise-memory-info']})

async function memSnapshot(cdp) {
    await gc(cdp)
    return pick(await metrics(cdp), MEM)
}

async function scenario(ctx, name, step, {profile = true} = {}) {
    const {page, cdp} = ctx
    const res = {name}
    // pass 1: metrics, no profiler
    await page.evaluate(([s, n]) => B.start(s, n), [step, FRAMES])
    const a = await metrics(cdp)
    await page.evaluate(ms => B.waitRun(ms), MAXMS)
    const b = await metrics(cdp)
    res.run = await page.evaluate(() => B.stop())
    res.perFrameMs = diff(a, b, TIME, 1000 / Math.max(1, res.run.frames))
    // pass 2: the same scenario with the sampling profiler, for attribution
    if (profile) {
        await cdp.send('Profiler.enable')
        await cdp.send('Profiler.setSamplingInterval', {interval: 200})
        await page.evaluate(([s, n]) => B.start(s, n), [step, FRAMES])
        await cdp.send('Profiler.start')
        await page.evaluate(ms => B.waitRun(ms), MAXMS)
        const {profile: prof} = await cdp.send('Profiler.stop')
        const run2 = await page.evaluate(() => B.stop())
        await cdp.send('Profiler.disable')
        res.profileRun = {frames: run2.frames, frameAvg: run2.frameInterval.avg}
        res.profile = aggregateProfile(prof, run2.frames)
        fs.writeFileSync(path.join(OUT, `${ctx.variant}-${name}.cpuprofile`), JSON.stringify(prof))
    }
    res.mem = await memSnapshot(cdp)
    log(ctx.variant, name, `frames=${res.run.frames} renders=${res.run.renders} interval=${res.run.frameInterval.avg?.toFixed(1)}ms`,
        `task=${res.perFrameMs.TaskDuration.toFixed(2)} script=${res.perFrameMs.ScriptDuration.toFixed(2)} layout=${res.perFrameMs.LayoutDuration.toFixed(2)} style=${res.perFrameMs.RecalcStyleDuration.toFixed(2)}`,
        res.profile ? `uiSelf=${res.profile.uiSelfPerFrame.toFixed(2)} uiIncl=${res.profile.uiInclusivePerFrame.toFixed(2)}` : '',
        `nodes=${res.mem.Nodes} listeners=${res.mem.JSEventListeners} heap=${(res.mem.JSHeapUsedSize / 1e6).toFixed(1)}MB`)
    return res
}

async function selectTimings(ctx, objs) {
    const {page, cdp} = ctx
    const out = []
    for (const k of objs) {
        for (const sel of [true, false]) {
            const a = await metrics(cdp)
            const t = await page.evaluate(([k, sel]) => B.select(sel ? (k < 0 ? B.helmet : B.objs[k]) : undefined), [k, sel])
            const b = await metrics(cdp)
            out.push({obj: k, select: sel, ...t, cdp: diff(a, b, TIME, 1000)})
        }
    }
    const agg = sel => {
        const r = out.filter(o => o.select === sel)
        const avg = f => r.reduce((x, o) => x + f(o), 0) / r.length
        return {n: r.length, sync: avg(o => o.sync), toFrame1: avg(o => o.toFrame1), toFrame2: avg(o => o.toFrame2),
            task: avg(o => o.cdp.TaskDuration), script: avg(o => o.cdp.ScriptDuration), layout: avg(o => o.cdp.LayoutDuration), style: avg(o => o.cdp.RecalcStyleDuration)}
    }
    return {select: agg(true), deselect: agg(false), all: out}
}

async function selectRounds(ctx, R) {
    // select / deselect timing and the leak check: 20 different objects, three rounds
    const {page, cdp, variant} = ctx
    R.memBeforeSelect = await memSnapshot(cdp)
    const objs = [...Array(20).keys()]
    R.selectRounds = []
    for (let round = 1; round <= 3; round++) {
        const t = await selectTimings(ctx, objs)
        const mem = await memSnapshot(cdp)
        R.selectRounds.push({round, select: t.select, deselect: t.deselect, mem, memDelta: diff(R.memBeforeSelect, mem, MEM)})
        log(variant, 'select round', round, `select sync=${t.select.sync.toFixed(1)} toFrame2=${t.select.toFrame2.toFixed(0)} task=${t.select.task.toFixed(0)}`,
            `deselect sync=${t.deselect.sync.toFixed(1)}`, JSON.stringify(diff(R.memBeforeSelect, mem, MEM)))
    }
}

async function runVariant(variant) {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}})
    const errors = []
    page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 300)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text().slice(0, 300)) })
    await page.addInitScript({path: path.join(dir, 'rafTimer.js')})
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const ctx = {page, cdp, variant}
    const URL = urlFor(variant)
    const R = {variant, url: URL, renderScale: RENDER_SCALE || 'default', frames: FRAMES, maxMs: MAXMS, scenarios: {}}
    const t0 = Date.now()
    await page.goto(URL)
    await page.waitForSelector('body._testFinish', {timeout: 300000})
    R.loadMs = Date.now() - t0
    await page.addScriptTag({path: path.join(dir, 'pageHelpers.js')})
    R.init = await page.evaluate(() => B.init())
    log(variant, 'loaded', R.loadMs, 'ms', JSON.stringify(R.init))
    if (variant === 'noui') {
        R.removeUi = await page.evaluate(() => B.removeUi())
        log(variant, 'removeUi', JSON.stringify(R.removeUi))
    }
    R.canvas = await page.evaluate(() => B.canvasInfo())
    const idle = async () => { const r = await page.evaluate(() => B.waitIdle()); if (!r.idle) log(variant, 'WARN not idle after', r.ms) ; return r }
    R.idleWaits = []
    R.idleWaits.push(await idle())
    R.memStart = await memSnapshot(cdp)
    await page.screenshot({path: path.join(OUT, `${variant}-1-idle.png`)})

    if (variant === 'classic') {
        await selectRounds(ctx, R)
        R.errors = [...new Set(errors)]
        fs.writeFileSync(path.join(OUT, `${variant}.json`), JSON.stringify(R, null, 2))
        await page.close()
        return R
    }
    // 1. idle, nothing selected
    R.scenarios.s1_idle = await scenario(ctx, 's1_idle', 'idle')
    // select the helmet: the inspector shows its Object tab
    R.selectHelmet = await page.evaluate(() => B.select(B.helmet))
    R.idleWaits.push(await idle())
    if (variant === 'ui') R.visSelected = await page.evaluate(() => B.panelVisibility())
    await page.screenshot({path: path.join(OUT, `${variant}-2-selected.png`)})
    // 2. selected, idle
    R.scenarios.s2_selectedIdle = await scenario(ctx, 's2_selectedIdle', 'idle')
    // 3. selected object animated (gizmo drag)
    R.scenarios.s3_objAnim = await scenario(ctx, 's3_objAnim', 'objAnim')
    R.idleWaits.push(await idle())
    // 4a. material property animated, the inspector's Material tab open
    if (variant === 'ui') { await page.evaluate(() => B.inspector.setTab('material')); await page.evaluate(() => B.frames(3)); R.visMaterialTab = await page.evaluate(() => B.panelVisibility()) }
    await page.screenshot({path: path.join(OUT, `${variant}-4-material.png`)})
    R.scenarios.s4a_matAnim_materialTab = await scenario(ctx, 's4a_matAnim_materialTab', 'matAnim')
    // 4b. the same with the Object tab open (material cards only)
    if (variant === 'ui') { await page.evaluate(() => B.inspector.setTab('object')); await page.evaluate(() => B.frames(3)) }
    R.scenarios.s4b_matAnim_objectTab = await scenario(ctx, 's4b_matAnim_objectTab', 'matAnim')
    await page.evaluate(() => { B.helmet.material.roughness = 1; B.helmet.material.setDirty() })
    // 5. camera orbit, nothing selected
    await page.evaluate(() => B.select(undefined))
    R.idleWaits.push(await idle())
    R.scenarios.s5_camOrbit = await scenario(ctx, 's5_camOrbit', 'camOrbit')
    R.idleWaits.push(await idle())

    if (variant === 'ui') {
        // mode switching: first visit (builds the UI of the mode's plugins) and second visit
        const n = await page.evaluate(() => B.editor.modeKeys.length)
        R.modeSwitch = []
        for (const pass of [1, 2]) for (let i = 0; i < n; i++) {
            const a = await metrics(cdp)
            const t = await page.evaluate(i => B.setMode(i), i)
            const b = await metrics(cdp)
            R.modeSwitch.push({pass, ...t, cdp: diff(a, b, TIME, 1000)})
        }
        await page.evaluate(() => B.setMode(0))
        R.memAfterModes = await memSnapshot(cdp)
        log(variant, 'modes', R.modeSwitch.map(m => `${m.pass}:${m.mode}=${m.sync.toFixed(1)}/${m.toFrame2.toFixed(0)}`).join(' '))
    }

    // 6. a large panel open: Post-processing mode, every folder expanded, the helmet selected, then scenario 3
    await page.evaluate(() => B.select(B.helmet))
    if (variant === 'ui') {
        const pp = await page.evaluate(() => B.editor.modeKeys.indexOf('Post-processing'))
        await page.evaluate(i => B.setMode(i), pp) // a click on a mode shows its settings next to the inspector
        R.expand = await page.evaluate(() => B.expandAll())
        R.visLargePanel = await page.evaluate(() => B.panelVisibility())
        log(variant, 'expand', JSON.stringify(R.expand), JSON.stringify(R.visLargePanel))
    }
    R.idleWaits.push(await idle())
    await page.screenshot({path: path.join(OUT, `${variant}-6-largepanel.png`)})
    R.scenarios.s6_largePanel_idle = await scenario(ctx, 's6_largePanel_idle', 'idle')
    R.scenarios.s6_largePanel_objAnim = await scenario(ctx, 's6_largePanel_objAnim', 'objAnim')
    await page.evaluate(() => B.select(undefined))
    R.idleWaits.push(await idle())

    await selectRounds(ctx, R)
    R.memEnd = await memSnapshot(cdp)
    R.errors = [...new Set(errors)]
    fs.writeFileSync(path.join(OUT, `${variant}.json`), JSON.stringify(R, null, 2))
    await page.close()
    return R
}

for (const v of variants) {
    try { await runVariant(v) } catch (e) { log(v, 'FAILED', e.stack || e) }
}
await browser.close()
