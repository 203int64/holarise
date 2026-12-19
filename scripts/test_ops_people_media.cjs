// Use only with scripts/preview_rise.py and a disposable database. Creates a draft album.
const assert = require('node:assert/strict')
const { chromium, webkit, launch } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const port = Number(process.env.REVIEW_PORT || 8931)
assert(Number.isInteger(port) && port > 1024 && port < 65536)
const base = 'http://127.0.0.1:' + port

async function members(p, stamp) {
  await p.goto(base + '/admin/manage/?tab=members')
  const edit = p.locator('[data-edit-member="local-demo"]')
  const menu = p.locator('details.action-menu').filter({has:edit})
  await menu.locator('summary').click()
  await edit.click()
  const org = p.locator('#mem-org')
  const original = await org.inputValue()
  const save = async value => {
    await org.fill(value)
    const [r] = await Promise.all([
      p.waitForResponse(r => r.url().endsWith('/api/admin/members/local-demo') && r.request().method() === 'PATCH'),
      p.locator('#member-editor-form button[type=submit]').click()
    ])
    assert(r.ok(), 'Save member HTTP ' + r.status())
    await p.locator('#member-dialog').waitFor({state:'hidden'})
  }
  await save(stamp)
  await p.reload()
  await p.locator('#members-admin-container').getByText(stamp,{exact:false}).first().waitFor()
  await menu.locator('summary').click()
  await edit.click()
  assert.equal(await org.inputValue(),stamp)
  await save(original)
  await p.locator('[data-member-360="local-demo"][data-member-360-tab=journey]').click()
  await p.locator('#member-360-dialog[open]').waitFor()
  await p.locator('#m360-tab-security').click()
  assert.equal(await p.locator('#m360-tab-security').getAttribute('aria-selected'),'true')
}

async function media(p, stamp) {
  await p.goto(base + '/media/manage/')
  await p.locator('#btn-open-photobooth').click()
  await p.locator('#photobooth-dialog[open]').waitFor()
  await p.locator('#photobooth-dialog [data-close-dialog]').first().click()
  await p.locator('#btn-new-album').click()
  await p.locator('#af-title').fill(stamp)
  await p.locator('#af-status').selectOption('draft')
  const [r] = await Promise.all([
    p.waitForResponse(r => r.url().endsWith('/api/admin/albums') && r.request().method() === 'POST'),
    p.locator('#album-form-submit').click()
  ])
  assert(r.ok(),'Create album HTTP ' + r.status())
  await p.locator('#view-workspace').waitFor()
  await p.locator('#ws-title').filter({hasText:stamp}).waitFor()
  await p.locator('#btn-back-albums').click()
  await p.locator('[data-album-filter=draft]').click()
  await p.locator('#album-search').fill(stamp)
  const album = p.locator('.album-card').filter({hasText:stamp})
  await album.locator('[data-edit-album]').click()
  assert.equal(await p.locator('#af-title').inputValue(),stamp)
  assert.equal(await p.locator('#af-status').inputValue(),'draft')
}

async function run(engine,width){
  const b = await (launch ? launch(engine) : engine.launch())
  try {
    const ctx = await b.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'})
    await ctx.route('**/*', r=>r.request().url().startsWith(base+'/') ? r.continue() : r.abort())
    const login = await ctx.request.post(base+'/api/auth/login',{headers:{Origin:base},maxRedirects:0,data:{email:'demo@example.org',password:'Demo-Hola-09'}})
    assert(login.ok(),'Demo account login HTTP ' + login.status())
    for(const test of [members,media]){
      const p = await ctx.newPage()
      p.setDefaultTimeout(6500)
      const errors = []
      p.on('pageerror', e=>errors.push(e.message))
      try {
        await test(p,'HolaRise QA '+width+' '+Date.now())
        assert.deepEqual(errors,[])
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow')
        console.log(width,test.name,'OK')
      } catch(e) {
        console.error(width,test.name,p.url(),errors,e)
        process.exitCode=1
      } finally { await p.close() }
    }
  } finally {await b.close()}
}

;(async()=>{await run(chromium,1440);await run(webkit,390)})()
