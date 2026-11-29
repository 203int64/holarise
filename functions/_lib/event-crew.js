/**
 * Single Source of Truth for Event-Scoped Crew Shifts, Run-of-Show Briefs,
 * Audience Profile Aggregation (Zero-PII), Capability Auto-Sync & Zalo Roster Builder.
 *
 * Architecture (2-Layer Separation):
 * - Layer 1 (Soft): Free-form station title, call/end times, checklist items & event Run-of-Show brief.
 * - Layer 2 (Hard): 4 explicit security switches (`canCheckin`, `canCompanion`, `canOverview`, `canMedia`)
 *   enforcing Nghị định 13/2023 data minimization and NGO Safeguarding invariants.
 */

import {
  computeDefaultExpiry,
  ensureChatAndCapabilitySchema,
  syncLegacyMediaGrantState,
} from "./capabilities.js";
import { resolveEventSlug } from "./render.js";
import { cleanStr } from "./validation.js";

export const CREW_ROLE_TEMPLATES = [
  {
    code: "checkin",
    title: "Ban Lễ tân & Đón khách",
    callTime: "18:30",
    endTime: "21:45",
    canCheckin: true,
    canCompanion: true,
    canOverview: false,
    canMedia: false,
    summary: "Giữ bàn đón tiếp, điểm danh 1 chạm hoặc quét QR, ghi nhận walk-in và đón người đi một mình vào chỗ.",
    checklist: [
      "18:30 · Chuẩn bị bàn lễ tân, bảng chỉ dẫn và mở sẵn danh sách Check-in trên điện thoại",
      "18:45 · Đón khách đến sớm, điểm danh / quét QR (chú ý đón bạn đi một mình)",
      "19:10 · Ghi nhận khách walk-in tại cửa và báo tổng sĩ số thực tế cho Điều phối & MC",
      "21:35 · Chốt lại sĩ số cuối buổi để hệ thống mở khóa album ảnh cho người tham dự",
    ],
  },
  {
    code: "mc",
    title: "MC / Dẫn chương trình",
    callTime: "18:45",
    endTime: "21:35",
    canCheckin: false,
    canCompanion: false,
    canOverview: false,
    canMedia: false,
    summary: "Nắm trọn mạch nội dung & kịch bản buổi gặp, test mic/âm thanh, giữ nhịp thời gian và nguyên tắc lắng nghe đồng đẳng.",
    checklist: [
      "18:45 · Có mặt test mic, nhạc nền và rà lại mốc giờ kịch bản với Điều phối & Diễn giả",
      "19:15 · Mở vòng tròn ấm áp, nêu rõ nguyên tắc tôn trọng riêng tư và không ép phát biểu",
      "20:30 · Chuyển mạch sang góc tĩnh lặng / hoạt động trọng tâm đúng nhịp cảm xúc",
      "21:25 · Khép buổi đúng giờ, cảm ơn không gian đồng hành và mời khách viết Lưu bút",
    ],
  },
  {
    code: "coordinator",
    title: "Điều phối hiện trường (Trưởng ca)",
    callTime: "18:30",
    endTime: "22:00",
    canCheckin: true,
    canCompanion: false,
    canOverview: true,
    canMedia: false,
    summary: "Nắm tổng quan đối tượng tham dự hôm nay, tiến độ checklist toàn đội, sĩ số check-in realtime và xử lý phát sinh.",
    checklist: [
      "18:30 · Brief nhanh 5 phút toàn đội CTV: chốt tín hiệu tay, vị trí đứng và kịch bản dự phòng",
      "19:05 · Kiểm tra chân dung khách & sĩ số check-in cùng Ban Lễ tân để chốt giờ khai mạc",
      "Trong buổi · Theo dõi tiến độ các ban, điều động hỗ trợ khi có khách đến muộn hoặc phát sinh",
      "21:45 · Rà soát thu dọn, đối soát hiện vật đồng hành và xác nhận đội ngũ ra về an toàn",
    ],
  },
  {
    code: "logistics",
    title: "Ban Hậu cần & Dẫn đường",
    callTime: "18:15",
    endTime: "22:00",
    canCheckin: false,
    canCompanion: false,
    canOverview: false,
    canMedia: false,
    summary: "Setup không gian, ghế vòng tròn, giấy bút, đứng đón đầu ngõ/ghép xe và trả lại không gian sạch đẹp sau buổi (Zero PII).",
    checklist: [
      "18:15 · Có mặt xếp ghế vòng tròn, chỉnh ánh sáng ấm và kiểm tra lối đi an toàn",
      "18:35 · Bày giấy bút, đạo cụ buổi gặp và thống nhất quy trình đồ uống với chủ quán",
      "18:45 · Cắt cử người đứng mốc đầu ngõ / hỗ trợ ghép xe & hướng dẫn chỗ để xe gọn gàng",
      "21:45 · Thu gom vật dụng, bàn giao nguyên trạng không gian sạch đẹp",
    ],
  },
  {
    code: "media",
    title: "Ban Truyền thông & Hình ảnh",
    callTime: "18:45",
    endTime: "Sau buổi +24h",
    canCheckin: false,
    canCompanion: false,
    canOverview: false,
    canMedia: true,
    summary: "Ghi tư liệu ảnh/video tuân thủ Safeguarding NGO, đẩy ảnh lên /media/ chờ duyệt và mời cảm nhận cho bài Hành trình.",
    checklist: [
      "18:45 · Kiểm tra ánh sáng, tắt âm chụp/flash để không làm gián đoạn vòng tròn chia sẻ",
      "Trong buổi · Chụp đủ 4 nhóm khung hình (không gian, lắng nghe, chi tiết viết tay, ảnh cuối buổi)",
      "Bắt buộc Safeguarding · KHÔNG chụp cận mặt người đang khóc/xúc động mạnh hoặc trẻ vị thành niên chưa xin phép",
      "Trong 24h · Tải 15–25 ảnh chọn lọc lên Kho /media/ chờ duyệt và gửi link Drive gốc",
    ],
  },
];

export const DEFAULT_BRIEF_TEMPLATE = {
  programOutline: [
    "18:15 – 18:45 · Hậu cần setup không gian, Lễ tân mở bàn đón khách, Dẫn đường trực đầu ngõ",
    "18:45 – 19:15 · Đón khách, check-in, hướng dẫn đồ uống & kết nối các bạn đi một mình",
    "19:15 – 19:30 · MC mở vòng tròn, giới thiệu tinh thần lắng nghe đồng đẳng (không ép phát biểu)",
    "19:30 – 20:35 · Phần chia sẻ chính & đối thoại vòng tròn",
    "20:35 – 21:10 · Góc tĩnh lặng viết lời tri ân / hoạt động lắng đọng",
    "21:10 – 21:30 · Tổng kết, chụp ảnh kỷ niệm chung, mời viết Lưu bút & vào Nhóm Zalo nhận ảnh",
  ].join("\n"),
  speakerNotes:
    "Không gian chia sẻ đồng đẳng — tôn trọng quyền im lặng, không giảng đạo, không chẩn đoán tâm lý. Chủ động đón người đi một mình ngay từ cửa.",
  meetingPoint: "Tập trung trước giờ G theo ca trực tại địa điểm sự kiện; có mặt sớm để brief nhanh cùng Điều phối.",
};

const ensuredCrewDbs = new WeakSet();

export async function ensureEventCrewSchema(db) {
  if (!db || ensuredCrewDbs.has(db)) return;
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS event_briefs (
          event_id TEXT PRIMARY KEY,
          program_outline TEXT NOT NULL DEFAULT '',
          speaker_notes TEXT NOT NULL DEFAULT '',
          meeting_point TEXT NOT NULL DEFAULT '',
          updated_by TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )`
      )
      .run()
      .catch(() => {});

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS event_crew_assignments (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          assignee_type TEXT NOT NULL DEFAULT 'member' CHECK(assignee_type IN ('member', 'staff')),
          assignee_id TEXT NOT NULL,
          assignee_name TEXT NOT NULL DEFAULT '',
          assignee_code TEXT NOT NULL DEFAULT '',
          role_template TEXT NOT NULL DEFAULT 'custom',
          role_title TEXT NOT NULL,
          call_time TEXT NOT NULL DEFAULT '',
          end_time TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          checklist_json TEXT NOT NULL DEFAULT '[]',
          can_checkin INTEGER NOT NULL DEFAULT 0,
          can_companion INTEGER NOT NULL DEFAULT 0,
          can_overview INTEGER NOT NULL DEFAULT 0,
          can_media INTEGER NOT NULL DEFAULT 0,
          is_lead INTEGER NOT NULL DEFAULT 0,
          consent_accepted_at TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned', 'checked_in', 'done')),
          arrived_at TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      )
      .run()
      .catch(() => {});

    await db
      .prepare(
        "CREATE INDEX IF NOT EXISTS idx_event_crew_event ON event_crew_assignments(event_id, call_time ASC, created_at ASC)"
      )
      .run()
      .catch(() => {});
    await db
      .prepare(
        "CREATE INDEX IF NOT EXISTS idx_event_crew_assignee ON event_crew_assignments(assignee_type, assignee_id, created_at DESC)"
      )
      .run()
      .catch(() => {});

    // Self-heal is_lead column for databases created before is_lead was added
    const crewCols = await db.prepare("PRAGMA table_info(event_crew_assignments)").all().catch(() => ({ results: [] }));
    const colSet = new Set((crewCols.results || []).map((c) => c.name));
    if (colSet.size > 0 && !colSet.has("is_lead")) {
      await db
        .prepare("ALTER TABLE event_crew_assignments ADD COLUMN is_lead INTEGER NOT NULL DEFAULT 0")
        .run()
        .catch(() => {});
    }
  } catch {
    // Non-fatal on minimal DB mocks
  }
  ensuredCrewDbs.add(db);
}

export function normalizeChecklist(rawInput) {
  let list = [];
  if (Array.isArray(rawInput)) {
    list = rawInput;
  } else if (typeof rawInput === "string") {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = trimmed.split(/\r?\n/);
      }
    } else if (trimmed) {
      list = trimmed.split(/\r?\n/);
    }
  }

  const out = [];
  for (let i = 0; i < list.length && out.length < 20; i += 1) {
    const item = list[i];
    if (typeof item === "string") {
      const text = cleanStr(item.replace(/^[-*•\d.)\s]+/, ""), 240);
      if (!text) continue;
      out.push({ id: `chk-${i + 1}`, text, done: false, doneAt: "" });
    } else if (item && typeof item === "object") {
      const text = cleanStr(item.text || item.title || "", 240);
      if (!text) continue;
      out.push({
        id: cleanStr(item.id, 40) || `chk-${i + 1}`,
        text,
        done: Boolean(item.done),
        doneAt: cleanStr(item.doneAt, 40),
      });
    }
  }
  return out;
}

export function serializeCrewRow(row) {
  if (!row) return null;
  const checklist = normalizeChecklist(row.checklist_json || "[]");
  const doneCount = checklist.filter((i) => i.done).length;
  return {
    id: row.id,
    eventId: row.event_id || "",
    assigneeType: row.assignee_type || "member",
    assigneeId: row.assignee_id || "",
    assigneeName: row.assignee_name || "",
    assigneeCode: row.assignee_code || "",
    roleTemplate: row.role_template || "custom",
    roleTitle: row.role_title || "",
    callTime: row.call_time || "",
    endTime: row.end_time || "",
    note: row.note || "",
    checklist,
    checklistDone: doneCount,
    checklistTotal: checklist.length,
    canCheckin: Number(row.can_checkin || 0) === 1,
    canCompanion: Number(row.can_companion || 0) === 1,
    canOverview: Number(row.can_overview || 0) === 1,
    canMedia: Number(row.can_media || 0) === 1,
    isLead: Number(row.is_lead || 0) === 1,
    consentAcceptedAt: row.consent_accepted_at || "",
    status: row.status || "assigned",
    arrivedAt: row.arrived_at || "",
    createdBy: row.created_by || "",
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || "",
  };
}

export function serializeBriefRow(row, eventId = "") {
  return {
    eventId: row?.event_id || eventId,
    programOutline: row?.program_outline || "",
    speakerNotes: row?.speaker_notes || "",
    meetingPoint: row?.meeting_point || "",
    updatedBy: row?.updated_by || "",
    updatedAt: row?.updated_at || "",
  };
}

/**
 * Zero-PII Audience Profile for Coordinators & Event Command Center.
 * Aggregates attendee counts, top organizations, roles, and first-timer estimate
 * WITHOUT exposing any personal names, phone numbers, emails, or private notes.
 */
export async function buildEventAudienceProfile(db, eventId, eventTitle = "") {
  const empty = {
    stats: { total: 0, attended: 0, remaining: 0, newCount: 0, contactedCount: 0 },
    firstTimersCount: 0,
    returningCount: 0,
    withNotesCount: 0,
    byOrganization: [],
    byRole: [],
  };
  if (!db || !eventId) return empty;

  const regsRes = await db
    .prepare(
      `SELECT id, member_id, organization, role, note, status
       FROM registrations
       WHERE (event_id = ? OR (? != '' AND activity_title = ?))
         AND status != 'cancelled'
       LIMIT 400`
    )
    .bind(eventId, eventTitle, eventTitle)
    .all()
    .catch(() => ({ results: [] }));

  const rows = regsRes.results || [];
  if (!rows.length) return empty;

  const stats = { total: rows.length, attended: 0, remaining: 0, newCount: 0, contactedCount: 0 };
  const orgMap = new Map();
  const roleMap = new Map();
  let withNotesCount = 0;

  const memberIds = new Set();
  for (const r of rows) {
    if (r.status === "attended") stats.attended += 1;
    else if (r.status === "new") stats.newCount += 1;
    else if (r.status === "contacted") stats.contactedCount += 1;

    if (String(r.note || "").trim()) withNotesCount += 1;
    if (r.member_id) memberIds.add(String(r.member_id));

    const orgLabel = cleanStr(r.organization, 80) || "Chưa ghi trường / đơn vị";
    orgMap.set(orgLabel, (orgMap.get(orgLabel) || 0) + 1);

    const rawRole = cleanStr(r.role, 60);
    const roleLabel = rawRole ? rawRole.replace(/\s*\(HR-[A-Z0-9-]+\)/i, "").trim() || "Thành viên" : "Người tham dự";
    roleMap.set(roleLabel, (roleMap.get(roleLabel) || 0) + 1);
  }
  stats.remaining = Math.max(0, stats.total - stats.attended);

  let returningCount = 0;
  if (memberIds.size > 0) {
    const priorRes = await db
      .prepare(
        `SELECT DISTINCT member_id
         FROM registrations
         WHERE member_id != '' AND status = 'attended' AND event_id != ?
         LIMIT 500`
      )
      .bind(eventId)
      .all()
      .catch(() => ({ results: [] }));
    const priorSet = new Set((priorRes.results || []).map((r) => String(r.member_id)));
    for (const r of rows) {
      if (r.member_id && priorSet.has(String(r.member_id))) returningCount += 1;
    }
  }
  const firstTimersCount = Math.max(0, stats.total - returningCount);

  const toSortedList = (map, max = 8) =>
    Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "vi"))
      .slice(0, max);

  return {
    stats,
    firstTimersCount,
    returningCount,
    withNotesCount,
    byOrganization: toSortedList(orgMap, 8),
    byRole: toSortedList(roleMap, 6),
  };
}

/**
 * Check if an event crew assignment is still valid (not expired > 24h after event date).
 */
export function isCrewShiftActiveForCheckin(crewRow, eventDate = "", nowIso = new Date().toISOString()) {
  if (!crewRow || Number(crewRow.can_checkin || 0) !== 1) return false;
  const expiry = computeDefaultExpiry({ capability: "event.checkin", eventDate });
  if (expiry && expiry <= nowIso) return false;
  return true;
}

/**
 * Syncs event-scoped `member_capabilities` (`event.checkin`, `event.companion`, `media.portal`)
 * whenever an Admin/Event Ops assigns, updates, or removes a Member's shift.
 * Ensures `/tham-gia/` check-in, public invitation Companions, and `/media/` stay 100% consistent.
 */
export async function syncMemberCapabilitiesFromCrew(db, { memberId, event, actor, now = new Date().toISOString() }) {
  if (!db || !memberId || !event?.id) return;
  await ensureEventCrewSchema(db);
  await ensureChatAndCapabilitySchema(db);

  // Aggregate all crew rows for this member on this event (in case a CTV holds 2 stations)
  const evRowsRes = await db
    .prepare(
      `SELECT can_checkin, can_companion, can_media, note
       FROM event_crew_assignments
       WHERE assignee_type = 'member' AND assignee_id = ? AND event_id = ?`
    )
    .bind(memberId, event.id)
    .all()
    .catch(() => ({ results: [] }));

  const evRows = evRowsRes.results || [];
  const wantCheckin = evRows.some((r) => Number(r.can_checkin || 0) === 1);
  const wantCompanion = evRows.some((r) => Number(r.can_companion || 0) === 1);

  // For global `media.portal`, check across ALL crew assignments of this member
  const mediaAny = await db
    .prepare(
      `SELECT 1 AS ok FROM event_crew_assignments
       WHERE assignee_type = 'member' AND assignee_id = ? AND can_media = 1 LIMIT 1`
    )
    .bind(memberId)
    .first()
    .catch(() => null);
  const wantMedia = Boolean(mediaAny?.ok);

  const actorId = cleanStr(actor?.email || actor?.id, 120) || "admin";
  const actorName = cleanStr(actor?.name, 120) || "Ban Điều Phối";

  async function syncSingleCap(capability, scopeType, scopeId, desired) {
    const existing = await db
      .prepare(
        `SELECT id, status FROM member_capabilities
         WHERE member_id = ? AND capability = ? AND scope_type = ? AND scope_id = ?
           AND status IN ('active', 'pending_accept')
         ORDER BY created_at DESC LIMIT 1`
      )
      .bind(memberId, capability, scopeType, scopeId)
      .first()
      .catch(() => null);

    if (desired) {
      if (existing) {
        if (existing.status !== "active") {
          await db
            .prepare(
              `UPDATE member_capabilities
               SET status = 'active', consent_accepted_at = COALESCE(NULLIF(consent_accepted_at, ''), ?), updated_at = ?
               WHERE id = ?`
            )
            .bind(now, now, existing.id)
            .run()
            .catch(() => {});
        }
      } else {
        const capId = `cap_crew_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
        // Cloudflare Zero Trust: ephemeral access for ALL event-scoped grants (including media.portal +7 days)
        const expiresAt =
          capability === "media.portal"
            ? computeDefaultExpiry({ capability: "media.portal", eventDate: event.date || "", ttlHours: 24 * 7 })
            : computeDefaultExpiry({ capability, eventDate: event.date || "" });
        await db
          .prepare(
            `INSERT INTO member_capabilities
             (id, member_id, capability, scope_type, scope_id, status, greeting, note,
              granted_by, granted_by_name, grant_message_id, consent_accepted_at, expires_at,
              revoked_by, revoked_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', '', 'Cấp tự động từ Phân vai sự kiện', ?, ?, '', ?, ?, '', '', ?, ?)`
          )
          .bind(capId, memberId, capability, scopeType, scopeId, actorId, actorName, now, expiresAt, now, now)
          .run()
          .catch(() => {});
      }
      if (capability === "media.portal") {
        await syncLegacyMediaGrantState(db, {
          memberId,
          capability: "media.portal",
          scopeId: "",
          active: true,
          grantedBy: actorId,
          now,
        });
      }
    } else if (existing && existing.id.startsWith("cap_crew_")) {
      // Only auto-revoke capabilities created by the crew sync (preserve manual long-term grants)
      await db
        .prepare(
          `UPDATE member_capabilities
           SET status = 'revoked', revoked_by = ?, revoked_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(actorId, now, now, existing.id)
        .run()
        .catch(() => {});
      if (capability === "media.portal") {
        await syncLegacyMediaGrantState(db, {
          memberId,
          capability: "media.portal",
          scopeId: "",
          active: false,
          grantedBy: actorId,
          now,
        });
      }
    }
  }

  await syncSingleCap("event.checkin", "event", event.id, wantCheckin);
  await syncSingleCap("event.companion", "event", event.id, wantCompanion);
  await syncSingleCap("media.portal", "global", "", wantMedia);
}

/**
 * Formats a clean, ready-to-paste Zalo message summarizing the event shift roster.
 */
export function buildZaloRosterSummary({ event, brief, crew, origin = "https://holarise.org" }) {
  const lines = [];
  const evTitle = event?.title || "Sự kiện HolaRise";
  const datePart = [event?.dateDisplay || event?.date, event?.time].filter(Boolean).join(" · ");
  lines.push(`PHÂN VAI TRỰC · ${evTitle}`);
  if (datePart) lines.push(`Thời gian: ${datePart}`);
  if (event?.location) lines.push(`Địa điểm: ${event.location}`);
  if (brief?.meetingPoint) lines.push(`Tập trung CTV: ${brief.meetingPoint}`);
  lines.push("");

  if (!crew || crew.length === 0) {
    lines.push("Chưa có phân công CTV nào.");
  } else {
    const groups = new Map();
    for (const c of crew) {
      const key = `${c.roleTitle}::${[c.callTime, c.endTime].filter(Boolean).join("–")}`;
      if (!groups.has(key)) {
        groups.set(key, {
          roleTitle: c.roleTitle,
          timeRange: [c.callTime, c.endTime].filter(Boolean).join("–"),
          members: [],
        });
      }
      groups.get(key).members.push(c);
    }
    for (const g of groups.values()) {
      const sorted = [...g.members].sort((a, b) => Number(b.isLead) - Number(a.isLead));
      const names = sorted.map((m) => (m.isLead ? `★ ${m.assigneeName} (Trưởng ban)` : m.assigneeName)).join(", ");
      lines.push(`• ${g.roleTitle}${g.timeRange ? ` (${g.timeRange})` : ""}: ${names}`);
    }
  }

  lines.push("");
  lines.push(`Mở Phiếu ca trực, Kịch bản & Check-in tại: ${origin}/tham-gia/#hop-thoai`);
  if (event?.slug || event?.id) {
    lines.push(`Trang sự kiện: ${origin}/su-kien/${resolveEventSlug(event)}/`);
  }
  return lines.join("\n");
}
