/**
 * Event-Scoped Crew Shifts, Run-of-Show Brief & Quick CTV Creation API
 * Route: /api/admin/events/:id/crew
 */

import {
  buildEventAudienceProfile,
  buildZaloRosterSummary,
  CREW_ROLE_TEMPLATES,
  DEFAULT_BRIEF_TEMPLATE,
  ensureEventCrewSchema,
  normalizeChecklist,
  serializeBriefRow,
  serializeCrewRow,
  syncMemberCapabilitiesFromCrew,
} from "../../../../_lib/event-crew.js";
import { notifyCrewAssigned } from "../../../../_lib/manager-notify.js";
import { ensureManagerSchema, logAudit } from "../../../../_lib/rbac.js";
import { serializeEventRow } from "../../../../_lib/render.js";
import {
  ensureMemberSchema,
  errorResponse,
  generateSequentialMemberCode,
  hashPassword,
  jsonResponse,
  readJsonBody,
  requireAdmin,
} from "../../../../_lib/security.js";
import { cleanStr, isValidEmail, normalizePhone } from "../../../../_lib/validation.js";

const VALID_CREW_STATUSES = new Set(["assigned", "checked_in", "done"]);

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { permission: "events.read" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await Promise.all([ensureEventCrewSchema(db), ensureMemberSchema(db), ensureManagerSchema(db)]);

  const eventId = cleanStr(context.params?.id, 120);
  const evRow = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first();
  if (!evRow) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy sự kiện.");
  }
  const ev = serializeEventRow(evRow);

  const [briefRow, crewRes, audienceProfile, staffRes, membersRes] = await Promise.all([
    db.prepare("SELECT * FROM event_briefs WHERE event_id = ?").bind(ev.id).first().catch(() => null),
    db
      .prepare(
        `SELECT * FROM event_crew_assignments
         WHERE event_id = ?
         ORDER BY CASE WHEN call_time = '' THEN 1 ELSE 0 END ASC, call_time ASC, created_at ASC
         LIMIT 120`
      )
      .bind(ev.id)
      .all()
      .catch(() => ({ results: [] })),
    buildEventAudienceProfile(db, ev.id, ev.title),
    db
      .prepare("SELECT id, name, email, role, department FROM admin_users WHERE is_active = 1 ORDER BY name ASC LIMIT 80")
      .all()
      .catch(() =>
        db
          .prepare("SELECT id, name, email, role FROM admin_users WHERE is_active = 1 ORDER BY name ASC LIMIT 80")
          .all()
          .catch(() => ({ results: [] }))
      ),
    db
      .prepare("SELECT id, member_code, name, phone_display, email, organization FROM members WHERE is_active = 1 ORDER BY created_at DESC LIMIT 200")
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const brief = serializeBriefRow(briefRow, ev.id);
  const crew = (crewRes.results || []).map(serializeCrewRow);
  const origin = new URL(context.request.url).origin || "https://holarise.org";

  return jsonResponse({
    ok: true,
    event: ev,
    brief,
    defaultBriefTemplate: DEFAULT_BRIEF_TEMPLATE,
    templates: CREW_ROLE_TEMPLATES,
    crew,
    audienceProfile,
    zaloRosterText: buildZaloRosterSummary({ event: ev, brief, crew, origin }),
    assignees: {
      members: (membersRes.results || []).map((m) => ({
        id: m.id,
        memberCode: m.member_code || "",
        name: m.name || "",
        phoneDisplay: m.phone_display || "",
        email: m.email || "",
        organization: m.organization || "",
      })),
      staff: (staffRes.results || []).map((s) => ({
        id: s.id,
        name: s.name || "",
        email: s.email || "",
        role: s.role || "",
        department: s.department || "",
      })),
    },
  });
}

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, { permission: "events.write" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await Promise.all([ensureEventCrewSchema(db), ensureMemberSchema(db)]);

  const eventId = cleanStr(context.params?.id, 120);
  const evRow = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first();
  if (!evRow) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy sự kiện.");
  }
  const ev = serializeEventRow(evRow);

  const parsed = await readJsonBody(context.request, 48 * 1024);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data || {};
  const action = cleanStr(d.action, 40) || "assign";
  const now = new Date().toISOString();

  // 1. SAVE EVENT RUN-OF-SHOW BRIEF (visible to MC, Coordinator & all assigned crew)
  if (action === "save_brief") {
    const programOutline = cleanStr(d.programOutline ?? d.program_outline, 6000);
    const speakerNotes = cleanStr(d.speakerNotes ?? d.speaker_notes, 3000);
    const meetingPoint = cleanStr(d.meetingPoint ?? d.meeting_point, 600);
    const updatedBy = cleanStr(auth.user?.name || auth.user?.email, 120);

    await db
      .prepare(
        `INSERT INTO event_briefs (event_id, program_outline, speaker_notes, meeting_point, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(event_id) DO UPDATE SET
           program_outline = excluded.program_outline,
           speaker_notes = excluded.speaker_notes,
           meeting_point = excluded.meeting_point,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(ev.id, programOutline, speakerNotes, meetingPoint, updatedBy, now)
      .run();

    await logAudit(db, auth.user, {
      action: "event.brief_update",
      targetType: "event",
      targetId: ev.id,
      summary: `Cập nhật Kịch bản & Nội dung vận hành cho "${ev.title}"`,
    });

    const saved = await db.prepare("SELECT * FROM event_briefs WHERE event_id = ?").bind(ev.id).first();
    return jsonResponse({ ok: true, action, brief: serializeBriefRow(saved, ev.id) });
  }

  // 2. QUICK-CREATE CTV MEMBER ACCOUNT RIGHT INSIDE THE ROSTER MODAL
  if (action === "quick_create_member") {
    const name = cleanStr(d.name, 120);
    const rawPhone = cleanStr(d.phone, 40);
    const rawEmail = cleanStr(d.email, 160).toLowerCase();
    const organization = cleanStr(d.organization, 120);
    const customPassword = String(d.password || "").trim();

    if (name.length < 2) {
      return errorResponse(400, "VALIDATION_ERROR", "Vui lòng nhập họ tên CTV (tối thiểu 2 ký tự).");
    }
    const phoneParsed = rawPhone ? normalizePhone(rawPhone) : null;
    const phoneNorm = phoneParsed?.ok ? phoneParsed.phoneNorm : rawPhone.replace(/\D/g, "");
    if (!phoneNorm && !rawEmail) {
      return errorResponse(400, "VALIDATION_ERROR", "Vui lòng nhập SĐT hoặc Email để CTV đăng nhập /tham-gia/.");
    }
    if (rawEmail && !isValidEmail(rawEmail)) {
      return errorResponse(400, "VALIDATION_ERROR", "Email không hợp lệ.");
    }
    if (customPassword && customPassword.length < 6) {
      return errorResponse(400, "VALIDATION_ERROR", "Mật khẩu tạm cần tối thiểu 6 ký tự.");
    }

    if (phoneNorm) {
      const dup = await db.prepare("SELECT id, member_code, name FROM members WHERE phone_norm = ?").bind(phoneNorm).first();
      if (dup) {
        return jsonResponse({
          ok: true,
          action,
          existing: true,
          member: { id: dup.id, memberCode: dup.member_code, name: dup.name, phoneDisplay: rawPhone },
          message: `CTV này đã có thẻ ${dup.member_code} (${dup.name}) — đã tự chọn sẵn.`,
        });
      }
    }
    if (rawEmail) {
      const dup = await db.prepare("SELECT id, member_code, name FROM members WHERE email = ?").bind(rawEmail).first();
      if (dup) {
        return jsonResponse({
          ok: true,
          action,
          existing: true,
          member: { id: dup.id, memberCode: dup.member_code, name: dup.name, email: rawEmail },
          message: `Email này đã có thẻ ${dup.member_code} (${dup.name}) — đã tự chọn sẵn.`,
        });
      }
    }

    const tempPassword = customPassword || `Hola${Math.floor(1000 + Math.random() * 9000)}`;
    const { hash, salt } = await hashPassword(tempPassword);
    const memberId = `mbr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const nowDate = new Date();
    let memberCode = "";
    let inserted = false;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      memberCode = await generateSequentialMemberCode(db, nowDate, attempt);
      try {
        await db
          .prepare(
            `INSERT INTO members
             (id, member_code, email, phone_norm, phone_display, name, organization, pillar_choice,
              avatar_url, avatar_media_key, bio, password_hash, password_salt, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'holaheart', '', '', '', ?, ?, 1, ?, ?)`
          )
          .bind(
            memberId,
            memberCode,
            rawEmail || null,
            phoneNorm || null,
            rawPhone,
            name,
            organization,
            hash,
            salt,
            now,
            now
          )
          .run();
        inserted = true;
        break;
      } catch (err) {
        if (!String(err?.message || "").includes("member_code")) throw err;
      }
    }
    if (!inserted) {
      return errorResponse(500, "CODE_GENERATION_FAILED", "Không tạo được mã thành viên lúc này.");
    }

    await logAudit(db, auth.user, {
      action: "member.quick_create_ctv",
      targetType: "member",
      targetId: memberId,
      summary: `Tạo nhanh tài khoản CTV ${name} (${memberCode}) trong sự kiện "${ev.title}"`,
    });

    return jsonResponse(
      {
        ok: true,
        action,
        existing: false,
        member: {
          id: memberId,
          memberCode,
          name,
          phoneDisplay: rawPhone,
          email: rawEmail,
          organization,
        },
        tempPassword,
        loginIdentifier: rawPhone || rawEmail,
      },
      201
    );
  }

  // 3. ASSIGN ONE OR MULTIPLE CTVs TO A ROLE / SHIFT IN THIS EVENT (WITH OPTIONAL TEAM LEAD)
  if (action === "assign") {
    const roleTemplate = cleanStr(d.roleTemplate ?? d.role_template, 32) || "custom";
    const roleTitle = cleanStr(d.roleTitle ?? d.role_title, 120);
    const callTime = cleanStr(d.callTime ?? d.call_time, 40);
    const endTime = cleanStr(d.endTime ?? d.end_time, 40);
    const note = cleanStr(d.note, 600);
    const checklist = normalizeChecklist(d.checklist ?? d.checklistText ?? []);
    const canCheckin = Boolean(d.canCheckin ?? d.can_checkin) ? 1 : 0;
    const canCompanion = Boolean(d.canCompanion ?? d.can_companion) ? 1 : 0;
    const canOverview = Boolean(d.canOverview ?? d.can_overview) ? 1 : 0;
    const canMedia = Boolean(d.canMedia ?? d.can_media) ? 1 : 0;

    if (roleTitle.length < 2) {
      return errorResponse(400, "MISSING_ROLE_TITLE", "Vui lòng nhập tên vị trí / ban trực (ví dụ: Ban Lễ tân, MC...).");
    }

    // Normalize single assignee or batch array `assignees: [{ type, id, isLead }]`
    const rawTargets =
      Array.isArray(d.assignees) && d.assignees.length > 0
        ? d.assignees
        : [
            {
              type: cleanStr(d.assigneeType ?? d.assignee_type, 20) === "staff" ? "staff" : "member",
              id: cleanStr(d.assigneeId ?? d.assignee_id, 80),
              isLead: Boolean(d.isLead ?? d.is_lead),
            },
          ];

    const targets = [];
    const seenKeys = new Set();
    for (const raw of rawTargets.slice(0, 20)) {
      const aType = cleanStr(raw?.type ?? raw?.assigneeType, 20) === "staff" ? "staff" : "member";
      const aId = cleanStr(raw?.id ?? raw?.assigneeId, 80);
      if (!aId) continue;
      const key = `${aType}:${aId}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      targets.push({ type: aType, id: aId, isLead: Boolean(raw?.isLead ?? raw?.is_lead) ? 1 : 0 });
    }

    if (targets.length === 0) {
      return errorResponse(400, "MISSING_ASSIGNEE", "Vui lòng chọn ít nhất 1 CTV hoặc Thành viên Ban đảm nhận vai này.");
    }

    const createdItems = [];
    const recipientEmails = new Map();
    for (const tgt of targets) {
      let assigneeName = "";
      let assigneeCode = "";
      let assigneeEmail = "";
      if (tgt.type === "staff") {
        const st = await db
          .prepare("SELECT id, name, email, department FROM admin_users WHERE id = ?")
          .bind(tgt.id)
          .first();
        if (!st) {
          if (targets.length === 1) {
            return errorResponse(404, "ASSIGNEE_NOT_FOUND", "Không tìm thấy nhân sự Ban đã chọn.");
          }
          continue;
        }
        assigneeName = st.name || st.email;
        assigneeCode = st.department || "Ban";
        assigneeEmail = st.email || "";
      } else {
        const m = await db
          .prepare("SELECT id, name, email, member_code FROM members WHERE id = ? AND is_active = 1")
          .bind(tgt.id)
          .first();
        if (!m) {
          if (targets.length === 1) {
            return errorResponse(404, "ASSIGNEE_NOT_FOUND", "Không tìm thấy CTV / Thành viên đã chọn.");
          }
          continue;
        }
        assigneeName = m.name || m.member_code;
        assigneeCode = m.member_code || "";
        assigneeEmail = m.email || "";
      }

      const id = `crw-${crypto.randomUUID().slice(0, 12)}`;
      await db
        .prepare(
          `INSERT INTO event_crew_assignments
           (id, event_id, assignee_type, assignee_id, assignee_name, assignee_code,
            role_template, role_title, call_time, end_time, note, checklist_json,
            can_checkin, can_companion, can_overview, can_media, is_lead,
            consent_accepted_at, status, arrived_at, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'assigned', '', ?, ?, ?)`
        )
        .bind(
          id,
          ev.id,
          tgt.type,
          tgt.id,
          assigneeName,
          assigneeCode,
          roleTemplate,
          roleTitle,
          callTime,
          endTime,
          note,
          JSON.stringify(checklist),
          canCheckin,
          canCompanion,
          canOverview,
          canMedia,
          tgt.isLead,
          auth.user.name || auth.user.email || "admin",
          now,
          now
        )
        .run();

      if (tgt.type === "member") {
        await syncMemberCapabilitiesFromCrew(db, {
          memberId: tgt.id,
          event: ev,
          actor: auth.user,
          now,
        });
      }

      const created = await db.prepare("SELECT * FROM event_crew_assignments WHERE id = ?").bind(id).first();
      if (created) {
        const ser = serializeCrewRow(created);
        createdItems.push(ser);
        if (assigneeEmail) recipientEmails.set(ser.id, assigneeEmail);
      }
    }

    if (createdItems.length === 0) {
      return errorResponse(404, "ASSIGNEE_NOT_FOUND", "Không tìm thấy CTV hợp lệ để phân vai.");
    }

    // Best-effort email notification to each newly assigned CTV who has an email
    let emailsSent = 0;
    if (d.sendEmail !== false && recipientEmails.size > 0) {
      const [briefRow, stationRows] = await Promise.all([
        db.prepare("SELECT * FROM event_briefs WHERE event_id = ?").bind(ev.id).first().catch(() => null),
        db
          .prepare(
            "SELECT assignee_name, is_lead FROM event_crew_assignments WHERE event_id = ? AND role_title = ? ORDER BY is_lead DESC"
          )
          .bind(ev.id, roleTitle)
          .all()
          .catch(() => ({ results: [] })),
      ]);
      const briefObj = serializeBriefRow(briefRow, ev.id);
      const teammates = (stationRows.results || []).map((r) => ({
        name: r.assignee_name,
        isLead: Number(r.is_lead || 0) === 1,
      }));
      await Promise.all(
        createdItems.map(async (item) => {
          const email = recipientEmails.get(item.id);
          if (!email) return;
          const res = await notifyCrewAssigned(context.env, {
            recipientEmail: email,
            recipientName: item.assigneeName,
            event: ev,
            shift: item,
            brief: briefObj,
            teammates,
          }).catch(() => ({ ok: false }));
          if (res?.ok) emailsSent += 1;
        })
      );
    }

    await logAudit(db, auth.user, {
      action: "event.crew_assign",
      targetType: "event_crew",
      targetId: createdItems[0].id,
      summary: `Phân vai ${createdItems.map((i) => (i.isLead ? `★ ${i.assigneeName}` : i.assigneeName)).join(", ")} → "${roleTitle}" tại "${ev.title}"`,
      meta: { eventId: ev.id, count: createdItems.length, emailsSent, canCheckin, canCompanion, canOverview, canMedia },
    });

    return jsonResponse(
      { ok: true, action, item: createdItems[0], items: createdItems, count: createdItems.length, emailsSent },
      201
    );
  }

  // 4. BLAST COMPLETE ROSTER & RUN-OF-SHOW EMAIL TO ALL ASSIGNED CREW MEMBERS
  if (action === "notify_all") {
    const [briefRow, crewRes] = await Promise.all([
      db.prepare("SELECT * FROM event_briefs WHERE event_id = ?").bind(ev.id).first().catch(() => null),
      db
        .prepare("SELECT * FROM event_crew_assignments WHERE event_id = ? ORDER BY is_lead DESC, call_time ASC")
        .bind(ev.id)
        .all()
        .catch(() => ({ results: [] })),
    ]);
    const allCrew = (crewRes.results || []).map(serializeCrewRow);
    if (!allCrew.length) {
      return errorResponse(400, "NO_CREW", "Chưa có CTV nào trong đội hình sự kiện này.");
    }
    const briefObj = serializeBriefRow(briefRow, ev.id);

    // Resolve emails for all unique assignees
    const emailMap = new Map();
    for (const c of allCrew) {
      const key = `${c.assigneeType}:${c.assigneeId}`;
      if (emailMap.has(key)) continue;
      const row =
        c.assigneeType === "staff"
          ? await db.prepare("SELECT email FROM admin_users WHERE id = ?").bind(c.assigneeId).first().catch(() => null)
          : await db.prepare("SELECT email FROM members WHERE id = ?").bind(c.assigneeId).first().catch(() => null);
      emailMap.set(key, String(row?.email || "").trim().toLowerCase());
    }

    let sentCount = 0;
    let skippedNoEmail = 0;
    let failedCount = 0;
    for (const c of allCrew) {
      const email = emailMap.get(`${c.assigneeType}:${c.assigneeId}`);
      if (!email) {
        skippedNoEmail += 1;
        continue;
      }
      const teammates = allCrew
        .filter((x) =>
          c.roleTemplate && c.roleTemplate !== "custom"
            ? x.roleTemplate === c.roleTemplate
            : x.roleTitle.toLowerCase() === c.roleTitle.toLowerCase()
        )
        .map((x) => ({ name: x.assigneeName, isLead: x.isLead }));
      const res = await notifyCrewAssigned(context.env, {
        recipientEmail: email,
        recipientName: c.assigneeName,
        event: ev,
        shift: c,
        brief: briefObj,
        teammates,
      }).catch(() => ({ ok: false, status: "failed" }));
      if (res?.ok) sentCount += 1;
      else if (res?.status === "skipped") skippedNoEmail += 1;
      else failedCount += 1;
    }

    await logAudit(db, auth.user, {
      action: "event.crew_notify_all",
      targetType: "event",
      targetId: ev.id,
      summary: `Gửi thư phân vai & kịch bản cho đội CTV "${ev.title}" (${sentCount} đã gửi)`,
      meta: { sentCount, skippedNoEmail, failedCount, totalShifts: allCrew.length },
    });

    return jsonResponse({
      ok: true,
      action,
      sentCount,
      skippedNoEmail,
      failedCount,
      totalShifts: allCrew.length,
      message:
        sentCount > 0
          ? `Đã gửi ${sentCount} thư phân vai & kịch bản${skippedNoEmail ? ` (${skippedNoEmail} ca chưa có email — hãy gửi qua Zalo)` : ""}.`
          : `Chưa gửi được thư tự động (${skippedNoEmail} CTV chưa có email hoặc chưa cấu hình dịch vụ gửi thư) — hãy bấm Copy bảng gửi Zalo.`,
    });
  }

  return errorResponse(400, "UNKNOWN_ACTION", "Thao tác không được hỗ trợ.");
}

export async function onRequestPatch(context) {
  const auth = await requireAdmin(context, { permission: "events.write" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await ensureEventCrewSchema(db);

  const eventId = cleanStr(context.params?.id, 120);
  const evRow = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first();
  if (!evRow) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy sự kiện.");
  }
  const ev = serializeEventRow(evRow);

  const parsed = await readJsonBody(context.request, 48 * 1024);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data || {};
  const crewId = cleanStr(d.crewId ?? d.id, 80);
  if (!crewId) {
    return errorResponse(400, "MISSING_CREW_ID", "Thiếu mã phân công ca trực.");
  }

  const existing = await db
    .prepare("SELECT * FROM event_crew_assignments WHERE id = ? AND event_id = ?")
    .bind(crewId, ev.id)
    .first();
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy phân công CTV này trong sự kiện.");
  }

  const now = new Date().toISOString();
  const roleTitle = d.roleTitle !== undefined ? cleanStr(d.roleTitle, 120) || existing.role_title : existing.role_title;
  const roleTemplate = d.roleTemplate !== undefined ? cleanStr(d.roleTemplate, 32) || existing.role_template : existing.role_template;
  const callTime = d.callTime !== undefined ? cleanStr(d.callTime, 40) : existing.call_time;
  const endTime = d.endTime !== undefined ? cleanStr(d.endTime, 40) : existing.end_time;
  const note = d.note !== undefined ? cleanStr(d.note, 600) : existing.note;
  const canCheckin = d.canCheckin !== undefined ? (Boolean(d.canCheckin) ? 1 : 0) : Number(existing.can_checkin || 0);
  const canCompanion = d.canCompanion !== undefined ? (Boolean(d.canCompanion) ? 1 : 0) : Number(existing.can_companion || 0);
  const canOverview = d.canOverview !== undefined ? (Boolean(d.canOverview) ? 1 : 0) : Number(existing.can_overview || 0);
  const canMedia = d.canMedia !== undefined ? (Boolean(d.canMedia) ? 1 : 0) : Number(existing.can_media || 0);
  const isLead = d.isLead !== undefined ? (Boolean(d.isLead) ? 1 : 0) : Number(existing.is_lead || 0);

  let checklist = normalizeChecklist(existing.checklist_json || "[]");
  if (d.checklist !== undefined || d.checklistText !== undefined) {
    checklist = normalizeChecklist(d.checklist ?? d.checklistText);
  }
  if (d.toggleItemId) {
    const targetItemId = cleanStr(d.toggleItemId, 40);
    checklist = checklist.map((item) =>
      item.id === targetItemId
        ? { ...item, done: d.done !== undefined ? Boolean(d.done) : !item.done, doneAt: d.done === false ? "" : now }
        : item
    );
  }

  let status = existing.status;
  let arrivedAt = existing.arrived_at || "";
  if (d.status !== undefined && VALID_CREW_STATUSES.has(cleanStr(d.status, 20))) {
    status = cleanStr(d.status, 20);
    if (status === "checked_in" && !arrivedAt) arrivedAt = now;
  }

  await db
    .prepare(
      `UPDATE event_crew_assignments
       SET role_template = ?, role_title = ?, call_time = ?, end_time = ?, note = ?,
           checklist_json = ?, can_checkin = ?, can_companion = ?, can_overview = ?, can_media = ?, is_lead = ?,
           status = ?, arrived_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      roleTemplate,
      roleTitle,
      callTime,
      endTime,
      note,
      JSON.stringify(checklist),
      canCheckin,
      canCompanion,
      canOverview,
      canMedia,
      isLead,
      status,
      arrivedAt,
      now,
      crewId
    )
    .run();

  if (existing.assignee_type === "member") {
    await syncMemberCapabilitiesFromCrew(db, {
      memberId: existing.assignee_id,
      event: ev,
      actor: auth.user,
      now,
    });
  }

  const updated = await db.prepare("SELECT * FROM event_crew_assignments WHERE id = ?").bind(crewId).first();
  return jsonResponse({ ok: true, item: serializeCrewRow(updated) });
}

export async function onRequestDelete(context) {
  const auth = await requireAdmin(context, { permission: "events.write" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await ensureEventCrewSchema(db);

  const eventId = cleanStr(context.params?.id, 120);
  const url = new URL(context.request.url);
  const crewId = cleanStr(url.searchParams.get("crewId"), 80);
  if (!crewId) {
    return errorResponse(400, "MISSING_CREW_ID", "Thiếu mã phân công cần gỡ.");
  }

  const existing = await db
    .prepare("SELECT * FROM event_crew_assignments WHERE id = ? AND event_id = ?")
    .bind(crewId, eventId)
    .first();
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy phân công CTV để gỡ.");
  }

  await db.prepare("DELETE FROM event_crew_assignments WHERE id = ?").bind(crewId).run();

  const evRow = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first().catch(() => null);
  if (existing.assignee_type === "member" && evRow) {
    await syncMemberCapabilitiesFromCrew(db, {
      memberId: existing.assignee_id,
      event: serializeEventRow(evRow),
      actor: auth.user,
      now: new Date().toISOString(),
    });
  }

  await logAudit(db, auth.user, {
    action: "event.crew_remove",
    targetType: "event_crew",
    targetId: crewId,
    summary: `Gỡ phân vai ${existing.assignee_name} (${existing.role_title}) khỏi sự kiện ${eventId}`,
  });

  return jsonResponse({ ok: true, id: crewId });
}
