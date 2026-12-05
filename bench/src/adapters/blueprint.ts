import {UiConfigRendererBlueprint} from 'uiconfig-blueprint'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const ui = new UiConfigRendererBlueprint(container, {}, false)
    ui.appendChild(config)
    return {dispose: () => ui.unmount()}
}
