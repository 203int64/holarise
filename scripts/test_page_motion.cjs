// Read-only checks against the local Rise preview.
const assert=require('node:assert/strict')
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8979)
async function test(engine,profile){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage(profile)
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')&&r.request().method()==='GET'?r.continue():r.abort())
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(base+'/')
  await p.waitForSelector('body[data-ready=true]')
  await p.waitForFunction(()=>document.querySelector('.slogan span').textContent==='đối thoại.',null,{timeout:7000})
  const results={}
  for(const selector of ['.photos4 .shot4','#programs .list article h3','#gallery .wall button']){
   const el=p.locator(selector).first()
   await el.evaluate(node=>node.scrollIntoView({behavior:'instant',block:'center'}))
   await p.waitForTimeout(110)
   results[selector]=await el.evaluate(node=>node.getAnimations().length)
   if(selector.includes('shot4')){
    assert(await el.evaluate(n=>n.getAnimations().some(a=>'rotate' in a.effect.getKeyframes()[0])))
   }
   await p.waitForTimeout(1100)
  }
  console.log(engine.name(),p.viewportSize().width,results)
  assert(await p.locator('#arrival .copy .word8').count()>1)
  await p.goto(base+'/hanh-trinh/')
  await p.waitForSelector('body[data-ready=true]')
  const row=p.locator('main details.moment').first()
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
  await p.goto(base+'/en/')
  await p.waitForSelector('body[data-ready=true]')
  assert.equal(await p.locator('#heroimg').evaluate(el=>el.getAnimations().length),0)
  assert.deepEqual(errors,[])
  assert(Object.values(results).every(n=>n>0))
 }finally{await browser.close()}
}
Promise.all([test(chromium,{viewport:{width:1885,height:1028}}),test(webkit,devices['iPhone 13'])]).catch(e=>{console.error(e);process.exitCode=1})
