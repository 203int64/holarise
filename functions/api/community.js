import { queueAdminAlert } from "../_lib/admin-alerts.js";
import { autoProvisionFinishedEventAlbums } from "../_lib/albums.js";
import {
  checkRateLimit, getClientIpHash, getSessionMember, jsonResponse, parseCookies,
  readJsonBody, requireAdmin, sha256Hex, verifyCsrfOrigin,
} from "../_lib/security.js";
import { computeDefaultExpiry } from "../_lib/capabilities.js";
import { fetchDriveThumbnail } from "../_lib/drive.js";
import { EVENT_REGISTRATION_SQL, PROPOSAL_SQL, receptionEvents } from "../_lib/registration-scope.js";
import { isEventFinished, serializeEventRow } from "../_lib/render.js";

const reply = (data = {}, status = 200, headers = {}) =>
  jsonResponse({ ok: status < 400, ...data }, status, { "Cache-Control": "private, no-store", ...headers });
const denied = () => reply({ message: "Bạn cần đăng nhập bằng tài khoản được phân công." }, 403);
const invalid = () => reply({ message: "Kiểm tra lại thông tin đã nhập." }, 400);
const conflict = () => reply({ message: "Thông tin đã thay đổi. Hãy tải lại trang." }, 409);
const missing = () => reply({ message: "Không tìm thấy nội dung." }, 404);
const uuid = () => crypto.randomUUID();
const valid = (v, max = 250) => typeof v === "string" && v.length > 0 && v.length <= max;
const taskTitles = ["Đón bạn mới", "Chuẩn bị địa điểm", "Gửi lại ảnh"];

async function servePhoto(env, { asset: key, path }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
  // Historic albums can point at bundled photos instead of KV or Drive.
  if (!key && /^\/assets\/images\/[a-z0-9_./-]+\.(?:jpe?g|webp|avif|png)$/i.test(path) && !path.includes("..")) {
    return new Response(null, { status: 302, headers: { ...headers, Location: path } });
  }
  if (!key) return missing();
  if (key.startsWith("drive:")) {
    const asset = await fetchDriveThumbnail(env, key.slice(6)).catch(() => null);
    if (!asset?.ok) return missing();
    return new Response(asset.body, { headers: { ...headers, "Content-Type": asset.contentType } });
  }
  if (!env.MEDIA_KV) return missing();
  const asset = await env.MEDIA_KV.getWithMetadata("media:" + key, "arrayBuffer");
  if (!asset.value) return missing();
  return new Response(asset.value, { headers: { ...headers, "Content-Type": asset.metadata?.contentType || "application/octet-stream" } });
}

async function getSession({ rows, q, uid, member, admin, eventId, albums, caps }) {
  const events = await rows(`SELECT e.id,title,title_en,type,kind,date,time,location,fee,summary,summary_en,
    zalo_group_url,seat_capacity,rsvp_closed,closure_reason,stage_override,image,image_alt,
    external_booked + (SELECT count(*) FROM registrations WHERE event_id=e.id AND status!='cancelled') booked
    FROM events e WHERE status='published' ORDER BY date,time,sort_order,id`);
  const now = new Date();
  for (const event of events) {
    event.finished = isEventFinished(serializeEventRow(event), now);
  }
  const event = eventId ? events.find(e => e.id === eventId) : events.find(e => !e.finished) || events.at(-1);
  const data = {
    event: event || null, events, albums: await albums(), staff: admin.ok,
    permissions: admin.ok ? admin.permissions : [],
  };
  if (uid || admin.ok) {
    data.receptionIds = receptionEvents(events.map(e => ({ ...e, status: "published" })), now).map(e => e.id);
  }
  if (uid) {
    const assignments = await caps();
    data.member = { name: member.name, email: member.email, phone: member.phone_display, code: member.member_code };
    data.messages = await rows("SELECT id,last_message_preview value FROM chat_threads WHERE member_id=? ORDER BY last_message_at DESC LIMIT 60", uid);
    data.shifts = assignments.filter(c => c.status === "active");
    data.invites = assignments.filter(c => c.status === "pending_accept");
    data.bookings = await rows(`SELECT event_id,activity_title,status FROM registrations
      WHERE member_id=? AND ${EVENT_REGISTRATION_SQL} AND status!='cancelled' ORDER BY created_at DESC`, uid);
    data.application = (await q("SELECT status FROM community_applications WHERE member_id=? ORDER BY created_at DESC LIMIT 1", uid).first())?.status;
    data.notes = await rows("SELECT json_array(subject,content) value FROM community_reflections WHERE member_id=? ORDER BY created_at DESC LIMIT 100", uid);
  }
  return reply(data);
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;
  const params = new URL(request.url).searchParams;
  const write = request.method === "POST";
  if (!db) return reply({ message: "Chưa kết nối được dữ liệu." }, 503);
  if (!write && request.method !== "GET") return reply({}, 405);
  if (!verifyCsrfOrigin(request)) return denied();
  let kind = params.get("view"), eventId = params.get("eventId") || "", values = [];
  if (write) {
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return invalid();
    const parsed = await readJsonBody(request, 12000);
    if (!parsed.ok) return parsed.response;
    if (parsed.data.website) return reply();
    ({ kind, eventId = "", values } = parsed.data);
    eventId ??= "";
    if (!Array.isArray(values) || values.length > 10 ||
        values.some(x => !["string", "number", "boolean"].includes(typeof x))) return invalid();
    values = values.map(x => typeof x === "string" ? x.trim() : x);
    const limit = await checkRateLimit(db, "community:" + await getClientIpHash(request), 80, 900000);
    if (!limit.allowed) return reply({ message: "Vui lòng thử lại sau." }, 429);
  }
  if (!valid(kind, 32) || typeof eventId !== "string" || eventId.length > 200) return invalid();
  const [a, b, c, d] = values;
  const now = new Date().toISOString();
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const rows = async (...args) => (await q(...args).all()).results;
  const member = await getSessionMember(db, request);
  const uid = member?.id || null;
  const admin = await requireAdmin(context, { permission: "manager.access" });
  const staff = admin.ok ? admin.user.id : null;
  const owner = admin.ok && admin.isSoleAdmin;
  const can = permission => owner || (admin.ok && admin.permissions.includes(permission));
  const audit = (target, actor = staff) => q(`INSERT INTO admin_audit_logs
    (id,actor_id,action,target_type,target_id,created_at) SELECT ?,?,?,'community',?,? WHERE changes()>0`,
    uuid(), actor, "community." + kind, target, now);
  const mutate = async (change, target, actor = staff, more = []) => {
    // Keep the audit immediately after the guarded mutation. Stale retries are not decisions.
    const [result] = await db.batch([change, audit(target, actor), ...more]);
    return result.meta.changes ? reply() : conflict();
  };
  const event = () => q("SELECT id,date FROM events WHERE id=? AND status='published'", eventId).first();
  const caps = () => rows(`SELECT id,capability,scope_id,status FROM member_capabilities
    WHERE member_id=? AND capability IN ('event.checkin','event.companion') AND scope_type='event'
      AND status IN ('active','pending_accept') AND (expires_at='' OR expires_at>?)
    UNION ALL SELECT id,'media.portal',album_id,status FROM community_album_editors
      WHERE member_id=? AND status!='revoked' AND expires_at>?`, uid, now, uid, now);
  async function albumRights(id = "") {
    const flags = uid && await q(`SELECT can_access_media_portal,can_view_all_media,
      EXISTS(SELECT 1 FROM member_capabilities WHERE member_id=m.id AND capability='media.portal'
        AND scope_type='global' AND status='active' AND (expires_at='' OR expires_at>?)) global_editor
      FROM members m WHERE id=? AND is_active=1`, now, uid).first();
    const results = await rows(`SELECT a.id,slug,title,event_id,event_date,visibility,
      EXISTS(SELECT 1 FROM media_photos p WHERE p.album_id=a.id AND p.approval_status='approved'
        AND coalesce(p.media_type,'image')!='video') hasPhotos,
      EXISTS(SELECT 1 FROM community_album_editors WHERE album_id=a.id AND member_id=? AND status='active' AND expires_at>?) editor,
      EXISTS(SELECT 1 FROM member_album_grants WHERE member_id=? AND album_id=a.id) granted,
      EXISTS(SELECT 1 FROM registrations WHERE member_id=? AND event_id=a.event_id AND a.event_id<>'' AND status='attended') attended
      FROM media_albums a WHERE status='published' AND (?='' OR a.id=?) ORDER BY event_date DESC,sort_order,id`, uid, now, uid, uid, id, id);
    return results.map(row => {
      const { editor, granted, attended, ...album } = row;
      const edit = can("media.approve") || !!editor || flags?.can_access_media_portal === 1 || flags?.global_editor === 1;
      const participant = edit || !!granted || !!attended;
      const read = edit || !!granted || flags?.can_view_all_media === 1 || album.visibility === "public" ||
        (album.visibility === "members_only" && uid) || (album.visibility === "attendees_only" && attended);
      return { ...album, edit, participant, read };
    }).filter(a => a.read);
  }
  const albums = async () => (await albumRights()).map(({ participant, read, ...album }) => album);
  const rights = async id => valid(id) ? (await albumRights(id))[0] : null;

  if (!write) {
    if (kind === "session" && params.has("albums") && (uid || staff)) {
      await autoProvisionFinishedEventAlbums(env);
    }
    if (kind === "session") return getSession({ rows, q, uid, member, admin, eventId, albums, caps });
    if (kind === "gallery" || kind === "photo") {
      const photo = kind === "photo" && await q(`SELECT album_id,approval_status,
        coalesce(nullif(web_media_key,''),media_key) asset,coalesce(nullif(web_url,''),url) path
        FROM media_photos WHERE id=?`, params.get("id") || "").first();
      if (kind === "photo" && !photo) return missing();
      const album = await rights(photo ? photo.album_id : params.get("album"));
      const queue = params.has("queue");
      if (!album || (queue && !album.edit)) return denied();
      const allowed = ["approved"];
      if (album.participant) allowed.push("participants");
      if (album.edit) allowed.push("internal");
      if (photo) {
        if (!allowed.includes(photo.approval_status) && !(album.edit && photo.approval_status === "pending")) return denied();
        return servePhoto(env, photo);
      }
      const photos = await rows(`SELECT p.id,p.approval_status,e.brightness,e.contrast FROM media_photos p
        LEFT JOIN community_photo_edits e ON e.photo_id=p.id WHERE p.album_id=?
        AND (coalesce(p.media_key,'')<>'' OR coalesce(p.web_media_key,'')<>'' OR coalesce(p.contributor_member_id,'')<>'')
        AND p.approval_status IN (SELECT value FROM json_each(?)) AND coalesce(p.media_type,'image')!='video'
        ORDER BY p.created_at DESC,p.sort_order,p.id`, album.id, JSON.stringify(queue ? ["pending"] : allowed));
      return reply({ photos: photos.map(p => ({
        id: p.id, approval_status: p.approval_status,
        public: p.approval_status === "approved" && album.visibility === "public",
        filters: [p.brightness ?? 100, p.contrast ?? 100],
      })) });
    }
    if (!staff) return denied();
    if (kind === "permissions" && owner) {
      return reply({ items: await rows(`SELECT c.id,m.name,c.capability,c.scope_id,c.status FROM member_capabilities c
        JOIN members m ON m.id=c.member_id WHERE c.note='community.host' AND c.capability='event.checkin'
        AND c.status IN ('active','pending_accept') AND c.expires_at>?
        UNION ALL SELECT c.id,m.name,'media.portal',album_id,status FROM community_album_editors c
        JOIN members m ON m.id=c.member_id WHERE status!='revoked' AND expires_at>?`, now, now) });
    }
    if (kind === "members" && owner) {
      return reply({ items: await rows(`SELECT r.id,m.name,json_array(r.interest,r.reason) value FROM community_applications r
        JOIN members m ON m.id=r.member_id WHERE r.status='apply' ORDER BY r.created_at LIMIT 100`) });
    }
    if (kind === "log" && owner) {
      return reply({ items: await rows("SELECT id,substr(action,11) kind FROM admin_audit_logs WHERE target_type='community' ORDER BY created_at DESC LIMIT 40") });
    }
    if (kind === "posts" && can("reflections.read")) {
      return reply({ items: await rows("SELECT json_array(subject,content) value FROM community_reflections WHERE member_id IS NULL ORDER BY created_at DESC LIMIT 100") });
    }
    if (kind === "events" && can("events.read")) {
      return reply({ items: await rows("SELECT id,title,type,date,time,location,fee,summary,seat_capacity,highlights_json,zalo_group_url FROM events WHERE status='draft' ORDER BY created_at DESC LIMIT 60") });
    }
    if (kind === "staffmail" && can("inbox.read")) {
      const items = await rows(`SELECT id,kind,json_array(subject,contact,content) value FROM community_requests
        WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 60`);
      const chats = await rows("SELECT id,'chat' kind,last_message_preview value FROM chat_threads WHERE status!='resolved' ORDER BY last_message_at DESC LIMIT 60");
      const forms = can("registrations.read") ? await rows(`SELECT 'partner' kind,id,json_array(organization,full_name,phone,email) value
        FROM registrations WHERE ${PROPOSAL_SQL} AND status='new' ORDER BY created_at DESC LIMIT 60`) : [];
      const feedback = await rows("SELECT id,'feedback' kind,content value FROM event_feedbacks WHERE status!='resolved' ORDER BY created_at DESC LIMIT 60");
      return reply({ items: [...chats, ...items, ...feedback, ...forms] });
    }
    if (["metrics", "tasks", "resources"].includes(kind) && (!eventId || !await event())) return missing();
    if (kind === "metrics" && can("registrations.read")) {
      return reply({ counts: await q("SELECT count(*) total,count(CASE WHEN status='attended' THEN 1 END) attended FROM registrations WHERE event_id=? AND status!='cancelled'", eventId).first() });
    }
    if (kind === "tasks" && can("tasks.read")) {
      const tasks = await rows(`SELECT playbook_key,status FROM ops_tasks WHERE event_id=? AND playbook_key LIKE 'community.tasks%'`, eventId);
      return reply({ items: tasks.map(t => ({ value: JSON.stringify([t.playbook_key.slice(10), t.status === "done"]) })) });
    }
    if (kind === "resources" && can("events.read")) {
      return reply({ items: await rows(`SELECT json_array(r.donor_name,coalesce(nullif(r.activity_title,''),e.title),r.title,r.note) value
        FROM event_resources r JOIN events e ON e.id=r.event_id WHERE r.event_id=? ORDER BY r.updated_at DESC LIMIT 100`, eventId) });
    }
    return denied();
  }

  if (kind === "claim") {
    if (!uid) return denied();
    const token = parseCookies(request).hr_claim;
    if (!token) return reply({ linked: false });
    const hash = await sha256Hex(token);
    const [result] = await db.batch([
      q(`UPDATE registrations SET member_id=?,updated_at=?
        WHERE id=(SELECT registration_id FROM community_claims WHERE token_hash=? AND expires_at>?)
          AND coalesce(member_id,'')='' AND source='event_modal' AND status!='cancelled'
          AND NOT EXISTS(SELECT 1 FROM registrations r WHERE r.member_id=? AND r.event_id=registrations.event_id AND r.status!='cancelled')`, uid, now, hash, now, uid),
      q("DELETE FROM community_claims WHERE token_hash=?", hash),
    ]);
    return reply({ linked: !!result.meta.changes }, 200, { "Set-Cookie": "hr_claim=; Max-Age=0; Path=/api/community; HttpOnly; SameSite=Strict" });
  }
  if (kind === "apply") {
    if (!uid) return denied();
    if (!valid(a) || typeof b !== "string" || b.length > 2500) return invalid();
    const id = uuid();
    const result = await q(`INSERT OR IGNORE INTO community_applications(id,member_id,interest,reason,created_at)
      VALUES (?,?,?,?,?)`, id, uid, a, b, now).run();
    if (!result.meta.changes) return conflict();
    await queueAdminAlert(context, "application", id);
    return reply();
  }
  if (kind === "private" || kind === "anonymous") {
    if (kind === "private" && !uid) return denied();
    if (!valid(a) || !valid(b, 4000)) return invalid();
    await q("INSERT INTO community_reflections(id,member_id,subject,content,created_at) VALUES (?,?,?,?,?)",
      uuid(), kind === "private" ? uid : null, a, b, now).run();
    return reply();
  }
  if (["reset", "contact", "remove"].includes(kind)) {
    const subject = kind === "reset" ? "" : a;
    const contact = kind === "contact" ? b : kind === "reset" ? a : "";
    const content = kind === "contact" ? c : kind === "remove" ? b : "";
    if ((kind !== "reset" && (!valid(subject) || !valid(content, 3000))) ||
        (kind !== "remove" && (!valid(contact, 320) || contact.length < 5))) return invalid();
    const limit = await checkRateLimit(db, "support:" + await getClientIpHash(request), 8, 900000);
    if (!limit.allowed) return reply({ message: "Vui lòng thử lại sau." }, 429);
    const id = uuid();
    await q("INSERT INTO community_requests(id,kind,subject,contact,content,created_at) VALUES (?,?,?,?,?,?)",
      id, kind, subject, contact, content, now).run();
    await queueAdminAlert(context, kind, id);
    return reply();
  }
  if (kind === "media") return (await rights(a))?.edit ? reply() : denied();
  if (kind === "edit" || kind === "moderate") {
    if (!valid(a)) return invalid();
    const pic = await q("SELECT album_id FROM media_photos WHERE id=?", a).first();
    const album = pic && await rights(pic.album_id);
    if (!album?.edit) return denied();
    if (kind === "edit") {
      if (![b, c].every(x => Number.isInteger(x) && x >= 50 && x <= 150)) return invalid();
      return mutate(q(`INSERT INTO community_photo_edits(photo_id,brightness,contrast,updated_at)
        SELECT id,?,?,? FROM media_photos WHERE id=? AND album_id=? AND approval_status='pending'
        ON CONFLICT(photo_id) DO UPDATE SET brightness=excluded.brightness,contrast=excluded.contrast,updated_at=excluded.updated_at`,
        b, c, now, a, album.id), a, can("media.approve") ? staff : uid);
    }
    if (!can("media.approve")) return denied();
    if (!["public", "reject", "internal", "participants"].includes(b)) return invalid();
    const status = b === "public" ? "approved" : b === "reject" ? "rejected" : b;
    return mutate(q(`UPDATE media_photos SET approval_status=?,approved_by=?,approved_at=?,updated_at=?
      WHERE id=? AND album_id=? AND approval_status='pending'`, status, staff, now, now, a, album.id), a);
  }
  if (kind === "accept") {
    if (!uid || !valid(a)) return denied();
    const invitation = (await caps()).find(c => c.id === a && c.status === "pending_accept");
    if (!invitation) return denied();
    if (invitation.capability === "media.portal") {
      return mutate(q(`UPDATE community_album_editors SET status='active',accepted_at=?
        WHERE id=? AND member_id=? AND status='pending_accept' AND expires_at>?`, now, a, uid, now), a, uid);
    }
    const host = q(`INSERT OR IGNORE INTO member_capabilities
      (id,member_id,capability,scope_type,scope_id,status,granted_by,consent_accepted_at,created_at,updated_at,expires_at,note)
      SELECT id||'-host',member_id,'event.companion',scope_type,scope_id,'active',granted_by,?,?,?,expires_at,note
      FROM member_capabilities WHERE id=? AND member_id=? AND note='community.host' AND capability='event.checkin'
        AND status='active' AND consent_accepted_at=?`, now, now, now, a, uid, now);
    return mutate(q(`UPDATE member_capabilities SET status='active',consent_accepted_at=?,updated_at=?
      WHERE id=? AND member_id=? AND status='pending_accept' AND (expires_at='' OR expires_at>?)`, now, now, a, uid, now), a, uid, [host]);
  }

  if (!staff) return denied();
  if (kind === "resolved" && can("inbox.write") && valid(a)) {
    if (b === "feedback") {
      return mutate(q("UPDATE event_feedbacks SET status='resolved',updated_at=? WHERE id=? AND status!='resolved'", now, a), a);
    }
    if (b === "partner" && can("registrations.write")) {
      return mutate(q(`UPDATE registrations SET status='contacted',updated_at=? WHERE id=? AND ${PROPOSAL_SQL} AND status='new'`, now, a), a);
    }
    if (["contact", "remove", "reset"].includes(b)) {
      return mutate(q("UPDATE community_requests SET resolved_at=? WHERE id=? AND kind=? AND resolved_at IS NULL", now, a, b), a);
    }
    return denied();
  }
  if (kind === "tasks" && can("tasks.write")) {
    if (!valid(a) || !/^tasks[0-2]$/.test(a) || typeof b !== "boolean" || !eventId) return invalid();
    if (!await event()) return missing();
    const id = "community-" + await sha256Hex(eventId + ":" + a);
    return mutate(q(`INSERT INTO ops_tasks(id,title,event_id,status,playbook_key,created_by,completed_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,
        completed_at=excluded.completed_at,updated_at=excluded.updated_at WHERE ops_tasks.event_id=excluded.event_id`,
      id, taskTitles[Number(a.slice(-1))], eventId, b ? "done" : "todo", "community." + a, staff, b ? now : "", now, now), id);
  }
  if (kind === "resources" && can("events.write")) {
    if (!eventId || !valid(a) || !valid(b) || !valid(c, 500) || typeof d !== "string" || d.length > 2000) return invalid();
    if (!await event()) return missing();
    const id = "community-" + await sha256Hex(eventId + ":" + a + ":" + b);
    return mutate(q(`INSERT INTO event_resources(id,event_id,kind,title,donor_name,activity_title,note,recorded_by,created_at,updated_at)
      VALUES (?,?,'other',?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,note=excluded.note,
      updated_at=excluded.updated_at,recorded_by=excluded.recorded_by WHERE event_resources.event_id=excluded.event_id`,
      id, eventId, c, a, b, d, staff, now, now), id);
  }
  if (!owner || !valid(a)) return denied();
  if (kind === "accepted" || kind === "declined") {
    return mutate(q("UPDATE community_applications SET status=?,decided_by=?,decided_at=? WHERE id=? AND status='apply'", kind, staff, now, a), a);
  }
  if (kind === "permissions") {
    const user = await q("SELECT id FROM members WHERE lower(email)=lower(?) AND is_active=1", a).first();
    if (!user) return missing();
    const id = uuid();
    if (b === "Phụ trách ảnh") {
      if (!await rights(c)) return missing();
      const expires = computeDefaultExpiry({ capability: "media.portal", ttlHours: 24 * 7 });
      return mutate(q(`INSERT INTO community_album_editors(id,member_id,album_id,granted_by,created_at,expires_at)
        SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM community_album_editors
          WHERE member_id=? AND album_id=? AND status!='revoked' AND expires_at>?)`, id, user.id, c, staff, now, expires, user.id, c, now), id);
    }
    if (b !== "Người đón" || !eventId) return invalid();
    const target = await event();
    if (!target) return missing();
    const expires = computeDefaultExpiry({ capability: "event.checkin", eventDate: target.date });
    if (expires <= now) return conflict();
    return mutate(q(`INSERT INTO member_capabilities
      (id,member_id,capability,scope_type,scope_id,note,granted_by,created_at,updated_at,expires_at)
      SELECT ?,?,'event.checkin','event',?,'community.host',?,?,?,?
      WHERE NOT EXISTS (SELECT 1 FROM member_capabilities WHERE member_id=? AND capability='event.checkin'
      AND scope_type='event' AND scope_id=? AND status IN ('pending_accept','active') AND (expires_at='' OR expires_at>?))`,
      id, user.id, eventId, staff, now, now, expires, user.id, eventId, now), id);
  }
  if (kind === "revoke") {
    const photo = await q("SELECT id FROM community_album_editors WHERE id=?", a).first();
    if (photo) return mutate(q("UPDATE community_album_editors SET status='revoked',revoked_at=? WHERE id=? AND status!='revoked'", now, a), a);
    return mutate(q(`UPDATE member_capabilities SET status='revoked',revoked_by=?,revoked_at=?,updated_at=?
      WHERE id IN (?,?) AND note='community.host' AND status IN ('active','pending_accept')`, staff, now, now, a, a + "-host"), a);
  }
  return denied();
}
