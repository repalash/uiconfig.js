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

/** Options of the spike: `lightNumeric` draws numbers with {@link NumField} instead of Blueprint's NumericInput */
interface Bp6Options {lightNumeric?: boolean}

/**
 * A number field on Blueprint's InputGroup (same classes and look as a NumericInput without buttons): shows the value
 * with String(), commits on Enter or blur. Measures Blueprint 6 without NumericInput's per-update locale formatting.
 */
function NumField({value, onCommit}: {value: number, onCommit: (n: number) => void}) {
    const [draft, setDraft] = React.useState<string | null>(null)
    const commit = () => { if (draft !== null) { const n = parseFloat(draft); if (Number.isFinite(n)) onCommit(n); setDraft(null) } }
    return <InputGroup small fill className="bp6-numeric-input" value={draft ?? String(value)} onChange={e => setDraft(e.target.value)}
        onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }}/>
}

function Item({c, r, o}: {c: UiObjectConfig, r: BaselineRenderer, o: Bp6Options}) {
    const store = useMemo(() => new Store(c, r), [c, r])
    useEffect(() => { r.register(store); return () => r.unregister(store) }, [store, r])
    const {label, value: v} = useSyncExternalStore(store.subscribe, store.get)
    const kind = kindOf(c)
    if (kind === 'folder') return <Section compact collapsible collapseProps={{defaultIsOpen: c.expanded !== false}} title={label}>
        <div style={{padding: '4px 8px'}}>{r.children(c).map((ch, i) => <Item key={ch.uuid ?? i} c={ch} r={r} o={o}/>)}</div></Section>
    if (kind === 'button') return <Button small text={label} onClick={() => r.click(c)}/>
    const [min, max] = boundsOf(c)
    let control: React.ReactNode
    if (kind === 'vec') {
        const set = (i: number, n: number) => { const a = [...(v as number[])]; a[i] = n; r.write(c, kind, a) }
        control = <div style={{display: 'flex', gap: 2}}>{(v as number[]).map((x, i) => o.lightNumeric ?
            <NumField key={i} value={x} onCommit={n => set(i, n)}/> :
            <NumericInput key={i} small fill buttonPosition="none" value={x} onValueChange={n => set(i, n)}/>)}</div>
    }
    else if (kind === 'select') control = <HTMLSelect minimal value={String(v)} options={optionsOf(c)} onChange={e => r.write(c, kind, e.currentTarget.value)}/>
    else if (kind === 'monitor') control = <Tag minimal>{String(v)}</Tag>
    else if (kind === 'checkbox') control = <Checkbox checked={!!v} onChange={e => r.write(c, kind, e.currentTarget.checked)}/>
    else if (kind === 'range') control = <Slider min={min} max={max} stepSize={c.stepSize ?? 0.01} labelRenderer={false} value={v as number}
        onChange={n => r.write(c, kind, n, false)} onRelease={n => r.write(c, kind, n)}/>
    else if (kind === 'number' && o.lightNumeric) control = <NumField value={v as number} onCommit={n => r.write(c, kind, n)}/>
    else if (kind === 'number') control = <NumericInput small fill value={v as number} stepSize={c.stepSize ?? 1} onValueChange={n => r.write(c, kind, n)}/>
    else control = <InputGroup small value={String(v)} type={kind === 'color' ? 'color' : 'text'} onChange={e => r.write(c, kind, e.target.value)}/>
    return <FormGroup inline label={label} style={{marginBottom: 2}}>{control}</FormGroup>
}

let styles: HTMLStyleElement | undefined
export function mountReactBp6(container: HTMLElement, config: UiObjectConfig, o: Bp6Options = {}) {
    if (!styles) { styles = document.createElement('style'); styles.textContent = bpCss; document.head.appendChild(styles) }
    const r = new BaselineRenderer()
    const root = document.createElement('div')
    root.className = 'bp6-dark'
    container.appendChild(root)
    const reactRoot = createRoot(root)
    reactRoot.render(<Item c={config} r={r} o={o}/>)
    return {dispose() { reactRoot.unmount(); r.dispose(); root.remove() }}
}

export const mountReactBp6Light = (container: HTMLElement, config: UiObjectConfig) => mountReactBp6(container, config, {lightNumeric: true})
