import test from "node:test";
import assert from "node:assert/strict";
import { encodePostContent, validatePostInput, parsePostPhoto } from "../functions/_lib/validation.js";
import { serializePostRow, renderNewsCardsHtml, renderSafeArticleBody } from "../functions/_lib/render.js";
import { localizedStory, publishedStoryPaths, postMediaIssue, renderPublishedStory } from "../functions/_lib/stories.js";

const story = {
  title: "Bài viết thử nghiệm", category: "Chuyện chúng mình", author: "Người viết",
  date: "2026-12-21", excerpt: "Lời dẫn của bài viết thử nghiệm.",
  location: "Địa điểm & <thử>", filters: ["holaheart"],
  content: "Đoạn đầu.\n![Cảnh <thử> & ảnh](/api/media/img-sample.webp)\nĐoạn cuối.",
};
const cover = "/assets/images/test.jpg";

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
