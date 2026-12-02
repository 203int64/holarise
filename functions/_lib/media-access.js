/**
 * Single Source of Truth for Deep Member Control, Album Visibility,
 * Per-Member Media Grants & /media/ Viewer Mode.
 */

import { getSessionMember, getSessionUser, isSoleAdminAccount } from "./security.js";
import { ensureMediaApprovalSchema } from "./media-approval-schema.js";

export const VALID_ALBUM_VISIBILITIES = new Set([
  "public",
  "members_only",
  "attendees_only",
  "private",
]);

export const VALID_STAGE_OVERRIDES = new Set(["auto", "invite", "memory"]);

const ensuredDeepDbs = new WeakSet();

const DEEP_SCHEMA_COLUMNS = {
  members: [
    ["can_view_all_media", "ALTER TABLE members ADD COLUMN can_view_all_media INTEGER NOT NULL DEFAULT 0"],
    ["can_access_media_portal", "ALTER TABLE members ADD COLUMN can_access_media_portal INTEGER NOT NULL DEFAULT 0"],
    ["is_ngv", "ALTER TABLE members ADD COLUMN is_ngv INTEGER NOT NULL DEFAULT 0"],
    ["ngv_department", "ALTER TABLE members ADD COLUMN ngv_department TEXT NOT NULL DEFAULT ''"],
    ["ngv_upgraded_at", "ALTER TABLE members ADD COLUMN ngv_upgraded_at TEXT NOT NULL DEFAULT ''"],
    ["ngv_upgraded_by", "ALTER TABLE members ADD COLUMN ngv_upgraded_by TEXT NOT NULL DEFAULT ''"],
  ],
  media_albums: [
    ["visibility", "ALTER TABLE media_albums ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'"],
  ],
  events: [
    ["seat_capacity", "ALTER TABLE events ADD COLUMN seat_capacity INTEGER NOT NULL DEFAULT 0"],
    ["external_booked", "ALTER TABLE events ADD COLUMN external_booked INTEGER NOT NULL DEFAULT 0"],
    ["show_seat_bar", "ALTER TABLE events ADD COLUMN show_seat_bar INTEGER NOT NULL DEFAULT 0"],
    ["rsvp_closed", "ALTER TABLE events ADD COLUMN rsvp_closed INTEGER NOT NULL DEFAULT 0"],
    ["stage_override", "ALTER TABLE events ADD COLUMN stage_override TEXT NOT NULL DEFAULT 'auto'"],
    ["reel_audio_url", "ALTER TABLE events ADD COLUMN reel_audio_url TEXT NOT NULL DEFAULT ''"],
    ["reel_audio_title", "ALTER TABLE events ADD COLUMN reel_audio_title TEXT NOT NULL DEFAULT ''"],
    ["zalo_group_url", "ALTER TABLE events ADD COLUMN zalo_group_url TEXT NOT NULL DEFAULT ''"],
  ],
  registrations: [
    ["member_id", "ALTER TABLE registrations ADD COLUMN member_id TEXT NOT NULL DEFAULT ''"],
  ],
};

async function ensureTableColumns(db, tableName, columnDefs, { force = false } = {}) {
  let existingCols = null;
  if (!force) {
    try {
      const res = await db.prepare(`PRAGMA table_info("${tableName}")`).all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      if (rows.length > 0) {
        existingCols = new Set(rows.map((c) => String(c.name || "").toLowerCase()));
      }
    } catch {
      existingCols = null;
    }
  }

  let addedAny = false;
  let hadUnexpectedFailure = false;
  for (const [colName, alterSql] of columnDefs) {
    if (existingCols && existingCols.has(colName)) continue;
    try {
      await db.prepare(alterSql).run();
      addedAny = true;
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      if (!msg.includes("duplicate column") && !msg.includes("already exists") && !msg.includes("no such table")) {
        hadUnexpectedFailure = true;
      }
    }
  }
  return { addedAny, hadUnexpectedFailure, inspected: existingCols !== null };
}

export async function ensureDeepControlSchema(db, { force = false } = {}) {
  if (!db) return;
  if (!force && ensuredDeepDbs.has(db)) return;
  let allClean = true;
  try {
    const [mRes, aRes, eRes, rRes] = await Promise.all([
      ensureTableColumns(db, "members", DEEP_SCHEMA_COLUMNS.members, { force }),
      ensureTableColumns(db, "media_albums", DEEP_SCHEMA_COLUMNS.media_albums, { force }),
      ensureTableColumns(db, "events", DEEP_SCHEMA_COLUMNS.events, { force }),
      ensureTableColumns(db, "registrations", DEEP_SCHEMA_COLUMNS.registrations, { force }),
    ]);

    if (mRes.hadUnexpectedFailure || aRes.hadUnexpectedFailure || eRes.hadUnexpectedFailure || rRes.hadUnexpectedFailure) {
      allClean = false;
    }

    if (rRes.addedAny || force) {
      await db
        .prepare("CREATE INDEX IF NOT EXISTS idx_registrations_member ON registrations(member_id, created_at DESC)")
        .run()
        .catch(() => {});
      await db
        .prepare("CREATE INDEX IF NOT EXISTS idx_registrations_member_event ON registrations(member_id, event_id)")
        .run()
        .catch(() => {});
    }

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS member_album_grants (
          member_id TEXT NOT NULL,
          album_id TEXT NOT NULL,
          granted_by TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          PRIMARY KEY (member_id, album_id)
        )`
      )
      .run()
      .catch(() => {});
  } catch {
    allClean = false;
  }
  if (allClean) {
    ensuredDeepDbs.add(db);
  }
}

export async function getMemberPermissions(db, memberId) {
  if (!db || !memberId) {
    return { canViewAllMedia: false, canAccessMediaPortal: false, isNgv: false, ngvDepartment: "", roleTitle: "" };
  }
  await ensureDeepControlSchema(db);
  let row = null;
  try {
    row = await db
      .prepare("SELECT can_view_all_media, can_access_media_portal, is_ngv, ngv_department, role_title FROM members WHERE id = ? AND is_active = 1")
      .bind(memberId)
      .first();
  } catch {
    await ensureDeepControlSchema(db, { force: true });
    try {
      row = await db
        .prepare("SELECT can_view_all_media, can_access_media_portal, is_ngv, ngv_department FROM members WHERE id = ? AND is_active = 1")
        .bind(memberId)
        .first();
    } catch {
      row = await db
        .prepare("SELECT can_view_all_media, can_access_media_portal FROM members WHERE id = ? AND is_active = 1")
        .bind(memberId)
        .first()
        .catch(() => null);
    }
  }
  const canAccessMediaPortal = Number(row?.can_access_media_portal || 0) === 1;
  return {
    canViewAllMedia: Number(row?.can_view_all_media || 0) === 1,
    canAccessMediaPortal,
    isNgv: Number(row?.is_ngv || 0) === 1 || canAccessMediaPortal,
    ngvDepartment: String(row?.ngv_department || "").trim(),
    roleTitle: String(row?.role_title || "").trim(),
  };
}

export async function resolveActorContext(env, request) {
  if (!env?.DB || !request) {
    return {
      adminUser: null,
      isSoleAdmin: false,
      isMediaTeam: false,
      member: null,
      canViewAllMedia: false,
      isMediaViewer: false,
      isMediaContributor: false,
    };
  }
  await ensureDeepControlSchema(env.DB);
  const [adminUser, member] = await Promise.all([
    getSessionUser(env.DB, request).catch(() => null),
    getSessionMember(env.DB, request).catch(() => null),
  ]);
  const isSoleAdmin = Boolean(adminUser && isSoleAdminAccount(adminUser, env));
  const isMediaTeam = Boolean(adminUser && adminUser.role === "media");
  let canViewAllMedia = false;
  let isMediaViewer = false;
  let isMediaContributor = false;
  if (member) {
    const perms = await getMemberPermissions(env.DB, member.id);
    canViewAllMedia = perms.canViewAllMedia;
    isMediaViewer = perms.canAccessMediaPortal;
    isMediaContributor = perms.canAccessMediaPortal;
  }
  return {
    adminUser,
    isSoleAdmin,
    isMediaTeam,
    member,
    canViewAllMedia,
    isMediaViewer,
    isMediaContributor,
  };
}

function phoneVariants(phoneNorm) {
  const clean = String(phoneNorm || "").replace(/\D/g, "");
  if (clean.length < 8) return [];
  const set = new Set([clean]);
  if (clean.startsWith("0") && clean.length === 10) {
    set.add(`84${clean.slice(1)}`);
    set.add(`+84${clean.slice(1)}`);
  } else if (clean.startsWith("84") && clean.length === 11) {
    set.add(`0${clean.slice(2)}`);
    set.add(`+${clean}`);
  }
  return Array.from(set);
}

export async function hasMemberEventRegistration(db, member, eventId) {
  if (!db || !member || !eventId) return false;
  const clauses = ["member_id = ?"];
  const binds = [eventId, member.id];
  const email = String(member.email || "").trim().toLowerCase();
  if (email) {
    clauses.push("LOWER(TRIM(email)) = ?");
    binds.push(email);
  }
  const variants = phoneVariants(member.phone_norm);
  if (variants.length > 0) {
    const ph = variants.map(() => "?").join(", ");
    clauses.push(
      `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') IN (${ph})`
    );
    binds.push(...variants);
  }
  const row = await db
    .prepare(
      `SELECT id FROM registrations
       WHERE event_id = ? AND status != 'cancelled' AND (${clauses.join(" OR ")})
       LIMIT 1`
    )
    .bind(...binds)
    .first()
    .catch(() => null);
  return Boolean(row);
}

export async function hasMemberAlbumGrant(db, memberId, albumId) {
  if (!db || !memberId || !albumId) return false;
  const row = await db
    .prepare("SELECT member_id FROM member_album_grants WHERE member_id = ? AND album_id = ? LIMIT 1")
    .bind(memberId, albumId)
    .first()
    .catch(() => null);
  return Boolean(row);
}

export async function getMemberGrantedAlbumIds(db, memberId) {
  if (!db || !memberId) return new Set();
  await ensureDeepControlSchema(db);
  const { results } = await db
    .prepare("SELECT album_id FROM member_album_grants WHERE member_id = ?")
    .bind(memberId)
    .all()
    .catch(() => ({ results: [] }));
  return new Set((results || []).map((r) => r.album_id));
}

export async function canActorViewAlbum(db, album, actor) {
  if (!album) return false;
  const vis = String(album.visibility || "public").toLowerCase();
  if (actor?.isSoleAdmin || actor?.isMediaTeam || actor?.isMediaViewer) return true;
  if (vis === "public") return true;
  if (!actor?.member) return false;
  if (actor.canViewAllMedia) return true;
  if (vis === "members_only") return true;
  if (await hasMemberAlbumGrant(db, actor.member.id, album.id)) return true;
  if (vis === "attendees_only") {
    const eventId = album.event_id || album.eventId || "";
    if (eventId && (await hasMemberEventRegistration(db, actor.member, eventId))) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a proxied media file (/api/media/drive/:id or /api/media/:id)
 * belongs to any restricted album (visibility != 'public').
 * Returns { restricted: false, allowed: true } for public/unlinked media so Edge cache works at full speed.
 */
export async function checkMediaAssetAccess(env, request, { driveFileId = "", kvMediaKey = "", strictLookup = false } = {}) {
  // Edited versions are private until linked to their source photo and album.
  const protectedVariant = /^(edit|ai)-/.test(kvMediaKey);
  if (!env?.DB) return { restricted: protectedVariant, allowed: !protectedVariant };
  await ensureDeepControlSchema(env.DB);

  const restrictionOrder = strictLookup
    ? `ORDER BY (COALESCE(a.visibility, 'public') != 'public'
        OR COALESCE(a.status, 'published') != 'published'
        OR COALESCE(p.approval_status, 'approved') != 'approved') DESC`
    : "";
  const lookupError = (error) => {
    if (strictLookup) throw error;
    return null;
  };

  let album = null;
  if (driveFileId) {
    const driveKey = `drive:${driveFileId}`;
    const driveUrl = `/api/media/drive/${driveFileId}`;
    album = await env.DB.prepare(
      `SELECT a.id, a.event_id,
              COALESCE(a.visibility, 'public') AS visibility,
              COALESCE(a.status, 'published') AS album_status,
              COALESCE(p.approval_status, 'approved') AS approval_status
       FROM media_photos p
       JOIN media_albums a ON a.id = p.album_id
       WHERE p.media_key = ? OR p.url = ?
       ${restrictionOrder}
       LIMIT 1`
    )
      .bind(driveKey, driveUrl)
      .first()
      .catch(lookupError);
  } else if (kvMediaKey) {
    const kvUrl = `/api/media/${kvMediaKey}`;
    album = await env.DB.prepare(
      `SELECT a.id, a.event_id,
              COALESCE(a.visibility, 'public') AS visibility,
              COALESCE(a.status, 'published') AS album_status,
              COALESCE(p.approval_status, 'approved') AS approval_status
       FROM media_photos p
       JOIN media_albums a ON a.id = p.album_id
       WHERE p.media_key = ? OR p.web_media_key = ? OR p.url = ? OR p.web_url = ?
       ${restrictionOrder}
       LIMIT 1`
    )
      .bind(kvMediaKey, kvMediaKey, kvUrl, kvUrl)
      .first()
      .catch(lookupError);
  }

  if (!album) {
    return {
      restricted: protectedVariant,
      allowed: !protectedVariant,
      reasonCode: protectedVariant ? "protected_variant" : "",
    };
  }

  // Safeguarding & moderation lock: unapproved/rejected photos or draft albums
  // must NEVER leak publicly or be cached on CDN; only sole admin, media team & NGV may inspect.
  const approvalStatus = String(album.approval_status || "approved").toLowerCase();
  const albumStatus = String(album.album_status || "published").toLowerCase();
  if (approvalStatus !== "approved" || albumStatus !== "published") {
    const actor = await resolveActorContext(env, request);
    const allowed = Boolean(actor.isSoleAdmin || actor.isMediaTeam || actor.isMediaContributor);
    const reasonCode =
      approvalStatus === "rejected"
        ? "photo_rejected"
        : approvalStatus !== "approved"
          ? "photo_pending"
          : "album_draft";
    return {
      restricted: true,
      allowed,
      visibility: albumStatus !== "published" ? "draft" : approvalStatus,
      reasonCode,
      albumId: album.id,
    };
  }

  if (String(album.visibility || "public") === "public") {
    return { restricted: false, allowed: true, reasonCode: "" };
  }

  const actor = await resolveActorContext(env, request);
  const allowed = await canActorViewAlbum(env.DB, album, actor);
  return {
    restricted: true,
    allowed,
    visibility: album.visibility,
    reasonCode: "album_visibility",
    albumId: album.id,
  };
}

const RESTRICTION_MESSAGES = {
  album_draft:
    "Ảnh thuộc album đang ở trạng thái Nháp. Hãy đặt album sang Công khai (hoặc tải trực tiếp ảnh mới) trước khi dùng làm ảnh bìa.",
  album_visibility:
    "Ảnh thuộc album đang giới hạn quyền xem (Thành viên / Người tham dự / Riêng tư). Hãy đổi album sang Công khai hoặc tải trực tiếp ảnh mới.",
  photo_pending:
    "Ảnh này đang chờ duyệt trong Kho Ảnh. Hãy duyệt ảnh trước khi đặt làm ảnh bìa công khai.",
  photo_rejected:
    "Ảnh này đã bị từ chối kiểm duyệt, không thể dùng làm ảnh bìa công khai.",
  protected_variant:
    "Ảnh chỉnh sửa này chưa được gắn công khai vào album. Hãy lưu/duyệt ảnh trong album hoặc tải trực tiếp ảnh bìa mới.",
  invalid_url: "Chọn ảnh đã được duyệt và có thể hiển thị công khai.",
};

// Publishing must apply anonymous visibility, even when the editor can view the photo.
export async function describeMediaRestriction(env, request, publicUrl) {
  const origin = new URL(request.url).origin;
  let url;
  try {
    url = new URL(publicUrl, origin);
  } catch {
    return { restricted: true, code: "invalid_url", reason: RESTRICTION_MESSAGES.invalid_url };
  }
  const local = url.origin === origin || ["holarise.org", "www.holarise.org", "holarise.pages.dev"].includes(url.hostname);
  const ref = local && /^\/api\/media\/(drive\/)?([^/]+)\/?$/.exec(url.pathname);
  if (!ref) return { restricted: false, code: "", reason: "" };
  try {
    const id = decodeURIComponent(ref[2]);
    if (!/^[A-Za-z0-9._-]+$/.test(id) || !env?.DB) {
      return { restricted: true, code: "invalid_url", reason: RESTRICTION_MESSAGES.invalid_url };
    }
    await ensureMediaApprovalSchema(env.DB);
    const anonymous = new Request(url);
    const asset = ref[1] ? { driveFileId: id } : { kvMediaKey: id };
    const res = await checkMediaAssetAccess(env, anonymous, { ...asset, strictLookup: true });
    if (!res.restricted) return { restricted: false, code: "", reason: "" };
    const code = res.reasonCode || "invalid_url";
    return {
      restricted: true,
      code,
      albumId: res.albumId || "",
      reason: RESTRICTION_MESSAGES[code] || RESTRICTION_MESSAGES.invalid_url,
    };
  } catch {
    return { restricted: true, code: "invalid_url", reason: RESTRICTION_MESSAGES.invalid_url };
  }
}

export async function isRestrictedMediaUrl(env, request, publicUrl) {
  const check = await describeMediaRestriction(env, request, publicUrl);
  return check.restricted;
}
