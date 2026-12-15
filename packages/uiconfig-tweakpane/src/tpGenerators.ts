import {BladeApi, ButtonApi, FolderApi, InputBindingApi, MonitorBindingApi, TabApi} from 'tweakpane'
import {BladeController, TextView, View} from '@tweakpane/core'
import {tweakpaneChildIndex, tweakPaneMoveToParentIndex} from './tpUtils'
import {ChangeEvent, UiConfigMethods, UiObjectConfig} from 'uiconfig.js'
import {getOrCall, objectHasOwn, safeSetProperty} from 'ts-browser-helpers'
import {UiConfigRendererTweakpane} from './UiConfigRendererTweakpane'
import {isFolderMenuButton, updateFolderMenuButton} from './tpFolderMenu'
import {tpAddNumberFeatures, tpFieldUnit, tpFromShown, tpToShown, tpUnitKey} from './tpNumber'
import {stepDecimals} from 'uiconfig.js/number'

/** A number with 6 significant digits (628.319, 0.001), and all of its whole part (1234567) */
function significantText(v: number) {
    if (!Number.isFinite(v)) return String(v)
    return Math.abs(v) >= 1e6 ? v.toFixed(0) : String(+v.toPrecision(6))
}

export const tpFolderGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, _?: any) => {
    let folder = config.uiRef as FolderApi | undefined
    if (folder?.controller_.viewProps.get('disposed')) folder = undefined
    const lastExpanded = folder?.expanded
    if (!folder) {
        // console.log(`Adding ${config.label} to ${parent.title}`, parent)
        const folder1 = parent.addFolder({
            title: '',
        })
        folder = folder1
        folder.on('fold', _2 => {
            let expanded = folder1.expanded
            safeSetProperty(config, 'expanded', expanded, true)
            expanded = getOrCall(config.expanded) ?? expanded
            if (expanded !== folder1.expanded) folder1.expanded = expanded
            config.uiRefresh?.(expanded, 'postFrame')
            if (expanded) {
                config.onExpand?.(config)
            }
        })
    }

    if (!folder) return folder
    folder.expanded = getOrCall(config.expanded) ?? lastExpanded ?? false // todo;;

    const allChildren = plugin.methods.getChildren(config)
    // there will be an issue if a child is then added to the root pane in tweakpane
    const onChildChange = (ev: ChangeEvent, ...args: any[]) => plugin.methods.dispatchOnChangeSync(config, {...ev}, ...args)
    // the buttons for a menu (the context-menu tag) go to the ⋮ button of the header, not to the body
    const menuButtons = plugin.folderMenus ? allChildren.filter(isFolderMenuButton) : []
    const childObjects = menuButtons.length ? allChildren.filter(c => !menuButtons.includes(c)) : allChildren
    // console.log(childObjects)
    // if (childObjects) {
    // const children = childObjects?.map(value => value.uiRef) as BladeApi<BladeController<View>>[]
    let i = 0
    const newChildren = []
    for (const child of childObjects) { // todo check comparison with uiConfig.uuid
        child.parentOnChange = onChildChange
        UiConfigMethods.SetupPropertyForwarding(child, config)
        plugin.headerButtons.drop(child)

        let ui = child.uiRef as BladeApi<BladeController<View>> | undefined
        if (ui) {
            // check if all correct or set child.uiRef to undefined.

            // if (!tweakpaneCheckParent(ui, folder)) { // different parent
            // }
            if (ui.controller_.viewProps.get('disposed')) {
                plugin.disposeUiConfig(child, false)
            }
        }

        ui = child.uiRef
        if (!ui) {
            plugin.renderUiObject(child, folder)
            ui = child.uiRef
        } else {
            // this._refreshUiObject({uiConfig: child}, folder) // this is done in add, see flattenUiConfig
        }

        if (ui) {
            newChildren.push(ui)
            const moved = tweakPaneMoveToParentIndex(ui, folder, i++)
            if (moved) {
                // console.log('Moved child', child.label, 'to folder', config.label, 'index', i - 1)
                // child.uiRefresh?.('postFrame', false)
                // plugin._refreshUiObject({uiConfig: child}, folder)
                plugin.renderUiObject(child, folder) // its the same as refresh
            }
        }
    }
    for (const uichild of [...folder.children]) {

        if (!newChildren.includes(uichild as any)) {
            folder.remove(uichild)
            const child = (uichild as any).srcUiConfig as UiObjectConfig
            if (child) {
                uichild.dispose()
                // child.uiRef = undefined
                child.parentOnChange = undefined
                if (Array.isArray(child.property) &&
                    (child.property === config.property ||
                        child.property[0] === config &&
                        child.property[1] === 'value'
                    )
                ) delete child.property
            }
        }
    }
    // let ch = folder.children
    // while (ch.length > i) {
    //     const rm = ch[ch.length - 1]
    //     folder.remove(rm) // todo; remove listeners etc
    //     ch = folder.children
    //     const child = (rm as any).srcUiConfig as UiObjectConfig
    //     if (child) {
    //         rm.dispose()
    //         child.uiRef = undefined
    //         child.parentOnChange = undefined
    //         if (Array.isArray(child.property) &&
    //             (child.property === config.property ||
    //                 child.property[0] === config &&
    //                     child.property[1] === 'value'
    //             )
    //         ) delete child.property
    //         // todo: remove uiRef here?
    //     }
    //     // todo: do we need to do disposeUiConfig?
    // }

    folder.controller_.props.set('title', plugin.methods.getLabel(config))

    const container = folder.controller_.view.containerElement
    const domChildren = getOrCall(config.domChildren, [])
    if (domChildren?.length !== undefined) {
        const x: any = []
        // eslint-disable-next-line @typescript-eslint/prefer-for-of
        for (let j = 0; j < container.children.length; j++) {
            const child: any = container.children[j]
            if (!child.dataset?.tpCustomDOM) continue
            x.push(child)
        }
        for (const child of x) {
            container.removeChild(child)
        }
        for (const domChild of domChildren) {
            if (domChild.parentElement !== container) {
                container.appendChild(domChild)
                domChild.dataset.tpCustomDOM = 'true'
            }
            // check ordering maybe?
        }
        folder.controller_.foldable.cleanUpTransition()
    }

    // the menu buttons are not rendered: set up as renderUiObject does for the body controls, after the loop above
    plugin.headerButtons.setHeader(folder, config, menuButtons)
    updateFolderMenuButton(plugin, folder, menuButtons, config)
    return folder
}

export const tpButtonInputGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, _?: any) => {
    let input = config.uiRef as ButtonApi | undefined
    if (input?.controller_.viewProps.get('disposed')) input = undefined
    if (!input) {
        // Create button in parent and bind click to property
        input = parent.addButton({title: ''})
        input.on('click', async() => plugin.methods.clickButton(config))
    }
    if (input) {
        input.title = plugin.methods.getLabel(config) || 'click me'
        input.disabled = getOrCall(config.disabled) || getOrCall(config.readOnly) || false
    }
    return input
}

export const tpDropdownInputGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, params?: any) => {
    const children = plugin.methods.getChildren(config)
    const options = Object.fromEntries(children.map(value => {
        const label = plugin.methods.getLabel(value)
        return [label, value!.value ?? label]
    }))
    const i = tpInputGenerator(parent, config, plugin, {options, ...params ?? {}})
    return i
}

export const tpSliderInputGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, params?: any) => {
    const bounds = getOrCall(config.bounds)
    let max = (bounds?.length ?? 0) >= 2 ? bounds![1] : 1
    let min = (bounds?.length ?? 0) >= 1 ? bounds![0] : 0
    let step = getOrCall(config.stepSize) || undefined
    // in the unit the field shows
    const u = tpFieldUnit(config)
    if (u) {
        min = u.toShown(min)
        max = u.toShown(max)
        if (step) step = u.stepToShown(step)
    }
    return tpInputGenerator(parent, config, plugin, {min, max, step, ...params ?? {}})
}

export const tpTextAreaInputGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, params?: any) => {
    const lineCount = getOrCall(config.rows) || getOrCall(config.lineCount) || 4
    const placeholder = getOrCall(config.placeholder) || 'Type here...'
    return tpInputGenerator(parent, config, plugin, {view: 'textarea',
        lineCount: lineCount,
        rows: lineCount, // its called rows since tweakpane 4
        placeholder,
        ...params ?? {}})
}

export const tpSeparatorGenerator = (parent: FolderApi, config: UiObjectConfig, _plugin: UiConfigRendererTweakpane, _params?: any) => {
    let separator = config.uiRef
    if (separator?.controller_?.viewProps.get('disposed')) separator = undefined
    if (!separator) {
        separator = parent.addSeparator()
    }
    return separator
}

export const tpInputGenerator = (parent: FolderApi, config: UiObjectConfig, renderer: UiConfigRendererTweakpane, params?: any) => {
    params = params ?? {}
    const inputParams = {
        label: renderer.methods.getLabel(config),
        ...params,
    }

    let input = config.uiRef as InputBindingApi<any, any> | MonitorBindingApi<any> | undefined
    if (input?.controller_.viewProps.get('disposed')) input = undefined

    let proxy = config.__proxy
    if (!proxy) proxy = config.__proxy = {} // see tpColorInputGenerator
    // a number or a vector with a unit: the proxy holds the value in the unit that the field shows (proxy.value), and
    // the value of the property (proxy.unitRaw)
    const unit = !inputParams.view && !inputParams.options ? tpFieldUnit(config) : undefined
    if (!objectHasOwn(proxy, 'value_')) {
        if (unit) {
            const raw = renderer.methods.getValue(config, proxy.unitRaw || undefined)
            proxy.unitRaw = raw
            proxy.value = tpToShown(raw, unit, proxy.value && typeof proxy.value === 'object' && !proxy.value.isVector2 && !proxy.value.isVector3 && !proxy.value.isVector4 ? proxy.value : undefined)
        } else {
            proxy.unitRaw = undefined
            const n = renderer.methods.getValue(config, proxy.value || undefined)
            proxy.value = n
        }
    }
    // A read-only value is a monitor blade, an editable one an input blade, and Tweakpane cannot turn one into the
    // other: when readOnly (a value or a function) changes, the blade is made again at the same place in the parent.
    // Its dispose handler (renderUiObject) clears config.uiRef and removes the refresh listener of the renderer;
    // renderUiObject sets them for the new one.
    const monitor = !inputParams.view && !!getOrCall(config.readOnly)
    // the unit the field shows: another one makes the blade again (its step, format and bounds)
    const unitKey = unit ? tpUnitKey(config) : ''
    let index: number | undefined
    if (input && (config.__tpMonitor !== undefined && config.__tpMonitor !== monitor || (config.__tpUnitKey ?? '') !== unitKey)) {
        index = tweakpaneChildIndex(input, parent)
        parent.remove(input)
        input.dispose()
        input = undefined
    }
    if (!input) {
        // Create input in parent and bind to property
        let addParams = index === undefined ? inputParams : {...inputParams, index}
        // a number with a unit: the decimals of its step in the shown unit (Tweakpane takes them from the first value,
        // which has many after a conversion: 628.318530718 cm). Without a step, 6 significant digits, as its monitor: a
        // small value stays (1 m is 0.001 km, not 0.00)
        if (unit && !monitor && typeof proxy.value === 'number' && !addParams.format) {
            const step = getOrCall(config.stepSize)
            const decimals = step ? stepDecimals(unit.stepToShown(step)) : undefined
            addParams = {...addParams, format: (v: number) => decimals !== undefined ? v.toFixed(decimals) : significantText(v)}
        }
        try {
            if (monitor) {
                const [tar, key] = renderer.methods.getBinding(config)
                // a number with a unit: in the unit the field shows, with its symbol
                const monitorParams = unit && typeof proxy.value === 'number' && !addParams.format ?
                    {...addParams, format: (v: number) => String(+unit.toShown(v).toPrecision(6)) + (unit.symbol ? ' ' + unit.symbol : '')} : addParams
                input = tar ? parent.addMonitor(tar, key, monitorParams) : undefined
            } else {
                const live = {editing: false} // per blade: a blade made again (for example another view) starts clean
                input = parent.addInput(proxy, 'value', addParams).on('change', ev => {
                    if (proxy.listedOnChange === false) return // used in tpImageInputGenerator
                    if (live.editing) return // a liveUpdate edit ends in tpLiveTextInput, not on a refresh
                    // console.log(ev.last ?? true)
                    config.dispatchMode = 'immediate' // this is required so that the value is set before the next uiRefresh.
                    // with a unit: back in the unit of the property
                    const u = proxy.unitRaw !== undefined ? tpFieldUnit(config) : undefined
                    const value = proxy.value_ ?? (u ? tpFromShown(proxy.value, proxy.unitRaw, u) : proxy.value)
                    renderer.methods.setValue(config, value, {last: ev.last ?? true}, proxy.forceOnChange || false)
                })
                if (input && typeof proxy.value === 'string') tpLiveTextInput(input as InputBindingApi<any, any>, config, renderer, live)
                // a number or a vector: expressions, the drag of the knobs, the unit
                if (input && !inputParams.view && !inputParams.options && isNumeric(proxy.value)) tpAddNumberFeatures(input, config)
            }
            config.__tpMonitor = monitor
            config.__tpUnitKey = unitKey
            // drawn again when the person picks another unit for its type
            if (unitKey) renderer.unitConfigs.add(config)
        } catch (e: any) {
            if (e.message.startsWith('No matching controller for')) input = undefined
            else throw e
        }
    }

    if (input) {
        for (const [key, val] of Object.entries(inputParams)) {
            const cont = input.controller_
            const oVal = cont.props.value(key as any)
            if (oVal !== undefined) {
                if (oVal.rawValue !== val) input.controller_.props.set(key as any, val)
            } else {
                // todo: update??
                // const vCont: any = cont.valueController
                // oVal = vCont.props?.value?.(key as any)
                // if (oVal !== undefined && oVal.rawValue !== val) {
                //     console.log(key, val, oVal)
                //     vCont.props.set(key as any, val)
                // }
            }
        }
        // update min max value of slider manually because it has a separate controller.
        if (config.type === 'slider') {
            if (inputParams.min !== undefined) (input as any).controller_.valueController.sliderController.props.set(
                'minValue',
                inputParams.min,
            )
            if (inputParams.max !== undefined) (input as any).controller_.valueController.sliderController.props.set(
                'maxValue',
                inputParams.max,
            )
        }

        // placeholder for text input
        (input?.controller_.valueController.view as TextView<any>).inputElement?.setAttribute('placeholder', getOrCall(config.placeholder) ?? '')

        try {
            input.refresh()
        } catch (e) {
            console.warn(e)
        }

        const domChildren = getOrCall(config.domChildren, [])
        const container = input.controller_.view.element
        if (domChildren?.length !== undefined) {
            const x: any = []
            // eslint-disable-next-line @typescript-eslint/prefer-for-of
            for (let j = 0; j < container.children.length; j++) {
                const child: any = container.children[j]
                if (!child.dataset?.tpCustomDOM) continue
                x.push(child)
            }
            for (const child of x) {
                container.removeChild(child)
            }
            for (const domChild of domChildren) {
                if (domChild.parentElement !== container) {
                    container.appendChild(domChild)
                    domChild.dataset.tpCustomDOM = 'true'
                }
                // check ordering maybe?
            }
        }

    }
    // console.log('refresh', input)
    // console.log(ev)
    return input
}

/**
 * Tweakpane sets the value of a text input on Enter or blur. With `config.liveUpdate`, the value is also set on each
 * keystroke, with `last: false`, and once more with `last: true` on Enter or blur, so the undo manager merges the
 * keystrokes and the commit into one step. While such an edit runs, the binding's change events are ignored: a panel
 * refresh in between (for example from an onChange that calls uiRefresh) makes Tweakpane read the typed value and
 * emit a change with `last: true`, and then Enter emits nothing, because Tweakpane's value already equals the text.
 */
const tpLiveTextInput = (input: InputBindingApi<any, any>, config: UiObjectConfig, renderer: UiConfigRendererTweakpane, live: {editing: boolean}) => {
    const element = (input.controller_.valueController.view as TextView<any>).inputElement as HTMLInputElement | undefined
    if (!element || element.tagName !== 'INPUT') return
    element.addEventListener('input', () => {
        if (!getOrCall(config.liveUpdate)) return
        const proxy = config.__proxy
        if (!proxy || typeof proxy.value !== 'string') return
        live.editing = true
        proxy.value = element.value
        config.dispatchMode = 'immediate'
        renderer.methods.setValue(config, element.value, {last: false}, proxy.forceOnChange || false)
    })
    const finish = () => {
        const proxy = config.__proxy
        if (!live.editing || !proxy) return
        live.editing = false
        proxy.value = element.value
        config.dispatchMode = 'immediate'
        renderer.methods.setValue(config, element.value, {last: true}, proxy.forceOnChange || false)
    }
    // The native change event fires on Enter and on blur after the text changed, after Tweakpane's own listener.
    element.addEventListener('change', finish)
    // An edit that ends on the starting text fires no change event; blur ends it (a no-op after change)
    element.addEventListener('blur', finish)
}

/** A number, or a vector of numbers (x and y at least) */
function isNumeric(v: any) {
    return typeof v === 'number' || !!v && typeof v === 'object' && typeof v.x === 'number' && typeof v.y === 'number'
}

export const tpVecInputGenerator = (parent: FolderApi, config: UiObjectConfig, renderer: UiConfigRendererTweakpane, params?: any) => {
    if (!config.__proxy) config.__proxy = {}
    config.__proxy.forceOnChange = false

    // todo handle array type of values instead of {x,y,z,w}

    const bounds = getOrCall(config.bounds)
    if (!bounds || bounds.length < 1)
        return tpInputGenerator(parent, config, renderer, {...params ?? {}})

    // todo: bounds are not working properly
    let max = (bounds.length ?? 0) >= 2 ? bounds[1] : 1
    let min = (bounds.length ?? 0) >= 1 ? bounds[0] : 0
    let step = getOrCall(config.stepSize) ?? (max - min) / 100
    // in the unit the field shows
    const u = tpFieldUnit(config)
    if (u) {
        min = u.toShown(min)
        max = u.toShown(max)
        step = u.stepToShown(step)
    }
    const p = {min, max, step}
    const pp: any = {x: p, y: p}
    if (config.type === 'vec3' || config.type === 'vec4') pp.z = p
    if (config.type === 'vec4') pp.w = p
    return tpInputGenerator(parent, config, renderer, {...pp, ...params ?? {}})
}

export const tpTabGenerator = (parent: FolderApi, config: UiObjectConfig, plugin: UiConfigRendererTweakpane, _?: any) => {
    let tabs = config.uiRef as TabApi | undefined
    if (tabs?.controller_.viewProps.get('disposed')) tabs = undefined

    const childObjects = plugin.methods.getChildren(config)

    if (!tabs) {
        // Create pages configuration based on children (folders)
        const pages = childObjects.map((child, i) => ({
            title: plugin.methods.getLabel(child) || `Tab ${i + 1}`,
        }))

        tabs = parent.addTab({pages})
    }

    if (!tabs) return tabs

    // Always render/re-render each folder's children into their respective tab pages
    childObjects.forEach((folderConfig, index) => {
        const tabPage = tabs.pages[index]
        if (!tabPage) return

        // Set up parent change handler for the folder
        folderConfig.parentOnChange = (ev: ChangeEvent, ...args) => {
            plugin.methods.dispatchOnChangeSync(config, {...ev}, ...args)
        }

        // Set up property forwarding for the folder config from the parent tab config
        UiConfigMethods.SetupPropertyForwarding(folderConfig, config)

        // Get the children of this folder
        const folderChildren = plugin.methods.getChildren(folderConfig)

        // Clear existing children in the tab page first
        while (tabPage.children.length > 0) {
            const child = tabPage.children[0]
            tabPage.remove(child)
            child.dispose() // its dispose handlers run, as for the children that a folder removes
        }

        // Render each child of the folder into the tab page
        for (const child of folderChildren) {
            child.parentOnChange = (ev: ChangeEvent, ...args) => {
                plugin.methods.dispatchOnChangeSync(folderConfig, {...ev}, ...args)
            }

            UiConfigMethods.SetupPropertyForwarding(child, folderConfig)

            // todo this recreates the complete ui, ideally there should be a proper refresh logic for children.

            // Force clear uiRef to ensure fresh rendering during re-render
            child.uiRef = undefined
            child.uiRefType = undefined

            // Render the child into the tab page
            plugin.renderUiObject(child, tabPage)
        }
    })

    // Update tab titles based on folder labels (in case they changed)
    childObjects.forEach((folderConfig, index) => {
        const tabPage = tabs.pages[index]
        if (tabPage) {
            tabPage.title = plugin.methods.getLabel(folderConfig) || `Tab ${index + 1}`
        }
    })

    return tabs
}
