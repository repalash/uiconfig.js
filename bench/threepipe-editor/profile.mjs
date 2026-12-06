// Aggregates a CDP CPU profile (Profiler.stop) by code category, with native frames (DOM calls, builtins) charged to
// the nearest JS caller. UI = uiconfig.js, uiconfig-tweakpane, tweakpane (+ its plugins), plugins/tweakpane,
// plugins/tweakpane-editor (minus SelectionOutlinePlugin / EditorCameraPlugin, which draw in the canvas), tippy/popper.
export const UI_CATS = new Set(['uiconfig.js', 'uiconfig-tweakpane', 'tweakpane', 'tp-ui-plugin', 'editor-ui', 'tooltips'])
const SPECIAL = new Set(['(program)', '(idle)', '(garbage collector)', '(root)'])

export function categoryOfUrl(url) {
    if (url.includes('uiconfig-tweakpane')) return 'uiconfig-tweakpane'
    if (url.includes('/uiconfig.js/')) return 'uiconfig.js'
    if (/tweakpane/.test(url) && !url.includes('/plugins/tweakpane')) return 'tweakpane'
    if (url.includes('/plugins/tweakpane/src/')) return 'tp-ui-plugin'
    if (/\/plugins\/tweakpane-editor\/src\/(SelectionOutlinePlugin|EditorCameraPlugin)/.test(url)) return 'editor-render'
    if (url.includes('/plugins/tweakpane-editor/src/')) return 'editor-ui'
    if (/tippy|popper/.test(url)) return 'tooltips'
    if (url.includes('ts-browser-helpers')) return 'ts-browser-helpers'
    if (url.includes('/node_modules/three/') || url.includes('/three.module')) return 'three.js'
    if (url.includes('/src/ui/')) return 'threepipe-ui'
    const m = url.match(/\/plugins\/([^/]+)\//)
    if (m) return 'plugin:' + m[1]
    if (/\/src\//.test(url)) return 'threepipe'
    if (url.includes('pageHelpers') || url.startsWith('pptr:') || url === '') return 'bench'
    return 'other'
}

export function aggregateProfile(profile, frames) {
    const nodes = new Map(profile.nodes.map(n => [n.id, n]))
    const parent = new Map()
    for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id)
    const self = new Map()
    const {samples, timeDeltas} = profile
    for (let i = 0; i < samples.length; i++) {
        const dt = (timeDeltas[i + 1] ?? 0) / 1000 // ms; the delta after a sample belongs to it
        self.set(samples[i], (self.get(samples[i]) || 0) + dt)
    }
    const catMemo = new Map()
    const cat = id => {
        if (catMemo.has(id)) return catMemo.get(id)
        const n = nodes.get(id)
        const {url, functionName} = n.callFrame
        let c
        if (url) c = categoryOfUrl(url)
        else if (SPECIAL.has(functionName)) c = functionName
        else c = parent.has(id) ? cat(parent.get(id)) : 'native'
        if (c === '(root)' && !SPECIAL.has(functionName)) c = 'native'
        catMemo.set(id, c)
        return c
    }
    // any UI frame in the stack: time spent inside the UI, including callbacks into threepipe / three.js and the DOM
    const uiMemo = new Map()
    const inUi = id => {
        if (uiMemo.has(id)) return uiMemo.get(id)
        const n = nodes.get(id)
        const r = (n.callFrame.url && UI_CATS.has(categoryOfUrl(n.callFrame.url))) || (parent.has(id) && inUi(parent.get(id)))
        uiMemo.set(id, r)
        return r
    }
    // the material previews of the inspector (MaterialPreviewPlugin renders them with the WebGL renderer): a UI feature
    // whose cost is rendering, reached through events, so it is not under a UI frame
    const pvMemo = new Map()
    const inPreview = id => {
        if (pvMemo.has(id)) return pvMemo.get(id)
        const n = nodes.get(id)
        const r = n.callFrame.url.includes('MaterialPreviewPlugin') || (parent.has(id) && inPreview(parent.get(id)))
        pvMemo.set(id, r)
        return r
    }
    let preview = 0
    const byCat = {}
    const fns = new Map()
    let total = 0, uiIncl = 0
    for (const [id, t] of self) {
        const c = cat(id)
        total += t
        byCat[c] = (byCat[c] || 0) + t
        if (inUi(id)) uiIncl += t
        if (inPreview(id) && !inUi(id)) preview += t
        if (UI_CATS.has(c)) {
            const n = nodes.get(id)
            const f = n.callFrame
            let key
            if (f.url) key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-1)[0].split('?')[0]}:${f.lineNumber + 1}`
            else {
                let p = parent.get(id), pf = p && nodes.get(p).callFrame
                while (p && !pf.url) { p = parent.get(p); pf = p && nodes.get(p).callFrame }
                key = `[native] ${f.functionName || '(anon)'} <- ${pf?.functionName || '(anon)'} ${pf?.url.split('/').slice(-1)[0].split('?')[0]}:${(pf?.lineNumber ?? 0) + 1}`
            }
            const e = fns.get(key) || {fn: key, cat: c, ms: 0}
            e.ms += t
            fns.set(key, e)
        }
    }
    const uiSelf = [...UI_CATS].reduce((s, c) => s + (byCat[c] || 0), 0)
    const F = Math.max(1, frames)
    const busy = total - (byCat['(idle)'] || 0)
    return {
        frames, totalMs: total, busyMs: busy,
        busyPerFrame: busy / F,
        uiSelfMs: uiSelf, uiSelfPerFrame: uiSelf / F,
        uiInclusiveMs: uiIncl, uiInclusivePerFrame: uiIncl / F,
        materialPreviewPerFrame: preview / F, // under MaterialPreviewPlugin and not already in uiInclusive
        byCatPerFrame: Object.fromEntries(Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v / F])),
        topUi: [...fns.values()].sort((a, b) => b.ms - a.ms).slice(0, 15).map(e => ({...e, msPerFrame: e.ms / F})),
    }
}
