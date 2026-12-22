// Run against scripts/preview_rise.py in both Rise and Classic modes. Local GETs only.
const assert = require('node:assert/strict')
const {chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8810)

async function check(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport:{width:390,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block'
    })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => route.request().url().startsWith(base + '/') &&
      route.request().method() === 'GET' ? route.continue() : route.abort())
    for (const en of [false,true]) {
      const path = en ? '/en/about/' : '/gioi-thieu/'
      await page.goto(base + path)
      const classic = await page.locator('header.site-header').count() > 0
      const headings = page.locator(classic ? 'main .about-mv-item .value-num' : 'main .about-mv-card h3')
      await headings.first().waitFor()
      assert.deepEqual(await headings.allTextContents(), en
        ? ['01 · MISSION','02 · VISION'] : ['01 · SỨ MỆNH','02 · TẦM NHÌN'])
      if (!en) {
        const copy = await page.locator('main').innerText()
        assert.match(copy, /chúng tôi/i)
        assert.doesNotMatch(copy, /chúng mình/i)
      }
      const link = page.locator('footer .footer-account')
      const target = en ? '/en/join/?tab=member' : '/tham-gia/?tab=member'
      assert.equal(await link.getAttribute('href'),target)
      await page.evaluate(() => document.fonts.ready)
      for (const width of [1280,761,760,600,411,390,375,320]) {
        const label = engine.name()+' '+path+' '+width
        await page.setViewportSize({width,height:844})
        await page.evaluate(async () => {
          scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        })
        assert.equal((await link.innerText()).trim(),width<=760
          ? (en?'Account':'Tài khoản') : (en?'Member portal':'Cổng thành viên'),label)
        const usable = await link.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.width>0 && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight+1 &&
            document.documentElement.scrollWidth<=innerWidth+1 &&
            [r.left+2,r.left+r.width/2,r.right-2].every(x=>
              el.contains(document.elementFromPoint(x,r.top+r.height/2)))
        })
        assert(usable,label+' member link obscured or outside viewport')
      }
      await link.tap()
      await page.waitForURL(base + target)
      await page.locator('main input:not([type=hidden]):visible').first().waitFor()
      assert.equal(await page.locator('html').getAttribute('lang'),en?'en':'vi')
      console.log(engine.name(),path,'labels, copy, account link and login OK')
    }
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
}
Promise.all([check(chromium),check(webkit)]).catch(error=>{console.error(error);process.exitCode=1})
