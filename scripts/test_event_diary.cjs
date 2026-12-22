// Use scripts/preview_rise.py with REVIEW_DIARY=1 and REVIEW_VOICES=1.
// Only local GETs. Capture share intent without touching the OS or the user's clipboard.
const assert=require('node:assert/strict')
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8810)
const archive=require('../data/workshops.json').pastTopics.filter(topic=>topic.albumView)
async function check(engine,width){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({viewport:{width,height:width===320?568:844},hasTouch:width<500,isMobile:width<500,
   reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(7000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.route('**/*',r=>[base,'blob:'+base].some(prefix=>r.request().url().startsWith(prefix+'/'))&&r.request().method()==='GET'?r.continue():r.abort())
  await p.addInitScript(()=>{
   window.sent=[]
   // Check the whole QR plate, including its quiet zone, before JPEG compression.
   const fill=CanvasRenderingContext2D.prototype.fillRect
   CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
    if(this.canvas.width===1080&&this.canvas.height===1920&&this.fillStyle==='#fffdf6'&&w===h){
     window.storyMargins.push(this.canvas.height-y-h)
    }
    return fill.call(this,x,y,w,h)
   }
   window.storyMargins=[]
   Object.defineProperties(navigator,{
    share:{configurable:true,value:async data=>{
     if(window.cancelSend)throw new DOMException('cancel','AbortError')
     const file=data.files?.[0]
     window.sent.push(file?[file.type,file.name,file.size]:data)
    }},
    canShare:{value:({files})=>files?.[0] instanceof File},
    clipboard:{value:{writeText:async url=>{if(window.blockCopy)throw Error();window.copied=url}}}
   })
  })
  async function open(path){
   await p.goto(base+path)
   await p.waitForSelector('body[data-ready=true]')
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),path)
  }
  const q=s=>p.locator(s)
  const ready=async height=>{
   await p.waitForFunction(h=>{
    const img=document.querySelector('.ev-proof img')
    return img?.naturalWidth===1080&&img.naturalHeight===h&&document.querySelector('.ev-download:enabled')
   },height)
   assert(await q('.ev-sharing').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'sharing fits')
  }
  for(const en of [false,true]){
   const paths=archive.map(a=>a[en?'hrefEn':'href'])
   await open(en?'/en/journey/':'/hanh-trinh/')
   const entries=await q('main a.ev-entry').evaluateAll(all=>all.map(node=>node.pathname))
   for(const path of paths)assert.equal(entries.filter(url=>url===path).length,1,path+' linked once')
   const missingPhoto=(en?'/en/events/':'/su-kien/')+'thu-da-qua/'
   const card=q('main a.ev-entry[href="'+missingPhoto+'"]')
   assert.equal(await card.locator('time').getAttribute('datetime'),'2025-01-02')
   assert.equal(await card.locator('img').count(),0,'no borrowed cover for an event without photos')
   assert.equal(await q('.jr-feature').count(),1)
   assert.equal(await q('.jr-stories').isVisible(),false,'event diaries are not editorial posts')
   assert.equal(await q('.jr-links').isVisible(),false,'no jump to an empty section')
   assert.equal(await q('main .jr-find').count(),paths.length)
   assert.equal(await card.locator('.jr-find').count(),0)
   const find=q('main .jr-find').first()
   await find.press('Enter')
   const options=q('.ev-finder .ev-option')
   await options.nth(3).waitFor()
   assert.equal(await q('.ev-finder .ev-option:disabled').count(),0)
   const picked=await options.nth(3).locator('img').getAttribute('src')
   await options.nth(3).press('Enter')
   await ready(1920)
   assert.equal(await q('.ev-slot:visible img').getAttribute('src'),picked)
   assert.equal(await q('.ev-print').evaluate(node=>node.getAnimations().length),0)
   assert.equal(await q('.ev-customize input[type=checkbox]').isChecked(),false)
   assert.equal(await q('.ev-adjust').getAttribute('open'),null)
   assert(await q('.ev-download').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
   const download=await Promise.all([p.waitForEvent('download'),q('.ev-plain').click()])
   assert.match(download[0].suggestedFilename(),/-4\.jpg$/)
   assert.equal(await download[0].failure(),null)
   await q('.ev-crop').click()
   await ready(1920)
   await q('.ev-adjust summary').click()
   await q('.ev-shift input').fill('20')
   await ready(1920)
   await q('.ev-tag').click()
   assert.equal(await p.evaluate(()=>window.copied),'@holarise_org')
   await p.keyboard.press('Escape')
   await q('.ev-sharing').waitFor({state:'detached'})
   assert(await options.nth(3).evaluate(el=>el===document.activeElement))
   await p.keyboard.press('Escape')
   await q('.ev-finder').waitFor({state:'detached'})
   assert(await find.evaluate(el=>el===document.activeElement))
   const journey=en?'/en/journey/':'/hanh-trinh/'
   const {renderNewsCardsHtml}=await import('../functions/_lib/render.js')
   const story=renderNewsCardsHtml([{
    slug:'sample-story',title:en?'Test story':'Bài kiểm thử',categorySlug:'chuyen-chung-minh',
    category:en?'Our stories':'Chuyện chúng mình',author:'Test',image:'/assets/images/logo-mark.png',
    date:'2026-01-01',dateDisplay:'01/01/2026',excerpt:en?'Test content':'Nội dung kiểm thử'
   }],true,en?'en':'vi')
   await p.route(base+journey,async route=>{
    const response=await route.fetch()
    const end='<!-- CMS:NEWS_LIST:END -->'
    await route.fulfill({response,body:(await response.text()).replace(end,story+end)})
   },{times:1})
   await open(journey)
   const eventsBox=await q('.jr-meetings').boundingBox(),postsBox=await q('.jr-stories').boundingBox()
   assert(postsBox.y>=eventsBox.y+eventsBox.height,'stories follow all events on both layouts')
   assert.equal(await q('.jr-feed a').count(),1)
   assert.equal(await q('.jr-feed a').getAttribute('href'),journey+'sample-story/')
   await q('.jr-links a').last().click()
   await p.waitForFunction(()=>document.querySelector('.jr-stories').getBoundingClientRect().top<innerHeight)
   assert.deepEqual(await q('main a.ev-entry').evaluateAll(all=>all.map(node=>node.pathname)),entries)
   for(const path of paths){
    await open(path+'?ref=sample-private#top')
    await q('.ev-track').waitFor()
    const url='https://holarise.org'+path
    assert.equal(await q('link[rel=canonical]').getAttribute('href'),url)
    assert.equal(await q('meta[property="og:url"]').getAttribute('content'),url)
    assert((await q('.ev-journal').innerText()).length>90,path)
    assert.equal(await q('.ev-voices .ev-subtitle').textContent(),en?'Reflections':'Cảm nhận')
    if(path===paths[0]&&!en&&engine===chromium){
     const track=q('.ev-track')
     await track.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
     const box=await track.boundingBox(),y=box.y+box.height/2
     if(width<500){
      // Wait for native momentum to settle before switching input devices.
      await track.evaluate(el=>el.addEventListener('scrollend',()=>el.dataset.settled='1',{once:true}))
      const input=await p.context().newCDPSession(p)
      const touch=(type,x)=>input.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]})
      await touch('touchStart',270)
      for(let x=250;x>=50;x-=20){await touch('touchMove',x);await p.waitForTimeout(25)}
      await touch('touchEnd')
      await input.detach()
      await q('.ev-track[data-settled]').waitFor()
     }else{
      await p.mouse.move(620,y)
      await p.mouse.down()
      await p.mouse.move(130,y,{steps:12})
      await p.mouse.up()
     }
     await p.waitForSelector('.ev-tile.current:not(:first-child)')
     assert.equal(await q('dialog[open]').count(),0,'dragging should not launch the viewer')
    }
    await q('.ev-track').press('End')
    await p.waitForSelector('.ev-tile.current:last-child')
    assert(await q('.ev-track').evaluate(el=>getComputedStyle(el).backgroundImage.includes('data:image/svg')))
    await q('.ev-track').press('Home')
    if(engine===chromium&&!en&&path===paths[0]){
     await p.emulateMedia({reducedMotion:'no-preference'})
     await q('.ev-film-bar').evaluate(el=>{
      const [prev,next]=el.querySelectorAll('button')
      next.click();next.click();prev.click()
     })
     await p.emulateMedia({reducedMotion:'reduce'})
    }else await q('.ev-film-bar button').last().click()
    await q('.ev-tile.current:nth-child(2)').waitFor()
    await q('.ev-share').click()
    await ready(1920)
    assert.match(await q('.ev-picker span').innerText(),/^02 /)
    const frames=()=>q('.ev-slot:visible').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.photoIndex)))
    const active=()=>q('.ev-style[aria-pressed=true]').getAttribute('data-style')
    assert.equal(await active(),'cinema')
    assert.deepEqual(await frames(),[1])
    assert.equal(await q('.ev-customize input[type=checkbox]').isChecked(),false)
    await q('.ev-adjust summary').click()
    await q('[data-style=journal]').click()
    await ready(1920)
    assert.deepEqual(await frames(),[1,2])
    if(path===paths[0]){
     async function checkStoryMargin(style){
      const margins=await p.evaluate(()=>window.storyMargins.splice(0))
      assert(margins.length>0&&margins.every(px=>px>=400),style+' Story QR margin: '+margins)
     }
     await q('.ev-customize input[type=checkbox]').check()
     await ready(1920)
     await checkStoryMargin('journal')
     const modalSize=()=>q('.ev-sharing').evaluate(el=>[el.offsetWidth,el.offsetHeight])
     const size=await modalSize()
     await q('.ev-slot').nth(1).click()
     await q('.ev-option').nth(4).click()
     await ready(1920)
     assert.deepEqual(await frames(),[1,4])
     await q('[data-style=film]').click()
     await ready(1920)
     await checkStoryMargin('film')
     assert.deepEqual(await frames(),[1,4,3])
     await q('.ev-slot').first().click()
     await q('.ev-option').nth(4).click()
     await ready(1920)
     assert.deepEqual(await frames(),[4,1,3])
     await q('[data-style=cinema]').click()
     await ready(1920)
     await checkStoryMargin('cinema')
     assert.deepEqual(await frames(),[4])
     assert.deepEqual(await modalSize(),size)
     await q('.ev-zoom').click()
     await q('.ev-enlarged img').evaluate(i=>i.decode())
     await q('.ev-enlarged .ev-close').click()
     await q('.ev-note').fill('Hòa Lạc · 29 tháng 11')
     await q('.ev-customize input[type=checkbox]').uncheck()
     await q('[data-style=journal]').click()
     await ready(1920)
     assert.deepEqual(await frames(),[4,1])
     assert.equal(await q('.ev-note').inputValue(),'Hòa Lạc · 29 tháng 11')
     assert.equal(await q('.ev-customize input[type=checkbox]').isChecked(),false)
    }
    await q('.ev-format').last().click()
    await ready(1350)
    await q('.ev-send-image').click()
    await q('.ev-send-link').click()
    await q('.ev-copy-link').click()
    const [photo,link,copy]=await p.evaluate(()=>[...window.sent,window.copied])
    assert.equal(photo[0],'image/jpeg')
    assert.match(photo[1],/1080x1350\.jpg$/)
    assert(photo[2]>10000)
    assert.deepEqual(link,{url,title:await q('.ev-hero h1').textContent()})
    assert.equal(copy,url)
    await q('.ev-sharing .ev-close').click()
    if(path!==paths[0]||en)continue
    await q('.ev-tile.current').click()
    await q('.ev-viewer').press('ArrowRight')
    await q('.ev-viewer-share').click()
    await ready(1920)
    assert.match(await q('.ev-picker span').innerText(),/^03 /)
    assert.equal(await active(),'cinema')
    await q('.ev-adjust summary').click()
    assert.equal(await q('.ev-note').inputValue(),'')
    assert.equal(await q('.ev-customize input[type=checkbox]').isChecked(),false)
    await p.evaluate(()=>{
     window.cancelSend=true
     window.blockCopy=true
     const [portrait,post]=document.querySelectorAll('.ev-format')
     post.click();portrait.click();post.click()
    })
    await ready(1350)
    await q('.ev-send-image').click()
    assert.equal(await q('.ev-share-tools output').textContent(),'')
    await q('.ev-copy-link').click()
    assert.equal(await q('.ev-manual:visible').inputValue(),url)
    await q('.ev-sharing .ev-close').click()
    await q('.ev-viewer .ev-close').click()
    await p.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined}))
    await q('.ev-share').click()
    await ready(1920)
    assert.equal(await q('.ev-sharing .ev-send-link:visible,.ev-sharing .ev-send-image:visible').count(),0)
    const [download]=await Promise.all([p.waitForEvent('download'),q('.ev-download').click()])
    assert.match(download.suggestedFilename(),/1080x1920\.jpg$/)
    assert.equal(await download.failure(),null)
   }
   console.log(engine.name(),width,en?'EN':'VI',paths.length,'diaries, photos, canonical links and postcard exports OK')
  }
  // The device may be signed in. An unapproved or restricted image must never reach the strip.
  await p.route('**/api/programme?*',async r=>{
   const response=await r.fetch(),json=await response.json()
   json.past.find(ev=>ev.slug==='thu-da-qua').albumId='test-diary'
   await r.fulfill({response,json})
  })
  const gallery='**/api/community?view=gallery&album=test-diary'
  await p.route(gallery,r=>r.fulfill({json:{photos:[
   {id:'private',public:false,approval_status:'approved'},{id:'pending',public:true,approval_status:'pending'}
  ]}}))
  await open('/su-kien/thu-da-qua/')
  await q('.ev-share').click()
  await q('.ev-sharing .ev-send-link').click()
  assert.equal(await q('.ev-tile,.ev-download:visible').count(),0)
  assert.equal(await p.evaluate(()=>window.sent[0].url),'https://holarise.org/su-kien/thu-da-qua/')
  await p.unroute(gallery)
  await p.route(gallery,r=>r.fulfill({json:{photos:[
   {id:'approved-card',public:true,approval_status:'approved',filters:[100,100]},
   {id:'private',public:false,approval_status:'approved'}
  ]}}))
  await p.route('**/api/community?view=photo&id=approved-card',r=>r.fulfill({path:'assets/rise/img/f7.webp',contentType:'image/webp'}))
  await open('/su-kien/thu-da-qua/')
  await q('.ev-tile').first().waitFor()
  await q('.ev-find').click()
  await q('.ev-finder .ev-option').click()
  await ready(1920)
  assert.equal(await q('.ev-slot').count(),1)
  assert.equal(await q('.ev-picker').isVisible(),false)
  await q('[data-style=film]').click()
  await ready(1920)
  assert.equal(await q('[data-style=film] img').count(),1)
  assert.deepEqual(errors,[])
  console.log(engine.name(),width,'link-only and single-photo fallbacks OK')
 }finally{await browser.close()}
}
;(async()=>{
 for(const [engine,width] of [[chromium,1360],[webkit,390],[chromium,320]])await check(engine,width)
})().catch(err=>{console.error(err);process.exitCode=1})
