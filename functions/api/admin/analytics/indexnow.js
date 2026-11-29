/**
 * POST /api/admin/analytics/indexnow
 * Sole Super-Admin (203int64) 1-click IndexNow submission for all live sitemap URLs
 * (Bing, ChatGPT Search, Copilot, DuckDuckGo, Yandex, Naver).
 * Uses `bing.com/indexnow` primary with `api.indexnow.org/indexnow` fallback to avoid Workers 502s.
 */

import { ensureAnalyticsSchema, submitIndexNowUrls } from "../../../_lib/analytics.js";
import { logAudit } from "../../../_lib/rbac.js";
import { absUrl, resolveEventHref, resolveEventHrefEn, serializeEventRow } from "../../../_lib/render.js";
import { errorResponse, jsonResponse, requireAdmin } from "../../../_lib/security.js";

const STATIC_PATHS = [
  "/",
  "/en/",
  "/gioi-thieu/",
  "/en/about/",
  "/lich-hoat-dong/",
  "/en/schedule/",
  "/hanh-trinh/",
  "/en/journey/",
  "/tham-gia/",
  "/en/join/",
  "/chinh-sach/",
  "/en/privacy/",
];

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await ensureAnalyticsSchema(db);

  const [postsRes, eventsRes] = await Promise.all([
    db.prepare("SELECT slug FROM posts WHERE status = 'published' ORDER BY date DESC LIMIT 500").all().catch(() => ({ results: [] })),
    db.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY date DESC LIMIT 100").all().catch(() => ({ results: [] })),
  ]);

  const urlSet = new Set(STATIC_PATHS.map((p) => absUrl(p)));
  for (const row of eventsRes.results || []) {
    const ev = serializeEventRow(row);
    const vi = resolveEventHref(ev);
    const en = resolveEventHrefEn(ev);
    if (vi) urlSet.add(absUrl(vi));
    if (en) urlSet.add(absUrl(en));
  }
  for (const p of postsRes.results || []) {
    if (p.slug) {
      urlSet.add(absUrl(`/hanh-trinh/${p.slug}/`));
      urlSet.add(absUrl(`/en/journey/${p.slug}/`));
    }
  }

  const result = await submitIndexNowUrls(db, context.env, Array.from(urlSet));
  if (!result.ok) {
    const status = result.error === "MISSING_INDEXNOW_KEY" ? 400 : 502;
    return errorResponse(status, result.error, result.message);
  }

  await logAudit(db, auth.user, {
    action: "analytics.indexnow.ping",
    targetType: "seo",
    targetId: "indexnow",
    summary: `Đẩy ${result.submittedCount} URL lên IndexNow (${result.status})`,
  }).catch(() => null);

  return jsonResponse(result);
}
