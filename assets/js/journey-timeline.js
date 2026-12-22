// Native scrolling is the clock. Read stationary boxes only when layout changes.
export function mount(list, signal) {
  if (!list.isConnected || signal?.aborted || list.querySelector('.jr-rail') || !window.ResizeObserver) return
  const rows = Array.from(list.querySelectorAll(':scope > .moment, :scope > .past-journey-card'))
  if (!rows.length) return

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const narrow = matchMedia('(max-width: 760px)')
  const lite = document.documentElement.dataset.motion === 'lite'
  const rail = document.createElement('span')
  rail.className = 'jr-rail'
  rail.setAttribute('aria-hidden', 'true')
  const progress = document.createElement('span')
  progress.className = 'jr-progress'
  rail.append(progress)
  const items = rows.map(row => {
    const pin = document.createElement('span')
    pin.className = 'jr-pin'
    rail.append(pin)
    return {
      row, pin, find: row.querySelector('.jr-find'), box: row.querySelector('summary') || row,
      copy: row.querySelector('.moment-copy, .past-journey-body'),
      frame: row.querySelector('.stack, .past-journey-media')
    }
  })
  const svg = 'http://www.w3.org/2000/svg'
  const sun = document.createElementNS(svg, 'svg')
  sun.setAttribute('class', 'jr-sun')
  sun.setAttribute('viewBox', '0 0 36 36')
  sun.setAttribute('fill', 'none')
  sun.setAttribute('stroke', 'currentColor')
  sun.setAttribute('stroke-width', '1.8')
  sun.setAttribute('stroke-linecap', 'round')
  const disc = document.createElementNS(svg, 'circle')
  disc.setAttribute('cx', '18')
  disc.setAttribute('cy', '18')
  disc.setAttribute('r', '8')
  const rays = document.createElementNS(svg, 'path')
  rays.setAttribute('d', 'M18 3v4m0 22v4M3 18h4m22 0h4M7 7l3 3m16 16 3 3M7 29l3-3m16-16 3-3')
  sun.append(disc, rays)
  rail.append(sun)
  list.append(rail)

  let start, length, frame = 0
  // Never fade out text or clip photos already visible when the module arrives.
  const firstScreen = list.classList.contains('archive') ? window.innerHeight - list.getBoundingClientRect().top : 0
  const waits = new WeakMap()
  const clamp = x => Math.max(0, Math.min(1, x))
  function reveal(node, top, bottom, range, sibling) {
    if (!node) return
    const p = top < firstScreen ? 1 : clamp((bottom - top) / range)
    if (waits.get(node) === p) return
    waits.set(node, p)
    const wait = (1 - p * p * (3 - 2 * p)).toFixed(4)
    node.style.setProperty('--jr-wait', wait)
    sibling?.style.setProperty('--jr-wait', wait)
  }
  function paint() {
    frame = 0
    if (reduced.matches || document.hidden || !list.isConnected) return
    const h = window.innerHeight
    const top = list.getBoundingClientRect().top
    const cursor = h * .44 - top
    const part = length ? clamp((cursor - start) / length) : 0
    const travel = part * length
    let nearest = Infinity
    const range = Math.min(h * .4, 360)
    for (const item of items) {
      const passed = item.anchor <= cursor
      if (passed !== item.passed) {
        item.passed = passed
        item.pin.classList.toggle('passed', passed)
      }
      const distance = Math.abs(item.anchor - start - travel)
      nearest = Math.min(nearest, distance)
      const gap = clamp((distance - 15) / 17)
      if (gap !== item.gap) {
        item.gap = gap
        item.pin.style.opacity = gap
      }
      reveal(item.copy, item.copyTop, h - top, lite ? range / 2 : range)
      if (!lite) reveal(item.frame, item.frameTop, h - top, Math.min(h * .55, item.frameHeight * .7 + h * .21), item.find)
    }
    // The sun grows at each stop, even when scrolling in reverse. No timer trails the gesture.
    const emphasis = lite ? 1 : 1 + .14 * clamp(1 - nearest / 68) ** 2
    progress.style.transform = 'scaleY(' + part + ')'
    sun.style.transform = 'translateY(' + travel + 'px) rotate(' + (lite ? 0 : travel / 5) + 'deg) scale(' + emphasis + ')'
  }
  function queue() {
    if (!frame && !document.hidden && !reduced.matches) frame = requestAnimationFrame(paint)
  }
  function offset(node) {
    // Layout offsets ignore the transforms and masks controlled by paint().
    let y = 0
    while (node && node !== list) {
      y += node.offsetTop
      node = node.offsetParent
    }
    return y
  }
  function measure() {
    // Inline albums change height as they open. Never attach the pin to the expanded gallery.
    for (const item of items) {
      item.copyTop = offset(item.copy || item.box)
      item.frameTop = offset(item.frame)
      item.frameHeight = item.frame?.offsetHeight || 0
      item.anchor = narrow.matches ? item.copyTop + 10 : offset(item.box) + item.box.offsetHeight / 2
    }
    start = items[0].anchor
    length = Math.max(0, items[items.length - 1].anchor - start)
    rail.style.top = start + 'px'
    rail.style.height = length + 'px'
    for (const item of items) item.pin.style.transform = 'translateY(' + (item.anchor - start - 6) + 'px)'
    queue()
  }
  const observer = new ResizeObserver(measure)
  observer.observe(list)
  for (const item of items) observer.observe(item.row)
  const options = { passive:true, signal }
  window.addEventListener('scroll', queue, options)
  window.addEventListener('resize', measure, options)
  window.addEventListener('pageshow', measure, options)
  document.addEventListener('visibilitychange', queue, options)
  reduced.addEventListener('change', measure, options)
  signal?.addEventListener('abort', () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    rail.remove()
    for (const {copy, frame, find} of items) {
      find?.style.removeProperty('--jr-wait')
      copy?.style.removeProperty('--jr-wait')
      frame?.style.removeProperty('--jr-wait')
    }
  }, {once:true})
  measure()
}
