// Baseline: Lit 3 web components, shadow DOM, one element per control and per folder
import {css as litCss, html, LitElement, nothing, unsafeCSS} from 'lit'
import type {UiObjectConfig} from 'uiconfig.js'
import {BaselineRenderer, boundsOf, css, kindOf, optionsOf, sameSnap, Snap, View} from './core'

const shared = unsafeCSS(css.replace(/\.ucb /g, ':host '))

class UcbItem extends LitElement implements View {
    static properties = {label: {state: true}, value: {state: true}}
    static styles = [litCss`:host{display:block}`, shared]
    declare config: UiObjectConfig
    declare r: BaselineRenderer
    declare label: string
    declare value: Snap
    connectedCallback() {
        super.connectedCallback()
        this.label = this.r.label(this.config); this.value = this.r.read(this.config)
        this.r.register(this)
    }
    disconnectedCallback() { super.disconnectedCallback(); this.r.unregister(this) }
    /** View: read the config and set the reactive state; Lit renders in a microtask */
    refresh() {
        this.label = this.r.label(this.config)
        const v = this.r.read(this.config)
        if (!sameSnap(v, this.value)) this.value = v
    }
    render() {
        const c = this.config, r = this.r, kind = kindOf(c), v = this.value
        if (kind === 'folder') return html`<details ?open=${c.expanded !== false}><summary>${this.label}</summary>
            ${r.children(c).map(ch => html`<ucb-item .config=${ch} .r=${r}></ucb-item>`)}</details>`
        if (kind === 'button') return html`<div class="row"><button @click=${() => r.click(c)}>${this.label}</button></div>`
        let control: unknown = nothing
        if (kind === 'vec') control = (v as number[]).map((x, i) => html`<input type="number" .value=${String(x)} @change=${(e: any) => {
            const a = [...(v as number[])]; a[i] = +e.target.value; r.write(c, kind, a) }}>`)
        else if (kind === 'select') control = html`<select .value=${String(v)} @change=${(e: any) => r.write(c, kind, e.target.value)}>${optionsOf(c).map(o => html`<option .value=${o}>${o}</option>`)}</select>`
        else if (kind === 'monitor') control = html`<span>${String(v)}</span>`
        else if (kind === 'checkbox') control = html`<input type="checkbox" .checked=${!!v} @change=${(e: any) => r.write(c, kind, e.target.checked)}>`
        else {
            const [min, max] = boundsOf(c), num = kind === 'range' || kind === 'number'
            control = html`<input type=${kind === 'range' ? 'range' : kind === 'number' ? 'number' : kind === 'color' ? 'color' : 'text'} min=${min} max=${max} step=${c.stepSize ?? 'any'}
                .value=${String(v)} @input=${(e: any) => r.write(c, kind, num ? +e.target.value : e.target.value, false)} @change=${(e: any) => r.write(c, kind, num ? +e.target.value : e.target.value)}>`
        }
        return html`<div class="row"><label>${this.label}</label><div class="v">${control}</div></div>`
    }
}
customElements.define('ucb-item', UcbItem)

export function mountLit(container: HTMLElement, config: UiObjectConfig) {
    const r = new BaselineRenderer()
    const root = document.createElement('div')
    root.className = 'ucb'
    const item = document.createElement('ucb-item') as UcbItem
    item.config = config; item.r = r
    root.appendChild(item); container.appendChild(root)
    return {dispose() { root.remove(); r.dispose() }}
}
