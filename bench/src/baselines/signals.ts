// Baseline: plain DOM, one @preact/signals-core signal per control, effects write the DOM
import {effect, signal} from '@preact/signals-core'
import type {UiObjectConfig} from 'uiconfig.js'
import {BaselineRenderer, boundsOf, css, kindOf, optionsOf, sameSnap, Snap} from './core'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: Node[]) {
    const e = document.createElement(tag); Object.assign(e, props); for (const c of children) e.appendChild(c); return e
}

export function mountSignals(container: HTMLElement, config: UiObjectConfig) {
    const r = new BaselineRenderer()
    const cleanups: (() => void)[] = []
    const draw = (c: UiObjectConfig): HTMLElement => {
        const kind = kindOf(c)
        const label = signal(r.label(c))
        const value = signal<Snap>(r.read(c, kind))
        const view = {config: c, refresh() {
            label.value = r.label(c)
            const v = r.read(c, kind)
            if (!sameSnap(v, value.peek())) value.value = v
        }}
        r.register(view); cleanups.push(() => r.unregister(view))
        const fx = (f: () => void) => cleanups.push(effect(f))
        if (kind === 'folder') {
            const summary = el('summary'); fx(() => { summary.textContent = label.value })
            return el('details', {open: c.expanded !== false}, summary, ...r.children(c).map(draw))
        }
        if (kind === 'button') {
            const b = el('button'); fx(() => { b.textContent = label.value }); b.onclick = () => r.click(c)
            return el('div', {className: 'row'}, b)
        }
        const lab = el('label'); fx(() => { lab.textContent = label.value })
        const v = el('div', {className: 'v'})
        if (kind === 'vec') {
            const inputs = (value.peek() as number[]).map((_, i) => {
                const inp = el('input', {type: 'number'}); inp.onchange = () => r.write(c, kind, inputs.map(x => +x.value)); return inp
            })
            fx(() => { (value.value as number[]).forEach((x, i) => { inputs[i].value = String(x) }) })
            inputs.forEach(i => v.appendChild(i))
        } else if (kind === 'select') {
            const s = el('select', {}, ...optionsOf(c).map(o => el('option', {value: o, textContent: o})))
            s.onchange = () => r.write(c, kind, s.value); fx(() => { s.value = String(value.value) }); v.appendChild(s)
        } else if (kind === 'monitor') {
            const sp = el('span'); fx(() => { sp.textContent = String(value.value) }); v.appendChild(sp)
        } else {
            const [min, max] = boundsOf(c)
            const type = kind === 'checkbox' ? 'checkbox' : kind === 'range' ? 'range' : kind === 'number' ? 'number' : kind === 'color' ? 'color' : 'text'
            const inp = el('input', {type, min, max, step: c.stepSize ?? 'any'})
            if (kind === 'checkbox') { inp.onchange = () => r.write(c, kind, inp.checked); fx(() => { inp.checked = !!value.value }) }
            else { inp.oninput = () => r.write(c, kind, kind === 'range' || kind === 'number' ? +inp.value : inp.value, false); inp.onchange = () => r.write(c, kind, kind === 'range' || kind === 'number' ? +inp.value : inp.value); fx(() => { inp.value = String(value.value) }) }
            v.appendChild(inp)
        }
        return el('div', {className: 'row'}, lab, v)
    }
    const style = el('style', {textContent: css})
    const root = el('div', {className: 'ucb'}, style, draw(config))
    container.appendChild(root)
    return {dispose() { for (const f of cleanups.splice(0)) f(); r.dispose(); root.remove() }}
}
