import {RendererShadCn} from '@/lib/ui-components'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const ui = new RendererShadCn()
    ui.render(config, container)
    return {dispose: () => { ui.unmount(); container.innerHTML = '' }}
}
