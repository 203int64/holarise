// Run on scripts/preview_rise.py with a fresh Rise build. No production requests.
const assert=require('node:assert/strict')
const {chromium,webkit,launch}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const data=require('../data/site.json')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8970)
const pairs=[
 ['about','/gioi-thieu/','/en/about/'],
 ['policy','/chinh-sach/','/en/privacy/'],
 ['partner','/tham-gia/','/en/join/'],
 ['faq','/gioi-thieu/?view=faq','/en/about/?view=en-faq'],
 ['contact','/tham-gia/?view=contact','/en/join/?view=en-contact'],
 ['login','/tham-gia/?view=login','/en/join/?view=en-join']
]
async function run(engine,width){
 const b=await (launch?launch(engine):engine.launch())
 try{
  const p=await b.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390})
  p.setDefaultTimeout(6000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  await p.route('**/*',r=>r.request().url().startsWith(base+'/')&&r.request().method()==='GET'?r.continue():r.abort())
  for(const [name,vi,en] of pairs){
   await p.goto(base+vi)
   for(const english of [false,true]){
    await p.waitForSelector('body[data-ready]')
    const key=english?({login:'en-join',policy:'en-privacy'}[name]||'en-'+name):name
    assert.equal(await p.locator('body').getAttribute('data-id'),key)
    const site=english?data.en:data
    if(name==='about'){
     const cards=p.locator('main .public-grid:not(.voices)')
     assert.deepEqual(await cards.evaluateAll(nodes=>nodes.map(n=>n.children.length)),[2,4,5,6])
     const text=await p.locator('main').innerText()
     for(const line of [site.philosophy.mission,site.philosophy.vision,...[...site.philosophy.coreValues,...site.principles,...site.sdgs].flatMap(obj=>[obj.title,obj.description]),...site.sdgs.map(s=>s.code)])assert(text.includes(line),line)
    }
    if(name==='policy'){
     for(const summary of await p.locator('main .qa summary').all()){
      // Let each disclosure finish moving before targeting the next one in WebKit.
      await summary.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await p.evaluate(async()=>{
       await document.fonts.ready
       await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      })
      const settle=()=>summary.evaluate(el=>Promise.allSettled(el.closest('details').getAnimations().map(a=>a.finished)))
      await settle()
      if(width===390)await summary.tap()
      else await summary.click()
      await settle()
      assert(await summary.evaluate(el=>el.closest('details').open))
     }
     const text=await p.locator('main').innerText()
     for(const term of [data.contact.email,data.contact.phoneDisplay,...(english?['journal','Anonymous','minor','language','blur','contributions']:['Nhật ký','ẩn danh','chưa thành niên','ngôn ngữ','làm mờ','nguồn lực'])])assert(text.includes(term),term)
     assert.equal(await p.locator('main a[href="mailto:'+data.contact.email+'"]').count(),1)
     assert.equal(await p.locator('main ul:empty').count(),0)
    }
    if(name==='faq'){
     assert.equal(await p.locator('main summary').count(),8)
     for(const item of site.faqs)await p.getByText(item.question,{exact:true}).waitFor()
    }
    if(name==='contact')assert.equal(await p.locator('main a[href="mailto:'+data.contact.email+'"]').count(),1)
    if(name==='partner'){
     await p.locator('main a[data-go="'+(english?'en-join':'login')+'"]').waitFor()
     await p.locator('main .propose').click()
     await p.locator('#proposal[open]').waitFor()
     await p.locator('#proposal .proposal-x').click()
     await p.locator('#proposal[open]').waitFor({state:'hidden'})
    }
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
    if(process.env.SNAP_DIR){
     await p.evaluate(()=>{for(const img of document.images)img.loading='eager'})
     for(let y=0;y<await p.evaluate(()=>document.body.scrollHeight);y+=680){
      await p.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y)
      await p.waitForTimeout(100)
     }
     await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
     await p.waitForTimeout(850)
     await p.screenshot({path:process.env.SNAP_DIR+'/'+key+width+'.jpg',quality:83,fullPage:true,animations:'disabled'})
    }
    console.log(width,key,'OK')
    await p.locator('footer .lang-switch:visible').first().click()
    const destination=new URL(english?vi:en,base)
    await p.waitForURL(url=>url.origin===base && url.pathname===destination.pathname &&
     url.searchParams.get('view')===destination.searchParams.get('view'))
    if(name==='login')console.log(width,'account route',p.url())
   }
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
}
Promise.allSettled([run(chromium,1440),run(webkit,390)]).then(results=>{
 for(const r of results)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1}
})
