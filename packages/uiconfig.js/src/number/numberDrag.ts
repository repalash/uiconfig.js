import {startPointerDrag} from './pointerLock'

export interface NumberDragOptions {
    /** The value now (in the unit the field shows) */
    get: () => number
    /**
     * Sets a value while dragging (`last` false) and at the end (`last` true: one undo step for the drag). After a cancel
     * (Escape) it is called with the value from the start and `last` true.
     */
    set: (value: number, last: boolean) => void
    /** The step of the field: the value changes by a tenth of it per pixel, and is rounded to its decimals */
    step: () => number
    /** The bounds [min, max] to clamp to, if any */
    bounds?: () => [number, number] | undefined
    /** No drag (disabled or read only) */
    disabled?: () => boolean
    /** Pixels per step, 10 by default */
    pixelsPerStep?: number
    /** Called when a drag starts and ends, to show the dragging state */
    onDragging?: (dragging: boolean) => void
}

/** The decimals of a step: 0.01 has 2, 0.25 has 2, 5 has 0 */
export function stepDecimals(step: number): number {
    if (!Number.isFinite(step) || step <= 0) return 0
    const text = String(step)
    const e = text.indexOf('e-')
    if (e >= 0) return parseInt(text.slice(e + 2)) + (text.slice(0, e).split('.')[1]?.length ?? 0)
    return text.split('.')[1]?.length ?? 0
}

/** Rounds a value to a number of decimals, without float noise (0.1 + 0.2 gives 0.3) */
export function roundDecimals(value: number, decimals: number): number {
    if (!Number.isFinite(value)) return value
    const d = Math.min(Math.max(Math.round(decimals), 0), 15)
    return Number(value.toFixed(d))
}

/**
 * Makes an element a drag handle for a number: drag left or right to change the value, endlessly (pointer lock with a
 * cursor that wraps around the window, or a plain drag for touch and where the lock is not available). Shift moves 10x
 * faster, Alt 10x slower. Escape restores the value from the start. One undo step per drag (`set(v, true)` at the end).
 * A click without a move changes nothing (and the element's click still happens).
 * @returns a function that removes the handle
 */
export function attachNumberDrag(handle: HTMLElement, options: NumberDragOptions): () => void {
    const pixelsPerStep = options.pixelsPerStep ?? 10
    let stopDrag: (() => void) | undefined
    // a drag ends with a click on the handle: it is dropped (it would focus the field or toggle something)
    let dropClick = false
    const dragging = (d: boolean) => {
        if (!d) {
            dropClick = true
            setTimeout(() => dropClick = false)
        }
        options.onDragging?.(d)
    }
    const onDown = (e: PointerEvent) => {
        if (e.button !== 0 || stopDrag || options.disabled?.()) return
        e.preventDefault() // no text selection, no focus change
        const start = options.get()
        let offset = 0
        let moved = false
        let lastValue = start
        stopDrag = startPointerDrag(handle, e, {
            onMove: (dx, _dy, ev) => {
                if (!moved) {
                    moved = true
                    dragging(true)
                }
                const factor = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1
                const step = options.step() || 1
                offset += dx * step * factor / pixelsPerStep
                let v = start + offset
                const b = options.bounds?.()
                if (b) v = Math.min(Math.max(v, b[0]), b[1])
                v = roundDecimals(v, stepDecimals(step * factor / pixelsPerStep * 10))
                if (v === lastValue) return
                lastValue = v
                options.set(v, false)
            },
            onEnd: cancelled => {
                stopDrag = undefined
                if (!moved) return
                dragging(false)
                options.set(cancelled ? start : lastValue, true)
            },
        })
    }
    const onClick = (e: MouseEvent) => {
        if (!dropClick) return
        dropClick = false
        e.preventDefault()
        // immediate: the capture listener runs first at the handle, and this also stops its other click listeners
        e.stopImmediatePropagation()
    }
    handle.addEventListener('pointerdown', onDown)
    handle.addEventListener('click', onClick, true)
    if (!handle.style.touchAction) handle.style.touchAction = 'none'
    return () => {
        stopDrag?.()
        handle.removeEventListener('pointerdown', onDown)
        handle.removeEventListener('click', onClick, true)
    }
}
