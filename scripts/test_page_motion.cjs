// Read-only checks against the local Rise preview.
const assert=require('node:assert/strict')
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8979)
async function checkAccordion(p,row){
  await row.evaluate(n=>n.scrollIntoView({behavior:'instant',block:'center'}))
  await p.waitForTimeout(900)
  const summary=row.locator('summary').first()
  await summary.focus()
  await p.keyboard.press('Enter')
  assert(await row.evaluate(n=>n.getAnimations().some(a=>'height' in a.effect.getKeyframes()[0])))
  await p.waitForTimeout(90)
  await p.keyboard.press('Enter')
  await p.waitForTimeout(60)
  await p.keyboard.press('Enter')
  await p.waitForTimeout(550)
  assert(await row.evaluate(n=>n.open&&!n.style.overflow&&n.querySelector('summary')===document.activeElement))
  await p.keyboard.press('Enter')
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForTimeout(350)
  assert(await row.evaluate(n=>!n.open&&!n.style.overflow))
  await summary.click()
  assert(await row.evaluate(n=>n.open&&!n.getAnimations().length))
}
async function test(engine,profile){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({...profile,serviceWorkers:'block'})
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')&&r.request().method()==='GET'?r.continue():r.abort())
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(base+'/')
  await p.waitForSelector('body[data-ready=true]')
  const initial=await p.locator('.slogan span').first().textContent()
  await p.waitForFunction(before=>{
   const copy=document.querySelector('.slogan span')?.textContent.trim()
   return copy&&copy!==before.trim()
  },initial,{timeout:7000})
  const results={}
  for(const selector of ['.photos4 .shot4','#programs .list article h3','#gallery .wall button']){
   const el=p.locator(selector).first()
   await el.evaluate(node=>node.scrollIntoView({behavior:'instant',block:'center'}))
   await p.waitForTimeout(110)
   if(profile.isMobile&&selector.includes('#programs')){
    const progress=async fraction=>el.evaluate(async (node,fraction)=>{
     const row=node.closest('article'), svg=row.querySelector('svg')
     const span=Math.min(160,innerHeight*.22,row.offsetHeight)
     const y=scrollY+svg.getBoundingClientRect().top+svg.getBoundingClientRect().height/2
     scrollTo({top:y-innerHeight+36+span*fraction,behavior:'instant'})
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
     return Array.from(document.querySelectorAll('#programs article svg'),icon=>{
      const animations=icon.getAnimations({subtree:true})
      return animations[0]?.currentTime/Math.max(...animations.map(a=>a.effect.getComputedTiming().endTime))
     })
    },fraction)
    const mid=await progress(.5)
    assert(Math.abs(mid[0]-.5)<.02&&mid[1]===0&&mid[2]===0,JSON.stringify(mid))
    await p.waitForTimeout(300)
    assert.deepEqual(await progress(.5),mid)
    const later=await progress(1.5)
    assert(later[0]===1&&later[1]>0&&later[2]===0,JSON.stringify(later))
    assert.deepEqual(await progress(.5),mid)
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.waitForFunction(()=>!document.querySelector('#programs .art').getAnimations({subtree:true}).length)
    await p.emulateMedia({reducedMotion:'no-preference'})
    await p.waitForFunction(()=>document.querySelector('#programs .art').getAnimations({subtree:true}).length>0)
    results[selector]=1
   }else results[selector]=await el.evaluate(node=>node.getAnimations().length)
   if(selector.includes('shot4')){
    assert(await el.evaluate(n=>n.getAnimations().some(a=>'rotate' in a.effect.getKeyframes()[0])))
   }
   await p.waitForTimeout(1100)
  }
  console.log(engine.name(),p.viewportSize().width,results)
  assert(await p.locator('#arrival .copy .word8').count()>1)
  await p.goto(base+'/hanh-trinh/')
  await p.waitForSelector('body[data-ready=true]')
  const event='/su-kien/cuoc-doi-cua-cha/'
  const published=process.env.REVIEW_DIARY==='1'||await p.evaluate(href=>window.programme.past.some(ev=>ev.href===href),event)
  const row=p.locator('main details.moment').first()
  if(await row.count())await checkAccordion(p,row)
  else assert(published,'unlinked albums must still open in place')
  await p.emulateMedia({reducedMotion:'reduce'})
  const paths=['/hanh-trinh/holaheart-musicspace/']
  if(published)paths.push(event)
  for(const path of paths){
   const entry=p.locator('main a.ev-entry[href="'+path+'"]')
   assert.equal(await entry.count(),1,path)
   assert.equal(await p.locator('main .jr-feed a[href="'+path+'"]').count(),0,'no duplicate article')
   await entry.press('Enter')
   await p.waitForURL(base+path)
   await p.waitForSelector('body[data-ready=true]')
   const tile=p.locator('main .ev-film .ev-tile:visible').first()
   await tile.press('Enter')
   const viewer=p.locator('dialog.ev-viewer[open]')
   await viewer.locator('.photo-frame img').evaluate(el=>el.decode())
   const counter=viewer.locator('.ev-counter')
   const first=await counter.textContent()
   await p.keyboard.press('ArrowRight')
   assert.notEqual(await counter.textContent(),first,'next photo')
   await p.keyboard.press('Escape')
   await viewer.waitFor({state:'hidden'})
   console.log(engine.name(),path,'keyboard navigation OK')
   await p.goto(base+'/hanh-trinh/')
   await p.waitForSelector('body[data-ready=true]')
  }
  await p.goto(base+'/en/')
  await p.waitForSelector('body[data-ready=true]')
  assert.equal(await p.locator('#heroimg').evaluate(el=>el.getAnimations().length),0)
  assert.deepEqual(errors,[])
  assert(Object.values(results).every(n=>n>0))
 }finally{await browser.close()}
}
Promise.all([test(chromium,{viewport:{width:1885,height:1028}}),test(webkit,devices['iPhone 13']),test(chromium,devices['Pixel 5'])]).catch(e=>{console.error(e);process.exitCode=1})
