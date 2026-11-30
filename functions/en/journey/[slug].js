import {
  STORY_SLUG,
  findPublishedStory,
  listPublishedStories,
  loadStoryTranslations,
  localizedStory,
  publishedStoryPaths,
  renderPublishedStory,
  storyUnavailable,
} from "../../_lib/stories.js";

function renderNotFoundEn() {
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Story Not Found | HolaRise</title><link rel="stylesheet" href="/assets/css/styles.css"></head><body style="display:grid;place-items:center;min-height:100vh;padding:24px;text-align:center;"><div><h1 style="margin:0 0 12px;font-size:1.6rem;">Story not found</h1><p style="margin:0 0 24px;color:#4c5853;">This story may have been removed or is not yet published.</p><a class="btn btn--primary" href="/en/journey/">Back to HolaRise Journey</a></div></body></html>`,
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

export async function onRequestGet({ request, env, params }) {
  const slug = String(params?.slug || "").trim();
  if (!STORY_SLUG.test(slug)) {
    return renderNotFoundEn();
  }

  if (!env?.ASSETS) return renderNotFoundEn();
  if (!env.DB) {
    const staticRes = await env.ASSETS.fetch(new Request(new URL(`/en/journey/${slug}/index.html`, request.url)));
    return staticRes.ok ? staticRes : renderNotFoundEn();
  }

  try {
    const [shell, row, catalog] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL("/_templates/en-news-detail-shell.tpl", request.url))),
      findPublishedStory(env.DB, slug),
      loadStoryTranslations(env, request),
    ]);
    const article = localizedStory(row, catalog, "en");
    if (!article) return renderNotFoundEn();
    if (!shell.ok) return storyUnavailable("en");
    const related = await listPublishedStories(env.DB, catalog, "en", { omitSlug: slug, limit: 2 }).catch(() => []);
    return renderPublishedStory(await shell.text(), article, related, publishedStoryPaths(slug, catalog), "en");
  } catch {
    return storyUnavailable("en");
  }
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
