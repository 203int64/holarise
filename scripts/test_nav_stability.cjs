// Run against a local preview with REVIEW_PORT. No production traffic.
const assert = require('node:assert/strict')
const { chromium, webkit, launch } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8970)

async function check(engine) {
  const browser = await (launch ? launch(engine) : engine.launch())
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => route.request().url().startsWith(base + '/') &&
      route.request().method() === 'GET' ? route.continue() : route.abort())
    for (const path of ['/', '/en/', '/gioi-thieu/', '/lich-hoat-dong/', '/hanh-trinh/', '/tham-gia/']) {
      await page.goto(base + path)
      await page.evaluate(() => document.fonts.ready)
      const classic = await page.locator('header.site-header').count() > 0
      const toggle = page.locator(classic ? '[data-nav-toggle]' : '#hamb')
      const nav = page.locator(classic ? '.main-nav' : 'header nav')
      for (const width of (path === '/' || path === '/en/' ?
        [1920, 1440, 1024, 981, 980, 768, 390, 375, 320] : [1280, 375])) {
        await page.setViewportSize({ width, height: 740 })
        const mobile = width <= 980
        const label = engine.name() + ' ' + path + ' ' + width
        const frames = await page.evaluate(async mobile => {
          const header = document.querySelector('header')
          const items = [header.querySelector('.brand-part'), ...(mobile ?
            [header.querySelector('#hamb,[data-nav-toggle]')] :
            header.querySelectorAll('nav > a:not(.drawer-en),nav > button,nav > details > summary'))]
          const result = []
          for (const top of [0, 47, 49, 47, 49, 150, 600, 48, 0]) {
            scrollTo({top, behavior:'instant'})
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const style = getComputedStyle(header)
            if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none') {
              throw new Error('Opaque navigation at scroll position ' + top + ': ' + style.background)
            }
            result.push(items.map(el => {
              const {x,y,width,height} = el.getBoundingClientRect()
              return [x,y,width,height].map(n => Math.round(n))
            }))
          }
          return result
        }, mobile)
        assert.equal(frames[0].length, mobile ? 2 : 6, label)
        for (const frame of frames) {
          assert.deepEqual(frame, frames[0], label)
          let right = 0
          for (const [x,y,w,h] of frame) {
            assert(x >= right && y >= 0 && w > 0 && h > 0 && x+w <= width+1, label+' '+JSON.stringify(frame))
            right = x+w
          }
        }
        assert.equal(await nav.isVisible(), !mobile, label)
        assert.equal(await toggle.isVisible(), mobile, label)
        if (path === '/' && mobile) {
          for (const top of [150, 0]) {
            await page.evaluate(top => scrollTo({top, behavior:'instant'}), top)
            await page.waitForFunction(top => {
              const canvas = document.querySelector('header .brand-glyph-canvas')
              const brand = canvas.closest('.brand,.brand-link')
              return getComputedStyle(canvas,'::after').opacity === (top ? '0' : '1') &&
                getComputedStyle(brand,'::before').opacity === (top ? '1' : '0')
            }, top)
          }
          await toggle.click()
          const drawer = classic ? page.locator('.mobile-drawer') : nav
          await drawer.waitFor({state:'visible'})
          await drawer.locator('summary').first().click()
          await drawer.locator('details[open] a').first().waitFor({state:'visible'})
          assert.equal(await page.locator('.ask-launch:visible').count(), 0, label)
          await page.keyboard.press('Escape')
          if (await toggle.getAttribute('aria-expanded') === 'true') await page.keyboard.press('Escape')
          assert.equal(await toggle.getAttribute('aria-expanded'), 'false', label)
        }
      }
      console.log(engine.name(), path, 'stable')
    }
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
Promise.all([check(chromium),check(webkit)]).catch(e=>{console.error(e);process.exitCode=1})
