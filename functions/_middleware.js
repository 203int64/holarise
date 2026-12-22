import { getSessionUser, canEditSitePhotos } from "./_lib/security.js";
import { projectPhotos, readPhotos } from "./_lib/rise-visuals.js";
/**
 * Global Pages Functions middleware:
 * - Canonicalizes www.holarise.org & holarise.pages.dev -> https://holarise.org (301 permanent redirect)
 * - 301 Permanent Redirects for legacy IA routes (/workshop/, /hoat-dong/, /tin-tuc/)
 * - Blocks direct external access to internal SSR templates (/_templates/*)
 * - Serves dynamic IndexNow verification key file `/<indexNowKey>.txt` configured from Admin
 * - Injects SEO site verification meta tags (Google/Bing) & optional Cloudflare Web Analytics beacon
 * - Passively records Search/AI bot crawls into D1 without blocking responses
 * - Marks *.pages.dev preview hosts with X-Robots-Tag: noindex, nofollow
 * - Ensures consistent baseline security headers on dynamic Function responses.
 */

import {
  detectBotName,
  isScannerNoisePath,
  isTrackablePublicPath,
  loadAnalyticsSeoConfig,
  recordBotHit,
  recordNotFoundHit,
} from "./_lib/analytics.js";
import { matchEdgeHtmlCache, storeEdgeHtmlCache } from "./_lib/edge-cache.js";
import { findPublishedEvent, resolvePublicEventHrefEn } from "./_lib/render.js";
import { EVENT_PUBLIC_SLUGS, EVENT_PREVIOUS_SLUGS } from "./_lib/event-route-config.js";
import { findPublishedStory } from "./_lib/stories.js";

const CANONICAL_ORIGIN = "https://holarise.org";

const LEGACY_POST_SLUG_MAP = {
  "tinh-yeu-thuong-cua-me-trong-thoi-dai-ai-holaheart": "tinh-yeu-thuong-cua-me",
  "chuoi-am-nhac-ket-noi-holaheart-musicspace": "holaheart-musicspace",
};

function escAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildLegacyRedirectPath(pathname, search) {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (cleanPath === "/workshop") {
    return `/lich-hoat-dong/${search}`;
  }
  if (cleanPath === "/hoat-dong") {
    return `/gioi-thieu/${search}#chuong-trinh`;
  }
  if (cleanPath === "/tai-khoan") {
    return `/tham-gia/${search}`;
  }
  if (cleanPath === "/manager") {
    return `/admin/${search}`;
  }
  if (cleanPath === "/go") {
    return `/bio/${search}`;
  }
  if (cleanPath === "/tin-tuc") {
    return `/hanh-trinh/${search}`;
  }
  if (cleanPath.startsWith("/tin-tuc/")) {
    const rest = cleanPath.slice("/tin-tuc/".length);
    if (rest && !rest.includes("/")) {
      const mapped = LEGACY_POST_SLUG_MAP[rest] || rest;
      return `/hanh-trinh/${mapped}/${search}`;
    }
    return `/hanh-trinh/${search}`;
  }
  if (cleanPath.startsWith("/hanh-trinh/")) {
    const rest = cleanPath.slice("/hanh-trinh/".length);
    if (rest && !rest.includes("/") && LEGACY_POST_SLUG_MAP[rest]) {
      return `/hanh-trinh/${LEGACY_POST_SLUG_MAP[rest]}/${search}`;
    }
  }
  const eventMatch = /^\/(su-kien|en\/events)\/([a-z0-9-]+)$/.exec(cleanPath);
  if (eventMatch) {
    const [, localePath, oldSlug] = eventMatch;
    const canonical = Object.hasOwn(EVENT_PUBLIC_SLUGS, oldSlug)
      ? EVENT_PUBLIC_SLUGS[oldSlug]
      : Object.hasOwn(EVENT_PREVIOUS_SLUGS, oldSlug)
        ? EVENT_PREVIOUS_SLUGS[oldSlug]
        : "";
    if (canonical && canonical !== oldSlug) return `/${localePath}/${canonical}/${search}`;
  }
  return null;
}

function buildTrailingSlashRedirect(pathname, search) {
  if (!pathname || pathname === "/" || pathname.endsWith("/")) return null;
  if (
    pathname.startsWith("/api/") ||
    pathname === "/_templates" ||
    pathname.startsWith("/_templates/") ||
    pathname.startsWith("/cdn-cgi/") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/tv/") ||
    pathname === "/tv" ||
    pathname === "/admin" ||
    pathname === "/media" ||
    pathname === "/404" ||
    pathname === "/404.html"
  ) {
    return null;
  }
  const lastSegment = pathname.split("/").pop() || "";
  if (lastSegment.includes(".")) return null;
  return `${pathname}/${search}`;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();
  const isReadMethod = context.request.method === "GET" || context.request.method === "HEAD";
  const legacyTarget = buildLegacyRedirectPath(url.pathname, url.search);
  const slashTarget = !legacyTarget && isReadMethod ? buildTrailingSlashRedirect(url.pathname, url.search) : null;
  const canonicalHostRedirect = host === "www.holarise.org" || host === "holarise.pages.dev" ||
    (host === "holarise.org" && url.protocol === "http:");
  let verifyTarget = false;

  if (legacyTarget && context.env?.DB) {
    const targetPath = new URL(legacyTarget, CANONICAL_ORIGIN).pathname;
    const match = /^\/(hanh-trinh|su-kien|en\/events)\/([a-z0-9-]+)\/$/.exec(targetPath);
    if (match) {
      verifyTarget = true;
      try {
        const findPublished = match[1] === "hanh-trinh" ? findPublishedStory : findPublishedEvent;
        const published = await findPublished(context.env.DB, match[2]);
        if (!published || (match[1] === "en/events" && !resolvePublicEventHrefEn(published))) {
          const fallback = await context.env.ASSETS?.fetch(new Request(new URL("/404.html", url)));
          const body = fallback?.ok ? fallback.body : "Không tìm thấy trang";
          return new Response(context.request.method === "HEAD" ? null : body, {
            status: 404,
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
          });
        }
      } catch {
        return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
      }
    }
  }

  if (canonicalHostRedirect || legacyTarget || slashTarget) {
    const origin = canonicalHostRedirect ? CANONICAL_ORIGIN : url.origin;
    const path = legacyTarget || slashTarget || `${url.pathname}${url.search}`;
    return new Response(null, {
      status: 301,
      headers: {
        Location: `${origin}${path}`,
        "Cache-Control": `public, max-age=${verifyTarget ? 300 : 86400}`,
      },
    });
  }

  if (url.pathname === "/_templates" || url.pathname.startsWith("/_templates/")) {
    return new Response("Not Found", { status: 404 });
  }

  // Dynamic IndexNow verification file `/<indexNowKey>.txt` synced from D1 settings
  if (
    context.request.method === "GET" &&
    context.env?.DB &&
    /^\/[A-Za-z0-9-]{8,128}\.txt$/.test(url.pathname) &&
    url.pathname !== "/robots.txt" &&
    url.pathname !== "/llms.txt"
  ) {
    const requestedKey = url.pathname.slice(1, -4);
    const seoCfg = await loadAnalyticsSeoConfig(context.env.DB, context.env).catch(() => null);
    if (seoCfg?.indexnow_key && seoCfg.indexnow_key === requestedKey) {
      return new Response(`${seoCfg.indexnow_key}\n`, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  }

  // Edge HTML Cache fast-path for anonymous public editorial routes (45s TTL)
  const cachedEdgeHtml = await matchEdgeHtmlCache(context.request, url, context.env);
  if (cachedEdgeHtml) {
    return cachedEdgeHtml;
  }

  const response = await context.next();
  const headers = new Headers(response.headers);

  if (host.endsWith(".pages.dev")) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("X-Frame-Options")) {
    headers.set("X-Frame-Options", "SAMEORIGIN");
  }
  if (!headers.has("Permissions-Policy")) {
    headers.set("Permissions-Policy", "geolocation=(), payment=(), usb=(), interest-cohort=()");
  }
  if (url.protocol === "https:" && host === "holarise.org" && !headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  const contentType = headers.get("Content-Type") || "";
  const isPublicHtml =
    context.request.method === "GET" &&
    response.status === 200 &&
    contentType.includes("text/html") &&
    isTrackablePublicPath(url.pathname);

  // Passive Search/AI Bot Crawl Tracking (non-blocking via waitUntil)
  if (isPublicHtml && context.env?.DB) {
    const botName = detectBotName(context.request.headers.get("User-Agent") || "");
    if (botName) {
      const task = recordBotHit(context.env.DB, botName);
      if (typeof context.waitUntil === "function") context.waitUntil(task);
      else await task.catch(() => null);
    }
  }

  // Passive Real 404 Path Tracking (filters scanner noise like wp-login / .env / .php)
  if (
    context.request.method === "GET" &&
    response.status === 404 &&
    context.env?.DB &&
    !isScannerNoisePath(url.pathname)
  ) {
    const task404 = recordNotFoundHit(context.env.DB, url.pathname);
    if (typeof context.waitUntil === "function") context.waitUntil(task404);
    else await task404.catch(() => null);
  }

  let finalResponse = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });

  // The media entry and missing-page templates have editable artwork too.
  // They stay outside public analytics, verification tags and HTML caching.
  const visualTemplate = context.request.method === "GET" && contentType.includes("text/html") && (
    (response.status === 200 && /^\/media\/?$/.test(url.pathname)) ||
    (response.status === 404 && isTrackablePublicPath(url.pathname) && !isScannerNoisePath(url.pathname))
  );
  if ((isPublicHtml || visualTemplate) && context.env?.DB) {
    const [seoCfg, photos, editor] = await Promise.all([
      isPublicHtml ? loadAnalyticsSeoConfig(context.env.DB, context.env).catch(() => null) : null,
      readPhotos(context.env.DB),
      getSessionUser(context.env.DB, context.request)
        .then(user => canEditSitePhotos(user, context.env)).catch(() => false),
    ]);
    const hasPhotos = Object.keys(photos).length > 0;
    const headTags = [];
    if (editor) {
      finalResponse.headers.set("Cache-Control", "private, no-store");
      finalResponse.headers.set("Vary", "Cookie");
    }
    if (editor || hasPhotos) {
      const revision = encodeURIComponent(context.env.CF_PAGES_COMMIT_SHA || "local");
      headTags.push(`<script type="module" src="/assets/js/photo-page.js?v=${revision}"${editor ? " data-photo-editor" : ""}></script>`);
    }
    if (seoCfg?.google_site_verification) {
      headTags.push(`<meta name="google-site-verification" content="${escAttr(seoCfg.google_site_verification)}">`);
    }
    if (seoCfg?.bing_site_verification) {
      headTags.push(`<meta name="msvalidate.01" content="${escAttr(seoCfg.bing_site_verification)}">`);
    }
    const cfToken = seoCfg?.cf_web_analytics_token || "";
    const cfBeacon = cfToken
      ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: cfToken })}'></script>`
      : "";

    if (hasPhotos || headTags.length > 0 || cfBeacon) {
      if (typeof HTMLRewriter !== "undefined") {
        let rewriter = new HTMLRewriter();
        if (hasPhotos) rewriter = projectPhotos(rewriter, photos, url.pathname.startsWith("/en/"), url.pathname);
        if (headTags.length > 0) {
          rewriter = rewriter.on("head", {
            element(el) {
              el.append(`\n  ${headTags.join("\n  ")}`, { html: true });
            },
          });
        }
        if (cfBeacon) {
          rewriter = rewriter.on("body", {
            element(el) {
              el.append(`\n  ${cfBeacon}`, { html: true });
            },
          });
        }
        finalResponse = rewriter.transform(finalResponse);
      } else {
        // Fallback for Node test runtime without HTMLRewriter
        let html = await finalResponse.text();
        if (headTags.length > 0 && html.includes("</head>")) {
          html = html.replace("</head>", `  ${headTags.join("\n  ")}\n</head>`);
        }
        if (cfBeacon && html.includes("</body>")) {
          html = html.replace("</body>", `  ${cfBeacon}\n</body>`);
        }
        finalResponse = new Response(html, {
          status: finalResponse.status,
          statusText: finalResponse.statusText,
          headers: finalResponse.headers,
        });
      }
    }
  }

  storeEdgeHtmlCache(context, context.request, url, finalResponse);
  return finalResponse;
}
