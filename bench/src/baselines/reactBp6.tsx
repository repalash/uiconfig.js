// Spike: the React baseline (each control subscribes to its own store, reactStore.tsx) drawn with Blueprint 6
// components, to measure what Blueprint's components cost on a modern React core.
import React, {useEffect, useMemo, useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import {Button, Checkbox, FormGroup, HTMLSelect, InputGroup, NumericInput, Section, Slider, Tag} from '@blueprintjs/core-6'
// @ts-expect-error vite inline css
import bpCss from '@blueprintjs/core-6/lib/css/blueprint.css?inline'
import type {UiObjectConfig} from 'uiconfig.js'
import {BaselineRenderer, boundsOf, kindOf, optionsOf} from './core'
import {Store} from './reactStore'

function Item({c, r}: {c: UiObjectConfig, r: BaselineRenderer}) {
    const store = useMemo(() => new Store(c, r), [c, r])
    useEffect(() => { r.register(store); return () => r.unregister(store) }, [store, r])
    const {label, value: v} = useSyncExternalStore(store.subscribe, store.get)
    const kind = kindOf(c)
    if (kind === 'folder') return <Section compact collapsible collapseProps={{defaultIsOpen: c.expanded !== false}} title={label}>
        <div style={{padding: '4px 8px'}}>{r.children(c).map((ch, i) => <Item key={ch.uuid ?? i} c={ch} r={r}/>)}</div></Section>
    if (kind === 'button') return <Button small text={label} onClick={() => r.click(c)}/>
    const [min, max] = boundsOf(c)
    let control: React.ReactNode
    if (kind === 'vec') control = <div style={{display: 'flex', gap: 2}}>{(v as number[]).map((x, i) => <NumericInput key={i} small fill buttonPosition="none" value={x}
        onValueChange={n => { const a = [...(v as number[])]; a[i] = n; r.write(c, kind, a) }}/>)}</div>
    else if (kind === 'select') control = <HTMLSelect minimal value={String(v)} options={optionsOf(c)} onChange={e => r.write(c, kind, e.currentTarget.value)}/>
    else if (kind === 'monitor') control = <Tag minimal>{String(v)}</Tag>
    else if (kind === 'checkbox') control = <Checkbox checked={!!v} onChange={e => r.write(c, kind, e.currentTarget.checked)}/>
    else if (kind === 'range') control = <Slider min={min} max={max} stepSize={c.stepSize ?? 0.01} labelRenderer={false} value={v as number}
        onChange={n => r.write(c, kind, n, false)} onRelease={n => r.write(c, kind, n)}/>
    else if (kind === 'number') control = <NumericInput small fill value={v as number} stepSize={c.stepSize ?? 1} onValueChange={n => r.write(c, kind, n)}/>
    else control = <InputGroup small value={String(v)} type={kind === 'color' ? 'color' : 'text'} onChange={e => r.write(c, kind, e.target.value)}/>
    return <FormGroup inline label={label} style={{marginBottom: 2}}>{control}</FormGroup>
}

let styles: HTMLStyleElement | undefined
export function mountReactBp6(container: HTMLElement, config: UiObjectConfig) {
    if (!styles) { styles = document.createElement('style'); styles.textContent = bpCss; document.head.appendChild(styles) }
    const r = new BaselineRenderer()
    const root = document.createElement('div')
    root.className = 'bp6-dark'
    container.appendChild(root)
    const reactRoot = createRoot(root)
    reactRoot.render(<Item c={config} r={r}/>)
    return {dispose() { reactRoot.unmount(); r.dispose(); root.remove() }}
}
