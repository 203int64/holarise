// Run against scripts/preview_rise.py with REVIEW_DIARY=1. Local GETs only.
const assert = require('node:assert/strict')
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8810)

async function check(engine, width) {
  const browser = await engine.launch()
  try {
    const opts = {
      viewport:{width,height:width < 600 ? 844 : 900}, isMobile:width < 600,
      hasTouch:width < 600, reducedMotion:'no-preference', serviceWorkers:'block',
    }
    const errors = []
    const freshPage = async () => {
      const page = await browser.newPage(opts)
      page.setDefaultTimeout(8000)
      page.on('pageerror', err => errors.push(err.message))
      await page.route('**/*', route => route.request().url().startsWith(base + '/') &&
        route.request().method() === 'GET' ? route.continue() : route.abort())
      return page
    }
    for (const path of ['/hanh-trinh/', '/en/journey/']) {
      const page = await freshPage()
      // Hold hydration until after the first real paint. Check identity, text
      // and layout, so a transient legacy list cannot pass the final-state test.
      let resume
      const paused = new Promise(resolve => { resume = resolve })
      await page.route('**/assets/rise/router.js*', async route => {
        await paused
        await route.continue()
      }, {times:1})
      await page.goto(base + path, {waitUntil:'commit'})
      const first = page.locator('.jr-events .journey-track .ev-entry').first()
      await first.waitFor()
      // WebKit can defer document.fonts.ready until all deferred scripts run.
      await page.waitForFunction(() => document.querySelector('.jr-print .stack img')?.naturalWidth > 0 &&
        document.fonts.status === 'loaded')
      assert.equal(await page.locator('body[data-ready=true]').count(),0)
      const before = await page.evaluate(() => {
        window.firstLinks = [...document.querySelectorAll('.jr-events .ev-entry')]
        return window.firstLinks.map(a => [a.pathname, a.innerText, a.offsetTop, a.offsetHeight])
      })
      assert(before.length >= 4)
      const pins = await page.locator('.jr-events .journey-track > .moment').evaluateAll(rows =>
        rows.map(row => [getComputedStyle(row).overflowX, getComputedStyle(row, '::after').width]))
      assert(pins.length >= 5 && pins.every(([overflow, width]) => overflow === 'visible' && width === '12px'),
        'every initial pin is visible in the gutter, including events without a photo')
      assert.equal(await page.locator('.jr-events .jr-find').count(),4)
      resume()
      await page.waitForSelector('body[data-ready=true] .jr-sun')
      assert.deepEqual(await page.evaluate(() =>
        [...document.querySelectorAll('.jr-events .ev-entry')].map((a,i) =>
          [a === window.firstLinks[i] && a.pathname, a.innerText, a.offsetTop, a.offsetHeight])), before)
      await page.evaluate(() => document.fonts.ready)
      assert(await page.locator('.journey-track .moment-copy, .journey-track .stack').evaluateAll(nodes =>
        nodes.every(n => n.getBoundingClientRect().top >= innerHeight ||
          Number(n.style.getPropertyValue('--jr-wait')) === 0)), 'never hide content after the first paint')
      const rows = page.locator('.journey-track > .moment')
      assert.equal(await page.locator('.jr-pin').count(), await rows.count())
      const dates = await page.locator('.journey-track time').evaluateAll(all => all.map(t => t.dateTime))
      assert.deepEqual(dates, [...dates].sort().reverse())
      // Use an interior shot, far enough from the first pin that the rail is in motion.
      const target = page.locator('.journey-track .stack:has(img)').nth(2)
      const top = await target.evaluate(node => node.getBoundingClientRect().top + scrollY)
      const stateAt = y => target.evaluate(async (node, pos) => {
        window.scrollTo({top:pos, behavior:'instant'})
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const scale = sel => new DOMMatrix(getComputedStyle(document.querySelector(sel)).transform)
        return {
          y:scrollY, fill:scale('.jr-progress').d, sun:scale('.jr-sun').f,
          wait:Number(node.style.getPropertyValue('--jr-wait')),
          mask:getComputedStyle(node).clipPath, top:node.getBoundingClientRect().top+scrollY,
        }
      }, y)
      const h = page.viewportSize().height
      const start = await stateAt(top - h * .95)
      const mid = await stateAt(top - h * .8)
      const stop = await stateAt(top - h * .4)
      assert(start.sun < mid.sun && mid.sun < stop.sun, 'sun follows scroll position ' + JSON.stringify([start,mid,stop]))
      assert(start.fill < mid.fill && mid.fill < stop.fill, 'rail fills in both intermediate frames')
      assert(start.wait > mid.wait && mid.wait > stop.wait && stop.wait === 0, 'photo reveals continuously')
      assert.notEqual(start.mask, mid.mask)
      assert(Math.abs(start.top - stop.top) < 1, 'no movement of the link target')
      await page.waitForTimeout(260)
      assert.deepEqual(await stateAt(stop.y), stop, 'no catch-up after the gesture stops')
      assert.deepEqual(await stateAt(mid.y), mid, 'reverse scroll restores the same frame')
      await page.emulateMedia({reducedMotion:'reduce'})
      assert.equal(await target.evaluate(node => getComputedStyle(node).clipPath), 'none')
      assert.equal(await page.locator('.jr-sun').isVisible(), false)
      await page.emulateMedia({reducedMotion:'no-preference'})
      await page.waitForSelector('.jr-sun')
      assert.deepEqual(await stateAt(mid.y), mid)
      await page.close()
      // Use an empty module cache and block both the preload and the import.
      const fallback = await freshPage()
      await fallback.route('**/assets/js/journey-timeline.js*', route => route.abort())
      await fallback.goto(base + path)
      await fallback.waitForSelector('body[data-ready=true] .journey-track')
      assert.equal(await fallback.locator('.jr-rail').count(), 0)
      const track = fallback.locator('.journey-track')
      assert.equal(await track.locator('.stack img').nth(2).evaluate(node => getComputedStyle(node).opacity), '1')
      assert.equal(await track.locator('.moment-copy').first().evaluate(node => getComputedStyle(node).opacity), '1')
      await fallback.close()
    }
    // A stalled session must not hold up the public links or add private rows.
    const stalled = await freshPage()
    let release
    const hold = new Promise(resolve => { release = resolve })
    await stalled.route('**/api/community?view=session&albums=1*', async route => {
      await hold
      await route.abort()
    }, {times:1})
    try {
      const pending = stalled.waitForRequest('**/api/community?view=session&albums=1*')
      await stalled.goto(base + '/hanh-trinh/', {waitUntil:'domcontentloaded'})
      await pending
      const first = stalled.locator('.jr-events .ev-entry').first()
      assert(await first.isVisible())
      const href = await first.getAttribute('href')
      await stalled.waitForSelector('body[data-ready=true] .jr-events .ev-entry')
      assert.equal(await first.getAttribute('href'),href)
      assert.equal(await stalled.locator('.jr-more').count(),0)
    } finally {
      release()
      await stalled.close()
    }
    assert.deepEqual(errors, [])
    console.log(engine.name(), width, 'VI + EN timeline, reversal, reduced motion and module fallback OK')
  } finally {
    await browser.close()
  }
}

;(async () => {
  for (const engine of [chromium,webkit]) for (const width of [390,1440]) await check(engine,width)
})().catch(error => { console.error(error); process.exitCode = 1 })
