// Injected into the editor page after it loaded (page.addScriptTag). Defines window.B, the in-page side of the bench.
(() => {
    const B = window.B = {}
    const v = () => window.threeViewers[0]
    B.sleep = ms => new Promise(r => setTimeout(r, ms))
    B.frames = async n => { for (let i = 0; i < n; i++) await v().nextFrame() }
    B.renderCount = 0

    const stats = a => {
        if (!a.length) return {n: 0}
        const s = [...a].sort((x, y) => x - y)
        const q = p => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]
        return {n: a.length, avg: a.reduce((x, y) => x + y, 0) / a.length, p50: q(0.5), p95: q(0.95), max: s.at(-1)}
    }
    B.stats = stats

    B.init = async () => {
        const viewer = v()
        viewer.addEventListener('preRender', () => B.renderCount++)
        const T = B.T = await import('/src/index.ts') // the same module instance the example uses (same URL)
        // 24 light meshes, each with its own material: the objects of the select/deselect and leak checks
        B.objs = []
        for (let i = 0; i < 24; i++) {
            const g = i % 2 ? new T.BoxGeometry(0.3, 0.3, 0.3) : new T.SphereGeometry(0.18, 16, 12)
            const m = new T.PhysicalMaterial({color: new T.Color().setHSL(i / 24, 0.6, 0.5), roughness: 0.4, metalness: i % 3 === 0 ? 1 : 0})
            m.name = 'bench-mat-' + i
            const mesh = new T.Mesh(g, m)
            mesh.name = 'bench-' + i
            const a = i / 24 * Math.PI * 2
            mesh.position.set(Math.cos(a) * 2.4, -1.1, Math.sin(a) * 2.4)
            viewer.scene.addObject(mesh)
            B.objs.push(mesh)
        }
        // the helmet mesh (textured PhysicalMaterial): the object of the scenarios
        let helmet
        viewer.scene.modelRoot.traverse(o => { if (!helmet && o.isMesh && o.material?.map) helmet = o })
        B.helmet = helmet
        B.helmetBase = helmet.position.clone()
        B.picking = viewer.getPlugin('PickingPlugin')
        B.inspector = viewer.getPlugin('InspectorPlugin')
        B.editor = viewer.getPlugin('TweakpaneEditorPlugin')
        const rs = new URLSearchParams(location.search).get('benchRenderScale')
        if (rs) viewer.renderManager.renderScale = parseFloat(rs)
        return {renderScale: viewer.renderManager.renderScale,helmet: helmet?.name, material: helmet?.material?.type, objects: B.objs.length, plugins: Object.keys(viewer.plugins).length}
    }

    B.canvasInfo = () => {
        const c = v().canvas, r = c.getBoundingClientRect()
        return {rect: [r.left, r.top, r.width, r.height], buffer: [c.width, c.height]}
    }

    /** Removes the uiconfig/Tweakpane UI: the inspector, the layers panel, the editor frame and the Tweakpane renderer.
     *  The canvas is pinned to the size it had with the UI, so the render cost stays the same. */
    B.removeUi = async () => {
        const viewer = v()
        const before = B.canvasInfo()
        const removed = []
        // PluginTypes (getPlugin by string takes the PluginType: TweakpaneUiPlugin's is 'TweakpaneUi')
        for (const t of ['InspectorPlugin', 'LayersPanelPlugin', 'TweakpaneEditorPlugin', 'TweakpaneUi']) {
            const p = viewer.getPlugin(t)
            if (p) { viewer.removePluginSync(p); removed.push(t) }
        }
        // TweakpaneEditorPlugin.loadPlugins adds this bar to the body and its onRemove does not take it out
        const leftBar = document.querySelector('.mode-buttons-container')
        const leftBarLeft = !!leftBar
        leftBar?.remove()
        const cont = document.getElementById('canvas-container')
        const [l, t, w, h] = before.rect
        for (const [k, val] of Object.entries({position: 'fixed', left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px', right: 'auto', bottom: 'auto', margin: '0', inset: 'auto'}))
            cont.style.setProperty(k, val, 'important')
        cont.style.setProperty('left', l + 'px', 'important')
        cont.style.setProperty('top', t + 'px', 'important')
        viewer.canvas.style.setProperty('width', w + 'px', 'important')
        viewer.canvas.style.setProperty('height', h + 'px', 'important')
        viewer.resize?.()
        await B.frames(3)
        B.inspector = undefined
        B.editor = undefined
        const after = B.canvasInfo()
        // left-over refresh listeners: a config still drawn by a removed renderer would keep a uiRefresh
        const leftover = {
            helmetUiRefresh: typeof B.helmet.uiConfig?.uiRefresh,
            materialUiRefresh: typeof B.helmet.material.uiConfig?.uiRefresh,
            sceneUiRefresh: typeof viewer.scene.uiConfig?.uiRefresh,
            tpContainer: !!document.getElementById('tweakpaneUiContainer'),
            tpNodes: document.querySelectorAll('.tp-rotv, .tp-fldv').length,
            modeButtonsBarLeftInBody: leftBarLeft,
            pickingSelectionUi: B.picking?.selectionUi,
            docNodes: document.getElementsByTagName('*').length,
        }
        return {removed, before, after, leftover}
    }

    /** Waits until the viewer stops rendering (progressive rendering converged) */
    B.waitIdle = async (quietMs = 1500, maxMs = 60000) => {
        const t0 = performance.now()
        let last = B.renderCount, lastT = t0
        while (performance.now() - t0 < maxMs) {
            await B.sleep(100)
            if (B.renderCount !== last) { last = B.renderCount; lastT = performance.now() }
            else if (performance.now() - lastT > quietMs) return {idle: true, ms: performance.now() - t0}
        }
        return {idle: false, ms: performance.now() - t0}
    }

    const Y = () => new B.T.Vector3(0, 1, 0)
    B.steps = {
        idle: null,
        // like a gizmo drag: TransformControlsPlugin calls object.setDirty({frameFade: false, change: 'transform'})
        objAnim: i => {
            const o = B.helmet
            o.position.x = B.helmetBase.x + 0.3 * Math.sin(i * 0.1)
            o.rotation.y += 0.02
            o.setDirty({frameFade: false, change: 'transform'})
        },
        matAnim: i => {
            const m = B.helmet.material
            m.roughness = 0.5 + 0.5 * Math.sin(i * 0.1)
            m.setDirty()
        },
        camOrbit: () => {
            const cam = v().scene.mainCamera
            const t = cam.target
            cam.position.sub(t).applyAxisAngle(Y(), 0.02).add(t)
            cam.setDirty({change: 'position'})
        },
    }

    let run
    /** Starts a scenario: `step(i)` runs in each viewer preFrame; the frame times are taken at each postFrame */
    B.start = async (stepName, maxFrames = 300) => {
        const viewer = v()
        await viewer.nextFrame()
        const step = B.steps[stepName]
        run = {i: 0, ts: [], r0: B.renderCount, maxFrames, step}
        run.pre = () => { if (run.step) run.step(run.i) }
        run.post = () => { run.ts.push(performance.now()); run.i++ }
        viewer.addEventListener('preFrame', run.pre)
        viewer.addEventListener('postFrame', run.post)
        window.__raf.frames = new Map()
        window.__raf.rec = true
        run.t0 = performance.now()
    }
    B.waitRun = async (maxMs = 8000) => {
        while (run.i < run.maxFrames && performance.now() - run.t0 < maxMs) await B.sleep(20)
    }
    B.stop = () => {
        const viewer = v()
        window.__raf.rec = false
        viewer.removeEventListener('preFrame', run.pre)
        viewer.removeEventListener('postFrame', run.post)
        const iv = run.ts.slice(1).map((t, k) => t - run.ts[k])
        const cb = [...window.__raf.frames.values()]
        return {frames: run.i, renders: B.renderCount - run.r0, wallMs: performance.now() - run.t0, frameInterval: stats(iv), rafJs: stats(cb)}
    }

    B.select = async (obj) => {
        const t0 = performance.now()
        B.picking.setSelectedObject(obj, false, false)
        const t1 = performance.now()
        await v().nextFrame()
        const t2 = performance.now()
        await v().nextFrame()
        return {sync: t1 - t0, toFrame1: t2 - t0, toFrame2: performance.now() - t0}
    }

    B.setMode = async (i) => {
        const t0 = performance.now()
        B.editor.setSelectedMode(i)
        const t1 = performance.now()
        await v().nextFrame()
        const t2 = performance.now()
        await v().nextFrame()
        return {mode: B.editor.modeKeys[i], sync: t1 - t0, toFrame1: t2 - t0, toFrame2: performance.now() - t0}
    }

    /** Clicks every collapsed, visible Tweakpane folder of the main panel until none is left */
    B.expandAll = async () => {
        const root = document.getElementById('tweakpaneUiContainer')
        let clicks = 0
        for (let k = 0; k < 30; k++) {
            const btns = [...root.querySelectorAll('.tp-fldv:not(.tp-fldv-expanded) > .tp-fldv_b')].filter(b => b.offsetParent !== null)
            if (!btns.length) break
            btns.forEach(b => b.click())
            clicks += btns.length
            await B.frames(2)
        }
        return {clicks, folders: root.querySelectorAll('.tp-fldv').length, expanded: root.querySelectorAll('.tp-fldv-expanded').length,
            inputs: root.querySelectorAll('input, select, button').length, nodes: root.getElementsByTagName('*').length}
    }

    B.panelVisibility = () => {
        // not offsetParent: it is null for a position: fixed element (the Tweakpane container)
        const vis = el => !!el && el.checkVisibility() && el.getBoundingClientRect().height > 0
        return {
            modeSettings: vis(document.getElementById('tweakpaneUiContainer')),
            inspector: vis(B.inspector?.element),
            inspectorTab: B.inspector?.tab,
            inspectorNodes: B.inspector?.element.getElementsByTagName('*').length,
            docNodes: document.getElementsByTagName('*').length,
        }
    }
})()
