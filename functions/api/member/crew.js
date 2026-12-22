/**
 * Member / CTV Event Shift Brief, Checklist & Coordinator Overview API
 * Route: /api/member/crew
 *
 * Security & Nghị định 13/2023 Invariants:
 * - Every assigned CTV receives ONLY their own shift(s), the shared Event Run-of-Show brief (for MC/team),
 *   and Zero-PII live headcount (`{ total, attended, remaining }`).
 * - ONLY shifts with `canOverview = 1` (Coordinator) receive the Zero-PII Audience Profile
 *   (organization/role/first-timer breakdown) and Team Roster arrival/checklist progress.
 * - NEVER exposes attendee phone numbers, emails, or personal notes.
 */

import {
  buildEventAudienceProfile,
  ensureEventCrewSchema,
  normalizeChecklist,
  serializeBriefRow,
  serializeCrewRow,
} from "../../_lib/event-crew.js";
import { logAudit } from "../../_lib/rbac.js";
import { isReceptionEvent } from "../../_lib/registration-scope.js";
import { isEventFinished, resolveEventSlug } from "../../_lib/render.js";
import {
  errorResponse,
  getSessionMember,
  getSessionUser,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
} from "../../_lib/security.js";
import { cleanStr } from "../../_lib/validation.js";

async function resolveShiftActor(db, request) {
  const [member, staff] = await Promise.all([
    getSessionMember(db, request).catch(() => null),
    getSessionUser(db, request).catch(() => null),
  ]);
  if (!member && !staff) return null;

  const identities = [];
  const seen = new Set();
  const addId = (type, id) => {
    if (!id) return;
    const key = `${type}:${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    identities.push({ type, id });
  };

  if (member) addId("member", member.id);
  if (staff) addId("staff", staff.id);

  // Cross-link verified email between members <-> admin_users so a staff member
  // assigned as `staff` still sees their shift on `/tham-gia/#hop-thoai` (and vice versa).
  if (member && !staff && member.email) {
    const linkedStaff = await db
      .prepare("SELECT id FROM admin_users WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 1")
      .bind(member.email)
      .first()
      .catch(() => null);
    if (linkedStaff?.id) addId("staff", linkedStaff.id);
  }
  if (staff && !member && staff.email) {
    const linkedMember = await db
      .prepare("SELECT id FROM members WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 1")
      .bind(staff.email)
      .first()
      .catch(() => null);
    if (linkedMember?.id) addId("member", linkedMember.id);
  }

  const primary = member
    ? { type: "member", id: member.id, name: member.name || member.member_code, code: member.member_code || "" }
    : { type: "staff", id: staff.id, name: staff.name || staff.email, code: staff.department || "Ban" };

  return { ...primary, identities, identitySet: seen };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }

  const actor = await resolveShiftActor(env.DB, request);
  if (!actor) {
    return errorResponse(401, "MEMBER_UNAUTHORIZED", "Vui lòng đăng nhập tài khoản Thành viên Hola.");
  }

  await ensureEventCrewSchema(env.DB);

  const whereClauses = actor.identities.map(() => "(c.assignee_type = ? AND c.assignee_id = ?)").join(" OR ");
  const bindParams = actor.identities.flatMap((idn) => [idn.type, idn.id]);

  const [shiftsRes, eventsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT c.*,
              e.title AS ev_title,
              e.date AS ev_date,
              e.date_display AS ev_date_display,
              e.time AS ev_time,
              e.location AS ev_location,
              e.kind AS ev_kind,
              e.status AS ev_status,
              e.stage_override AS ev_stage_override,
              e.closure_reason AS ev_closure_reason,
              e.zalo_group_url AS ev_zalo_url,
              e.summary AS ev_summary
       FROM event_crew_assignments c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE ${whereClauses}
       ORDER BY COALESCE(e.date, '9999-12-31') DESC, c.call_time ASC, c.created_at DESC
       LIMIT 30`
    )
      .bind(...bindParams)
      .all()
      .catch(() =>
        env.DB.prepare(
          `SELECT c.*,
                  e.title AS ev_title,
                  e.date AS ev_date,
                  e.date_display AS ev_date_display,
                  e.time AS ev_time,
                  e.location AS ev_location,
                  e.kind AS ev_kind,
                  e.status AS ev_status,
                  e.zalo_group_url AS ev_zalo_url,
                  e.summary AS ev_summary
           FROM event_crew_assignments c
           LEFT JOIN events e ON e.id = c.event_id
           WHERE ${whereClauses}
           ORDER BY COALESCE(e.date, '9999-12-31') DESC, c.call_time ASC, c.created_at DESC
           LIMIT 30`
        )
          .bind(...bindParams)
          .all()
          .catch(() => ({ results: [] }))
      ),
    env.DB.prepare(
      `SELECT * FROM events
       WHERE status = 'published'
       ORDER BY CASE WHEN kind = 'upcoming' THEN 0 ELSE 1 END ASC, date ASC
       LIMIT 16`
    )
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const rows = shiftsRes.results || [];
  const allPublicEvents = eventsRes.results || [];

  // Hydrate Zero-PII timeline briefs & live headcount for public upcoming events
  const upcomingIds = allPublicEvents.filter((e) => e.kind === "upcoming").map((e) => e.id);
  const allHydrateIds = Array.from(new Set([...rows.map((r) => r.event_id).filter(Boolean), ...upcomingIds]));
  const briefMap = new Map();
  const profileMap = new Map();
  const rosterMap = new Map();

  await Promise.all(
    allHydrateIds.map(async (evId) => {
      const sampleRow = rows.find((r) => r.event_id === evId);
      const hasShift = Boolean(sampleRow);
      const [briefRow, profile, teamRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM event_briefs WHERE event_id = ?").bind(evId).first().catch(() => null),
        buildEventAudienceProfile(env.DB, evId),
        hasShift
          ? env.DB.prepare(
              `SELECT id, assignee_type, assignee_id, assignee_name, assignee_code,
                      role_template, role_title, call_time, end_time,
                      checklist_json, status, arrived_at,
                      can_checkin, can_companion, can_overview, can_media, is_lead
               FROM event_crew_assignments
               WHERE event_id = ?
               ORDER BY is_lead DESC, CASE WHEN call_time = '' THEN 1 ELSE 0 END ASC, call_time ASC, created_at ASC`
            )
              .bind(evId)
              .all()
              .catch(() => ({ results: [] }))
          : Promise.resolve({ results: [] }),
      ]);

      briefMap.set(evId, serializeBriefRow(briefRow, evId));
      profileMap.set(evId, profile);
      if (hasShift) {
        rosterMap.set(
          evId,
          (teamRes.results || []).map((t) => {
            const chk = normalizeChecklist(t.checklist_json || "[]");
            return {
              id: t.id,
              assigneeType: t.assignee_type || "member",
              assigneeId: t.assignee_id || "",
              assigneeName: t.assignee_name || "",
              assigneeCode: t.assignee_code || "",
              roleTemplate: t.role_template || "custom",
              roleTitle: t.role_title || "",
              callTime: t.call_time || "",
              endTime: t.end_time || "",
              status: t.status || "assigned",
              arrivedAt: t.arrived_at || "",
              isLead: Number(t.is_lead || 0) === 1,
              checklistDone: chk.filter((x) => x.done).length,
              checklistTotal: chk.length,
              canCheckin: Number(t.can_checkin || 0) === 1,
              canCompanion: Number(t.can_companion || 0) === 1,
              canOverview: Number(t.can_overview || 0) === 1,
              canMedia: Number(t.can_media || 0) === 1,
            };
          })
        );
      }
    })
  );

  const upcomingEvents = allPublicEvents.map((ev) => {
    const prof = profileMap.get(ev.id) || { stats: { total: 0, attended: 0, remaining: 0 } };
    const finished = isEventFinished({
      kind: ev.kind,
      date: ev.date,
      time: ev.time,
      stageOverride: ev.stage_override,
    });
    const myShiftsForEv = rows
      .filter((r) => r.event_id === ev.id)
      .map((r) => ({
        id: r.id,
        roleTitle: r.role_title || "",
        callTime: r.call_time || "",
        endTime: r.end_time || "",
        isLead: Number(r.is_lead || 0) === 1,
        status: r.status || "assigned",
      }));
    return {
      id: ev.id,
      slug: resolveEventSlug(ev),
      title: ev.title || ev.id,
      date: ev.date || "",
      dateDisplay: ev.date_display || "",
      time: ev.time || "",
      location: ev.location || "",
      kind: finished ? "past" : "upcoming",
      isFinished: finished,
      summary: ev.summary || "",
      zaloGroupUrl: ev.zalo_group_url || "",
      seatCapacity: Number(ev.seat_capacity || 0),
      externalBooked: Number(ev.external_booked || 0),
      headcount: prof.stats,
      brief: briefMap.get(ev.id) || serializeBriefRow(null, ev.id),
      myShifts: myShiftsForEv,
    };
  });

  if (!rows.length) {
    return jsonResponse({ ok: true, items: [], activeCount: 0, upcomingEvents });
  }

  const items = rows.map((row) => {
    const base = serializeCrewRow(row);
    const profile = profileMap.get(row.event_id) || { stats: { total: 0, attended: 0, remaining: 0 } };
    const fullRoster = rosterMap.get(row.event_id) || [];
    const evSlug = resolveEventSlug({ id: row.event_id });
    const shiftEvent = {
      kind: row.ev_kind, date: row.ev_date, time: row.ev_time, status: row.ev_status,
      stageOverride: row.ev_stage_override, closureReason: row.ev_closure_reason,
    };
    const eventFinished = isEventFinished(shiftEvent);

    // Teammates in the SAME station/ban (Zero-PII: Name, Code, Lead badge, Arrival & Checklist progress)
    const teammates = fullRoster
      .filter((t) =>
        base.roleTemplate && base.roleTemplate !== "custom"
          ? t.roleTemplate === base.roleTemplate
          : t.roleTitle.toLowerCase() === base.roleTitle.toLowerCase()
      )
      .map((t) => ({
        id: t.id,
        name: t.assigneeName,
        code: t.assigneeCode,
        isLead: t.isLead,
        isSelf: actor.identitySet.has(`${t.assigneeType}:${t.assigneeId}`),
        callTime: t.callTime,
        status: t.status,
        arrivedAt: t.arrivedAt,
        checklistDone: t.checklistDone,
        checklistTotal: t.checklistTotal,
      }));

    // Event coordinators (so any ban knows who is running the floor)
    const coordinators = fullRoster
      .filter((t) => t.canOverview || t.roleTemplate === "coordinator")
      .map((t) => ({
        name: t.assigneeName,
        roleTitle: t.roleTitle,
        isLead: t.isLead,
        status: t.status,
      }));

    const out = {
      ...base,
      canCheckin: base.canCheckin && isReceptionEvent(shiftEvent),
      eventFinished,
      event: {
        id: row.event_id,
        slug: evSlug,
        title: row.ev_title || row.event_id,
        date: row.ev_date || "",
        dateDisplay: row.ev_date_display || "",
        time: row.ev_time || "",
        location: row.ev_location || "",
        kind: eventFinished ? "past" : "upcoming",
        isFinished: eventFinished,
        zaloGroupUrl: row.ev_zalo_url || "",
        summary: row.ev_summary || "",
      },
      brief: briefMap.get(row.event_id) || serializeBriefRow(null, row.event_id),
      headcount: profile.stats,
      teammates,
      coordinators,
    };
    if (base.canOverview) {
      out.audienceProfile = profile;
      out.teamRoster = fullRoster.map((t) => ({
        id: t.id,
        assigneeName: t.assigneeName,
        assigneeCode: t.assigneeCode,
        roleTitle: t.roleTitle,
        callTime: t.callTime,
        endTime: t.endTime,
        isLead: t.isLead,
        status: t.status,
        arrivedAt: t.arrivedAt,
        checklistDone: t.checklistDone,
        checklistTotal: t.checklistTotal,
        canCheckin: t.canCheckin,
        canCompanion: t.canCompanion,
        canOverview: t.canOverview,
        canMedia: t.canMedia,
      }));
    }
    return out;
  });

  // Sort active shifts first (nearest event first), finished shifts after (most recent first)
  items.sort((a, b) => {
    const aFin = a.eventFinished ? 1 : 0;
    const bFin = b.eventFinished ? 1 : 0;
    if (aFin !== bFin) return aFin - bFin;
    const aDate = String(a.event?.date || "9999-12-31");
    const bDate = String(b.event?.date || "9999-12-31");
    if (aDate !== bDate) return aFin ? bDate.localeCompare(aDate) : aDate.localeCompare(bDate);
    return String(a.callTime || "").localeCompare(String(b.callTime || ""));
  });

  const activeCount = items.filter((it) => !it.eventFinished).length;
  return jsonResponse({ ok: true, items, activeCount, upcomingEvents });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn yêu cầu không hợp lệ.");
  }

  const actor = await resolveShiftActor(env.DB, request);
  if (!actor) {
    return errorResponse(401, "MEMBER_UNAUTHORIZED", "Vui lòng đăng nhập tài khoản Thành viên Hola.");
  }

  await ensureEventCrewSchema(env.DB);
  const parsed = await readJsonBody(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data || {};
  const crewId = cleanStr(d.crewId ?? d.id, 80);
  const action = cleanStr(d.action, 32).toLowerCase();

  if (!crewId) {
    return errorResponse(400, "MISSING_CREW_ID", "Thiếu mã ca trực.");
  }

  const existing = await env.DB.prepare("SELECT * FROM event_crew_assignments WHERE id = ?")
    .bind(crewId)
    .first();
  if (!existing || !actor.identitySet.has(`${existing.assignee_type}:${existing.assignee_id}`)) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy ca trực được phân công cho bạn.");
  }

  const now = new Date().toISOString();

  if (action === "check_in_shift") {
    const arrivedAt = existing.arrived_at || now;
    const nextStatus = existing.status === "done" ? "done" : "checked_in";
    await env.DB.prepare(
      "UPDATE event_crew_assignments SET status = ?, arrived_at = ?, updated_at = ? WHERE id = ?"
    )
      .bind(nextStatus, arrivedAt, now, crewId)
      .run();

    await logAudit(
      env.DB,
      { id: actor.id, email: actor.code, name: actor.name, role: actor.type === "staff" ? "staff" : "ctv_member" },
      {
        action: "crew.arrived",
        targetType: "event_crew",
        targetId: crewId,
        summary: `${actor.name} điểm danh có mặt ca "${existing.role_title}"`,
      }
    );

    const updated = await env.DB.prepare("SELECT * FROM event_crew_assignments WHERE id = ?").bind(crewId).first();
    return jsonResponse({ ok: true, action, item: serializeCrewRow(updated) });
  }

  if (action === "accept_consent") {
    if (d.consentAccepted !== true) {
      return errorResponse(
        400,
        "CONSENT_REQUIRED",
        "Vui lòng đánh dấu đồng ý cam kết bảo mật dữ liệu người tham dự theo Nghị định 13/2023."
      );
    }
    await env.DB.prepare(
      "UPDATE event_crew_assignments SET consent_accepted_at = ?, updated_at = ? WHERE id = ?"
    )
      .bind(now, now, crewId)
      .run();

    const updated = await env.DB.prepare("SELECT * FROM event_crew_assignments WHERE id = ?").bind(crewId).first();
    return jsonResponse({ ok: true, action, item: serializeCrewRow(updated) });
  }

  if (action === "toggle_item") {
    const itemId = cleanStr(d.itemId, 40);
    if (!itemId) {
      return errorResponse(400, "MISSING_ITEM_ID", "Thiếu mã đầu việc cần cập nhật.");
    }
    const checklist = normalizeChecklist(existing.checklist_json || "[]");
    let matched = false;
    const nextList = checklist.map((it) => {
      if (it.id !== itemId) return it;
      matched = true;
      const nextDone = d.done !== undefined ? Boolean(d.done) : !it.done;
      return { ...it, done: nextDone, doneAt: nextDone ? now : "" };
    });
    if (!matched) {
      return errorResponse(404, "ITEM_NOT_FOUND", "Không tìm thấy mục công việc này trong checklist.");
    }
    const allDone = nextList.length > 0 && nextList.every((it) => it.done);
    const nextStatus = allDone ? "done" : existing.arrived_at ? "checked_in" : "assigned";

    await env.DB.prepare(
      "UPDATE event_crew_assignments SET checklist_json = ?, status = ?, updated_at = ? WHERE id = ?"
    )
      .bind(JSON.stringify(nextList), nextStatus, now, crewId)
      .run();

    const updated = await env.DB.prepare("SELECT * FROM event_crew_assignments WHERE id = ?").bind(crewId).first();
    return jsonResponse({ ok: true, action, item: serializeCrewRow(updated) });
  }

  return errorResponse(400, "UNKNOWN_ACTION", "Thao tác không được hỗ trợ.");
}
