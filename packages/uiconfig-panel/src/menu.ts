import {h} from './views/util'

/** An item of a {@link openMenu} */
export interface MenuItem {
    label: string
    disabled?: boolean
    run: () => void
}

/**
 * Opens a small menu (`role="menu"`) below its button, inside `host` (positioned relatively). Arrow keys, Home and End
 * move between the items, Enter or Space runs one, Escape closes and gives the focus back to the button; a click
 * outside or Tab closes it.
 * @returns a function that closes the menu (and removes its document listeners)
 */
export function openMenu(anchor: HTMLElement, host: HTMLElement, items: MenuItem[], onClose?: () => void): () => void {
    const doc = anchor.ownerDocument
    const menu = h(doc, 'div', 'ucp-menu')
    menu.setAttribute('role', 'menu')
    if (anchor.id) menu.setAttribute('aria-labelledby', anchor.id)
    const buttons = items.map(item => {
        const b = h(doc, 'button', 'ucp-menu-item')
        b.type = 'button'
        b.setAttribute('role', 'menuitem')
        b.tabIndex = -1
        b.textContent = item.label
        b.disabled = !!item.disabled
        b.addEventListener('click', () => {
            close()
            item.run()
        })
        menu.appendChild(b)
        return b
    })
    const enabled = () => buttons.filter(b => !b.disabled)
    const move = (d: number | 'first' | 'last') => {
        const list = enabled()
        if (!list.length) return
        const i = list.indexOf(doc.activeElement as HTMLButtonElement)
        const next = d === 'first' ? 0 : d === 'last' ? list.length - 1 : (i + d + list.length) % list.length
        list[next].focus()
    }
    const onKey = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown') move(1)
        else if (e.key === 'ArrowUp') move(-1)
        else if (e.key === 'Home') move('first')
        else if (e.key === 'End') move('last')
        else if (e.key === 'Escape') {
            close()
            anchor.focus()
        } else if (e.key === 'Tab') {
            close()
            return
        } else return
        e.preventDefault()
        e.stopPropagation()
    }
    const onDown = (e: Event) => {
        const t = e.target as Node
        if (!menu.contains(t) && !anchor.contains(t)) close()
    }
    let open = true
    const close = () => {
        if (!open) return
        open = false
        menu.remove()
        anchor.setAttribute('aria-expanded', 'false')
        doc.removeEventListener('pointerdown', onDown, true)
        onClose?.()
    }
    menu.addEventListener('keydown', onKey)
    doc.addEventListener('pointerdown', onDown, true)
    host.appendChild(menu)
    anchor.setAttribute('aria-expanded', 'true')
    move('first')
    return close
}
