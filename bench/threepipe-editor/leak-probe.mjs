// Leak probe: select / deselect the 20 bench objects (two rounds), take a heap snapshot, count the detached DOM nodes
// and print the shortest retaining path (from the GC roots, strong edges only) of a few of them.
// Usage: node leak-probe.mjs [classic]   (classic: ?layout=classic, the PickingPlugin shows the selection in the main panel)
import {createRequire} from 'module'
import fs from 'fs'
import path from 'path'
import {fileURLToPath} from 'url'
const {chromium} = createRequire(import.meta.url)('playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.BASE || 'http://localhost:5199'
const MODEL = 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf'
const classic = process.argv[2] === 'classic'
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1280, height: 800}})
await page.addInitScript({path: path.join(dir, 'rafTimer.js')})
await page.goto(`${BASE}/examples/tweakpane-editor/index.html?m=${encodeURIComponent(MODEL)}${classic ? '&layout=classic' : ''}`)
await page.waitForSelector('body._testFinish', {timeout: 300000})
await page.addScriptTag({path: path.join(dir, 'pageHelpers.js')})
await page.evaluate(() => B.init())
const cdp = await page.context().newCDPSession(page)
const round = () => page.evaluate(async () => { for (let k = 0; k < 20; k++) { await B.select(B.objs[k]); await B.select(undefined) } })
await round()
await round()
for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
const chunks = []
cdp.on('HeapProfiler.addHeapSnapshotChunk', e => chunks.push(e.chunk))
await cdp.send('HeapProfiler.takeHeapSnapshot', {reportProgress: false})
await browser.close()
const snap = JSON.parse(chunks.join(''))
const {node_fields: NF, edge_fields: EF, node_types, edge_types} = snap.snapshot.meta
const nf = NF.length, ef = EF.length
const N = snap.nodes, E = snap.edges, S = snap.strings
const iName = NF.indexOf('name'), iEc = NF.indexOf('edge_count'), iDet = NF.indexOf('detachedness'), iType = NF.indexOf('type')
const eType = EF.indexOf('type'), eName = EF.indexOf('name_or_index'), eTo = EF.indexOf('to_node')
const nodeCount = N.length / nf
const firstEdge = new Uint32Array(nodeCount + 1)
for (let i = 0, e = 0; i < nodeCount; i++) { firstEdge[i] = e; e += N[i * nf + iEc] * ef }
firstEdge[nodeCount] = E.length
const ET = edge_types[eType], NT = node_types[iType]
const name = i => S[N[i * nf + iName]]
const edgeName = e => { const t = ET[E[e + eType]]; return t === 'element' || t === 'hidden' ? `[${E[e + eName]}]` : S[E[e + eName]] }
// detached DOM nodes by name
const det = new Map()
for (let i = 0; i < nodeCount; i++) if (iDet >= 0 && N[i * nf + iDet] === 2) det.set(name(i), (det.get(name(i)) || 0) + 1)
const top = [...det.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
console.log('detached DOM nodes:', [...det.values()].reduce((a, b) => a + b, 0), JSON.stringify(top))
// BFS from the root over strong edges, then the path to a few detached elements
const prev = new Int32Array(nodeCount).fill(-1), prevEdge = new Int32Array(nodeCount).fill(-1)
const q = new Uint32Array(nodeCount); let h = 0, t = 0
q[t++] = 0; prev[0] = 0
while (h < t) {
    const i = q[h++]
    for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += ef) {
        const et = ET[E[e + eType]]
        if (et === 'weak' || et === 'shortcut') continue
        const to = E[e + eTo] / nf
        if (prev[to] !== -1) continue
        prev[to] = i; prevEdge[to] = e; q[t++] = to
    }
}
// group the detached nodes by what holds them: the 3 steps before the path from the root enters detached DOM
const groups = new Map()
for (let i = 0; i < nodeCount; i++) {
    if (N[i * nf + iDet] !== 2 || prev[i] === -1) continue
    const chain = []
    for (let j = i; j !== 0; j = prev[j]) chain.unshift(j)
    const entry = chain.findIndex(j => N[j * nf + iDet] === 2)
    const steps = []
    for (let k = Math.max(1, entry - 3); k <= entry; k++) steps.push(`${name(chain[k - 1]).slice(0, 50)} --${edgeName(prevEdge[chain[k]])}-->`)
    const key = steps.join(' ').replace(/@\d+/g, '@').replace(/\[\d+\]/g, '[n]').replace(/^\s*\d+ \/ /, '')
    const g = groups.get(key) || {key, count: 0, example: null}
    g.count++
    if (!g.example) g.example = chain.slice(process.env.FULL ? 0 : -16).map(j => `--${prevEdge[j] >= 0 ? edgeName(prevEdge[j]) : ''}--> ${name(j).slice(0, 70)}`).join('\n    ')
    groups.set(key, g)
}
const samples = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 8)
for (const g of samples) console.log(`\n${g.count} detached nodes held by: ${g.key}\n  example chain (last 16):\n    ${g.example}`)
const out = path.join(dir, 'results', `leak-${classic ? 'classic' : 'frame'}.txt`)
fs.mkdirSync(path.dirname(out), {recursive: true})
fs.writeFileSync(out, `detached: ${JSON.stringify(top)}\n` + samples.map(g => `${g.count} held by: ${g.key}\n    ${g.example}`).join('\n\n'))
