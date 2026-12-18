import assert from "node:assert/strict";
import test from "node:test";
import { EVENT_PUBLIC_SLUGS } from "../functions/_lib/event-route-config.js";
import { findPublishedEvent, resolveEventHref, resolvePublicEventHrefEn, serializeEventRow } from "../functions/_lib/render.js";
import { onRequest as middleware } from "../functions/_middleware.js";

const ID = "code-happiness-giai-ma-hanh-phuc-8f9452";
const SLUG = "code-happiness";
const row = {
  id: ID, kind: "upcoming", status: "published", title: "Code Happiness",
  title_en: "Code Happiness", summary_en: "An evening by the fireplace",
  date: "2026-12-20", time: "17:30 – 19:30", location: "Hòa Lạc",
};
const db = (value = row) => ({
  prepare(sql) {
    assert.match(sql, /SELECT \* FROM events WHERE id = \? AND status = 'published'/);
    return { bind(id) { assert.equal(id, ID); return { first: async () => value }; } };
  },
});

test("public slug changes URLs but preserves immutable event ID", async () => {
  assert.equal(EVENT_PUBLIC_SLUGS[ID], SLUG);
  const ev = serializeEventRow(row);
  assert.equal(ev.id, ID);
  assert.equal(ev.slug, SLUG);
  assert.equal(resolveEventHref(ev), "/su-kien/code-happiness/");
  assert.equal(resolvePublicEventHrefEn(ev), "/en/events/code-happiness/");
  assert.equal((await findPublishedEvent(db(), SLUG)).id, ID);
  assert.equal((await findPublishedEvent(db(), ID)).slug, SLUG);
  assert.equal(await findPublishedEvent(db(null), SLUG), null);
});

test("old links permanently redirect to the short slug in both languages, retaining invitation query", async () => {
  for (const prefix of ["/su-kien/", "/en/events/"]) {
    const res = await middleware({
      request: new Request(`https://holarise.org${prefix}${ID}/?gui=An&ref=zalo`),
      env: { DB: db() },
      next: async () => { throw new Error("unexpected fallthrough"); },
    });
    assert.equal(res.status, 301);
    assert.equal(res.headers.get("Location"), `https://holarise.org${prefix}${SLUG}/?gui=An&ref=zalo`);
  }
});

test("a missing event does not redirect to a non-existent short URL", async () => {
  const res = await middleware({
    request: new Request(`https://holarise.org/su-kien/${ID}/`),
    env: { DB: db(null) },
    next: async () => { throw new Error("unexpected fallthrough"); },
  });
  assert.equal(res.status, 404);
});
