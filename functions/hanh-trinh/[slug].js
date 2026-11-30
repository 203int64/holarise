import { BRAND_SHORT_NAME } from "../_lib/render.js";
import {
  STORY_SLUG,
  findPublishedStory,
  listPublishedStories,
  loadStoryTranslations,
  localizedStory,
  publishedStoryPaths,
  renderPublishedStory,
  storyUnavailable,
} from "../_lib/stories.js";

async function renderNotFoundResponse(request, env) {
  if (env?.ASSETS) {
    try {
      const notFoundRes = await env.ASSETS.fetch(new Request(new URL("/404.html", request.url)));
      if (notFoundRes && notFoundRes.ok) {
        return new Response(await notFoundRes.text(), {
          status: 404,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
    } catch (_err) {}
  }

  return new Response(
    `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Không tìm thấy bài viết | ${BRAND_SHORT_NAME}</title><link rel="stylesheet" href="/assets/css/styles.css"></head><body style="display:grid;place-items:center;min-height:100vh;padding:24px;text-align:center;"><div><h1 style="margin:0 0 12px;font-size:1.6rem;">Không tìm thấy bài viết</h1><p style="margin:0 0 24px;color:#4c5853;">Bài viết này có thể đã được gỡ xuống hoặc chưa xuất bản.</p><a class="btn btn--primary" href="/hanh-trinh/">Quay lại Hành trình HolaRise</a></div></body></html>`,
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

export async function onRequestGet({ request, env, params }) {
  const slug = String(params?.slug || "").trim();
  if (!STORY_SLUG.test(slug)) {
    return renderNotFoundResponse(request, env);
  }

  if (!env?.DB || !env?.ASSETS) {
    return env?.ASSETS
      ? env.ASSETS.fetch(new Request(new URL(`/hanh-trinh/${slug}/index.html`, request.url)))
      : new Response("Not Found", { status: 404 });
  }

  try {
    const [shell, row, catalog] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL("/_templates/news-detail-shell.tpl", request.url))),
      findPublishedStory(env.DB, slug),
      loadStoryTranslations(env, request),
    ]);
    if (!row) return renderNotFoundResponse(request, env);
    if (!shell.ok) return storyUnavailable();
    const related = await listPublishedStories(env.DB, catalog, "vi", { omitSlug: slug, limit: 2 }).catch(() => []);
    return renderPublishedStory(await shell.text(), localizedStory(row, catalog), related, publishedStoryPaths(slug, catalog));
  } catch {
    return storyUnavailable();
  }
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
