import { ensureEventCrewSchema } from "../../_lib/event-crew.js";
import { ensureManagerSchema, logAudit, serializeTaskRow } from "../../_lib/rbac.js";
import { isEventFinished } from "../../_lib/render.js";
import {
  errorResponse,
  getSessionMember,
  getSessionUser,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
} from "../../_lib/security.js";
import { cleanStr, VALID_TASK_STATUSES } from "../../_lib/validation.js";

async function resolveTaskIdentities(db, request) {
  const [member, staff] = await Promise.all([
    getSessionMember(db, request).catch(() => null),
    getSessionUser(db, request).catch(() => null),
  ]);
  if (!member && !staff) return null;
  const identities = [];
  const seen = new Set();
  const add = (type, id) => {
    if (!id) return;
    const k = `${type}:${id}`;
    if (seen.has(k)) return;
    seen.add(k);
    identities.push({ type, id });
  };
  if (member) add("member", member.id);
  if (staff) add("staff", staff.id);
  if (member && !staff && member.email) {
    const linkedStaff = await db
      .prepare("SELECT id FROM admin_users WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 1")
      .bind(member.email)
      .first()
      .catch(() => null);
    if (linkedStaff?.id) add("staff", linkedStaff.id);
  }
  if (staff && !member && staff.email) {
    const linkedMember = await db
      .prepare("SELECT id FROM members WHERE LOWER(email) = LOWER(?) AND is_active = 1 LIMIT 1")
      .bind(staff.email)
      .first()
      .catch(() => null);
    if (linkedMember?.id) add("member", linkedMember.id);
  }
  return {
    member,
    staff,
    actor: member
      ? { id: member.id, email: member.email || member.member_code, name: member.name || member.member_code, role: "ngv" }
      : { id: staff.id, email: staff.email, name: staff.name || staff.email, role: staff.role || "staff" },
    identities,
    identitySet: seen,
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa được kết nối.");
  }
  const resolved = await resolveTaskIdentities(env.DB, request);
  if (!resolved) {
    return errorResponse(401, "MEMBER_UNAUTHORIZED", "Vui lòng đăng nhập tài khoản Thành viên Hola.");
  }

  await Promise.all([ensureManagerSchema(env.DB), ensureEventCrewSchema(env.DB)]);
  const taskWhere = resolved.identities.map(() => "(t.assignee_type = ? AND t.assignee_id = ?)").join(" OR ");
  const taskBinds = resolved.identities.flatMap((x) => [x.type, x.id]);
  const crewWhere = resolved.identities.map(() => "(assignee_type = ? AND assignee_id = ?)").join(" OR ");

  const [tasksRes, capsRes, crewEventsRes] = await Promise.all([
    env.DB.prepare(
      `SELECT t.*,
              COALESCE(e.title, '') AS event_title,
              COALESCE(e.date, '') AS event_date,
              COALESCE(e.time, '') AS event_time,
              COALESCE(e.kind, '') AS event_kind,
              COALESCE(e.stage_override, 'auto') AS event_stage_override
       FROM ops_tasks t
       LEFT JOIN events e ON e.id = t.event_id
       WHERE ${taskWhere}
       ORDER BY CASE t.status WHEN 'done' THEN 1 ELSE 0 END ASC, CASE WHEN t.due_at = '' THEN 1 ELSE 0 END ASC, t.due_at ASC, t.created_at DESC
       LIMIT 60`
    )
      .bind(...taskBinds)
      .all()
      .catch(() =>
        env.DB.prepare(
          `SELECT t.*,
                  COALESCE(e.title, '') AS event_title,
                  COALESCE(e.date, '') AS event_date,
                  COALESCE(e.time, '') AS event_time,
                  COALESCE(e.kind, '') AS event_kind
           FROM ops_tasks t
           LEFT JOIN events e ON e.id = t.event_id
           WHERE ${taskWhere}
           ORDER BY CASE t.status WHEN 'done' THEN 1 ELSE 0 END ASC, CASE WHEN t.due_at = '' THEN 1 ELSE 0 END ASC, t.due_at ASC, t.created_at DESC
           LIMIT 60`
        )
          .bind(...taskBinds)
          .all()
          .catch(() => ({ results: [] }))
      ),
    resolved.member
      ? env.DB.prepare(
          `SELECT capability, scope_id, status, created_at
           FROM member_capabilities
           WHERE member_id = ? AND status IN ('active', 'expired')`
        )
          .bind(resolved.member.id)
          .all()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    env.DB.prepare(`SELECT DISTINCT event_id FROM event_crew_assignments WHERE ${crewWhere}`)
      .bind(...taskBinds)
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const items = (tasksRes.results || []).map((row) => {
    const base = serializeTaskRow(row);
    const eventFinished = row.event_id
      ? isEventFinished({
          kind: row.event_kind,
          date: row.event_date,
          time: row.event_time,
          stageOverride: row.event_stage_override,
        })
      : false;
    const isClosedEventLiveTask = Boolean(eventFinished && (base.phase === "before" || base.phase === "during"));
    return {
      ...base,
      eventFinished,
      isClosedEventLiveTask,
    };
  });
  const completedTasks = items.filter((t) => t.status === "done").length;
  const openTasks = items.filter((t) => t.status !== "done" && !t.isClosedEventLiveTask).length;
  const servedEventIds = new Set();
  for (const t of items) {
    if (t.status === "done" && t.eventId) servedEventIds.add(t.eventId);
  }
  for (const ce of crewEventsRes.results || []) {
    if (ce.event_id) servedEventIds.add(ce.event_id);
  }
  const roleCountMap = {};
  for (const c of capsRes.results || []) {
    if (c.capability === "event.checkin" || c.capability === "event.companion") {
      if (c.scope_id) servedEventIds.add(c.scope_id);
    }
    roleCountMap[c.capability] = (roleCountMap[c.capability] || 0) + 1;
  }

  return jsonResponse({
    ok: true,
    items,
    serviceRecord: {
      completedTasks,
      openTasks,
      eventsServed: servedEventIds.size,
      rolesCount: roleCountMap,
    },
  });
}

export async function onRequestPatch(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa được kết nối.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn yêu cầu không hợp lệ.");
  }
  const resolved = await resolveTaskIdentities(env.DB, request);
  if (!resolved) {
    return errorResponse(401, "MEMBER_UNAUTHORIZED", "Vui lòng đăng nhập tài khoản Thành viên Hola.");
  }

  const parsed = await readJsonBody(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const taskId = cleanStr(parsed.data.taskId ?? parsed.data.id, 80);
  const status = cleanStr(parsed.data.status, 20);
  if (!taskId || !VALID_TASK_STATUSES.has(status)) {
    return errorResponse(400, "VALIDATION_ERROR", "Mã nhiệm vụ hoặc trạng thái không hợp lệ.");
  }

  await ensureManagerSchema(env.DB);
  const existing = await env.DB.prepare("SELECT * FROM ops_tasks WHERE id = ?").bind(taskId).first();
  if (!existing || !resolved.identitySet.has(`${existing.assignee_type}:${existing.assignee_id}`)) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy nhiệm vụ được giao cho bạn.");
  }

  const now = new Date().toISOString();
  const completedAt = status === "done" ? existing.completed_at || now : "";

  await env.DB.prepare("UPDATE ops_tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?")
    .bind(status, completedAt, now, taskId)
    .run();

  await logAudit(env.DB, resolved.actor, {
    action: "member.task_update",
    targetType: "ops_task",
    targetId: taskId,
    summary: `NGV ${resolved.actor.name} cập nhật đầu việc "${existing.title}" (${existing.status} → ${status})`,
    meta: { fromStatus: existing.status, toStatus: status },
  });

  const updated = await env.DB.prepare(
    `SELECT t.*, COALESCE(e.title, '') AS event_title, COALESCE(e.date, '') AS event_date
     FROM ops_tasks t LEFT JOIN events e ON e.id = t.event_id WHERE t.id = ?`
  )
    .bind(taskId)
    .first();

  return jsonResponse({ ok: true, item: serializeTaskRow(updated) });
}
