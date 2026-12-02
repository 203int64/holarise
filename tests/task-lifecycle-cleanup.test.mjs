import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeChecklist, CREW_ROLE_TEMPLATES } from "../functions/_lib/event-crew.js";
import { onRequestGet as memberCrewGet } from "../functions/api/member/crew.js";
import { onRequestGet as memberTasksGet } from "../functions/api/member/tasks.js";
import { onRequestGet as adminTasksGet } from "../functions/api/admin/tasks/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function createMockDb({ events = [], crew = [], tasks = [], staff = [] }) {
  const staffRow = staff[0] || {
    id: "adm-1",
    email: "lead@holarise.org",
    name: "Harmony",
    role: "super_admin",
    is_active: 1,
    department: "Ban Điều Hành",
  };
  const sessionRow = {
    session_id: "sess-1",
    user_id: staffRow.id,
    expires_at: "2099-01-01T00:00:00.000Z",
    ...staffRow,
  };

  return {
    prepare(sql) {
      const q = String(sql || "").replace(/\s+/g, " ").trim();
      const stmt = {
        _binds: [],
        bind(...args) {
          this._binds = args;
          return this;
        },
        async first() {
          if (q.includes("FROM sessions s") && q.includes("JOIN admin_users")) return sessionRow;
          if (q.includes("FROM member_sessions")) return null;
          if (q.includes("FROM members WHERE LOWER(email)")) return null;
          if (q.includes("COUNT(*) AS cnt FROM admin_users")) return { cnt: 1 };
          if (q.includes("FROM event_briefs")) return null;
          return null;
        },
        async all() {
          if (q.includes("PRAGMA table_info")) return { results: [] };
          if (q.includes("FROM event_crew_assignments c") && q.includes("LEFT JOIN events e")) {
            return {
              results: crew.map((c) => {
                const ev = events.find((e) => e.id === c.event_id) || {};
                return {
                  ...c,
                  ev_title: ev.title || "",
                  ev_date: ev.date || "",
                  ev_date_display: ev.date_display || "",
                  ev_time: ev.time || "",
                  ev_location: ev.location || "",
                  ev_kind: ev.kind || "",
                  ev_status: ev.status || "published",
                  ev_stage_override: ev.stage_override || "auto",
                  ev_zalo_url: ev.zalo_group_url || "",
                  ev_summary: ev.summary || "",
                };
              }),
            };
          }
          if (q.includes("SELECT event_id, COUNT(*) AS total_crew")) {
            const byEv = new Map();
            for (const c of crew) {
              const cur = byEv.get(c.event_id) || { event_id: c.event_id, total_crew: 0, arrived_crew: 0 };
              cur.total_crew += 1;
              if (c.status === "checked_in" || c.status === "done") cur.arrived_crew += 1;
              byEv.set(c.event_id, cur);
            }
            return { results: Array.from(byEv.values()) };
          }
          if (q.includes("FROM event_crew_assignments")) {
            return { results: crew };
          }
          if (q.includes("FROM ops_tasks t") && q.includes("LEFT JOIN events e")) {
            return {
              results: tasks.map((t) => {
                const ev = events.find((e) => e.id === t.event_id) || {};
                return {
                  ...t,
                  event_title: ev.title || "",
                  event_date: ev.date || "",
                  event_time: ev.time || "",
                  event_kind: ev.kind || "",
                  event_stage_override: ev.stage_override || "auto",
                };
              }),
            };
          }
          if (q.includes("FROM ops_tasks")) {
            return { results: tasks };
          }
          if (q.includes("FROM events")) {
            return { results: events };
          }
          if (q.includes("FROM admin_users")) {
            return { results: [staffRow] };
          }
          if (q.includes("FROM members")) {
            return { results: [] };
          }
          if (q.includes("FROM registrations")) {
            return { results: [] };
          }
          return { results: [] };
        },
        async run() {
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

test("normalizeChecklist preserves HH:MM timestamps while still stripping list markers", () => {
  const normalized = normalizeChecklist([
    "18:30 · Brief nhanh 5 phút toàn đội CTV",
    "- 19:05 · Kiểm tra sĩ số check-in",
    "1. 21:45 · Rà soát thu dọn",
    "• Trong buổi · Theo dõi tiến độ các ban",
  ]);
  assert.equal(normalized.length, 4);
  assert.equal(normalized[0].text, "18:30 · Brief nhanh 5 phút toàn đội CTV");
  assert.equal(normalized[1].text, "19:05 · Kiểm tra sĩ số check-in");
  assert.equal(normalized[2].text, "21:45 · Rà soát thu dọn");
  assert.equal(normalized[3].text, "Trong buổi · Theo dõi tiến độ các ban");

  // Also verify every built-in template keeps its full HH:MM prefix intact
  for (const tpl of CREW_ROLE_TEMPLATES) {
    const items = normalizeChecklist(tpl.checklist);
    for (const it of items) {
      assert.ok(!it.text.startsWith(":"), `Checklist item lost hour digits: ${it.text}`);
    }
  }
});

test("Closed events mark shifts as eventFinished and exclude pre/live ops_tasks from active open counts", async () => {
  const db = createMockDb({
    events: [
      {
        id: "ev-past",
        title: "Workshop Cuộc Đời Của Cha",
        date: "2026-11-29",
        date_display: "Chủ Nhật, 29/11/2026",
        time: "18:30 – 22:00",
        location: "Quán Cafe Mây Lang Thang",
        kind: "past",
        status: "published",
        stage_override: "auto",
      },
      {
        id: "ev-next",
        title: "Chiều Đọc Sách Hòa Lạc",
        date: "2027-01-15",
        date_display: "Thứ Sáu, 15/01/2027",
        time: "18:30 – 21:00",
        location: "Hòa Lạc",
        kind: "upcoming",
        status: "published",
        stage_override: "auto",
      },
    ],
    crew: [
      {
        id: "cr-past",
        event_id: "ev-past",
        assignee_type: "staff",
        assignee_id: "adm-1",
        assignee_name: "Harmony",
        role_template: "coordinator",
        role_title: "Điều phối hiện trường (Trưởng ca)",
        call_time: "18:30",
        end_time: "22:00",
        checklist_json: JSON.stringify([{ id: "c1", text: "18:30 · Brief", done: false }]),
        can_checkin: 1,
        can_overview: 1,
        status: "checked_in",
      },
      {
        id: "cr-next",
        event_id: "ev-next",
        assignee_type: "staff",
        assignee_id: "adm-1",
        assignee_name: "Harmony",
        role_template: "checkin",
        role_title: "Ban Lễ tân & Đón khách",
        call_time: "18:30",
        end_time: "21:00",
        checklist_json: JSON.stringify([{ id: "c2", text: "18:30 · Mở bàn", done: false }]),
        can_checkin: 1,
        status: "assigned",
      },
    ],
    tasks: [
      {
        id: "tsk-closed-before",
        title: "Chuẩn bị ghế cho buổi cũ",
        event_id: "ev-past",
        phase: "before",
        department: "Ban Sự Kiện",
        assignee_type: "staff",
        assignee_id: "adm-1",
        assignee_name: "Harmony",
        status: "todo",
        priority: "normal",
        due_at: "2026-11-28",
      },
      {
        id: "tsk-closed-after",
        title: "Trả ảnh lên Kho Ảnh sau buổi",
        event_id: "ev-past",
        phase: "after",
        department: "Ban Hình Ảnh",
        assignee_type: "staff",
        assignee_id: "adm-1",
        assignee_name: "Harmony",
        status: "todo",
        priority: "high",
        due_at: "2027-01-20",
      },
      {
        id: "tsk-next-before",
        title: "Mở form giữ chỗ buổi mới",
        event_id: "ev-next",
        phase: "before",
        department: "Ban Sự Kiện",
        assignee_type: "staff",
        assignee_id: "adm-1",
        assignee_name: "Harmony",
        status: "in_progress",
        priority: "normal",
        due_at: "2027-01-10",
      },
    ],
  });

  const cookieHeader = "holarise_session=raw-token";
  const env = { DB: db, SOLE_ADMIN_PREFIX: "lead" };

  // 1. /api/member/crew sorts active shift first and flags finished shift
  const crewRes = await memberCrewGet({
    request: new Request("https://holarise.org/api/member/crew", { headers: { Cookie: cookieHeader } }),
    env,
  });
  const crewData = await crewRes.json();
  assert.equal(crewData.ok, true);
  assert.equal(crewData.activeCount, 1);
  assert.equal(crewData.items[0].id, "cr-next");
  assert.equal(crewData.items[0].eventFinished, false);
  assert.equal(crewData.items[1].id, "cr-past");
  assert.equal(crewData.items[1].eventFinished, true);

  // 2. /api/member/tasks marks closed-event 'before' task as isClosedEventLiveTask, keeps 'after' active
  const memTasksRes = await memberTasksGet({
    request: new Request("https://holarise.org/api/member/tasks", { headers: { Cookie: cookieHeader } }),
    env,
  });
  const memTasksData = await memTasksRes.json();
  assert.equal(memTasksData.ok, true);
  const tClosedBefore = memTasksData.items.find((t) => t.id === "tsk-closed-before");
  const tClosedAfter = memTasksData.items.find((t) => t.id === "tsk-closed-after");
  assert.equal(tClosedBefore.isClosedEventLiveTask, true);
  assert.equal(tClosedAfter.isClosedEventLiveTask, false);
  assert.equal(memTasksData.serviceRecord.openTasks, 2); // after + next-before, NOT closed-before

  // 3. /api/admin/tasks excludes closed-event pre/live tasks from active counts & returns crewSummaryByEvent
  const admTasksRes = await adminTasksGet({
    request: new Request("https://holarise.org/api/admin/tasks", { headers: { Cookie: cookieHeader } }),
    env,
  });
  const admTasksData = await admTasksRes.json();
  assert.equal(admTasksData.ok, true);
  assert.equal(admTasksData.counts.closedArchived, 1);
  assert.equal(admTasksData.counts.todo, 1); // only tsk-closed-after
  assert.equal(admTasksData.counts.in_progress, 1); // tsk-next-before
  assert.equal(admTasksData.counts.overdue, 0); // closed-event before task is not nagging as overdue
  assert.equal(admTasksData.crewSummaryByEvent["ev-next"].total, 1);
});

test("dist/assets/js files stay synced with active-shift filtering and grouped task view", () => {
  const ngvDist = fs.readFileSync(path.join(ROOT, "dist/assets/js/admin-ngv.js"), "utf8");
  const mgrDist = fs.readFileSync(path.join(ROOT, "dist/assets/js/admin-manager.js"), "utf8");
  assert.ok(ngvDist.includes("function isShiftFinished"), "admin-ngv.js dist missing isShiftFinished");
  assert.ok(mgrDist.includes("mgr-task-groups"), "admin-manager.js dist missing grouped task view");
  assert.ok(mgrDist.includes("data-mgr-open-crew"), "admin-manager.js dist missing crew bridge button");
});
