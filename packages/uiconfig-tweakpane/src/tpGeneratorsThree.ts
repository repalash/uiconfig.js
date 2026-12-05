import {FolderApi} from 'tweakpane'
import {UiObjectConfig} from 'uiconfig.js'
import {getOrCall} from 'ts-browser-helpers'
import {UiConfigRendererTweakpane} from './UiConfigRendererTweakpane'
// eslint-disable-next-line @typescript-eslint/naming-convention
import type * as THREE_1 from 'three'
import {tpInputGenerator} from './tpGenerators'

export type THREE = Pick<typeof THREE_1, 'Color' | 'Vector2' | 'Vector3' | 'Vector4'>

/**
 * The value that a color blade binds to (`config.__proxy`): Tweakpane reads and writes a hex number in `value`, and the
 * proxy keeps the bound value in `value_`, in its own type (a three.js `Color`, a number or a CSS string).
 *
 * A class with the accessors on its prototype, not `Object.defineProperty` on each proxy with closures: V8 keeps the
 * first accessor pair that is defined on an object shape in that shape, and that closure held the renderer, so the
 * whole pane of the first color blade stayed in memory after `unmount`.
 */
class TpColorProxy {
    forceOnChange = false
    // the name that tpInputGenerator (objectHasOwn) and other generators read
    // eslint-disable-next-line @typescript-eslint/naming-convention
    value_: any = undefined
    private readonly _tempColor: THREE_1.Color

    constructor(private readonly _config: UiObjectConfig, private readonly _renderer: UiConfigRendererTweakpane, three: THREE) {
        this._tempColor = new three.Color()
    }

    get value(): number {
        // value_ is read from the config in tpColorInputGenerator, so that a ui refresh reads it
        const cc: any = this.value_
        return cc ? this._tempColor.set(cc).getHex(uiColorSpace) : 0
    }

    set value(v: number) {
        this.value_ = this._renderer.methods.getValue(this._config, this.value_ || undefined)
        const cc: any = this.value_
        const tempC = this._tempColor.setHex(v, uiColorSpace)
        if (cc?.isColor) (cc as THREE_1.Color).copy(tempC)
        else if (typeof cc === 'number') this.value_ = tempC.getHex()
        else if (typeof cc === 'string') this.value_ = '#' + tempC.getHexString()
    }
}

const uiColorSpace = 'srgb'

export const tpColorInputGenerator = (parent: FolderApi, config: UiObjectConfig, renderer: UiConfigRendererTweakpane, params?: any) => {
    if (!renderer.THREE) {
        console.error('tpColorInputGenerator requires THREE to be set in the renderer')
        return
    }
    if (!config.__proxy) config.__proxy = new TpColorProxy(config, renderer, renderer.THREE)
    config.__proxy.value_ = renderer.methods.getValue(config, config.__proxy.value_ || undefined)
    // console.log(config.__proxy.value_)
    params = params ?? {}
    params.view = 'color'
    if (getOrCall(config.inlinePicker))
        params.picker = 'inline'
    return tpInputGenerator(parent, config, renderer, params)
}

