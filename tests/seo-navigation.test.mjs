import assert from "node:assert/strict";
import test from "node:test";
import { renderHomePrimaryCta } from "../functions/_lib/home-primary-cta.js";
import { onRequest as middleware } from "../functions/_middleware.js";

const EVENT = { id: "new-event", slug: "new-event", titleEn: "A new gathering", summaryEn: "Details in English" };

test("home primary action distinguishes no dates, one open invitation and the full schedule", async () => {
  const href = (html) => html.match(/href="([^"]+)"/)[1];
  const counts = (row) => ({ prepare: () => ({ bind: () => ({ first: async () => row }) }) });

  assert.equal(href(await renderHomePrimaryCta(null, [])), "/hanh-trinh/");
  assert.equal(href(await renderHomePrimaryCta(null, [], "en")), "/en/journey/");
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

test("edge middleware enforces trailing slash 301 on public routes without breaking APIs, assets or member cards", async () => {
  const call = (url, method = "GET") => middleware({
    request: new Request(url, { method }),
    env: {},
    next: async () => new Response("ok", { status: 200 }),
  });

  const redirected = await call("https://holarise.org/gioi-thieu?utm_source=zalo");
  assert.equal(redirected.status, 301);
  assert.equal(redirected.headers.get("Location"), "https://holarise.org/gioi-thieu/?utm_source=zalo");

  const eventRedirect = await call("https://holarise.org/su-kien/code-happiness");
  assert.equal(eventRedirect.status, 301);
  assert.equal(eventRedirect.headers.get("Location"), "https://holarise.org/su-kien/code-happiness/");

  for (const keep of [
    "https://holarise.org/",
    "https://holarise.org/gioi-thieu/",
    "https://holarise.org/api/media/sample.jpg",
    "https://holarise.org/tv/HR-990101-99",
    "https://holarise.org/robots.txt",
    "https://holarise.org/llms.txt",
    "https://holarise.org/admin",
    "https://holarise.org/media",
    "https://holarise.org/404",
  ]) {
    const res = await call(keep);
    assert.equal(res.status, 200, `expected 200 for ${keep}`);
  }
  assert.equal((await call("https://holarise.org/api/registrations", "POST")).status, 200);
});

test("buildEventsJsonLd omits active EventScheduled for finished archive events", async () => {
  const { buildEventsJsonLd } = await import("../functions/_lib/render.js");
  const past = {
    id: "past-event",
    slug: "past-event",
    title: "Past Gathering",
    date: "2020-01-10",
    time: "18:00 – 20:00",
    location: "Hòa Lạc",
    summary: "Completed",
    fee: "Miễn phí",
  };
  const future = {
    ...past,
    id: "future-event",
    slug: "future-event",
    date: "2099-05-10",
  };
  assert.doesNotMatch(buildEventsJsonLd([past], "vi", { archive: true }), /EventScheduled/);
  assert.match(buildEventsJsonLd([future], "vi"), /EventScheduled/);
  assert.match(buildEventsJsonLd([{ ...past, closureReason: "cancelled" }], "vi", { archive: true }), /EventCancelled/);
});

test("dynamic llms.txt only publishes live D1 stories and events", async () => {
  const { onRequestGet: getLlms } = await import("../functions/llms.txt.js");
  const db = {
    prepare(sql) {
      return {
        all: async () => {
          if (sql.includes("FROM posts")) {
            return {
              results: [{
                slug: "live-story",
                title: "Câu chuyện thật",
                excerpt: "Tường thuật đã xuất bản tại Hòa Lạc.",
                date: "2026-12-01",
                status: "published",
              }],
            };
          }
          return {
            results: [{
              id: "live-event",
              slug: "live-event",
              title: "Buổi gặp sắp tới",
              title_en: "Upcoming Gathering",
              summary: "Tại Hòa Lạc",
              summary_en: "In Hoa Lac",
              date: "2099-05-10",
              time: "18:00 – 20:00",
              location: "Hòa Lạc",
              fee: "Miễn phí",
              status: "published",
            }],
          };
        },
      };
    },
  };
  const env = {
    DB: db,
    ASSETS: {
      fetch: async () => new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } }),
    },
  };
  const res = await getLlms({ request: new Request("https://holarise.org/llms.txt"), env });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /https:\/\/holarise\.org\/hanh-trinh\/live-story\//);
  assert.match(text, /https:\/\/holarise\.org\/su-kien\/live-event\//);
  assert.match(text, /https:\/\/holarise\.org\/en\/events\/live-event\//);
  assert.doesNotMatch(text, /holaheart-musicspace/);
});

test("dist robots.txt allows /api/media/ and public HTML wraps mailto links with email_off", async () => {
  const { readFileSync } = await import("node:fs");
  const robots = readFileSync(new URL("../dist/robots.txt", import.meta.url), "utf8");
  assert.ok(robots.indexOf("Allow: /api/media/") !== -1);
  assert.ok(robots.indexOf("Disallow: /api/") !== -1);
  assert.ok(robots.indexOf("Allow: /api/media/") < robots.indexOf("Disallow: /api/"));

  const home = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  const mailtoMatches = [...home.matchAll(/<a\b[^>]*href="mailto:phungsu@holarise\.org"[^>]*>/gi)];
  assert.ok(mailtoMatches.length >= 1);
  for (const m of mailtoMatches) {
    const before = home.slice(Math.max(0, m.index - 20), m.index);
    assert.ok(before.endsWith("<!--email_off-->"), `unprotected mailto link found before index ${m.index}`);
  }
});
