# uiconfig-bench

Benchmarks of the uiconfig renderers (plain DOM `uiconfig.js/dom`, the `uiconfig-panel` prototype, Tweakpane, Blueprint, React sample, shadcn) on one generated
config, in headless Chromium through Playwright and the Chrome DevTools Protocol.

The config: `N` folders of 12 controls each (checkbox, 2 text, 2 sliders, number, dropdown, color, 2 vec3, monitor,
button), bound with `property` to plain objects with three.js `Color` and `Vector3`, all folders expanded
(`src/config.ts`). One adapter per renderer mounts it and unmounts it (`src/adapters`).

```bash
npm install && npm run build          # at the root: the packages
npm run bench                         # all renderers, 20, 100 and 400 folders
npm run bench -- dom,tweakpane 100    # some renderers, some sizes
npm run table -w uiconfig-bench       # markdown tables of bench/results.json
```

What `run.mjs` measures, for each renderer and size, in a fresh page:

- **mount**: time until the DOM stops growing, and main-thread time (CDP `TaskDuration`)
- **memory** after a GC: JS heap, DOM nodes, event listeners
- **idle**: main-thread time per frame with nothing changing
- **update, 5 folders**: 5 objects change every frame and their folders are refreshed (`uiRefresh(true, 'postFrame')`), like a
  selected object being moved; script, layout, style and task time per frame, frame-time p50/p95
- **update, whole panel**: every object changes and the root is refreshed deeply each frame
- **unmount**: memory after unmount, after 6 mount/unmount cycles, and after the page drops its references to the config
  (what stays then is held by the renderer)
- **one config in two panels**: the same config mounted twice; does each panel update, and does the second keep updating
  after the first unmounts

Each update phase stops after 8 s, so slow renderers run fewer frames. The numbers are CPU-only (no GPU): compare
renderers with each other. `profile.mjs` prints the functions with the most self time during the update loop.

`results-2026-12-05.json` is the first full run.

`screens.html` draws one inspector config with Tweakpane (threepipe's clean theme, `src/screens/tpTheme.css`) next to
`uiconfig-panel`, light and dark; `npm run screenshots -w uiconfig-bench` (after a build) saves them at 2x in
`screenshots/` (not committed).
