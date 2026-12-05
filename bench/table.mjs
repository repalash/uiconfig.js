import fs from 'fs'
const R = JSON.parse(fs.readFileSync(process.argv[2] || new URL('./results.json', import.meta.url), 'utf8'))
const ms = s => (s * 1000).toFixed(0)
const f1 = x => x == null ? '-' : x.toFixed(1)
const mb = b => (b / 1048576).toFixed(1)
const rows = R.filter(r => r.folders)
console.log('| renderer | controls | mount ms (settled) | mount main-thread ms | heap MB | DOM nodes | listeners | idle ms/frame | 5 folders refresh: script ms/frame | task ms/frame | p95 frame | whole panel refresh: script ms/frame | p95 frame |')
console.log('|' + '---|'.repeat(13))
for (const r of rows) {
    if (r.error && !r.mount) { console.log(`| ${r.renderer} | ${r.controls} | error: ${r.error.slice(0, 80)} |`); continue }
    console.log(`| ${r.renderer} | ${r.controls} | ${r.mount.tSettled.toFixed(0)} | ${ms(r.mountCost.TaskDuration)} | ${mb(r.memAfterMount.JSHeapUsedSize)} | ${r.memAfterMount.Nodes} | ${r.memAfterMount.JSEventListeners} | ${f1(r.idlePerFrame?.TaskDuration)} | ${f1(r.update5PerFrame?.ScriptDuration)} | ${f1(r.update5PerFrame?.TaskDuration)} | ${f1(r.update5?.p95)} | ${f1(r.updateAllRootPerFrame?.ScriptDuration)} | ${f1(r.updateAllRoot?.p95)} |`)
}
console.log('\n| renderer | controls | after unmount: heap MB / nodes / listeners | after 6 mount+unmount | after dropping config refs |')
console.log('|---|---|---|---|---|')
const m = x => x ? `${mb(x.JSHeapUsedSize)} / ${x.Nodes} / ${x.JSEventListeners}` : '-'
for (const r of rows) console.log(`| ${r.renderer} | ${r.controls} | ${m(r.memAfterDispose)} | ${m(r.memAfter6Cycles)} | ${m(r.memAfterDropRefs)} |`)
console.log('\n| renderer | same config in 2 panels: A updates | B updates | B after A unmounts | inputs in B |')
console.log('|---|---|---|---|---|')
for (const r of R.filter(r => r.test)) { const o = r.out || {}; console.log(`| ${r.renderer} | ${o.afterRefresh?.a} | ${o.afterRefresh?.b} | ${o.afterDisposeA?.b} | ${o.inputsB} |`) }
console.log('\nerrors:'); for (const r of R) if (r.errors?.length || r.error) console.log(r.renderer, r.folders || r.test, r.error || '', r.errors)
