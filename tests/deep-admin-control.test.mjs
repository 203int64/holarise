import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { receptionEvents } from "../functions/_lib/registration-scope.js";
import { onRequestGet as adminEventsGet } from "../functions/api/admin/events/index.js";
import { onRequestGet as receptionList } from "../functions/api/admin/registrations/index.js";
import { onRequestGet as receptionExport } from "../functions/api/admin/registrations/export.js";
import { onRequestPatch as receptionUpdate } from "../functions/api/admin/registrations/[id]/index.js";
import { onRequestGet as overviewGet } from "../functions/api/admin/overview.js";
import { onRequestGet as doorList, onRequestPost as doorCheckin } from "../functions/api/member/checkin.js";
import { onRequestGet as audienceGet } from "../functions/api/admin/events/[id]/send-email.js";
import { ensureDeepControlSchema } from "../functions/_lib/media-access.js";
import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import { onRequestGet as authStatus } from "../functions/api/auth/status.js";
import { onRequestPost as memberRegister } from "../functions/api/member/auth/register.js";
import { onRequestGet as memberDashboard } from "../functions/api/member/dashboard.js";
import { onRequestGet as memberAlbumsList } from "../functions/api/member/albums/index.js";
import { onRequestPost as memberAlbumPhotoUpload } from "../functions/api/member/albums/[id]/photos.js";
import { onRequestGet as mediaKvGet } from "../functions/api/media/[id].js";
import { onRequestPost as regCreate } from "../functions/api/registrations.js";
import { onRequestGet as adminMembersList } from "../functions/api/admin/members/index.js";
import {
  onRequestGet as adminMember360Get,
  onRequestPatch as adminMemberPatch,
} from "../functions/api/admin/members/[id].js";
import { onRequestPost as adminMemberActions } from "../functions/api/admin/members/[id]/actions.js";
import {
  onRequestGet as adminEventCmdGet,
  onRequestPatch as adminEventCmdPatch,
  onRequestPost as adminEventCmdPost,
} from "../functions/api/admin/events/[id]/command.js";
import {
  onRequestGet as adminAlbumsList,
  onRequestPost as adminAlbumsCreate,
} from "../functions/api/admin/albums/index.js";
import {
  onRequestGet as adminAlbumDetailGet,
  onRequestPatch as adminAlbumDetailPatch,
  onRequestDelete as adminAlbumDetailDelete,
} from "../functions/api/admin/albums/[id]/index.js";
import { onRequestPost as eventFeedbackCreate } from "../functions/api/event-feedback/index.js";
import { onRequestGet as adminEventFeedbackList } from "../functions/api/admin/event-feedback/index.js";
import { onRequestGet as ssrHome } from "../functions/index.js";
import { onRequestGet as ssrEnHome } from "../functions/en/index.js";
import { onRequestGet as ssrJourney } from "../functions/hanh-trinh/index.js";
import { onRequestGet as ssrEnJourney } from "../functions/en/journey/index.js";
import { onRequestGet as ssrEventPage } from "../functions/su-kien/[slug].js";
import { onRequestGet as ssrEnEventPage } from "../functions/en/events/[slug].js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0004_holaheart_first_event.sql",
    "migrations/0005_cuoc_doi_cua_cha_event.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0011_event_seats_and_slugs.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0017_member_photo_contributions.sql",
    "migrations/0018_event_zalo_url.sql",
    "migrations/0019_event_memory_stage.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0021_video_media_support.sql",
  ]) {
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
    rawDb: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function createMockKV() {
  const store = new Map();
  return {
    async put(key, value, opts = {}) {
      store.set(key, { value, metadata: opts.metadata || {} });
    },
    async getWithMetadata(key) {
      const item = store.get(key);
      if (!item) return { value: null, metadata: null };
      return { value: item.value, metadata: item.metadata };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function createMockAssets() {
  const memoryShell = `<!DOCTYPE html><html><head><title>__SSR_PAGE_TITLE__</title><meta property="og:image" content="__SSR_OG_IMAGE_URL__"></head><body data-stage="memory" data-album="__SSR_MEMORY_ALBUM_ID__"><h1>__SSR_EVENT_TITLE__</h1><div id="gallery">__SSR_MEMORY_GALLERY_HTML__</div></body></html>`;
  return {
    async fetch(req) {
      const p = new URL(req.url).pathname;
      if (p === "/_templates/event-memory-shell.tpl") {
        return new Response(memoryShell, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      if (p === "/_templates/event-invitation-shell.tpl") {
        return new Response(fs.readFileSync(path.join(ROOT, "dist/_templates/event-invitation-shell.tpl"), "utf8"), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      const rel = p.replace(/^\/+/, "");
      const filePath = path.join(ROOT, "dist", rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return new Response(fs.readFileSync(filePath, "utf8"), {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return new Response("Not Found", { status: 404 });
    },
  };
}

function makeReq(urlPath, { method = "GET", body, cookie = "", headers = {} } = {}) {
  const h = new Headers({ Origin: "https://holarise.org", ...headers });
  if (cookie) h.set("Cookie", cookie);
  let payload = body;
  if (body && typeof body === "object" && !(body instanceof Uint8Array) && !(body instanceof FormData)) {
    h.set("Content-Type", "application/json");
    payload = JSON.stringify(body);
  }
  return new Request(`https://holarise.org${urlPath}`, { method, headers: h, body: payload });
}

function extractCookie(res, name) {
  const raw = res.headers.get("Set-Cookie") || "";
  const m = raw.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

async function setupEnvAndActors() {
  const d1 = createMockD1();
  const kv = createMockKV();
  const assets = createMockAssets();
  const env = { DB: d1, MEDIA_KV: kv, ASSETS: assets };

  // Sole Admin (203int64@holarise.org)
  const bootRes = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { name: "Sole Admin", email: "203int64@holarise.org", password: "StrongPassword123!" },
    }),
    env,
  });
  assert.equal(bootRes.status, 201);
  const adminCookie = extractCookie(bootRes, "holarise_session");

  // Two regular members
  const m1Res = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      body: { name: "Nguyễn Minh Anh", phone: "0912345601", password: "MemberPass123" },
    }),
    env,
  });
  assert.equal(m1Res.status, 201);
  const m1Data = await m1Res.json();
  const m1Cookie = extractCookie(m1Res, "holarise_member_session");

  const m2Res = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      body: { name: "Trần Quốc Bảo", phone: "0912345602", password: "MemberPass123" },
    }),
    env,
  });
  assert.equal(m2Res.status, 201);
  const m2Data = await m2Res.json();
  const m2Cookie = extractCookie(m2Res, "holarise_member_session");

  return { env, d1, kv, adminCookie, m1: m1Data.member, m1Cookie, m2: m2Data.member, m2Cookie };
}

test("Deep Media Access Control: 4 visibility tiers enforced on /api/media/[id], Home/Journey SSR & Member uploads", async () => {
  const { env, d1, kv, adminCookie, m1, m1Cookie, m2, m2Cookie } = await setupEnvAndActors();
  await ensureDeepControlSchema(d1);

  const now = new Date().toISOString();
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  await kv.put("media:secret-photo.jpg", jpegBytes.buffer, { metadata: { contentType: "image/jpeg" } });

  // Seed a published album linked to event + 1 featured photo
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";
  const albumId = "alb-deep-control-test";
  await d1
    .prepare(
      `INSERT INTO media_albums (id, slug, title, description, event_id, event_date, date_display, location, filters_json, drive_url, cover_url, status, visibility, sort_order, created_at, updated_at)
       VALUES (?, 'alb-deep-control', 'Album Riêng Tư Thử Nghiệm', '', ?, '2026-11-29', '29/11/2026', 'Hòa Lạc', '["holaheart"]', 'https://drive.google.com/drive/folders/abc123', '/api/media/secret-photo.jpg', 'published', 'public', 0, ?, ?)`
    )
    .bind(albumId, eventId, now, now)
    .run();

  await d1
    .prepare(
      `INSERT INTO media_photos (id, album_id, url, web_url, media_key, caption, alt, photographer, is_featured_home, approval_status, sort_order, created_at, updated_at)
       VALUES ('ph-secret-1', ?, '/api/media/secret-photo.jpg', '/api/media/secret-photo.jpg', 'secret-photo.jpg', 'Khoảnh khắc nội bộ', 'Ảnh thử nghiệm', 'Ban Hình Ảnh', 1, 'approved', 0, ?, ?)`
    )
    .bind(albumId, now, now)
    .run();

  // 1. visibility = public -> guest gets 200 + immutable Edge cache
  const pubRes = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg"),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(pubRes.status, 200);
  assert.match(pubRes.headers.get("Cache-Control") || "", /public, max-age=31536000, immutable/);

  // 2. visibility = members_only -> guest gets 403 + private, no-store; member gets 200 + private, no-store
  await d1.prepare("UPDATE media_albums SET visibility = 'members_only' WHERE id = ?").bind(albumId).run();

  const guestMemOnly = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg"),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(guestMemOnly.status, 403);
  assert.equal(guestMemOnly.headers.get("Cache-Control"), "private, no-store");
  assert.equal(guestMemOnly.headers.get("Vary"), "Cookie");

  // Home (VN & EN) and Journey (VN & EN) must NOT leak restricted album photo to guest!
  const homeGuestHtml = await (await ssrHome({ request: makeReq("/"), env })).text();
  assert.ok(!homeGuestHtml.includes("secret-photo.jpg"), "VN Home must not leak non-public album photo");
  const enHomeGuestHtml = await (await ssrEnHome({ request: makeReq("/en/"), env })).text();
  assert.ok(!enHomeGuestHtml.includes("secret-photo.jpg"), "EN Home must not leak non-public album photo");
  const journeyGuestHtml = await (await ssrJourney({ request: makeReq("/hanh-trinh/"), env })).text();
  assert.ok(!journeyGuestHtml.includes("Album Riêng Tư Thử Nghiệm"), "VN Journey must hide members_only album from guest");
  const enJourneyGuestHtml = await (await ssrEnJourney({ request: makeReq("/en/journey/"), env })).text();
  assert.ok(!enJourneyGuestHtml.includes("Album Riêng Tư Thử Nghiệm"), "EN Journey must hide members_only album from guest");

  // Authenticated member CAN view members_only photo & Journey
  const m1MemOnly = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m1Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m1MemOnly.status, 200);
  assert.equal(m1MemOnly.headers.get("Cache-Control"), "private, no-store");

  const journeyM1Res = await ssrJourney({ request: makeReq("/hanh-trinh/", { cookie: m1Cookie }), env });
  assert.equal(journeyM1Res.headers.get("Cache-Control"), "private, no-store");
  assert.ok((await journeyM1Res.text()).includes("Album Riêng Tư Thử Nghiệm"));

  // 3. visibility = attendees_only -> non-attendee member gets 403, assigned attendee gets 200
  await d1.prepare("UPDATE media_albums SET visibility = 'attendees_only' WHERE id = ?").bind(albumId).run();

  const m1BeforeAttend = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m1Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m1BeforeAttend.status, 403);

  // Member without access cannot upload to restricted album
  const deniedUpload = await memberAlbumPhotoUpload({
    request: makeReq(`/api/member/albums/${albumId}/photos`, { method: "POST", cookie: m1Cookie }),
    params: { id: albumId },
    env,
  });
  assert.equal(deniedUpload.status, 403);

  // An expired event cannot be used to create a new attendance record.
  const assign = () => adminMemberActions({
    request: makeReq(`/api/admin/members/${m1.id}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "assign_event", eventId, status: "attended" },
    }),
    params: { id: m1.id },
    env,
  });
  await d1.prepare("UPDATE events SET date = '2020-01-01' WHERE id = ?").bind(eventId).run();
  assert.equal((await assign()).status, 409);
  await d1.prepare("UPDATE events SET date = '2099-11-29', kind = 'upcoming' WHERE id = ?").bind(eventId).run();
  assert.equal((await assign()).status, 201);
  await d1.prepare("UPDATE events SET date = '2026-11-29' WHERE id = ?").bind(eventId).run();

  const m1AfterAttend = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m1Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m1AfterAttend.status, 200);

  // 4. visibility = private -> even attendee m1 gets 403 until explicitly granted; m2 with canViewAllMedia gets 200
  await d1.prepare("UPDATE media_albums SET visibility = 'private' WHERE id = ?").bind(albumId).run();

  const m1PrivateDenied = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m1Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m1PrivateDenied.status, 403);

  // Member albums API hides private album from ungranted m1
  const m1AlbumsBefore = await (await memberAlbumsList({ request: makeReq("/api/member/albums", { cookie: m1Cookie }), env })).json();
  assert.ok(!m1AlbumsBefore.items.some((a) => a.id === albumId), "Private album must be hidden from ungranted member");

  // Grant album specifically to m1 via Member 360 set_album_grants
  const grantRes = await adminMemberActions({
    request: makeReq(`/api/admin/members/${m1.id}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "set_album_grants", canViewAllMedia: false, canAccessMediaPortal: false, albumIds: [albumId] },
    }),
    params: { id: m1.id },
    env,
  });
  assert.equal(grantRes.status, 200);

  const m1PrivateAllowed = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m1Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m1PrivateAllowed.status, 200);

  const m1AlbumsAfter = await (await memberAlbumsList({ request: makeReq("/api/member/albums", { cookie: m1Cookie }), env })).json();
  const grantedAlb = m1AlbumsAfter.items.find((a) => a.id === albumId);
  assert.ok(grantedAlb && grantedAlb.canView === true && grantedAlb.driveUrl.includes("drive.google.com"));

  // Toggle canViewAllMedia = true on m2 -> m2 can view private album without explicit album grant
  const m2PatchRes = await adminMemberPatch({
    request: makeReq(`/api/admin/members/${m2.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { canViewAllMedia: true },
    }),
    params: { id: m2.id },
    env,
  });
  assert.equal(m2PatchRes.status, 200);

  const m2PrivateAllowed = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: m2Cookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(m2PrivateAllowed.status, 200);

  // Sole Admin always has access
  const adminPrivateAllowed = await mediaKvGet({
    request: makeReq("/api/media/secret-photo.jpg", { cookie: adminCookie }),
    params: { id: "secret-photo.jpg" },
    env,
  });
  assert.equal(adminPrivateAllowed.status, 200);
});

test("Member 360° Dossier, Force Revoke Sessions & /media/ Viewer-Only Portal Mode", async () => {
  const { env, d1, adminCookie, m1, m1Cookie } = await setupEnvAndActors();
  const now = new Date().toISOString();

  // Seed published album with 1 approved photo and 1 pending photo
  await d1
    .prepare(
      `INSERT INTO media_albums (id, slug, title, description, event_id, event_date, date_display, location, filters_json, drive_url, cover_url, status, visibility, sort_order, created_at, updated_at)
       VALUES ('alb-viewer-1', 'alb-viewer-1', 'Album Kỷ Niệm', '', '', '2026-11-15', '15/11/2026', 'Hòa Lạc', '[]', '', '', 'published', 'private', 0, ?, ?)`
    )
    .bind(now, now)
    .run();
  await d1
    .prepare(
      `INSERT INTO media_photos (id, album_id, url, web_url, media_key, caption, alt, photographer, is_featured_home, approval_status, sort_order, created_at, updated_at)
       VALUES ('ph-v-ok', 'alb-viewer-1', '/assets/images/logo-mark.png', '/assets/images/logo-mark.png', '', 'Đã duyệt', '', '', 0, 'approved', 0, ?, ?),
              ('ph-v-pend', 'alb-viewer-1', '/assets/images/logo-mark.png', '/assets/images/logo-mark.png', '', 'Chờ duyệt', '', '', 0, 'pending', 1, ?, ?)`
    )
    .bind(now, now, now, now)
    .run();

  // Before granting portal access, auth/status has mediaViewer = null and /api/admin/albums returns 401/403
  const stBefore = await (await authStatus({ request: makeReq("/api/auth/status", { cookie: m1Cookie }), env })).json();
  assert.equal(stBefore.mediaViewer, null);
  const albBefore = await adminAlbumsList({ request: makeReq("/api/admin/albums", { cookie: m1Cookie }), env });
  assert.equal(albBefore.status, 401);

  // Grant canAccessMediaPortal = true via Member 360 actions
  const grantPortal = await adminMemberActions({
    request: makeReq(`/api/admin/members/${m1.id}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "set_album_grants", canViewAllMedia: false, canAccessMediaPortal: true, albumIds: ["alb-viewer-1"] },
    }),
    params: { id: m1.id },
    env,
  });
  assert.equal(grantPortal.status, 200);

  // Now auth/status returns NGV contributor object
  const stAfter = await (await authStatus({ request: makeReq("/api/auth/status", { cookie: m1Cookie }), env })).json();
  assert.equal(stAfter.mediaContributor?.role, "ngv");
  assert.equal(stAfter.mediaContributor?.canUpload, true);
  assert.equal(stAfter.mediaViewer?.id, m1.id);

  // NGV can GET /api/admin/albums and /api/admin/albums/:id (sees all folders & approved+pending items)
  const albListRes = await adminAlbumsList({ request: makeReq("/api/admin/albums", { cookie: m1Cookie }), env });
  assert.equal(albListRes.status, 200);
  const albList = await albListRes.json();
  assert.equal(albList.ngvMode, true);
  assert.equal(albList.canUpload, true);
  assert.ok(albList.items.some((a) => a.id === "alb-viewer-1"));

  const albDetailRes = await adminAlbumDetailGet({
    request: makeReq("/api/admin/albums/alb-viewer-1", { cookie: m1Cookie }),
    params: { id: "alb-viewer-1" },
    env,
  });
  assert.equal(albDetailRes.status, 200);
  const albDetail = await albDetailRes.json();
  assert.equal(albDetail.ngvMode, true);
  assert.equal(albDetail.photos.length, 2, "NGV sees both approved and pending items inside folder");

  // NGV can upload photos & videos into album — ALWAYS forced into 'pending' status
  const { onRequestPost: albumPhotosPost } = await import("../functions/api/admin/albums/[id]/photos/index.js");
  const ngvUploadRes = await albumPhotosPost({
    request: makeReq("/api/admin/albums/alb-viewer-1/photos", {
      method: "POST",
      cookie: m1Cookie,
      body: {
        url: "/api/media/drive/abc1234567890?kind=video",
        mediaKey: "drive:abc1234567890",
        mediaType: "video",
        caption: "Clip hậu trường NGV",
        approvalStatus: "approved", // Attempt to self-approve must be ignored!
        isFeaturedHome: true,
      },
    }),
    params: { id: "alb-viewer-1" },
    env,
  });
  assert.equal(ngvUploadRes.status, 201);
  const ngvUploadData = await ngvUploadRes.json();
  assert.equal(ngvUploadData.items[0].approvalStatus, "pending", "NGV upload must stay pending for Admin review");
  assert.equal(ngvUploadData.items[0].isFeaturedHome, false);
  assert.equal(ngvUploadData.items[0].mediaType, "video");
  assert.equal(ngvUploadData.items[0].sourceKind, "ngv_upload");

  // NGV is strictly blocked from mutating/deleting albums, approving/deleting photos, or accessing /api/admin/members
  const createDenied = await adminAlbumsCreate({
    request: makeReq("/api/admin/albums", { method: "POST", cookie: m1Cookie, body: { title: "Hack Album" } }),
    env,
  });
  assert.ok(createDenied.status === 401 || createDenied.status === 403);

  const patchDenied = await adminAlbumDetailPatch({
    request: makeReq("/api/admin/albums/alb-viewer-1", { method: "PATCH", cookie: m1Cookie, body: { title: "Hacked" } }),
    params: { id: "alb-viewer-1" },
    env,
  });
  assert.ok(patchDenied.status === 401 || patchDenied.status === 403);

  const delDenied = await adminAlbumDetailDelete({
    request: makeReq("/api/admin/albums/alb-viewer-1", { method: "DELETE", cookie: m1Cookie }),
    params: { id: "alb-viewer-1" },
    env,
  });
  assert.ok(delDenied.status === 401 || delDenied.status === 403);

  const { onRequestPost: photoApprovePost } = await import("../functions/api/admin/photos/[id]/approve.js");
  const approveDenied = await photoApprovePost({
    request: makeReq(`/api/admin/photos/${ngvUploadData.items[0].id}/approve`, {
      method: "POST",
      cookie: m1Cookie,
      body: { action: "approve" },
    }),
    params: { id: ngvUploadData.items[0].id },
    env,
  });
  assert.ok(approveDenied.status === 401 || approveDenied.status === 403);

  const { onRequestDelete: photoDelete } = await import("../functions/api/admin/photos/[id].js");
  const photoDelDenied = await photoDelete({
    request: makeReq("/api/admin/photos/ph-v-ok", { method: "DELETE", cookie: m1Cookie }),
    params: { id: "ph-v-ok" },
    env,
  });
  assert.ok(photoDelDenied.status === 401 || photoDelDenied.status === 403);

  const adminMembersDenied = await adminMembersList({ request: makeReq("/api/admin/members", { cookie: m1Cookie }), env });
  assert.ok(adminMembersDenied.status === 401 || adminMembersDenied.status === 403);

  // Member 360° GET returns complete dossier
  const dossierRes = await adminMember360Get({
    request: makeReq(`/api/admin/members/${m1.id}`, { cookie: adminCookie }),
    params: { id: m1.id },
    env,
  });
  assert.equal(dossierRes.status, 200);
  const dossier = await dossierRes.json();
  assert.equal(dossier.member.canAccessMediaPortal, true);
  assert.equal(dossier.security.activeSessionCount, 1);
  assert.ok(dossier.mediaAccess.grantedAlbumIds.includes("alb-viewer-1"));

  // Force revoke sessions invalidates m1Cookie immediately!
  const revokeRes = await adminMemberActions({
    request: makeReq(`/api/admin/members/${m1.id}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "revoke_sessions" },
    }),
    params: { id: m1.id },
    env,
  });
  assert.equal(revokeRes.status, 200);
  const revokeJson = await revokeRes.json();
  assert.equal(revokeJson.revokedCount, 1);

  const meAfterRevoke = await memberDashboard({ request: makeReq("/api/member/dashboard", { cookie: m1Cookie }), env });
  assert.equal(meAfterRevoke.status, 401);
});

test("Event Command Center: rsvpClosed (409), stageOverride (memory/invite), add_attendee, album grants & anonymous feedback", async () => {
  const { env, d1, adminCookie, m1 } = await setupEnvAndActors();
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";
  const slug = "cuoc-doi-cua-cha";
  // Shift event date far into future so default stage = invite
  await d1.prepare("UPDATE events SET date = '2099-11-29', kind = 'upcoming' WHERE id = ?").bind(eventId).run();

  const now = new Date().toISOString();
  await d1
    .prepare(
      `INSERT INTO media_albums (id, slug, title, description, event_id, event_date, date_display, location, filters_json, drive_url, cover_url, status, visibility, sort_order, created_at, updated_at)
       VALUES ('alb-cmd-1', ?, 'Ảnh Buổi Cha', '', ?, '2099-11-29', '29/11/2099', 'Hòa Lạc', '[]', '', '', 'published', 'public', 0, ?, ?)`
    )
    .bind(slug, eventId, now, now)
    .run();
  await d1
    .prepare(
      `INSERT INTO media_photos (id, album_id, url, web_url, media_key, caption, alt, photographer, is_featured_home, approval_status, sort_order, created_at, updated_at)
       VALUES ('ph-cmd-1', 'alb-cmd-1', '/assets/images/logo-mark.png', '/assets/images/logo-mark.png', '', 'Ảnh sân khấu', '', '', 0, 'approved', 0, ?, ?)`
    )
    .bind(now, now)
    .run();

  // 1. Add walk-in attendee & member attendee
  const addWalkin = await adminEventCmdPost({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "add_attendee", fullName: "Lê Hoàng Nam", phone: "0988777666", organization: "ĐH FPT", status: "attended" },
    }),
    params: { id: eventId },
    env,
  });
  assert.equal(addWalkin.status, 201);

  // 2. Lock RSVP (rsvpClosed = true) + force stageOverride = 'memory' + set album visibility = 'private'
  const patchCmd = await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: {
        rsvpClosed: true,
        stageOverride: "memory",
        albumId: "alb-cmd-1",
        albumVisibility: "private",
      },
    }),
    params: { id: eventId },
    env,
  });
  assert.equal(patchCmd.status, 200);
  const patchData = await patchCmd.json();
  assert.equal(patchData.event.rsvpClosed, true);
  assert.equal(patchData.event.stageOverride, "memory");

  // 3. Public registration on locked event returns 409 RSVP_CLOSED
  const lockedReg = await regCreate({
    request: makeReq("/api/registrations", {
      method: "POST",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: "Cuộc Đời Của Cha",
        fullName: "Khách Bị Chặn",
        phone: "0911222333",
      },
    }),
    env,
  });
  assert.equal(lockedReg.status, 409);
  const lockedJson = await lockedReg.json();
  assert.equal(lockedJson.error.code, "RSVP_CLOSED");

  // 4. SSR /su-kien/cuoc-doi-cua-cha/ is forced into Memory Stage AND hides private album with unlock message for guest
  const ssrMemRes = await ssrEventPage({
    request: makeReq(`/su-kien/${slug}/`),
    params: { slug },
    env,
  });
  assert.equal(ssrMemRes.status, 200);
  assert.equal(ssrMemRes.headers.get("Cache-Control"), "private, no-store");
  const ssrMemHtml = await ssrMemRes.text();
  assert.ok(ssrMemHtml.includes('data-stage="memory"'), "stageOverride=memory must force Memory Stage on future event");
  assert.ok(ssrMemHtml.includes("Đăng nhập Thành viên để mở khóa ảnh"), "Private album must show unlock prompt to guest");
  assert.ok(!ssrMemHtml.includes("Ảnh sân khấu"), "Private photo caption must not render to guest");
  const adminHtml = await (await ssrEventPage({
    request: makeReq(`/su-kien/${slug}/`, { cookie: adminCookie }), params: { slug }, env,
  })).text();
  assert.match(adminHtml, /Ảnh sân khấu/);
  const guestImage = ssrMemHtml.match(/property="og:image" content="([^"]+)"/)[1];
  assert.match(guestImage, /^https:\/\/holarise\.org\/assets\/images\//);
  assert.doesNotMatch(guestImage, /logo-mark\.png/);
  assert.ok(adminHtml.includes(`property="og:image" content="${guestImage}"`));

  // 5. Force stageOverride = 'invite' on a past event keeps Invitation Stage
  await d1.prepare("UPDATE events SET date = '2020-01-01', kind = 'past' WHERE id = ?").bind(eventId).run();
  await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { stageOverride: "invite" },
    }),
    params: { id: eventId },
    env,
  });
  const ssrInvRes = await ssrEventPage({
    request: makeReq(`/su-kien/${slug}/`),
    params: { slug },
    env,
  });
  const ssrInvHtml = await ssrInvRes.text();
  assert.ok(!ssrInvHtml.includes('data-stage="memory"'), "stageOverride=invite must keep Invitation Stage even if past");

  // 6. Grant & revoke album member from Event Command Center + anonymous feedback privacy check
  await adminEventCmdPost({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "grant_album_member", albumId: "alb-cmd-1", memberId: m1.id },
    }),
    params: { id: eventId },
    env,
  });

  const fbSubmit = await eventFeedbackCreate({
    request: makeReq("/api/event-feedback", {
      method: "POST",
      body: {
        eventId,
        eventSlug: slug,
        eventTitle: "Cuộc Đời Của Cha",
        category: "cai-thien",
        content: "Âm thanh góc cuối hơi nhỏ một chút, mong buổi sau tăng nhẹ mic.",
        isAnonymous: true,
        authorName: "Tên Bí Mật Không Được Lộ",
        authorContact: "0999888777",
      },
    }),
    env,
  });
  assert.equal(fbSubmit.status, 201);

  const cmdRes = await adminEventCmdGet({
    request: makeReq(`/api/admin/events/${eventId}/command`, { cookie: adminCookie }),
    params: { id: eventId },
    env,
  });
  assert.equal(cmdRes.status, 200);
  const cmdData = await cmdRes.json();
  assert.equal(cmdData.stats.attended, 1);
  assert.equal(cmdData.album.visibility, "private");
  assert.equal(cmdData.album.grantedMembers.length, 1);
  assert.equal(cmdData.album.grantedMembers[0].memberId, m1.id);
  assert.equal(cmdData.feedbacks.length, 1);
  assert.equal(cmdData.feedbacks[0].isAnonymous, true);
  assert.equal(cmdData.feedbacks[0].authorName, "Ẩn danh");
  assert.equal(cmdData.feedbacks[0].authorContact, "");

  // Global feedback list matches & protects anonymity
  const globalFb = await (await adminEventFeedbackList({ request: makeReq("/api/admin/event-feedback", { cookie: adminCookie }), env })).json();
  assert.equal(globalFb.items[0].authorName, "Ẩn danh");
  assert.equal(globalFb.items[0].authorContact, "");

  // Revoke album member grant
  await adminEventCmdPost({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "revoke_album_member", albumId: "alb-cmd-1", memberId: m1.id },
    }),
    params: { id: eventId },
    env,
  });
  const cmdAfterRevoke = await (
    await adminEventCmdGet({ request: makeReq(`/api/admin/events/${eventId}/command`, { cookie: adminCookie }), params: { id: eventId }, env })
  ).json();
  assert.equal(cmdAfterRevoke.album.grantedMembers.length, 0);
});

test("Admin members list auto-heals missing registrations.member_id and events.zalo_group_url columns", async () => {
  const { env, d1, adminCookie } = await setupEnvAndActors();

  // Simulate legacy production D1 where migration 0006/0018 columns were not applied on registrations/events
  d1.rawDb.exec("DROP INDEX IF EXISTS idx_registrations_member;");
  d1.rawDb.exec("DROP INDEX IF EXISTS idx_registrations_member_event;");
  d1.rawDb.exec("ALTER TABLE registrations DROP COLUMN member_id;");
  d1.rawDb.exec("ALTER TABLE events DROP COLUMN zalo_group_url;");

  // Use a fresh wrapper object so WeakSet cache in ensureDeepControlSchema runs against the degraded schema
  const freshDb = {
    prepare: (sql) => d1.prepare(sql),
    batch: (stmts) => d1.batch(stmts),
  };
  const freshEnv = { ...env, DB: freshDb };

  const res = await adminMembersList({
    request: makeReq("/api/admin/members", { cookie: adminCookie }),
    env: freshEnv,
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.items));
  assert.ok(data.items.length >= 2);

  const regCols = d1.rawDb.prepare("PRAGMA table_info(registrations)").all().map((c) => c.name);
  const eventCols = d1.rawDb.prepare("PRAGMA table_info(events)").all().map((c) => c.name);
  assert.ok(regCols.includes("member_id"));
  assert.ok(eventCols.includes("zalo_group_url"));
});

test("Event Command PATCH auto-heals missing event columns even when PRAGMA table_info fails & guards invalid event status", async () => {
  const { env, d1, adminCookie } = await setupEnvAndActors();
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";

  // Simulate legacy production D1 missing migrations 0011/0020/0023 columns on events
  const existingEvCols = new Set(d1.rawDb.prepare("PRAGMA table_info(events)").all().map((c) => c.name));
  for (const col of [
    "reel_audio_url",
    "reel_audio_title",
    "rsvp_closed",
    "stage_override",
    "seat_capacity",
    "external_booked",
    "show_seat_bar",
  ]) {
    if (existingEvCols.has(col)) {
      d1.rawDb.exec(`ALTER TABLE events DROP COLUMN ${col};`);
    }
  }

  // Simulate D1 environment where PRAGMA table_info fails/returns empty (previously caused ensureDeepControlSchema to skip all ALTER TABLEs)
  const pragmaFailingDb = {
    prepare(sql) {
      if (/^\s*PRAGMA\s+table_info/i.test(sql)) {
        return {
          all: async () => {
            throw new Error("D1_ERROR: PRAGMA table_info unavailable");
          },
        };
      }
      return d1.prepare(sql);
    },
    batch: (stmts) => d1.batch(stmts),
  };
  const degradedEnv = { ...env, DB: pragmaFailingDb };

  // Also send an invalid post-only status ("pending_review") to prove events.status CHECK constraint cannot trigger HTTP 500
  const patchRes = await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: {
        stageOverride: "invite",
        rsvpClosed: true,
        status: "pending_review",
        seatCapacity: 25,
        externalBooked: 2,
        showSeatBar: true,
        reelAudioUrl: "preset:holaheart",
        reelAudioTitle: "Chiều rừng thông",
      },
    }),
    params: { id: eventId },
    env: degradedEnv,
  });

  assert.equal(patchRes.status, 200);
  const patchData = await patchRes.json();
  assert.equal(patchData.ok, true);
  assert.equal(patchData.event.stageOverride, "invite");
  assert.equal(patchData.event.rsvpClosed, true);
  assert.equal(patchData.event.status, "published");
  assert.equal(patchData.event.seatCapacity, 25);
  assert.equal(patchData.event.externalBooked, 2);
  assert.equal(patchData.event.showSeatBar, true);
  assert.equal(patchData.event.reelAudioUrl, "preset:holaheart");
  assert.equal(patchData.event.reelAudioTitle, "Chiều rừng thông");

  // Verify unexpected DB write errors return structured JSON 500 instead of crashing into raw HTML 500
  const failingUpdateDb = {
    prepare(sql) {
      if (/^\s*UPDATE\s+events\b/i.test(sql)) {
        return {
          bind() {
            return {
              run: async () => {
                throw new Error("D1_ERROR: SQLITE_BUSY simulated");
              },
            };
          },
        };
      }
      return d1.prepare(sql);
    },
    batch: (stmts) => d1.batch(stmts),
  };
  const errRes = await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { seatCapacity: 30 },
    }),
    params: { id: eventId },
    env: { ...env, DB: failingUpdateDb },
  });
  assert.equal(errRes.status, 500);
  const errData = await errRes.json();
  assert.equal(errData.ok, false);
  assert.equal(errData.error.code, "EVENT_UPDATE_FAILED");
  assert.match(errData.error.message, /SQLITE_BUSY simulated/);
});

test("Full or closed event hides RSVP buttons on VN & EN invitation pages and blocks new bookings with 409 EVENT_FULL", async () => {
  const { env, d1, adminCookie, m1, m1Cookie } = await setupEnvAndActors();
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";
  const slug = "cuoc-doi-cua-cha";

  // Keep event in future so it stays in invitation stage, with capacity = 2 and 1 external booking
  await d1.prepare("UPDATE events SET date = '2099-11-29', kind = 'upcoming' WHERE id = ?").bind(eventId).run();
  const cfgRes = await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: {
        stageOverride: "invite",
        rsvpClosed: false,
        seatCapacity: 2,
        externalBooked: 1,
        showSeatBar: true,
      },
    }),
    params: { id: eventId },
    env,
  });
  assert.equal(cfgRes.status, 200);

  // While 1 seat remains, VN invitation still renders RSVP CTA
  const openHtml = await (
    await ssrEventPage({ request: makeReq(`/su-kien/${slug}/`), params: { slug }, env })
  ).text();
  assert.match(openHtml, /id="ws-open-rsvp-btn"/);
  assert.match(openHtml, /Còn 1 \/ 2 chỗ/);

  // Member m1 books the final seat -> succeeds (201)
  const bookLastRes = await regCreate({
    request: makeReq("/api/registrations", {
      method: "POST",
      cookie: m1Cookie,
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: m1.name,
        phone: "0911222333",
      },
    }),
    env,
  });
  assert.equal(bookLastRes.status, 201);

  // Now event is FULL (1 external + 1 web = 2 / 2):
  // 1) VN & EN invitation pages must NOT expose any data-register-event or ws-open-rsvp-btn button
  const fullVnHtml = await (
    await ssrEventPage({ request: makeReq(`/su-kien/${slug}/`), params: { slug }, env })
  ).text();
  assert.ok(!fullVnHtml.includes('id="ws-open-rsvp-btn"'), "VN full event must hide ws-open-rsvp-btn");
  assert.ok(!fullVnHtml.includes("data-register-event="), "VN full event must remove all data-register-event triggers");
  assert.match(fullVnHtml, /Đã đủ chỗ tham dự/);
  assert.match(fullVnHtml, /Buổi gặp đã nhận đủ 2 chỗ ngồi/);

  const fullEnHtml = await (
    await ssrEnEventPage({ request: makeReq(`/en/events/${slug}/`), params: { slug }, env })
  ).text();
  assert.ok(!fullEnHtml.includes('id="ws-open-rsvp-btn"'), "EN full event must hide ws-open-rsvp-btn");
  assert.ok(!fullEnHtml.includes("data-register-event="), "EN full event must remove all data-register-event triggers");
  assert.match(fullEnHtml, /All seats filled/);
  assert.match(fullEnHtml, /reached its 2-seat capacity/);

  // 2) New guest RSVP must be blocked server-side with 409 EVENT_FULL
  const guestBlockedRes = await regCreate({
    request: makeReq("/api/registrations", {
      method: "POST",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: "Khách Đến Sau",
        phone: "0988111222",
      },
    }),
    env,
  });
  assert.equal(guestBlockedRes.status, 409);
  const guestBlockedJson = await guestBlockedRes.json();
  assert.equal(guestBlockedJson.error.code, "EVENT_FULL");

  // 3) Already-booked member m1 still receives idempotent 200 duplicate confirmation
  const dupMemberRes = await regCreate({
    request: makeReq("/api/registrations", {
      method: "POST",
      cookie: m1Cookie,
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: m1.name,
        phone: "0911222333",
      },
    }),
    env,
  });
  assert.equal(dupMemberRes.status, 200);
  const dupMemberJson = await dupMemberRes.json();
  assert.equal(dupMemberJson.duplicate, true);

  // 4) Manual rsvpClosed = true (even with plenty of seats) also hides RSVP buttons on SSR
  await adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${eventId}/command`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { rsvpClosed: true, seatCapacity: 50, externalBooked: 0 },
    }),
    params: { id: eventId },
    env,
  });
  const closedVnHtml = await (
    await ssrEventPage({ request: makeReq(`/su-kien/${slug}/`), params: { slug }, env })
  ).text();
  assert.ok(!closedVnHtml.includes('id="ws-open-rsvp-btn"'));
  assert.ok(!closedVnHtml.includes("data-register-event="));
  assert.match(closedVnHtml, /Đã đóng giữ chỗ/);
});


test("admin closure reasons lock booking, reject invalid values and allow explicit reopening", async () => {
  const { env, d1, adminCookie } = await setupEnvAndActors();
  const id = "holaheart-cuoc-doi-cua-cha-2026-11-29";
  d1.rawDb.exec(fs.readFileSync(path.join(ROOT, "migrations/0033_event_closure_reason.sql"), "utf8"));
  const patch = body => adminEventCmdPatch({
    request: makeReq(`/api/admin/events/${id}/command`, {method: "PATCH", cookie: adminCookie, body}),
    params: {id}, env,
  });
  assert.equal((await patch({closureReason: "other"})).status, 400);
  for (const closureReason of ["postponed", "cancelled", ""]) {
    const res = await patch({closureReason, rsvpClosed: false});
    assert.equal(res.status, 200);
    const {event} = await res.json();
    assert.equal(event.closureReason, closureReason);
    assert.equal(event.rsvpClosed, Boolean(closureReason));
  }
});

test("Reception follows Vietnam time and actual end, independent of the public invitation and booking switch", () => {
  const base = { status: "published", kind: "upcoming", date: "2030-02-01", time: "18:00 – 20:00" };
  const rows = [
    { ...base, id: "tomorrow", date: "2030-02-02" },
    { ...base, id: "later", time: "19:00 – 21:00" },
    { ...base, id: "now", rsvp_closed: 1 },
    { ...base, id: "draft", status: "draft" },
    { ...base, id: "cancelled", closure_reason: "cancelled" },
    { ...base, id: "delayed", closure_reason: "postponed" },
    { ...base, id: "memory", stage_override: "memory" },
    { ...base, id: "forced", date: "2030-01-31", stage_override: "invite" },
  ];
  const events = receptionEvents(rows, new Date("2030-02-01T11:20:00Z"));
  assert.deepEqual(events.map(e => [e.id, e.ongoing]), [["now", true], ["later", false], ["tomorrow", false]]);
  assert.deepEqual(receptionEvents(rows, new Date("2030-02-01T13:00:00Z")).map(e => e.id), ["later", "tomorrow"]);
  assert.deepEqual(receptionEvents(rows, new Date("2030-02-02T17:00:00Z")), []);
});

test("Reception isolates proposals, unlinked records and same-title events across counts, export and attendance", async () => {
  const { env, d1, adminCookie: cookie, m1 } = await setupEnvAndActors();
  const db = d1.rawDb;
  db.exec("UPDATE events SET status='draft'");
  const [first, later, past] = db.prepare("SELECT id FROM events LIMIT 3").all().map(r => r.id);
  for (const [id, date] of [[first, "2099-01-01"], [later, "2099-02-01"], [past, "2020-01-01"]]) {
    db.prepare("UPDATE events SET title='Repeated', kind='upcoming', date=?, status='published' WHERE id=?").run(date, id);
  }
  db.prepare("UPDATE events SET stage_override='invite' WHERE id=?").run(past);
  const adminEvents = await (await adminEventsGet({ env, request: makeReq("/api/admin/events", { cookie }) })).json();
  const archived = adminEvents.items.find(ev => ev.id === past);
  assert.equal(archived.receptionFinished, true);
  assert.equal(archived.canReceiveGuests, false);
  assert.equal(archived.stageOverride, "invite");
  const add = db.prepare(`INSERT INTO registrations
    (id, event_id, source, role, activity_title, full_name, phone, email, organization, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, '00000000', ?, 'School', ?, datetime('now'), datetime('now'))`);
  for (const [id, eventId, role, status = "new"] of [
    ["guest", first, "Guest"], ["cancel", first, "Guest", "cancelled"], ["met", first, "Guest", "attended"],
    ["later", later, "Guest"], ["past", past, "Guest"], ["partner", "", "Đối tác"],
    ["partner-en", "", "Institutional Partnership Inquiry (EN)"], ["partner-vn", "", "Đề xuất kết nối tổ chức"],
    ["youth", "", "Tham gia"], ["orphan", "deleted", "Guest"],
  ]) add.run(id, eventId, eventId ? "event_modal" : "join_page", role, eventId ? "Repeated" : role, id, id + "@example.org", status);
  const path = "/api/admin/registrations";
  const list = async q => (await receptionList({ env, request: makeReq(path + "?" + q, { cookie }) })).json();
  const download = q => receptionExport({ env, request: makeReq(path + "/export?" + q, { cookie }) });
  const patch = (id, body) => receptionUpdate({ env, params: { id }, request: makeReq(path + "/" + id, { method: "PATCH", cookie, body }) });
  const data = await list("status=active&limit=1");
  assert.equal(data.event.id, first);
  assert.equal(data.items.length, 1);
  assert.equal(data.total, 2);
  assert.deepEqual(data.badges, { new: 1, proposals: 3 });
  assert.deepEqual(data.counts, { all: 3, active: 2, new: 1, contacted: 0, attended: 1, cancelled: 1 });
  assert.equal((await list("q=guest")).counts.all, 1);
  assert.equal((await list("activity=Repeated")).total, 0);
  assert.equal((await list("eventId=missing")).event, null);
  assert.equal((await list("eventId=" + past)).total, 0);
  assert.deepEqual((await list("scope=history&eventId=" + past)).items.map(r => r.id), ["past"]);
  assert.deepEqual((await list("scope=proposals")).items.map(r => r.id).sort(), ["partner", "partner-en", "partner-vn"]);
  assert.deepEqual((await list("scope=other")).items.map(r => r.id).sort(), ["orphan", "youth"]);
  const ov = await (await overviewGet({ env, request: makeReq("/api/admin/overview", { cookie }) })).json();
  assert.equal(ov.receptionEvent.id, first);
  assert.deepEqual(ov.events.upcoming.map(e => e.id), [first, later]);
  assert.equal(ov.proposalCount, 3);
  assert.deepEqual(ov.registrations, data.counts);
  assert.ok(ov.recentRegistrations.every(r => r.event_id === first));
  const csv = await (await download("eventId=" + first + "&q=guest")).text();
  assert.match(csv, /guest@example.org/);
  assert.doesNotMatch(csv, /(?:partner|later|past|cancel|met)@example.org/);
  assert.equal((await download("activity=Repeated")).status, 409);
  assert.equal((await download("eventId=missing")).status, 409);
  const command = { env, params: { id: first }, request: makeReq("/api/admin/events/" + first + "/command", { cookie }) };
  const cmd = await (await adminEventCmdGet(command)).json();
  assert.equal(cmd.event.canReceiveGuests, true);
  assert.deepEqual(cmd.registrations.map(r => r.id).sort(), ["cancel", "guest", "met"]);
  const mail = await (await audienceGet(command)).json();
  assert.deepEqual(mail.eligibleCounts, { active: 2, attended: 1 });
  const attendees = await (await doorList({ env, request: makeReq("/api/member/checkin?eventId=" + first, { cookie }) })).json();
  assert.deepEqual(attendees.attendees.map(r => r.id).sort(), ["guest", "met"]);
  const check = body => doorCheckin({ env, request: makeReq("/api/member/checkin", { method: "POST", body, cookie }) });
  assert.equal((await check({ eventId: first, registrationId: "later", checkedIn: true })).status, 404);
  assert.equal((await check({ eventId: past, registrationId: "past", checkedIn: true })).status, 409);
  for (const id of ["partner", "youth", "orphan", "cancel", "past"]) {
    assert.equal((await patch(id, { status: "attended" })).status, 409, id);
  }
  db.prepare("UPDATE registrations SET member_id=? WHERE id IN ('past', 'orphan', 'cancel')").run(m1.id);
  const memberAction = body => adminMemberActions({ env, params: { id: m1.id },
    request: makeReq("/api/admin/members/" + m1.id + "/actions", { cookie, method: "POST", body }) });
  assert.equal((await memberAction({ action: "assign_event", eventId: first, status: "attended" })).status, 409);
  for (const registrationId of ["past", "orphan"]) {
    assert.equal((await memberAction({ action: "remove_registration", registrationId })).status, 409);
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM registrations WHERE member_id=?").get(m1.id).n, 3);
  assert.equal((await patch("partner", { status: "contacted" })).status, 200);
  assert.equal((await patch("guest", { status: "attended" })).status, 200);
  assert.equal((await patch("guest", { expectedStatus: "new", status: "contacted" })).status, 409);
  assert.deepEqual((await list("")).badges, { new: 0, proposals: 2 });
  db.exec("UPDATE events SET kind='past'");
  const empty = await list("");
  assert.equal(empty.event, null);
  assert.equal(empty.total, 0);
  assert.equal(empty.items.length, 0);
  assert.equal((await list("scope=history&eventId=" + first)).total, 3);
});
