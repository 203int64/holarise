// Run against a fresh scripts/preview_rise.py instance with local media storage only.
const {launch,chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
;(async()=>{
for (const [engine,width] of [[chromium,1440],[webkit,390]]) {
 const browser=await (launch ? launch(engine) : engine.launch())
 try {
 const opts={viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'}
 const p=await browser.newPage(opts),admin=await browser.newPage(opts),guest=await browser.newPage(opts)
 const addr='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8876)
 const errors=[]
 for(const page of [p,admin,guest]){
 await page.route('**/*',r=>r.request().url().startsWith(addr+'/')||r.request().url().startsWith('blob:'+addr+'/')?r.continue():r.abort())
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>errors.push(e.message))
 }
 const open=async(page,path)=>{await page.goto(addr+path);await page.waitForSelector('body[data-ready]')}
 await open(p,'/hanh-trinh/?view=upload')
 const login=p.locator('.authfold form').first()
 if(!await login.isVisible())await p.click('.authfold summary')
 await login.locator('input[type=text]').fill('minhanh@example.org')
 await login.locator('input[type=password]').fill('Demo-Hola-09')
 await login.locator('button.go').click()
 await login.locator('output.done9').waitFor()
 const album=await p.evaluate(async()=> (await read10('session&albums=1')).albums.find(a=>a.event_id==='thu-da-qua').id)
 const upload=p.locator('main form:has(input[type=file])')
 await upload.locator('select').selectOption(album)
 await upload.locator('input[type=file]').setInputFiles('assets/images/logo-mark.png')
 await upload.locator('input[type=checkbox]').check()
 const posted=p.waitForResponse(r=>r.url().includes('/photos')&&r.request().method()==='POST')
 await upload.locator('button.go').click()
 const r=await posted;assert.equal(r.status(),201)
 const {item}=await r.json()
 assert.equal(item.approvalStatus,'pending')
 console.log(width,'upload pending')
 await open(guest,'/hanh-trinh/')
 const visible=()=>guest.evaluate(async a=>(await read10('gallery&album='+a)).photos.map(p=>p.id),album)
 assert(!(await visible()).includes(item.id))
 const finder='.jr-print[data-event="'+album+'"] .jr-find'
 if(width===1440)assert.equal(await guest.locator(finder).count(),0,'an unapproved first photo does not enable the studio')
 await open(admin,'/admin/')
 await admin.evaluate(()=>live.request('auth/login',{email:'demo@example.org',password:'Demo-Hola-09'}))
 await open(admin,'/media/?view=moderate&album='+encodeURIComponent(album))
 assert.equal(await admin.locator('body').getAttribute('data-review-id'),item.id)
 await admin.locator('main form input[type=checkbox]').check()
 await admin.locator('main form select').selectOption({index:2})
 await admin.locator('main form button.go').click()
 await admin.locator('dialog[open]').getByText('Xác nhận',{exact:true}).click()
 await admin.waitForSelector('body[data-id=vault][data-ready]')
 assert((await visible()).includes(item.id))
 await guest.reload()
 await guest.waitForSelector('body[data-ready]')
 const key='[data-event="'+album+'"]'
 const photo='button[data-record="'+item.id+'"]'
 const entry=guest.locator('main a.ev-entry'+key)
 assert.equal(await entry.getAttribute('href'),'/su-kien/thu-da-qua/')
 await guest.locator(finder).click()
 const tile=guest.locator('.ev-finder .ev-option').filter({has:guest.locator('img[src*="'+item.id+'"]')})
 await tile.click()
 await guest.locator('.ev-download:enabled').waitFor()
 assert((await guest.locator('.ev-style[data-style=cinema][aria-pressed=true] img').getAttribute('src')).includes(item.id))
 await guest.locator('.ev-sharing .ev-close').click()
 await guest.locator('.ev-finder .ev-close').click()
 await entry.click()
 await guest.waitForURL(addr+'/su-kien/thu-da-qua/')
 await guest.locator('main .ev-film '+photo).click()
 const viewer=guest.locator('dialog.ev-viewer[open]')
 await viewer.locator('.photo-frame img').evaluate(i=>i.decode())
 await viewer.locator('.ev-close').click()
 await viewer.waitFor({state:'hidden'})
 console.log(width,'approved, guest event viewer OK')

 // Simulate only the signed-in album listing. Keep permissions and the approved image unchanged.
 const session=url=>url.origin===addr&&url.pathname==='/api/community'&&url.searchParams.get('view')==='session'&&url.searchParams.has('albums')
 for(const metadata of [{event_id:''},{visibility:'members_only'}]){
  await p.route(session,async route=>{
   const response=await route.fetch({maxRedirects:0})
   const json=await response.json()
   Object.assign(json.albums.find(a=>a.id===album),metadata)
   await route.fulfill({response,json})
  },{times:1})
  await open(p,'/hanh-trinh/')
  assert.equal(await p.locator('main a.ev-entry'+key).count(),0)
  assert.equal(await p.locator(finder).count(),0,'no public export button for a restricted or unrelated album')
  const row=p.locator('main details.moment'+key)
  await row.locator('summary').click()
  await row.locator(photo).click()
  await p.locator('dialog[open] .photo-frame img').evaluate(i=>i.decode())
 }
 assert.deepEqual(errors,[])
 console.log(width,'unlinked and restricted album fallback OK')
 }finally{await browser.close()}
}
})().catch(e=>{console.error(e);process.exitCode=1})
