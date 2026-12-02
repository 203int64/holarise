import { ensureChatAndCapabilitySchema } from "../../_lib/capabilities.js";
import { isDriveConfigured } from "../../_lib/drive.js";
import { getSettingsMap } from "../../_lib/gas.js";
import { getMediaAccessPin } from "../../_lib/gate-token.js";
import { ensureMediaApprovalSchema } from "../../_lib/media-approval-schema.js";
import { ensureManagerSchema, roleHasPermission } from "../../_lib/rbac.js";
import { isEventFinished, serializeEventRow, splitEventsByDate } from "../../_lib/render.js";
import { ensureEventFeedbackSchema, jsonResponse, requireAdmin } from "../../_lib/security.js";
import { PURE_REGISTRATION_SQL } from "./registrations/index.js";

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { permission: "overview.read" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  await Promise.all([
    ensureMediaApprovalSchema(db).catch(() => null),
    ensureChatAndCapabilitySchema(db).catch(() => null),
    ensureManagerSchema(db).catch(() => null),
    ensureEventFeedbackSchema(db).catch(() => null),
  ]);
  const canReadRegs = auth.isSoleAdmin || roleHasPermission(auth.canonicalRole, "registrations.read", auth.isSoleAdmin);

  const [
    regCountsRes,
    recentRegsRes,
    bookedByEventRes,
    regTrendRes,
    eventsRes,
    postsRes,
    memRefRes,
    commRefRes,
    membersRes,
    mediaStatsRes,
    feedbackCountsRes,
    settingsMap,
  ] = await Promise.all([
    db.prepare(`SELECT status, COUNT(*) AS cnt FROM registrations WHERE ${PURE_REGISTRATION_SQL} GROUP BY status`).all().catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT id, source, event_id, activity_title, full_name, phone, email, organization, status, sync_status, created_at
         FROM registrations
         WHERE ${PURE_REGISTRATION_SQL}
         ORDER BY created_at DESC
         LIMIT 6`
      )
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT event_id,
                SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS booked_cnt,
                SUM(CASE WHEN status = 'attended' THEN 1 ELSE 0 END) AS attended_cnt
         FROM registrations
         WHERE ${PURE_REGISTRATION_SQL} AND event_id != ''
         GROUP BY event_id`
      )
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day,
                SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS registered_cnt,
                SUM(CASE WHEN status = 'attended' THEN 1 ELSE 0 END) AS attended_cnt,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_cnt
         FROM registrations
         WHERE ${PURE_REGISTRATION_SQL}
           AND created_at >= date('now', '-32 days')
         GROUP BY day
         ORDER BY day ASC`
      )
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare("SELECT * FROM events ORDER BY sort_order ASC, date ASC, created_at DESC LIMIT 100")
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare("SELECT status, COUNT(*) AS cnt FROM posts GROUP BY status")
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare("SELECT status, COUNT(*) AS cnt FROM activity_reflections GROUP BY status")
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare("SELECT status, COUNT(*) AS cnt FROM community_testimonials GROUP BY status")
      .all()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_cnt
         FROM members`
      )
      .first()
      .catch(() => ({ total: 0, active_cnt: 0 })),
    Promise.all([
      db.prepare("SELECT COUNT(*) AS cnt FROM media_albums").first().catch(() => ({ cnt: 0 })),
      db
        .prepare("SELECT COUNT(*) AS cnt FROM media_photos WHERE approval_status = 'pending'")
        .first()
        .catch(() => ({ cnt: 0 })),
      db.prepare("SELECT COUNT(*) AS cnt FROM media_photos").first().catch(() => ({ cnt: 0 })),
    ]),
    db.prepare("SELECT status, COUNT(*) AS cnt FROM event_feedbacks GROUP BY status").all().catch(() => ({ results: [] })),
    getSettingsMap(db).catch(() => ({})),
  ]);

  const registrations = { all: 0, new: 0, contacted: 0, attended: 0, cancelled: 0 };
  for (const row of regCountsRes.results || []) {
    const c = Number(row.cnt || 0);
    registrations.all += c;
    if (row.status in registrations) registrations[row.status] = c;
  }

  const bookedMap = new Map();
  const attendedMap = new Map();
  for (const row of bookedByEventRes.results || []) {
    bookedMap.set(row.event_id, Number(row.booked_cnt || 0));
    attendedMap.set(row.event_id, Number(row.attended_cnt || 0));
  }

  const serializedEvents = (eventsRes.results || []).map((row) => {
    const ev = serializeEventRow(row);
    return {
      ...ev,
      webBookedCount: bookedMap.get(ev.id) || 0,
      attendedCount: attendedMap.get(ev.id) || 0,
    };
  });
  const publishedEvents = serializedEvents.filter((e) => e.status === "published");
  const { upcoming, past } = splitEventsByDate(publishedEvents);

  const posts = { published: 0, draft: 0, pending_review: 0, total: 0 };
  for (const row of postsRes.results || []) {
    const c = Number(row.cnt || 0);
    posts.total += c;
    if (row.status === "published") posts.published = c;
    else if (row.status === "draft") posts.draft = c;
    else if (row.status === "pending_review") posts.pending_review = c;
  }

  const reflections = { pending: 0, approved: 0, rejected: 0, total: 0 };
  for (const row of [...(memRefRes.results || []), ...(commRefRes.results || [])]) {
    const c = Number(row.cnt || 0);
    reflections.total += c;
    if (row.status in reflections) reflections[row.status] += c;
  }

  const feedbacks = { new: 0, read: 0, resolved: 0, total: 0 };
  for (const row of feedbackCountsRes.results || []) {
    const c = Number(row.cnt || 0);
    feedbacks.total += c;
    if (row.status in feedbacks) feedbacks[row.status] += c;
  }

  const [albumRow, pendingPhotoRow, totalPhotoRow] = mediaStatsRes;
  const chatStatsRow = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN unread_admin > 0 THEN 1 ELSE 0 END) AS unread_threads,
              SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_threads
       FROM chat_threads`
    )
    .first()
    .catch(() => ({ total: 0, unread_threads: 0, open_threads: 0 }));

  const todayIso = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const taskRowsRes = await db
    .prepare(
      `SELECT t.status, t.due_at, t.phase, t.event_id, t.assignee_type, t.assignee_id,
              COALESCE(e.date, '') AS event_date,
              COALESCE(e.time, '') AS event_time,
              COALESCE(e.kind, '') AS event_kind,
              COALESCE(e.stage_override, 'auto') AS event_stage_override
       FROM ops_tasks t
       LEFT JOIN events e ON e.id = t.event_id
       LIMIT 500`
    )
    .all()
    .catch(() => ({ results: [] }));
  const tasksSummary = { open: 0, inProgress: 0, done: 0, overdue: 0, mine: 0, total: 0 };
  for (const t of taskRowsRes.results || []) {
    const evFin = t.event_id
      ? isEventFinished({
          kind: t.event_kind,
          date: t.event_date,
          time: t.event_time,
          stageOverride: t.event_stage_override,
        })
      : false;
    const isClosedLive = Boolean(evFin && (t.phase === "before" || t.phase === "during") && t.status !== "done");
    tasksSummary.total += 1;
    if (isClosedLive) continue;
    if (t.status === "done") tasksSummary.done += 1;
    else {
      tasksSummary.open += 1;
      if (t.status === "in_progress") tasksSummary.inProgress += 1;
      if (t.due_at && String(t.due_at).slice(0, 10) < todayIso) tasksSummary.overdue += 1;
      if (t.assignee_type === "staff" && t.assignee_id === auth.user.id) tasksSummary.mine += 1;
    }
  }

  // Build 30-day registration & check-in time-series (zero-filled by VN date)
  const regTrendMap = new Map();
  for (const row of regTrendRes.results || []) {
    if (!row?.day) continue;
    regTrendMap.set(String(row.day), {
      registered: Number(row.registered_cnt || 0),
      attended: Number(row.attended_cnt || 0),
      cancelled: Number(row.cancelled_cnt || 0),
    });
  }
  const registrationTrend30d = [];
  if (canReadRegs) {
    const vnNowMs = Date.now() + 7 * 60 * 60 * 1000;
    for (let i = 29; i >= 0; i -= 1) {
      const iso = new Date(vnNowMs - i * 86400_000).toISOString().slice(0, 10);
      const bucket = regTrendMap.get(iso) || { registered: 0, attended: 0, cancelled: 0 };
      registrationTrend30d.push({
        date: iso,
        label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
        registered: bucket.registered,
        attended: bucket.attended,
        cancelled: bucket.cancelled,
      });
    }
  }

  // Event capacity / booking / check-in comparison (up to 8 most relevant published events)
  const orderedForChart = [...upcoming, ...[...past].reverse()].slice(0, 8);
  const eventPerformance = orderedForChart.map((ev) => {
    const booked = Number(ev.webBookedCount || 0) + Number(ev.externalBooked || 0);
    const attended = Number(ev.attendedCount || 0);
    const seatCapacity = Number(ev.seatCapacity || 0);
    const shortTitle = ev.title.length > 26 ? `${ev.title.slice(0, 25)}…` : ev.title;
    return {
      id: ev.id,
      title: ev.title,
      shortTitle,
      pillar: ev.pillar || "HolaHeart",
      date: ev.date || "",
      dateDisplay: ev.dateDisplay || ev.date || "",
      seatCapacity,
      booked: canReadRegs ? booked : 0,
      attended: canReadRegs ? attended : 0,
      fillRate: canReadRegs && seatCapacity > 0 ? Math.min(100, Math.round((booked / seatCapacity) * 100)) : 0,
      showupRate: canReadRegs && booked > 0 ? Math.min(100, Math.round((attended / booked) * 100)) : 0,
    };
  });

  // Pillar aggregation across HolaHeart, HolaGreen, HolaConnect
  const pillarOrder = ["HolaHeart", "HolaGreen", "HolaConnect"];
  const pillarMap = new Map(
    pillarOrder.map((p) => [p, { pillar: p, events: 0, booked: 0, attended: 0, showupRate: 0 }])
  );
  for (const ev of publishedEvents) {
    const key = pillarMap.has(ev.pillar) ? ev.pillar : "HolaHeart";
    const entry = pillarMap.get(key);
    entry.events += 1;
    if (canReadRegs) {
      entry.booked += Number(ev.webBookedCount || 0) + Number(ev.externalBooked || 0);
      entry.attended += Number(ev.attendedCount || 0);
    }
  }
  const pillarBreakdown = pillarOrder.map((p) => {
    const entry = pillarMap.get(p);
    entry.showupRate = entry.booked > 0 ? Math.min(100, Math.round((entry.attended / entry.booked) * 100)) : 0;
    return entry;
  });

  return jsonResponse({
    ok: true,
    registrations: canReadRegs ? registrations : { all: registrations.all, new: 0, contacted: 0, attended: 0, cancelled: 0 },
    recentRegistrations: canReadRegs ? recentRegsRes.results || [] : [],
    tasks: tasksSummary,
    events: {
      total: serializedEvents.length,
      upcomingCount: upcoming.length,
      pastCount: past.length,
      draftCount: serializedEvents.filter((e) => e.status === "draft").length,
      upcoming: upcoming.slice(0, 5),
    },
    posts,
    reflections,
    feedbacks,
    chat: {
      total: Number(chatStatsRow?.total || 0),
      unreadThreads: Number(chatStatsRow?.unread_threads || 0),
      openThreads: Number(chatStatsRow?.open_threads || 0),
    },
    members: {
      total: Number(membersRes?.total || 0),
      active: Number(membersRes?.active_cnt || 0),
    },
    media: {
      albumCount: Number(albumRow?.cnt || 0),
      photoCount: Number(totalPhotoRow?.cnt || 0),
      pendingPhotoCount: Number(pendingPhotoRow?.cnt || 0),
    },
    integrations: {
      driveConfigured: isDriveConfigured(context.env),
      gasConfigured: Boolean(settingsMap?.gas_webhook_url),
      hasWebhookSecret: Boolean(settingsMap?.gas_webhook_secret),
      mediaGateEnabled: Boolean(getMediaAccessPin(context.env)),
    },
    charts: {
      registrationTrend30d,
      eventPerformance,
      pillarBreakdown,
      taskBreakdown: {
        todo: Math.max(0, tasksSummary.open - tasksSummary.inProgress - tasksSummary.overdue),
        inProgress: tasksSummary.inProgress,
        overdue: tasksSummary.overdue,
        done: tasksSummary.done,
      },
      registrationStatus: canReadRegs
        ? {
            new: registrations.new,
            contacted: registrations.contacted,
            attended: registrations.attended,
            cancelled: registrations.cancelled,
          }
        : null,
      contentBreakdown: {
        publishedPosts: posts.published,
        draftPosts: posts.draft,
        pendingReviewPosts: posts.pending_review,
        approvedReflections: reflections.approved,
        pendingReflections: reflections.pending,
        albums: Number(albumRow?.cnt || 0),
        photos: Number(totalPhotoRow?.cnt || 0),
        pendingPhotos: Number(pendingPhotoRow?.cnt || 0),
      },
    },
  });
}
