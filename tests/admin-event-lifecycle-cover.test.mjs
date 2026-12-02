import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import { onRequestGet as adminEventsGet } from "../functions/api/admin/events/index.js";
import { onRequestPut as adminEventPut } from "../functions/api/admin/events/[id].js";
import { describeMediaRestriction } from "../functions/_lib/media-access.js";

const ROOT = process.cwd();

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  const migrations = [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0004_holaheart_first_event.sql",
    "migrations/0005_cuoc_doi_cua_cha_event.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0008_cms_members_and_reflections.sql",
    "migrations/0010_admin_passkeys_and_profile.sql",
    "migrations/0011_event_seats_and_slugs.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0018_event_zalo_url.sql",
    "migrations/0019_event_memory_stage.sql",
    "migrations/0020_deep_member_media_event_control.sql",
  ];
  for (const file of migrations) {
    db.exec(fs.readFileSync(path.join(ROOT, file), "utf8"));
  }
  class Stmt {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...params) {
      return new Stmt(this.sql, params);
    }
    async first() {
      return db.prepare(this.sql).get(...this.params) ?? null;
    }
    async all() {
      return { results: db.prepare(this.sql).all(...this.params) };
    }
    async run() {
      const r = db.prepare(this.sql).run(...this.params);
      return { success: true, meta: { changes: Number(r.changes || 0) } };
    }
  }
  return {
    _raw: db,
    prepare(sql) {
      return new Stmt(sql);
    },
  };
}

function makeReq(urlPath, { method = "GET", body, cookie = "" } = {}) {
  const headers = new Headers({
    Origin: "https://holarise.org",
  });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (cookie) headers.set("Cookie", cookie);
  return new Request(`https://holarise.org${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function bootstrapAdmin(DB) {
  const env = { DB, SOLE_ADMIN_PREFIX: "203int64" };
  const res = await authBootstrap({
    env,
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: {
        email: "203int64@holarise.org",
        password: "Password1234!",
        name: "Admin Test",
      },
    }),
  });
  assert.equal(res.status, 201);
  const setCookie = res.headers.get("Set-Cookie") || "";
  const cookie = setCookie.split(";")[0];
  return { env, cookie };
}

test("GET /api/admin/events auto-transitions expired upcoming events to past and syncs D1", async () => {
  const DB = createMockD1();
  const { env, cookie } = await bootstrapAdmin(DB);

  const now = new Date().toISOString();
  // Insert an expired upcoming event (auto), an expired upcoming event forced to 'invite', and a future upcoming event
  DB._raw
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, stage_override, created_at, updated_at)
       VALUES (?, 'upcoming', 'HolaHeart', '["holaheart"]', '2025-11-29', '29/11/2025', '19:15 – 21:30', 'Mây Lang Thang', 'Miễn phí', '', 'Sự kiện đã qua hạn', 'Mô tả ngắn sự kiện đã qua', '[]', '', '/assets/images/activity-workshop.jpg', 'Alt', 'published', 1, 'auto', ?, ?)`
    )
    .run("ev-expired-auto", now, now);

  DB._raw
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, stage_override, created_at, updated_at)
       VALUES (?, 'upcoming', 'HolaHeart', '["holaheart"]', '2025-11-20', '20/11/2025', '19:15 – 21:30', 'Mây Lang Thang', 'Miễn phí', '', 'Sự kiện ép thư mời', 'Mô tả ngắn sự kiện ép thư mời', '[]', '', '/assets/images/activity-workshop.jpg', 'Alt', 'published', 2, 'invite', ?, ?)`
    )
    .run("ev-forced-invite", now, now);

  DB._raw
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, stage_override, created_at, updated_at)
       VALUES (?, 'upcoming', 'HolaGreen', '["holagreen"]', '2099-05-01', '01/05/2099', '08:00 – 10:30', 'Hòa Lạc', 'Miễn phí', '', 'Sự kiện tương lai', 'Mô tả ngắn sự kiện tương lai', '[]', '', '/assets/images/activity-workshop.jpg', 'Alt', 'published', 3, 'auto', ?, ?)`
    )
    .run("ev-future", now, now);

  const res = await adminEventsGet({
    env,
    request: makeReq("/api/admin/events?limit=150", { cookie }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);

  const byId = new Map(data.items.map((item) => [item.id, item]));
  assert.equal(byId.get("ev-expired-auto").effectiveKind, "past");
  assert.equal(byId.get("ev-expired-auto").kind, "past");
  assert.equal(byId.get("ev-expired-auto").isFinished, true);

  assert.equal(byId.get("ev-forced-invite").effectiveKind, "upcoming");
  assert.equal(byId.get("ev-forced-invite").kind, "upcoming");

  assert.equal(byId.get("ev-future").effectiveKind, "upcoming");
  assert.equal(byId.get("ev-future").kind, "upcoming");

  // Verify D1 row was synced to 'past' for expired auto event, and untouched for forced invite
  const expiredRow = DB._raw.prepare("SELECT kind FROM events WHERE id = ?").get("ev-expired-auto");
  assert.equal(expiredRow.kind, "past");
  const forcedRow = DB._raw.prepare("SELECT kind FROM events WHERE id = ?").get("ev-forced-invite");
  assert.equal(forcedRow.kind, "upcoming");

  // Verify ?kind=upcoming excludes expired event
  const upRes = await adminEventsGet({
    env,
    request: makeReq("/api/admin/events?kind=upcoming", { cookie }),
  });
  const upData = await upRes.json();
  assert.ok(!upData.items.some((e) => e.id === "ev-expired-auto"));
  assert.ok(upData.items.some((e) => e.id === "ev-future"));
});

test("Real album photo as event cover gives clear restriction reason and succeeds when album is public + photo approved", async () => {
  const DB = createMockD1();
  const { env, cookie } = await bootstrapAdmin(DB);
  const now = new Date().toISOString();

  DB._raw
    .prepare(
      `INSERT INTO events (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, created_at, updated_at)
       VALUES (?, 'past', 'HolaHeart', '["holaheart"]', '2025-11-29', '29/11/2025', '19:15 – 21:30', 'Mây Lang Thang', 'Miễn phí', '', 'Cuộc Đời Của Cha', 'Buổi gặp ấm áp tại Hòa Lạc', '[]', '', '/assets/images/activity-workshop.jpg', 'Alt', 'published', 1, ?, ?)`
    )
    .run("ev-cha", now, now);

  DB._raw
    .prepare(
      `INSERT INTO media_albums (id, slug, title, description, event_date, date_display, location, filters_json, drive_url, cover_url, status, visibility, event_id, sort_order, created_by, created_at, updated_at)
       VALUES ('alb-cha', 'cuoc-doi-cua-cha', 'Cuộc Đời Của Cha', '', '2025-11-29', '29/11/2025', 'Mây Lang Thang', '[]', '', '', 'draft', 'public', 'ev-cha', 0, 'admin@holarise.org', ?, ?)`
    )
    .run(now, now);

  const realPhotoUrl = "/api/media/drive/REALPHOTO12345";
  DB._raw
    .prepare(
      `INSERT INTO media_photos (id, album_id, media_key, url, caption, alt, photographer, is_featured_home, sort_order, uploaded_by, approval_status, created_at, updated_at)
       VALUES ('pho-real-1', 'alb-cha', 'drive:REALPHOTO12345', ?, 'Khoảnh khắc thật', 'Ảnh thật buổi gặp', 'Team', 0, 1, 'admin@holarise.org', 'approved', ?, ?)`
    )
    .run(realPhotoUrl, now, now);

  // 1. Draft album -> 400 with explicit 'Nháp' reason
  const draftRes = await adminEventPut({
    env,
    params: { id: "ev-cha" },
    request: makeReq("/api/admin/events/ev-cha", {
      method: "PUT",
      cookie,
      body: { image: realPhotoUrl },
    }),
  });
  assert.equal(draftRes.status, 400);
  const draftErr = await draftRes.json();
  assert.match(draftErr.error?.fields?.image || "", /Nháp/i);

  // 2. Published but members_only -> 400 with explicit visibility reason
  DB._raw.prepare("UPDATE media_albums SET status = 'published', visibility = 'members_only' WHERE id = 'alb-cha'").run();
  const visCheck = await describeMediaRestriction(env, makeReq("/api/admin/events/ev-cha"), realPhotoUrl);
  assert.equal(visCheck.restricted, true);
  assert.equal(visCheck.code, "album_visibility");

  // 3. Public album but photo pending -> 400 with explicit 'chờ duyệt' reason
  DB._raw.prepare("UPDATE media_albums SET status = 'published', visibility = 'public' WHERE id = 'alb-cha'").run();
  DB._raw.prepare("UPDATE media_photos SET approval_status = 'pending' WHERE id = 'pho-real-1'").run();
  const pendCheck = await describeMediaRestriction(env, makeReq("/api/admin/events/ev-cha"), realPhotoUrl);
  assert.equal(pendCheck.restricted, true);
  assert.equal(pendCheck.code, "photo_pending");

  // 4. Public album + approved photo -> 200 OK and real photo persisted as event cover
  DB._raw.prepare("UPDATE media_photos SET approval_status = 'approved' WHERE id = 'pho-real-1'").run();
  const okRes = await adminEventPut({
    env,
    params: { id: "ev-cha" },
    request: makeReq("/api/admin/events/ev-cha", {
      method: "PUT",
      cookie,
      body: { image: realPhotoUrl, imageAlt: "Ảnh thật Cuộc Đời Của Cha" },
    }),
  });
  assert.equal(okRes.status, 200);
  const okData = await okRes.json();
  assert.equal(okData.item.image, realPhotoUrl);
  assert.equal(okData.item.effectiveKind, "past");
});

test("Admin template and dist include real album photo picker UI", () => {
  const tpl = fs.readFileSync(path.join(ROOT, "templates/admin.html"), "utf8");
  const distHtml = fs.readFileSync(path.join(ROOT, "dist/admin/index.html"), "utf8");
  const adminJs = fs.readFileSync(path.join(ROOT, "assets/js/admin.js"), "utf8");

  assert.match(tpl, /id="btn-ev-pick-album"/);
  assert.match(tpl, /id="ev-album-picker"/);
  assert.match(distHtml, /id="btn-ev-pick-album"/);
  assert.match(distHtml, /id="ev-album-picker"/);
  assert.match(adminJs, /function getEventEffectiveKind\(/);
  assert.match(adminJs, /async function renderEventAlbumPicker\(/);
});
