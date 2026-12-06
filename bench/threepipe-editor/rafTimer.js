// Injected before any page script (page.addInitScript). Wraps requestAnimationFrame so that the JS time of all rAF
// callbacks of one frame (the viewer loop, the UI refresh queue inside it, anything else) is summed per frame.
(() => {
    const raf = window.requestAnimationFrame.bind(window)
    const R = window.__raf = {rec: false, frames: new Map()}
    window.requestAnimationFrame = function(cb) {
        return raf(function(ts) {
            const s = performance.now()
            try {
                return cb(ts)
            } finally {
                if (R.rec) R.frames.set(ts, (R.frames.get(ts) || 0) + performance.now() - s)
            }
        })
    }
})()
