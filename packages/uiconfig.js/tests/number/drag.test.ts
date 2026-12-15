import {afterEach, describe, expect, test, vi} from 'vitest'
import {attachNumberDrag, roundDecimals, startPointerDrag, stepDecimals, suitableNumberStep} from '../../src/number'

describe('stepDecimals and roundDecimals', () => {
    test('stepDecimals', () => {
        expect(stepDecimals(1)).toBe(0)
        expect(stepDecimals(5)).toBe(0)
        expect(stepDecimals(0.1)).toBe(1)
        expect(stepDecimals(0.01)).toBe(2)
        expect(stepDecimals(0.25)).toBe(2)
        expect(stepDecimals(1e-7)).toBe(7)
        expect(stepDecimals(2.5e-8)).toBe(9)
        expect(stepDecimals(0)).toBe(0)
        expect(stepDecimals(-1)).toBe(0)
        expect(stepDecimals(NaN)).toBe(0)
    })
    test('roundDecimals', () => {
        expect(roundDecimals(0.1 + 0.2, 2)).toBe(0.3)
        expect(roundDecimals(1.23456, 3)).toBe(1.235)
        expect(roundDecimals(1234.5, 0)).toBe(1235)
        expect(roundDecimals(Infinity, 2)).toBe(Infinity)
        expect(roundDecimals(1.5, -3)).toBe(2)
    })
})

// Node has no DOM: EventTarget with what the drag uses
class FakeDocument extends EventTarget {
    pointerLockElement: any = null
    defaultView = {innerWidth: 800, innerHeight: 600}
    body = {appendChild: (el: any) => el.isConnected = true}
    createElement = () => Object.assign(new EventTarget(), {style: {} as any, isConnected: false, setAttribute() {}, innerHTML: ''})
    exitPointerLock() {
        this.pointerLockElement = null
        this.dispatchEvent(new Event('pointerlockchange'))
    }
}
class FakeHandle extends EventTarget {
    style: Record<string, string> = {}
    captured = new Set<number>()
    constructor(public ownerDocument: FakeDocument) {
        super()
    }
    setPointerCapture(id: number) {
        this.captured.add(id)
    }
    hasPointerCapture(id: number) {
        return this.captured.has(id)
    }
    releasePointerCapture(id: number) {
        this.captured.delete(id)
    }
}
const event = (type: string, props: Record<string, any> = {}) =>
    Object.assign(new Event(type, {cancelable: true}), {button: 0, pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0, ...props})

function setup(options: Partial<Parameters<typeof attachNumberDrag>[1]> = {}) {
    const doc = new FakeDocument()
    const handle = new FakeHandle(doc)
    let value = 1
    const sets: [number, boolean][] = []
    const dragging: boolean[] = []
    const remove = attachNumberDrag(handle as any, {
        get: () => value,
        set: (v, last) => {
            value = v
            sets.push([v, last])
        },
        step: () => 0.1,
        onDragging: d => dragging.push(d),
        ...options,
    })
    const move = (x: number, props = {}) => handle.dispatchEvent(event('pointermove', {clientX: x, ...props}))
    const down = (props = {}) => handle.dispatchEvent(event('pointerdown', props))
    const up = () => handle.dispatchEvent(event('pointerup'))
    return {doc, handle, sets, dragging, remove, move, down, up, value: () => value}
}

describe('attachNumberDrag (plain drag)', () => {
    afterEach(() => {
        vi.useRealTimers()
    })
    test("a tenth of the step per pixel, rounded to the step, one last set", () => {
        const t = setup()
        t.down()
        expect(t.handle.captured.has(1)).toBe(true)
        expect(t.handle.style.touchAction).toBe('none')
        t.move(10)
        t.move(25)
        t.up()
        expect(t.sets).toEqual([[1.1, false], [1.3, false], [1.3, true]]) // 1.25: rounded to the decimals of the step
        expect(t.dragging).toEqual([true, false])
        expect(t.handle.captured.size).toBe(0)
    })
    test('Shift is 10x, Alt is 0.1x', () => {
        const t = setup()
        t.down()
        t.move(10, {shiftKey: true})
        expect(t.value()).toBe(2)
        t.move(20, {altKey: true})
        expect(t.value()).toBe(2.01)
        t.up()
    })
    test('bounds clamp', () => {
        const t = setup({bounds: () => [0, 1.5]})
        t.down()
        t.move(100)
        expect(t.value()).toBe(1.5)
        t.move(-200)
        expect(t.value()).toBe(0)
        t.up()
        expect(t.sets.at(-1)).toEqual([0, true])
    })
    test('bounds that are not on the step: the value stays within them', () => {
        const t = setup({bounds: () => [0.04, 0.96]})
        t.down()
        t.move(100)
        expect(t.value()).toBe(0.96) // rounded to the step after the clamp, it was 1
        t.move(-200)
        expect(t.value()).toBe(0.04)
        t.up()
    })
    test('Escape restores the start value', () => {
        const t = setup()
        t.down()
        t.move(30)
        const esc = event('keydown', {key: 'Escape'})
        t.doc.dispatchEvent(esc)
        expect(esc.defaultPrevented).toBe(true)
        expect(t.sets.at(-1)).toEqual([1, true])
        t.move(60) // ended: no more changes
        expect(t.sets.length).toBe(2)
    })
    test('pointercancel restores the start value', () => {
        const t = setup()
        t.down()
        t.move(30)
        t.handle.dispatchEvent(event('pointercancel'))
        expect(t.sets.at(-1)).toEqual([1, true])
    })
    test('a click without a move changes nothing and its click stays', () => {
        const t = setup()
        const clicks = vi.fn()
        t.handle.addEventListener('click', clicks)
        t.down()
        t.up()
        t.handle.dispatchEvent(event('click'))
        expect(t.sets).toEqual([])
        expect(t.dragging).toEqual([])
        expect(clicks).toHaveBeenCalledTimes(1)
    })
    test('the click after a drag is dropped', () => {
        vi.useFakeTimers()
        const t = setup()
        const clicks = vi.fn()
        t.handle.addEventListener('click', clicks)
        t.down()
        t.move(10)
        t.up()
        const click = event('click')
        t.handle.dispatchEvent(click)
        expect(clicks).not.toHaveBeenCalled()
        expect(click.defaultPrevented).toBe(true)
        // a later click works
        vi.runAllTimers()
        t.handle.dispatchEvent(event('click'))
        expect(clicks).toHaveBeenCalledTimes(1)
    })
    test('disabled, other buttons and other pointers do nothing', () => {
        let disabled = true
        const t = setup({disabled: () => disabled})
        t.down()
        t.move(10)
        disabled = false
        t.down({button: 2})
        t.move(20)
        expect(t.sets).toEqual([])
        t.down()
        t.handle.dispatchEvent(event('pointermove', {pointerId: 2, clientX: 50}))
        expect(t.sets).toEqual([])
        t.up()
    })
    test('remove ends a drag and detaches', () => {
        const t = setup()
        t.down()
        t.move(10)
        t.remove()
        expect(t.sets.at(-1)).toEqual([1, true])
        t.down()
        t.move(20)
        expect(t.sets.length).toBe(2)
    })
})

describe('startPointerDrag (pointer lock)', () => {
    test('a mouse drag locks the pointer and the drawn cursor wraps at the edges', () => {
        const doc = new FakeDocument()
        const el: any = new FakeHandle(doc)
        el.requestPointerLock = () => {
            doc.pointerLockElement = el
            doc.dispatchEvent(new Event('pointerlockchange'))
        }
        const moves: number[] = []
        const onEnd = vi.fn()
        startPointerDrag(el, event('pointerdown', {pointerType: 'mouse', clientX: 790, clientY: 300}) as any, {
            onMove: dx => moves.push(dx),
            onEnd,
        })
        const cursorMove = (dx: number) => doc.dispatchEvent(Object.assign(new Event('mousemove'), {movementX: dx, movementY: 0}))
        cursorMove(5)
        cursorMove(20) // past the right edge
        expect(moves).toEqual([5, 20])
        // the plain move events are ignored while locked
        el.dispatchEvent(event('pointermove', {clientX: 900}))
        expect(moves).toEqual([5, 20])
        doc.dispatchEvent(event('mouseup'))
        expect(onEnd).toHaveBeenCalledWith(false)
        expect(doc.pointerLockElement).toBe(null)
    })
    test('the browser releasing the lock (Escape) cancels', () => {
        const doc = new FakeDocument()
        const el: any = new FakeHandle(doc)
        el.requestPointerLock = () => {
            doc.pointerLockElement = el
            doc.dispatchEvent(new Event('pointerlockchange'))
        }
        const onEnd = vi.fn()
        startPointerDrag(el, event('pointerdown', {pointerType: 'mouse'}) as any, {onMove: () => undefined, onEnd})
        doc.exitPointerLock()
        expect(onEnd).toHaveBeenCalledWith(true)
        expect(onEnd).toHaveBeenCalledTimes(1)
    })
    test('a lock granted late, while dragging, is taken', () => {
        vi.useFakeTimers()
        try {
            const doc = new FakeDocument()
            const el: any = new FakeHandle(doc)
            el.requestPointerLock = () => new Promise<void>(resolve => setTimeout(() => {
                doc.pointerLockElement = el
                doc.dispatchEvent(new Event('pointerlockchange'))
                resolve()
            }, 500)) // after a permission prompt
            const moves: number[] = []
            const onEnd = vi.fn()
            startPointerDrag(el, event('pointerdown', {pointerType: 'mouse', clientX: 10}) as any, {onMove: dx => moves.push(dx), onEnd})
            el.dispatchEvent(event('pointermove', {pointerType: 'mouse', clientX: 14}))
            vi.advanceTimersByTime(500)
            expect(doc.pointerLockElement).toBe(el)
            doc.dispatchEvent(Object.assign(new Event('mousemove'), {movementX: 6, movementY: 0}))
            expect(moves).toEqual([4, 6])
            doc.dispatchEvent(event('mouseup'))
            expect(onEnd).toHaveBeenCalledWith(false)
            expect(doc.pointerLockElement).toBe(null)
        } finally {
            vi.useRealTimers()
        }
    })
    test('a lock granted after the drag ended is released', () => {
        vi.useFakeTimers()
        try {
            const doc = new FakeDocument()
            const el: any = new FakeHandle(doc)
            el.requestPointerLock = () => new Promise<void>(resolve => setTimeout(() => {
                doc.pointerLockElement = el
                doc.dispatchEvent(new Event('pointerlockchange'))
                resolve()
            }, 500))
            const onEnd = vi.fn()
            startPointerDrag(el, event('pointerdown', {pointerType: 'mouse', clientX: 10}) as any, {onMove: () => undefined, onEnd})
            el.dispatchEvent(event('pointerup'))
            expect(onEnd).toHaveBeenCalledWith(false)
            vi.advanceTimersByTime(500)
            expect(doc.pointerLockElement).toBe(null)
            expect(onEnd).toHaveBeenCalledTimes(1)
        } finally {
            vi.useRealTimers()
        }
    })
    test('a refused lock keeps the plain drag', () => {
        const doc = new FakeDocument()
        const el: any = new FakeHandle(doc)
        el.requestPointerLock = () => Promise.reject(new Error('no gesture'))
        const moves: number[] = []
        const onEnd = vi.fn()
        startPointerDrag(el, event('pointerdown', {pointerType: 'mouse', clientX: 10}) as any, {onMove: dx => moves.push(dx), onEnd})
        el.dispatchEvent(event('pointermove', {pointerType: 'mouse', clientX: 14}))
        el.dispatchEvent(event('pointerup'))
        expect(moves).toEqual([4])
        expect(onEnd).toHaveBeenCalledWith(false)
    })
})

describe('suitableNumberStep', () => {
    test('a power of 10 near a tenth of the value, within the bounds', () => {
        expect(suitableNumberStep(1)).toBe(0.1)
        expect(suitableNumberStep(9.9)).toBe(0.1)
        expect(suitableNumberStep(500)).toBe(10)
        expect(suitableNumberStep(-0.25)).toBeCloseTo(0.01)
        expect(suitableNumberStep(0)).toBe(0.1)
        expect(suitableNumberStep(NaN)).toBe(0.1)
        expect(suitableNumberStep(500, 0, 1)).toBeCloseTo(0.1)
        expect(suitableNumberStep(1e-9)).toBe(0.001)
    })
})

describe('attachNumberDrag options', () => {
    test('pixelsPerStep sets the speed, the rounding follows the step', () => {
        const t = setup({pixelsPerStep: 1, step: () => 0.01})
        t.down()
        t.move(3)
        expect(t.value()).toBe(1.03)
        t.move(4, {altKey: true}) // a tenth of a step per pixel, 3 decimals
        expect(t.value()).toBe(1.031)
        t.up()
    })
    test('a vertical move does not change (or round) the value', () => {
        const t = setup()
        t.down()
        t.handle.dispatchEvent(event('pointermove', {clientX: 0, clientY: 20}))
        t.up()
        expect(t.sets).toEqual([])
        expect(t.dragging).toEqual([])
        expect(t.value()).toBe(1)
    })
    test('a value finer than the step stays until the pointer moves sideways', () => {
        let value = 1.234
        const sets: number[] = []
        const t = setup({get: () => value, set: v => sets.push(value = v)})
        t.down()
        t.handle.dispatchEvent(event('pointermove', {clientX: 0, clientY: 20}))
        expect(sets).toEqual([])
        t.move(10, {clientY: 20})
        expect(value).toBe(1.3) // 1.334 to the decimals of the step
        t.up()
    })
    test('the step is read on each move, with the start value', () => {
        let step = 1
        const starts: number[] = []
        const t = setup({step: start => (starts.push(start), step)})
        t.down()
        t.move(10)
        expect(t.value()).toBe(2)
        step = 0.5
        t.move(20)
        expect(t.value()).toBe(2.5)
        t.up()
        expect(new Set(starts)).toEqual(new Set([1]))
    })
})
