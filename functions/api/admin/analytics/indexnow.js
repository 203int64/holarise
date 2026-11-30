/**
 * POST /api/admin/analytics/indexnow
 * Super-admin submission for URLs from the public sitemap.
 */

import { SITE_ORIGIN, submitIndexNowUrls } from "../../../_lib/analytics.js";
import { logAudit } from "../../../_lib/rbac.js";
import { errorResponse, jsonResponse, requireAdmin } from "../../../_lib/security.js";
import { getSitemapEntries } from "../../../sitemap.xml.js";

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  if (new URL(context.request.url).origin !== SITE_ORIGIN) {
    return errorResponse(400, "INDEXNOW_SITE_ONLY", "Chỉ có thể gửi URL qua IndexNow trên holarise.org.");
  }

  const db = context.env.DB;
  const entries = await getSitemapEntries(context).catch(() => null);
  if (!entries) {
    return errorResponse(503, "SITEMAP_UNAVAILABLE", "Chưa đọc được danh sách URL công khai. Vui lòng thử lại sau.");
  }

  const result = await submitIndexNowUrls(db, context.env, entries.map(({ loc }) => loc)).catch(() => null);
  if (!result) {
    return errorResponse(503, "INDEXNOW_STATUS_UNAVAILABLE", "Chưa đọc được trạng thái gửi IndexNow. Vui lòng thử lại sau.");
  }
  if (!result.ok) {
    const headers = result.retryAfter ? { "Retry-After": String(result.retryAfter) } : {};
    return errorResponse(result.statusCode, result.error, result.message, null, headers);
  }

  await logAudit(db, auth.user, {
    action: "analytics.indexnow.ping",
    targetType: "seo",
    targetId: "indexnow",
    summary: `Gửi ${result.submittedCount} URL qua IndexNow (HTTP ${result.httpStatus})`,
  }).catch(() => null);

  return jsonResponse(result);
}
