// Only scripts/preview_rise.py with disposable D1 + KV.
const assert = require('node:assert/strict')
const {chromium,webkit,devices} = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:' + Number(process.env.REVIEW_PORT || 8986)
async function test(engine,profile) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({...profile,serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>[base,'blob:'+base].some(origin=>r.request().url().startsWith(origin+'/')) ? r.continue() : r.abort())
    const open = async path=>{
      await page.goto(base+path)
      await page.waitForSelector('body[data-ready=true]')
    }
    await open('/')
    if (profile.hasTouch) await page.tap('.ask-launch')
    else await page.click('.ask-launch')
    await page.waitForTimeout(350)
    const focus = ()=>page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle)
    console.log('pointer',await focus())
    assert.equal(await focus(),'none')
    await page.keyboard.press('Tab')
    const ring = await page.evaluate(()=>{
      const el = document.activeElement
      return [el.tagName, getComputedStyle(el).outlineStyle, getComputedStyle(el).boxShadow]
    })
    console.log('keyboard',ring)
    assert(ring[1] !== 'none' || ring[2] !== 'none')
    await open('/admin/')
    await page.evaluate(()=>live.request('auth/login',{email:'demo@example.org',password:'Demo-Hola-09'}))
    await open('/admin/?view=admin')
    await page.getByRole('link',{name:'Chỉnh ảnh website'}).click()
    await page.waitForSelector('#visual-page')
    const manage = async ()=>{
      await page.goto(base+'/admin/manage/?tab=settings&subtab=visuals')
      await page.waitForSelector('#visual-page')
    }
    const hero = page.locator('[data-visual-slot="hero"]')
    const save = async ()=>{
      const response = page.waitForResponse(r=>r.url().endsWith('/api/admin/visuals') && r.request().method()==='PUT')
      await page.click('#btn-save-visuals')
      const result = await (await response).json()
      assert(result.ok, result.message)
      await page.waitForSelector('#btn-save-visuals:enabled')
      return result.visuals.rise
    }
    const upload = page.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith('/api/admin/media'))
    await hero.locator('input[type=file]').setInputFiles('assets/rise/img/a17.webp')
    assert((await upload).ok())
    await page.waitForFunction(()=>document.getElementById('vis-url-hero').value.startsWith('/api/media/'))
    await hero.locator('[data-open-crop]').click()
    await page.waitForSelector('#image-crop-dialog[open]')
    await page.click('#crop-confirm-btn')
    await page.waitForSelector('#image-crop-dialog[open]',{state:'hidden'})
    const adjust = async (name,value)=>hero.locator('[data-axis="'+name+'"]').evaluate((el,v)=>{
      el.value = v
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },value)
    await adjust('x',18)
    await hero.locator('[data-frame-device]').selectOption('m')
    await adjust('my',76)
    await hero.locator('summary').click()
    await page.fill('#vis-alt-hero','Ảnh “thử”')
    await page.fill('#vis-alt-en-hero','Test picture')
    await page.selectOption('#visual-page','Hành trình')
    await page.selectOption('#visual-page','Trang chủ')
    assert.equal(await page.locator('#vis-alt-hero').inputValue(),'Ảnh “thử”')
    const width = await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth])
    console.log('editor',width)
    assert(width[0]<=width[1])
    const saved = await save()
    assert(saved.hero.url.startsWith('/api/media/'))
    assert.equal(saved.hero.x,18)
    assert.equal(saved.hero.my,76)
    for (const path of ['/?fresh=1','/en/?fresh=1']) {
      await open(path)
      const photo = await page.locator('#heroimg').evaluate(el=>[el.getAttribute('src'),el.alt,getComputedStyle(el).objectPosition,el.naturalWidth])
      console.log('public',path,photo)
      assert.deepEqual(photo.slice(0,3),[saved.hero.url,path.startsWith('/en/')?'Test picture':'Ảnh “thử”',profile.hasTouch?'73% 76%':'18% 38%'])
      assert(photo[3]>0)
    }
    await manage()
    await hero.locator('[data-visual-reset]').click()
    assert.deepEqual(await save(),{})
    await open('/?fresh=1')
    assert.equal(await page.locator('#heroimg').getAttribute('src'),'/assets/rise/img/music.webp')
    if (!profile.hasTouch) await checkSharedPhotos(page, open)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
}
// Verify scope across full page loads and subviews, including the non-tracked media entrance.
async function checkSharedPhotos(page, open) {
  const put = rise => page.evaluate(async rise => {
    const response = await fetch('/api/admin/visuals', {
      method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({rise})
    })
    return response.status
  }, rise)
  assert.equal(await put({hero:{url:'/api/media/edit-unapproved.jpg'}}),400)
  assert.equal(await put({hero:{url:'https://example.com/photo.webp'}}),400)
  const shared = '/assets/rise/img/a29.webp', local = '/assets/rise/img/f2.webp'
  const settings = {
    'asset-a17':{url:shared,alt:'Ảnh chung',altEn:'Shared photo',x:80,y:70},
    'home-a17-1':{url:local,alt:'Ảnh riêng',altEn:'Local',x:15,y:40},
    'media-m8-1':{url:local},'contact-a27-1':{url:local},'heart-m6-1':{url:local},
    'not-found-p8-1':{url:local}
  }
  assert.equal(await put(settings),200)
  try {
    for (const [path,key,url] of [
      ['/?fresh=1','home-a17-1',local],['/en/?fresh=1','home-a17-2',shared],
      ['/gioi-thieu/?fresh=1','about-a17-1',shared],
      ['/tham-gia/?view=contact','contact-a27-1',local],['/en/join/?view=en-contact','contact-a27-1',local],
      ['/gioi-thieu/?view=heart','heart-m6-1',local],['/media/','media-m8-1',local],
      ['/missing-photo-page/','not-found-p8-1',local]
    ]) {
      await open(path)
      const img = page.locator('[data-rise-photo="'+key+'"]').first()
      assert.equal(await img.getAttribute('src'),url,path)
      console.log('photo override', path, 'PASS')
    }
  } finally {
    assert.equal(await put({}),200)
  }
}
;(async()=>{
  await test(chromium,{viewport:{width:1366,height:880}})
  await test(webkit,devices['iPhone 13'])
})()
