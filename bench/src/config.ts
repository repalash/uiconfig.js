import {Color, Vector2, Vector3, Vector4} from 'three'
;(window as any).THREE = {Color, Vector2, Vector3, Vector4}

/** One "object" of a 3D editor: a transform + material-like settings */
export interface BenchObject {
    name: string; visible: boolean; intensity: number; roughness: number; count: number
    mode: string; color: Color; position: Vector3; rotation: Vector3; label: string
}
const MODES = ['None', 'Linear', 'Reinhard', 'Cineon', 'ACES', 'AgX', 'Neutral', 'Custom']

export function makeData(n: number): BenchObject[] {
    const out: BenchObject[] = []
    for (let i = 0; i < n; i++) out.push({
        name: 'Object ' + i, visible: true, intensity: 1, roughness: 0.5, count: 4,
        mode: MODES[i % MODES.length], color: new Color(0xff8800), position: new Vector3(i, 0, 0),
        rotation: new Vector3(), label: 'label ' + i,
    })
    return out
}

/** 12 controls per folder (11 bound + a button), close to a threepipe material/object panel */
export function makeConfig(data: BenchObject[], expanded = true): any {
    return {
        type: 'folder', label: 'Scene', uuid: 'root', expanded: true,
        children: data.map((o, i) => ({
            type: 'folder', uuid: 'f' + i, label: () => o.name, expanded,
            children: [
                {type: 'checkbox', label: 'Visible', uuid: i + 'v', property: [o, 'visible']},
                {type: 'input', label: 'Name', uuid: i + 'n', property: [o, 'name']},
                {type: 'input', label: 'Label', uuid: i + 'l', property: [o, 'label']},
                {type: 'slider', label: 'Intensity', uuid: i + 'i', bounds: [0, 10], stepSize: 0.01, property: [o, 'intensity']},
                {type: 'slider', label: 'Roughness', uuid: i + 'r', bounds: [0, 1], stepSize: 0.01, property: [o, 'roughness']},
                {type: 'number', label: 'Count', uuid: i + 'c', stepSize: 1, property: [o, 'count']},
                {type: 'dropdown', label: 'Mode', uuid: i + 'm', property: [o, 'mode'], children: MODES.map(label => ({label}))},
                {type: 'color', label: 'Color', uuid: i + 'col', property: [o, 'color']},
                {type: 'vec3', label: 'Position', uuid: i + 'p', property: [o, 'position']},
                {type: 'vec3', label: 'Rotation', uuid: i + 'rot', property: [o, 'rotation']},
                {type: 'monitor', label: 'Info', uuid: i + 'mon', property: [o, 'label']},
                {type: 'button', label: 'Reset', uuid: i + 'b', value: () => { o.intensity = 1 }},
            ],
        })),
    }
}

/** What an animation / 3D-scene change does to one object each frame */
export function animate(o: BenchObject, t: number) {
    o.intensity = 5 + 5 * Math.sin(t)
    o.roughness = 0.5 + 0.5 * Math.cos(t)
    o.position.set(Math.sin(t) * 10, Math.cos(t) * 10, t % 7)
    o.rotation.set(t % 3, 0, (t * 2) % 3)
    o.color.setHSL((t * 0.1) % 1, 0.8, 0.5)
    o.label = 'frame ' + Math.floor(t * 60)
}
