import {UiConfigPanel} from 'uiconfig-panel'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const panel = new UiConfigPanel({container})
    panel.appendChild(config)
    return {dispose: () => panel.dispose()}
}
