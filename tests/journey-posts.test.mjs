import test from "node:test";
import assert from "node:assert/strict";
import { encodePostContent, validatePostInput, parsePostPhoto } from "../functions/_lib/validation.js";
import { serializePostRow, renderNewsCardsHtml, renderSafeArticleBody } from "../functions/_lib/render.js";
import { localizedStory, publishedStoryPaths, postMediaIssue, renderJourneyIndex, renderPublishedStory } from "../functions/_lib/stories.js";
import { readFileSync } from "node:fs";

const story = {
  title: "Bài viết thử nghiệm", category: "Chuyện chúng mình", author: "Người viết",
  date: "2026-12-21", excerpt: "Lời dẫn của bài viết thử nghiệm.",
  location: "Địa điểm & <thử>", filters: ["holaheart"],
  content: "Đoạn đầu.\n![Cảnh <thử> & ảnh](/api/media/img-sample.webp)\nĐoạn cuối.",
};
const cover = "/assets/images/test.jpg";

test("Both journey indexes put past events before posts and omit the empty feed prompt", () => {
  for (const [route, events, posts] of [
    ["hanh-trinh", "Sự kiện đã qua", "Chuyện chúng mình"],
    ["en/journey", "Past events", "Our stories"],
  ]) {
    const html = readFileSync(new URL(`../dist/${route}/index.html`, import.meta.url), "utf8");
    const page = html.split('<template id="cms-source"')[0];
    const headings = [...page.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map(m => m[1]);
    assert.ok(headings.includes(events) && headings.indexOf(events) < headings.indexOf(posts));
    assert.doesNotMatch(page, /jr-empty|đang chuẩn bị bài viết đầu tiên|Our next community story/);
    assert.equal(page.split("<!-- CMS:NEWS_LIST:START -->").length, 2);
  }
});

test("Only mapped diaries leave the post grid, including on the translated journey", async () => {
  const row = { title: "Test <report>", category_slug: "holaheart", image: cover, date: "2026-12-01" };
  const catalog = {
    recap: { eventDiary: true, en: { title: "Test <recap>" } },
    editorial: { en: { title: "Independent post" } },
    story: { en: { title: "A story" } },
  };
  for (const lang of ["vi", "en"]) {
    const posts = Object.keys(catalog).map(slug => localizedStory({
      ...row, slug, ...(slug === "story" ? { category_slug: "chuyen-chung-minh" } : {}),
    }, catalog, lang));
    const shell = '<div class="jr-events"></div><!-- CMS:NEWS_LIST:START -->stale<!-- CMS:NEWS_LIST:END -->';
    const html = await renderJourneyIndex(shell, null, posts, lang);
    assert.match(html, /hidden data-diary-link href="[^"]+\/recap\/"/);
    assert.doesNotMatch(html, /stale|<report>|<recap>/);
    assert.equal((html.match(/data-news-card/g) || []).length, 2);
    assert.match(html, /class="card-link" href="[^"]+\/editorial\/"/);
    assert.match(html, /class="card-link" href="[^"]+\/story\/"/);
    assert.doesNotMatch(await renderJourneyIndex(shell, null, [], lang), /data-news-card|data-diary-link|stale/);
  }
});

test("Rise serves ordered event links and public covers in the initial HTML, with no draft diary link", async () => {
  const event = { date: "2020-04-01", title: "Mới <b>", title_en: "New <b>", summary_en: "New event",
    location: "A & B", status: "published" };
  const results = [
    { ...event, id: "older", date: "2019-04-01" },
    { ...event, id: "newer" },
    { ...event, id: "vi-only", title_en: "" },
    { ...event, id: "future", date: "2099-01-01" },
    { ...event, id: "cancelled", closure_reason: "cancelled" },
  ];
  const db = { prepare: () => ({ all: async () => ({ results }) }) };
  const albums = [{ id: "public", event_id: "newer", visibility: "public" },
    { id: "private", event_id: "older", visibility: "members_only" }];
  const photos = [{ album_id: "private", url: "/assets/images/private.jpg" },
    { album_id: "public", url: "javascript:bad()" },
    { album_id: "public", url: cover }];
  for (const lang of ["vi", "en"]) {
    const en = lang === "en";
    const prefix = en ? "/en/events/" : "/su-kien/";
    const draft = (en ? "/en/journey/" : "/hanh-trinh/") + "draft/";
    const shell = '<div class="jr-events"><!-- CMS:RISE_TIMELINE:START -->' +
      '<!-- RISE-CARD:series:old:2019-05-03 --><div class="moment jr-print">' +
      '<a class="ev-entry" href="' + draft + '">Draft</a></div><!-- /RISE-CARD -->' +
      '<!-- CMS:RISE_TIMELINE:END --></div><template id="jr-storage">' +
      '<details class="moment" data-event="old"><summary>Series</summary></details></template>';
    const page = (await renderJourneyIndex(shell, db, [], lang, albums, photos)).split("<template")[0];
    assert.doesNotMatch(page, /draft|private\.jpg|javascript:|<b>|cancelled|future|RISE-CARD/);
    assert.match(page, /newer\/[\s\S]*test\.jpg[\s\S]*<details[\s\S]*older\//);
    assert.ok(page.includes('href="' + prefix + 'newer/"'));
    assert.equal(page.includes('vi-only/'), !en);
    assert.ok(page.includes((en ? "New" : "Mới") + " &lt;b&gt;"));
    assert.ok(page.includes("A &amp; B"));
    assert.equal((page.match(/class="jr-find"/g) || []).length, 1);
    assert.match(page, /loading="eager" fetchpriority="high"/);
  }
});

test("Classic shows a past event without an album and never substitutes another event's photo", async () => {
  const past = { id: "no-album", date: "2020-05-01", title: "No album", status: "published", image: "/assets/images/activity-workshop.jpg" };
  const results = [past, { ...past, id: "cancelled", closure_reason: "cancelled" },
    { ...past, id: "future", date: "2098-04-02" }];
  const db = { prepare: () => ({ all: async () => ({ results }) }) };
  const html = await renderJourneyIndex("<!-- CMS:JOURNEY_PAST:START --><!-- CMS:JOURNEY_PAST:END -->", db, []);
  assert.match(html, /href="\/su-kien\/no-album\/"/);
  assert.doesNotMatch(html, /<img|cancelled|future/);
});

test("The timeline follows event dates and uses only matching public album photos in both languages", async () => {
  const results = [
    { id: "older", date: "2020-03-01", sort_order: 1, title: "Older" },
    { id: "newer", date: "2020-04-01", sort_order: 2, title: "Newer" },
  ];
  const db = { prepare: () => ({ all: async () => ({ results }) }) };
  const albums = [{ id: "a", event_id: "newer", visibility: "members_only" },
    { id: "b", event_id: "older", visibility: "public" }];
  const photos = [{ album_id: "a", url: "/assets/images/private.jpg" },
    { album_id: "b", url: "/assets/images/public.jpg" }];
  for (const lang of ["vi", "en"]) {
    const page = await renderJourneyIndex("<!-- CMS:JOURNEY_PAST:START --><!-- CMS:JOURNEY_PAST:END -->",
      db, [], lang, albums, photos);
    assert.doesNotMatch(page, /private\.jpg/);
    assert.match(page, /newer\/[\s\S]*older\/[\s\S]*public\.jpg/);
  }
});

test("Community stories start as drafts independent of the event pillars, with a cover required to publish", () => {
  const draft = validatePostInput(story).value;
  assert.equal(draft.status, "draft");
  assert.equal(draft.image, "");
  assert.equal(draft.category_slug, "chuyen-chung-minh");
  assert.deepEqual(draft.filters, []);
  for (const image of ["", "/assets/images/activity-environment.jpg", "https://example.org/cover.jpg"]) {
    assert.ok(validatePostInput({ ...story, status: "published", image }).fields.image);
  }
  assert.ok(validatePostInput({ ...story, status: "published", image: cover }).ok);
  assert.ok(validatePostInput({ ...story, location: "a".repeat(161) }).fields.location);
});

test("Location and photo order survive a D1 round trip without changing legacy paragraph arrays", () => {
  const post = validatePostInput(story).value;
  const row = { ...post, content_json: encodePostContent(post), filters_json: "[]" };
  const result = serializePostRow(row);
  assert.equal(result.location, story.location);
  assert.equal(result.pillar, "");
  assert.deepEqual(result.content, story.content.split("\n"));
  assert.equal(localizedStory(row, {}, "en"), null);
  assert.equal(publishedStoryPaths(post.slug, {}).en, "");
  const legacy = { content: ["Câu chuyện cũ"] };
  assert.equal(encodePostContent(legacy), JSON.stringify(legacy.content));
  assert.deepEqual(serializePostRow({ content_json: encodePostContent(legacy) }).content, legacy.content);
  assert.equal(serializePostRow({ content_json: "null" }).location, "");
});

test("Only standalone, captioned photos from allowed image paths can be embedded", () => {
  for (const url of ["//example.org/x", "/api/media/vid-video.mp4", "/assets/images/../x.jpg",
    "/assets/images/x.svg", "/api/media/private.jpg?variant=raw", "https://example.org/image.jpg"]) {
    assert.ok(validatePostInput({ ...story, content: "![Ảnh](" + url + ")" }).fields.content);
  }
  assert.equal(parsePostPhoto("![ ](" + cover + ")"), null);
  assert.equal(parsePostPhoto("![Ảnh](/api/media/drive/abc_0123456789)").caption, "Ảnh");
  const html = renderSafeArticleBody(story.content.split("\n"));
  assert.match(html, /Đoạn đầu[\s\S]*<figure[\s\S]*<figcaption>Cảnh &lt;thử&gt; &amp; ảnh<\/figcaption>[\s\S]*Đoạn cuối/);
  assert.doesNotMatch(html, /<thử>|!\[/);
});

test("Publication fails closed if access to the cover or an embedded upload cannot be checked", async () => {
  const context = { request: new Request("https://example.org/api/admin/posts"), env: {} };
  const post = validatePostInput({ ...story, image: cover }).value;
  assert.ok((await postMediaIssue(context, post)).content);
  assert.ok((await postMediaIssue(context, { ...post, image: "/api/media/img-cover.webp" })).image);
  assert.equal(await postMediaIssue(context, { ...post, content: ["Đoạn đầu"] }), null);
});

test("Public cards and story pages escape fields, with no private review notes or submitter leaked", async () => {
  const post = validatePostInput({ ...story, status: "published", image: cover }).value;
  const row = { ...post, content_json: encodePostContent(post), filters_json: "[]",
    submitted_by: "writer@example.org", review_note: "internal-only" };
  const article = localizedStory(row, {});
  const cards = renderNewsCardsHtml([article], true);
  const page = await renderPublishedStory(
    "__SSR_ARTICLE_KIND__ __SSR_ARTICLE_AUTHOR__ __SSR_ARTICLE_LOCATION__ __SSR_ARTICLE_BODY__",
    article, [], publishedStoryPaths(article.slug, {})
  ).text();
  assert.match(cards, /data-story-kind="community"/);
  assert.match(cards, /Đọc câu chuyện/);
  assert.match(page, /community Người viết/);
  for (const html of [page, cards]) {
    assert.match(html, /Địa điểm &amp; &lt;thử&gt;/);
    assert.doesNotMatch(html, /<thử>|writer@example|internal-only|story-meta|__SSR_/);
  }
});

test("Both languages show the community lead once, before the story body", async () => {
  const post = validatePostInput({ ...story, image: cover, excerpt: "Intro <test> & text" }).value;
  const article = localizedStory({ ...post, content_json: encodePostContent(post) }, {});
  const paths = { vi: "/hanh-trinh/example/", en: "/en/journey/example/" };
  for (const lang of ["vi", "en"]) {
    const prefix = lang === "en" ? "en-" : "";
    const shell = readFileSync(new URL(`../dist/_templates/${prefix}news-detail-shell.tpl`, import.meta.url), "utf8");
    const html = (await renderPublishedStory(shell, article, [], paths, lang).text()).split("<template")[0];
    assert.equal((html.match(/<p class="jr-lead">Intro &lt;test&gt; &amp; text<\/p>/g) || []).length, 1);
    assert.match(html, /class="jr-lead"[\s\S]*Đoạn đầu/);
    assert.doesNotMatch(html.split("<main")[1], /__SSR_COMMUNITY_LEAD__|Intro <test>/);
  }
});
