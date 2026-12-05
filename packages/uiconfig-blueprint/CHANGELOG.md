# Changelog for uiconfig-blueprint

## [Unreleased]
- Fix (performance): a refresh of a panel with number fields, sliders or vectors was slow: each render of a `NumericInput` called `toLocaleString` about 14 times, and made 2 RegExps, for each character of its value (in Blueprint's `numericInputUtils`, also with no `locale`, which defaults to `en-US`). The package has its own copy of those functions now (`src/components/numericInputUtils.ts`, Apache 2.0 code from Blueprint), which makes the values of a locale once. In the uiconfig-bench panel of 240 controls, refreshing 5 folders each frame went from about 130 ms of script per frame to about 9 ms, and a refresh of the whole panel of 4800 controls from 6.2 s to 0.66 s. The results are the same as Blueprint's (`tests/numericInputUtils.test.ts`).

## [0.1.0-dev.20] - 2026-11-18
- Tooltips through the tooltip hook of uiconfig.js 0.5 (`UiConfigRendererBase.Tooltip`, `UiConfigRendererBlueprint.Tooltip` or `renderer.tooltip`): the icon-only buttons of a folder header and the ⋮ button. The default is the native `title`, as before.
- Fix (from uiconfig.js 0.5.0): the undo and redo of a button whose function returns an undo function or `{undo, redo}` (see `PerformAction` in the uiconfig.js changelog).
- Depends on uiconfig.js `^0.5.0`. A component adds the refresh of the renderer to its config with `addRefreshListener` when it mounts, and removes it when it unmounts, instead of assigning `config.uiRefresh` (and setting it to `undefined`): a config that another renderer also draws refreshes in both, and a function that the app assigned to `config.uiRefresh` stays.

## [0.1.0-dev.19] - 2026-11-09
- Depends on uiconfig.js `^0.4.2` (the type of `UiObjectConfig.icon`).
- Folder actions: the `button` children with the tag `context-menu` show in the folder header as small buttons after the label while they fit, and the rest in the ⋯ menu (before, all were in the menu). The header follows its size. The buttons are off in a disabled folder, and a long label ends before them. A button with an `icon` (SVG markup, an image URL or a Blueprint icon name) shows the icon only, with the label as its tooltip; the menu shows the icon and the label.
- A `context-menu` button that also has the tag `inline` stays in the folder body, as in uiconfig-tweakpane.
- The menu of the folder header uses the small text size of the panel (`--pt-font-size-small`); it used the size of the page.

## [0.1.0-dev.18] - 2026-11-01
- Fix: the renderer works in sandboxed documents (an opaque origin, like a page served with `CSP: sandbox`), where any access to `localStorage` throws: the dark mode and the theme then use the defaults, and a choice lasts until reload. It stopped on such pages before.

## [0.1.0-dev.17] - 2026-10-27
- The license is Apache 2.0 again, as up to 0.1.0-dev.15: the package contains Apache 2.0 code from Blueprint (Palantir), in `src/components/NumericInput.tsx`, `src/components/ExtendedNumericInput.tsx` and the bundles. 0.1.0-dev.16 said MIT. `LICENSE` and `NOTICE` are back in the package.
- `dist/dependencies.txt` lists the third-party packages in the bundles and their licenses, as in uiconfig.js and uiconfig-tweakpane.

## [0.1.0-dev.16] - 2026-10-26
- **Breaking:** `@blueprintjs/core`, `react` and `react-dom` are required peer dependencies, and the ES module imports its dependencies instead of bundling them (details below).
- **Breaking:** the license is MIT from this release; releases up to 0.1.0-dev.15 stay under Apache 2.0.
- `homepage` in `package.json` is the website, https://repalash.com/uiconfig.js/, and the `keywords` describe the package.
- `[Dev]` The example pages of the package moved to the website (https://repalash.com/uiconfig.js/examples/), where each example runs in both renderers; the package has no example build anymore.
- `sideEffects` lists the CSS files, so bundlers keep imports of `uiconfig-blueprint/lib/css/*` (it was `false`).
- Fix: a refresh asked for while a component was refreshing was dropped, so the component could keep an old value (seen when text typed fast in another panel bound to the same object). The component now refreshes once more after the running refresh.
- The renderer adds its stylesheet (about 3 MB) to the document once, for the first renderer, instead of once for each renderer: a page with several Blueprint panels parses and matches one copy of the rules.
- Text inputs set the value once more on blur after an edit, with `last: true`, so the change event marks the end of the edit and the undo manager closes the step. They already set the value on each keystroke, with `last: false`.
- `[Dev]` Moved into the uiconfig monorepo: https://github.com/repalash/uiconfig.js, folder `packages/uiconfig-blueprint`. The npm package name stays `uiconfig-blueprint`.
- Fix: relative imports in the declaration files (`dist/*.d.ts`, `lib/esm/*.d.ts`) end in `.js`, so TypeScript with `moduleResolution: node16` or `nodenext` resolves every export.
- Depend on `uiconfig.js` `^0.4.1` (was `^0.3.1`).
- The ES module `dist/index.mjs` no longer bundles its dependencies: it imports `uiconfig.js`, `ts-browser-helpers`, `react`, `react-dom`, `@blueprintjs/core`, `@blueprintjs/icons`, `@blueprintjs/select`, `react-colorful` and `classnames`, so the bundler of the app dedupes them with the app's copy. The styles and the modules that the source imports by deep path from `@blueprintjs/core` and that its root does not export stay in the bundle. The icon chunks in `dist/` are gone: the bundler of the app takes them from `@blueprintjs/icons`.
- `@blueprintjs/core`, `react` and `react-dom` are required peer dependencies (they were optional). Depend on `classnames` `^2.5.1`, which the source imports.
- Depend on `ts-browser-helpers` `>=0.19.4` (was `^0.19.4`), the range that `uiconfig.js` uses.
- The UMD bundle `dist/index.js` (`browser`) stays self-contained for script tags.
- Fix: `require('uiconfig-blueprint')` returns the exports. `main` and the `require` export point to the new CommonJS bundle `dist/index.cjs`. Before, they pointed to the UMD bundle `dist/index.js`, which Node and bundlers load as an ES module in this `"type": "module"` package, so `require()` returned an empty object (or failed with `ERR_REQUIRE_ESM` on Node before 22.12).
- The UMD bundle and the CommonJS bundle are deprecated and will be removed in the next major version.
- `[Dev]` Built with Vite 7 (was Vite 5), like the other packages: `dist/` targets the Vite 7 default browsers (`baseline-widely-available`: Chrome and Edge 107, Firefox 104, Safari 16).
- `lib/esm` no longer contains the tree components that 0.1.0-dev.14 removed from the source (0.1.0-dev.15 still shipped their old build output).

## [0.1.0-dev.15] - 2025-12-16
- Add uuid support to dropdown elements.

## [0.1.0-dev.14] - 2025-12-01
- Upgrade changes and improvements, remove the tree components.
- Pointer lock drag, with a fallback.
- Some UI changes and minor fixes.

## [0.1.0-dev.13] - 2025-08-24
- Version bump.

## [0.1.0-dev.12] - 2025-08-22
- UI improvements, precision fix.

## [0.1.0-dev.11] - 2025-08-06
- Better lib build, exports in package.json.

## [0.1.0-dev.9] - 2025-07-27
- Number units, dialog submit, tree fixes, menu popover delay, handle container `unwrapContents`.
- Numeric input fix, multi-selection in tree view.

## [0.1.0-dev.8] - 2025-07-05
- Update ts-browser-helpers.

## [0.1.0-dev.7] - 2025-07-05
- Support the `baseWidth` config property, custom tree with drag and drop, some UI improvements.

## [0.1.0-dev.6] - 2025-06-25
- Minimize feature, minor fixes.

## [0.1.0-dev.5] - 2025-01-12
- Expand in `BPTreeComponent.setSelected`, update some dependencies.

## [0.1.0-dev.4] - 2025-01-05
- Update uiconfig.js, add undo.
- Keyboard shortcuts for the tree component.

## [0.1.0-dev.3] - 2024-07-17
- Icon mappings, refactor dialog, UI changes.

## [0.1.0-dev.2] - 2024-01-01
- Refactor dependencies.

## [0.1.0-dev.1] - 2024-01-01
- Several updates, add the lib build.

## [0.0.3] - 2023-12-18
- Minor changes.

## [0.0.2] - 2023-12-18
- Support path syntax, example build config, GitHub Pages workflow.

## [0.0.1] - 2023-12-18
- First release: Blueprint 5 components, blueprint-styler themes and theme switcher, color, file and vector components.
