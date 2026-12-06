// Counts the observers on the inspector root Pane's globalDisabled emitter per select/deselect, and where the disposed
// blades come from. PATCH=1: remove a blade from its rack before uiconfig disposes it (disposeUiConfig).
import {createRequire} from 'module'
import path from 'path'
import {fileURLToPath} from 'url'
const {chromium} = createRequire(import.meta.url)('playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const MODEL = 'https://samples.threepipe.org/minimal/DamagedHelmet/glTF/DamagedHelmet.gltf'
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1280, height: 800}})
await page.addInitScript({path: path.join(dir, 'rafTimer.js')})
await page.goto(`http://localhost:5199/examples/tweakpane-editor/index.html?m=${encodeURIComponent(MODEL)}`)
await page.waitForSelector('body._testFinish', {timeout: 300000})
await page.addScriptTag({path: path.join(dir, 'pageHelpers.js')})
await page.evaluate(() => B.init())
const out = await page.evaluate(async patch => {
    const ui = B.inspector._ui
    const obs = () => ui._root.controller_.viewProps.globalDisabled.emitter.observers_.change.length
    const log = []
    if (patch) {
        const orig = ui.disposeUiConfig.bind(ui)
        ui.disposeUiConfig = (config, performDispose = true) => {
            const bc = config?.uiRef?.controller_
            log.push(`dispose ${config?.label} parent=${!!bc?.parent} perform=${performDispose}`)
            if (performDispose && bc?.parent) bc.parent.remove(bc)
            return orig(config, performDispose)
        }
    }
    const res = [['start', obs(), ui._root.children.length]]
    for (let k = 0; k < 6; k++) {
        await B.select(B.objs[k]); res.push(['sel ' + k, obs(), ui._root.children.length])
        await B.select(undefined); res.push(['desel ' + k, obs(), ui._root.children.length])
    }
    return {res, log: log.slice(0, 12)}
}, !!process.env.PATCH)
console.log(JSON.stringify(out.res))
console.log(out.log.join('\n'))
await browser.close()
