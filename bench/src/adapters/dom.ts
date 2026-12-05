import {UiConfigForm} from 'uiconfig.js/dom'
import type {Adapter} from './index'
export const mount: Adapter = (container, config) => {
    const form = new UiConfigForm([config])
    container.appendChild(form.element)
    return {dispose: () => { form.dispose(); form.element.remove() }}
}
