import {RendererSample} from 'uiconfig-react/src/lib/ui-components'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const ui = new RendererSample()
    ui.render(config, container)
    return {dispose: () => { ui.unmount(); container.innerHTML = '' }}
}
