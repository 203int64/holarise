// Run only against a fresh, isolated instance of scripts/preview_rise.py.
const assert = require('node:assert/strict')
const { chromium, webkit, launch } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8810)

async function journey(engine, width) {
  const browser = await (launch ? launch(engine) : engine.launch())
  const narrow = width === 390
  const page = await browser.newPage({ viewport: {width, height: narrow ? 844 : 860}, isMobile:narrow, hasTouch:narrow })
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)console.log(width,r.url(),r.status())})
  const check = async id=>{
    await page.waitForSelector('body[data-ready][data-id="'+id+'"]')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' overflow')
    assert.deepEqual(errors,[])
    console.log(width,id)
  }
  async function visit(path,id){
    await page.goto(base+path)
    await check(id)
  }
  async function click(selector,id){
    await page.locator(selector).first().click()
    await check(id)
  }
  async function form(values,id,root='main'){
    const fields=page.locator(root+' form').first().locator('input:visible,textarea:visible,select:visible')
    for (let i=0;i<await fields.count();i++){
      const f=fields.nth(i), type=await f.evaluate(x=>x.type)
      if(type==='checkbox')await f.check()
      else if(type==='select-one'){if(values[i]!=null)await f.selectOption({index:values[i]})}
      else if(values[i]!=null)await f.fill(values[i])
    }
    await page.locator(root+' form :is(button.go,button[type=submit])').first().click()
    if(id)await check(id)
    else await page.locator(root+' form output.done9').first().waitFor()
  }
  try {
    await visit('/','home')
    await click('#primary','upcoming')
    await click('a[data-programme="thu-da-cau"]','invite')
    await click('main [data-go=reserve]','reserve')
    await page.locator('main form button.go').click()
    assert(await page.locator('main .issue').count()>=1)
    const unique=Date.now().toString()
    await form(['An '+width,'09'+unique.slice(-8)],'confirmed')
    await click('main [data-go=calendar]','calendar')
    const download=page.waitForEvent('download')
    await page.locator('main a[download]').click()
    const file=await download
    assert.equal(file.suggestedFilename(),'HolaRise.ics')
    await visit('/tham-gia/?view=register&eventId=thu-da-cau','register')
    await form(['An '+width,'an'+unique+'@example.org','Test-Hola-'+unique],'account')
    await page.reload()
    await check('account')
    const session=()=>page.evaluate(()=>fetch('/api/community?view=session').then(r=>r.json()))
    assert.equal((await session()).bookings.length,1)
    await click('main [data-go=apply]','apply')
    await form([0,'Đón bạn mới'],'pending')
    assert.equal((await session()).application,'apply')
    await visit('/hanh-trinh/?view=reflection','reflection')
    await form([0,'Một buổi chiều',0])
    assert.equal((await session()).notes.length,1)
    await visit('/hanh-trinh/?view=reflection','reflection')
    await form([0,'Cảm ơn',1])
    assert.equal((await session()).notes.length,1)
    await visit('/','home')
    await page.locator('.propose').first().click()
    await form(['Lan Anh','HolaRise','test'+unique+'@example.org'],null,'#proposal')
    assert(!(await page.locator('#proposal output').innerText()).includes('Chưa'))
    for(const [slug,id] of [['thu-du-cho','sold'],['thu-hoan','postponed'],['thu-huy','cancelled'],['thu-dong','sold'],['thu-da-qua','after']]){
      await visit('/lich-hoat-dong/?view=reserve&eventId='+slug,id)
      assert.equal(await page.locator('main form').count(),0)
    }
    await visit('/en/schedule/','en-upcoming')
    await click('[data-programme=thu-da-cau]','en-invite')
    await click('main [data-go=en-reserve]','en-reserve')
    await visit('/admin/?view=admin','staff')
    await form(['demo@example.org','Demo-Hola-09'],'admin')
    await click('.tools [data-go=events]','events')
    await visit('/admin/?view=tasks&eventId=thu-da-cau','tasks')
    const btn=page.locator('[data-task]').first()
    const initial=await btn.getAttribute('aria-pressed')
    await btn.click()
    await page.waitForFunction(v=>document.querySelector('[data-task]').getAttribute('aria-pressed')!==v,initial)
    await page.reload()
    await check('tasks')
    assert.notEqual(await btn.getAttribute('aria-pressed'),initial)
  } catch(e) {
    console.error(width,page.url(),errors,await page.locator('body').innerText().then(x=>x.slice(0,470)))
    throw e
  } finally {await browser.close()}
}
;(async()=>{await journey(chromium,1440);await journey(webkit,390)})().catch(e=>{console.error(e);process.exitCode=1})
