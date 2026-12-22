/**
 * Privacy-Minimized On-Site Event Check-in API for Delegated `event.checkin` Members (and Admins).
 * Nghị định 13/2023 compliance:
 * - Exposes ONLY attendee fullName, organization, maskedPhone (last 4 digits), and status.
 * - NEVER exposes full phone numbers, emails, or personal notes to delegated members.
 * - Enforces active, non-expired `event.checkin` capability scoped to the exact `eventId`.
 */

import {
  ensureChatAndCapabilitySchema,
  hasMemberCapability,
  maskPhoneForCheckin,
} from "../../_lib/capabilities.js";
import { ensureEventCrewSchema, isCrewShiftActiveForCheckin } from "../../_lib/event-crew.js";
import { isReceptionEvent } from "../../_lib/registration-scope.js";
import { roleHasPermission } from "../../_lib/rbac.js";
import { resolveEventSlug } from "../../_lib/render.js";
import {
  errorResponse,
  getSessionMember,
  getSessionUser,
  isSoleAdminAccount,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
} from "../../_lib/security.js";
import { cleanStr } from "../../_lib/validation.js";

async function authorizeCheckinActor(env, request, eventId, eventDate = "") {
  const db = env.DB;
  await Promise.all([ensureChatAndCapabilitySchema(db), ensureEventCrewSchema(db)]);
  const [adminUser, member] = await Promise.all([
    getSessionUser(db, request).catch(() => null),
    getSessionMember(db, request).catch(() => null),
  ]);
  if (adminUser && roleHasPermission(adminUser.role, "registrations.write", isSoleAdminAccount(adminUser, env), adminUser.extra_roles)) {
    return { allowed: true, actorLabel: `${adminUser.name || "BTC"} (${adminUser.role})`, isAdmin: true };
  }
  if (adminUser) {
    const staffCrew = await db
      .prepare(
        `SELECT can_checkin FROM event_crew_assignments
         WHERE assignee_type = 'staff' AND assignee_id = ? AND event_id = ? AND can_checkin = 1 LIMIT 1`
      )
      .bind(adminUser.id, eventId)
      .first()
      .catch(() => null);
    if (isCrewShiftActiveForCheckin(staffCrew, eventDate)) {
      return { allowed: true, actorLabel: `${adminUser.name || "CTV"} (Ca trực)`, isAdmin: false };
    }
  }
  if (member) {
    const ok = await hasMemberCapability(db, member.id, "event.checkin", eventId);
    if (ok) {
      return {
        allowed: true,
        actorLabel: `${member.name} (${member.member_code || member.id})`,
        isAdmin: false,
      };
    }
    const memberCrew = await db
      .prepare(
        `SELECT can_checkin, consent_accepted_at FROM event_crew_assignments
         WHERE assignee_type = 'member' AND assignee_id = ? AND event_id = ? AND can_checkin = 1 LIMIT 1`
      )
      .bind(member.id, eventId)
      .first()
      .catch(() => null);
    if (isCrewShiftActiveForCheckin(memberCrew, eventDate) && memberCrew?.consent_accepted_at) {
      return {
        allowed: true,
        actorLabel: `${member.name} (${member.member_code || member.id})`,
        isAdmin: false,
      };
    }
    if (member.email) {
      const linkedStaff = await db
        .prepare("SELECT id FROM admin_users WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 1")
        .bind(member.email)
        .first()
        .catch(() => null);
      if (linkedStaff?.id) {
        const linkedCrew = await db
          .prepare(
            `SELECT can_checkin, consent_accepted_at FROM event_crew_assignments
             WHERE assignee_type = 'staff' AND assignee_id = ? AND event_id = ? AND can_checkin = 1 LIMIT 1`
          )
          .bind(linkedStaff.id, eventId)
          .first()
          .catch(() => null);
        if (isCrewShiftActiveForCheckin(linkedCrew, eventDate) && linkedCrew?.consent_accepted_at) {
          return {
            allowed: true,
            actorLabel: `${member.name} (${member.member_code || member.id})`,
            isAdmin: false,
          };
        }
      }
    }
  }
  return { allowed: false, actorLabel: "", isAdmin: false };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }

  const url = new URL(request.url);
  const eventId = cleanStr(url.searchParams.get("eventId") || "", 120);
  if (!eventId) {
    return errorResponse(400, "MISSING_EVENT_ID", "Thiếu mã sự kiện cần check-in.");
  }

  const ev = await env.DB.prepare("SELECT * FROM events WHERE id = ? LIMIT 1")
    .bind(eventId)
    .first()
    .catch(() => null);
  if (!ev) {
    return errorResponse(404, "EVENT_NOT_FOUND", "Không tìm thấy sự kiện.");
  }

  const auth = await authorizeCheckinActor(env, request, ev.id, ev.date || "");
  if (!auth.allowed) {
    return errorResponse(403, "CHECKIN_FORBIDDEN", "Bạn chưa được cấp quyền Check-in (hoặc quyền đã hết hạn) cho sự kiện này.");
  }

  const regsRes = await env.DB.prepare(
    `SELECT id, full_name, organization, phone, status, updated_at, created_at
     FROM registrations
     WHERE event_id = ?
       AND status != 'cancelled'
     ORDER BY CASE status WHEN 'attended' THEN 1 ELSE 0 END, full_name ASC
     LIMIT 400`
  )
    .bind(ev.id)
    .all()
    .catch(() => ({ results: [] }));

  const attendees = (regsRes.results || []).map((r) => ({
    id: r.id,
    fullName: r.full_name || "Người tham dự",
    organization: r.organization || "",
    maskedPhone: maskPhoneForCheckin(r.phone),
    status: r.status || "new",
    checkedIn: r.status === "attended",
    updatedAt: r.updated_at || r.created_at || "",
  }));

  const attendedCount = attendees.filter((a) => a.checkedIn).length;

  return jsonResponse({
    ok: true,
    event: {
      id: ev.id,
      canReceiveGuests: isReceptionEvent(ev),
      slug: resolveEventSlug(ev),
      title: ev.title,
      date: ev.date || "",
      dateDisplay: ev.date_display || "",
      time: ev.time || "",
      location: ev.location || "",
    },
    stats: {
      total: attendees.length,
      attended: attendedCount,
      remaining: Math.max(0, attendees.length - attendedCount),
    },
    attendees,
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn gửi yêu cầu không hợp lệ.");
  }

  const parsed = await readJsonBody(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data || {};
  const eventId = cleanStr(d.eventId || "", 120);
  let registrationId = cleanStr(d.registrationId || "", 80);
  const rawQr = cleanStr(d.qrCode || d.memberCode || "", 260);
  const checkedIn = d.checkedIn !== false;

  const walkInName = cleanStr(d.walkInName || "", 120);
  const walkInOrg = cleanStr(d.walkInOrg || "", 120);
  const walkInPhone = cleanStr(d.walkInPhone || "", 32);

  if (!eventId || (!registrationId && !rawQr && !walkInName)) {
    return errorResponse(400, "MISSING_PARAMS", "Thiếu mã sự kiện và mã đăng ký, mã QR hoặc tên khách walk-in.");
  }

  const ev = await env.DB.prepare("SELECT * FROM events WHERE id = ? LIMIT 1")
    .bind(eventId)
    .first()
    .catch(() => null);
  if (!ev) {
    return errorResponse(404, "EVENT_NOT_FOUND", "Không tìm thấy sự kiện.");
  }

  const auth = await authorizeCheckinActor(env, request, ev.id, ev.date || "");
  if (!auth.allowed) {
    return errorResponse(403, "CHECKIN_FORBIDDEN", "Bạn chưa được cấp quyền Check-in (hoặc quyền đã hết hạn) cho sự kiện này.");
  }

  if (!isReceptionEvent(ev)) {
    return errorResponse(409, "RECEPTION_CLOSED", "Sự kiện này không còn nhận khách.");
  }

  if (walkInName && !registrationId && !rawQr) {
    if (walkInName.length < 2) {
      return errorResponse(400, "VALIDATION_ERROR", "Vui lòng nhập họ tên khách tại cửa (tối thiểu 2 ký tự).");
    }
    const walkId = `reg-door-${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();
    const note = `Khách tại cửa check-in bởi ${auth.actorLabel} lúc ${nowIso.slice(11, 16)} UTC`;
    await env.DB.prepare(
      `INSERT INTO registrations
       (id, source, event_id, activity_title, full_name, phone, email, role, organization, note, status, admin_note, sync_status, member_id, created_at, updated_at)
       VALUES (?, 'event_modal', ?, ?, ?, ?, '', 'Khách tại cửa', ?, '', 'attended', ?, 'skipped', '', ?, ?)`
    )
      .bind(walkId, ev.id, ev.title, walkInName, walkInPhone || "Tại cửa", walkInOrg, note, nowIso, nowIso)
      .run();
    return jsonResponse(
      {
        ok: true,
        registrationId: walkId,
        fullName: walkInName,
        organization: walkInOrg,
        maskedPhone: maskPhoneForCheckin(walkInPhone),
        status: "attended",
        checkedIn: true,
        isFirstTime: true,
        walkInCreated: true,
      },
      201
    );
  }

  let matchedMember = null;
  let isFirstTime = false;
  let walkInCreated = false;
  let reg = null;

  if (!registrationId && rawQr) {
    const codeMatch = rawQr.toUpperCase().match(/HR-[A-Z0-9]{2,12}-[A-Z0-9]{1,8}/);
    const memberCode = codeMatch ? codeMatch[0] : rawQr.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (!memberCode) {
      return errorResponse(400, "INVALID_QR", "Không nhận diện được mã Thẻ Thành Viên (dạng HR-YYMMDD-STT).");
    }
    matchedMember = await env.DB.prepare(
      "SELECT id, name, email, phone_display, phone_norm, member_code FROM members WHERE UPPER(member_code) = ? LIMIT 1"
    )
      .bind(memberCode)
      .first()
      .catch(() => null);
    if (!matchedMember) {
      return errorResponse(404, "MEMBER_NOT_FOUND", `Không tìm thấy Thẻ Thành Viên ${memberCode}.`);
    }

    const priorRow = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM registrations WHERE member_id = ? AND status = 'attended' AND event_id != '' AND event_id != ?"
    )
      .bind(matchedMember.id, ev.id)
      .first()
      .catch(() => ({ cnt: 0 }));
    isFirstTime = Number(priorRow?.cnt || 0) === 0;

    reg = await env.DB.prepare(
      `SELECT id, full_name, status, admin_note
       FROM registrations
       WHERE event_id = ?
         AND status != 'cancelled'
         AND (member_id = ? OR (LOWER(TRIM(email)) = LOWER(?) AND ? != ''))
       LIMIT 1`
    )
      .bind(ev.id, matchedMember.id, matchedMember.email || "", matchedMember.email || "")
      .first()
      .catch(() => null);

    if (!reg && d.allowWalkIn !== false) {
      const walkId = `reg-qr-${crypto.randomUUID().slice(0, 10)}`;
      const nowIso = new Date().toISOString();
      const note = `Walk-in QR (${matchedMember.member_code}) check-in bởi ${auth.actorLabel}`;
      await env.DB.prepare(
        `INSERT INTO registrations
         (id, source, event_id, activity_title, full_name, phone, email, role, organization, note, status, admin_note, sync_status, member_id, created_at, updated_at)
         VALUES (?, 'event_modal', ?, ?, ?, ?, ?, 'Thành viên', '', '', 'attended', ?, 'skipped', ?, ?, ?)`
      )
        .bind(
          walkId,
          ev.id,
          ev.title,
          matchedMember.name || "Thành viên HolaRise",
          matchedMember.phone_display || "0000000000",
          matchedMember.email || "",
          note,
          matchedMember.id,
          nowIso,
          nowIso
        )
        .run();
      walkInCreated = true;
      return jsonResponse({
        ok: true,
        registrationId: walkId,
        fullName: matchedMember.name || "Thành viên HolaRise",
        memberCode: matchedMember.member_code,
        maskedPhone: maskPhoneForCheckin(matchedMember.phone_display || ""),
        status: "attended",
        checkedIn: true,
        isFirstTime,
        walkInCreated: true,
      });
    }
    if (!reg) {
      return errorResponse(404, "REG_NOT_FOUND", `${matchedMember.name} (${memberCode}) chưa có trong danh sách đăng ký buổi này.`);
    }
    registrationId = reg.id;
  }

  if (!reg) {
    reg = await env.DB.prepare(
      "SELECT id, full_name, status, admin_note FROM registrations WHERE id = ? AND event_id = ? AND status != 'cancelled' LIMIT 1"
    )
      .bind(registrationId, ev.id)
      .first()
      .catch(() => null);
  }
  if (!reg) {
    return errorResponse(404, "REG_NOT_FOUND", "Không tìm thấy bản ghi tham dự trong sự kiện này.");
  }

  const nextStatus = checkedIn ? "attended" : "contacted";
  const now = new Date().toISOString();
  const auditTag = checkedIn
    ? `${matchedMember ? "QR " : ""}Check-in bởi ${auth.actorLabel} lúc ${now.slice(11, 16)} UTC`
    : `Hoàn tác check-in bởi ${auth.actorLabel}`;
  const nextNote = reg.admin_note ? `${reg.admin_note}\n${auditTag}`.slice(-600) : auditTag;

  const result = await env.DB.prepare("UPDATE registrations SET status = ?, admin_note = ?, updated_at = ? WHERE id = ? AND event_id = ? AND status != 'cancelled'")
    .bind(nextStatus, nextNote, now, reg.id, ev.id)
    .run();
  if (result.meta?.changes !== 1) {
    return errorResponse(409, "REG_CHANGED", "Đơn đã thay đổi. Vui lòng tải lại danh sách khách.");
  }

  return jsonResponse({
    ok: true,
    registrationId: reg.id,
    fullName: reg.full_name || matchedMember?.name || "",
    memberCode: matchedMember?.member_code || "",
    status: nextStatus,
    checkedIn: nextStatus === "attended",
    isFirstTime,
    walkInCreated,
  });
}
