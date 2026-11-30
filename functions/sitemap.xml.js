import { absUrl, escHtml, resolveEventHref, resolvePublicEventHrefEn, splitEventsByDate } from "./_lib/render.js";
import { loadStoryTranslations, publishedStoryPaths, storyContentDate, storyUnavailable } from "./_lib/stories.js";

const STATIC_PAIRS = [
  ["/", "/en/", "1.0", "0.9", "weekly"],
  ["/gioi-thieu/", "/en/about/", "0.9", "0.8", "monthly"],
  ["/lich-hoat-dong/", "/en/schedule/", "0.9", "0.9", "weekly"],
  ["/hanh-trinh/", "/en/journey/", "0.9", "0.8", "weekly"],
  ["/tham-gia/", "/en/join/", "0.9", "0.8", "monthly"],
  ["/bio/", "/en/bio/", "0.7", "0.6", "weekly"],
  ["/chinh-sach/", "/en/privacy/", "0.5", "0.5", "yearly"],
];

export async function getSitemapEntries({ request, env }) {
  const [postsRes, eventsRes, catalog] = await Promise.all([
    env.DB.prepare("SELECT slug, updated_at, date FROM posts WHERE status = 'published' ORDER BY date DESC LIMIT 500").all(),
    env.DB.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY sort_order ASC, date ASC LIMIT 100").all(),
    loadStoryTranslations(env, request),
  ]);

  const seen = new Set();
  const entries = [];
  const pushUrl = (path, lastmod, freq, prio, { viPath = "", enPath = "" } = {}) => {
    if (!path) return;
    const loc = absUrl(path);
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push({ loc, lastmod, freq, prio, viPath, enPath });
  };

  for (const [viPath, enPath, viPrio, enPrio, freq] of STATIC_PAIRS) {
    pushUrl(viPath, "", freq, viPrio, { viPath, enPath });
    pushUrl(enPath, "", freq, enPrio, { viPath, enPath });
  }

  const { upcoming, past } = splitEventsByDate(eventsRes.results || []);
  for (const [events, frequency, viPriority, enPriority] of [
    [upcoming, "weekly", "0.9", "0.8"],
    [past, "monthly", "0.7", "0.6"],
  ]) {
    for (const ev of events) {
      const viPath = resolveEventHref(ev);
      const enPath = resolvePublicEventHrefEn(ev);
      const lastmod = storyContentDate(ev.updatedAt);
      pushUrl(viPath, lastmod, frequency, viPriority, { viPath, enPath });
      pushUrl(enPath, lastmod, frequency, enPriority, { viPath, enPath });
    }
  }

  for (const row of postsRes.results || []) {
    const { vi: viPath, en: enPath } = publishedStoryPaths(row.slug, catalog);
    const publishedDate = storyContentDate(row.date);
    pushUrl(viPath, storyContentDate(row.updated_at) || publishedDate, "monthly", "0.7", { viPath, enPath });
    if (enPath) {
      pushUrl(enPath, storyContentDate(catalog[row.slug].en.updatedAt) || publishedDate, "monthly", "0.7", { viPath, enPath });
    }
  }

  return entries;
}

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return env?.ASSETS
      ? env.ASSETS.fetch(new Request(new URL("/sitemap.xml", request.url)))
      : new Response("Not Found", { status: 404 });
  }

  const entries = await getSitemapEntries({ request, env }).catch(() => null);
  if (!entries) return storyUnavailable();
  const urlXml = entries.map(({ loc, lastmod, freq, prio, viPath, enPath }) => {
    const altXml =
      viPath && enPath
        ? `\n    <xhtml:link rel="alternate" hreflang="vi" href="${escHtml(absUrl(viPath))}"/>` +
          `\n    <xhtml:link rel="alternate" hreflang="en" href="${escHtml(absUrl(enPath))}"/>` +
          `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${escHtml(absUrl(viPath))}"/>`
        : "";
    const lastmodXml = lastmod ? `\n    <lastmod>${escHtml(lastmod)}</lastmod>` : "";
    return `  <url>
    <loc>${escHtml(loc)}</loc>${altXml}${lastmodXml}
    <changefreq>${freq}</changefreq>
    <priority>${prio}</priority>
  </url>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlXml}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
