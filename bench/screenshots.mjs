// Screenshots of screens.html (Tweakpane with threepipe's clean theme next to uiconfig-panel), light and dark, at 2x:
// npm run build -w uiconfig-bench && npm run screenshots -w uiconfig-bench   ->  bench/screenshots/*.png
import {createRequire} from 'module'
const {chromium} = createRequire(import.meta.url)('playwright')
import {spawn} from 'child_process'
import fs from 'fs'
import path from 'path'
import {fileURLToPath} from 'url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(dir, 'screenshots')
fs.mkdirSync(out, {recursive: true})
const server = spawn('npx', ['vite', 'preview', '--strictPort', '--port', '4720'], {stdio: 'ignore', cwd: dir, detached: true})
await new Promise(r => setTimeout(r, 2500))
const browser = await chromium.launch()
try {
    const page = await browser.newPage({viewport: {width: 760, height: 900}, deviceScaleFactor: 2})
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto('http://localhost:4720/screens.html')
    await page.waitForFunction(() => window.screensReady, null, {timeout: 30000})
    await page.waitForTimeout(500) // Tweakpane draws on the next frames
    for (const id of ['light', 'dark']) {
        const file = path.join(out, id + '.png')
        await page.locator('#' + id).screenshot({path: file})
        console.log(file)
    }
    // the menu of a folder header, open
    await page.locator('#ucp-light .ucp-menu-button').first().click()
    await page.locator('#light').screenshot({path: path.join(out, 'light-menu.png')})
    console.log(path.join(out, 'light-menu.png'))
    if (errors.length) console.log('page errors:', errors)
} finally {
    await browser.close()
    process.kill(-server.pid)
}
