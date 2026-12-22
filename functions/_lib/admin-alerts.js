import { escapeHtml, sendTransactionalEmail } from "./email.js";
import { PROPOSAL_SQL, isReceptionEvent } from "./registration-scope.js";
import { getTodayVnIso } from "./render.js";
import { sha256Hex } from "./security.js";

const MINUTE = 60_000;
const WINDOW = 10 * MINUTE;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ADMIN = "https://holarise.org/admin/";
const MANAGE = ADMIN + "manage/?tab=";
const INBOX = ADMIN + "?view=staffmail";

// All destinations require the existing staff session and permissions.
// Queries select counts and routing metadata only. Never copy submitted text into email.
const destinations = {
  chat: ["Cuộc trò chuyện chờ trả lời", MANAGE + "inbox"],
  registration: ["Đơn giữ chỗ mới", MANAGE + "registrations&status=new"],
  proposal: ["Đề xuất hợp tác mới", MANAGE + "proposals&status=new"],
  other: ["Đơn đăng ký khác", MANAGE + "registrations&scope=other&status=new"],
  application: ["Đơn thành viên chờ duyệt", ADMIN + "?view=members"],
  contact: ["Lời nhắn cho Ban điều phối", INBOX],
  remove: ["Yêu cầu gỡ ảnh", INBOX],
  reset: ["Yêu cầu hỗ trợ tài khoản", INBOX],
  feedback: ["Góp ý và báo lỗi", ADMIN + "?tab=feedbacks"],
  photo: ["Ảnh và video chờ duyệt", "https://holarise.org/media/?view=moderate"],
  reflection: ["Cảm nhận chờ duyệt", MANAGE + "reflections"],
  testimonial: ["Lời chia sẻ chờ duyệt", MANAGE + "reflections"],
  post: ["Bài viết chờ duyệt", MANAGE + "posts"],
  task: ["Công việc quá hạn hoặc chờ duyệt", MANAGE + "tasks"],
};

// Reading a thread is not a response. Empty member threads, internal notes,
// outgoing messages and conversations waiting for the member are not actionable.
const sources = {
  chat: ["chat_threads", `status='open' AND
    (SELECT sender_type FROM chat_messages WHERE thread_id=chat_threads.id AND is_internal=0
     ORDER BY created_at DESC, rowid DESC LIMIT 1) IN ('guest','member')`, "last_message_at"],
  application: ["community_applications", "status='apply'"],
  contact: ["community_requests", "kind='contact' AND resolved_at IS NULL"],
  remove: ["community_requests", "kind='remove' AND resolved_at IS NULL"],
  reset: ["community_requests", "kind='reset' AND resolved_at IS NULL"],
  feedback: ["event_feedbacks", "status IN ('new','read')"],
  photo: ["media_photos", "approval_status='pending'", "created_at", "album_id"],
  reflection: ["activity_reflections", "status='pending'"],
  testimonial: ["community_testimonials", "status='pending'"],
  post: ["posts", "status='pending_review'", "updated_at"],
  registration: ["registrations", "status='new'"],
};

export async function adminRecipient(db) {
  const setting = await db.prepare("SELECT value FROM settings WHERE key = 'notify_email'").first();
  return String(setting?.value || "").trim().toLowerCase() || "phungsu@holarise.org";
}

// The same predicates are used just before initial delivery, retries and reminders.
// D1 filtering avoids per-item reads, even for large albums.
async function pendingGroups(db, kinds, delivery, cutoff, now) {
  const queries = [];
  for (const kind of [...kinds].sort()) {
    const args = [];
    const [table, condition, date = "created_at", key = "id"] = sources[kind];
    const where = [condition];
    if (delivery) {
      where.push(`${key} IN (SELECT item_id FROM admin_alerts WHERE delivery_id=? AND kind=? AND state='queued')`);
      args.push(delivery, kind);
    }
    if (cutoff) {
      // A delayed retry belongs to the original alert. Do not send a second
      // message about it in the morning digest while queued or just accepted.
      where.push(`${date} <= ? AND NOT EXISTS (SELECT 1 FROM admin_alerts a
        WHERE a.kind=? AND a.item_id=${table}.${key}
          AND (a.state='queued' OR a.sent_ms>=?))`);
      args.push(new Date(cutoff).toISOString(), kind, cutoff);
    }
    const filter = where.join(" AND ");
    if (kind === "registration") {
      queries.push(db.prepare(`SELECT r.category, r.total, r.items, e.id, e.date, e.time, e.kind, e.status,
          e.stage_override, e.closure_reason
        FROM (SELECT event_id, ${delivery ? "json_group_array(id)" : "NULL"} items, CASE WHEN event_id<>'' THEN 'registration'
            WHEN ${PROPOSAL_SQL} THEN 'proposal' ELSE 'other' END category, COUNT(*) total
          FROM registrations WHERE ${filter} GROUP BY event_id, category) r
        LEFT JOIN events e ON e.id=r.event_id ORDER BY r.category, e.id`).bind(...args));
    } else {
      const album = kind === "photo";
      queries.push(db.prepare(`SELECT '${kind}' category, COUNT(*) total, ${album ? "album_id" : "NULL"} id,
        ${delivery ? "json_group_array(DISTINCT " + key + ")" : "NULL"} items
        FROM ${table} WHERE ${filter} ${album ? "GROUP BY album_id" : ""} HAVING COUNT(*)>0 ORDER BY id`).bind(...args));
    }
  }
  if (cutoff) {
    // Tasks already notify assignees. Only review or overdue work concerns the daily desk.
    queries.push(db.prepare(`SELECT 'task' category, COUNT(*) total, e.id, e.date, e.time, e.kind, e.status,
        e.stage_override, e.closure_reason
      FROM ops_tasks t LEFT JOIN events e ON e.id=t.event_id AND t.phase IN ('before','during')
      WHERE t.status!='done' AND (t.status='review' OR (t.due_at<>'' AND substr(t.due_at,1,10)<?))
        AND t.updated_at<=? GROUP BY e.id ORDER BY e.id`)
      .bind(getTodayVnIso(new Date(now)), new Date(cutoff).toISOString()));
  }
  // One D1 round trip without exceeding the compound SELECT limit.
  const rows = queries.length === 1 ? [await queries[0].all()] : await db.batch(queries);
  const groups = [];
  const active = [];
  for (const row of rows.flatMap(result => result.results)) {
    const [label, url] = destinations[row.category];
    const items = row.items ? JSON.parse(row.items) : [];
    if (row.category === "registration") {
      if (!row.id || !isReceptionEvent(row, new Date(now))) continue;
      const when = row.date.split("-").reverse().join("/");
      groups.push({ label: label + " · " + when, count: row.total, url: url + "&eventId=" + encodeURIComponent(row.id) });
    } else if (row.category === "chat" && items.length === 1) {
      groups.push({ label, count: row.total, url: url + "#thread=" + encodeURIComponent(items[0]) });
    } else if (row.category === "task") {
      if (row.id && !isReceptionEvent(row, new Date(now))) continue;
      const tasks = groups.find(g => g.url === url);
      if (tasks) tasks.count += row.total;
      else groups.push({ label, count: row.total, url });
    } else if (row.category === "photo") {
      groups.push({ label, count: row.total, url: url + "&album=" + encodeURIComponent(row.id) });
    } else {
      groups.push({ label, count: row.total, url });
    }
    if (row.items) {
      const source = ["proposal", "other"].includes(row.category) ? "registration" : row.category;
      for (const id of items) active.push(source + "/" + id);
    }
  }
  return { groups, active };
}

function renderAlert(groups, reminder, test = false) {
  const single = !reminder && groups.length === 1 && groups[0].count === 1;
  const directChat = single && groups[0].url.includes("#thread=");
  const title = test ? "Thư thử thông báo quản trị" : reminder ? "Việc đang chờ xử lý" : directChat ? "Bạn có tin nhắn mới" :
    groups.length === 1 ? groups[0].label : "Bạn có thông báo mới";
  const action = g => single ? (directChat ? "Mở cuộc trò chuyện" : "Xem chi tiết") : g.label + " (" + g.count + ")";
  const intro = test ? "Đây là thư thử. Khi có tin nhắn hoặc đơn mới, HolaRise sẽ báo ngay tại địa chỉ này. " +
    "Nếu còn việc chờ xử lý, bạn sẽ nhận một thư tổng hợp lúc 8 giờ sáng theo giờ Việt Nam. " +
    (groups.length ? "Dưới đây là các mục đang chờ xử lý." : "Hiện không có việc đang chờ.") : reminder ? "Các mục dưới đây vẫn cần bạn xem lại sáng nay." :
    "Bạn cần đăng nhập trang quản trị để xem nội dung.";
  const subject = "[HolaRise] " + title;
  const text = [title, intro, ...groups.map(g => g.label + " (" + g.count + ")\n" + g.url)].join("\n\n");
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#f5f5f2;padding:20px;font:16px/1.6 system-ui;color:#142a23">
  <main style="max-width:520px;margin:auto;background:white;border-radius:14px;padding:24px">
  <strong style="color:#176043">HolaRise${reminder && !test ? " · Bản tin 8 giờ" : ""}</strong><h1 style="font-size:22px">${escapeHtml(title)}</h1>
  <p>${intro}</p>${groups.map(g => `<p><a style="display:block;padding:12px 16px;color:#fff;background:#154c39;border-radius:8px" href="${escapeHtml(g.url)}">${escapeHtml(action(g))} →</a></p>`).join("")}
  </main></body></html>`;
  return { subject, html, text };
}

// A diagnostic uses the same live queries and template, never a dummy submission.
// It cannot change the recipient, enqueue retries, or use the daily reminder slot.
export async function testAdminAlert(env, now = Date.now()) {
  const day = getTodayVnIso(new Date(now));
  const key = "test/" + day;
  const db = env.DB;
  const previous = await db.prepare("SELECT resend_id FROM admin_alerts WHERE alert_id=?").bind(key).first();
  if (previous?.resend_id) return previous.resend_id;
  const { groups } = await pendingGroups(db, Object.keys(sources), "", now, now);
  const result = await sendTransactionalEmail({ ...env, EMAIL_PROVIDER: "resend" }, {
    to: await adminRecipient(db), ...renderAlert(groups, true, true),
    idempotencyKey: "holarise-admin/" + await sha256Hex(key),
  });
  if (!result.ok || !result.messageId) return "";
  await db.prepare(`INSERT OR IGNORE INTO admin_alerts
    (alert_id,kind,item_id,delivery_id,created_ms,due_ms,attempts,state,sent_ms,resend_id)
    VALUES (?,'test',?,?,?,?,1,'sent',?,?)`)
    .bind(key, day, key, now, now, now, result.messageId).run();
  return result.messageId;
}

// Reserve the entire delivery atomically. A crashed worker releases its lease after
// two minutes. A stable Resend key also covers a timeout after provider acceptance.
async function deliver(env, delivery, now, cutoff = 0) {
  const db = env.DB;
  const claim = await db.prepare(`UPDATE admin_alerts SET due_ms=?, attempts=attempts+1
    WHERE delivery_id=? AND state='queued' AND due_ms<=? RETURNING kind,attempts`)
    .bind(now + 2 * MINUTE, delivery, now).all();
  if (!claim.results.length) return;
  const attempt = claim.results[0].attempts;
  const reminder = claim.results[0].kind === "reminder";
  const kinds = reminder ? Object.keys(sources) : [...new Set(claim.results.map(r => r.kind))];
  let state = attempt >= 4 ? "failed" : "queued";
  let providerId = "";
  try {
    const to = await adminRecipient(db);
    const { groups, active } = await pendingGroups(db, kinds, reminder ? "" : delivery, cutoff, now);
    if (!reminder && delivery.startsWith("burst/") && groups.length) {
      await db.prepare(`UPDATE admin_alerts SET state='closed' WHERE delivery_id=?
        AND state='queued' AND attempts=? AND (kind || '/' || item_id) NOT IN (SELECT value FROM json_each(?))`)
        .bind(delivery, attempt, JSON.stringify(active)).run();
    }
    if (!groups.length) {
      state = "closed";
    } else {
      const result = await sendTransactionalEmail({ ...env, EMAIL_PROVIDER: "resend" }, {
        to, ...renderAlert(groups, reminder), idempotencyKey: "holarise-admin/" + await sha256Hex(delivery),
      });
      if (result.ok && result.messageId) {
        state = "sent";
        providerId = result.messageId;
      } else console.warn("admin_alert", result.status, attempt);
    }
  } catch {
    console.warn("admin_alert", "delivery_error", attempt);
  }
  const retry = now + ([5, 15, 60][attempt - 1] || 60) * MINUTE;
  if (reminder && state === "queued" && new Date(retry + 7 * HOUR).getUTCHours() !== 8) state = "failed";
  await db.prepare(`UPDATE admin_alerts SET state=?,resend_id=?,sent_ms=?,due_ms=?
    WHERE delivery_id=? AND state='queued' AND attempts=?`)
    .bind(state, providerId, state === "sent" ? now : null, retry, delivery, attempt).run();
  if (state === "sent" && kinds.includes("chat") && !reminder) {
    await db.prepare(`UPDATE chat_threads SET last_notified_admin_at=? WHERE status='open' AND id IN
      (SELECT item_id FROM admin_alerts WHERE delivery_id=? AND kind='chat' AND state='sent')`)
      .bind(new Date(now).toISOString(), delivery).run();
  }
  return state;
}

// Limit bursts across the shared inbox. The first five distinct records in ten
// minutes are immediate. Overflow is delivered together at the end of the window.
async function enqueue(env, kind, id, eventId, now) {
  if (!env.RESEND_API_KEY || !id || !Object.hasOwn(sources, kind)) return;
  const key = kind + "/" + eventId;
  const start = Math.floor(now / WINDOW) * WINDOW;
  const until = start + WINDOW;
  const grouped = kind === "chat" || kind === "photo";
  const row = await env.DB.prepare(`INSERT OR IGNORE INTO admin_alerts
     (alert_id,kind,item_id,created_ms,delivery_id,due_ms)
    SELECT ?,?,?,?,CASE WHEN busy THEN ? ELSE ? END,CASE WHEN busy THEN ? ELSE ? END
    FROM (SELECT COUNT(*) >= 5 busy FROM admin_alerts
          WHERE created_ms>=? AND kind NOT IN ('reminder','test'))
    WHERE NOT EXISTS (SELECT 1 FROM admin_alerts
      WHERE kind=? AND item_id=? AND created_ms>? AND state IN ('queued','sent'))
    RETURNING delivery_id`)
    .bind(key, kind, id, now, "burst/" + until, key, until, now, start,
      kind, id, grouped ? now - 15 * MINUTE : now).first();
  if (row?.delivery_id === key) return deliver(env, key, now);
}

// Run only after a successful write. Mail failures must not turn a successful
// booking or message into a client-visible error and a duplicate submission.
export async function queueAdminAlert(context, kind, id, eventId = id) {
  const work = enqueue(context.env, kind, id, eventId, Date.now()).catch(() => {
    console.warn("admin_alert", "queue_error", kind);
  });
  if (typeof context.waitUntil === "function") context.waitUntil(work);
  else await work;
}

// 08:00 Vietnam time. One row per local date, even on overlapping Cron runs.
// Keep the cutoff fixed on retries and skip arrivals just alerted before 08:00.
async function remind(env, now) {
  const local = new Date(now + 7 * HOUR);
  if (local.getUTCHours() !== 8) return;
  const day = local.toISOString().slice(0, 10);
  const key = "reminder/" + day;
  const cutoff = Date.parse(day + "T08:00:00+07:00") - 15 * MINUTE;
  await env.DB.prepare(`INSERT OR IGNORE INTO admin_alerts
    (alert_id,kind,item_id,delivery_id,created_ms,due_ms) VALUES (?,'reminder',?,?,?,?)`)
    .bind(key, day, key, now, now).run();
  await deliver(env, key, now, cutoff);
}

export async function runAdminAlerts(env, now = Date.now()) {
  const db = env.DB;
  if (!db || !env.RESEND_API_KEY) throw new Error("Missing admin mail worker binding");
  // Never replay a stale instant notification beyond the provider's deduplication period.
  await db.prepare(`UPDATE admin_alerts SET state='failed' WHERE state='queued' AND created_ms<?`)
    .bind(now - 23 * HOUR).run();
  await remind(env, now);
  const jobs = await db.prepare(`SELECT delivery_id FROM admin_alerts
    WHERE state='queued' AND due_ms<=? AND kind<>'reminder'
    GROUP BY delivery_id ORDER BY MIN(due_ms) LIMIT 5`).bind(now).all();
  for (const job of jobs.results) await deliver(env, job.delivery_id, now);
  await db.prepare("DELETE FROM admin_alerts WHERE created_ms<?").bind(now - 30 * DAY).run();
}
