import { isRestrictedMediaUrl } from "./media-access.js";
import { COMMUNITY_STORY, parsePostPhoto } from "./validation.js";
import {
  absUrl,
  buildArticleSchemas,
  escHtml,
  imageAttrs,
  publicCalendarSql,
  renderNewsCardsHtml,
  renderPastWorkshopsHtml,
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

export async function renderJourneyIndex(html, db, posts, lang = "vi", albums = [], approvedPhotos = []) {
  html = filterStoryArchiveLinks(html, posts);
  // Rise already gets the public calendar from /api/programme. Its legacy
  // links tell the archive which diary URLs are still published.
  const rise = html.includes('class="jr-events"');
  if (!rise) {
    const { results } = await db.prepare(publicCalendarSql).all();
    const { past } = splitEventsByDate(results);
    // An invitation's image can be a generic database default, not a photo of the gathering.
    const publicEvents = new Map(albums.filter(a => a.visibility === "public" && a.event_id)
      .map(a => [a.id, a.event_id]));
    const covers = new Map();
    for (const photo of approvedPhotos) {
      const eventId = publicEvents.get(photo.album_id);
      if (eventId && !covers.has(eventId)) covers.set(eventId, photo.url);
    }
    const timeline = past.sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map(event => ({ ...event, image: covers.get(event.id) || "" }));
    html = replaceMarker(html, "JOURNEY_PAST", renderPastWorkshopsHtml(timeline, lang, { useFallback: false }));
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
