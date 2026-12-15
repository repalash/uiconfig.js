# Changelog for uiconfig-tweakpane

## [Unreleased]
- Fix: `disposeUiConfig` (and so `removeChild`, and a redraw with another type) removes the blade from its parent before the dispose. Tweakpane 3 takes a disposed blade out of its parent's list but keeps the blade's `parent`, so the panel kept each removed blade, its DOM and its listener. In the threepipe editor, each select and deselect left the inspector's folder in memory.
- Number and vector fields use `uiconfig.js/number`. This needs the version of uiconfig.js that has that entry.
  - A typed value can be an expression with units (`2*pi`, `1m 20cm`, `45deg`). It is evaluated with `NumberExpression.Evaluate` before Tweakpane reads it.
  - The knob of a number (the handle on the left of the field) drags endlessly: the pointer is locked and the cursor wraps at the window edges. Shift moves 10x, Alt 0.1x, and Escape restores the value. It moves one `stepSize` per 10 pixels; without one, a step for the value and the bounds. Each drag is one undo step. Before, Tweakpane's own drag measured from the middle of the knob and stopped at the window edge.
  - A config with a `unit` shows its value in the unit picked for its type, with a select after the field to pick another (`NumberUnitPreferences`). Its bounds, step and format follow the unit, and a monitor shows the unit. The blades of that type are drawn again when the pick changes (`renderer.unitConfigs`).
  - A number field with a `unit` and a `stepSize` shows the decimals of the step in the picked unit; without a `stepSize`, 6 significant digits, as its monitor: a small value stays (1 m shows 0.001 in km, not 0.00), and a conversion shows no noise (628.319 cm, not 628.318530718).
- Fix: a control adds its dispose handler to its blade once. Before, each refresh added another, so a control refreshed every frame (a monitor, a live value) gained a listener per frame for as long as its blade lived.
- Fix: the dispose of a blade that a config no longer shows (it was drawn again as a new blade) leaves the config as it is. Before, it cleared `uiRef` and removed the renderer's refresh listener, so the new blade stopped refreshing.

## [2.3.1] - 2026-11-22
- Fix: the buttons of a folder header and of `mountFolderActions` lose the renderer's refresh listener when nothing shows them any more (the folder is disposed or re-rendered without them, the bar is removed, the renderer is unmounted). In 2.3.0 they kept it, and the renderer with it.
- Fix: the header buttons are kept for each renderer. Their `uiRefresh` is queued with its mode and delay, then refreshes what shows them in that renderer: the folder or the mounted bar. Before, a mounted bar missed the refresh, and a renderer could draw another renderer's folder into its own pane.
- Fix: a refresh queued before a control left the UI does not draw it again (a disposed body control, a header button that left its header, the folder of a header button).
- Fix: the tabs generator disposes the controls it clears from a page, as the folder generator does.
- `unmount()` also removes the bars of `mountFolderActions`, and `refresh()` of a removed bar does nothing.

## [2.3.0] - 2026-11-18
- Tooltips through the tooltip hook of uiconfig.js 0.5 (`UiConfigRendererBase.Tooltip`, `UiConfigRendererTweakpane.Tooltip` or `renderer.tooltip`): the icon-only buttons of a folder header (and of `mountFolderActions`) and the ⋮ button. The default is the native `title`, as before; the tooltip is updated when the label changes, and removed for a button that shows its text, a button that goes, and a bar that is disposed.
- Depends on uiconfig.js `^0.5.0`. The renderer adds its refresh to a config with `addRefreshListener` instead of assigning `config.uiRefresh`, so a config that another renderer also draws (a form, a second panel) refreshes in both, and a function that the app assigned to `config.uiRefresh` stays. When the renderer disposes a config (or its blade), it removes only its own listener.
- Fix (from uiconfig.js 0.5.0): the undo and redo of a button whose function returns an undo function or `{undo, redo}` (see `PerformAction` in the uiconfig.js changelog).
- The refresh of a button in a folder header refreshes the folder in this renderer (before, it called the `uiRefresh` of the folder, which other renderers could have replaced). The folder is refreshed only while it is drawn: the header button of a removed folder does not draw it again.
- The binding of a folder for its children with only a `path` comes from `UiConfigMethods.SetupPropertyForwarding` of uiconfig.js (was an internal helper of this package); no change in behaviour.

## [2.2.0] - 2026-11-12
- `ui.mountFolderActions(config, element)` (`UiConfigRendererTweakpane.mountFolderActions`; also the exported `mountFolderActions(ui, config, element)`): draws the actions of a folder in another element, as in its header (buttons while they fit in the element's width, the rest in a ⋮ menu), for an app that hides the header of a folder and shows its own title row. The bar follows each render of the folder, the element's size, the folder's disabled state and its Tweakpane theme (also after `setTheme`); like the header, it is shown only while the folder is rendered (not while it or a folder that holds it is hidden or folded, and not after it leaves the UI). It returns `refresh()` and `remove()`.
- `UiConfigRendererTweakpane.title` and the constructor option `title`: the title of the panel header ('Configuration' by default); an empty title hides the header, for an app that shows its own title row (`new UI(container, {title: ''})` or `ui.title = ''`), and opens the panel, since the header holds its fold button.
- `[Dev]` A new website example, "Actions in your own title row" (`folder-actions-row`): a title row with `mountFolderActions`, the panel without its header.
- Fix: the header actions of a folder whose header is not shown (an app hides it with CSS, or the panel is hidden) are hidden too. Before, all of them and the ⋮ button stayed on screen, outside any header (for example at the bottom of the folder). An app that hides a header can show them in its own element with `mountFolderActions`, or open the folder menu with `openFolderMenu(config, element)`.

## [2.1.0] - 2026-11-09
- Depends on uiconfig.js `^0.4.2` (the type of `UiObjectConfig.icon`).
- Folder actions: a folder shows its direct `button` children with the tag `context-menu` in its header instead of in its body, as uiconfig-blueprint does: small buttons after the title while they fit (the header follows its size and the theme), and the rest in a menu from a ⋮ button. A button that also has the tag `inline` stays in the body. A button with an `icon` (SVG markup or an image URL) shows the icon only in the header, with the label as its tooltip, and the icon and the label in the menu. The menu is keyboard-operable (the arrow keys, Home, End, Enter, Escape, Tab), stays inside the window and scrolls when it is taller, and takes the colours of the Tweakpane theme. `UiConfigRendererTweakpane.folderMenus` (`true`) turns it off; `openFolderMenu(config, element)` and `folderMenuButtons(config)` give the menu of a folder to another button; `openButtonMenu`, `closeButtonMenu`, `isFolderMenuButton`, `CONTEXT_MENU_TAG` and `INLINE_TAG` are exported.

## [2.0.0] - 2026-10-26
- **Breaking:** works with uiconfig.js 0.4: the ES module uses the app's `uiconfig.js` (`^0.4.1`), and the UMD bundle includes 0.4.1 (1.0.1 bundled 0.2.1). Its default dispatch mode is `immediate`: a value is set and `onChange` runs at once, not after the next frame. Set `dispatchMode: 'postFrame'` on a config for the old timing.
- **Breaking:** `tweakpane` and `@pangenerator/tweakpane-textarea-plugin` are required peer dependencies, and the ES module imports them (and `uiconfig.js`, `ts-browser-helpers`) instead of bundling them.
- Fix: an input whose `readOnly` changes (a function, or a value set before a refresh) switches between a monitor and an editable input. Tweakpane cannot turn one blade into the other, so the renderer makes the blade again at the same place in its folder or tab. Before, it stayed the kind it was created as.
- `homepage` in `package.json` is the website, https://repalash.com/uiconfig.js/, and the `keywords` describe the package.
- `[Dev]` The example pages of the package moved to the website (https://repalash.com/uiconfig.js/examples/), where each example runs in both renderers; the package has no example build anymore.
- `sideEffects` lists the CSS files, so bundlers keep `import 'uiconfig-tweakpane/theme.css'` (it was `false`).
- The renderer adds its container stylesheet to the document once, for the first renderer, instead of once for each renderer.
- Add an opt-in theme with the color modes `light`, `dark`, `blue`, `white` and `black`, from threepipe's Tweakpane plugin: the stylesheet `uiconfig-tweakpane/theme.css` (`dist/theme.css`), `UiConfigRendererTweakpane.setTheme(mode)` and `applyTweakpaneTheme(element, mode)`. The theme applies only inside an element with its classes, so pages that do not use it do not change.
- Text inputs with `liveUpdate: true` in their config set the value on each keystroke, with `last: false`, and on Enter or blur with `last: true`; the undo manager records one step for the edit. Without the option, the value is set on Enter or blur, as before.
- `[Dev]` Moved into the uiconfig monorepo: https://github.com/repalash/uiconfig.js, folder `packages/uiconfig-tweakpane`. The npm package name stays `uiconfig-tweakpane`.
- Fix: relative imports in the declaration files (`dist/*.d.ts`, `lib/esm/*.d.ts`) end in `.js`, so TypeScript with `moduleResolution: node16` or `nodenext` resolves every export.
- The ES module `dist/index.mjs` no longer bundles its dependencies: it imports `uiconfig.js`, `ts-browser-helpers`, `tweakpane` and `@pangenerator/tweakpane-textarea-plugin`, so the bundler of the app dedupes them with the app's copy.
- `tweakpane` and `@pangenerator/tweakpane-textarea-plugin` are required peer dependencies (they were optional).
- Depend on `uiconfig.js` `^0.4.1` (was `>=0.2.1`) and `ts-browser-helpers` `>=0.19.4` (was `>=0.19.3`).
- The UMD bundle `dist/index.js` (`browser`) stays self-contained for script tags, and includes `uiconfig.js` 0.4.1 (1.0.1 bundled 0.2.1).
- Fix: `require('uiconfig-tweakpane')` returns the exports. `main` and the `require` export point to the new CommonJS bundle `dist/index.cjs`. Before, they pointed to the UMD bundle `dist/index.js`, which Node and bundlers load as an ES module in this `"type": "module"` package, so `require()` returned an empty object (or failed with `ERR_REQUIRE_ESM` on Node before 22.12).
- The UMD bundle and the CommonJS bundle are deprecated and will be removed in the next major version.

## [1.0.1] - 2025-10-27
- Remove `console.log` calls.

## [1.0.0] - 2025-10-27
- Changes to how folders are handled, some examples and tests.

## [0.1.1] - 2025-08-29
- Add textarea component.

## [0.1.0] - 2025-08-13
- Add divider and basic tabs.

## [0.0.12] - 2025-08-07
- Add the `lib/esm` build.

## [0.0.11] - 2025-07-15
- Support `domChildren` in `inputGenerator`.

## [0.0.10] - 2024-12-29
- Use vite instead of rollup, update to TypeScript 5 and uiconfig.js v0.1.0, add support for undo, add basic examples.

## [0.0.8] - 2023-12-18
- Support trickling down property and value from parent to children.
- Option to add extra options to the ui config when appending, fix the color setter for number and string values.

## 0.0.2 to 0.0.7 - 2023-03-11 to 2023-12-10
- First releases: Tweakpane renderer for uiconfig.js, vector and color inputs, fixes in folder UI and Tweakpane dispose.
