import {UiObjectConfig} from 'uiconfig.js'
import {getOrCall} from 'ts-browser-helpers'
import type {View, ViewFactory} from '../types'
import {openMenu} from '../menu'
import {h, hasTag, labelOf} from './util'

/** The tag of a button that a folder shows in the ⋮ menu of its header, not in its body (as uiconfig-tweakpane and uiconfig-blueprint do) */
export const CONTEXT_MENU_TAG = 'context-menu'
/** With {@link CONTEXT_MENU_TAG}: the button stays in the body of the folder */
export const INLINE_TAG = 'inline'

const isMenuButton = (c: UiObjectConfig) => c.type === 'button' && hasTag(c, CONTEXT_MENU_TAG) && !hasTag(c, INLINE_TAG)

/** What a tabs view gives the folders in it, see {@link tabsView} */
interface TabsApi {
    register(config: UiObjectConfig, panel: HTMLElement, setOpen: (open: boolean) => void): void
    unregister(config: UiObjectConfig): void
}
const tabsOf = new WeakMap<View, TabsApi>()

/**
 * `folder` and `panel`: a header button (chevron, label, `aria-expanded`) and a body for the children. A `panel` is
 * open by default and has the larger title of a top-level pane; a folder follows `expanded` (default closed), and
 * re-reads it on refresh when it is a function. The panel builds the children the first time the folder opens.
 * Toggling calls `onExpand` of the config and writes nothing on it.
 *
 * Direct `button` children with the tag `context-menu` (and not `inline`) go to a ⋮ menu in the header.
 * A folder in a `tabs` is the panel of a tab instead (no header).
 */
export const folderView: ViewFactory = ctx => {
    const tabs = ctx.parentView && tabsOf.get(ctx.parentView)
    if (tabs) return tabPanelView(ctx, tabs)
    const doc = ctx.panel.element.ownerDocument
    const c = ctx.config
    const isPanel = ctx.type === 'panel'
    const el = h(doc, 'div', isPanel ? 'ucp-folder ucp-panel' : 'ucp-folder')
    const head = h(doc, 'div', 'ucp-head')
    const button = h(doc, 'button', 'ucp-head-button')
    button.type = 'button'
    button.id = ctx.id + '-head'
    const title = h(doc, 'span')
    title.textContent = ctx.label()
    button.appendChild(title)
    const body = h(doc, 'div', 'ucp-body')
    body.id = ctx.id + '-body'
    body.setAttribute('role', 'group')
    body.setAttribute('aria-labelledby', button.id)
    button.setAttribute('aria-controls', body.id)
    head.appendChild(button)
    el.append(head, body)

    const show = (open: boolean) => {
        button.setAttribute('aria-expanded', String(open))
        body.hidden = !open
        ctx.setOpen(open)
    }
    let expanded = !!(getOrCall(c.expanded) ?? isPanel)
    show(expanded)
    button.addEventListener('click', () => {
        show(!ctx.isOpen())
        c.onExpand?.(c)
    })

    // the ⋮ menu of the buttons with the context-menu tag
    let menuItems: UiObjectConfig[] = []
    let menuButton: HTMLButtonElement | undefined
    let closeMenu: (() => void) | undefined
    let disabled = false
    const setMenu = (items: UiObjectConfig[]) => {
        menuItems = items
        const any = items.some(i => !getOrCall(i.hidden))
        if (!any && !menuButton) return
        if (!menuButton) {
            menuButton = h(doc, 'button', 'ucp-menu-button')
            menuButton.type = 'button'
            menuButton.id = ctx.id + '-menu'
            menuButton.textContent = '⋮'
            menuButton.setAttribute('aria-haspopup', 'menu')
            menuButton.setAttribute('aria-expanded', 'false')
            menuButton.setAttribute('aria-label', 'Actions: ' + ctx.label())
            menuButton.addEventListener('click', toggleMenu)
            menuButton.addEventListener('keydown', e => {
                if (e.key === 'ArrowDown' && !closeMenu) {
                    e.preventDefault()
                    toggleMenu()
                }
            })
            head.appendChild(menuButton)
        }
        menuButton.hidden = !any
    }
    const toggleMenu = () => {
        if (closeMenu) return closeMenu()
        const items = menuItems.filter(i => !getOrCall(i.hidden)).map(i => ({
            label: labelOf(i),
            disabled: disabled || !!getOrCall(i.disabled) || !!getOrCall(i.readOnly),
            run: () => void ctx.click(undefined, i),
        }))
        closeMenu = openMenu(menuButton!, head, items, () => closeMenu = undefined)
    }

    return {
        element: el,
        body,
        update() {
            if (typeof c.expanded === 'function') {
                const e = !!c.expanded()
                if (e !== expanded) show(expanded = e)
            }
            // an open folder gets its menu buttons in filterChildren; a closed one reads them here
            if (!ctx.isOpen()) setMenu(ctx.children().filter(isMenuButton))
        },
        filterChildren(all) {
            const items: UiObjectConfig[] = []
            const rest: UiObjectConfig[] = []
            for (const ch of all) (isMenuButton(ch) ? items : rest).push(ch)
            setMenu(items)
            return rest
        },
        setLabel(label) {
            title.textContent = label
            menuButton?.setAttribute('aria-label', 'Actions: ' + label)
        },
        setDisabled(d) {
            disabled = d
        },
        dispose() {
            closeMenu?.()
        },
    }
}

/** A folder in a `tabs`: the panel of its tab; the tabs view opens the active one */
function tabPanelView(ctx: Parameters<ViewFactory>[0], tabs: TabsApi): View {
    const el = h(ctx.panel.element.ownerDocument, 'div', 'ucp-tabpanel')
    el.id = ctx.id
    el.setAttribute('role', 'tabpanel')
    el.hidden = true
    tabs.register(ctx.config, el, ctx.setOpen)
    return {element: el, body: el, dispose: () => tabs.unregister(ctx.config)}
}

/**
 * `tabs`: a tab bar over its child folders, one shown at a time (the first at the start). Only the open tab builds
 * its content. Arrow keys move between the tabs.
 */
export const tabsView: ViewFactory = ctx => {
    const doc = ctx.panel.element.ownerDocument
    const el = h(doc, 'div', 'ucp-tabs')
    const bar = h(doc, 'div', 'ucp-tabbar')
    bar.setAttribute('role', 'tablist')
    bar.setAttribute('aria-label', ctx.label())
    const body = h(doc, 'div')
    el.append(bar, body)
    const panels = new Map<UiObjectConfig, {el: HTMLElement, setOpen: (open: boolean) => void}>()
    let tabs: {config: UiObjectConfig, button: HTMLButtonElement, label: string}[] = []
    let active: UiObjectConfig | undefined

    const select = (config: UiObjectConfig | undefined, focus = false) => {
        active = config
        for (const t of tabs) {
            const on = t.config === active
            t.button.setAttribute('aria-selected', String(on))
            t.button.tabIndex = on ? 0 : -1
            if (on && focus) t.button.focus()
        }
        for (const [c, p] of panels) {
            p.el.hidden = c !== active
            p.setOpen(c === active)
        }
    }
    bar.addEventListener('keydown', e => {
        const i = tabs.findIndex(t => t.config === active)
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!d || i < 0) return
        e.preventDefault()
        select(tabs[(i + d + tabs.length) % tabs.length].config, true)
    })

    const view: View = {
        element: el,
        body,
        childrenChanged(children) {
            bar.replaceChildren()
            tabs = children.map(config => {
                const button = h(doc, 'button', 'ucp-tab')
                button.type = 'button'
                button.setAttribute('role', 'tab')
                const label = labelOf(config)
                button.textContent = label
                const panel = panels.get(config)
                if (panel) {
                    button.id = panel.el.id + '-tab'
                    button.setAttribute('aria-controls', panel.el.id)
                    panel.el.setAttribute('aria-labelledby', button.id)
                }
                button.addEventListener('click', () => select(config))
                bar.appendChild(button)
                return {config, button, label}
            })
            select(active && children.includes(active) ? active : children[0])
        },
        update() {
            for (const t of tabs) {
                const label = labelOf(t.config)
                if (label !== t.label) t.button.textContent = t.label = label
            }
        },
        setLabel(label) {
            bar.setAttribute('aria-label', label)
        },
    }
    tabsOf.set(view, {
        register(config, panel, setOpen) {
            panels.set(config, {el: panel, setOpen})
        },
        unregister(config) {
            panels.delete(config)
        },
    })
    ctx.setOpen(true)
    return view
}
