import test from "node:test";
import assert from "node:assert/strict";
import {
  isEdgeCacheableHtmlRequest,
  buildEdgeCacheKey,
  EDGE_HTML_TTL_SECONDS,
} from "../functions/_lib/edge-cache.js";

test("Edge HTML cache allows anonymous public editorial routes and bypasses stateful/auth routes", () => {
  assert.ok(EDGE_HTML_TTL_SECONDS >= 30 && EDGE_HTML_TTL_SECONDS <= 120);

  const allowUrls = [
    "https://holarise.org/",
    "https://holarise.org/gioi-thieu/",
    "https://holarise.org/lich-hoat-dong/",
    "https://holarise.org/chinh-sach/",
    "https://holarise.org/en/",
    "https://holarise.org/en/schedule/",
  ];

  for (const href of allowUrls) {
    const url = new URL(href);
    const req = new Request(href, { method: "GET" });
    assert.equal(isEdgeCacheableHtmlRequest(req, url), true, `Expected cacheable: ${href}`);
  }

  const bypassCases = [
    ["https://holarise.org/hanh-trinh/", {}],
    ["https://holarise.org/hanh-trinh/holaheart-musicspace/", {}],
    ["https://holarise.org/en/journey/", {}],
    ["https://holarise.org/en/journey/holaheart-musicspace/", {}],
    ["https://holarise.org/", { headers: { Cookie: "holarise_member_session=abc" } }],
    ["https://holarise.org/tham-gia/", {}],
    ["https://holarise.org/en/join/", {}],
    ["https://holarise.org/su-kien/cuoc-doi-cua-cha/", {}],
    ["https://holarise.org/en/events/cuoc-doi-cua-cha/", {}],
    ["https://holarise.org/admin/", {}],
    ["https://holarise.org/media/", {}],
    ["https://holarise.org/api/events", {}],
    ["https://holarise.org/?fresh=1", {}],
    ["https://holarise.org/?preview=1", {}],
    ["https://holarise.org/", { headers: { Cookie: "hr_member_session=abc123" } }],
    ["https://holarise.org/lich-hoat-dong/", { headers: { Cookie: "hr_admin_session=xyz789" } }],
    ["https://holarise.org/", { method: "POST" }],
  ];

  for (const [href, init] of bypassCases) {
    const url = new URL(href);
    const req = new Request(href, init);
    assert.equal(isEdgeCacheableHtmlRequest(req, url), false, `Expected bypass: ${href}`);
  }

  // Query params stripped from canonical Edge cache key (e.g. ?source=pwa)
  const key = buildEdgeCacheKey(new URL("https://holarise.org/?source=pwa"));
  assert.equal(key.url, "https://holarise.org/");
});

test("public HTML stays isolated across deployments and legacy rollback", () => {
  const url = new URL("https://holarise.org/?source=pwa&__deployment=fake");
  const first = { CF_PAGES_URL: "https://first.holarise.pages.dev" };
  const next = { CF_PAGES_URL: "https://next.holarise.pages.dev" };
  const key = buildEdgeCacheKey(url, first).url;
  assert.equal(key, buildEdgeCacheKey(new URL(url.origin), first).url);
  assert.notEqual(key, buildEdgeCacheKey(url, next).url);
  assert.notEqual(key, buildEdgeCacheKey(url).url);
  assert.notEqual(buildEdgeCacheKey(url, {}).url, buildEdgeCacheKey(url).url);
});
