// Keep zoom inside a single open photo. The dialog, actions and page never scale.
window.bindPhotoGestures = function (image, step) {
  const frame = image.parentElement
  let scale = 1, x = 0, y = 0
  let start, pinched = false

  function reset() {
    start = null
    scale = 1
    x = y = 0
    image.style.transform = ''
  }

  function point(touches) {
    const a = touches[0], b = touches[1] || a
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)
    }
  }

  function begin(touches) {
    const p = point(touches)
    start = { point: p, scale, x, y }
    // A video or still-loading image can still be swiped, but cannot be magnified.
    if (!image.naturalWidth || !image.clientWidth || image.hidden) return
    const rect = frame.getBoundingClientRect()
    // Measure the actual pixels of the contained photo, excluding the letterbox.
    const fit = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight)
    Object.assign(start, {
      anchorX: p.x - rect.left - rect.width / 2 - x,
      anchorY: p.y - rect.top - rect.height / 2 - y,
      width: image.naturalWidth * fit, height: image.naturalHeight * fit,
      frameWidth: rect.width, frameHeight: rect.height
    })
  }

  function clamp(value, extent) {
    const limit = Math.max(0, extent / 2)
    return Math.min(limit, Math.max(-limit, value))
  }

  frame.addEventListener('touchstart', event => {
    if (event.target.closest('button')) {
      start = null
      return
    }
    pinched = event.touches.length > 1
    begin(event.touches)
  }, { passive: true })

  frame.addEventListener('touchmove', event => {
    if (!start?.width || event.touches.length > 2 || (!pinched && scale === 1)) return
    const p = point(event.touches)
    const ratio = start.point.distance ? p.distance / start.point.distance : 1
    scale = Math.min(4, Math.max(1, start.scale * ratio))
    // Keep the same point under the fingers while the distance and midpoint change.
    const delta = scale / start.scale - 1
    x = clamp(start.x + p.x - start.point.x - start.anchorX * delta, scale * start.width - start.frameWidth)
    y = clamp(start.y + p.y - start.point.y - start.anchorY * delta, scale * start.height - start.frameHeight)
    image.style.transform = scale === 1 ? '' : `translate(${x}px,${y}px) scale(${scale})`
  }, { passive: true })

  frame.addEventListener('touchend', event => {
    if (!start) return
    if (event.touches.length) pinched = true
    if (pinched || scale > 1) {
      if (event.cancelable) event.preventDefault()
      start = null
      if (event.touches.length) begin(event.touches)
      return
    }
    const end = event.changedTouches[0]
    const dx = end.clientX - start.point.x, dy = end.clientY - start.point.y
    start = null
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (event.cancelable) event.preventDefault()
      step(dx < 0 ? 1 : -1)
    }
  }, { passive: false })
  frame.addEventListener('touchcancel', reset)
  image.closest('dialog').addEventListener('close', reset)
  window.addEventListener('resize', reset)
  // Some event galleries create a transient dialog for each visit.
  const dialog = image.closest('dialog')
  dialog.addEventListener('close', () => {
    if (!dialog.isConnected) window.removeEventListener('resize', reset)
  })
  return reset
}
