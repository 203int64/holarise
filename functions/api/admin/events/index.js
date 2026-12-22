import { queueAutoIndexNow } from "../../../_lib/analytics.js";
import {
  buildEventFolderName,
  ensureCategorySubfolder,
  isDriveConfigured,
} from "../../../_lib/drive.js";
import { describeMediaRestriction, ensureDeepControlSchema } from "../../../_lib/media-access.js";
import { isReceptionEvent, isReceptionFinished, receptionEventSummary } from "../../../_lib/registration-scope.js";
import { isEventFinished, resolveEventHref, resolvePublicEventHrefEn, serializeEventRow } from "../../../_lib/render.js";
import { errorResponse, jsonResponse, readJsonBody, requireAdmin } from "../../../_lib/security.js";
import { slugifyVi, validateEventInput } from "../../../_lib/validation.js";
import { ensureYoutubeColumns } from "../../../_lib/youtube.js";

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { permission: "events.read" });
  if (!auth.ok) return auth.response;

  const url = new URL(context.request.url);
  const kind = (url.searchParams.get("kind") || "").trim();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "100", 10) || 100, 1), 200);
  const fetchLimit = kind === "upcoming" || kind === "past" ? 200 : limit;

  const stmt = context.env.DB.prepare(
    "SELECT * FROM events ORDER BY sort_order ASC, date ASC, created_at DESC LIMIT ?"
  ).bind(fetchLimit);

  const [eventsRes, bookedRes, albumsRes] = await Promise.all([
    stmt.all(),
    context.env.DB.prepare(
      `SELECT event_id, COUNT(*) AS cnt
       FROM registrations
       WHERE status != 'cancelled' AND event_id != ''
       GROUP BY event_id`
    )
      .all()
      .catch(() => ({ results: [] })),
    context.env.DB.prepare(
      `SELECT a.id, a.slug, a.title, a.event_id, a.event_date, a.drive_url,
              COALESCE(a.status, 'published') AS status,
              COALESCE(a.visibility, 'public') AS visibility,
              (SELECT COUNT(*) FROM media_photos p WHERE p.album_id = a.id) AS photo_count
       FROM media_albums a
       LIMIT 200`
    )
      .all()
      .catch(() =>
        context.env.DB.prepare(
          `SELECT a.id, a.slug, a.title, a.drive_url, a.status,
                  (SELECT COUNT(*) FROM media_photos p WHERE p.album_id = a.id) AS photo_count
           FROM media_albums a
           LIMIT 200`
        )
          .all()
          .catch(() => ({ results: [] }))
      ),
  ]);

  const bookedMap = new Map();
  for (const r of bookedRes.results || []) {
    bookedMap.set(r.event_id, Number(r.cnt || 0));
  }
  const albumByEventId = new Map();
  const albumByTitle = new Map();
  const albumBySlug = new Map();
  const albumByDate = new Map();
  for (const a of albumsRes.results || []) {
    if (a.event_id) albumByEventId.set(String(a.event_id), a);
    if (a.slug) albumBySlug.set(String(a.slug).toLowerCase(), a);
    if (a.event_date && /^\d{4}-\d{2}-\d{2}$/.test(String(a.event_date))) {
      if (!albumByDate.has(a.event_date)) albumByDate.set(a.event_date, a);
    }
    if (a.title) albumByTitle.set(String(a.title).trim().toLowerCase(), a);
  }

  const now = new Date();
  const staleUpcomingIds = [];

  let items = (eventsRes.results || []).map((row) => {
    const ev = serializeEventRow(row);
    const finished = isEventFinished(ev, now);
    const canReceiveGuests = isReceptionEvent(row, now);
    const effectiveKind = finished ? "past" : "upcoming";
    if (
      ev.kind === "upcoming" &&
      finished &&
      String(ev.stageOverride || "auto").toLowerCase() === "auto"
    ) {
      staleUpcomingIds.push(ev.id);
    }
    const matchedAlbum =
      albumByEventId.get(String(ev.id)) ||
      albumBySlug.get(String(ev.slug || "").toLowerCase()) ||
      (ev.date && albumByDate.get(ev.date)) ||
      albumByTitle.get(String(ev.title || "").trim().toLowerCase()) ||
      null;
    return {
      ...ev,
      kind: effectiveKind,
      effectiveKind,
      storedKind: ev.kind,
      isFinished: finished,
      receptionFinished: isReceptionFinished(row, now),
      canReceiveGuests,
      ongoing: canReceiveGuests && receptionEventSummary(row, now).ongoing,
      webBookedCount: bookedMap.get(ev.id) || 0,
      album: matchedAlbum
        ? {
            id: matchedAlbum.id,
            slug: matchedAlbum.slug,
            title: matchedAlbum.title || "",
            driveUrl: matchedAlbum.drive_url || "",
            status: matchedAlbum.status || "published",
            visibility: matchedAlbum.visibility || "public",
            photoCount: Number(matchedAlbum.photo_count || 0),
          }
        : null,
    };
  });

  // Best-effort sync of expired 'upcoming' rows in D1 so stored kind matches reality
  if (staleUpcomingIds.length > 0) {
    const nowIso = now.toISOString();
    const syncPromise = Promise.all(
      staleUpcomingIds.map((eventId) =>
        context.env.DB.prepare(
          "UPDATE events SET kind = 'past', updated_at = ? WHERE id = ? AND kind = 'upcoming'"
        )
          .bind(nowIso, eventId)
          .run()
          .catch(() => null)
      )
    );
    if (typeof context.waitUntil === "function") {
      context.waitUntil(syncPromise);
    } else {
      await syncPromise;
    }
  }

  if (kind === "upcoming" || kind === "past") {
    items = items.filter((ev) => ev.effectiveKind === kind);
  }

  items.sort((a, b) => {
    if (a.effectiveKind !== b.effectiveKind) {
      return a.effectiveKind === "upcoming" ? -1 : 1;
    }
    const sortDiff = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
    if (sortDiff !== 0) return sortDiff;
    if (a.effectiveKind === "past") {
      return (
        String(b.date || "").localeCompare(String(a.date || "")) ||
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      );
    }
    return (
      String(a.date || "").localeCompare(String(b.date || "")) ||
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
  });

  return jsonResponse({
    ok: true,
    items: items.slice(0, limit),
  });
}

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, { permission: "events.write" });
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody(context.request, 128 * 1024);
  if (!parsed.ok) return parsed.response;

  const validated = validateEventInput(parsed.data);
  if (!validated.ok) {
    return errorResponse(400, "VALIDATION_ERROR", "Thông tin sự kiện chưa hợp lệ.", validated.fields);
  }

  const v = validated.value;
  if (v.status === "published") {
    const restriction = await describeMediaRestriction(context.env, context.request, v.image);
    if (restriction.restricted) {
      return errorResponse(400, "VALIDATION_ERROR", "Thông tin sự kiện chưa hợp lệ.", {
        image: restriction.reason,
      });
    }
  }
  const baseSlug = slugifyVi(parsed.data.id || v.title).slice(0, 48);
  const id = `${baseSlug}-${crypto.randomUUID().slice(0, 6)}`;
  const now = new Date().toISOString();

  try {
    await context.env.DB.prepare(
      `INSERT INTO events
       (id, kind, type, filters_json, date, date_display, time, location, fee, seats, seat_capacity, external_booked, show_seat_bar, title, title_en, summary, summary_en, highlights_json, participants, image, image_alt, zalo_group_url, status, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        v.kind,
        v.type,
        JSON.stringify(v.filters),
        v.date,
        v.date_display,
        v.time,
        v.location,
        v.fee,
        v.seats,
        v.seat_capacity,
        v.external_booked,
        v.show_seat_bar,
        v.title,
        v.title_en,
        v.summary,
        v.summary_en,
        JSON.stringify(v.highlights),
        v.participants,
        v.image,
        v.image_alt,
        v.zalo_group_url,
        v.status,
        v.sort_order,
        now,
        now
      )
      .run();
  } catch (err) {
    const msg = String(err?.message || "");
    if (msg.includes("zalo_group_url")) {
      try {
        await context.env.DB.prepare(
          `INSERT INTO events
           (id, kind, type, filters_json, date, date_display, time, location, fee, seats, seat_capacity, external_booked, show_seat_bar, title, title_en, summary, summary_en, highlights_json, participants, image, image_alt, status, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            id,
            v.kind,
            v.type,
            JSON.stringify(v.filters),
            v.date,
            v.date_display,
            v.time,
            v.location,
            v.fee,
            v.seats,
            v.seat_capacity,
            v.external_booked,
            v.show_seat_bar,
            v.title,
            v.title_en,
            v.summary,
            v.summary_en,
            JSON.stringify(v.highlights),
            v.participants,
            v.image,
            v.image_alt,
            v.status,
            v.sort_order,
            now,
            now
          )
          .run();
      } catch (err2) {
        const msg2 = String(err2?.message || "");
        if (msg2.includes("seat_capacity") || msg2.includes("title_en")) {
          await context.env.DB.prepare(
            `INSERT INTO events
             (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              id,
              v.kind,
              v.type,
              JSON.stringify(v.filters),
              v.date,
              v.date_display,
              v.time,
              v.location,
              v.fee,
              v.seats,
              v.title,
              v.summary,
              JSON.stringify(v.highlights),
              v.participants,
              v.image,
              v.image_alt,
              v.status,
              v.sort_order,
              now,
              now
            )
            .run();
        } else {
          throw err2;
        }
      }
    } else if (msg.includes("seat_capacity") || msg.includes("title_en")) {
      await context.env.DB.prepare(
        `INSERT INTO events
         (id, kind, type, filters_json, date, date_display, time, location, fee, seats, title, summary, highlights_json, participants, image, image_alt, status, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          v.kind,
          v.type,
          JSON.stringify(v.filters),
          v.date,
          v.date_display,
          v.time,
          v.location,
          v.fee,
          v.seats,
          v.title,
          v.summary,
          JSON.stringify(v.highlights),
          v.participants,
          v.image,
          v.image_alt,
          v.status,
          v.sort_order,
          now,
          now
        )
        .run();
    } else {
      throw err;
    }
  }

  if (v.reel_audio_url || v.reel_audio_title) {
    await ensureDeepControlSchema(context.env.DB);
    await context.env.DB.prepare(
      "UPDATE events SET reel_audio_url = ?, reel_audio_title = ? WHERE id = ?"
    )
      .bind(v.reel_audio_url, v.reel_audio_title, id)
      .run()
      .catch(() => {});
  }

  if (v.youtube_url) {
    await ensureYoutubeColumns(context.env.DB);
    await context.env.DB.prepare("UPDATE events SET youtube_url = ? WHERE id = ?")
      .bind(v.youtube_url, id)
      .run()
      .catch(() => {});
  }

  const created = await context.env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(id).first();

  // Best-effort auto-provision a draft Media Album + Google Drive event folder
  let mediaAlbum = null;
  try {
    let albumSlug = slugifyVi(v.title).slice(0, 72) || baseSlug || `su-kien-${id.slice(-6)}`;
    const existingAlbum = await context.env.DB.prepare("SELECT id FROM media_albums WHERE slug = ?")
      .bind(albumSlug)
      .first();
    if (existingAlbum) {
      albumSlug = `${albumSlug}-${id.slice(-6)}`;
    }

    const folderName = buildEventFolderName({
      eventDate: v.date,
      title: v.title,
      fallback: albumSlug,
    });

    let driveUrl = "";
    if (isDriveConfigured(context.env)) {
      try {
        const folder = await ensureCategorySubfolder(context.env, {
          category: "album",
          subfolder: folderName,
        });
        if (folder?.folderUrl) driveUrl = folder.folderUrl;
      } catch {
        // Best-effort Drive folder provisioning
      }
    }

    const linked = await context.env.DB.prepare(
      "SELECT 1 FROM pragma_table_info('media_albums') WHERE name='event_id'"
    ).first();
    const albumId = `alb-auto-${crypto.randomUUID().slice(0, 12)}`;
    await context.env.DB.prepare(
      `INSERT INTO media_albums (
         id, slug, title, description, event_date, date_display, location,
         filters_json, drive_url, cover_url, status, sort_order, created_by, created_at, updated_at${linked ? ", event_id" : ""}
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?, ?${linked ? ", ?" : ""})`
    )
      .bind(
        albumId,
        albumSlug,
        v.title,
        v.summary || "",
        v.date || "",
        v.date_display || "",
        v.location || "",
        JSON.stringify(v.filters || []),
        driveUrl,
        v.image || "",
        auth.user.email,
        now,
        now,
        ...(linked ? [id] : [])
      )
      .run();

    mediaAlbum = { id: albumId, slug: albumSlug, folderName, driveUrl };
  } catch {
    // Graceful fallback if media_albums table is not present in a minimal DB
  }

  const item = serializeEventRow(created);
  if (item.status === "published") {
    queueAutoIndexNow(context, [resolveEventHref(item), resolvePublicEventHrefEn(item), "/lich-hoat-dong/", "/en/schedule/"]);
  }
  return jsonResponse({ ok: true, item, mediaAlbum }, 201);
}
