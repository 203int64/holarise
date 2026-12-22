// Run against scripts/preview_rise.py with REVIEW_DIARY=1. Local GETs only.
const assert = require('node:assert/strict')
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8810)

async function check(engine, width) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport:{width,height:width < 600 ? 844 : 900}, isMobile:width < 600,
      hasTouch:width < 600, reducedMotion:'no-preference', serviceWorkers:'block',
    })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.route('**/*', route => route.request().url().startsWith(base + '/') &&
      route.request().method() === 'GET' ? route.continue() : route.abort())
    for (const path of ['/hanh-trinh/', '/en/journey/']) {
      await page.goto(base + path)
      await page.waitForSelector('body[data-ready=true] .jr-sun')
      await page.evaluate(() => document.fonts.ready)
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
      await page.route('**/assets/js/journey-timeline.js*', route => route.abort(), {times:1})
      await page.reload()
      await page.waitForSelector('body[data-ready=true] .journey-track')
      assert.equal(await page.locator('.jr-rail').count(), 0)
      assert.equal(await target.evaluate(node => getComputedStyle(node.querySelector('img')).opacity), '1')
      assert.equal(await rows.first().evaluate(node => getComputedStyle(node.querySelector('.moment-copy')).opacity), '1')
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
