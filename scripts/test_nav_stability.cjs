// Run against a local preview with REVIEW_PORT. No production traffic.
const assert = require('node:assert/strict')
const { chromium, webkit, launch } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8970)

async function checkReveal(page, path, label) {
  await page.setViewportSize({width:390,height:844})
  await page.goto(base + path)
  const toggle = page.locator('#hamb,[data-nav-toggle]')
  const panel = page.locator('#rise-nav,.mobile-drawer')
  await page.evaluate(() => scrollTo({top:300,behavior:'instant'}))
  const logoAt = percent => page.waitForFunction(n =>
    parseFloat(getComputedStyle(document.querySelector('.brand-glyph-canvas')).maskPosition) === n, percent)
  await logoAt(78)
  const origin = await toggle.boundingBox()
  const scroll = await page.evaluate(() => scrollY)
  // Reverse a partially drawn circle, then reopen before the previous exit ends.
  const reveal = await panel.evaluate(node => {
    const btn = document.querySelector('#hamb,[data-nav-toggle]')
    const circle = () => node.getAnimations().find(a => a.transitionProperty === 'clip-path')
    btn.click()
    const anim = circle()
    if (!anim) throw new Error('Expected a circular reveal')
    anim.pause()
    anim.currentTime = anim.effect.getTiming().duration * .25
    const mid = getComputedStyle(node).clipPath
    btn.click()
    const closed = getComputedStyle(node).clipPath
    const inert = node.inert
    btn.click()
    return {mid,closed,inert}
  })
  const radius = css => parseFloat(css.split('(')[1])
  assert.ok(radius(reveal.mid)>0 && radius(reveal.mid)<142, label+' '+reveal.mid)
  assert.ok(Math.abs(radius(reveal.mid)-radius(reveal.closed))<1, label+' reversed in place')
  assert.equal(reveal.inert, true, label)
  await logoAt(0)
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('#rise-nav,.mobile-drawer')).clipPath.startsWith('circle(142%'))
  assert.deepEqual(await toggle.boundingBox(), origin, label)
  assert.equal(await page.locator('main').evaluate(el=>el.inert),true,label)
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.equal(await toggle.evaluate(el=>el===document.activeElement),true,label)
  assert.equal(await page.evaluate(() => scrollY),scroll,label+' kept reading position')
  await logoAt(78)
  await page.emulateMedia({reducedMotion:'reduce'})
  await toggle.click()
  assert.equal(await panel.evaluate(el=>getComputedStyle(el).transitionDuration),'0s',label)
  assert.equal(await panel.isVisible(),true,label)
  await page.setViewportSize({width:1024,height:740})
  await page.waitForFunction(()=>!document.querySelector('main').inert &&
    !document.body.style.overflow && !document.documentElement.style.overflow)
  assert.equal(await page.locator('header nav').evaluate(el=>el.inert),false,label)
  assert.equal(await toggle.getAttribute('aria-expanded'),'false',label)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:844,height:390})
  await page.evaluate(()=>document.documentElement.dataset.motion='lite')
  await toggle.click()
  const timing = await panel.evaluate(el=>[
    parseFloat(getComputedStyle(el).transitionDuration),
    parseFloat(getComputedStyle(el.querySelector('button,a')).transitionDuration)
  ])
  assert.deepEqual(timing,[.2,0],label+' lightweight reveal')
  const summary = panel.locator('summary').first()
  await summary.click()
  await panel.locator('a').last().focus()
  await summary.focus()
  await page.waitForFunction(()=>{
    const box=document.activeElement.getBoundingClientRect()
    return box.top>=75 && box.bottom<=innerHeight
  })
  await toggle.click()
  await panel.waitFor({state:'hidden'})
}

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
            const journeyBar = header.matches('body[data-page=journey] header.sc:not(.on-dark)')
            if ((!journeyBar && style.backgroundColor !== 'rgba(0, 0, 0, 0)') || style.backgroundImage !== 'none') {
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
              return parseFloat(getComputedStyle(canvas).maskPosition) === (top ? 78 : 0) &&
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
          await drawer.waitFor({state:'hidden'})
        }
      }
      console.log(engine.name(), path, 'stable')
    }
    for (const path of ['/gioi-thieu/', '/en/about/']) await checkReveal(page,path,engine.name()+' '+path)
    console.log(engine.name(),'VI + EN menu reversals, focus, wordmark, reduced motion and resize OK')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
Promise.all([check(chromium),check(webkit)]).catch(e=>{console.error(e);process.exitCode=1})
