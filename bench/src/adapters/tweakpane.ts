import {UiConfigRendererTweakpane} from 'uiconfig-tweakpane'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const ui = new UiConfigRendererTweakpane(container, {expanded: true}, false)
    ui.appendChild(config)
    return {dispose: () => ui.unmount()}
}
