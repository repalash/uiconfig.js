// The same inspector config in Tweakpane (threepipe's clean theme) and in uiconfig-panel, light and dark, for screenshots
// (npm run screenshots -w uiconfig-bench). Each column gets its own config and data: Tweakpane keeps state on the configs.
import {Color, Vector2, Vector3, Vector4} from 'three'
import {UiConfigRendererTweakpane} from 'uiconfig-tweakpane'
import {UiConfigPanel} from 'uiconfig-panel'
import type {UiObjectConfig} from 'uiconfig.js'
import './tpTheme.css'
;(window as any).THREE = {Color, Vector2, Vector3, Vector4} // uiconfig-tweakpane reads it for colours and vectors

function inspector(): UiObjectConfig[] {
    const o = {name: 'Helmet', visible: true, castShadow: false, position: new Vector3(0, 1.25, -0.5), rotation: new Vector3(0, 45, 0), scale: 1}
    const m = {color: new Color(0x4d7cff), roughness: 0.35, metalness: 1, side: 0, opacity: 1, transparent: false, alphaTest: 0.5, depthWrite: true, emissive: new Color(0x000000)}
    const l = {intensity: 2.5, color: new Color(0xfff2e0)}
    const action = () => undefined
    return [
        {type: 'folder', label: 'Object', expanded: true, children: [
            {type: 'input', label: 'Name', property: [o, 'name']},
            {type: 'checkbox', label: 'Visible', property: [o, 'visible']},
            {type: 'checkbox', label: 'Cast Shadow', property: [o, 'castShadow']},
            {type: 'vec3', label: 'Position', property: [o, 'position']},
            {type: 'vec3', label: 'Rotation', property: [o, 'rotation']},
            {type: 'slider', label: 'Scale', bounds: [0, 5], stepSize: 0.01, property: [o, 'scale']},
            {type: 'button', label: 'Duplicate', tags: ['context-menu'], value: action},
            {type: 'button', label: 'Delete', tags: ['context-menu'], value: action},
            {type: 'button', label: 'Center Geometry', tags: ['context-menu', 'inline'], value: action},
        ]},
        {type: 'folder', label: 'Material', expanded: true, children: [
            {type: 'color', label: 'Color', property: [m, 'color']},
            {type: 'slider', label: 'Roughness', bounds: [0, 1], stepSize: 0.01, property: [m, 'roughness']},
            {type: 'slider', label: 'Metalness', bounds: [0, 1], stepSize: 0.01, property: [m, 'metalness']},
            {type: 'dropdown', label: 'Side', property: [m, 'side'], children: [{label: 'Front', value: 0}, {label: 'Back', value: 1}, {label: 'Double', value: 2}]},
            {type: 'number', label: 'Opacity', bounds: [0, 1], stepSize: 0.01, property: [m, 'opacity']},
            {type: 'checkbox', label: 'Transparent', property: [m, 'transparent']},
            {type: 'folder', label: 'Advanced', expanded: true, children: [
                {type: 'slider', label: 'Alpha Test', bounds: [0, 1], stepSize: 0.01, property: [m, 'alphaTest']},
                {type: 'checkbox', label: 'Depth Write', property: [m, 'depthWrite']},
                {type: 'color', label: 'Emissive', property: [m, 'emissive']},
            ]},
            {type: 'monitor', label: 'UUID', value: '3f2a-91c0-7d1e'},
        ]},
        {type: 'folder', label: 'Light', expanded: false, children: [
            {type: 'slider', label: 'Intensity', bounds: [0, 10], property: [l, 'intensity']},
            {type: 'color', label: 'Color', property: [l, 'color']},
        ]},
        {type: 'button', label: 'Reset Transform', value: action},
    ]
}

for (const theme of ['light', 'dark'] as const) {
    const tp = new UiConfigRendererTweakpane(document.getElementById('tp-' + theme)!, {expanded: true, title: 'Inspector'}, false)
    for (const c of inspector()) tp.appendChild(c)
    const panel = new UiConfigPanel({container: document.getElementById('ucp-' + theme)!, theme})
    panel.appendChild({type: 'panel', label: 'Inspector', children: inspector()})
}
;(window as any).screensReady = true
