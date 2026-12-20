// Run against a fresh scripts/preview_rise.py instance with local media storage only.
const {launch,chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
;(async()=>{
for (const [engine,width] of [[chromium,1440],[webkit,390]]) {
 const browser=await (launch ? launch(engine) : engine.launch())
 try {
 const opts={viewport:{width,height:844},isMobile:width===390,hasTouch:width===390}
 const p=await browser.newPage(opts),admin=await browser.newPage(opts),guest=await browser.newPage(opts)
 const addr='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8876)
 const errors=[]
 for(const page of [p,admin,guest]){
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
 await guest.locator('details[data-event="'+album+'"] summary').click()
 await guest.locator('button[data-record="'+item.id+'"]').click()
 await guest.locator('dialog[open] img').first().evaluate(i=>i.decode())
 assert.deepEqual(errors,[])
 console.log(width,'approved, guest lightbox OK')
 }finally{await browser.close()}
}
})().catch(e=>{console.error(e);process.exitCode=1})
