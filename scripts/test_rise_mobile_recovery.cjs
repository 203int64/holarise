// Use the isolated events from scripts/preview_rise.py. No forms are sent.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:" + Number(process.env.REVIEW_PORT || 8810);

async function check(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block",
      viewport: {width: 320, height: 640}
    });
    page.setDefaultTimeout(7000);
    await page.route("**/*", route => {
      const req = route.request();
      return req.url().startsWith(origin + "/") && req.method() === "GET" ? route.continue() : route.abort();
    });
    for (const en of [false, true]) {
      const path = en ? "/en/schedule/?view=en-reserve" : "/lich-hoat-dong/?view=reserve";
      const url = origin + path + "&eventId=thu-da-cau";
      await page.route("**/api/programme*", r => r.fulfill({status: 503, json: {}}), {times: 1});
      await page.goto(url);
      await page.getByRole("button", {name: en ? "Try again" : "Thử tải lại"}).tap();
      await page.waitForSelector("main form input[type=tel]");
      assert.equal(page.url(), url);
      assert.match(await page.locator("main h1").innerText(), en ? /shuttlecock/i : /đá cầu/i);
      await page.locator("main form button.go").tap();
      assert.deepEqual(await page.locator("main form .issue").allTextContents(), en
        ? ["Enter your name.", "Enter your phone or Zalo number."]
        : ["Nhập tên bạn.", "Nhập số điện thoại hoặc Zalo."]);
      for (const next of [url, origin + (en ? "/en/" : "/")]) {
        await page.goto(next);
        await page.waitForSelector("body[data-ready=true]");
        const layout = await page.evaluate(async () => {
          await document.fonts.ready;
          const items = Array.from(document.querySelectorAll("body *"), el =>
            [el, parseFloat(getComputedStyle(el).fontSize)]);
          for (const [el, size] of items) el.style.setProperty("font-size", size * 2 + "px", "important");
          return [document.documentElement.scrollWidth, innerWidth];
        });
        assert.equal(layout[0], layout[1], next);
      }
    }
    console.log(engine.name(), "PASS");
  } finally {
    await browser.close();
  }
}
Promise.all([check(chromium), check(webkit)]).catch(error => {console.error(error); process.exitCode = 1;});
