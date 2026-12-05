// Baseline: React 18, each control subscribes to its own view store (useSyncExternalStore): a refresh re-renders only
// the controls whose value changed, not the panel. No state on the config.
import React, {useEffect, useMemo, useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import type {UiObjectConfig} from 'uiconfig.js'
import {BaselineRenderer, boundsOf, css, kindOf, optionsOf, sameSnap, Snap, View} from './core'

export class Store implements View {
    snap: {label: string, value: Snap}
    private _subs = new Set<() => void>()
    constructor(public config: UiObjectConfig, private _r: BaselineRenderer) { this.snap = this._read() }
    private _read() { return {label: this._r.label(this.config), value: this._r.read(this.config)} }
    refresh() {
        const n = this._read()
        if (n.label === this.snap.label && sameSnap(n.value, this.snap.value)) return
        this.snap = n
        for (const f of this._subs) f()
    }
    subscribe = (f: () => void) => { this._subs.add(f); return () => { this._subs.delete(f) } }
    get = () => this.snap
}

function Item({c, r}: {c: UiObjectConfig, r: BaselineRenderer}) {
    const store = useMemo(() => new Store(c, r), [c, r])
    useEffect(() => { r.register(store); return () => r.unregister(store) }, [store, r])
    const {label, value: v} = useSyncExternalStore(store.subscribe, store.get)
    const kind = kindOf(c)
    if (kind === 'folder') return <details open={c.expanded !== false}><summary>{label}</summary>
        {r.children(c).map((ch, i) => <Item key={ch.uuid ?? i} c={ch} r={r}/>)}</details>
    if (kind === 'button') return <div className="row"><button onClick={() => r.click(c)}>{label}</button></div>
    const num = kind === 'range' || kind === 'number'
    const [min, max] = boundsOf(c)
    let control: React.ReactNode
    if (kind === 'vec') control = (v as number[]).map((x, i) => <input key={i} type="number" value={String(x)}
        onChange={e => { const a = [...(v as number[])]; a[i] = +e.target.value; r.write(c, kind, a) }}/>)
    else if (kind === 'select') control = <select value={String(v)} onChange={e => r.write(c, kind, e.target.value)}>
        {optionsOf(c).map(o => <option key={o} value={o}>{o}</option>)}</select>
    else if (kind === 'monitor') control = <span>{String(v)}</span>
    else if (kind === 'checkbox') control = <input type="checkbox" checked={!!v} onChange={e => r.write(c, kind, e.target.checked)}/>
    else control = <input type={kind === 'range' ? 'range' : kind === 'number' ? 'number' : kind === 'color' ? 'color' : 'text'}
        min={min} max={max} step={c.stepSize ?? 'any'} value={String(v)}
        onChange={e => r.write(c, kind, num ? +e.target.value : e.target.value)}/>
    return <div className="row"><label>{label}</label><div className="v">{control}</div></div>
}

export function mountReactStore(container: HTMLElement, config: UiObjectConfig) {
    const r = new BaselineRenderer()
    const root = document.createElement('div')
    root.className = 'ucb'
    container.appendChild(root)
    const reactRoot = createRoot(root)
    reactRoot.render(<><style>{css}</style><Item c={config} r={r}/></>)
    return {dispose() { reactRoot.unmount(); r.dispose(); root.remove() }}
}
