// Pointer lock with a drawn cursor that wraps around the window edges (Unity-style endless dragging). Ported from
// uiconfig-blueprint's PointerLockManager (src/utils/pointerLock.ts).

/** The ↔ cursor drawn while the pointer is locked (one element per document, made on first use) */
const CURSOR_SVG = '<svg width="16" height="12" viewBox="0 0 16 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path fill-rule="evenodd" clip-rule="evenodd" d="M0 5.9907V5.9957L5.997 11.9917L5.998 7.9927H7.997H10.017V11.9927L15.997 5.9917L10.017 -0.00730079L10.018 4.0117L7.997 4.0137H5.997L5.998 -0.00830078L0 5.9907ZM1.411 5.9937L4.998 2.4057L4.997 4.9927H8.497H11.018V2.4077L14.583 5.9937L11.019 9.5787L11.018 6.9937H8.497L4.998 6.9927L4.997 9.5787L1.411 5.9937Z" fill="white"/>' +
    '<path fill-rule="evenodd" clip-rule="evenodd" d="M8.4971 6.9932H11.0181V9.5792L14.5831 5.9932L11.0181 2.4082V5.0132H8.4971H4.9971V2.4062L1.4111 5.9932L4.9971 9.5792V6.9922L8.4971 6.9932Z" fill="black"/></svg>'

const cursors = new WeakMap<Document, HTMLDivElement>()

/** The drawn cursor of a document, made and added to its body on first use */
function drawnCursor(doc: Document) {
    let el = cursors.get(doc)
    if (el?.isConnected) return el
    el = doc.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:fixed;left:0;top:0;width:16px;height:12px;transform:translate(-50%,-50%);pointer-events:none;z-index:2147483647;display:none'
    el.innerHTML = CURSOR_SVG
    doc.body.appendChild(el)
    cursors.set(doc, el)
    return el
}

export interface PointerDragOptions {
    /**
     * Called for each move with the movement since the last call in CSS pixels, and the event (for its modifier keys).
     */
    onMove: (dx: number, dy: number, event: PointerEvent | MouseEvent) => void
    /**
     * Called once when the drag ends. `cancelled`: the drag ended without a release of the button (Escape, the lock was
     * lost, the pointer was cancelled), so the change should be undone.
     */
    onEnd: (cancelled: boolean) => void
}

/** Safari changes the page height on pointer lock and asks for permission each time: use the plain drag there */
function isSafari(): boolean {
    if (typeof navigator === 'undefined') return false
    return /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
}

/**
 * Starts a drag from a `pointerdown` event. A mouse drag locks the pointer (endless movement, a drawn cursor that wraps
 * at the window edges); touch and pen, Safari, a frame without `allow-pointer-lock`, or a lock that does not engage use a
 * plain drag with pointer capture and the real cursor. The plain drag runs until the lock engages, so a lock granted late
 * (after a permission prompt) is taken during the drag, and released when it comes after the drag. Escape ends the drag as
 * cancelled.
 * @param element - the element the drag started on (gets the lock or the pointer capture)
 * @param down - the `pointerdown` event (call this in its handler: a pointer lock needs that user gesture)
 * @returns a function that ends the drag (as cancelled)
 */
export function startPointerDrag(element: HTMLElement, down: PointerEvent, options: PointerDragOptions): () => void {
    const doc = element.ownerDocument
    const win = doc.defaultView ?? globalThis as unknown as Window
    const tryLock = down.pointerType === 'mouse' && !isSafari() && typeof element.requestPointerLock === 'function'
    let locked = false
    let ended = false
    let lastX = down.clientX, lastY = down.clientY
    let cursorX = down.clientX, cursorY = down.clientY
    const cursor = tryLock ? drawnCursor(doc) : undefined
    // a lock request that the browser has not answered yet (with pointerlockchange or pointerlockerror)
    let lockPending = false

    const placeCursor = () => {
        if (!cursor) return
        cursor.style.left = cursorX + 'px'
        cursor.style.top = cursorY + 'px'
    }

    const onLockedMove = (e: MouseEvent) => {
        if (!locked) return
        const dx = e.movementX || 0, dy = e.movementY || 0
        cursorX += dx
        cursorY += dy
        const w = win.innerWidth, h = win.innerHeight
        if (cursorX < 0) cursorX = w - 1; else if (cursorX >= w) cursorX = 0
        if (cursorY < 0) cursorY = h - 1; else if (cursorY >= h) cursorY = 0
        placeCursor()
        options.onMove(dx, dy, e)
    }
    const onPlainMove = (e: PointerEvent) => {
        if (locked || e.pointerId !== down.pointerId) return
        const dx = e.clientX - lastX, dy = e.clientY - lastY
        lastX = e.clientX
        lastY = e.clientY
        if (dx || dy) options.onMove(dx, dy, e)
    }
    const onUp = (e: PointerEvent | MouseEvent) => {
        if ('pointerId' in e && !locked && e.pointerId !== down.pointerId) return
        end(false)
    }
    const onCancel = (e: PointerEvent) => {
        if (e.pointerId === down.pointerId) end(true)
    }
    const onKey = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation()
        end(true)
    }
    const stopLockListeners = () => {
        doc.removeEventListener('pointerlockchange', onLockChange)
        doc.removeEventListener('pointerlockerror', onLockError)
    }
    const onLockError = () => {
        lockPending = false
        if (ended) stopLockListeners()
    }
    const onLockChange = () => {
        if (doc.pointerLockElement === element) {
            if (locked) return
            lockPending = false
            if (ended) {
                // granted after the drag ended: nothing would release it
                stopLockListeners()
                doc.exitPointerLock()
                return
            }
            locked = true
            // the drawn cursor starts where the real one is now (the plain drag may have moved it)
            cursorX = lastX
            cursorY = lastY
            if (cursor) cursor.style.display = 'block'
            placeCursor()
        } else if (locked) {
            // the browser released the lock (Escape) while the button was still down
            locked = false
            end(true)
        }
    }

    /** Ends the drag once: removes the listeners, the lock and the capture */
    function end(cancelled: boolean) {
        if (ended) return
        ended = true
        doc.removeEventListener('mousemove', onLockedMove)
        doc.removeEventListener('mouseup', onUp)
        // a request still unanswered keeps its listeners, to release a lock granted after the drag
        if (!lockPending) stopLockListeners()
        element.removeEventListener('pointermove', onPlainMove)
        element.removeEventListener('pointerup', onUp)
        element.removeEventListener('pointercancel', onCancel)
        element.removeEventListener('lostpointercapture', onLostCapture)
        doc.removeEventListener('keydown', onKey, true)
        if (cursor) cursor.style.display = 'none'
        if (doc.pointerLockElement === element) doc.exitPointerLock()
        try {
            if (element.hasPointerCapture?.(down.pointerId)) element.releasePointerCapture(down.pointerId)
        } catch {
            // the pointer is gone
        }
        options.onEnd(cancelled)
    }
    // a plain drag: the capture lost without a pointerup (the element left the page)
    const onLostCapture = (e: PointerEvent) => {
        if (!locked && e.pointerId === down.pointerId) end(false)
    }

    // the plain drag runs from the start: it also covers the moves before the lock engages
    try {
        element.setPointerCapture?.(down.pointerId)
    } catch {
        // not an active pointer (a synthetic event)
    }
    element.addEventListener('pointermove', onPlainMove)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointercancel', onCancel)
    element.addEventListener('lostpointercapture', onLostCapture)
    doc.addEventListener('keydown', onKey, true)
    if (tryLock) {
        doc.addEventListener('pointerlockchange', onLockChange)
        doc.addEventListener('pointerlockerror', onLockError)
        doc.addEventListener('mousemove', onLockedMove)
        doc.addEventListener('mouseup', onUp)
        lockPending = true
        try {
            // a promise in newer browsers: a refusal (no user gesture, a sandboxed frame) keeps the plain drag
            const p = element.requestPointerLock() as unknown as Promise<void> | undefined
            p?.catch?.(onLockError)
        } catch {
            // not allowed here: the plain drag goes on
            onLockError()
        }
    }
    return () => end(true)
}
