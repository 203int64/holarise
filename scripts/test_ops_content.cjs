// Run only against a disposable, isolated scripts/preview_rise.py database.
const assert = require('node:assert/strict')
const {launch, chromium, webkit} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8931)

async function test(engine, width) {
  const browser = await (launch ? launch(engine) : engine.launch())
  const mobile = width === 390
  try {
    const p = await browser.newPage({viewport:{width,height:mobile?844:900}, isMobile:mobile, hasTouch:mobile})
    await p.route('**/*', r => r.request().url().startsWith(base+'/') ? r.continue() : r.abort())
    p.setDefaultTimeout(6500)
    const errors = []
    p.on('pageerror', e=> errors.push(e.message))
    const auth = await p.request.post(base+'/api/auth/login', {headers:{Origin:base}, data:{email:'demo@example.org',password:'Demo-Hola-09'}})
    assert.equal(auth.status(),200)
    async function fit() {
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
    }
    async function save(type,method) {
      const [res] = await Promise.all([
        p.waitForResponse(r => r.url().startsWith(base+'/api/admin/'+type+'s') && r.request().method()===method),
        p.click('#'+type+'-form button[type=submit]')
      ])
      assert.ok(res.ok(), (await res.text()).slice(0,250))
      await p.locator('#'+type+'-dialog').waitFor({state:'hidden'})
    }
    try {
      const admin = base+'/admin/manage/?tab='
      await p.goto(admin+'events')
      const draftTitle='Thư mời thử '+width+' '+Date.now()
      await p.click('#btn-new-event')
      await p.selectOption('#ev-status','draft')
      await p.fill('#ev-title',draftTitle)
      await p.fill('#ev-date','2030-10-13')
      await p.fill('#ev-time','15:00 – 17:00')
      await p.fill('#ev-location','Hòa Lạc')
      await p.fill('#ev-fee','0 đồng · Tự thanh toán đồ uống')
      await p.fill('#ev-summary','Hẹn bạn cùng trò chuyện sau giờ học.')
      await p.fill('#ev-seat-capacity','25')
      await p.fill('#ev-external-booked','4')
      await p.locator('details').filter({has:p.locator('#ev-title-en')}).locator('summary').click()
      await p.fill('#ev-title-en','An afternoon together')
      await p.fill('#ev-summary-en','Join us for an afternoon gathering.')
      await save('event','POST')
      await p.goto(base+'/admin/?view=events')
      await p.getByText(draftTitle,{exact:true}).click()
      await p.locator('#event-dialog[open]').waitFor()
      assert.equal(await p.inputValue('#ev-title-en'),'An afternoon together')
      assert.equal(await p.inputValue('#ev-external-booked'),'4')
      assert.equal(await p.inputValue('#ev-fee'),'0 đồng · Tự thanh toán đồ uống')
      await p.keyboard.press('Escape')
      console.log(width,'full draft round trip OK')
      await p.goto(admin+'events')
      const edit = p.locator('[data-edit-event="thu-da-cau"]')
      await p.locator('details.action-menu').filter({has:edit}).locator('summary').click()
      await edit.click()
      await p.waitForSelector('#ev-title')
      await fit()
      assert.match(await p.inputValue('#ev-title'), /Bản thử/)
      assert.equal(await p.inputValue('#ev-status'),'published')
      const original = await p.inputValue('#ev-location')
      const place = 'FPT · Hòa Lạc · Cổng '+width
      await p.fill('#ev-location', place)
      await save('event','PUT')
      await p.goto(base+'/su-kien/thu-da-cau/')
      await p.locator('main').getByText(place,{exact:true}).first().waitFor()
      console.log(width,'edited published event visible on invitation')
      await p.goto(admin+'events')
      await p.locator('details.action-menu').filter({has:edit}).locator('summary').click()
      await edit.click()
      await p.fill('#ev-location', original)
      await save('event','PUT')
      for (const [state,view] of [['postponed','postponed'],['cancelled','cancelled'],['closed','sold'],['','invite']]) {
        await p.goto(admin+'events')
        await p.click('[data-event-command="thu-da-cau"]')
        await p.click('#evcmd-tab-lifecycle')
        await p.selectOption('#evcmd-availability',state)
        const [update,refresh] = await Promise.all([
          p.waitForResponse(r=>r.request().method()==='PATCH' && r.url()===base+'/api/admin/events/thu-da-cau/command'),
          p.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/events' && r.request().method()==='GET'),
          p.click('#evcmd-lifecycle-form button[type=submit]')
        ])
        assert.ok(update.ok() && refresh.ok())
        await refresh.finished()
        await p.goto(base+'/su-kien/thu-da-cau/')
        await p.waitForSelector('body[data-ready]')
        assert.equal(await p.getAttribute('body','data-id'),view)
        if (state==='closed') assert.match(await p.innerText('main'),/Đã đóng giữ chỗ/)
      }
      console.log(width,'postpone, cancel, close, reopen OK')
      await p.goto(admin+'posts')
      await p.click('#btn-new-post')
      await fit()
      const slug = 'thu-bai-viet-'+width+'-'+Date.now()
      const title = 'Bản thử bài viết '+slug
      await p.fill('#post-title', title)
      await p.fill('#post-slug',slug)
      await p.selectOption('#post-status','draft')
      await p.fill('#post-excerpt','Buổi gặp của các bạn trẻ Hòa Lạc trên sân trường.')
      const story = 'Chúng mình gặp nhau bên hàng cây sau giờ học. Bạn đến một mình được đón ngay tại cổng trường và cùng tham gia đá cầu.'
      await p.fill('#post-content',story)
      await save('post','POST')
      console.log(width,'draft saved')
      await p.locator('article').filter({hasText:title}).locator('[data-edit-post]').click()
      assert.equal(await p.inputValue('#post-content'),story)
      await p.selectOption('#post-status','published')
      await save('post','PUT')
      await p.goto(base+'/hanh-trinh/'+slug+'/')
      await p.locator('main').getByText(story).first().waitFor()
      await p.goto(base+'/hanh-trinh/')
      await p.locator('main').getByText(title).first().waitFor()
      await fit()
      assert.deepEqual(errors,[])
      console.log(width,'post published, detail and listing OK')
    } catch (err) {
      console.error(width,p.url(),errors,await p.locator('body').innerText().then(s=>s.slice(-350)))
      throw err
    }
  } finally { await browser.close() }
}
;(async()=>{for(const [e,w] of [[chromium,1440],[webkit,390]])await test(e,w)})().catch(e=>{console.error(e);process.exitCode=1})
