/**
 * YouTube Channel Atom RSS Sync (0 API keys), strict Video ID validation,
 * click-to-load facade HTML (<lite-youtube> pattern), and Schema.org VideoObject JSON-LD.
 */

export const YOUTUBE_CHANNEL_ID = "UCeerwaG0HyIeHkmpd5VWzBA";
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@holarise_org";
export const INSTAGRAM_PROFILE_URL = "https://www.instagram.com/holarise_org/";
export const ZALO_COMMUNITY_URL = "https://zalo.me/g/7fock88aizzrdkmr9ggf";

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ALLOWED_YT_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeXml(str) {
  return String(str ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const n = Number(dec);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    })
    .replace(/&amp;/g, "&");
}

function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/**
 * Extract a validated 11-char YouTube video ID from standard watch, shorts, embed, live, or youtu.be URLs.
 * Returns "" if input is empty or invalid.
 */
export function extractYoutubeVideoId(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\r\n"'<>]/.test(s)) return "";
  if (VIDEO_ID_RE.test(s)) return s;

  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return "";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return "";

  let candidate = "";
  if (host === "youtu.be" || host === "www.youtu.be") {
    candidate = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
  } else {
    const segs = parsed.pathname.replace(/^\/+/, "").split("/").filter(Boolean);
    if (segs[0] === "watch") {
      candidate = parsed.searchParams.get("v") || "";
    } else if (segs[0] === "shorts" || segs[0] === "embed" || segs[0] === "live") {
      candidate = segs[1] || "";
    } else {
      candidate = parsed.searchParams.get("v") || "";
    }
  }
  return VIDEO_ID_RE.test(candidate) ? candidate : "";
}

export function normalizeYoutubeUrl(raw) {
  const id = extractYoutubeVideoId(raw);
  return id ? `https://www.youtube.com/watch?v=${id}` : "";
}

export function youtubeThumbnailUrl(videoId, quality = "hqdefault") {
  const id = extractYoutubeVideoId(videoId);
  if (!id) return "";
  return `https://i.ytimg.com/vi/${id}/${quality}.jpg`;
}

/**
 * Self-healing schema guard so older local/production D1 instances safely support youtube_url
 * even before migration 0030 is applied manually.
 */
export async function ensureYoutubeColumns(db) {
  if (!db) return;
  for (const sql of [
    "ALTER TABLE events ADD COLUMN youtube_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE posts ADD COLUMN youtube_url TEXT NOT NULL DEFAULT ''",
  ]) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
}

/**
 * Parse YouTube's public Atom XML feed (https://www.youtube.com/feeds/videos.xml?channel_id=...)
 * with zero external XML parser dependencies.
 */
export function parseYoutubeAtomFeed(xmlText, limit = 4) {
  const src = String(xmlText || "");
  if (!src || !src.includes("<entry")) return [];
  const entries = [];
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let match;
  while ((match = entryRe.exec(src)) !== null && entries.length < limit) {
    const block = match[1];
    const vidMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const videoId = extractYoutubeVideoId(vidMatch ? vidMatch[1].trim() : "");
    if (!videoId) continue;

    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/i);
    const descMatch = block.match(/<media:description[^>]*>([\s\S]*?)<\/media:description>/i);
    const thumbMatch = block.match(/<media:thumbnail[^>]*url="([^"]+)"/i);

    const title = unescapeXml(titleMatch ? titleMatch[1] : "").replace(/\s+/g, " ").trim();
    const published = pubMatch ? pubMatch[1].trim() : "";
    const description = unescapeXml(descMatch ? descMatch[1] : "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 260);
    const thumbRaw = thumbMatch ? unescapeXml(thumbMatch[1]).trim() : "";
    const thumbnail = /^https:\/\/i\d*\.ytimg\.com\//i.test(thumbRaw)
      ? thumbRaw
      : youtubeThumbnailUrl(videoId, "hqdefault");

    entries.push({
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      title: title || "Video HolaRise",
      published,
      description,
      thumbnail,
    });
  }
  return entries;
}

/**
 * Fetch latest channel videos via YouTube public Atom RSS with Cloudflare Edge Cache (2h TTL).
 * Fails open to [] so it never blocks or breaks SSR when offline or when the channel has 0 videos.
 */
export async function fetchChannelYoutubeVideos({
  channelId = YOUTUBE_CHANNEL_ID,
  limit = 4,
  fetcher = typeof fetch === "function" ? fetch : null,
  cache = typeof caches !== "undefined" && caches?.default ? caches.default : null,
  ttlSeconds = 7200,
} = {}) {
  const cleanChannelId = String(channelId || "").trim();
  if (!cleanChannelId || !/^[A-Za-z0-9_-]{12,48}$/.test(cleanChannelId) || !fetcher) {
    return [];
  }

  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cleanChannelId)}`;
  const cacheReq = new Request(feedUrl, { method: "GET" });

  try {
    if (cache) {
      const hit = await cache.match(cacheReq);
      if (hit && hit.ok) {
        const xml = await hit.text();
        return parseYoutubeAtomFeed(xml, limit);
      }
    }
  } catch {
    // Ignore edge cache read failures
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 2800) : null;
  try {
    const res = await fetcher(feedUrl, {
      headers: { Accept: "application/atom+xml, application/xml, text/xml;q=0.9" },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res || !res.ok) return [];
    const xml = await res.text();
    if (cache && xml.includes("<feed")) {
      try {
        await cache.put(
          cacheReq,
          new Response(xml, {
            status: 200,
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": `public, max-age=${ttlSeconds}`,
            },
          })
        );
      } catch {
        // Ignore edge cache write failures
      }
    }
    return parseYoutubeAtomFeed(xml, limit);
  } catch {
    return [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function buildVideoObjectSchema({
  videoId,
  title,
  description = "",
  uploadDate = "",
  pageUrl = "https://holarise.org/",
}) {
  const id = extractYoutubeVideoId(videoId);
  if (!id) return null;
  const cleanDate = String(uploadDate || "").trim();
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)
    ? `${cleanDate}T08:00:00+07:00`
    : /^\d{4}-\d{2}-\d{2}T/.test(cleanDate)
      ? cleanDate
      : "2026-11-15T08:00:00+07:00";

  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: String(title || "Video HolaRise").trim(),
    description: String(description || title || "Tư liệu hoạt động cộng đồng HolaRise tại Hòa Lạc.").trim(),
    thumbnailUrl: [
      youtubeThumbnailUrl(id, "maxresdefault"),
      youtubeThumbnailUrl(id, "hqdefault"),
    ],
    uploadDate: isoDate,
    contentUrl: `https://www.youtube.com/watch?v=${id}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
    publisher: {
      "@type": "NGO",
      "@id": "https://holarise.org/#organization",
      name: "HolaRise – Cộng đồng Thanh niên Hòa Lạc",
      url: "https://holarise.org",
    },
    mainEntityOfPage: pageUrl,
  };
}

export function renderVideoObjectScriptTag(videoOpts) {
  const schema = buildVideoObjectSchema(videoOpts);
  if (!schema) return "";
  return `\n  <script type="application/ld+json">\n${safeJsonLd(schema)}\n  </script>`;
}

/**
 * Render a zero-heavy-JS click-to-load YouTube facade (inspired by paulirish/lite-youtube-embed).
 * Uses youtube-nocookie.com on click, explicit 16:9 width/height to guarantee 0 CLS,
 * and progressive fallback anchor to YouTube if JavaScript is disabled.
 */
export function renderLiteYoutubeHtml({
  videoId,
  title,
  isEn = false,
  kicker = "",
  compact = false,
}) {
  const id = extractYoutubeVideoId(videoId);
  if (!id) return "";
  const safeTitle = String(title || (isEn ? "HolaRise Video" : "Video HolaRise")).trim();
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  const thumbUrl = youtubeThumbnailUrl(id, "hqdefault");
  const playLabel = isEn ? `Play video: ${safeTitle}` : `Phát video: ${safeTitle}`;
  const openYtLabel = isEn ? "Watch on YouTube" : "Mở trên YouTube";
  const kickerHtml = kicker ? `<p class="hr-yt-kicker">${escHtml(kicker)}</p>` : "";

  return `<figure class="hr-yt-card${compact ? " hr-yt-card--compact" : ""}">
      ${kickerHtml}
      <div class="hr-yt-facade" data-yt-facade data-yt-id="${escHtml(id)}" data-yt-title="${escHtml(safeTitle)}">
        <img class="hr-yt-poster" src="${escHtml(thumbUrl)}" alt="${escHtml(safeTitle)}" width="1280" height="720" loading="lazy" decoding="async">
        <span class="hr-yt-scrim" aria-hidden="true"></span>
        <button class="hr-yt-play" type="button" data-yt-play aria-label="${escHtml(playLabel)}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 5 20 12 7 19 7 5"/></svg>
        </button>
        <a class="hr-yt-noscript" href="${escHtml(watchUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(openYtLabel)}</a>
      </div>
      <figcaption class="hr-yt-caption">
        <span class="hr-yt-title">${escHtml(safeTitle)}</span>
        <a class="hr-yt-ext" href="${escHtml(watchUrl)}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
      </figcaption>
    </figure>`;
}
