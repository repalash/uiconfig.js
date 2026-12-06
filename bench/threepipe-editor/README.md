# tp-ui-bench: cost of the uiconfig / Tweakpane UI in the threepipe Tweakpane editor

Measures the real editor page (`examples/tweakpane-editor` of threepipe, ~126 plugins, 9 modes) in headless Chromium,
with the UI and with the UI removed at runtime. Nothing in the threepipe repo is changed.

## Run

```sh
# 1. the examples dev server of threepipe (serves the sources through vite; from the repo, as AGENTS.md asks)
cd /home/user/threepipe && npm run dev -- --port 5199 --strictPort &
# 2. the bench (playwright resolves globally; Chromium is preinstalled)
cd /home/user/tp-ui-bench
node run.mjs ui,noui,classic      # ~25 min on SwiftShader; writes results/*.json, *.cpuprofile, screenshots
node summarize.mjs > results/summary.md
node leak-probe.mjs               # detached DOM after 40 select/deselect, with retaining paths -> results/leak-frame.txt
node leak-probe.mjs classic       # the same with ?layout=classic -> results/leak-classic.txt
```

Env: `BASE` (default `http://localhost:5199`), `FRAMES` (300), `MAXMS` (8000), `RENDER_SCALE` (sets
`viewer.renderManager.renderScale` through `?benchRenderScale=`), `OUT` (results dir).

## Files

- `run.mjs`: the runner (CDP `Performance.getMetrics` deltas, `HeapProfiler.collectGarbage`, `Profiler` sampling at 200 µs).
- `pageHelpers.js`: in-page side (`window.B`): adds 24 small meshes, finds the helmet mesh, scenario steps, UI removal.
- `rafTimer.js`: init script; sums the JS time of all `requestAnimationFrame` callbacks per frame.
- `profile.mjs`: aggregates a CPU profile by code category (URL), natives charged to their JS caller.
- `summarize.mjs`: markdown tables. `leak-probe.mjs`: heap snapshot + retaining paths of detached DOM nodes.
- `probe.mjs`, `probe-remove.mjs`: small checks (page loads; what stays after the UI removal).

## Method

- Page: `/examples/tweakpane-editor/index.html?m=<DamagedHelmet.gltf>`, viewport 1280x800 (canvas 572x764 in the frame
  layout), plus 24 generated spheres/boxes (own PhysicalMaterial each) for the select/leak checks.
- Each scenario runs twice: a metrics pass (CDP metric deltas / frames, frame intervals from `postFrame`, rAF JS) and a
  profiler pass (attribution). Mutation steps run in the viewer `preFrame`.
- Variants: `ui` (editor as shipped), `noui` (UI removed: `viewer.removePluginSync` of `InspectorPlugin`,
  `LayersPanelPlugin`, `TweakpaneEditorPlugin`, `TweakpaneUi`; the leftover `.mode-buttons-container` bar removed by
  hand; `#canvas-container` pinned to the canvas rect it had with the UI so the render cost is the same; checked: same
  drawing-buffer size, the configs' `uiRefresh` is gone), `classic` (`?layout=classic`: no frame, the PickingPlugin shows
  the selection in the main panel; only the select/leak rounds).
- Categories: UI = `uiconfig.js`, `uiconfig-tweakpane`, `tweakpane` (+plugins), `plugins/tweakpane/src`,
  `plugins/tweakpane-editor/src` (except SelectionOutlinePlugin / EditorCameraPlugin, which draw in the canvas),
  tippy/popper. "UI incl." = samples with any UI frame on the stack. "mat. preview" = samples under
  `MaterialPreviewPlugin` (the inspector's material previews, reached through events) and not already in UI incl.

## Caveats

- No GPU: WebGL is SwiftShader in the GPU process; the main thread waits for it, which shows as `(program)` in the
  profile and inflates TaskDuration and frame intervals (~300-480 ms per rendered frame). Compare ScriptDuration and the
  profile, not frame times, for the animated scenarios.
- Dev server: unminified ESM from source (vite). Runtime JS cost is close to a build, but not identical.
- Profiles are sampled (200 µs); per-frame numbers for animated scenarios rest on ~15-20 frames.

## Results (2026-12-05 run, default render scale)

Full tables: `results/summary.md` (from `node summarize.mjs`). Raw: `results/{ui,noui,classic}.json`, one `.cpuprofile`
per scenario and variant (open in Chrome DevTools > Performance), screenshots `results/*.png`. Leak retaining paths:
`results/leak-frame.txt`.

Notes found on the way:
- Removing the UI at runtime does not free it: after `removePluginSync` of the four plugins the document has ~2.3k
  elements instead of ~12k, but the CDP `Nodes` count drops only ~300 (the removed panels stay in memory). The memory
  columns of the `noui` variant therefore include the retained UI; compare document element counts for the footprint.
- `TweakpaneEditorPlugin.onRemove` leaves the `.mode-buttons-container` bar (made in `loadPlugins`) in the body.
- Select/deselect leaks with the UI: +360 nodes / +117 listeners / ~0.2 MB per cycle in the frame layout (inspector),
  +3444 / +1126 / ~1.9 MB per cycle in the classic layout (PickingPlugin UI in the main panel); none without the UI.
  `verify-leak-fix.mjs` tries two in-memory patches (remove the blade from its rack before dispose; delete
  `__uiParent`/`__proxy`/`__tpMonitor`/`parentOnChange` after deselect): neither stops it, so the cause is open.

## Leak cause (2026-12-06)

`leak-diff.mjs` takes heap snapshots after select/deselect rounds 1, 2 and 3. It follows WeakMap entries only through
their keys. `OLD=1` prints what holds the nodes made in round 2 that are still alive after round 3 (what accumulates).
Two Tweakpane 3 bugs make up the select/deselect leak:

1. `BladeRack.onChildDispose_` drops a disposed blade without setting its `parent` to null. uiconfig's `disposeUiConfig`
   (used by `removeChild`) disposed the blade without removing it first, so the live root Pane kept one dead inspector
   folder per select. Fixed in uiconfig-tweakpane (repalash/uiconfig.js#37); `PATCH=1` applies it in the page.
   `obs-probe.mjs` counts the root Pane's `globalDisabled` observers per round.
2. `NestedOrderedSet` (the blade and API sets) keeps the nested items of a removed folder in the parent sets' `cache_`.
   `remove()` leaves the item's own nested items (fixed in Tweakpane 4). `onSubListRemove_` leaves the nested items of
   an item removed from a nested set (still in Tweakpane 4.0.5 / core 2.0.5). `SETFIX=1` patches `remove()` in the page.
   The `onSubListRemove_` part needs a patched bundle, because the method is bound in the constructor.

With both fixed, no detached node from round 2 survives round 3, in the frame and classic layouts. `N=<count>` sets the
number of objects per round (classic snapshots get too large with 20).
