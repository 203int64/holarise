import { buildEventIsoTimes, getTodayVnIso, isEventFinished } from "./render.js";
import { cleanStr, truncateUtf8Bytes, VALID_REG_STATUSES } from "./validation.js";

// Only an actual event link identifies a guest. Schools and organisations also
// occur on ordinary bookings, and unrelated events can share a title.
export const EVENT_REGISTRATION_SQL = "(event_id <> '' AND event_id IN (SELECT id FROM events))";
const NOT_FEEDBACK_SQL = `NOT (event_id = '' AND (
  activity_title LIKE 'Đóng góp · %' OR activity_title LIKE 'Feedback · %'
  OR note LIKE '%/api/admin/bug-screenshot/%' OR note LIKE '%[Ngữ cảnh kỹ thuật]:%'))`;
// Exact values submitted by Rise, the Vietnamese and English join forms and
// their older role selectors. Do not infer a partnership from a free-text note.
const PARTNER_LABELS = `('Đối tác', 'Đề xuất hợp tác tổ chức', 'Đề xuất kết nối tổ chức',
  'Đề xuất hợp tác / tài trợ minh bạch', 'Institutional Partnership Inquiry (EN)')`;
export const PROPOSAL_SQL = `(event_id = '' AND source = 'join_page' AND ${NOT_FEEDBACK_SQL}
  AND (role IN ${PARTNER_LABELS} OR activity_title IN ${PARTNER_LABELS}))`;
const OTHER_SQL = `(${NOT_FEEDBACK_SQL} AND NOT ${EVENT_REGISTRATION_SQL} AND NOT ${PROPOSAL_SQL})`;

// Closing reservations does not close the door. Conversely, pinning a public
// invitation must not keep an ended session open for check-in.
export function isReceptionFinished(row, now = new Date()) {
  const stage = String(row.stageOverride || row.stage_override || "").toLowerCase();
  return isEventFinished(stage === "invite" ? { ...row, stageOverride: "auto" } : row, now);
}

export function isReceptionEvent(row, now = new Date()) {
  if (!row || row.status !== "published" || row.closure_reason || row.closureReason) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return false;
  return !isReceptionFinished(row, now);
}

export function receptionEventSummary({ id, title, date, time }, now = new Date()) {
  const { startIso, endIso } = buildEventIsoTimes(date, time);
  const ongoing = startIso.includes("T") && Date.parse(startIso) <= now.getTime();
  return { id, title, date, time, ongoing, endIso: endIso || `${date}T24:00:00+07:00` };
}

export function receptionEvents(rows, now = new Date()) {
  return rows.filter(row => isReceptionEvent(row, now))
    .map(row => receptionEventSummary(row, now))
    .sort((a, b) => Number(b.ongoing) - Number(a.ongoing)
      || buildEventIsoTimes(a.date, a.time).startIso.localeCompare(buildEventIsoTimes(b.date, b.time).startIso)
      || a.id.localeCompare(b.id));
}

export function registrationCounts(rows) {
  const counts = { all: 0, new: 0, contacted: 0, attended: 0, cancelled: 0 };
  for (const { status, cnt } of rows) {
    counts.all += Number(cnt);
    if (VALID_REG_STATUSES.has(status)) counts[status] = Number(cnt);
  }
  counts.active = counts.all - counts.cancelled;
  return counts;
}

// The table, status facets and CSV share exactly the same scope. A stale ID or
// ambiguous old title must never fall back to a different event's guest list.
export async function registrationQuery(db, params, now = new Date()) {
  let scope = params.get("scope") || "event";
  const id = cleanStr(params.get("eventId"), 120);
  const activity = cleanStr(params.get("activity"), 220);
  const rows = (await db.prepare(`SELECT * FROM events
    WHERE (status = 'published' AND date >= ?) OR id = ? OR title = ?`)
    .bind(getTodayVnIso(now), id, activity).all()).results || [];
  const events = receptionEvents(rows, now);
  let event = null;
  const where = [];
  const binds = [];
  if (scope === "proposals" || scope === "other") {
    where.push(scope === "proposals" ? PROPOSAL_SQL : OTHER_SQL);
  } else {
    let target = id;
    if (!id && activity) {
      const matches = rows.filter(row => row.title === activity);
      if (matches.length === 1) {
        target = matches[0].id;
        scope = isReceptionEvent(matches[0], now) ? "event" : "history";
      }
    }
    if (scope === "history") {
      const past = rows.find(row => row.id === target);
      if (past && !isReceptionEvent(past, now)) event = { ...receptionEventSummary(past, now), ongoing: false };
    } else if (scope === "event") {
      event = target || activity ? events.find(e => e.id === target) || null : events[0] || null;
    }
    where.push("event_id = ?");
    binds.push(event?.id ?? null);
  }

  const source = params.get("source");
  if (source === "event_modal" || source === "join_page") {
    where.push("source = ?");
    binds.push(source);
  }
  // Stay below D1's 50-byte LIKE limit even after escaping wildcards.
  const q = cleanStr(params.get("q"), 80);
  const escaped = truncateUtf8Bytes(q.replace(/[\\%_]/g, m => `\\${m}`), 42).replace(/\\$/, "");
  if (escaped) {
    const fields = ["full_name", "phone", "email", "organization", "id"];
    where.push(`(${fields.map(f => `${f} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
    binds.push(...fields.map(() => `%${escaped}%`));
  }
  const facets = { sql: where.join(" AND "), binds: [...binds] };
  const requested = params.get("status");
  const status = VALID_REG_STATUSES.has(requested) || requested === "active" ? requested : "";
  if (status === "active") {
    where.push("status != 'cancelled'");
  } else if (status) {
    where.push("status = ?");
    binds.push(status);
  }
  return { events, event, scope, facets, status, sql: where.join(" AND "), binds };
}

export function findWritableRegistration(db, id, soleAdmin) {
  // Unlinked and unclassified rows are visible only to the owner, including
  // requests made through old clients that still know their IDs.
  return db.prepare(`SELECT * FROM registrations WHERE id = ? AND ${NOT_FEEDBACK_SQL}
    ${soleAdmin ? "" : `AND (${EVENT_REGISTRATION_SQL} OR ${PROPOSAL_SQL})`}`).bind(id).first();
}
