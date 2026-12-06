// Prints markdown tables from results/{ui,noui,classic}.json. Usage: node summarize.mjs [results dir]
import fs from 'fs'
import path from 'path'
import {fileURLToPath} from 'url'
const dir = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), 'results')
const load = v => { try { return JSON.parse(fs.readFileSync(path.join(dir, v + '.json'), 'utf8')) } catch { return undefined } }
const ui = load('ui'), noui = load('noui'), classic = load('classic')
const f = (x, d = 2) => x === undefined || x === null || Number.isNaN(x) ? '-' : x.toFixed(d)
const mb = x => f(x / 1e6, 1)

console.log(`render scale: ${ui?.renderScale}, canvas ${JSON.stringify(ui?.canvas)} (noui ${JSON.stringify(noui?.canvas)})\n`)
console.log('| scenario | variant | frames | frame avg / p95 ms | rAF JS avg / p95 ms | task | script | layout | style | UI self (prof) | UI incl. (prof) | mat. preview (prof) | nodes | listeners | heap MB |')
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for (const k of Object.keys(ui?.scenarios || {})) {
    for (const [v, R] of [['UI', ui], ['no UI', noui]]) {
        const s = R?.scenarios[k]
        if (!s) continue
        const p = s.perFrameMs, pr = s.profile
        console.log(`| ${k} | ${v} | ${s.run.frames} (${s.run.renders} rendered) | ${f(s.run.frameInterval.avg, 1)} / ${f(s.run.frameInterval.p95, 1)} | ${f(s.run.rafJs.avg)} / ${f(s.run.rafJs.p95)} | ${f(p.TaskDuration)} | ${f(p.ScriptDuration)} | ${f(p.LayoutDuration)} | ${f(p.RecalcStyleDuration)} | ${f(pr?.uiSelfPerFrame)} | ${f(pr?.uiInclusivePerFrame)} | ${f(pr?.materialPreviewPerFrame)} | ${s.mem.Nodes} | ${s.mem.JSEventListeners} | ${mb(s.mem.JSHeapUsedSize)} |`)
    }
    const a = ui?.scenarios[k], b = noui?.scenarios[k]
    if (a && b) console.log(`| ${k} | **diff** | | ${f(a.run.frameInterval.avg - b.run.frameInterval.avg, 1)} | ${f(a.run.rafJs.avg - b.run.rafJs.avg)} | ${f(a.perFrameMs.TaskDuration - b.perFrameMs.TaskDuration)} | ${f(a.perFrameMs.ScriptDuration - b.perFrameMs.ScriptDuration)} | ${f(a.perFrameMs.LayoutDuration - b.perFrameMs.LayoutDuration)} | ${f(a.perFrameMs.RecalcStyleDuration - b.perFrameMs.RecalcStyleDuration)} | | | | ${a.mem.Nodes - b.mem.Nodes} | ${a.mem.JSEventListeners - b.mem.JSEventListeners} | ${mb(a.mem.JSHeapUsedSize - b.mem.JSHeapUsedSize)} |`)
}

console.log('\n### Top UI functions (self ms/frame, natives charged to their JS caller)\n')
for (const [k, s] of Object.entries(ui?.scenarios || {})) {
    const top = s.profile?.topUi.slice(0, 6).map(e => `${e.fn} ${f(e.msPerFrame, 3)}`).join('; ')
    console.log(`- ${k} (${s.profileRun?.frames} frames): ${top}`)
}
console.log('\n### Categories (ms/frame, profile pass)\n')
for (const [k, s] of Object.entries(ui?.scenarios || {})) {
    const c = Object.entries(s.profile?.byCatPerFrame || {}).slice(0, 9).map(([a, b]) => `${a} ${f(b)}`).join(', ')
    const c2 = Object.entries(noui?.scenarios[k]?.profile?.byCatPerFrame || {}).slice(0, 6).map(([a, b]) => `${a} ${f(b)}`).join(', ')
    console.log(`- ${k}: UI: ${c}\n  - no UI: ${c2}`)
}

if (ui?.modeSwitch) {
    console.log('\n### Mode switch (ms): sync setSelectedMode / to 2nd frame / CDP task')
    console.log('| mode | 1st sync | 1st to frame 2 | 1st task | 2nd sync | 2nd to frame 2 | 2nd task |\n|---|---|---|---|---|---|---|')
    const m1 = ui.modeSwitch.filter(m => m.pass === 1), m2 = ui.modeSwitch.filter(m => m.pass === 2)
    m1.forEach((m, i) => console.log(`| ${m.mode} | ${f(m.sync, 1)} | ${f(m.toFrame2, 0)} | ${f(m.cdp.TaskDuration, 0)} | ${f(m2[i]?.sync, 1)} | ${f(m2[i]?.toFrame2, 0)} | ${f(m2[i]?.cdp.TaskDuration, 0)} |`))
}
console.log('\n### Select / deselect (avg of 20 objects per round, ms) and memory growth since before round 1')
console.log('| variant | round | select sync | select to frame 1 | select task | select script | deselect sync | deselect task | Δ nodes | Δ listeners | Δ heap MB |\n|---|---|---|---|---|---|---|---|---|---|---|')
for (const [v, R] of [['UI (frame, inspector)', ui], ['no UI', noui], ['classic layout (PickingPlugin UI)', classic]])
    for (const r of R?.selectRounds || [])
        console.log(`| ${v} | ${r.round} | ${f(r.select.sync, 1)} | ${f(r.select.toFrame1, 0)} | ${f(r.select.task, 0)} | ${f(r.select.script, 1)} | ${f(r.deselect.sync, 1)} | ${f(r.deselect.task, 0)} | ${r.memDelta.Nodes} | ${r.memDelta.JSEventListeners} | ${mb(r.memDelta.JSHeapUsedSize)} |`)
console.log('\nselect helmet (ui):', JSON.stringify(ui?.selectHelmet), ' (noui):', JSON.stringify(noui?.selectHelmet))
console.log('panels:', JSON.stringify({selected: ui?.visSelected, materialTab: ui?.visMaterialTab, expand: ui?.expand, largePanel: ui?.visLargePanel}))
console.log('removeUi:', JSON.stringify(noui?.removeUi))
console.log('errors:', JSON.stringify({ui: ui?.errors, noui: noui?.errors, classic: classic?.errors}))
console.log('idle waits (ms):', JSON.stringify({ui: ui?.idleWaits?.map(w => Math.round(w.ms) + (w.idle ? '' : '!')), noui: noui?.idleWaits?.map(w => Math.round(w.ms) + (w.idle ? '' : '!'))}))
