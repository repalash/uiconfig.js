// npm run profile -w uiconfig-bench -- <renderer> <folders>: top functions by self time during the 5-folder update loop.
// Serve an unminified build first: BENCH_OUT=dist-prof BENCH_MINIFY=0 npm run build -w uiconfig-bench, then
// BENCH_OUT=dist-prof npm run preview -w uiconfig-bench -- --port 4721
import {createRequire} from 'module'
import {spawn} from 'child_process'
const {chromium} = createRequire(import.meta.url)('playwright')
const [r = 'blueprint', n = '20'] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 300)))
page.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)))
const cdp = await page.context().newCDPSession(page)
await page.goto('http://localhost:' + (process.env.PORT || 4721) + '/?r=' + r)
await page.waitForFunction(() => window.benchReady)
await page.evaluate(n => bench.mount(n), +n)
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 200})
await cdp.send('Profiler.start')
console.log(JSON.stringify(await page.evaluate(() => bench.updateLoop(30, 5))))
const {profile} = await cdp.send('Profiler.stop')
const self = new Map(), byId = new Map(profile.nodes.map(x => [x.id, x]))
const dt = profile.timeDeltas; const counts = new Map()
profile.samples.forEach((id, i) => counts.set(id, (counts.get(id) || 0) + (dt[i] || 0)))
for (const [id, t] of counts) { const f = byId.get(id).callFrame; const k = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`; self.set(k, (self.get(k) || 0) + t) }
const tot = [...self.values()].reduce((a, b) => a + b, 0)
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, t]) => (t / 1000).toFixed(0).padStart(6) + 'ms ' + (100 * t / tot).toFixed(1).padStart(5) + '% ' + k).join('\n'))
await browser.close()
