import { isRestrictedMediaUrl } from "./media-access.js";
import { COMMUNITY_STORY, isSafeMediaUrl, parsePostPhoto } from "./validation.js";
import {
  absUrl,
  buildArticleSchemas,
  escHtml,
  imageAttrs,
  publicCalendarSql,
  renderNewsCardsHtml,
  renderPastWorkshopsHtml,
  resolveEventHref,
  resolvePublicEventHrefEn,
  renderSafeArticleBody,
  replaceMarker,
  serializePostRow,
  splitEventsByDate,
} from "./render.js";
import {
  extractYoutubeVideoId,
  renderLiteYoutubeHtml,
  renderVideoObjectScriptTag,
} from "./youtube.js";

export const STORY_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CATALOG_PATH = "/_templates/journey-publication.json";
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export async function loadStoryTranslations(env, request) {
  if (!env?.ASSETS) return {};
  const response = await env.ASSETS.fetch(new Request(new URL(CATALOG_PATH, request.url)));
  if (!response.ok) throw new Error("Journey publication catalog unavailable");
  const catalog = await response.json();
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    throw new Error("Journey publication catalog invalid");
  }
  return catalog;
}

// Publication (including edits) must check anonymous access, independently of
// the editor's rights. The media endpoints repeat their own check on each read.
export async function postMediaIssue({ env, request }, post) {
  if (await isRestrictedMediaUrl(env, request, post.image)) {
    return { image: "Ảnh bìa chưa có quyền hiển thị công khai." };
  }
  const checked = new Set([post.image]);
  for (const line of post.content) {
    const photo = parsePostPhoto(line);
    if (!photo || checked.has(photo.url)) continue;
    if (await isRestrictedMediaUrl(env, request, photo.url)) {
      return { content: "Có ảnh trong bài chưa được duyệt công khai. Hãy chọn ảnh khác." };
    }
    checked.add(photo.url);
  }
  return null;
}

export function findPublishedStory(db, slug) {
  return db.prepare("SELECT * FROM posts WHERE slug = ? AND status = 'published'").bind(slug).first();
}

export function publishedStoryPaths(slug, catalog) {
  if (typeof slug !== "string" || !STORY_SLUG.test(slug)) return { vi: "", en: "" };
  const translation = Object.hasOwn(catalog, slug) ? catalog[slug]?.en : null;
  return { vi: `/hanh-trinh/${slug}/`, en: translation ? `/en/journey/${slug}/` : "" };
}

export function storyContentDate(value) {
  const date = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date ? date : "";
}

export function localizedStory(row, catalog, lang = "vi") {
  if (typeof row?.slug !== "string" || !STORY_SLUG.test(row.slug)) return null;
  const article = serializePostRow(row);
  const editorial = Object.hasOwn(catalog, row.slug) ? catalog[row.slug] : null;
  if (editorial?.eventDiary) article.eventDiary = true;
  if (lang === "en") {
    if (!editorial?.en) return null;
    const date = storyContentDate(article.date);
    return {
      ...article,
      ...editorial.en,
      location: editorial.en.location || "",
      dateDisplay: date ? dateFormat.format(new Date(`${date}T00:00:00Z`)) : "",
      imageAlt: article.image === editorial.image ? editorial.en.imageAlt : editorial.en.title,
      updatedAt: editorial.en.updatedAt || "",
    };
  }
  if (editorial?.replacements) {
    article.content = article.content.map((line) => (
      Object.hasOwn(editorial.replacements, line) ? editorial.replacements[line] : line
    ));
  }
  article.seoTitle = editorial?.seoTitle;
  return article;
}

export async function listPublishedStories(db, catalog, lang = "vi", { omitSlug = "", limit = 60 } = {}) {
  if (lang !== "en") {
    const { results } = await db.prepare(
      "SELECT * FROM posts WHERE status = 'published' AND slug != ? ORDER BY date DESC, created_at DESC LIMIT ?"
    ).bind(omitSlug, limit).all();
    return (results || []).map((row) => localizedStory(row, catalog)).filter(Boolean);
  }
  const translatedSlugs = Object.keys(catalog).filter(
    (slug) => slug !== omitSlug && STORY_SLUG.test(slug) && catalog[slug]?.en
  );
  const queries = [];
  for (let index = 0; index < translatedSlugs.length; index += 80) {
    const slugs = translatedSlugs.slice(index, index + 80);
    queries.push(db.prepare(
      `SELECT * FROM posts WHERE status = 'published' AND slug IN (${slugs.map(() => "?").join(", ")})`
    ).bind(...slugs).all());
  }
  return (await Promise.all(queries)).flatMap((result) => result.results || [])
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) ||
      String(b.created_at || "").localeCompare(String(a.created_at || "")))
    .slice(0, limit)
    .map((row) => localizedStory(row, catalog, lang)).filter(Boolean);
}

export function filterStoryArchiveLinks(html, stories) {
  const visibleSlugs = new Set(stories.map((row) => row.slug));
  return html.replace(
    /<!-- CMS:STORY_LINK:([a-z0-9-]+):START -->([\s\S]*?)<!-- CMS:STORY_LINK:\1:END -->/g,
    (marker, slug) => visibleSlugs.has(slug) ? marker : ""
  );
}

// Curated cards are built once in both languages. Only trusted build markers
// are parsed here, before any article or user-uploaded content is inserted.
function riseTimeline(html, past, posts, lang, albums, covers) {
  const en = lang === "en";
  const published = new Set(posts.filter(p => p.eventDiary).map(p => p.slug));
  const rows = [];
  const byId = new Map(past.map(ev => [ev.id, ev]));
  const hrefFor = ev => {
    const href = en ? resolvePublicEventHrefEn(ev) : resolveEventHref(ev);
    return (en ? /^\/en\/events\/[a-z0-9-]+\/$/ : /^\/su-kien\/[a-z0-9-]+\/$/).test(href) ? href : "";
  };
  const source = html.split('<template id="jr-storage">')[1]?.split("</template>")[0] || "";
  const inline = new Map([...source.matchAll(/<details class="moment" data-event="([\w-]+)"[^>]*>[\s\S]*?<\/details>/g)]
    .map(match => [match[1], match[0]]));
  for (const [, id, key, date, card] of html.matchAll(/<!-- RISE-CARD:([\w-]+):([\w-]+):([\d-]*) -->([\s\S]*?)<!-- \/RISE-CARD -->/g)) {
    const event = byId.get(id);
    byId.delete(id);
    const report = card.match(/href="\/(?:hanh-trinh|en\/journey)\/([a-z0-9-]+)\/"/)?.[1];
    const href = event && hrefFor(event);
    const album = albums.get(id);
    let body = card;
    if (!(report && published.has(report))) {
      if (href) {
        body = card.replace(/href="[^"]*"/, () => `href="${escHtml(href)}"`);
      } else {
        // Unpublished diaries must never reappear as links. The approved
        // public photo series retains its original inline viewer.
        if (!inline.has(key)) continue;
        body = card.replace(/<a class="ev-entry"[\s\S]*?<\/a>/, () => inline.get(key));
      }
    }
    if (event?.date && date && event.date !== date) {
      body = body.replace(/<time [^>]+>[^<]*<\/time>/, () => dateTag(event.date, en));
    }
    if (album && href) body = body.replace('class="moment jr-print"', () =>
      `class="moment jr-print" data-album="${escHtml(album)}"`);
    rows.push([event?.date || date, body]);
  }
  const pillars = { holaconnect: "HolaConnect", holaheart: "HolaHeart", holagreen: "HolaGreen" };
  for (const ev of byId.values()) {
    const href = hrefFor(ev);
    if (!href) continue;
    const album = albums.get(ev.id);
    const cover = album && covers.get(ev.id);
    const key = escHtml(cover ? album : ev.id);
    const title = escHtml(en ? ev.titleEn : ev.title);
    const pillar = Object.hasOwn(pillars, ev.pillar) ? pillars[ev.pillar] : "HolaRise";
    const photo = cover ? `<span class="stack"><img ${imageAttrs(cover, "(min-width: 851px) 50vw, 90vw")} loading="lazy" alt=""></span>` : "";
    const find = en ? "Find your photo" : "Tìm ảnh của bạn";
    const link = `<a class="${cover ? "" : "moment "}ev-entry" data-event="${key}" href="${escHtml(href)}">${photo}<span class="moment-copy"><small>${dateTag(ev.date, en)}<b class="jr-separator" aria-hidden="true">·</b>${pillar}</small><strong>${title}</strong><span>${escHtml(ev.location)}</span><span class="jr-open">${en ? "View event" : "Xem lại buổi gặp"}</span></span></a>`;
    rows.push([ev.date, cover
      ? `<div class="moment jr-print" data-event="${key}" data-album="${key}" data-gathering="${escHtml(ev.id)}">${link}<button class="jr-find" type="button" aria-haspopup="dialog" aria-label="${find} · ${title}">${find}</button></div>`
      : link]);
  }
  const markup = rows.sort(([a], [b]) => String(b).localeCompare(String(a))).map(([, body]) => body).join("");
  const timeline = markup.replace('class="moment jr-print"', 'class="moment jr-print jr-feature"')
    .replace('loading="lazy"', 'loading="eager" fetchpriority="high"');
  return replaceMarker(html, "RISE_TIMELINE", timeline);
}

function dateTag(iso, en) {
  const date = storyContentDate(iso);
  if (!date) return "";
  return `<time datetime="${date}">${en ? dateFormat.format(new Date(date)) : date.split("-").reverse().join(".")}</time>`;
}

export async function renderJourneyIndex(html, db, posts, lang = "vi", albums = [], approvedPhotos = []) {
  html = filterStoryArchiveLinks(html, posts);
  const rise = html.includes('class="jr-events"');
  if (!rise || html.includes("<!-- CMS:RISE_TIMELINE:START -->")) {
    const { results } = await db.prepare(publicCalendarSql).all();
    const { past } = splitEventsByDate(results);
    // Select the same public album as /api/programme, never a poster or a private image.
    const selected = new Map(albums.filter(a => a.visibility === "public" && a.event_id)
      .sort((a, b) => b.sort_order - a.sort_order || b.id.localeCompare(a.id))
      .map(a => [a.event_id, a.id]));
    const byAlbum = new Map([...selected].map(([event, album]) => [album, event]));
    const covers = new Map();
    for (const photo of approvedPhotos) {
      const id = byAlbum.get(photo.album_id);
      if (id && !covers.has(id) && isSafeMediaUrl(photo.url)) covers.set(id, photo.url);
    }
    if (rise) {
      html = riseTimeline(html, past, posts, lang, selected, covers);
    } else {
      const timeline = past.sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map(event => ({ ...event, image: covers.get(event.id) || "" }));
      html = replaceMarker(html, "JOURNEY_PAST", renderPastWorkshopsHtml(timeline, lang, { useFallback: false }));
    }
  }
  return replaceMarker(html, "NEWS_LIST", posts.length ? renderNewsCardsHtml(posts, true, lang) : "");
}

export function storyUnavailable(lang = "vi") {
  return new Response(
    lang === "en" ? "Stories are temporarily unavailable." : "Hành trình tạm thời chưa mở được.",
    { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" } }
  );
}

export function renderPublishedStory(shell, article, related, paths, lang = "vi") {
  const isEn = lang === "en";
  const canonicalUrl = absUrl(isEn ? paths.en : paths.vi);
  const ytVideoId = extractYoutubeVideoId(article.youtubeUrl || "");
  const video = ytVideoId ? renderLiteYoutubeHtml({
    videoId: ytVideoId,
    title: article.title,
    isEn,
    kicker: isEn ? "YouTube Recap Video" : "Video tổng kết trên YouTube",
  }) : "";
  const extraJsonLd = buildArticleSchemas(article, lang) + (ytVideoId ? renderVideoObjectScriptTag({
    videoId: ytVideoId,
    title: article.title,
    description: article.excerpt,
    uploadDate: article.date,
    pageUrl: canonicalUrl,
  }) : "");
  const updatedDate = storyContentDate(article.updatedAt);
  const publishedDate = storyContentDate(article.date);
  const updatedLabel = updatedDate && publishedDate && updatedDate > publishedDate
    ? `<span>·</span><span>${isEn ? "Updated" : "Cập nhật"} <time datetime="${updatedDate}">${isEn ? dateFormat.format(new Date(`${updatedDate}T00:00:00Z`)) : updatedDate.split("-").reverse().join("/")}</time></span>`
    : "";
  const hreflang = paths.en ? [
    `<link rel="alternate" hreflang="vi" href="${escHtml(absUrl(paths.vi))}">`,
    `<link rel="alternate" hreflang="en" href="${escHtml(absUrl(paths.en))}">`,
    `<link rel="alternate" hreflang="x-default" href="${escHtml(absUrl(paths.vi))}">`,
  ].join("\n  ") : "";
  const replacements = {
    __SSR_PAGE_TITLE__: escHtml(article.seoTitle || `${article.title} | HolaRise`),
    __SSR_PAGE_DESCRIPTION__: escHtml(article.excerpt),
    __SSR_CANONICAL_URL__: escHtml(canonicalUrl),
    __SSR_OG_IMAGE_URL__: escHtml(absUrl(article.image)),
    __SSR_EXTRA_JSON_LD__: extraJsonLd,
    __SSR_STORY_HREFLANG__: hreflang,
    __SSR_STORY_LANG_SWITCH__: escHtml(isEn ? paths.vi : paths.en || "/en/"),
    __SSR_ARTICLE_SLUG__: escHtml(article.slug),
    __SSR_ARTICLE_CATEGORY__: escHtml(article.category),
    __SSR_ARTICLE_TITLE__: escHtml(article.title),
    __SSR_ARTICLE_DATE__: escHtml(article.date),
    __SSR_ARTICLE_DATE_DISPLAY__: escHtml(article.dateDisplay),
    __SSR_ARTICLE_UPDATED__: updatedLabel,
    __SSR_ARTICLE_READ_TIME__: escHtml(article.readTime),
    __SSR_ARTICLE_AUTHOR__: escHtml(article.author),
    __SSR_ARTICLE_LOCATION__: escHtml(article.location),
    __SSR_ARTICLE_EXCERPT__: escHtml(article.excerpt),
    __SSR_ARTICLE_KIND__: article.categorySlug === COMMUNITY_STORY ? "community" : "legacy",
    __SSR_ARTICLE_IMAGE_ATTRS__: imageAttrs(article.image, "(min-width: 1280px) 1240px, calc(100vw - 40px)"),
    __SSR_ARTICLE_IMAGE_ALT__: escHtml(article.imageAlt || article.title),
    __SSR_ARTICLE_VIDEO_HTML__: video ? `<div class="article-video-wrap">${video}</div>` : "",
    __SSR_COMMUNITY_LEAD__: article.categorySlug === COMMUNITY_STORY
      ? `<p class="jr-lead">${escHtml(article.excerpt)}</p>` : "",
    __SSR_ARTICLE_BODY__: renderSafeArticleBody(article.content),
    __SSR_RELATED_NEWS__: renderNewsCardsHtml(related, false, lang),
  };
  const html = shell.replace(/__SSR_[A-Z0-9_]+__/g, (token) => replacements[token] ?? token);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
