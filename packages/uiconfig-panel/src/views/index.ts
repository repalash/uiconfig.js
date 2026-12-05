import type {ViewFactory} from '../types'
import {folderView, tabsView} from './containers'
import {
    buttonView,
    checkboxView,
    colorView,
    dropdownView,
    imageView,
    inputView,
    monitorView,
    numberView,
    separatorView,
    sliderView,
    textareaView,
    vecView,
} from './fields'

export * from './containers'
export * from './fields'
export {isColorLike, isVectorLike, labelOf, hasTag} from './util'

/** The types that every {@link UiConfigPanel} draws (see `UiConfigPanel.Types`) */
export const builtinTypes: Record<string, ViewFactory> = {
    folder: folderView,
    panel: folderView,
    tabs: tabsView,
    input: inputView,
    textarea: textareaView,
    number: numberView,
    slider: sliderView,
    checkbox: checkboxView,
    toggle: checkboxView,
    dropdown: dropdownView,
    color: colorView,
    vec: vecView,
    vec2: vecView,
    vec3: vecView,
    vec4: vecView,
    button: buttonView,
    monitor: monitorView,
    separator: separatorView,
    image: imageView,
}
