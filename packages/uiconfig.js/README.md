# uiconfig.js - a 0kb UI framework

[![NPM Package](https://img.shields.io/npm/v/uiconfig.js.svg)](https://www.npmjs.com/package/uiconfig.js)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

Website: https://repalash.com/uiconfig.js/

Examples: https://repalash.com/uiconfig.js/examples/

API docs: https://repalash.com/uiconfig.js/docs/

Github: https://github.com/repalash/uiconfig.js

`uiconfig.js` is a minimal UI renderer framework to dynamically generate website/configuration UIs from a JSON-like configurations and/or typescript decorators or zod schemas etc. It includes the types for the configuration, utilities for parsers and renderers and renderers for different UI frameworks.

It includes several themes/renderers with components for editor-like user interfaces like panels, sliders, pickers, inputs for string, number, file, vector, colors, etc.

Available Renderers: [uiconfig-tweakpane](https://github.com/repalash/uiconfig.js/tree/master/packages/uiconfig-tweakpane), [uiconfig-blueprint](https://github.com/repalash/uiconfig.js/tree/master/packages/uiconfig-blueprint)

The UI components are bound to javascript/typescript objects and properties through a JSON configuration.

This can be used to quickly create simple configuration panels for web applications or games or to create a full-blown editor for games and applications.

The UI bindings are specified directly in the javascript objects or classes and can be accessed while rendering the UI, so that UIs can be dynamically created and updated, along with getting to choose the theme and the components to use.

The UI can be defined in any js/ts project without adding any dependencies, the renderer needs to be imported while creating/rendering the UI, which can be optional(like in the case of debug UI).

Sample of UI Config in javascript:
```javascript
const config = {
    type: "folder",
    label: "My Panel",
    children: [
        {
            type: "slider",
            label: "My Slider",
            value: 0, // this value will change when the slider is moved
            bounds: [0, 10],
            stepSize: 0.1,
        },
        {
            type: "input",
            label: "My Input",
            property: [obj, 'myProperty'], // obj.myProperty will change when the input is changed
        },
        {
            type: "button",
            label: "My Button",
            onClick: () => {
                console.log("Button clicked");
            },
        }
    ]
}
```

The same sample with decorators in typescript:

```typescript
import {uiContainer, uiSlider, uiInput, uiButton, IUiConfigContainer, UiObjectConfig} from 'uiconfig.js';

@uiContainer('My Panel')
class Sample implements IUiConfigContainer {
    uiConfig: UiObjectConfig;

    @uiSlider('My Slider', [0, 10], 0.1)
    sliderValue = 0

    @uiInput('My Input')
    myProperty = 0;

    @uiButton('My Button')
    myFunction = ()=>{
        console.log("Button clicked");
    }

}
```

This UI can be added to any webpage using one of several renderers/themes like lilgui, dat.gui, tweakpane, blueprint, shadcn etc, which can be picked based on the project requirements.

[//]: # (TODO: add screenshots)

## Getting Started

First the UI specification needs to be defined along with the data objects or classes. This specification is then used to render the UI by the renderer.

The renderer packages are separate from the core library and can be imported separately.

### Installation

uiconfig.js has a core package which contains types and decorators and separate packages for each theme.

#### Core package

For javascript/html files and js libraries there is no need to install the uiconfig.js package, simply import the renderer package and use it.

For typescript projects, the package `uiconfig.js` can be installed/imported to use the decorators and types.

```bash
npm install uiconfig.js
```

The package has two builds:
- `dist/index.mjs` (`import`, `module`): ES module that imports its dependency `ts-browser-helpers`, so the bundler of the app keeps one copy of it.
- `dist/index.js` (`browser`): UMD bundle with `ts-browser-helpers` included, for a `<script>` tag (global `uiconfig.js`, read as `window.uiconfig.js`).
- `dist/index.cjs` (`main`, `require`): the same bundle as CommonJS, for `require()`.

The UMD and CommonJS builds are legacy and will be removed in the next major version.

#### Renderer packages

For both javascript/typescript, renderer packages can be installed separately in the webapp where the UI is to be rendered.

```bash
npm install uiconfig-tweakpane
# or
npm install uiconfig-blueprint
```

It can also be added with a CDN link with [unpkg](https://unpkg.com/) or [jsdelivr](https://www.jsdelivr.com/).

```html
<script src="https://unpkg.com/uiconfig-tweakpane"></script>
<!--or-->
<script src="https://cdn.jsdelivr.net/npm/uiconfig-tweakpane"></script>

<!--Then the UI can be accessed with the global window['uiconfig-tweakpane'] (bpui for uiconfig-blueprint)  -->
<script>
    const config = {
        type: "button",
        label: "click me",
        onClick: () => {
            console.log("clicked");
        },
    }

    const ui = new window['uiconfig-tweakpane'].UI() // use new bpui.UI() for blueprint
    ui.appendChild(config)
</script>
```


### Defining the UI specification

The UI spec defines the properties to bind and the components to use for each property. The UI spec can be defined in the data object or class itself or it can be defined in a separate file or generated at runtime from JSON or any other format.

Here is a simple example of defining a `Person` data model with `name`, `age` and `city` properties, and creating its UI spec. We are defining it such that an input box is created for `name`, a slider for `age` and a dropdown for `city`.

#### Javascript/Typescript objects

<details><summary><code>javascript</code></summary>

```javascript
const data = {
    name: "John",
    age: 30,
    city: "New York",
};
data.uiConfig = {
    type: "folder",
    label: "Person",
    children: [
        {
            type: "input",
            label: "Name",
            property: [data, "name"],
        },
        {
            type: "slider",
            label: "Age",
            bounds: [0, 150],
            stepSize: 1,
            property: [data, "age"],
        },
        {
            type: "dropdown",
            label: "City",
            property: [data, "city"],
            children: ["New York", "Paris", "London"].map((v) => ({label: v})),
        },
        {
            type: "button",
            label: "Reset",
            onClick: () => {
                data.name = "John";
                data.age = 30;
                data.city = "New York";
                // Update/Re-render the UI so that the changes are reflected
                data.uiConfig.uiRefresh(true);
            },
        }
    ],
};
```

</details>
<details><summary><code>typescript</code></summary>

```typescript
import {UiConfigContainer} from "uiconfig.js";
const data: UiConfigContainer = {
    name: "John",
    age: 30,
    city: "New York",
};
data.uiConfig = {
    type: "folder",
    label: "Person",
    children: [
        {
            type: "input",
            label: "Name",
            property: [data, "name"],
        },
        {
            type: "slider",
            label: "Age",
            bounds: [0, 150],
            stepSize: 1,
            property: [data, "age"],
        },
        {
            type: "dropdown",
            label: "City",
            property: [data, "city"],
            children: ["New York", "Paris", "London"].map((v) => ({label: v})),
        },
        {
            type: "button",
            label: "Reset",
            onClick: () => {
                data.name = "John";
                data.age = 30;
                data.city = "New York";
                // Update/Re-render the UI so that the changes are reflected
                data.uiConfig!.uiRefresh?.(true);
            },
        }
    ],
};
```

</details>

#### Javascript/Typescript classes

<details><summary><code>javascript</code></summary>

```javascript
class Person{
    constructor(){
        this.name = 'John';
        this.age = 30;
        this.city = 'New York';
    }
    uiConfig = {
        type: "folder",
        label: "Person",
        children: [
            {
                type: "input",
                label: "Name",
                property: [this, "name"],
            },
            {
                type: "slider",
                label: "Age",
                bounds: [0, 150],
                stepSize: 1,
                property: [this, "age"],
            },
            {
                type: "dropdown",
                label: "City",
                property: [this, "city"],
                children: ["New York", "Paris", "London"].map((v) => ({label: v})),
            },
            {
                type: "button",
                label: "Reset",
                onClick: () => {
                    this.name = "John";
                    this.age = 30;
                    this.city = "New York";
                    // Update/Re-render the UI so that the changes are reflected
                    this.uiConfig.uiRefresh(true);
                },
            }
        ],
    }
}
const data = new Person();
```

</details>
<details><summary><code>typescript</code></summary>

```typescript
import {UiConfigContainer, UiObjectConfig} from "uiconfig.js";
class Person implements IUiConfigContainer{
    name = "John"
    age = 30
    city = "New York"
    uiConfig: UiObjectConfig = {
        type: "folder",
        label: "Person",
        children: [
            {
                type: "input",
                label: "Name",
                property: [this, "name"],
            },
            {
                type: "slider",
                label: "Age",
                bounds: [0, 150],
                stepSize: 1,
                property: [this, "age"],
            },
            {
                type: "dropdown",
                label: "City",
                property: [this, "city"],
                children: ["New York", "Paris", "London"].map((v) => ({label: v})),
            },
            {
                type: "button",
                label: "Reset",
                onClick: () => {
                    this.name = "John";
                    this.age = 30;
                    this.city = "New York";
                    // Update/Re-render the UI so that the changes are reflected
                    this.uiConfig.uiRefresh?.(true);
                },
            }
        ],
    }
}
const data = new Person();
```

</details>
<details><summary><code>typescript decorators</code></summary>

```typescript
import {IUiConfigContainer, UiObjectConfig, uiContainer, uiInput, uiSlider, uiDropdown, uiButton} from "uiconfig.js";

@uiContainer("Person")
class Person implements IUiConfigContainer{
    uiConfig: UiObjectConfig

    @uiInput('Name')
    name = "John"

    @uiSlider('Age', [0, 150], 1)
    age = 30

    @uiDropdown('City', ['New York', 'Paris', 'London'].map((v) => ({label: v})))
    city = "New York"

    @uiButton('Reset')
    reset = ()=>{
        this.name = "John";
        this.age = 30;
        this.city = "New York";
        // Update/Re-render the UI so that the changes are reflected
        this.uiConfig.uiRefresh?.(true);
    }
}
const data = new Person();
```

Note: `experimentalDecorators` is required to be enabled in `tsconfig.json` for this to work.

</details>

### Creating a UI from uiconfig

Once the UI is defined, it can be rendered on the page using any of the UiConfig renderers.

```javascript
import {UI} from 'uiconfig-tweakpane' // or 'uiconfig-blueprint'
const renderer = new UI()
renderer.appendChild(data.uiConfig)
```

This will create a panel with a folder called `Person` containing the input fields for the properties of the data object. This will create an input box is created for `name`, a slider for `age` and a dropdown for `city`, inside the person folder.

Here `appendChild` function appends the UI generated from the config object to the main panel. Tweakpane Renderer only supports a single panel (the main panel), so all objects are appended to it.

### Structure of a UiConfig
A config object define a single UI component. It can be a folder, a button, a slider, a dropdown, etc. The config object can also contain other UiConfig object  as a list of child configs in `children`, which will be rendered inside the parent component in the way it supports it. The Configs can in this way be nested to create complex interfaces.

Note: The UiConfig is automatically generated when using the decorators in typescript.

The config object must follow this interface:

```typescript
export interface UiObjectConfig<T = any, TType extends UiObjectType = UiObjectType, TTarget = any> {
    /**
     * An optional uuid to identify this object. If not provided, one will be generated during first render.
     * This must be provided if a new UiObjectConfig object is generated each time the config is rendered.
     */
    uuid?: string,
    /**
     * The type of the object. This is used to determine the component to use.
     * Examples: 'button', 'slider', 'dropdown', 'folder', 'input' etc
     */
    type?: TType,
    /**
     * The label to use for the object. This is used as the title for folders, and as the label for inputs.
     * This can be a string or a function that returns a string.
     * If not provided, the label will be determined automatically, by the key of the property or sets to defaults
     */
    label?: ValOrFunc<string>,
    /**
     * Children of this object. This is used for folders and dropdowns.
     * This can be an array of UiObjectConfig objects, or an array of functions that returns an array of UiObjectConfig objects.
     */
    children?: (UiObjectConfig | Fof<ValOrArrOp<UiObjectConfig>>)[],

    /**
     * The property to bind to. This is used for inputs.
     * This can be an array of [target, key] or a function that returns an array of [target, key].
     * key can be a number for arrays, or a dot separated path for json objects.
     */
    property?: ValOrFunc<[TTarget, StringKeyOf<TTarget>|number]>,
    /**
     * Alias for property
     */
    binding?: ValOrFunc<[TTarget, StringKeyOf<TTarget>]>,
    /**
     * The value of the object. This is used for inputs, if property is not provided.
     */
    value?: T,
    /**
     * getValue function. This is used for inputs, if property, value is not specified.
     * This is called to get the value of the input on each render/update.
     * It is ignored if property or value is specified.
     */
    getValue?: () => T,
    /**
     * setValue function. This is used for inputs, if property, value is not specified.
     * This is called when the value of the input changes.
     * It is ignored if property or value is specified.
     * @param value - The value to set
     * @param args - other arguments like the config, renderer, etc. See source code for details.
     */
    setValue?: (value: T, ...args: ChangeArgs) => void,
    /**
     * Path of the binding inside the value. (dot separated json path)
     * In case of property it is appended to the property path.
     */
    path?: ValOrFunc<string>,
    /**
     * The Ui element will be hidden if this is true.
     * This can be a boolean or a function that returns a boolean.
     */
    /**
     * The Ui element will be hidden if this is true.
     * This can be a boolean or a function that returns a boolean.
     */
    hidden?: ValOrFunc<boolean>,
    /**
     * The Ui input will be disabled if this is true, i.e. the user will not be able to change the value.
     * This can be a boolean or a function that returns a boolean.
     */
    /**
     * The Ui input will be disabled if this is true, i.e. the user will not be able to change the value.
     * This can be a boolean or a function that returns a boolean.
     */
    disabled?: ValOrFunc<boolean>,
    /**
     * The Ui input will be read-only if this is true, i.e. the user will not be able to change the value.
     * This can be a boolean or a function that returns a boolean.
     * This can also be achieved by setting specifying a getValue function, but not a setValue function. Or by setting disabled to true.
     */
    readOnly?: ValOrFunc<boolean>,

    /**
     * tags can be added to the config object to be used for filtering, like rendering only objects with a certain tag.
     * This can be a string or an array of strings.
     */
    tags?: ValOrArr<string>,

    /**
     * onChange callbacks can be added to the config object to be called when the value of the object changes.
     * This can be a function or an array of functions.
     * When it's specified with a container(with children) object, it will be called when any of the children change, and the config of the child that's changed will be available in the arguments
     */
    onChange?: ValOrArrOp<((...args: ChangeArgs) => void)>;

    /**
     * A function to be called when the Ui element is clicked.
     * Only for buttons. This is an alias of config.value or config.property for buttons.
     * @param args
     */
    onClick?: (...args: any[]) => void; // for button-like types

    /**
     * bounds for the value of the object. This is used for numeric inputs like number and sliders.
     * This can be an array of [min, max] or a function that returns an array of [min, max].
     */
    bounds?: ValOrFunc<number[]>;
    /**
     * stepSize for specifying the min change in the value. This is used for numeric inputs like number and slider.
     * The value will be rounded to the nearest multiple of stepSize.
     * This can be a number or a function that returns a number.
     */
    stepSize?: ValOrFunc<number>;

    /**
     * Only for folders. The Ui element will be expanded if this is true.
     * This can be a boolean or a function that returns a boolean.
     * If this is not set to a function, config.expanded can be read to get the current state.
     */
    expanded?: ValOrFunc<boolean>,

    /**
     * Only for folders. The callback called when a folder is expanded or collapsed.
     * @param c
     */
    onExpand?: (c: UiObjectConfig) => void,

    /**
     * Only for elements with inline picker support
     * This can be a boolean or a function that returns a boolean.
     */
    inlinePicker?: ValOrFunc<boolean>,

    /**
     * Extra HTMLElements to be added to the UI element. This is used for customizing the UI.
     * This can be an array of HTMLElement or a function that returns an array of HTMLElement.
     */
    domChildren?: HTMLElement[] | (() => HTMLElement[]),

    /**
     * After initial rendering, config.uiRef will be set to the instance of the UI component that's created.
     * The type of this will depend on the type of the component and the base UI library used.
     * This can be used to access the UI component directly, for example to add event listeners. Note that the uiRef might change on render.
     */
    uiRef?: any
    /**
     * The type of the UI component that's referenced by config.uiRef. This is set during rendering and used to re-render the UI if config.type changes.
     */
    uiRefType?: UiObjectType
    /**
     * Refreshes the UI of this config in every renderer that draws it (each renderer adds a listener with
     * UiConfigMethods.AddRefreshListener). An app can also assign a function; it is called with the listeners.
     * @param deep - If true, the UI will be re-rendered recursively, otherwise only the current object will be re-rendered.
     * @param mode - The mode to re-render in. See TUiRefreshModes for details. Use when syncing with custom render loop
     * @param delay - The delay in ms to wait before re-rendering. This is useful if multiple changes are made in quick succession. If another refresh event is in the queue for the same object, it will be postponed by this amount. This is not exact for small values.
     */
    uiRefresh?: UiRefreshListener; // (deep?: boolean, mode?: TUiRefreshModes | 'immediate', delay?: number) => void, delay in ms
    /**
     * This is used to specify when to change the values and/or call the function(like onClick) or change events. Default is 'postFrame'
     */
    dispatchMode?: TUiRefreshModes | 'immediate';

    /**
     * @internal
     * Can be set by the parent, if this is a child object.
     */
    parentOnChange?: (...args: ChangeArgs) => void;

    /**
     * Individual components can support custom options. These can be added to the config object.
     */
    [id: string]: any
}
```

### Property/Value binding in Ui Object
For UiConfig which have an editable value (like input, slider, dropdown, etc), the value is bound to a property/field in an object. This is done using the `property` field in the config object. The value is an array of `[object, property]` which will be used to bind the value to the property of the object.

An Example:
```javascript
const state = {
    name: "John"
}
const config = {
    type: "input",
    label: "Name",
    property: [state, "name"],
}
renderer.appendUiConfig(config)
// Here state.name will be bound to the value of the input box, and any changes to the input box will be reflected in state.name
```

In case the property is not defined, the `value` field is used to store/read the state of the UI component. This is useful when the same object is used for data and for UI config.

```javascript
const config = {
    type: "input",
    label: "Name",
    value: "John",
}
renderer.appendUiConfig(config)
// Here the value of the input box will be "John", and any changes to the input box will not be reflected in config.value.
```

As an alternative the config can also define `getValue` and `setValue` functions instead of binding to a property.
```javascript
let name = "John";
const config = {
    type: "input",
    label: "Name",
    getValue: ()=>name,
    setValue: (v)=>{
        console.log("Setting value to", v);
        name = v;
    }
}
renderer.appendUiConfig(config);
// Here the value of the input box will be "John", and any changes to the input box will change the value of the variable name and log to the console.
```

### Refreshing the UI after a change from code

A renderer reads the values when it draws a config. After a change from code, call `uiRefresh` of the config:

```javascript
state.name = "Jane"
config.uiRefresh?.(true) // deep: also the children; optional mode ('postFrame' by default) and delay in ms
```

A config can be drawn by more than one renderer at a time (for example a Tweakpane panel and a form): `uiRefresh`
refreshes it in each of them. Each renderer adds its own listener when it draws the config, and removes it when it
disposes the config (`disposeUiConfig`); the other listeners stay.

- A renderer: `renderer.addRefreshListener(config)` (once per config; `UiConfigRendererBase` queues the refresh in
  the renderer, and a subclass can change that in `_createRefreshListener`), and `renderer.removeRefreshListener(config)`.
- Any other code: `const remove = UiConfigMethods.AddRefreshListener(config, (deep, mode, delay) => {...})`, and
  `remove()` (or `UiConfigMethods.RemoveRefreshListener(config, fn)`).
- Assigning a function still works, for example to forward the refreshes of a config to another:
  `config.uiRefresh = (...args) => parent.uiRefresh?.(...args)`. It is called with the listeners, and assigning
  `undefined` removes only that function.

The listeners are not enumerable properties of the config: JSON, a spread (`{...config}`) and `Object.assign` leave
them out.

## Tooltips

Where a renderer shows a tooltip (an icon-only button: its label; the ⋮ button of a folder header; a button of a
`uiconfig.js/dom` bar with a key), it calls a hook, so an app can draw every tooltip with its own library. The default,
`titleTooltip`, sets the native `title`. The accessible name stays the `aria-label`.

```javascript
import tippy from 'tippy.js'
import {UiConfigRendererBase} from 'uiconfig.js'

// every renderer (uiconfig-tweakpane, uiconfig-blueprint, uiconfig.js/dom)
UiConfigRendererBase.Tooltip = (element, text, {label, shortcut, needed}) => {
    const t = tippy(element, {content: text, onShow: () => needed() ? undefined : false})
    return () => t.destroy() // removes it: the renderer calls it before a new text, and when the element goes
}
```

Set it on a renderer class for the renderers of that class only (`UiConfigRendererTweakpane.Tooltip = ...`), or on one
renderer with `renderer.tooltip = hook` (`false`: no tooltips). Set it before the configs are drawn. A renderer of
your own calls `this.setTooltip(element, text)` (and with no text to remove it); see `UiTooltipHook`.

`UiConfigRendererBase.Tooltip` is a static of one copy of uiconfig.js. The UMD bundle of a renderer carries its own
copy, so with a UMD bundle set the hook on the renderer's class (`UiConfigRendererTweakpane.Tooltip = ...`) or on the
renderer.

## A form with plain DOM: `uiconfig.js/dom`

`uiconfig.js/dom` draws configs with plain DOM, with no UI library: `UiConfigForm`, a small form (a row per field), a
toolbar (`layout: 'bar'`) or a stack of buttons (`layout: 'stack'`), for a popup, a card or a toolbar where a Tweakpane
or Blueprint panel is too large. It works next to another renderer on the same configs: one `config.uiRefresh()`
refreshes both.

```javascript
import {UiConfigForm} from 'uiconfig.js/dom'

const form = new UiConfigForm([config], {layout: 'bar', undoManager})
document.body.appendChild(form.element)
```

An ES module (`dist/dom.mjs`, about 12 KB gzip after an app's minifier, with its stylesheet and icons); it is not in the
UMD and CommonJS bundles. Options, refresh, tooltips (a hook, the native `title` by default), theming and icons:
[DOM.md](./DOM.md).

## Number inputs: `uiconfig.js/number`

The number, slider and vector fields of `uiconfig.js/dom`, uiconfig-tweakpane and uiconfig-panel share these:

- A typed value can be an expression: `2*pi`, `sqrt(2)/2`, `2^10`, `2k`, and units of the field's type: `2.5cm` or
  `1m 20cm` in a distance field, `45deg` in an angle field. It is parsed with [jsep](https://github.com/EricSmekens/jsep)
  and only numbers, the constants and the functions in `NumberExpression` are reachable. Replace
  `NumberExpression.Evaluate` to use another evaluator (for example mathjs) in every renderer.
- Drag the label (or the knob, or the X/Y/Z of a vector) to change the value without stopping at the edge of the window:
  the pointer is locked and a cursor wraps around. It moves one `stepSize` per 10 pixels. Shift moves 10x and Alt 0.1x,
  and Escape restores the value. A drag is one undo step.
- `unit` (and `unitType`) on a config is the unit that the property stores, like `'m'` or `'rad'`. The field shows the
  value in the unit that the person picks for that type, in a select after the field. Every distance field then shows
  centimetres, for example, and the pick is kept in `localStorage`. `bounds` and `stepSize` stay in the unit of the
  property.

```javascript
{type: 'number', label: 'Height', property: [box, 'height'], unit: 'm', bounds: [0, 10]}
{type: 'vec3', label: 'Rotation', property: [mesh, 'rotation'], unit: 'rad'}
```

```javascript
import {NumberExpression, NumberUnitPreferences, numberUnits} from 'uiconfig.js/number'

NumberExpression.Functions.smoothstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
numberUnits.distance.um = {name: 'Micrometers', symbol: 'µm', toBase: v => v * 1e-6, fromBase: v => v / 1e-6}
NumberUnitPreferences.Set('distance', 'cm') // what the person would pick
```

An ES module (`dist/number.mjs`, with jsep as a dependency); it is not in the UMD and CommonJS bundles of the core.

## An agent renderer: `uiconfig.js/agent`

`UiConfigRendererAgent` is a renderer for an AI agent (Claude, for example). It draws nothing; the agent reads and
changes the settings with its helpers, from a script, as a person does in a panel: change handlers run, the undo
manager records each change, and a value outside a setting's bounds is kept at the nearest one, as a field keeps a typed
value. Give it the undo manager of the app's panel, and the person and the agent share one
history.

```ts
import {UiConfigRendererAgent} from 'uiconfig.js/agent'

const agent = new UiConfigRendererAgent(undoManager)
agent.appendChild(material.uiConfig)

agent.outline('', 2)            // physical-material/rough-metal/roughness · roughness: 0.4 (slider, 0…1) ...
agent.find('rough')             // the settings whose label or path has the words
await agent.set({'physical-material/rough-metal/roughness': 0.1, 'physical-material/color': '#ffd700'})
agent.history()                 // #0 physical-material/rough-metal/roughness: 0.4 → 0.1 (by agent) ...
await agent.undo()
agent.changes()                 // what the person changed since the agent's last turn (seen())
agent.help()                    // every helper, from agentHelperDocs
```

An app adds its own helpers, and gives the agent tools in MCP's shape (for an MCP server, or the tools of an MCP App's
page). Scripts are off by default (`codeMode`): the agent then calls one helper at a time. Turn them on where an agent
may run any code in the app:

```ts
agent.addHelper({name: 'render', signature: 'render(size = 1024): image', description: 'A render of the view, as an image.'},
    async(size = 1024) => ({type: 'image', data: await renderBase64(size), mimeType: 'image/jpeg'}))
agent.codeMode = true                    // ui_script: JavaScript with h (the helpers) and the scope
agent.scope = {viewer}
agent.tools()                            // [{name: 'ui_script', description, inputSchema}] (ui_call without codeMode)
await agent.callTool('ui_script', {code: `await h.set('physical-material/color', '#ffd700'); return h.render()`})
// {content: [{type: 'text', text: ...what changed since the last call}, {type: 'image', data, mimeType}]}
```

With `approveScript`, each script waits for the person (Run, Refuse with a note, or Run as edited), and the settings a
script changes through the helpers are one undo step. An app helper that records its own undo step records it with
`agent.recordStep({label, undo, redo})`, so it is the agent's and in the script's step; a person's edit in a panel while a
script waits stays the person's own step, between the parts of the script, and the result of the call tells the agent
about it. Scripts and tool calls run one at a time, in the order they came. To give any agent a link to the app, `agentSocketTools(agent)`
makes the tools for [agent-socket](https://github.com/blitzdotdev/agent-socket)'s SDK:

```ts
import {connect} from '@agent-socket/sdk'
import {agentSocketTools} from 'uiconfig.js/agent'

let session
const {agentsMd, tools} = agentSocketTools(agent, {completeTask: (id, r) => session.completeTask(id, r)})
session = await connect({baseUrl: 'https://agentsocket.dev', appId: 'my-app', agentsMd, tools})
const link = await session.mintAgentToken({label: 'my-app'})   // paste link.url into the agent
```

Settings are addressed by paths of label slugs. The renderer keeps no copy of the tree: each call reads the live
configs. What it keeps is what the agent last saw, so `changes()` can report what changed since: refreshes and undo
steps tell which settings may have changed, and only those the agent saw (or that an undo step records) are reported.

## Integration with three.js

If supported in the renderer(like in tweakpane) the three.js objects will work out of the box for Color and Vector2,
Vector3, Vector4 types.
See [uiconfig-tweakpane](https://github.com/repalash/uiconfig.js/tree/master/packages/uiconfig-tweakpane)

For viewing textures and images check the implementation in [threepipe](https://threepipe.org) under[@threepipe/plugin-tweakpane](https://github.com/repalash/threepipe/tree/main/plugins/tweakpane/src/TweakpaneUiPlugin.ts)

## Examples

The examples are pages of the website: https://repalash.com/uiconfig.js/examples/. Each one shows a live panel, in Tweakpane or Blueprint, and the code that makes it. Their sources are in [website/src/examples](https://github.com/repalash/uiconfig.js/tree/master/website/src/examples) (one file per example, listed in `registry.js`); [website/README.md](https://github.com/repalash/uiconfig.js/blob/master/website/README.md) explains how to run the website locally.

## Changelog

See - [CHANGELOG.md](./CHANGELOG.md)
