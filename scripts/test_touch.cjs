// Only use scripts/preview_rise.py with its isolated, synthetic calendar.
const assert = require('node:assert/strict')
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8810)

async function checkPhoto(page, engine, open) {
  // Chromium dispatches browser touch input. WebKit uses the same coordinates
  // with DOM events, which test our handler but cannot verify native iOS zoom.
  const cdp = engine === chromium ? await page.context().newCDPSession(page) : null
  async function gesture(y, from, to) {
    async function send(type, xs) {
      const touchPoints = xs.map((x, id) => ({ x, y, id }))
      if (cdp) return cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      await page.evaluate(({ type, touchPoints }) => {
        const target = document.querySelector('dialog[open] .photo-frame img')
        const event = new Event(type.toLowerCase(), { bubbles: true, cancelable: true })
        const touches = touchPoints.map(p => ({ clientX: p.x, clientY: p.y }))
        Object.assign(event, { touches, changedTouches: touches.length ? touches : window.lastTouches })
        window.lastTouches = touches
        target.dispatchEvent(event)
      }, { type, touchPoints })
    }
    await send('touchStart', from)
    for (let i = 1; i <= 8; i++) {
      await send('touchMove', from.map((x, j) => x + (to[j] - x) * i / 8))
      await page.waitForTimeout(24)
    }
    await send('touchEnd', [])
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  }

  if (cdp) {
    await open('/')
    await gesture(360, [158, 232], [55, 335])
  }
  await open('/hanh-trinh/')
  const path = '/su-kien/cuoc-doi-cua-cha/'
  const diary = process.env.REVIEW_DIARY === '1' ||
    await page.evaluate(href => window.programme.past.some(ev => ev.href === href), path)
  let tile
  if (diary) {
    await page.locator(`main a.ev-entry[href="${path}"]`).tap()
    await page.waitForURL(base + path)
    await page.waitForSelector('body[data-ready=true]')
    tile = page.locator('main .ev-film .ev-tile:visible').first()
  } else {
    const album = page.locator('main details.moment[data-event="father"]')
    await album.locator('summary').tap()
    tile = album.locator('button[data-photo]:visible').first()
  }
  await tile.tap()
  const viewer = page.locator(diary ? 'dialog.ev-viewer[open]' : 'dialog[open]')
  const image = viewer.locator('.photo-frame img')
  await image.evaluate(el => el.decode())
  const box = await image.boundingBox()
  const y = box.y + box.height / 2
  const scroll = await page.evaluate(() => scrollY)
  const counter = viewer.locator(diary ? '.ev-counter' : 'p')
  const first = await counter.textContent()
  const pinch = () => gesture(y, [158, 232], [55, 335])
  await pinch()
  const large = await image.boundingBox()
  assert(large.width > box.width * 3)
  await gesture(y, [264], [120])
  assert((await image.boundingBox()).x < large.x - 50, 'pan within the magnified photo')
  await gesture(y, [55, 335], [174, 216])
  assert.equal((await image.boundingBox()).width, box.width)
  assert.equal(await counter.textContent(), first, 'a pinch or pan must not change photos')
  await gesture(y, [295], [95])
  assert.notEqual(await counter.textContent(), first, 'swipe at original scale')
  await image.evaluate(el => el.decode())
  await pinch()
  await viewer.locator(diary ? '.ev-close' : ':scope > button').first().tap()
  await image.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => scrollY), scroll)
  await tile.tap()
  await image.evaluate(el => el.decode())
  assert.equal((await image.boundingBox()).width, box.width, 'fresh zoom after reopen')
  assert.equal(await counter.textContent(), first, 'reopen the original photo')
  console.log(engine.name(), diary ? 'event diary' : 'album', 'pinch, pan and swipe OK')
}

async function check(engine, device) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ ...devices[device], serviceWorkers: 'block' })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', r => r.request().url().startsWith(base + '/') &&
      r.request().method() === 'GET' ? r.continue() : r.abort())
    async function open(path) {
      await page.goto(base + path)
      await page.waitForSelector('body[data-ready]')
      await page.evaluate(() => document.fonts.ready)
    }
    async function control(selector) {
      const el = page.locator(selector).first()
      await el.waitFor()
      const style = await el.evaluate(node => {
        const s = getComputedStyle(node)
        return [s.webkitTapHighlightColor, s.webkitUserSelect || s.userSelect]
      })
      assert.deepEqual(style, ['rgba(0, 0, 0, 0)', 'none'], selector)
      return el
    }
    async function editable(selector) {
      const field = page.locator(selector).first()
      await field.tap()
      await field.fill('HolaRise')
      await field.selectText()
      assert.deepEqual(await field.evaluate(el => [
        parseFloat(getComputedStyle(el).fontSize) >= 16, el.selectionStart, el.selectionEnd,
        window.visualViewport.scale
      ]), [true, 0, 8, 1], selector)
    }

    for (const path of ['/', '/en/']) {
      await open(path)
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction), 'pan-x pan-y')
      await control('#primary')
      const menu = await control('#hamb')
      await menu.tap()
      const label = await control('header nav summary')
      await control('header nav button')
      // Double-click over the first word, not the empty middle of the row.
      await label.dblclick({ position: { x: 28, y: 28 } })
      assert.equal(await page.evaluate(() => getSelection().toString()), '')
      await menu.tap()
      assert.equal(await menu.getAttribute('aria-expanded'), 'false')
      await (await control('.ask-launch')).tap()
      await control('.ask-tabs button')
      await editable('.ask-panel textarea:visible')
      await page.locator('.ask-panel .dismiss').tap()
      for (const selector of ['.hero h1', 'footer a[href^="mailto:"]', 'footer a[href^="tel:"]']) {
        assert.notEqual(await page.locator(selector).first().evaluate(el =>
          getComputedStyle(el).webkitUserSelect || getComputedStyle(el).userSelect), 'none', selector)
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    await open('/lich-hoat-dong/?view=reserve&eventId=thu-da-cau')
    await editable('main form input[type="text"]')
    await control('main form .go')
    await checkPhoto(page, engine, open)
    assert.deepEqual(errors, [])
    console.log(engine.name(), device, 'PASS')
  } finally { await browser.close() }
}
Promise.all([check(webkit, 'iPhone 13'), check(chromium, 'Pixel 5')])
  .catch(e => { console.error(e); process.exitCode = 1 })
