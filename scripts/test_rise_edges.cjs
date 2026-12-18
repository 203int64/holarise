// Use an isolated, fresh scripts/preview_rise.py instance. This consumes one test seat.
const assert = require('node:assert/strict')
const {chromium,webkit,launch}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base='http://127.0.0.1:'+Number(process.env.REVIEW_PORT||8816)
async function test(){
 const browsers=[]
 try {
  const pages=await Promise.all([chromium,webkit].map(async(engine,i)=>{
   const b=await (launch?launch(engine):engine.launch())
   browsers.push(b)
   const p=await b.newPage({viewport:i?{width:390,height:844}:{width:1440,height:860},isMobile:!!i,hasTouch:!!i})
   p.setDefaultTimeout(8000)
   await p.route('**/api/programme?*',r=>r.abort())
   await p.goto(base+'/lich-hoat-dong/')
   await p.waitForSelector('body[data-ready]')
   assert.match(await p.locator('main').innerText(),/Chưa tải được lịch/)
   await p.unroute('**/api/programme?*')
   await p.reload()
   await p.waitForSelector('body[data-ready][data-id=upcoming]')
   await p.goto(base+'/lich-hoat-dong/?view=reserve&eventId=thu-cho-cuoi')
   await p.waitForSelector('body[data-ready][data-id=reserve]')
   const name=p.locator('main input[type=text]').first()
   await name.fill('Khách '+i)
   await p.locator('main input[type=tel]').fill('090616161'+i)
   await p.route('**/api/reserve',r=>r.abort())
   await p.locator('main form button.go').click()
   await p.waitForSelector('main output.done9')
   assert.match(await p.locator('main output').innerText(),/gián đoạn/)
   assert.equal(await name.inputValue(),'Khách '+i)
   await p.unroute('**/api/reserve')
   console.log(i?'WebKit':'Chromium','offline schedule, reload, interrupted reservation and retained form OK')
   return p
  }))
  const results=await Promise.all(pages.map(async p=>{
   const response=p.waitForResponse(r=>r.url().endsWith('/api/reserve'))
   await p.locator('main form button.go').click()
   const status=(await response).status()
   await p.waitForSelector('body[data-ready][data-id='+(status===201?'confirmed':'sold')+']')
   await p.reload()
   await p.waitForSelector('body[data-ready][data-id='+(status===201?'confirmed':'sold')+']')
   return status
  }))
  assert.deepEqual(results.sort(),[201,409])
  console.log('One seat, two browsers, one accepted, one sold out. Reload verified.')
 } finally {await Promise.all(browsers.map(b=>b.close()))}
}
test().catch(e=>{console.error(e);process.exitCode=1})
