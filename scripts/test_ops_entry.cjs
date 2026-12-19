// Local review harness only. Never use a real admin session.
const assert=require('node:assert/strict')
const {chromium,webkit,launch}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8933)
async function run(engine,width){
 const b=await (launch?launch(engine):engine.launch())
 const p=await b.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390,isMobile:width===390,serviceWorkers:'block'})
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(7000)
 async function fit(label){
  await p.waitForTimeout(500)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,label)
  if(process.env.SNAP_DIR)await p.screenshot({path:process.env.SNAP_DIR+'/'+label+width+'.jpg',quality:82})
  console.log(width,label,'OK')
 }
 try{
  await p.goto(base+'/thu/#pair')
  await p.click('#demo')
  for(const f of p.frames().slice(1))await f.locator('.manage-actions').waitFor()
  await fit('pair')
  for(const [view,caption,selector,tag] of [
   ['admin','Sửa hoạt động','#event-dialog[open]','edit'],
   ['events','Quản lý hoạt động','#panel-events','events'],
   ['posts','Quản lý bài viết','#panel-posts','posts'],
   ['members','Danh sách thành viên','#panel-members','members'],
   ['vault','Quản lý album và Photobooth','#btn-new-album','albums']
  ]){
   await p.goto(base+(view==='vault'?'/media/':'/admin/')+'?view='+view+'&eventId=thu-da-cau')
   const link=p.locator('.manage-actions a').filter({hasText:caption})
   await link.waitFor()
   await fit('rise-'+view)
   await link.click()
   await p.locator(selector).waitFor()
   await fit(tag)
   if(view==='admin'){
    assert.match(await p.inputValue('#ev-title'),/Đá cầu/)
    await p.keyboard.press('Escape')
   }
   await p.locator('.ops-return:visible').first().click()
   await p.locator('main .manage-actions').waitFor()
  }
  await p.goto(base+'/admin/?tab=posts')
  await p.locator('#panel-posts').waitFor()
  await p.goto(base+'/media/?view=vault&album=father')
  await p.locator('.manage-actions a[href="/media/manage/?album=father"]').waitFor()
  await p.goto(base+'/media/?album=father')
  await p.locator('#ws-title').filter({hasText:'Cuộc đời của Cha'}).waitFor()
  await p.click('#btn-back-albums')
  await p.locator('#btn-new-album').waitFor()
  await fit('bookmarks')
  assert.deepEqual(errors,[])
 }catch(e){console.log(p.url(),errors,(await p.locator('body').innerText()).slice(0,300));throw e}
 finally{await b.close()}
}
;(async()=>{for(const [engine,width] of [[chromium,1440],[webkit,390]])await run(engine,width)})().catch(e=>{console.error(e);process.exitCode=1})
