# Changelog for uiconfig.js

uiconfig.js is a UI renderer framework to generate UIs from a JSON/ts decorators/zod schema etc

## [Unreleased]
- `uiconfig.js/agent`, a new entry: `UiConfigRendererAgent`, a renderer for an AI agent. It draws no UI: an agent's scripts call its helpers to read and change the settings as a panel does.
  - `outline(path?, depth)`, `find(query)`, `get(path)`, `info(path)`: the settings, addressed by paths of label slugs (`diamond/dispersion`), one line each with the value, type, bounds, unit and options. Hidden settings are left out of the lists, and still answer by their path.
  - `set(path, value)` or `set({path: value})`: through `UiConfigMethods.setValue`, so change handlers run and the undo manager records it. A color takes `"#rrggbb"`, a vector `[x, y, z]`, a dropdown an option's label or value (anything else is refused, as the panels offer only the options); a value of the wrong type is refused. `press(path)` presses a button; an undoable press is the agent's step in `history()`, as a change by `set()` is.
  - `history()`, `undo(n)`, `redo(n)`: the undo steps, by the agent or the person (pass the app's undo manager so both share one).
  - `changes()` and `seen()`: what changed since the agent's last turn, from the values it saw (refreshes and undo steps tell which settings may have changed); many changes as counts per folder.
  - `help()` and `agentHelperDocs`: the helpers, from one list, for an agent and for an app's tool descriptions.
  - `addHelper(doc, fn)`: an app's own helpers (a render, an export), listed by `help()` and reached as `h.<name>`.
  - `tools()` and `callTool(name, args)`: the tools to give the agent (MCP's shape): `ui_call`, one helper at a time, or with `codeMode` (off by default) `ui_script`, a script with the helpers as `h` and the app's `scope`. A result starts with what changed since the last call; image blocks a helper returns show as images.
  - `approveScript({code, why})`: with `codeMode`, a person's yes before each script (refuse with a note, or run as edited). The settings a script changes through the helpers are one undo step (`script: <why> (n changes)`).
  - `agentSocketTools(agent, {completeTask})`: the tools for agent-socket's SDK (`@agent-socket/sdk`), so any agent gets a link to the app; replies are in MCP's tool-result shape (text as text, images as images), and a call that waits on a person answers 202 and completes later. Checked through agentsocket.dev.
  - Paths: each sibling has its path whether it is hidden or not, so a hidden setting and a visible one with the same label have different paths (`size`, `size-2`), and the path that `outline()` and `find()` give is the one `get()` and `set()` reach. A config with `children` and no `type` is a folder (the agent sets `type: 'folder'` on it; `InitUiConfig` would make it an `input`).
  - A change by the agent runs `onChange` of the folders that hold the setting, also on its undo and redo: the agent sets `parentOnChange` on the children of each folder it walks, as uiconfig-tweakpane does, and keeps one that another renderer set (so a handler runs once). Its own follows a setting that moves to another folder.
  - Frame events: the agent has no frames, and a change that waits for one (`dispatchMode`) gets the frame events right after, as many as it needs (a button with `dispatchMode: 'postFrame'` waits twice: for its action, then for its change). An undo through the undo manager alone (the person's) gets them too.
  - `press(path)` refuses a button that is disabled or read-only, as `set()` refuses a read-only setting. A disabled folder makes what is in it read-only for the agent (`set`, `press`, and `read-only` in `outline` and `info`), as the panels disable it.
  - `removeChild(config)` (and `disposeUiConfig`) detaches the agent from the config and the settings in it: its refresh listeners and the folder handlers it set. The `uiRef` of another renderer that draws the config (a Tweakpane blade) stays.
  - The undo step of a script undoes and redoes its changes one after the other, each waiting for the one before (an async action that makes an object, then the settings of that object). `undo(n)` and `redo(n)` of the agent wait for each step before the next and before they answer (an async action's undo too): `JSUndoManager.undo()` returns the manager, not the step's promise, so the agent runs the step as it does and keeps the promise.
  - An undo manager shared with a panel keeps the panel's undo presets: the agent adds its own only where there are none, so the person's undo of a change waits for the panel's frames, as without the agent.
- The set-value undo preset of `UiConfigMethods` (`undoPresets`) returns the promise of the change from `undo` and `redo`, for a caller that waits for it; `JSUndoManager` does not wait, as before.
- Fix: a deep refresh (`config.uiRefresh(true, ...)`) also refreshes children that a function gave (`children: [() => [...]]` or `children: () => [...]`): the ones the renderer drew. `UiConfigMethods.GetChildren` keeps what it resolved for such a config (`UiConfigMethods.GetResolvedChildren(config)`), and the refresh walks those without calling the functions again. Before, they were skipped, so a panel built that way (threepipe's object extensions) kept showing old values after a refresh of its parent.
- `uiconfig.js/number`, a new entry: what the renderers share for numeric inputs (number, slider, vector).
  - `evaluateNumberExpression(text, units?)` (and `NumberExpression.Evaluate`, which the renderers call; replace it to use another evaluator): the value of a typed text, parsed with jsep (a new dependency, 3.5 kB gzipped, used only by this entry). It handles arithmetic with precedence, `^` as a power, parentheses, the constants (`pi`, `tau`, `e`, ...; `NumberExpression.Constants`), the functions (`sqrt`, `sin`, `clamp`, `lerp`, ...; `NumberExpression.Functions`), `2k`, `3M` and `1b`, and the units of the field's type: `2.5cm` or `1m 20cm` in a distance field, `45deg` or `45°` in an angle field. Nothing else is reachable: no properties, no globals.
  - `numberUnits`: the units by type (distance, angle, temperature, pixel), which you can add to. `findNumberUnit` and `convertNumberUnit`.
  - `NumberUnitPreferences`: the unit that each type is shown in, as the person picked it, kept in `localStorage`. `ShownUnit(unit, type)`, `Set(type, id)`, `Subscribe(listener)`.
  - `attachNumberDrag(handle, options)`: drag a handle left or right to change a value. A mouse drag locks the pointer and draws a cursor that wraps at the window edges, so the drag never stops; touch and Safari use a plain drag. Shift moves 10x and Alt 0.1x, Escape restores the start value, and a drag is one undo step. `startPointerDrag` is the drag alone.
  - A sign typed before a number with a unit is part of the number: `-40F` in a Celsius field is -40 °C (the conversion of a temperature has an offset, so converting 40 °F and negating it gives another value).
  - Only a sideways move changes the value of a drag: a vertical move does not start the drag, so it does not round a value finer than the step.
  - A drag rounds the value to the step, then clamps it to the bounds: a bound that is not on the step (0.96 with a step of 0.1) is not passed.
  - The plain drag runs until the pointer lock engages: a lock that the browser grants late (after a permission prompt) is taken during the drag, and one granted after the drag ended is released. Before, a lock granted after 100 ms left the pointer locked and the drag stopped moving.
- `uiconfig.js/dom` uses it:
  - A number field is a text field: it takes expressions and units (`2*pi`, `1m 20cm`). An invalid value shows the value again. ArrowUp and ArrowDown step by the `stepSize` (Shift 10x, Alt 0.1x); without one, by 1, as before.
  - A field with a `unit` has a unit after it: the person picks the unit that every field of that type shows. A unit that is not in `numberUnits` is a label. A bar and a monitor show the value with the unit.
  - The drag of a name (the scrub) is endless (pointer lock), and Escape restores the value. It moves one `stepSize` per 10 pixels; before, one per pixel. Without a `stepSize`, the step depends on the value: a power of 10, a tenth of the value, at most a tenth of the bounds. The value is rounded to the step.
  - A vector shows the name of each component (X, Y, Z, W) in its field. Drag the name to change that component.
- `unit` and `unitType` in `UiObjectConfig`: the unit of a numeric value as the property stores it (`'m'`, `'rad'`, ...), for renderers that show it in a unit the person picks.
- Fix, `uiconfig.js/dom`: a refresh does not read the fields of a hidden config (or of a hidden folder), whose value can be missing then (a field hidden while there is no object to edit); they update when they show. Before, a field shown and then hidden again sent an error to `onError` on each refresh.

## v0.5.2
- `uiconfig.js/dom`: a config whose `hidden` changes (a function) is shown or hidden on `refresh()`, in every layout, as in the other renderers (before, a config hidden when the form was made was never drawn). A config hidden when the form is made is drawn the first time it shows, so its value is not read before (a field hidden while there is no object to edit). A field that hides closes its open popover, and so does a field whose button is no longer shown (the card around it collapsed).
- `uiconfig.js/dom`: in a `stack`, a group (a folder) shows its name above it, as the `form` layout does; a `bar` shows no name.
- Fix: a config whose refresh throws (a `getValue` that throws, for example) is logged with `console.error`, and the other refreshes of that run still happen. Before, the configs after it in the queue were skipped for that run.
- Fix, `uiconfig.js/dom`: an error in the refresh of a field goes to `onError` (else `console.error`), and the other fields of the form still update; the form has its own queue.

## v0.5.1
- Fix: a refresh queued in a mode while that mode's queue runs (from a refresh, or a change handler it calls) runs at the next run instead of being dropped.
- Docs: `sendArgs` defaults to true and `dispatchMode` to `UiConfigMethods.DefaultDispatchMode` (`'immediate'`), as the code does; the docs said false and `'postFrame'`. README: with the UMD bundle of a renderer, which carries its own uiconfig.js, set the tooltip hook on the renderer's class.

## v0.5.0
- A config can be drawn by more than one renderer at a time: `config.uiRefresh(deep, mode, delay)` refreshes it in each of them. Before, each renderer assigned `config.uiRefresh`, so a form and a Tweakpane panel on the same config replaced each other's refresh. Callers keep calling `config.uiRefresh?.(deep, mode, delay)`.
  - `UiConfigMethods.AddRefreshListener(config, listener)` adds a function that `config.uiRefresh` calls and returns a function that removes it; `UiConfigMethods.RemoveRefreshListener(config, listener)`. The type of the listener (and of `uiRefresh`) is the new exported type `UiRefreshListener`.
  - `UiConfigRendererBase.addRefreshListener(config)` (once per config; returns a remove function) and `removeRefreshListener(config)`: the listener of a renderer, made by the new protected `_createRefreshListener(config)`, which queues a refresh of the config in the renderer (`addToRefreshQueue`, `postFrame` when no mode is given).
  - `disposeUiConfig` removes only the listener of the renderer that disposes; before, it set `config.uiRefresh` to `undefined`. A renderer that assigned `config.uiRefresh` should call `addRefreshListener` instead.
  - Assigning a function still works (`config.uiRefresh = fn`, for example to forward the refreshes of a config to another): it is called with the listeners, and assigning `undefined` removes only that function, and it is called on the config (`this`), as before. While the config has no listeners, `config.uiRefresh` reads back the assigned function.
  - Once a renderer listens, `uiRefresh` is an accessor that is not enumerable, and the listeners are in a non-enumerable property: JSON, a spread (`{...config}`), `Object.assign` and `structuredClone` leave them out (before, a spread copied the `uiRefresh` function of the original config). Two copies of uiconfig.js on a page (the UMD bundle of a renderer includes one) share the listeners of a config.
- `PerformAction` (and `methods.performAction`) takes an optional `onPending` callback, called once, synchronously, when the action (or the `action` of the object that it returns) returns a promise (before it settles): for example to show that a button runs. It is not called for a synchronous action or a redo.
- Fixed: `PerformAction`, a redo of an action that returned an undo function: the redo runs the action again, and the undo function that this run returns is used for the next undo. Before, the next undo called the undo function of the first run (undo, redo, undo left the object of the redo).
- Fixed: `PerformAction`, an action that returns `{undo, redo, action}`: `undo`, `redo` and `action` are read from the object when the step is undone or redone, and called on it, not bound when the step is recorded. An undo that replaces the redo (an undo that sets the redo to bring back the same object, as threepipe's `EntityComponentPlugin.addComponent` does) works. An object with only `undo` runs the action again on redo; before, the redo failed.
- These fixes apply to the buttons of uiconfig-tweakpane and uiconfig-blueprint (`clickButton` uses `performAction`).
- `UiConfigMethods.SetupPropertyForwarding(child, parent)`: a child config with no binding of its own (and not a button) gets the binding of its parent (its `property`, or `[parent, 'value']`), so a `path` selects a value inside it. Moved from uiconfig-tweakpane (an internal helper there), for every renderer.
- Tooltips through a hook (`UiTooltipHook`): `UiConfigRendererBase.Tooltip` (static; for every renderer, or set on a renderer class for its renderers), `renderer.tooltip` (one renderer; `false`: none), `renderer.tooltipHook` and `renderer.setTooltip(element, text?, info?)`, and `setElementTooltip`. The default, `titleTooltip`, sets the native `title`. uiconfig-tweakpane, uiconfig-blueprint and `uiconfig.js/dom` draw their tooltips with it, so an app can use its own tooltip library for all of them.
- New entry point `uiconfig.js/dom` (an ES module, `dist/dom.mjs`; see [DOM.md](./DOM.md)): `UiConfigForm`, a plain-DOM renderer for uiconfig.js configs, with no UI library, from `UiConfigForm` of threepipe's `@threepipe/plugin-tweakpane-editor`, with the same options (`layout` `form` / `bar` / `stack`, `undoManager`, `onChange`, `onStructureChange`, `onError`, `shortcutOf`, `isInteger`), members (`element`, `layout`, `refresh()`, `closePopover()`, `dispose()`) and statics (`InjectStyles`, `Tooltips`).
  - It extends `UiConfigRendererBase` of uiconfig.js: buttons run through `methods.performAction`, and the hidden and disabled state comes from `UiConfigMethods.GetBaseProps`. It keeps its own value setter (its undo merge rule, the `onChange` of the folders of the form, `onStructureChange` after undo and redo); see the README.
  - `config.uiRefresh(deep, mode, delay)` refreshes the form: it adds a refresh listener to each config that it draws, next to the other renderers, and `dispose()` removes it. `immediate` refreshes at once, the other modes in the next animation frame. `refresh()` works as before.
  - Tooltips are the tooltip hook of uiconfig.js: the option `tooltip` and the static `UiConfigForm.Tooltip` (which inherits `UiConfigRendererBase.Tooltip`), `(element, text, info) => remove`; the default (`titleTooltip`) sets the native `title`. `UiConfigFormTooltip` and `UiConfigFormTooltipInfo` are `UiTooltipHook` and `UiTooltipInfo`. No tippy.js dependency. `tooltip: false` or `UiConfigForm.Tooltips = false` turns them off.
  - The Lucide icons by name, `lucideIcons` and `lucideIcon(name)` (lucide-static 1.72.0, ISC, see NOTICE), and `addIcons({name: svg})` for icons of the app.
  - The `select` and `vector` type aliases (a dropdown and a vector).
  - The colours are the CSS variables `--ucf-fg`, `--ucf-dim`, `--ucf-input`, `--ucf-line`, `--ucf-accent`, `--ucf-bg`, `--ucf-shadow`, `--ucf-hover`, `--ucf-font` and `--ucf-popover-z`, which an app can set on any element around the form; the Tweakpane theme variables (`--tp-*`) are their fallbacks. The stylesheet is exported as `uiConfigFormStyles`.
- `uiconfig.js/dom`: the change events of the form carry `value` and `lastValue` (also on undo and redo), `onClick` and a single `onChange` are called on their config, button callbacks get the click event (unless `sendArgs` is false, as `clickButton`), a child with only a `path` gets the binding of its folder (`SetupPropertyForwarding`), a vector bound to a plain object (`{x, y}`) is set through the binding (so a `getValue` / `setValue` setter runs, as `SetValue` does), a button, and an edit of a field (with its undo and redo), run at the event of its `dispatchMode` (`runAtEvent`, as `clickButton` and `SetValue`), and a disabled folder disables the fields and buttons in it, as in the other renderers.
- `uiconfig.js/dom` shares the code of the core with `uiconfig.js` (both ES entries import `dist/core.mjs`); it is not in the UMD and CommonJS bundles; `typesVersions` gives its types to TypeScript with `moduleResolution: "node"`.
- `uiconfig.js/dom` with a frame `dispatchMode`: a whole edit runs at the event (the compare, the change, the undo step, the final `last` change of a slider, a picker or a scrub), in order; a second click on a button that waits does nothing; an error of a deferred edit goes to `onError`.
- `[Dev]` Unit tests (`npm test` runs them with vitest, after the type check and lint), and the lint errors in `src` fixed.


## v0.4.2
- `UiObjectConfig.icon` (a string or a function): SVG markup, an image URL, or an icon name of the renderer. uiconfig-tweakpane and uiconfig-blueprint draw it on the folder header actions and their menus.

## v0.4.1
- Fix: a binding with the key `0` (`property: [array, 0]`) works; `GetBinding` rejected every falsy key.
- Add `liveUpdate` to `UiObjectConfig`, for text inputs: set the value on each keystroke (change event with `last: false`) and once more when the input is committed (`last: true`), so the undo manager records one step for the edit.
- `[Dev]` The repository is now a monorepo of the uiconfig packages: uiconfig.js is in `packages/uiconfig.js`, next to uiconfig-tweakpane, uiconfig-blueprint, uiconfig-react and uiconfig-shadcn.
- Fix: relative imports in the declaration files (`dist/*.d.ts`) end in `.js`, so TypeScript with `moduleResolution: node16` or `nodenext` resolves every export.
- Fix: `require('uiconfig.js')` returns the exports. `main` and the `require` export point to the new CommonJS bundle `dist/index.cjs`. Before, they pointed to the UMD bundle `dist/index.js`, which Node and bundlers load as an ES module in this `"type": "module"` package, so `require()` returned an empty object (or failed with `ERR_REQUIRE_ESM` on Node before 22.12).
- The UMD bundle `dist/index.js` (`browser`) includes `ts-browser-helpers` and works alone in a script tag. Before, it read `ts-browser-helpers` from a global of that name, which no build of that package sets. The ES module `dist/index.mjs` still imports `ts-browser-helpers`.
- The UMD bundle and the CommonJS bundle are deprecated and will be removed in the next major version.
- `[Dev]` The examples are pages of the website (https://repalash.com/uiconfig.js/examples/, sources in `website/src/examples`), each in Tweakpane and Blueprint; the package has no example pages or example build anymore. The API docs of the three packages are one site: https://repalash.com/uiconfig.js/docs/.
- `homepage` in `package.json` is the website, https://repalash.com/uiconfig.js/, and the `keywords` describe the package.

## v0.4.0
- **Breaking Changes**
  - Set default dispatch mode to `immediate` in `UiConfigMethods`, previously it was `postFrame`
  - Make functions in `UiConfigMethods` static, functions deprecated - `getBounds`, `initUiConfig`, `getChildren`, `getLabel`, `getBinding`, `dispatchOnChangeSync`
- Add optional `propertyKey`, `rows`, `placeholder` to `UiObjectConfig` type.
- Minor fix in `UiObjectConfig.children` type 
- Use `WeakMap` in `UiConfigTypeMap`. 
- Fix for `null` value in `generateValueConfig`.
- Save `propertyKey` in config when generating within `generateValueConfig`, `generateUiFolder`.
- Fix label auto-refresh in `uiContainer` decorator.
- Add static helpers in `UiConfigMethods`
- Set `ts-browser-helpers` dependency to `>=0.19.4`

## v0.3.1
- Nested object children fix

## v0.3.0
- Add `UiConfigMethods.performAction`
- Fix decorator `label` type

## v0.2.1
- Fix for empty ui config in auto generated UI.

## v0.2.0
- Move `primitive_value`, undo commands to `ts-browser-helpers` package
- `[Dev]` Migrate to vite, proper exports in package.json

## v0.1.6
- Add optional `baseWidth` property to `UiObjectConfig` type.

## v0.1.5
- Add optional `order` property to `UiObjectConfig` type.

## v0.1.4
- Add property `undoEditingWaitTime` to `UiConfigMethods`

## v0.1.3
Minor update
- Add options to disable primitive logic (for textures, objects etc)
- Add `OnClickReturnType`, Support promise return in onClick
- Fix `getRawValue` type to allow `any`
- Allow promise return in undo action function.

## v0.1.2
Minor update
- Fix dynamic `generateUiFolder`
- Fix types of `PrimitiveValObject`

## v0.1.1
Minor update
- Fix initial setting of `undoManager`

## v0.1.0
Major updates

### Migration Guide
- `UiConfigRendererBase` split into 2 classes.
  - Use class `UiConfigRenderer` in place of `UiConfigRendererBase<T>`
  - Removed `protected _root: T`. It can be defined in the subclass if used.
  - Use `unmount` in place of `dispose`.
  - Add `undoManager`
  - Add functions `start` and `stop` to `UiConfigRendererBase`. Use when not using `UiConfigRenderer`
- Add `parentProperty` similar to `parentOnChange`
- `UiConfigMethods`
  - Added supports for object and array primitives. These will be cloned and copied to, when required  
  - `getValue` returns a cloned value. To get the raw value, use `getRawValue`
  - Add parameters to `getValue` - `val` and `copyOnEqual`. Pass the current state into `val` for comparison and copy.
  - Add functions `recordUndo`, `getRawValue`
  - `setValue` checks equality for objects using primitives and copies if possible, there is no need to do it separately in the renderer now.
  - Add parameter to `setValue` - `trackUndo` for tracking undo/redo for value change, when `last` is `false` the last value is replaced till `undoEditingWaitTime`(ms) or the next time `last` is `true`
  - Now `UiObjectConfig` is passed when functions are called for `label`, `children`, `sendArgs`, `dispatchMode`, `bounds`, `stepSize`, `property`, `path`, `parentProperty`
  - `getBinding` uses the `parentProperty` when `config.property` is not found. `config.path` can be used to pick from parent property.
- Add `dynamic` parameter to `generateUiFolder`
- Add support for `PrimitiveVal` and `PrimitiveValObject`(objects with `clone`, `equals` and `copy` functions)
