import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

import { onRequest as middlewareOnRequest } from "../functions/_middleware.js";
import { renderBioPageResponse } from "../functions/bio/index.js";
import { onRequestGet as eventSlugGet } from "../functions/su-kien/[slug].js";
import { onRequestGet as enEventSlugGet } from "../functions/en/events/[slug].js";
import { onRequestGet as postSlugGet } from "../functions/hanh-trinh/[slug].js";
import { onRequestGet as memberCardGet } from "../functions/tv/[code].js";
import { validateEventInput, validatePostInput } from "../functions/_lib/validation.js";
import {
  buildVideoObjectSchema,
  extractYoutubeVideoId,
  fetchChannelYoutubeVideos,
  normalizeYoutubeUrl,
  parseYoutubeAtomFeed,
  renderLiteYoutubeHtml,
} from "../functions/_lib/youtube.js";

const DIST_DIR = path.resolve("dist");

function createMockD1(db) {
  return {
    prepare(sql) {
      return {
        _params: [],
        bind(...args) {
          this._params = args;
          return this;
        },
        async first() {
          return db.prepare(sql).get(...this._params) || null;
        },
        async all() {
          return { results: db.prepare(sql).all(...this._params) || [] };
        },
        async run() {
          const info = db.prepare(sql).run(...this._params);
          return { meta: { changes: Number(info?.changes || 0) } };
        },
      };
    },
  };
}

function createDistAssets() {
  return {
    async fetch(req) {
      const url = new URL(req.url);
      let rel = url.pathname.replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) rel += "index.html";
      const filePath = path.join(DIST_DIR, rel);
      if (!fs.existsSync(filePath)) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(fs.readFileSync(filePath, "utf8"), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  };
}

const SAMPLE_YOUTUBE_ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <title>HolaRise</title>
  <entry>
    <yt:videoId>dQw4w9WgXcQ</yt:videoId>
    <title>HolaHeart &amp; Cuộc Đời Của Cha tại Hòa Lạc</title>
    <published>2026-11-28T08:00:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i1.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" width="480" height="360"/>
      <media:description>Thước phim tổng kết buổi gặp cuối tuần cùng sinh viên Hòa Lạc.</media:description>
    </media:group>
  </entry>
</feed>`;

test("YouTube helpers: strict video ID extraction, Atom RSS parsing, Edge cache & VideoObject JSON-LD", async () => {
  assert.equal(extractYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share"), "dQw4w9WgXcQ");
  assert.equal(extractYoutubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=abc"), "dQw4w9WgXcQ");
  assert.equal(extractYoutubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYoutubeVideoId("https://evil.example/watch?v=dQw4w9WgXcQ"), "");
  assert.equal(extractYoutubeVideoId("javascript:alert(1)"), "");
  assert.equal(normalizeYoutubeUrl("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube.com/watch?v=dQw4w9WgXcQ");

  const parsed = parseYoutubeAtomFeed(SAMPLE_YOUTUBE_ATOM, 4);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].videoId, "dQw4w9WgXcQ");
  assert.equal(parsed[0].title, "HolaHeart & Cuộc Đời Của Cha tại Hòa Lạc");

  // Cache hit + fail-open behavior
  const memCache = new Map();
  let fetchCalls = 0;
  const mockCache = {
    async match(req) {
      const hit = memCache.get(req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      memCache.set(req.url, res.clone());
    },
  };
  const mockFetcher = async () => {
    fetchCalls += 1;
    return new Response(SAMPLE_YOUTUBE_ATOM, { status: 200 });
  };
  const first = await fetchChannelYoutubeVideos({ fetcher: mockFetcher, cache: mockCache, limit: 2 });
  const second = await fetchChannelYoutubeVideos({ fetcher: mockFetcher, cache: mockCache, limit: 2 });
  assert.equal(fetchCalls, 1, "Second call must hit Edge cache");
  assert.equal(first.length, 1);
  assert.equal(second[0].videoId, "dQw4w9WgXcQ");

  const failed = await fetchChannelYoutubeVideos({
    fetcher: async () => {
      throw new Error("network down");
    },
    cache: null,
  });
  assert.deepEqual(failed, []);

  const schema = buildVideoObjectSchema({
    videoId: "dQw4w9WgXcQ",
    title: "HolaHeart Recap",
    uploadDate: "2026-11-28",
    pageUrl: "https://holarise.org/bio/",
  });
  assert.equal(schema["@type"], "VideoObject");
  assert.equal(schema.embedUrl, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");

  const facadeHtml = renderLiteYoutubeHtml({ videoId: "dQw4w9WgXcQ", title: "Test <script>x</script>" });
  assert.match(facadeHtml, /data-yt-id="dQw4w9WgXcQ"/);
  assert.match(facadeHtml, /loading="lazy"/);
  assert.doesNotMatch(facadeHtml, /<script>/);
});

test("Validation accepts canonical YouTube URLs on events & posts and rejects unsafe URLs", () => {
  const okEvent = validateEventInput({
    title: "HolaHeart Cuối Tuần",
    kind: "past",
    date: "2026-11-15",
    youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
  });
  assert.equal(okEvent.ok, true);
  assert.equal(okEvent.value.youtube_url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");

  const badEvent = validateEventInput({
    title: "HolaHeart Cuối Tuần",
    kind: "past",
    date: "2026-11-15",
    youtubeUrl: "https://evil.example/video",
  });
  assert.equal(badEvent.ok, false);
  assert.ok(badEvent.fields.youtubeUrl);

  const okPost = validatePostInput({
    title: "Hành trình HolaHeart Hòa Lạc",
    excerpt: "Buổi gặp ấm áp của sinh viên Hòa Lạc cuối tuần qua.",
    content: "Nội dung tổng kết buổi gặp thật.",
    youtubeUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ",
  });
  assert.equal(okPost.ok, true);
  assert.equal(okPost.value.youtube_url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
});

test("Edge middleware redirects /go to /bio/ (301) preserving UTM query params", async () => {
  const res = await middlewareOnRequest({
    request: new Request("https://holarise.org/go?utm_source=instagram&utm_campaign=bio"),
    env: {},
    next: async () => new Response("ok"),
  });
  assert.equal(res.status, 301);
  assert.equal(
    res.headers.get("Location"),
    "https://holarise.org/bio/?utm_source=instagram&utm_campaign=bio"
  );
});

test("Editorial Bio Hub (/bio & /en/bio) hydrates live D1 seats, auto-hides empty YouTube, and renders VideoObject when videos exist", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE events (
      id TEXT PRIMARY KEY, kind TEXT, type TEXT, filters_json TEXT, date TEXT, date_display TEXT,
      time TEXT, location TEXT, fee TEXT, seats TEXT, seat_capacity INTEGER DEFAULT 0,
      external_booked INTEGER DEFAULT 0, show_seat_bar INTEGER DEFAULT 0, title TEXT, title_en TEXT,
      summary TEXT, summary_en TEXT, highlights_json TEXT, participants TEXT, image TEXT,
      image_alt TEXT, zalo_group_url TEXT, rsvp_closed INTEGER DEFAULT 0, stage_override TEXT DEFAULT 'auto',
      reel_audio_url TEXT DEFAULT '', reel_audio_title TEXT DEFAULT '', youtube_url TEXT DEFAULT '',
      status TEXT, sort_order INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE registrations (id TEXT PRIMARY KEY, event_id TEXT, status TEXT);
    CREATE TABLE posts (
      id TEXT PRIMARY KEY, slug TEXT, title TEXT, category TEXT, category_slug TEXT, filters_json TEXT,
      date TEXT, date_display TEXT, read_time TEXT, author TEXT, image TEXT, image_alt TEXT,
      excerpt TEXT, content_json TEXT, youtube_url TEXT DEFAULT '', status TEXT,
      created_at TEXT, updated_at TEXT
    );
  `);

  sqlite
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, seat_capacity, external_booked, show_seat_bar, title, title_en, summary, summary_en, highlights_json, participants, image, image_alt, status, sort_order, created_at, updated_at)
       VALUES ('ev-future', 'upcoming', 'HolaHeart', '["holaheart"]', '2027-01-10', 'CN, 10/01/2027', '15:00 – 17:30', 'Tân Xã, Hòa Lạc', 'Miễn phí', '', 30, 5, 1, 'Chiều tĩnh tại đầu năm', 'New Year Listening Circle', 'Buổi ngồi lại lắng nghe đầu năm tại Hòa Lạc.', 'An open listening circle in Hoa Lac.', '[]', '', '/assets/images/activity-workshop.jpg', 'HolaHeart', 'published', 0, '2026-11-29', '2026-11-29')`
    )
    .run();
  sqlite
    .prepare("INSERT INTO registrations (id, event_id, status) VALUES ('r1', 'ev-future', 'new'), ('r2', 'ev-future', 'attended'), ('r3', 'ev-future', 'cancelled')")
    .run();
  sqlite
    .prepare(
      `INSERT INTO posts (id, slug, title, category, category_slug, filters_json, date, date_display, read_time, author, image, image_alt, excerpt, content_json, youtube_url, status, created_at, updated_at)
       VALUES ('p1', 'holaheart-recap', 'Hành trình HolaHeart đầu tiên', 'HolaHeart', 'workshop', '["holaheart"]', '2026-11-15', '15/11/2026', '2 phút đọc', 'HolaRise', '/assets/images/activity-workshop.jpg', 'Recap', 'Tóm tắt buổi gặp đầu tiên tại Hòa Lạc.', '["Đoạn 1"]', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'published', '2026-11-15', '2026-11-15')`
    )
    .run();

  const env = { DB: createMockD1(sqlite), ASSETS: createDistAssets() };

  // 1. Empty YouTube feed -> zero empty video boxes
  const resNoYt = await renderBioPageResponse({
    request: new Request("https://holarise.org/bio/"),
    env,
    isEn: false,
    youtubeFetcher: async () => new Response("<feed></feed>", { status: 200 }),
  });
  const htmlNoYt = await resNoYt.text();
  assert.equal(resNoYt.status, 200);
  assert.match(htmlNoYt, /Còn 23\/30 chỗ/, "30 - 5 external - 2 active web = 23 seats left");
  assert.doesNotMatch(htmlNoYt, /bio-video-block/, "Empty YouTube channel must hide video section");

  // 2. Non-empty YouTube feed on EN Bio Hub -> renders facade + VideoObject + #rsvp link
  const resEnYt = await renderBioPageResponse({
    request: new Request("https://holarise.org/en/bio/"),
    env,
    isEn: true,
    youtubeFetcher: async () => new Response(SAMPLE_YOUTUBE_ATOM, { status: 200 }),
  });
  const htmlEnYt = await resEnYt.text();
  assert.equal(resEnYt.status, 200);
  assert.match(htmlEnYt, /23\/30 seats left/);
  assert.match(htmlEnYt, /#rsvp/);
  assert.match(htmlEnYt, /data-yt-id="dQw4w9WgXcQ"/);
  assert.match(htmlEnYt, /"@type":"VideoObject"/);

  // 3. Post detail SSR renders lite-youtube + VideoObject
  const postRes = await postSlugGet({
    request: new Request("https://holarise.org/hanh-trinh/holaheart-recap/"),
    env,
    params: { slug: "holaheart-recap" },
  });
  const postHtml = await postRes.text();
  assert.equal(postRes.status, 200);
  assert.match(postHtml, /data-yt-id="dQw4w9WgXcQ"/);
  assert.match(postHtml, /"@type":"VideoObject"/);
});

test("Memory Stage (VN & EN) injects 9:16 Story Card trigger, scannable QR SVG & optional YouTube VideoObject, and Member Passport exposes 9:16 Story button without PII", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE events (
      id TEXT PRIMARY KEY, kind TEXT, type TEXT, filters_json TEXT, date TEXT, date_display TEXT,
      time TEXT, location TEXT, fee TEXT, seats TEXT, seat_capacity INTEGER DEFAULT 0,
      external_booked INTEGER DEFAULT 0, show_seat_bar INTEGER DEFAULT 0, title TEXT, title_en TEXT,
      summary TEXT, summary_en TEXT, highlights_json TEXT, participants TEXT, image TEXT,
      image_alt TEXT, zalo_group_url TEXT, rsvp_closed INTEGER DEFAULT 0, stage_override TEXT DEFAULT 'auto',
      reel_audio_url TEXT DEFAULT '', reel_audio_title TEXT DEFAULT '', youtube_url TEXT DEFAULT '',
      status TEXT, sort_order INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE media_albums (id TEXT PRIMARY KEY, slug TEXT, title TEXT, description TEXT DEFAULT '', event_date TEXT, date_display TEXT DEFAULT '', location TEXT DEFAULT '', filters_json TEXT DEFAULT '[]', drive_url TEXT DEFAULT '', cover_url TEXT DEFAULT '', status TEXT DEFAULT 'published', visibility TEXT DEFAULT 'public', sort_order INTEGER DEFAULT 0, event_id TEXT, created_by TEXT DEFAULT '', created_at TEXT, updated_at TEXT);
    CREATE TABLE media_photos (id TEXT PRIMARY KEY, album_id TEXT, url TEXT, web_url TEXT, web_media_key TEXT, caption TEXT, alt TEXT, photographer TEXT, media_type TEXT DEFAULT 'image', approval_status TEXT DEFAULT 'approved', sort_order INTEGER DEFAULT 0, created_at TEXT);
    CREATE TABLE activity_reflections (id TEXT PRIMARY KEY, activity_slug TEXT, status TEXT);
    CREATE TABLE members (id TEXT PRIMARY KEY, member_code TEXT, name TEXT, email TEXT, phone_norm TEXT, organization TEXT, role_title TEXT, pillar_choice TEXT, bio TEXT, avatar_url TEXT, is_active INTEGER DEFAULT 1, created_at TEXT);
    CREATE TABLE registrations (id TEXT PRIMARY KEY, member_id TEXT, event_id TEXT, activity_title TEXT, email TEXT, phone TEXT, status TEXT, created_at TEXT);
    CREATE TABLE member_reflections (id TEXT PRIMARY KEY, member_id TEXT, activity_slug TEXT, activity_title TEXT, content TEXT, mood TEXT, status TEXT, created_at TEXT);
  `);

  sqlite
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, title_en, summary, summary_en, highlights_json, participants, image, image_alt, youtube_url, status, sort_order, created_at, updated_at)
       VALUES ('ev-past-yt', 'past', 'HolaHeart', '["holaheart"]', '2026-11-15', '15/11/2026', '15:00 – 17:30', 'MusicSpace, Hòa Lạc', 'Miễn phí', '', 'Cuộc Đời Của Cha', 'A Father Story', 'Buổi lắng nghe về cha tại Hòa Lạc.', 'A listening evening on fatherhood in Hoa Lac.', '[]', '25', '/assets/images/activity-workshop.jpg', 'HolaHeart', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'published', 0, '2026-11-15', '2026-11-15')`
    )
    .run();
  sqlite
    .prepare(
      `INSERT INTO members (id, member_code, name, email, phone_norm, organization, role_title, pillar_choice, bio, avatar_url, is_active, created_at)
       VALUES ('m1', 'HR-261129-01', 'Minh Anh', 'secret-pii@example.com', '0912345678', 'ĐH FPT Hòa Lạc', 'Thành viên', 'holaheart', 'Lắng nghe và trưởng thành', '', 1, '2026-11-15T08:00:00Z')`
    )
    .run();

  const env = { DB: createMockD1(sqlite), ASSETS: createDistAssets() };

  const viMemRes = await eventSlugGet({
    request: new Request("https://holarise.org/su-kien/ev-past-yt/"),
    env,
    params: { slug: "ev-past-yt" },
  });
  const viMemHtml = await viMemRes.text();
  assert.equal(viMemRes.status, 200);
  assert.match(viMemHtml, /data-story-card-trigger="memory"/);
  assert.match(viMemHtml, /<template id="memory-story-qr"><svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(viMemHtml, /data-yt-id="dQw4w9WgXcQ"/);
  assert.match(viMemHtml, /"@type":"VideoObject"/);

  const enMemRes = await enEventSlugGet({
    request: new Request("https://holarise.org/en/events/ev-past-yt/"),
    env,
    params: { slug: "ev-past-yt" },
  });
  const enMemHtml = await enMemRes.text();
  assert.equal(enMemRes.status, 200);
  assert.match(enMemHtml, /data-story-lang="en"/);
  assert.match(enMemHtml, /data-yt-id="dQw4w9WgXcQ"/);

  const passRes = await memberCardGet({
    request: new Request("https://holarise.org/tv/HR-261129-01"),
    env,
    params: { code: "HR-261129-01" },
  });
  const passHtml = await passRes.text();
  assert.equal(passRes.status, 200);
  assert.match(passHtml, /id="tv-story-btn"/);
  assert.doesNotMatch(passHtml, /secret-pii@example\.com/);
  assert.doesNotMatch(passHtml, /0912345678/);
});
