/** @jsxImportSource solid-js */
// Baseline: Solid 1.9 (compiled JSX), one signal per control
import {createSignal, For, onCleanup, Show} from 'solid-js'
import {render} from 'solid-js/web'
import type {UiObjectConfig} from 'uiconfig.js'
import {BaselineRenderer, boundsOf, css, kindOf, optionsOf, sameSnap, Snap} from '../core'

function Item(props: {c: UiObjectConfig, r: BaselineRenderer}) {
    const {c, r} = props
    const kind = kindOf(c)
    const [label, setLabel] = createSignal(r.label(c))
    const [value, setValue] = createSignal<Snap>(r.read(c, kind), {equals: sameSnap})
    const view = {config: c, refresh() { setLabel(r.label(c)); setValue(r.read(c, kind)) }}
    r.register(view); onCleanup(() => r.unregister(view))
    if (kind === 'folder') return <details open={c.expanded !== false}><summary>{label()}</summary>
        <For each={r.children(c)}>{ch => <Item c={ch} r={r}/>}</For></details>
    if (kind === 'button') return <div class="row"><button onClick={() => r.click(c)}>{label()}</button></div>
    const num = kind === 'range' || kind === 'number'
    const [min, max] = boundsOf(c)
    return <div class="row"><label>{label()}</label><div class="v">
        <Show when={kind === 'vec'}>
            <For each={value() as number[]}>{(_, i) => <input type="number" value={String((value() as number[])[i()])}
                onChange={e => { const a = [...(value() as number[])]; a[i()] = +e.currentTarget.value; r.write(c, kind, a) }}/>}</For>
        </Show>
        <Show when={kind === 'select'}>
            <select value={String(value())} onChange={e => r.write(c, kind, e.currentTarget.value)}>
                <For each={optionsOf(c)}>{o => <option value={o}>{o}</option>}</For></select>
        </Show>
        <Show when={kind === 'monitor'}><span>{String(value())}</span></Show>
        <Show when={kind === 'checkbox'}><input type="checkbox" checked={!!value()} onChange={e => r.write(c, kind, e.currentTarget.checked)}/></Show>
        <Show when={['range', 'number', 'color', 'text'].includes(kind)}>
            <input type={kind === 'range' ? 'range' : kind === 'number' ? 'number' : kind === 'color' ? 'color' : 'text'} min={min} max={max} step={c.stepSize ?? 'any'}
                value={String(value())} onInput={e => r.write(c, kind, num ? +e.currentTarget.value : e.currentTarget.value, false)}
                onChange={e => r.write(c, kind, num ? +e.currentTarget.value : e.currentTarget.value)}/>
        </Show>
    </div></div>
}

export function mountSolid(container: HTMLElement, config: UiObjectConfig) {
    const r = new BaselineRenderer()
    const root = document.createElement('div')
    root.className = 'ucb'
    const style = document.createElement('style'); style.textContent = css; root.appendChild(style)
    container.appendChild(root)
    const dispose = render(() => <Item c={config} r={r}/>, root)
    return {dispose() { dispose(); r.dispose(); root.remove() }}
}
