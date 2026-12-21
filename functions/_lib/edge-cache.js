/**
 * Safe Cloudflare Edge Cache helper for public anonymous HTML shell routes.
 * - Uses `caches.default` (no-op in Node test runtime).
 * - Never caches logged-in member/admin sessions, /su-kien/*, /tham-gia/*, /admin/*, /media/*, or /api/*.
 * - Short TTL (45s) keeps CMS edits fresh while cutting repeat D1 TTFB from ~400ms to ~15ms.
 */

const EDGE_CACHEABLE_EXACT = new Set([
  "/",
  "/gioi-thieu/",
  "/lich-hoat-dong/",
  "/chinh-sach/",
  "/en/",
  "/en/about/",
  "/en/schedule/",
  "/en/privacy/",
]);

export const EDGE_HTML_TTL_SECONDS = 45;

export function isEdgeCacheableHtmlRequest(request, url) {
  if (!request || request.method !== "GET") return false;
  if (!url) return false;
  if (url.searchParams.has("fresh") || url.searchParams.has("preview")) return false;

  const pathname = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  // The journal reflects publication changes immediately and may contain private albums.
  if (!EDGE_CACHEABLE_EXACT.has(pathname)) return false;

  const cookie = request.headers.get("Cookie") || "";
  if (/(?:holarise_member_session|hr_member_session|hr_admin_session|holarise_session)=/i.test(cookie)) {
    return false;
  }
  return true;
}

export function buildEdgeCacheKey(url, env) {
  const canonicalPath = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  // A cached shell must reference assets from the same deployment, including on rollback.
  const key = new URL(url.origin + canonicalPath);
  if (env) key.searchParams.set("__deployment", env.CF_PAGES_URL || env.CF_PAGES_COMMIT_SHA || "v2");
  return new Request(key, { method: "GET" });
}

export async function matchEdgeHtmlCache(request, url, env) {
  if (typeof caches === "undefined" || !caches?.default) return null;
  if (!isEdgeCacheableHtmlRequest(request, url)) return null;
  try {
    const key = buildEdgeCacheKey(url, env);
    return (await caches.default.match(key)) || null;
  } catch {
    return null;
  }
}

export function storeEdgeHtmlCache(context, request, url, response) {
  if (typeof caches === "undefined" || !caches?.default) return;
  if (!response || response.status !== 200) return;
  if (!isEdgeCacheableHtmlRequest(request, url)) return;
  const ct = response.headers.get("Content-Type") || "";
  if (!ct.includes("text/html")) return;
  if (response.headers.get("Set-Cookie") || /\b(?:private|no-store)\b/i.test(response.headers.get("Cache-Control") || "")) return;

  try {
    const key = buildEdgeCacheKey(url, context.env);
    const cacheHeaders = new Headers(response.headers);
    cacheHeaders.set(
      "Cache-Control",
      `public, max-age=0, s-maxage=${EDGE_HTML_TTL_SECONDS}, stale-while-revalidate=180`
    );
    cacheHeaders.set("X-HolaRise-Edge-Cache", "HIT");
    const toStore = new Response(response.clone().body, {
      status: response.status,
      statusText: response.statusText,
      headers: cacheHeaders,
    });
    const putPromise = caches.default.put(key, toStore).catch(() => {});
    if (typeof context.waitUntil === "function") {
      context.waitUntil(putPromise);
    }
  } catch {
    // non-fatal
  }
}
