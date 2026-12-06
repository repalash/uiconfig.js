// Leak diff: warm up with one select/deselect round, snapshot, run more rounds, snapshot again, and print the retaining
// paths of only the detached DOM nodes that are new in the second snapshot (heap node ids are stable within a session).
// Usage: node leak-diff.mjs [classic] [same]   (same: select one object 20 times instead of 20 objects)
import {createRequire} from 'module'
import path from 'path'
import {fileURLToPath} from 'url'
const {chromium} = createRequire(import.meta.url)('playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE || 'http://localhost:5199'
const MODEL = 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf'
const classic = process.argv.includes('classic'), same = process.argv.includes('same')
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1280, height: 800}})
await page.addInitScript({path: path.join(dir, 'rafTimer.js')})
await page.goto(`${BASE}/examples/tweakpane-editor/index.html?m=${encodeURIComponent(MODEL)}${classic ? '&layout=classic' : ''}`)
await page.waitForSelector('body._testFinish', {timeout: 300000})
await page.addScriptTag({path: path.join(dir, 'pageHelpers.js')})
await page.evaluate(() => B.init())
// PATCH=1: remove a blade from its rack before uiconfig disposes it, in both renderers (the fix under test)
if (process.env.PATCH) await page.evaluate(() => {
    for (const ui of [B.inspector?._ui, threeViewers[0].getPlugin('TweakpaneUi')].filter(Boolean)) {
        const orig = ui.disposeUiConfig.bind(ui)
        ui.disposeUiConfig = (config, performDispose = true) => {
            const bc = config?.uiRef?.controller_
            if (performDispose && bc?.parent) bc.parent.remove(bc)
            return orig(config, performDispose)
        }
    }
})
// SETFIX=1: NestedOrderedSet.remove also drops the nested items from the cache, as Tweakpane 4 does
if (process.env.SETFIX) await page.evaluate(() => {
    const proto = Object.getPrototypeOf(B.inspector._ui._root.rackApi_.apiSet_)
    const orig = proto.remove
    proto.remove = function (item) {
        if (this.items_.indexOf(item) >= 0) { const sub = this.extract_(item); if (sub) sub.allItems().forEach(i => this.cache_.delete(i)) }
        return orig.call(this, item)
    }
})
const cdp = await page.context().newCDPSession(page)
const round = () => page.evaluate(async ([same, n]) => { for (let k = 0; k < n; k++) { await B.select(B.objs[same ? 0 : k]); await B.select(undefined) } }, [same, +(process.env.N || 20)])
const snapshot = async () => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
    const chunks = []
    const h = e => chunks.push(e.chunk)
    cdp.on('HeapProfiler.addHeapSnapshotChunk', h)
    await cdp.send('HeapProfiler.takeHeapSnapshot', {reportProgress: false})
    cdp.off('HeapProfiler.addHeapSnapshotChunk', h)
    return parse(JSON.parse(chunks.join('')))
}
function parse(snap) {
    const {node_fields: NF, edge_fields: EF, node_types, edge_types} = snap.snapshot.meta
    const nf = NF.length, ef = EF.length, N = snap.nodes, E = snap.edges, S = snap.strings
    const iName = NF.indexOf('name'), iEc = NF.indexOf('edge_count'), iDet = NF.indexOf('detachedness'), iId = NF.indexOf('id')
    const eType = EF.indexOf('type'), eName = EF.indexOf('name_or_index'), eTo = EF.indexOf('to_node')
    const count = N.length / nf, ET = edge_types[eType]
    const firstEdge = new Uint32Array(count + 1)
    for (let i = 0, e = 0; i < count; i++) { firstEdge[i] = e; e += N[i * nf + iEc] * ef }
    firstEdge[count] = E.length
    return {nf, ef, N, E, S, iName, iDet, iId, eType, eName, eTo, count, ET, firstEdge}
}
const detCount = x => { let c = 0; for (let i = 0; i < x.count; i++) if (x.N[i * x.nf + x.iDet] === 2) c++; return c }
await round()
const a0 = await snapshot()
console.log('detached after round 1:', detCount(a0))
const ids0 = new Set()
for (let i = 0; i < a0.count; i++) ids0.add(a0.N[i * a0.nf + a0.iId])
await round()
const a = await snapshot()
console.log('detached after round 2:', detCount(a))
const idsA = new Set()
for (let i = 0; i < a.count; i++) idsA.add(a.N[i * a.nf + a.iId])
await round()
const s = await snapshot()
console.log('detached after round 3:', detCount(s))
await browser.close()
const {nf, ef, N, E, S, iName, iDet, iId, eType, eName, eTo, count, ET, firstEdge} = s
const name = i => S[N[i * nf + iName]]
const edgeName = e => { const t = ET[E[e + eType]]; return t === 'element' || t === 'hidden' ? `[${E[e + eName]}]` : S[E[e + eName]] }
// OLD=1: the nodes made in round 2 that are still alive after round 3 (what accumulates); else the nodes new in round 3
const isNew = process.env.OLD ? i => { const id = N[i * nf + iId]; return idsA.has(id) && !ids0.has(id) } : i => !idsA.has(N[i * nf + iId])
let newDet = 0
for (let i = 0; i < count; i++) if (N[i * nf + iDet] === 2 && isNew(i)) newDet++
console.log(classic ? 'classic' : 'frame', same ? 'same object' : '20 objects', 'detached DOM nodes new in round 3:', newDet)
// BFS over strong edges from the root, preferring old (pre-existing) nodes, so the path shows the first new object
// that an old, long-lived object points at
// WeakMap entries (ephemerons): an edge "part of key (X @id) -> value ... pair in WeakMap" holds the value only while
// the key is reachable another way, so it is followed only once the key is reached
const idToIndex = new Map()
for (let i = 0; i < count; i++) idToIndex.set(N[i * nf + iId], i)
const prev = new Int32Array(count).fill(-1), prevEdge = new Int32Array(count).fill(-1)
const q = new Uint32Array(count); let h = 0, t = 0
q[t++] = 0; prev[0] = 0
const pending = new Map() // key node index -> [[from, edge]]
const visit = (from, e) => { const to = E[e + eTo] / nf; if (prev[to] !== -1) return; prev[to] = from; prevEdge[to] = e; q[t++] = to }
while (h < t) {
    const i = q[h++]
    const waiting = pending.get(i)
    if (waiting) { pending.delete(i); for (const [from, e] of waiting) visit(from, e) }
    for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += ef) {
        const et = ET[E[e + eType]]
        if (et === 'weak' || et === 'shortcut') continue
        if (et === 'internal' || et === 'hidden') {
            const m = /part of key \(.*? @(\d+)\) -> value/.exec(S[E[e + eName]] || '')
            if (m) {
                const k = idToIndex.get(+m[1])
                if (k === undefined) continue
                if (prev[k] === -1) { if (!pending.has(k)) pending.set(k, []); pending.get(k).push([i, e]); continue }
            }
        }
        visit(i, e)
    }
}
const groups = new Map()
for (let i = 0; i < count; i++) {
    if (N[i * nf + iDet] !== 2 || !isNew(i) || prev[i] === -1) continue
    const chain = []
    for (let j = i; j !== 0; j = prev[j]) chain.unshift(j)
    // the edge from the last old node to the first new node: the leaking reference
    const k = chain.findIndex(j => isNew(j))
    const from = k > 0 ? chain[k - 1] : 0
    const key = `${name(from).slice(0, 60)} --${edgeName(prevEdge[chain[k]])}--> ${name(chain[k]).slice(0, 60)}`.replace(/@\d+/g, '@')
    const g = groups.get(key) || {key, count: 0, example: null}
    g.count++
    if (!g.example) g.example = chain.slice(Math.max(0, k - (+process.env.BACK || 8)), k + (+process.env.FWD || 4)).map(j => `${isNew(j) ? '+' : ' '}--${prevEdge[j] >= 0 ? edgeName(prevEdge[j]) : ''}--> ${name(j).slice(0, 80)}`).join('\n    ')
    groups.set(key, g)
}
for (const g of [...groups.values()].sort((x, y) => y.count - x.count).slice(0, 8))
    console.log(`\n${g.count} new detached nodes; leaking edge: ${g.key}\n    ${g.example}`)
