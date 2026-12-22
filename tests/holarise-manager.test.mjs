import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { onRequest as edgeMiddleware } from "../functions/_middleware.js";
import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import { onRequestPost as authLogin } from "../functions/api/auth/login.js";
import { onRequestGet as authStatus } from "../functions/api/auth/status.js";
import { onRequestGet as authGoogleStart } from "../functions/api/auth/google.js";
import { onRequestGet as googleCallback } from "../functions/api/member/auth/google/callback.js";
import { onRequestPost as authChangePw } from "../functions/api/auth/change-password.js";
import { onRequestPost as pkRegOpts } from "../functions/api/auth/passkey/register-options.js";
import { onRequestPost as pkRegVerify } from "../functions/api/auth/passkey/register-verify.js";
import { onRequestPost as pkLoginOpts } from "../functions/api/auth/passkey/login-options.js";
import { onRequestPost as pkLoginVerify } from "../functions/api/auth/passkey/login-verify.js";
import { onRequestGet as usersGet, onRequestPost as usersPost } from "../functions/api/admin/users/index.js";
import { onRequestPatch as userPatch } from "../functions/api/admin/users/[id].js";
import { onRequestGet as overviewGet } from "../functions/api/admin/overview.js";
import { onRequestGet as timelineGet } from "../functions/api/admin/timeline.js";
import { onRequestGet as tasksGet, onRequestPost as tasksPost } from "../functions/api/admin/tasks/index.js";
import { onRequestPatch as taskPatch, onRequestDelete as taskDelete } from "../functions/api/admin/tasks/[id].js";
import { onRequestPost as playbookPost } from "../functions/api/admin/tasks/playbook.js";
import { onRequestGet as auditGet } from "../functions/api/admin/audit.js";
import { onRequestPost as eventsPost } from "../functions/api/admin/events/index.js";
import { onRequestDelete as eventDelete } from "../functions/api/admin/events/[id].js";
import { onRequestGet as postsGet, onRequestPost as postsPost } from "../functions/api/admin/posts/index.js";
import { onRequestPut as postPut, onRequestDelete as postDelete } from "../functions/api/admin/posts/[id].js";
import { onRequestGet as checkinGet } from "../functions/api/member/checkin.js";
import { onRequestGet as regsGet } from "../functions/api/admin/registrations/index.js";
import { onRequestGet as regsExport } from "../functions/api/admin/registrations/export.js";
import { onRequestGet as membersGet, onRequestPost as membersPost } from "../functions/api/admin/members/index.js";
import {
  onRequestGet as memberDetailGet,
  onRequestPatch as memberDetailPatch,
  onRequestDelete as memberDetailDelete,
} from "../functions/api/admin/members/[id].js";
import { onRequestPost as memberActionsPost } from "../functions/api/admin/members/[id]/actions.js";
import { onRequestPost as photoApprove } from "../functions/api/admin/photos/[id]/approve.js";
import { onRequestPost as memberRegister } from "../functions/api/member/auth/register.js";
import { onRequestGet as memberTasksGet, onRequestPatch as memberTasksPatch } from "../functions/api/member/tasks.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0004_holaheart_first_event.sql",
    "migrations/0005_cuoc_doi_cua_cha_event.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0008_cms_members_and_reflections.sql",
    "migrations/0010_admin_passkeys_and_profile.sql",
    "migrations/0011_event_seats_and_slugs.sql",
    "migrations/0012_fix_media_role_and_tables.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0017_member_photo_contributions.sql",
    "migrations/0018_event_zalo_url.sql",
    "migrations/0019_event_memory_stage.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0021_video_media_support.sql",
    "migrations/0025_companion_chat_and_capabilities.sql",
    "migrations/0026_holarise_manager_rbac_tasks_audit.sql",
  ]) {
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

function makeReq(urlPath, { method = "GET", body, cookie = "", ip = "10.0.0.1" } = {}) {
  const headers = new Headers({
    Origin: "https://holarise.org",
    "CF-Connecting-IP": ip,
  });
  if (cookie) headers.set("Cookie", cookie);
  let payload;
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
    payload = JSON.stringify(body);
  }
  return new Request(`https://holarise.org${urlPath}`, { method, headers, body: payload });
}

function extractCookie(res, name) {
  const raw = res.headers.get("Set-Cookie") || "";
  const m = raw.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

test("Edge middleware redirects /manager and /manager/ to /admin/ (301)", async () => {
  const res = await edgeMiddleware({
    request: new Request("https://holarise.org/manager/?tab=timeline"),
    next: async () => new Response("ok"),
  });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://holarise.org/admin/?tab=timeline");
});

test("HolaRise Manager: 6-Role RBAC matrix, Maker-Checker posts & media, Tasks/Playbook, Timeline, CTV bridge & Audit Log", async () => {
  const d1 = createMockD1();
  const env = { DB: d1 };

  // 1. Bootstrap Sole Super Admin (203int64)
  const boot = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { email: "203int64@holarise.org", name: "Chủ nhiệm Hola", password: "SuperPassword123!" },
    }),
    env,
  });
  assert.equal(boot.status, 201);
  const superCookie = extractCookie(boot, "holarise_session");

  // 2. Super Admin cannot create a second super_admin (403 ADMIN_LOCKED)
  const blockedSuper = await usersPost({
    request: makeReq("/api/admin/users", {
      method: "POST",
      cookie: superCookie,
      body: { email: "fake@holarise.org", name: "Fake", role: "super_admin", password: "Password123!" },
    }),
    env,
  });
  assert.equal(blockedSuper.status, 403);

  // 3. Super Admin creates all 5 delegated staff roles across 4 departments
  const staffSpecs = [
    { key: "ops", email: "ops@holarise.org", name: "Minh Ops", role: "event_ops", department: "Ban Sự Kiện" },
    { key: "editor", email: "editor@holarise.org", name: "Lan Editor", role: "content_editor", department: "Ban Nội Dung" },
    { key: "cctv", email: "cctv@holarise.org", name: "Huy Content CTV", role: "content_ctv", department: "Ban Nội Dung" },
    { key: "mman", email: "mman@holarise.org", name: "Tú Media Lead", role: "media_manager", department: "Ban Hình Ảnh" },
    { key: "mctv", email: "mctv@holarise.org", name: "An Media CTV", role: "media_ctv", department: "Ban Hình Ảnh" },
  ];

  const staff = {};
  let ipIdx = 10;
  for (const spec of staffSpecs) {
    const cr = await usersPost({
      request: makeReq("/api/admin/users", {
        method: "POST",
        cookie: superCookie,
        body: { ...spec, password: "StaffPassword123!" },
      }),
      env,
    });
    assert.equal(cr.status, 201, `creating ${spec.role} failed`);
    const created = (await cr.json()).item;
    assert.equal(created.department, spec.department);

    const lg = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        ip: `10.0.0.${ipIdx++}`,
        body: { email: spec.email, password: "StaffPassword123!" },
      }),
      env,
    });
    assert.equal(lg.status, 200);
    const lgData = await lg.json();
    staff[spec.key] = {
      id: created.id,
      cookie: extractCookie(lg, "holarise_session"),
      loginData: lgData,
    };
  }

  // Verify auth/status capability flags
  assert.equal(staff.ops.loginData.canAccessManager, true);
  assert.equal(staff.cctv.loginData.canAccessManager, true);
  assert.equal(staff.mman.loginData.canAccessManager, true);
  assert.equal(staff.mctv.loginData.canAccessManager, false);
  assert.equal(staff.mctv.loginData.canAccessMedia, true);

  const stOps = await (await authStatus({ request: makeReq("/api/auth/status", { cookie: staff.ops.cookie }), env })).json();
  assert.equal(stOps.canAccessManager, true);
  assert.equal(stOps.user.canonicalRole, "event_ops");
  assert.equal(stOps.user.department, "Ban Sự Kiện");

  // 4. Event Ops: creates event + runs 1-Click Playbook (idempotent!) + blocked from PII CSV export & users/audit/delete
  const evRes = await eventsPost({
    request: makeReq("/api/admin/events", {
      method: "POST",
      cookie: staff.ops.cookie,
      body: {
        kind: "upcoming",
        type: "HolaGreen · Sinh thái",
        title: "HolaGreen · Dọn Rác Tuyến Đường Bộ Tân Xã",
        date: "2027-05-15",
        time: "07:00 – 09:30",
        location: "Tuyến đường bộ quanh đồi Tân Xã, Hòa Lạc",
        fee: "Miễn phí",
        zaloGroupUrl: "https://zalo.me/g/holagreen-2027",
        summary: "Buổi sáng cuối tuần cùng sinh viên Hòa Lạc dọn sạch tuyến đường bộ và phân loại rác tái chế.",
        filters: ["sach"],
      },
    }),
    env,
  });
  assert.equal(evRes.status, 201);
  const ev = (await evRes.json()).item;

  // Ops cannot delete event, export PII CSV, manage users, or read audit log
  assert.equal((await eventDelete({ request: makeReq(`/api/admin/events/${ev.id}`, { method: "DELETE", cookie: staff.ops.cookie }), params: { id: ev.id }, env })).status, 403);
  assert.equal((await regsExport({ request: makeReq("/api/admin/registrations/export", { cookie: staff.ops.cookie }), env })).status, 403);
  assert.equal((await usersGet({ request: makeReq("/api/admin/users", { cookie: staff.ops.cookie }), env })).status, 403);
  assert.equal((await auditGet({ request: makeReq("/api/admin/audit", { cookie: staff.ops.cookie }), env })).status, 403);
  assert.equal((await regsGet({ request: makeReq("/api/admin/registrations", { cookie: staff.ops.cookie }), env })).status, 200);

  const checkinList = ({ cookie }) => checkinGet({ request: makeReq("/api/member/checkin?eventId=" + ev.id, { cookie }), env });
  const scopeList = ({ cookie }, scope) => regsGet({ request: makeReq("/api/admin/registrations?scope=" + scope, { cookie }), env });
  assert.equal((await checkinList(staff.ops)).status, 200);
  assert.equal((await checkinList(staff.cctv)).status, 403);
  assert.equal((await scopeList(staff.ops, "other")).status, 403);
  assert.equal((await scopeList(staff.ops, "proposals")).status, 200);
  assert.equal((await scopeList(staff.editor, "proposals")).status, 403);
  assert.equal((await checkinList(staff.editor)).status, 403);
  const setRole = d1.rawDb.prepare("UPDATE admin_users SET role = ? WHERE id = ?");
  setRole.run("editor", staff.editor.id);
  assert.equal((await checkinList(staff.editor)).status, 403, "legacy content editor cannot access check-in");
  setRole.run("content_editor", staff.editor.id);

  // 1-Click Playbook generates 6 tasks; 2nd run is idempotent (0 new, 6 skipped)
  const pb1 = await playbookPost({
    request: makeReq("/api/admin/tasks/playbook", { method: "POST", cookie: staff.ops.cookie, body: { eventId: ev.id } }),
    env,
  });
  assert.equal(pb1.status, 201);
  const pb1Data = await pb1.json();
  assert.equal(pb1Data.createdCount, 6);
  assert.equal(pb1Data.skippedCount, 0);
  assert.equal(pb1Data.items[0].zaloUrl, "https://zalo.me/g/holagreen-2027");

  const pb2 = await playbookPost({
    request: makeReq("/api/admin/tasks/playbook", { method: "POST", cookie: staff.ops.cookie, body: { eventId: ev.id } }),
    env,
  });
  assert.equal(pb2.status, 200);
  const pb2Data = await pb2.json();
  assert.equal(pb2Data.createdCount, 0);
  assert.equal(pb2Data.skippedCount, 6);

  // 5. Editorial Maker-Checker: Content CTV cannot publish, can submit pending_review; Content Editor approves & publishes
  // Privacy check: Content CTV cannot read registrations & gets empty recentRegistrations in overview
  assert.equal((await regsGet({ request: makeReq("/api/admin/registrations", { cookie: staff.cctv.cookie }), env })).status, 403);
  const cctvOverview = await (await overviewGet({ request: makeReq("/api/admin/overview", { cookie: staff.cctv.cookie }), env })).json();
  assert.deepEqual(cctvOverview.recentRegistrations, []);

  const blockedPub = await postsPost({
    request: makeReq("/api/admin/posts", {
      method: "POST",
      cookie: staff.cctv.cookie,
      body: {
        title: "Nhật ký buổi sáng xanh trên đường mòn Tân Xã",
        category: "HolaGreen · Sạch",
        date: "2027-05-16",
        excerpt: "Ghi chép ngắn từ buổi sáng thu gom rác tái chế cùng 25 bạn trẻ Hòa Lạc.",
        content: ["Buổi sớm nắng nhẹ dọc con đường đất đỏ Tân Xã."],
        status: "published",
      },
    }),
    env,
  });
  assert.equal(blockedPub.status, 403);

  const pendingPostRes = await postsPost({
    request: makeReq("/api/admin/posts", {
      method: "POST",
      cookie: staff.cctv.cookie,
      body: {
        title: "Nhật ký buổi sáng xanh trên đường mòn Tân Xã",
        category: "HolaGreen · Sạch",
        date: "2027-05-16",
        excerpt: "Ghi chép ngắn từ buổi sáng thu gom rác tái chế cùng 25 bạn trẻ Hòa Lạc.",
        content: ["Buổi sớm nắng nhẹ dọc con đường đất đỏ Tân Xã."],
        status: "pending_review",
      },
    }),
    env,
  });
  assert.equal(pendingPostRes.status, 201);
  const pendingPost = (await pendingPostRes.json()).item;
  assert.equal(pendingPost.status, "pending_review");
  assert.equal(pendingPost.submittedBy, "Huy Content CTV");

  // Unified Timeline surfaces pending_review post and event task summary
  const tlRes = await timelineGet({ request: makeReq("/api/admin/timeline", { cookie: staff.editor.cookie }), env });
  assert.equal(tlRes.status, 200);
  const tlData = await tlRes.json();
  assert.ok(tlData.queues.pendingPosts.some((p) => p.id === pendingPost.id));
  const evTimeline = tlData.eventTimelines.find((e) => e.id === ev.id);
  assert.equal(evTimeline.taskSummary.total, 6);

  // Content Editor publishes the submitted post; cannot delete post (super_admin only)
  const pubRes = await postPut({
    request: makeReq(`/api/admin/posts/${pendingPost.id}`, {
      method: "PUT",
      cookie: staff.editor.cookie,
      body: {
        title: pendingPost.title,
        slug: pendingPost.slug,
        category: pendingPost.category,
        date: pendingPost.date,
        excerpt: pendingPost.excerpt,
        content: pendingPost.content,
        status: "published",
      },
    }),
    params: { id: pendingPost.id },
    env,
  });
  assert.equal(pubRes.status, 200);
  const pubPost = (await pubRes.json()).item;
  assert.equal(pubPost.status, "published");
  assert.equal(pubPost.reviewedBy, "Lan Editor");
  assert.ok(pubPost.reviewedAt);

  assert.equal((await postDelete({ request: makeReq(`/api/admin/posts/${pendingPost.id}`, { method: "DELETE", cookie: staff.editor.cookie }), params: { id: pendingPost.id }, env })).status, 403);
  assert.equal((await postsGet({ request: makeReq("/api/admin/posts?status=published", { cookie: staff.editor.cookie }), env })).status, 200);

  // 6. Media Maker-Checker: Media CTV cannot approve pending photo; Media Manager approves with Safeguarding flag
  const now = new Date().toISOString();
  await d1.prepare("INSERT INTO media_albums (id, slug, title, status, created_at, updated_at) VALUES ('alb-m1', 'holagreen-test', 'HolaGreen Test', 'published', ?, ?)").bind(now, now).run();
  await d1.prepare("INSERT INTO media_photos (id, album_id, url, approval_status, created_at, updated_at) VALUES ('pho-m1', 'alb-m1', '/assets/images/logo-mark.png', 'pending', ?, ?)").bind(now, now).run();

  const ctvApprove = await photoApprove({
    request: makeReq("/api/admin/photos/pho-m1/approve", {
      method: "POST",
      cookie: staff.mctv.cookie,
      body: { action: "approve" },
    }),
    params: { id: "pho-m1" },
    env,
  });
  assert.equal(ctvApprove.status, 403);

  const mgrApprove = await photoApprove({
    request: makeReq("/api/admin/photos/pho-m1/approve", {
      method: "POST",
      cookie: staff.mman.cookie,
      body: { action: "approve", safeguardingChecked: true },
    }),
    params: { id: "pho-m1" },
    env,
  });
  assert.equal(mgrApprove.status, 200);
  assert.equal((await mgrApprove.json()).item.approvalStatus, "approved");

  // 7. Staff Task Ownership & Member CTV Task Bridge (/api/member/tasks)
  const cctvTaskRes = await tasksPost({
    request: makeReq("/api/admin/tasks", {
      method: "POST",
      cookie: staff.editor.cookie,
      body: {
        title: "Soạn tiêu đề song ngữ VN/EN",
        eventId: ev.id,
        phase: "before",
        department: "Ban Nội Dung",
        assigneeType: "staff",
        assigneeId: staff.cctv.id,
        dueAt: "2027-05-12",
      },
    }),
    env,
  });
  assert.equal(cctvTaskRes.status, 201);
  const cctvTask = (await cctvTaskRes.json()).item;

  // Content CTV updates own assigned task -> 200; cannot update someone else's task -> 403; cannot delete -> 403
  const ownUpdate = await taskPatch({
    request: makeReq(`/api/admin/tasks/${cctvTask.id}`, {
      method: "PATCH",
      cookie: staff.cctv.cookie,
      body: { status: "review" },
    }),
    params: { id: cctvTask.id },
    env,
  });
  assert.equal(ownUpdate.status, 200);
  assert.equal((await ownUpdate.json()).item.status, "review");

  const otherTaskId = pb1Data.items[0].id;
  assert.equal(
    (await taskPatch({
      request: makeReq(`/api/admin/tasks/${otherTaskId}`, { method: "PATCH", cookie: staff.cctv.cookie, body: { status: "done" } }),
      params: { id: otherTaskId },
      env,
    })).status,
    403
  );
  assert.equal(
    (await taskDelete({ request: makeReq(`/api/admin/tasks/${cctvTask.id}`, { method: "DELETE", cookie: staff.cctv.cookie }), params: { id: cctvTask.id }, env })).status,
    403
  );

  // Register a Member CTV, assign an ops_task to them, verify /api/member/tasks GET & PATCH
  const memReg = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      ip: "10.0.0.88",
      body: { name: "Nam CTV", email: "nam.ctv@holarise.org", phone: "0912345678", password: "MemberPassword123!" },
    }),
    env,
  });
  assert.equal(memReg.status, 201);
  const memData = await memReg.json();
  const memCookie = extractCookie(memReg, "holarise_member_session");

  const ctvTaskCreate = await tasksPost({
    request: makeReq("/api/admin/tasks", {
      method: "POST",
      cookie: staff.ops.cookie,
      body: {
        title: "Đón người đi một mình tại cổng chính",
        eventId: ev.id,
        phase: "during",
        department: "Ban Sự Kiện",
        assigneeType: "member",
        assigneeId: memData.member.id,
        dueAt: "2027-05-15",
      },
    }),
    env,
  });
  assert.equal(ctvTaskCreate.status, 201);
  const memberTask = (await ctvTaskCreate.json()).item;
  assert.equal(memberTask.assigneeName, "Nam CTV");

  const memTasksList = await (await memberTasksGet({ request: makeReq("/api/member/tasks", { cookie: memCookie }), env })).json();
  assert.equal(memTasksList.items.length, 1);
  assert.equal(memTasksList.items[0].id, memberTask.id);

  const memTaskDone = await memberTasksPatch({
    request: makeReq("/api/member/tasks", {
      method: "PATCH",
      cookie: memCookie,
      body: { taskId: memberTask.id, status: "done" },
    }),
    env,
  });
  assert.equal(memTaskDone.status, 200);
  assert.equal((await memTaskDone.json()).item.status, "done");

  // 8. Super Admin updates staff department/role, exports PII CSV, and inspects full Audit Trail
  const patchStaff = await userPatch({
    request: makeReq(`/api/admin/users/${staff.mctv.id}`, {
      method: "PATCH",
      cookie: superCookie,
      body: { role: "media_manager", department: "Ban Hình Ảnh" },
    }),
    params: { id: staff.mctv.id },
    env,
  });
  assert.equal(patchStaff.status, 200);
  assert.equal((await patchStaff.json()).item.canonicalRole, "media_manager");

  const csvRes = await regsExport({ request: makeReq("/api/admin/registrations/export", { cookie: superCookie }), env });
  assert.equal(csvRes.status, 200);

  const auditRes = await auditGet({ request: makeReq("/api/admin/audit?limit=100", { cookie: superCookie }), env });
  assert.equal(auditRes.status, 200);
  const auditItems = (await auditRes.json()).items;
  const actions = new Set(auditItems.map((a) => a.action));
  assert.ok(actions.has("user.create"));
  assert.ok(actions.has("user.update"));
  assert.ok(actions.has("task.playbook_generated"));
  assert.ok(actions.has("post.publish"));
  assert.ok(actions.has("media.approved"));
  assert.ok(actions.has("registrations.export_pii"));
  assert.ok(actions.has("member.task_update"));

  // Check tasks filter list works cleanly
  const filteredTasks = await (await tasksGet({ request: makeReq(`/api/admin/tasks?eventId=${ev.id}&department=Ban+N%E1%BB%99i+Dung`, { cookie: staff.editor.cookie }), env })).json();
  assert.ok(filteredTasks.items.length >= 3);

  // ── Independent Members RBAC: media_manager can read + grant albums, blocked from mutating profiles ──
  const mmanList = await membersGet({ request: makeReq("/api/admin/members", { cookie: staff.mman.cookie }), env });
  assert.equal(mmanList.status, 200);
  const memberItems = (await mmanList.json()).items;
  assert.ok(memberItems.length >= 1);
  const targetMemberId = memberItems[0].id;

  const mmanDetail = await memberDetailGet({
    request: makeReq(`/api/admin/members/${targetMemberId}`, { cookie: staff.mman.cookie }),
    params: { id: targetMemberId },
    env,
  });
  assert.equal(mmanDetail.status, 200);

  const mmanGrant = await memberActionsPost({
    request: makeReq(`/api/admin/members/${targetMemberId}/actions`, {
      method: "POST",
      cookie: staff.mman.cookie,
      body: { action: "set_album_grants", canViewAllMedia: true, albumIds: [] },
    }),
    params: { id: targetMemberId },
    env,
  });
  assert.equal(mmanGrant.status, 200);

  const mmanCreateDenied = await membersPost({
    request: makeReq("/api/admin/members", {
      method: "POST",
      cookie: staff.mman.cookie,
      body: { name: "Blocked Member", email: "blocked@holarise.org" },
    }),
    env,
  });
  assert.equal(mmanCreateDenied.status, 403);

  const mmanPatchDenied = await memberDetailPatch({
    request: makeReq(`/api/admin/members/${targetMemberId}`, {
      method: "PATCH",
      cookie: staff.mman.cookie,
      body: { name: "Tampered Name" },
    }),
    params: { id: targetMemberId },
    env,
  });
  assert.equal(mmanPatchDenied.status, 403);

  const mmanDeleteDenied = await memberDetailDelete({
    request: makeReq(`/api/admin/members/${targetMemberId}`, { method: "DELETE", cookie: staff.mman.cookie }),
    params: { id: targetMemberId },
    env,
  });
  assert.equal(mmanDeleteDenied.status, 403);

  const mmanRevokeDenied = await memberActionsPost({
    request: makeReq(`/api/admin/members/${targetMemberId}/actions`, {
      method: "POST",
      cookie: staff.mman.cookie,
      body: { action: "revoke_sessions" },
    }),
    params: { id: targetMemberId },
    env,
  });
  assert.equal(mmanRevokeDenied.status, 403);

  const editorMembersDenied = await membersGet({ request: makeReq("/api/admin/members", { cookie: staff.editor.cookie }), env });
  assert.equal(editorMembersDenied.status, 403);

  // Verify Clean 12 IA, unified Work/Settings hubs, Cmd+K palette & zero duplicate user box in built admin output
  const adminHtml = fs.readFileSync(path.join(ROOT, "dist/admin/index.html"), "utf8");
  assert.ok(adminHtml.includes('id="panel-reflections"'), "reflections should have its own top-level panel");
  assert.ok(adminHtml.includes('id="panel-members"'), "members should have its own top-level panel");
  assert.ok(adminHtml.includes('id="panel-feedbacks"'), "feedbacks should have its own top-level panel");
  assert.ok(!adminHtml.includes('id="panel-community"'), "legacy bundled panel-community must be removed");
  assert.ok(!adminHtml.includes('id="panel-timeline"'), "timeline should be unified inside panel-tasks");
  assert.ok(!adminHtml.includes('id="panel-team"'), "team/roles/audit should live inside panel-settings");
  assert.ok(!adminHtml.includes('id="box-users"'), "duplicate #box-users table in settings must be removed");
  assert.ok(adminHtml.includes('id="subtab-work-timeline"'), "unified work panel must expose timeline view");
  assert.ok(adminHtml.includes('id="subtab-team"'), "settings hub must expose single-place team & roles subtab");
  assert.ok(adminHtml.includes('id="cmdk-dialog"'), "native Cmd+K command palette dialog must be present");
});

function toBase64Url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function derToRawEcdsa(derBytes) {
  // Convert ASN.1 DER signature from Node WebCrypto / or pass raw IEEE P1363 directly
  if (derBytes.length === 64) return derBytes;
  let offset = 2;
  const rLen = derBytes[offset + 1];
  offset += 2;
  const r = derBytes.slice(offset, offset + rLen);
  offset += rLen;
  const sLen = derBytes[offset + 1];
  offset += 2;
  const s = derBytes.slice(offset, offset + sLen);
  const out = new Uint8Array(64);
  out.set(r.length > 32 ? r.slice(r.length - 32) : r, 32 - Math.min(32, r.length));
  out.set(s.length > 32 ? s.slice(s.length - 32) : s, 64 - Math.min(32, s.length));
  return out;
}

test("Multi-role Login Screen, Self-Service Password/Passkey for ALL roles & Full RBAC Passkey Payload", async () => {
  const d1 = createMockD1();
  const env = { DB: d1 };

  const boot = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { email: "203int64@holarise.org", name: "Chủ nhiệm Hola", password: "SuperPassword123!" },
    }),
    env,
  });
  assert.equal(boot.status, 201);
  const superCookie = extractCookie(boot, "holarise_session");

  // Create event_ops and content_ctv (previously blocked with 403 on change-password & passkey register!)
  for (const spec of [
    { email: "ops@holarise.org", name: "Minh Ops", role: "event_ops", department: "Ban Sự Kiện" },
    { email: "cctv@holarise.org", name: "Huy Content CTV", role: "content_ctv", department: "Ban Nội Dung" },
  ]) {
    const cr = await usersPost({
      request: makeReq("/api/admin/users", {
        method: "POST",
        cookie: superCookie,
        body: { ...spec, password: "InitPassword123!" },
      }),
      env,
    });
    assert.equal(cr.status, 201);
  }

  const opsLogin = await authLogin({
    request: makeReq("/api/auth/login", {
      method: "POST",
      ip: "10.0.1.1",
      body: { email: "ops@holarise.org", password: "InitPassword123!" },
    }),
    env,
  });
  assert.equal(opsLogin.status, 200);
  const opsCookie = extractCookie(opsLogin, "holarise_session");

  const cctvLogin = await authLogin({
    request: makeReq("/api/auth/login", {
      method: "POST",
      ip: "10.0.1.2",
      body: { email: "cctv@holarise.org", password: "InitPassword123!" },
    }),
    env,
  });
  assert.equal(cctvLogin.status, 200);
  const cctvCookie = extractCookie(cctvLogin, "holarise_session");

  // 1. Both event_ops and content_ctv can change their own password
  const opsChg = await authChangePw({
    request: makeReq("/api/auth/change-password", {
      method: "POST",
      cookie: opsCookie,
      body: { currentPassword: "InitPassword123!", newPassword: "NewOpsPassword123!" },
    }),
    env,
  });
  assert.equal(opsChg.status, 200);

  const cctvChg = await authChangePw({
    request: makeReq("/api/auth/change-password", {
      method: "POST",
      cookie: cctvCookie,
      body: { currentPassword: "InitPassword123!", newPassword: "NewCctvPassword123!" },
    }),
    env,
  });
  assert.equal(cctvChg.status, 200);

  // 2. content_ctv can request Passkey registration options (no longer 403!)
  const cctvPkOpt = await pkRegOpts({
    request: makeReq("/api/auth/passkey/register-options", { method: "POST", cookie: cctvCookie }),
    env,
  });
  assert.equal(cctvPkOpt.status, 200);

  // 3. Full Passkey register + login flow for event_ops returns complete RBAC payload & audit entry
  const regOptRes = await pkRegOpts({
    request: makeReq("/api/auth/passkey/register-options", { method: "POST", cookie: opsCookie }),
    env,
  });
  assert.equal(regOptRes.status, 200);
  const { options: regOpts } = await regOptRes.json();

  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
  const rpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("holarise.org")));
  const authData = new Uint8Array(37);
  authData.set(rpIdHash, 0);
  authData[32] = 0x05; // UP + UV flags
  authData[36] = 1; // signCount = 1

  const regClientData = JSON.stringify({
    type: "webauthn.create",
    challenge: regOpts.challenge,
    origin: "https://holarise.org",
  });
  const credentialId = "cred-ops-multi-role-01";
  const regVerRes = await pkRegVerify({
    request: makeReq("/api/auth/passkey/register-verify", {
      method: "POST",
      cookie: opsCookie,
      body: {
        credentialId,
        publicKeySpki: toBase64Url(spki),
        algorithm: -7,
        clientDataJSON: toBase64Url(new TextEncoder().encode(regClientData)),
        authenticatorData: toBase64Url(authData),
        challenge: regOpts.challenge,
        deviceLabel: "MacBook Ops",
      },
    }),
    env,
  });
  assert.equal(regVerRes.status, 201);

  // Unknown credential returns HTTP 404 for WebAuthn Signal API cleanup
  const unknownOptRes = await pkLoginOpts({
    request: makeReq("/api/auth/passkey/login-options", { method: "POST", ip: "10.0.1.3" }),
    env,
  });
  const { options: unknownOpts } = await unknownOptRes.json();
  const unknownRes = await pkLoginVerify({
    request: makeReq("/api/auth/passkey/login-verify", {
      method: "POST",
      ip: "10.0.1.3",
      body: {
        credentialId: "does-not-exist-cred",
        clientDataJSON: toBase64Url(new TextEncoder().encode("{}")),
        authenticatorData: toBase64Url(authData),
        signature: toBase64Url(new Uint8Array(64)),
        challenge: unknownOpts.challenge,
      },
    }),
    env,
  });
  assert.equal(unknownRes.status, 404);

  // Valid Passkey login for event_ops
  const loginOptRes = await pkLoginOpts({
    request: makeReq("/api/auth/passkey/login-options", { method: "POST", ip: "10.0.1.4" }),
    env,
  });
  const { options: loginOpts } = await loginOptRes.json();
  const loginClientDataBytes = new TextEncoder().encode(
    JSON.stringify({
      type: "webauthn.get",
      challenge: loginOpts.challenge,
      origin: "https://holarise.org",
    })
  );
  const loginAuthData = new Uint8Array(authData);
  loginAuthData[36] = 2; // incremented signCount
  const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", loginClientDataBytes));
  const signedPayload = new Uint8Array(loginAuthData.length + clientDataHash.length);
  signedPayload.set(loginAuthData, 0);
  signedPayload.set(clientDataHash, loginAuthData.length);
  const rawSig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, signedPayload)
  );

  const pkLoginRes = await pkLoginVerify({
    request: makeReq("/api/auth/passkey/login-verify", {
      method: "POST",
      ip: "10.0.1.4",
      body: {
        credentialId,
        clientDataJSON: toBase64Url(loginClientDataBytes),
        authenticatorData: toBase64Url(loginAuthData),
        signature: toBase64Url(derToRawEcdsa(rawSig)),
        challenge: loginOpts.challenge,
      },
    }),
    env,
  });
  assert.equal(pkLoginRes.status, 200);
  const pkBody = await pkLoginRes.json();
  assert.equal(pkBody.isSoleAdmin, false);
  assert.equal(pkBody.canAccessManager, true);
  assert.equal(pkBody.canAccessMedia, true);
  assert.ok(Array.isArray(pkBody.permissions) && pkBody.permissions.includes("events.write"));
  assert.equal(pkBody.user.canonicalRole, "event_ops");
  assert.equal(pkBody.user.roleShortLabel, "Ban Sự Kiện");

  // Audit log recorded passkey_login, passkey_register, and change_password
  const auditRes = await auditGet({
    request: makeReq("/api/admin/audit?limit=20", { cookie: superCookie }),
    env,
  });
  const auditJson = await auditRes.json();
  const actions = new Set((auditJson.items || []).map((l) => l.action));
  assert.ok(actions.has("auth.passkey_login"), "audit log must capture auth.passkey_login");
  assert.ok(actions.has("auth.passkey_register"), "audit log must capture auth.passkey_register");
  assert.ok(actions.has("auth.change_password"), "audit log must capture auth.change_password");

  // 4. Built /admin/ HTML & CSS assertions (no sole-admin leak, unified multi-role UI, Google button, anti-overflow CSS)
  const adminHtml = fs.readFileSync(path.join(ROOT, "dist/admin/index.html"), "utf8");
  const adminCss = fs.readFileSync(path.join(ROOT, "dist/assets/css/admin.css"), "utf8");
  assert.ok(!adminHtml.includes("203int64"), "dist/admin/index.html must NEVER leak sole-admin prefix");
  assert.ok(adminHtml.includes('autocomplete="username webauthn"'), "email input must enable WebAuthn Conditional UI autofill");
  assert.ok(adminHtml.includes('id="btn-google-login"'), "Google Sign-In button must exist on /admin/ login screen");
  assert.ok(adminHtml.includes('href="/api/auth/google"'), "Google button must route to /api/auth/google");
  assert.ok(adminHtml.includes('id="auth-handoff-box"'), "smart handoff view for media_ctv must exist");
  assert.ok(adminHtml.includes('id="account-security-dialog"'), "self-service security dialog for all roles must exist");
  assert.ok(adminHtml.includes('id="btn-open-account-security"'), "sidebar trigger for self-service security must exist");
  assert.ok(adminHtml.includes('class="vault-help"'), "native <details> login help & portal guide must exist");
  assert.match(adminCss, /overflow-x:\s*clip/, "admin.css must prevent horizontal overflow via overflow-x: clip");
  assert.match(adminCss, /grid-template-columns:\s*minmax\(0,\s*1fr\)/, "mobile vault-shell grid must use minmax(0, 1fr)");
});

test("Admin Google OAuth (/api/auth/google -> shared callback): enforces existing active staff only & logs audit", async () => {
  const d1 = createMockD1();
  const env = { DB: d1, GOOGLE_CLIENT_ID: "test-client-id", GOOGLE_CLIENT_SECRET: "test-client-secret" };

  // Status reports googleEnabled accurately
  const stEnabled = await (await authStatus({ request: makeReq("/api/auth/status"), env })).json();
  assert.equal(stEnabled.googleEnabled, true);
  const stDisabled = await (await authStatus({ request: makeReq("/api/auth/status"), env: { DB: d1 } })).json();
  assert.equal(stDisabled.googleEnabled, false);

  // Bootstrap super_admin and add an active event_ops staff account
  const boot = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { email: "203int64@holarise.org", name: "Chủ nhiệm Hola", password: "SuperPassword123!" },
    }),
    env,
  });
  const superCookie = extractCookie(boot, "holarise_session");
  await usersPost({
    request: makeReq("/api/admin/users", {
      method: "POST",
      cookie: superCookie,
      body: { email: "ops.gmail@gmail.com", name: "Linh Ban Sự Kiện", role: "event_ops", department: "Ban Sự Kiện", password: "InitPassword123!" },
    }),
    env,
  });

  // 1. Start Google OAuth for /admin/ -> reuses /api/member/auth/google/callback and stores mode:"admin"
  const startRes = await authGoogleStart({
    request: makeReq("/api/auth/google"),
    env,
  });
  assert.equal(startRes.status, 302);
  const authLoc = new URL(startRes.headers.get("Location"));
  assert.equal(authLoc.origin, "https://accounts.google.com");
  assert.equal(authLoc.searchParams.get("redirect_uri"), "https://holarise.org/api/member/auth/google/callback");
  const stateParam = authLoc.searchParams.get("state");
  const stateCookie = extractCookie(startRes, "holarise_oauth_state");
  assert.ok(stateParam && stateCookie, "OAuth state param and HttpOnly state cookie must be set");

  // Mock Google token + userinfo endpoints
  const origFetch = globalThis.fetch;
  let mockProfile = { email: "stranger@gmail.com", email_verified: true, name: "Stranger" };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "mock-access-token" }), { status: 200 });
    }
    if (u.includes("openidconnect.googleapis.com/v1/userinfo")) {
      return new Response(JSON.stringify(mockProfile), { status: 200 });
    }
    return origFetch(url);
  };

  try {
    // 2. Non-staff Gmail is rejected with google_not_staff and NEVER creates an admin account
    const strangerRes = await googleCallback({
      request: makeReq(`/api/member/auth/google/callback?code=abc&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(strangerRes.status, 302);
    assert.equal(strangerRes.headers.get("Location"), "https://holarise.org/admin/?auth_error=google_not_staff");
    const strangerRow = await d1.prepare("SELECT id FROM admin_users WHERE email = ?").bind("stranger@gmail.com").first();
    assert.equal(strangerRow, null, "must NEVER auto-create admin_users on Google login");

    // 3. Active event_ops staff Gmail signs in cleanly with holarise_session & audit log
    mockProfile = { email: "ops.gmail@gmail.com", email_verified: true, name: "Linh Ban Sự Kiện" };
    const staffRes = await googleCallback({
      request: makeReq(`/api/member/auth/google/callback?code=xyz&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(staffRes.status, 302);
    assert.equal(staffRes.headers.get("Location"), "https://holarise.org/admin/");
    const setCookies = staffRes.headers.getSetCookie ? staffRes.headers.getSetCookie().join("; ") : staffRes.headers.get("Set-Cookie") || "";
    const sessionMatch = setCookies.match(/holarise_session=([^;]+)/);
    assert.ok(sessionMatch && sessionMatch[1], "admin Google login must issue holarise_session cookie");
    assert.ok(!setCookies.includes("holarise_member_session="), "admin Google login must NOT issue member session cookie");

    // Verify session works on /api/auth/status
    const stAfter = await (
      await authStatus({
        request: makeReq("/api/auth/status", { cookie: `holarise_session=${sessionMatch[1]}` }),
        env,
      })
    ).json();
    assert.equal(stAfter.authenticated, true);
    assert.equal(stAfter.canAccessManager, true);
    assert.equal(stAfter.user.canonicalRole, "event_ops");

    // Verify audit log recorded auth.google_login
    const auditJson = await (await auditGet({ request: makeReq("/api/admin/audit?limit=10", { cookie: superCookie }), env })).json();
    assert.ok((auditJson.items || []).some((i) => i.action === "auth.google_login"), "audit log must record auth.google_login");
  } finally {
    globalThis.fetch = origFetch;
  }
});
