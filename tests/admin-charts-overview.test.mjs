import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import { onRequestPost as publicRegPost } from "../functions/api/registrations.js";
import { onRequestPatch as adminRegPatch } from "../functions/api/admin/registrations/[id]/index.js";
import { onRequestPost as adminTasksPost } from "../functions/api/admin/tasks/index.js";
import { onRequestGet as adminOverviewGet } from "../functions/api/admin/overview.js";
import { onRequestPost as adminUsersPost } from "../functions/api/admin/users/index.js";
import { onRequestPost as authLogin } from "../functions/api/auth/login.js";

const ROOT = process.cwd();

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  const migrations = [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0004_holaheart_first_event.sql",
    "migrations/0005_cuoc_doi_cua_cha_event.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0008_cms_members_and_reflections.sql",
    "migrations/0010_admin_passkeys_and_profile.sql",
    "migrations/0011_event_seats_and_slugs.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0018_event_zalo_url.sql",
    "migrations/0019_event_memory_stage.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0025_companion_chat_and_capabilities.sql",
    "migrations/0026_holarise_manager_rbac_tasks_audit.sql",
    "migrations/0027_manager_pro_invites_review_resources.sql",
    "migrations/0028_unified_feedback_inbox.sql",
  ];
  for (const file of migrations) {
    db.exec(fs.readFileSync(path.join(ROOT, file), "utf8"));
  }
  class Stmt {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...params) {
      return new Stmt(this.sql, params);
    }
    async first() {
      return db.prepare(this.sql).get(...this.params) ?? null;
    }
    async all() {
      return { results: db.prepare(this.sql).all(...this.params) };
    }
    async run() {
      const r = db.prepare(this.sql).run(...this.params);
      return { success: true, meta: { changes: Number(r.changes || 0) } };
    }
  }
  return {
    rawDb: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function makeReq(urlPath, { method = "GET", body, cookie = "", ip = "10.0.9.1" } = {}) {
  const headers = new Headers({
    Origin: "https://holarise.org",
    "CF-Connecting-IP": ip,
  });
  if (cookie) headers.set("Cookie", cookie);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request(`https://holarise.org${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractCookie(res) {
  return (res.headers.get("Set-Cookie") || "").split(";")[0] || "";
}

test("Overview Charts API: live 30-day trend, event fill/show-up, pillar & task breakdowns, zero PII & strict RBAC", async () => {
  const DB = createMockD1();
  const env = { DB, SOLE_ADMIN_PREFIX: "203int64" };
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";

  // 1. Bootstrap super admin
  const boot = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { name: "Chủ nhiệm HolaRise", email: "203int64@holarise.org", password: "SuperPassword123!" },
    }),
    env,
  });
  assert.equal(boot.status, 201);
  const adminCookie = extractCookie(boot);

  await DB.prepare("UPDATE events SET date = date('now', '+2 days'), kind = 'upcoming' WHERE id = ?").bind(eventId).run();
  // 2. Seed 2 public registrations & mark 1 as attended
  const r1 = await publicRegPost({
    request: makeReq("/api/registrations", {
      method: "POST",
      ip: "10.9.1.1",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: "Lê Hoàng Nam",
        phone: "0988777666",
        email: "nam@example.com",
      },
    }),
    env,
  });
  assert.equal(r1.status, 201);
  const reg1Id = (await r1.json()).id;

  const r2 = await publicRegPost({
    request: makeReq("/api/registrations", {
      method: "POST",
      ip: "10.9.1.2",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: "Nguyễn Thu Trang",
        phone: "0977666555",
        email: "trang@example.com",
      },
    }),
    env,
  });
  assert.equal(r2.status, 201);

  const markAttended = await adminRegPatch({
    params: { id: reg1Id },
    request: makeReq(`/api/admin/registrations/${reg1Id}`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { status: "attended" },
    }),
    env,
  });
  assert.equal(markAttended.status, 200);

  // 3. Seed 1 ops task
  const taskRes = await adminTasksPost({
    request: makeReq("/api/admin/tasks", {
      method: "POST",
      cookie: adminCookie,
      body: {
        title: "Tổng hợp hình ảnh sau buổi gặp",
        department: "event_ops",
        eventId,
        phase: "after",
        status: "in_progress",
      },
    }),
    env,
  });
  assert.equal(taskRes.status, 201);

  // 4. Fetch /api/admin/overview as Super Admin
  const ovRes = await adminOverviewGet({
    request: makeReq("/api/admin/overview", { cookie: adminCookie }),
    env,
  });
  assert.equal(ovRes.status, 200);
  const ov = await ovRes.json();
  assert.equal(ov.ok, true);
  assert.ok(ov.charts, "overview must include charts payload");
  assert.equal(ov.charts.registrationTrend30d.length, 30, "must return 30 zero-filled daily points");

  const trendSumReg = ov.charts.registrationTrend30d.reduce((a, b) => a + b.registered, 0);
  const trendSumAtt = ov.charts.registrationTrend30d.reduce((a, b) => a + b.attended, 0);
  assert.equal(trendSumReg, 2);
  assert.equal(trendSumAtt, 1);

  const evMetric = ov.charts.eventPerformance.find((e) => e.id === eventId);
  assert.ok(evMetric, "seeded event must appear in eventPerformance");
  assert.equal(evMetric.booked, 2);
  assert.equal(evMetric.attended, 1);
  assert.equal(evMetric.showupRate, 50);

  assert.equal(ov.charts.pillarBreakdown.length, 3);
  assert.equal(ov.charts.taskBreakdown.inProgress, 1);
  assert.equal(ov.charts.registrationStatus.attended, 1);
  assert.equal(ov.charts.registrationStatus.new, 1);

  // Zero-PII check inside charts object
  const chartsJson = JSON.stringify(ov.charts);
  assert.ok(!chartsJson.includes("0988777666"), "charts payload must never leak phone numbers");
  assert.ok(!chartsJson.includes("nam@example.com"), "charts payload must never leak emails");

  // 5. RBAC isolation: create a content_editor staff who has overview.read but lacks registrations.read
  const createEditor = await adminUsersPost({
    request: makeReq("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      body: {
        name: "Biên tập Nội dung",
        email: "content.editor@holarise.org",
        password: "EditorPassword123!",
        role: "content_editor",
      },
    }),
    env,
  });
  assert.equal(createEditor.status, 201);

  const editorLogin = await authLogin({
    request: makeReq("/api/auth/login", {
      method: "POST",
      body: { email: "content.editor@holarise.org", password: "EditorPassword123!" },
    }),
    env,
  });
  assert.equal(editorLogin.status, 200);
  const editorCookie = extractCookie(editorLogin);

  const editorOvRes = await adminOverviewGet({
    request: makeReq("/api/admin/overview", { cookie: editorCookie }),
    env,
  });
  assert.equal(editorOvRes.status, 200);
  const editorOv = await editorOvRes.json();
  assert.deepEqual(editorOv.charts.registrationTrend30d, [], "content_editor must not receive registration trend");
  assert.equal(editorOv.charts.registrationStatus, null, "content_editor must not receive registration status breakdown");
});

test("Admin Static Build & Chart.js v4 Vendor Integrity", () => {
  const adminHtmlPath = path.join(ROOT, "dist/admin/index.html");
  const vendorPath = path.join(ROOT, "dist/assets/vendor/chart.umd.min.js");
  const enginePath = path.join(ROOT, "dist/assets/js/admin-charts.js");
  assert.ok(fs.existsSync(adminHtmlPath), "dist/admin/index.html must exist");
  assert.ok(fs.existsSync(vendorPath), "dist/assets/vendor/chart.umd.min.js must exist");
  assert.ok(fs.existsSync(enginePath), "dist/assets/js/admin-charts.js must exist");

  const html = fs.readFileSync(adminHtmlPath, "utf8");
  assert.ok(html.includes("/assets/js/admin-charts.js"), "admin HTML must load admin-charts.js");
  assert.ok(html.includes('id="an-audience-charts"'), "Analytics audience donut container must exist");
  assert.ok(html.includes('id="an-funnel-chart-wrap"'), "Analytics funnel chart container must exist");
  assert.ok(html.includes('id="an-psi-chart-wrap"'), "Analytics PSI history chart container must exist");

  // Public homepage must NOT load Chart.js or admin-charts.js (+0 KB public footprint)
  const homeHtml = fs.readFileSync(path.join(ROOT, "dist/index.html"), "utf8");
  assert.ok(!homeHtml.includes("chart.umd.min.js"), "Public homepage must not load Chart.js");
  assert.ok(!homeHtml.includes("admin-charts.js"), "Public homepage must not load admin-charts.js");
});
