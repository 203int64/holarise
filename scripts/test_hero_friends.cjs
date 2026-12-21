// Use freshly built dist and dist-rise served on loopback. No external API or sign-in needed.
const assert = require('node:assert/strict');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ports = [Number(process.env.HOME_PORT || 8823), Number(process.env.RISE_PORT || 8824)];

async function verify(browser, port) {
  const origin = 'http://127.0.0.1:' + port;
  const page = await browser.newPage({
    viewport: {width:390,height:844}, deviceScaleFactor:2, hasTouch:true,
    reducedMotion:'reduce', serviceWorkers:'block'
  });
  const errors = [], requests = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('request', request=>requests.push(request.url()));
  await page.route('**/*', route=>{
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({json:{upcoming:[],past:[]}});
    return route.continue();
  });
  await page.addInitScript(()=>{
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    window.heroDrawTimes = [];
    CanvasRenderingContext2D.prototype.clearRect = function(...args) {
      if (this.canvas.closest('.hero-friends')) window.heroDrawTimes.push(performance.now());
      return clear.apply(this,args);
    };
  });
  try {
    await page.goto(origin);
    if (port===ports[1]) await page.waitForSelector('body[data-ready=true]');
    const bundleRequests = () => requests.filter(x=>x.includes('/assets/js/hero-friends.js')).length;
    assert.equal(bundleRequests(),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForFunction(()=>window.heroDrawTimes.length>10);
    const next=page.locator('.hero-controls [data-next]');
    const pause=page.locator('.hero-controls [data-pause]');
    for (let i=0;i<7;i++) {
      assert.equal(await page.evaluate(()=>Number(localStorage.getItem('holarise-hero-next'))),(i+1)%7);
      if (i===0 || i===2 || i===6) {
        await page.waitForTimeout(i===6 ? 3950 : 600);
        const hz=await page.evaluate(async()=>{
          window.heroDrawTimes=[];
          await new Promise(resolve=>setTimeout(resolve,2500));
          const t=window.heroDrawTimes;
          return (t.length-1)*1000/(t[t.length-1]-t[0]);
        });
        assert.ok(hz>0);
        console.log(browser.browserType().name(),port,'scene',i+1,'Canvas draws/s',hz.toFixed(2));
      }
      await next.tap();
    }
    await pause.tap();
    await page.waitForTimeout(100);
    const n=await page.evaluate(()=>window.heroDrawTimes.length);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(()=>window.heroDrawTimes.length),n);
    await pause.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(n=>window.heroDrawTimes.length>n,n);
    if (port===ports[0]) {
      // Soft navigation can restore serialized canvas markup without its JS controller.
      await page.locator('.front-cover .btn').click();
      await page.waitForSelector('main:not(:has(.front-cover))');
      const before=await page.evaluate(()=>window.heroDrawTimes.length);
      await page.goBack();
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await page.waitForFunction(n=>window.heroDrawTimes.length>n,n);
      assert.equal(await page.locator('.hero-friends canvas').count(),1);
    }
    assert.equal(bundleRequests(),1);
    assert.equal(requests.some(url=>url.includes('.mp4')),false);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

(async()=>{
  for (const engine of [chromium,webkit]) {
    const browser = await engine.launch();
    try { for (const port of ports) await verify(browser,port); }
    finally { await browser.close(); }
  }
})().catch(error=>{console.error(error);process.exitCode=1});
