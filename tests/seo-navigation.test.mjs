import assert from "node:assert/strict";
import test from "node:test";
import { renderHomePrimaryCta } from "../functions/_lib/home-primary-cta.js";
import { onRequest as middleware } from "../functions/_middleware.js";

const EVENT = { id: "new-event", slug: "new-event", titleEn: "A new gathering", summaryEn: "Details in English" };

test("home primary action uses the schedule unless exactly one confirmed invitation is available", async () => {
  const href = (html) => html.match(/href="([^"]+)"/)[1];
  const counts = (row) => ({ prepare: () => ({ bind: () => ({ first: async () => row }) }) });

  assert.equal(href(await renderHomePrimaryCta(null, [])), "/lich-hoat-dong/");
  assert.equal(href(await renderHomePrimaryCta(null, [], "en")), "/en/schedule/");
  assert.equal(href(await renderHomePrimaryCta(null, [EVENT, EVENT])), "/lich-hoat-dong/");
  assert.equal(href(await renderHomePrimaryCta(null, [EVENT])), "/su-kien/new-event/");
  assert.equal(href(await renderHomePrimaryCta(null, [EVENT], "en")), "/en/events/new-event/");
  assert.equal(href(await renderHomePrimaryCta(null, [{ ...EVENT, summaryEn: "" }], "en")), "/en/schedule/");
  assert.equal(href(await renderHomePrimaryCta(null, [{ ...EVENT, rsvpClosed: true }])), "/lich-hoat-dong/");
  assert.equal(href(await renderHomePrimaryCta(counts(null), [{ ...EVENT, seatCapacity: 3 }])), "/lich-hoat-dong/");
  assert.equal(href(await renderHomePrimaryCta(counts({ cnt: 2 }), [{ ...EVENT, seatCapacity: 3, externalBooked: 1 }])), "/lich-hoat-dong/");
  assert.equal(href(await renderHomePrimaryCta(counts({ cnt: 1 }), [{ ...EVENT, seatCapacity: 3, externalBooked: 1 }])), "/su-kien/new-event/");
});

test("legacy story URLs redirect only to a published target when D1 is available", async () => {
  const invoke = (first, host = "holarise.org") => middleware({
    request: new Request(`https://${host}/tin-tuc/chuoi-am-nhac-ket-noi-holaheart-musicspace/?ref=archive`),
    env: { DB: { prepare: () => ({ bind: () => ({ first }) }) } },
    next: async () => new Response("Unexpected fallback", { status: 500 }),
  });

  const published = await invoke(async () => ({ slug: "holaheart-musicspace" }), "www.holarise.org");
  assert.equal(published.status, 301);
  assert.equal(published.headers.get("Location"), "https://holarise.org/hanh-trinh/holaheart-musicspace/?ref=archive");
  assert.equal((await invoke(async () => null)).status, 404);
  assert.equal((await invoke(async () => { throw new Error("D1 unavailable"); })).status, 503);
});

test("publication checks validate actual response signals and skip preview traffic", async () => {
  const { checkPublishedUrl, queueAutoIndexNow } = await import("../functions/_lib/analytics.js");
  const url = "https://holarise.org/hanh-trinh/new-story/";
  const html = `<head><link rel="canonical" href="${url}"><meta name="robots" content="index, follow"></head>`;
  assert.equal(await checkPublishedUrl(url, async () => new Response(html)), "");
  assert.equal(await checkPublishedUrl(url, async () => new Response("Not Found", { status: 404 })), "HTTP 404");
  assert.equal(await checkPublishedUrl(url, async () => new Response(html.replace(url, "https://holarise.org/"))), "Canonical sai hoặc thiếu");
  assert.equal(await checkPublishedUrl(url, async () => new Response(html, { headers: { "X-Robots-Tag": "noindex" } })), "Trang có noindex");
  let queued = false;
  queueAutoIndexNow({ request: new Request("http://localhost:8788/api/admin/posts"), env: { DB: {} }, waitUntil() { queued = true; } }, ["/hanh-trinh/new-story/"]);
  assert.equal(queued, false);
});
