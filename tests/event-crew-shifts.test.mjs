import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { renderNgvUpgradeEmailHtml } from "../functions/_lib/manager-notify.js";
import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import { onRequestGet as authGoogleStart } from "../functions/api/auth/google.js";
import { onRequestGet as authInviteGet } from "../functions/api/auth/invite.js";
import { onRequestPost as authLogin } from "../functions/api/auth/login.js";
import { onRequestGet as authStatus } from "../functions/api/auth/status.js";
import { onRequestPost as adminInvitesPost } from "../functions/api/admin/invites/index.js";
import { onRequestGet as adminMembersList } from "../functions/api/admin/members/index.js";
import { onRequestGet as adminMemberDetail } from "../functions/api/admin/members/[id].js";
import { onRequestPost as adminMemberActions } from "../functions/api/admin/members/[id]/actions.js";
import { onRequestPost as adminUsersPost } from "../functions/api/admin/users/index.js";
import { onRequestGet as googleOAuthCallback } from "../functions/api/member/auth/google/callback.js";
import { onRequestPost as memberRegister } from "../functions/api/member/auth/register.js";
import { onRequestPost as memberLogin } from "../functions/api/member/auth/login.js";
import { onRequestGet as memberTasksGet } from "../functions/api/member/tasks.js";
import { onRequestPost as publicRegPost } from "../functions/api/registrations.js";
import {
  onRequestGet as adminCrewGet,
  onRequestPost as adminCrewPost,
  onRequestPatch as adminCrewPatch,
  onRequestDelete as adminCrewDelete,
} from "../functions/api/admin/events/[id]/crew.js";
import {
  onRequestGet as memberCrewGet,
  onRequestPost as memberCrewPost,
} from "../functions/api/member/crew.js";
import {
  onRequestGet as memberCheckinGet,
  onRequestPost as memberCheckinPost,
} from "../functions/api/member/checkin.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function createMockD1({ include0031 = false } = {}) {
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
    "migrations/0012_fix_media_role_and_tables.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0017_member_photo_contributions.sql",
    "migrations/0018_event_zalo_url.sql",
    "migrations/0019_event_memory_stage.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0021_video_media_support.sql",
    "migrations/0025_companion_chat_and_capabilities.sql",
    "migrations/0026_holarise_manager_rbac_tasks_audit.sql",
    "migrations/0027_manager_pro_invites_review_resources.sql",
  ];
  if (include0031) migrations.push("migrations/0031_event_crew_shifts.sql");
  for (const file of migrations) {
    db.exec(fs.readFileSync(path.join(ROOT, file), "utf8"));
  }
  // Keep seeded fixture event in the future relative to wall-clock time so active-shift assertions never expire
  const futureDateIso = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  db.prepare("UPDATE events SET date = ? WHERE id = ?").run(futureDateIso, "holaheart-cuoc-doi-cua-cha-2026-11-29");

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

function makeReq(urlPath, { method = "GET", body, cookie = "", ip = "10.0.2.1" } = {}) {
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
  const raw = res.headers.get("Set-Cookie") || "";
  return raw.split(";")[0] || "";
}

test("Event-Scoped Crew Shifts: Self-heal D1, Run-of-Show for MC, Coordinator Audience Profile, Masked Check-in & Auto-Revoke", async () => {
  // Deliberately omit 0031 to prove idempotent self-heal works out of the box on prod D1!
  const DB = createMockD1({ include0031: false });
  const env = { DB, SOLE_ADMIN_PREFIX: "203int64" };
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";

  // 1. Bootstrap sole admin
  const bootRes = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { name: "Chủ nhiệm HolaRise", email: "203int64@holarise.org", password: "SuperPassword123!" },
    }),
    env,
  });
  assert.equal(bootRes.status, 201);
  const adminCookie = extractCookie(bootRes);

  // 2. Seed 2 public event registrations (different orgs & notes to verify Zero-PII Audience Profile)
  const reg1 = await publicRegPost({
    request: makeReq("/api/registrations", {
      method: "POST",
      ip: "10.1.1.1",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: "Nguyễn Minh Anh",
        phone: "0988118392",
        email: "minhanh@example.com",
        role: "Sinh viên",
        organization: "ĐH FPT Hòa Lạc",
        note: "Mình đi một mình, mong có người đón ở cửa",
      },
    }),
    env,
  });
  assert.equal(reg1.status, 201);

  const reg2 = await publicRegPost({
    request: makeReq("/api/registrations", {
      method: "POST",
      ip: "10.1.1.2",
      body: {
        source: "event_modal",
        eventId,
        activityTitle: 'Workshop "Cuộc Đời Của Cha"',
        fullName: "Trần Quốc Bảo",
        phone: "0977224107",
        email: "baotq@example.com",
        role: "Người đi làm",
        organization: "KCNC Hòa Lạc",
        note: "",
      },
    }),
    env,
  });
  assert.equal(reg2.status, 201);

  // 3. Admin saves Event Run-of-Show Brief (for MC & all crew)
  const briefRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "save_brief",
        programOutline: "19:15 · MC mở vòng tròn\n19:30 · Chia sẻ về Cha\n21:15 · Viết thư tri ân",
        speakerNotes: "Giữ không gian đồng đẳng, không ép phát biểu.",
        meetingPoint: "Mây Lang Thang Cafe, ngõ 2 TTGDQP — có mặt 18:30.",
      },
    }),
    env,
  });
  assert.equal(briefRes.status, 200);
  const briefJson = await briefRes.json();
  assert.match(briefJson.brief.programOutline, /MC mở vòng tròn/);

  // 4. Admin quick-creates CTV 1 (Lễ tân) right inside the Event Crew modal & verifies immediate login
  const qmRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "quick_create_member",
        name: "Ngọc Ánh",
        phone: "0912345678",
        organization: "ĐH FPT",
      },
    }),
    env,
  });
  assert.equal(qmRes.status, 201);
  const qmJson = await qmRes.json();
  assert.ok(qmJson.member.id);
  assert.ok(qmJson.tempPassword);

  const ctv1LoginRes = await memberLogin({
    request: makeReq("/api/member/auth/login", {
      method: "POST",
      ip: "10.2.0.1",
      body: { identifier: "0912345678", password: qmJson.tempPassword },
    }),
    env,
  });
  assert.equal(ctv1LoginRes.status, 200);
  const ctv1Cookie = extractCookie(ctv1LoginRes);

  // Register CTV 2 (MC) & CTV 3 (Điều phối)
  const mcRegRes = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      ip: "10.2.0.2",
      body: { name: "Minh Khôi MC", phone: "0912000111", password: "Password123!" },
    }),
    env,
  });
  assert.equal(mcRegRes.status, 201);
  const mcJson = await mcRegRes.json();
  const mcCookie = extractCookie(mcRegRes);

  const coordRegRes = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      ip: "10.2.0.3",
      body: { name: "Lan Phương Điều phối", phone: "0912000222", password: "Password123!" },
    }),
    env,
  });
  assert.equal(coordRegRes.status, 201);
  const coordJson = await coordRegRes.json();
  const coordCookie = extractCookie(coordRegRes);

  // 5. Admin assigns 3 roles with distinct permission boundaries
  const assignCheckinRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: qmJson.member.id,
        roleTemplate: "checkin",
        roleTitle: "Ban Lễ tân & Đón khách",
        callTime: "18:30",
        endTime: "21:45",
        canCheckin: true,
        canCompanion: true,
        canOverview: false,
        canMedia: false,
        checklistText: "18:30 · Mở bàn lễ tân\n18:45 · Đón khách & check-in",
      },
    }),
    env,
  });
  assert.equal(assignCheckinRes.status, 201);
  const checkinCrewId = (await assignCheckinRes.json()).item.id;

  const assignMcRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: mcJson.member.id,
        roleTemplate: "mc",
        roleTitle: "MC / Dẫn chương trình",
        callTime: "18:45",
        endTime: "21:35",
        canCheckin: false,
        canCompanion: false,
        canOverview: false,
        canMedia: false,
        checklistText: "18:45 · Test mic & rà kịch bản\n19:15 · Mở vòng tròn",
      },
    }),
    env,
  });
  assert.equal(assignMcRes.status, 201);
  const mcCrewId = (await assignMcRes.json()).item.id;

  const assignCoordRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: coordJson.member.id,
        roleTemplate: "coordinator",
        roleTitle: "Điều phối hiện trường",
        callTime: "18:30",
        endTime: "22:00",
        canCheckin: true,
        canCompanion: false,
        canOverview: true,
        canMedia: false,
        checklistText: "18:30 · Brief toàn đội\n19:05 · Chốt sĩ số khai mạc",
      },
    }),
    env,
  });
  assert.equal(assignCoordRes.status, 201);

  // 6. Verify MC view: sees Run-of-Show brief + own checklist + headcount, NO audienceProfile, BLOCKED from check-in PII
  const mcCrewRes = await memberCrewGet({
    request: makeReq("/api/member/crew", { cookie: mcCookie }),
    env,
  });
  assert.equal(mcCrewRes.status, 200);
  const mcShifts = (await mcCrewRes.json()).items;
  assert.equal(mcShifts.length, 1);
  assert.equal(mcShifts[0].roleTitle, "MC / Dẫn chương trình");
  assert.match(mcShifts[0].brief.programOutline, /MC mở vòng tròn/);
  assert.equal(mcShifts[0].headcount.total, 2);
  assert.equal(mcShifts[0].audienceProfile, undefined);
  assert.equal(mcShifts[0].teamRoster, undefined);

  // MC taps "I have arrived" & ticks checklist item 1
  const mcArrived = await memberCrewPost({
    request: makeReq("/api/member/crew", {
      method: "POST",
      cookie: mcCookie,
      body: { crewId: mcCrewId, action: "check_in_shift" },
    }),
    env,
  });
  assert.equal(mcArrived.status, 200);
  assert.equal((await mcArrived.json()).item.status, "checked_in");

  const mcTick = await memberCrewPost({
    request: makeReq("/api/member/crew", {
      method: "POST",
      cookie: mcCookie,
      body: { crewId: mcCrewId, action: "toggle_item", itemId: "chk-1", done: true },
    }),
    env,
  });
  assert.equal(mcTick.status, 200);
  assert.equal((await mcTick.json()).item.checklistDone, 1);

  // MC MUST be 403 on check-in list (strict Nghị định 13)
  const mcCheckinDenied = await memberCheckinGet({
    request: makeReq(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`, { cookie: mcCookie }),
    env,
  });
  assert.equal(mcCheckinDenied.status, 403);

  // 7. Verify Lễ tân (CTV 1): opens privacy-masked Check-in list (only last 4 phone digits) + adds walk-in guest
  const ctv1CheckinList = await memberCheckinGet({
    request: makeReq(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`, { cookie: ctv1Cookie }),
    env,
  });
  assert.equal(ctv1CheckinList.status, 200);
  const ctv1CheckinJson = await ctv1CheckinList.json();
  assert.equal(ctv1CheckinJson.attendees.length, 2);
  const rawPayloadStr = JSON.stringify(ctv1CheckinJson);
  assert.ok(!rawPayloadStr.includes("0988118392"), "Full phone number must NEVER leak to check-in CTV");
  assert.ok(!rawPayloadStr.includes("minhanh@example.com"), "Email must NEVER leak to check-in CTV");
  assert.ok(rawPayloadStr.includes("••••••8392"), "Last 4 digits should be shown masked");

  // Lễ tân adds a walk-in guest at the door
  const walkInRes = await memberCheckinPost({
    request: makeReq("/api/member/checkin", {
      method: "POST",
      cookie: ctv1Cookie,
      body: { eventId, walkInName: "Phạm Đức Huy", walkInOrg: "ĐHQGHN Hòa Lạc", walkInPhone: "0933442218" },
    }),
    env,
  });
  assert.equal(walkInRes.status, 201);
  const walkInJson = await walkInRes.json();
  assert.equal(walkInJson.checkedIn, true);
  assert.equal(walkInJson.maskedPhone, "••••••2218");

  // 8. Verify Điều phối (CTV 3): sees Zero-PII Audience Profile + full Team Roster progress (including MC's arrival & 1/2 checklist!)
  const coordCrewRes = await memberCrewGet({
    request: makeReq("/api/member/crew", { cookie: coordCookie }),
    env,
  });
  assert.equal(coordCrewRes.status, 200);
  const coordShift = (await coordCrewRes.json()).items[0];
  assert.ok(coordShift.audienceProfile, "Coordinator must receive Zero-PII audienceProfile");
  assert.equal(coordShift.audienceProfile.stats.total, 3);
  assert.equal(coordShift.audienceProfile.stats.attended, 1);
  assert.equal(coordShift.audienceProfile.withNotesCount, 1);
  assert.ok(
    coordShift.audienceProfile.byOrganization.some((o) => o.label === "ĐH FPT Hòa Lạc" && o.count === 1),
    "Audience org breakdown must reflect real registrations"
  );
  const coordStr = JSON.stringify(coordShift);
  assert.ok(!coordStr.includes("0988118392") && !coordStr.includes("minhanh@example.com"), "Coordinator overview must be Zero-PII");
  assert.equal(coordShift.teamRoster.length, 3);
  const mcInRoster = coordShift.teamRoster.find((t) => t.roleTitle === "MC / Dẫn chương trình");
  assert.equal(mcInRoster.status, "checked_in");
  assert.equal(mcInRoster.checklistDone, 1);

  // 9. Verify Admin GET /crew returns complete roster + Zalo summary text
  const adminListRes = await adminCrewGet({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, { cookie: adminCookie }),
    env,
  });
  assert.equal(adminListRes.status, 200);
  const adminListJson = await adminListRes.json();
  assert.equal(adminListJson.crew.length, 3);
  assert.match(adminListJson.zaloRosterText, /Ban Lễ tân & Đón khách/);
  assert.match(adminListJson.zaloRosterText, /MC \/ Dẫn chương trình/);
  assert.match(adminListJson.zaloRosterText, /https:\/\/holarise\.org\/admin\//);

  // 10. Multi-role per person in same event: CTV 1 also assigned to Điều phối (canCheckin=true, canOverview=true),
  // removing Lễ tân MUST keep CTV 1's Check-in access active via the second role; removing the second role revokes it!
  const assignSecondRoleRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: qmJson.member.id,
        roleTemplate: "coordinator",
        roleTitle: "Điều phối phụ trách cửa",
        callTime: "18:15",
        endTime: "22:00",
        canCheckin: true,
        canCompanion: false,
        canOverview: true,
        canMedia: false,
      },
    }),
    env,
  });
  assert.equal(assignSecondRoleRes.status, 201);
  const secondCrewId = (await assignSecondRoleRes.json()).item.id;

  const ctv1MultiShifts = await memberCrewGet({
    request: makeReq("/api/member/crew", { cookie: ctv1Cookie }),
    env,
  });
  assert.equal((await ctv1MultiShifts.json()).items.length, 2, "1 person can hold 2 roles in the same event");

  const patchRes = await adminCrewPatch({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "PATCH",
      cookie: adminCookie,
      body: { crewId: checkinCrewId, status: "checked_in" },
    }),
    env,
  });
  assert.equal(patchRes.status, 200);

  // Remove first role (Lễ tân) -> Check-in MUST stay active because second role still grants it
  const delRes = await adminCrewDelete({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew?crewId=${encodeURIComponent(checkinCrewId)}`, {
      method: "DELETE",
      cookie: adminCookie,
    }),
    env,
  });
  assert.equal(delRes.status, 200);

  const stillAllowedRes = await memberCheckinGet({
    request: makeReq(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`, { cookie: ctv1Cookie }),
    env,
  });
  assert.equal(stillAllowedRes.status, 200, "Removing 1 of 2 roles must preserve shared Check-in capability");

  // Remove second role -> Now Check-in MUST be revoked (403)
  const delSecondRes = await adminCrewDelete({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew?crewId=${encodeURIComponent(secondCrewId)}`, {
      method: "DELETE",
      cookie: adminCookie,
    }),
    env,
  });
  assert.equal(delSecondRes.status, 200);

  const revokedRes = await memberCheckinGet({
    request: makeReq(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`, { cookie: ctv1Cookie }),
    env,
  });
  assert.equal(revokedRes.status, 403);

  // 11. Batch multi-person assignment (2 people in Ban Lễ tân, 1 marked ★ Trưởng ban) + Teammates visibility + Media 7-day TTL
  const batchRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        roleTemplate: "checkin",
        roleTitle: "Ban Lễ tân & Đón khách",
        callTime: "18:30",
        endTime: "21:45",
        canCheckin: true,
        canCompanion: true,
        assignees: [
          { type: "member", id: qmJson.member.id, isLead: true },
          { type: "member", id: mcJson.member.id, isLead: false },
        ],
      },
    }),
    env,
  });
  assert.equal(batchRes.status, 201);
  const batchJson = await batchRes.json();
  assert.equal(batchJson.count, 2);

  // Teammate (mcJson) sees BOTH teammates in Ban Lễ tân with Ngọc Ánh marked as ★ Trưởng ban + Floor Coordinator
  const mcViewAfterBatch = await memberCrewGet({
    request: makeReq("/api/member/crew", { cookie: mcCookie }),
    env,
  });
  const mcCheckinShift = (await mcViewAfterBatch.json()).items.find((s) => s.roleTemplate === "checkin");
  assert.ok(mcCheckinShift);
  assert.equal(mcCheckinShift.teammates.length, 2);
  assert.equal(mcCheckinShift.teammates[0].name, "Ngọc Ánh");
  assert.equal(mcCheckinShift.teammates[0].isLead, true);
  assert.ok(mcCheckinShift.coordinators.length >= 1, "Every CTV sees who is the floor coordinator");

  // Media shift grants ephemeral 7-day TTL on `media.portal` (Cloudflare Zero Trust)
  const mediaShiftRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: qmJson.member.id,
        roleTemplate: "media",
        roleTitle: "Ban Truyền thông & Hình ảnh",
        callTime: "18:45",
        canMedia: true,
      },
    }),
    env,
  });
  assert.equal(mediaShiftRes.status, 201);
  const mediaCapRow = await DB.prepare(
    "SELECT expires_at FROM member_capabilities WHERE member_id = ? AND capability = 'media.portal' AND status = 'active' LIMIT 1"
  )
    .bind(qmJson.member.id)
    .first();
  assert.ok(mediaCapRow?.expires_at && mediaCapRow.expires_at.length > 10, "media.portal from event crew must have 7-day auto-expiry");

  // Zalo roster groups station members with ★ Trưởng ban badge
  const finalRosterRes = await adminCrewGet({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, { cookie: adminCookie }),
    env,
  });
  const finalRosterJson = await finalRosterRes.json();
  assert.match(finalRosterJson.zaloRosterText, /★ Ngọc Ánh \(Trưởng ban\)/);

  // 12. Blast notify_all action runs cleanly and reports counts without throwing when email provider is unconfigured
  const notifyAllRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: { action: "notify_all" },
    }),
    env,
  });
  assert.equal(notifyAllRes.status, 200);
  const notifyAllJson = await notifyAllRes.json();
  assert.equal(notifyAllJson.ok, true);
  assert.ok(notifyAllJson.totalShifts >= 4);
});

test("Google Login on /admin/: smart handoff for Event Crew CTV & pending Staff Invite + dual-identity shift resolution", async () => {
  const DB = createMockD1({ include0031: true });
  const env = {
    DB,
    SOLE_ADMIN_PREFIX: "203int64",
    GOOGLE_CLIENT_ID: "test-client-id",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
  };
  const eventId = "holaheart-cuoc-doi-cua-cha-2026-11-29";

  // 1. Bootstrap sole admin
  const bootRes = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { name: "Chủ nhiệm HolaRise", email: "203int64@holarise.org", password: "SuperPassword123!" },
    }),
    env,
  });
  assert.equal(bootRes.status, 201);
  const adminCookie = extractCookie(bootRes);

  // 2. Register a CTV member and assign them to an event shift
  const ctvReg = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      body: { name: "Minh Quân CTV", email: "ctv.quan@gmail.com", phone: "0912345678", password: "MemberPassword123!" },
    }),
    env,
  });
  assert.equal(ctvReg.status, 201);
  const ctvMember = (await ctvReg.json()).member;

  const assignCtvRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "member",
        assigneeId: ctvMember.id,
        roleTemplate: "checkin",
        roleTitle: "Ban Lễ tân & Đón khách",
        callTime: "18:30",
        canCheckin: true,
        sendEmail: false,
      },
    }),
    env,
  });
  assert.equal(assignCtvRes.status, 201);

  // 3. Create a pending 48h Staff Invite (not yet activated into admin_users)
  const invRes = await adminInvitesPost({
    request: makeReq("/api/admin/invites", {
      method: "POST",
      cookie: adminCookie,
      body: { name: "Thu Hà", email: "invited.ha@gmail.com", role: "event_ops", department: "Ban Sự Kiện" },
    }),
    env,
  });
  assert.equal(invRes.status, 201);

  // 4. Create an active staff account + a member account with the SAME email, then assign as `staff`
  const staffCreateRes = await adminUsersPost({
    request: makeReq("/api/admin/users", {
      method: "POST",
      cookie: adminCookie,
      body: {
        name: "Khánh Linh Ban SK",
        email: "dual.linh@gmail.com",
        role: "content_ctv",
        department: "Ban Nội Dung",
        password: "StaffPassword123!",
      },
    }),
    env,
  });
  assert.equal(staffCreateRes.status, 201);
  const staffUser = (await staffCreateRes.json()).item;

  const dualMemberReg = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      body: { name: "Khánh Linh", email: "dual.linh@gmail.com", phone: "0988776655", password: "MemberPassword123!" },
    }),
    env,
  });
  assert.equal(dualMemberReg.status, 201);
  const dualMemberCookie = extractCookie(dualMemberReg);

  const assignStaffRes = await adminCrewPost({
    params: { id: eventId },
    request: makeReq(`/api/admin/events/${eventId}/crew`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "assign",
        assigneeType: "staff",
        assigneeId: staffUser.id,
        roleTemplate: "checkin",
        roleTitle: "Ban Lễ tân & Đón khách",
        callTime: "18:30",
        canCheckin: true,
        isLead: true,
        sendEmail: false,
      },
    }),
    env,
  });
  assert.equal(assignStaffRes.status, 201);
  const staffShiftId = (await assignStaffRes.json()).item.id;

  // Dual-identity check: logging into /tham-gia/ as Member (`dual.linh@gmail.com`) sees the `staff` shift + can accept consent & open check-in!
  const dualCrewRes = await memberCrewGet({
    request: makeReq("/api/member/crew", { cookie: dualMemberCookie }),
    env,
  });
  assert.equal(dualCrewRes.status, 200);
  const dualCrewJson = await dualCrewRes.json();
  assert.equal(dualCrewJson.items.length, 1);
  assert.equal(dualCrewJson.items[0].id, staffShiftId);
  assert.equal(dualCrewJson.items[0].teammates.some((tm) => tm.isSelf && tm.isLead), true);

  const consentRes = await memberCrewPost({
    request: makeReq("/api/member/crew", {
      method: "POST",
      cookie: dualMemberCookie,
      body: { crewId: staffShiftId, action: "accept_consent", consentAccepted: true },
    }),
    env,
  });
  assert.equal(consentRes.status, 200);

  const checkinViaMemberRes = await memberCheckinGet({
    request: makeReq(`/api/member/checkin?eventId=${encodeURIComponent(eventId)}`, { cookie: dualMemberCookie }),
    env,
  });
  assert.equal(checkinViaMemberRes.status, 200);

  // 5. Simulate Google OAuth on /admin/ for: (a) assigned CTV -> smart handoff to /tham-gia/#hop-thoai, (b) pending Staff Invite -> /admin/?invite=<token>
  const startRes = await authGoogleStart({ request: makeReq("/api/auth/google"), env });
  assert.equal(startRes.status, 302);
  const stateParam = new URL(startRes.headers.get("Location")).searchParams.get("state");
  const stateCookie = extractCookie(startRes);

  const origFetch = globalThis.fetch;
  try {
    let mockEmail = "ctv.quan@gmail.com";
    globalThis.fetch = async (url) => {
      if (String(url).includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "mock-access-token" }), { status: 200 });
      }
      if (String(url).includes("openidconnect.googleapis.com/v1/userinfo")) {
        return new Response(JSON.stringify({ email: mockEmail, email_verified: true, name: "Mock User" }), {
          status: 200,
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    // (a) Assigned Event NGV clicking "Tiếp tục với Google" on /admin/ gets signed in as Member and stays in /admin/ NGV Workspace
    mockEmail = "ctv.quan@gmail.com";
    const ctvOauthRes = await googleOAuthCallback({
      request: makeReq(`/api/member/auth/google/callback?code=c1&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(ctvOauthRes.status, 302);
    assert.equal(ctvOauthRes.headers.get("Location"), "https://holarise.org/admin/");
    const ctvSetCookies = ctvOauthRes.headers.getSetCookie
      ? ctvOauthRes.headers.getSetCookie().join("; ")
      : ctvOauthRes.headers.get("Set-Cookie") || "";
    assert.match(ctvSetCookies, /holarise_member_session=/);
    const ngvCookieMatch = ctvSetCookies.match(/holarise_member_session=[^;]+/);
    assert.ok(ngvCookieMatch);

    // /api/auth/status recognizes the NGV personal workspace while keeping admin `authenticated: false`
    const ngvStatusRes = await authStatus({
      request: makeReq("/api/auth/status", { cookie: ngvCookieMatch[0] }),
      env,
    });
    assert.equal(ngvStatusRes.status, 200);
    const ngvStatus = await ngvStatusRes.json();
    assert.equal(ngvStatus.authenticated, false);
    assert.equal(ngvStatus.ngvWorkspace, true);
    assert.equal(ngvStatus.ngvUser.role, "ngv");
    assert.equal(ngvStatus.ngvUser.department, "Ban Lễ tân & Đón khách");
    assert.equal(ngvStatus.ngvUser.canCheckin, true);

    // /api/member/tasks includes crew events in serviceRecord.eventsServed
    const ngvTasksRes = await memberTasksGet({
      request: makeReq("/api/member/tasks", { cookie: ngvCookieMatch[0] }),
      env,
    });
    assert.equal(ngvTasksRes.status, 200);
    const ngvTasksJson = await ngvTasksRes.json();
    assert.ok(ngvTasksJson.serviceRecord.eventsServed >= 1);

    // NGV can also log into /admin/ using Email + Password OR Phone + Password (Zalo WebView friendly)
    const ngvEmailLogin = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "ctv.quan@gmail.com", password: "MemberPassword123!" },
      }),
      env,
    });
    assert.equal(ngvEmailLogin.status, 200);
    const ngvEmailJson = await ngvEmailLogin.json();
    assert.equal(ngvEmailJson.ngvWorkspace, true);
    assert.equal(ngvEmailJson.ngvUser.name, "Minh Quân CTV");

    await DB.prepare("UPDATE members SET phone_norm = '0912345678', phone_display = '0912.345.678' WHERE id = ?")
      .bind(ctvMember.id)
      .run();
    const ngvPhoneLogin = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "0912345678", password: "MemberPassword123!" },
      }),
      env,
    });
    assert.equal(ngvPhoneLogin.status, 200);
    const ngvPhoneJson = await ngvPhoneLogin.json();
    assert.equal(ngvPhoneJson.ngvWorkspace, true);
    assert.equal(ngvPhoneJson.ngvUser.name, "Minh Quân CTV");

    // Regular non-NGV member is strictly rejected (403 NGV_NOT_ASSIGNED) from /admin/
    const plainRegRes = await memberRegister({
      request: makeReq("/api/member/auth/register", {
        method: "POST",
        body: { name: "Khách Thường", email: "guest.plain@gmail.com", phone: "0933445566", password: "GuestPassword123!" },
      }),
      env,
    });
    const plainMember = (await plainRegRes.json()).member;
    const plainLogin = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "guest.plain@gmail.com", password: "GuestPassword123!" },
      }),
      env,
    });
    assert.equal(plainLogin.status, 403);
    const plainJson = await plainLogin.json();
    assert.equal(plainJson.error?.code, "NGV_NOT_ASSIGNED");

    // Upgrade regular member -> NGV Card + Ban + Role via `set_ngv_access` (self-heals D1 columns without 0032!)
    const ngvUpRes = await adminMemberActions({
      params: { id: plainMember.id },
      request: makeReq(`/api/admin/members/${plainMember.id}/actions`, {
        method: "POST",
        cookie: adminCookie,
        body: {
          action: "set_ngv_access",
          isNgv: true,
          ngvDepartment: "Ban Sự Kiện",
          roleTitle: "Trưởng ban Lễ tân",
          canAccessMediaPortal: false,
          canViewAllMedia: false,
          sendEmail: true,
        },
      }),
      env,
    });
    assert.equal(ngvUpRes.status, 200);
    const ngvUpJson = await ngvUpRes.json();
    assert.equal(ngvUpJson.isNgv, true);
    assert.equal(ngvUpJson.ngvDepartment, "Ban Sự Kiện");

    // Upgraded NGV can IMMEDIATELY log into /admin/ via Password AND Google OAuth
    const upgradedLogin = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "guest.plain@gmail.com", password: "GuestPassword123!" },
      }),
      env,
    });
    assert.equal(upgradedLogin.status, 200);
    const upgradedLoginJson = await upgradedLogin.json();
    assert.equal(upgradedLoginJson.ngvWorkspace, true);
    assert.equal(upgradedLoginJson.ngvUser.ngvDepartment, "Ban Sự Kiện");
    assert.equal(upgradedLoginJson.ngvUser.roleTitle, "Trưởng ban Lễ tân");

    mockEmail = "guest.plain@gmail.com";
    const upgradedGoogle = await googleOAuthCallback({
      request: makeReq(`/api/member/auth/google/callback?code=c3&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(upgradedGoogle.status, 302);
    assert.equal(upgradedGoogle.headers.get("Location"), "https://holarise.org/admin/");

    // Members Directory & Member 360 reflect NGV Card + Ban cleanly
    const listRes = await adminMembersList({
      request: makeReq("/api/admin/members", { cookie: adminCookie }),
      env,
    });
    assert.equal(listRes.status, 200);
    const listedPlain = (await listRes.json()).items.find((x) => x.id === plainMember.id);
    assert.equal(listedPlain.isNgv, true);
    assert.equal(listedPlain.ngvDepartment, "Ban Sự Kiện");

    const detailRes = await adminMemberDetail({
      params: { id: plainMember.id },
      request: makeReq(`/api/admin/members/${plainMember.id}`, { cookie: adminCookie }),
      env,
    });
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.equal(detailJson.ngvAccess.isNgv, true);
    assert.equal(detailJson.ngvAccess.canManageManagerRole, true);

    // Sole Admin can promote NGV to MULTIPLE Ban Manager roles (`event_ops` + `media_manager`) & union their permissions
    const promoteRes = await adminMemberActions({
      params: { id: plainMember.id },
      request: makeReq(`/api/admin/members/${plainMember.id}/actions`, {
        method: "POST",
        cookie: adminCookie,
        body: {
          action: "set_ngv_access",
          isNgv: true,
          ngvDepartment: "Ban Sự Kiện, Ban Hình Ảnh",
          roleTitle: "Điều phối viên · CTV Hình ảnh",
          managerRoles: ["event_ops", "media_manager"],
          canAccessMediaPortal: true,
          sendEmail: false,
        },
      }),
      env,
    });
    assert.equal(promoteRes.status, 200);
    const promoteJson = await promoteRes.json();
    assert.deepEqual(promoteJson.managerRoles, ["event_ops", "media_manager"]);
    const mgrLogin = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "guest.plain@gmail.com", password: "GuestPassword123!" },
      }),
      env,
    });
    assert.equal(mgrLogin.status, 200);
    const mgrLoginJson = await mgrLogin.json();
    assert.equal(mgrLoginJson.user?.canonicalRole, "event_ops");
    assert.equal(mgrLoginJson.permissions.includes("events.write"), true);
    assert.equal(mgrLoginJson.permissions.includes("media.approve"), true);

    // Verify editorial NGV upgrade email template renders digital card + multi-Ban pills + /admin/ CTA
    const mailPreview = renderNgvUpgradeEmailHtml({
      recipientEmail: "guest.plain@gmail.com",
      recipientName: "Khách Thường",
      memberCode: plainMember.memberCode,
      department: "Ban Sự Kiện, Ban Hình Ảnh",
      roleTitle: "Điều phối viên · CTV Hình ảnh",
      managerRoleLabel: "Điều phối Sự kiện · Trưởng ban Hình ảnh",
      canAccessMediaPortal: true,
    });
    assert.match(mailPreview.subject, /Ban Sự Kiện · Ban Hình Ảnh/);
    assert.match(mailPreview.html, /THẺ NGƯỜI GIÚP VIỆC/);
    assert.match(mailPreview.html, /★ Ban Sự Kiện/);
    assert.match(mailPreview.html, /★ Ban Hình Ảnh/);
    assert.match(mailPreview.html, /https:\/\/holarise\.org\/admin\//);

    // Downgrading Ban Manager role (`managerRoles: []`) while KEEPING NGV Card (`isNgv: true`):
    // Google OAuth MUST still log them into /admin/ NGV workspace instead of bouncing with `account_disabled`!
    const downgradeToNgvOnly = await adminMemberActions({
      params: { id: plainMember.id },
      request: makeReq(`/api/admin/members/${plainMember.id}/actions`, {
        method: "POST",
        cookie: adminCookie,
        body: {
          action: "set_ngv_access",
          isNgv: true,
          ngvDepartment: "Ban Sự Kiện",
          roleTitle: "Thành viên Ban",
          managerRoles: [],
          sendEmail: false,
        },
      }),
      env,
    });
    assert.equal(downgradeToNgvOnly.status, 200);
    mockEmail = "guest.plain@gmail.com";
    const ngvAfterDowngradeGoogle = await googleOAuthCallback({
      request: makeReq(`/api/member/auth/google/callback?code=c4&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(ngvAfterDowngradeGoogle.status, 302);
    assert.equal(ngvAfterDowngradeGoogle.headers.get("Location"), "https://holarise.org/admin/");

    // Revoking NGV Card disables both NGV workspace & linked Ban Manager account
    const revokeRes = await adminMemberActions({
      params: { id: plainMember.id },
      request: makeReq(`/api/admin/members/${plainMember.id}/actions`, {
        method: "POST",
        cookie: adminCookie,
        body: {
          action: "set_ngv_access",
          isNgv: false,
          managerRole: "",
          sendEmail: false,
        },
      }),
      env,
    });
    assert.equal(revokeRes.status, 200);
    const blockedAgain = await authLogin({
      request: makeReq("/api/auth/login", {
        method: "POST",
        body: { email: "guest.plain@gmail.com", password: "GuestPassword123!" },
      }),
      env,
    });
    assert.equal(blockedAgain.status, 403);

    // (b) Pending 48h Staff Invite clicking "Tiếp tục với Google" on /admin/ lands directly on their /admin/?invite=<token> screen
    mockEmail = "invited.ha@gmail.com";
    const invOauthRes = await googleOAuthCallback({
      request: makeReq(`/api/member/auth/google/callback?code=c2&state=${encodeURIComponent(stateParam)}`, {
        cookie: stateCookie,
      }),
      env,
    });
    assert.equal(invOauthRes.status, 302);
    const invLoc = new URL(invOauthRes.headers.get("Location"));
    assert.equal(invLoc.pathname, "/admin/");
    const handedToken = invLoc.searchParams.get("invite");
    assert.ok(handedToken && handedToken.length >= 24);

    // Verify the handed-off token is valid on GET /api/auth/invite
    const previewRes = await authInviteGet({
      request: makeReq(`/api/auth/invite?token=${encodeURIComponent(handedToken)}`),
      env,
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.equal(previewJson.invite.email, "invited.ha@gmail.com");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("set_ngv_access self-heals legacy admin_users CHECK(role IN ('super_admin','editor','media')) & missing 0032 columns with zero privilege leak", async () => {
  // Build a pre-0026 & pre-0032 D1 mock (exact drifted production schema where admin_users has legacy CHECK constraint)
  const rawDb = new DatabaseSync(":memory:");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0008_cms_members_and_reflections.sql",
    "migrations/0010_admin_passkeys_and_profile.sql",
    "migrations/0012_fix_media_role_and_tables.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0025_companion_chat_and_capabilities.sql",
  ]) {
    rawDb.exec(fs.readFileSync(path.join(ROOT, file), "utf8"));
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
      return rawDb.prepare(this.sql).get(...this.params) ?? null;
    }
    async all() {
      return { results: rawDb.prepare(this.sql).all(...this.params) };
    }
    async run() {
      const r = rawDb.prepare(this.sql).run(...this.params);
      return { success: true, meta: { changes: Number(r.changes || 0) } };
    }
  }
  const db = {
    rawDb,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
  const env = { DB: db, SOLE_ADMIN_PREFIX: "203int64" };

  // Bootstrap sole admin
  const bootRes = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      method: "POST",
      body: { email: "203int64@holarise.org", name: "Chủ nhiệm", password: "SuperSecretPassword123!" },
    }),
    env,
  });
  assert.equal(bootRes.status, 201);
  const adminCookie = extractCookie(bootRes);

  // Register a member matching the production case
  const regRes = await memberRegister({
    request: makeReq("/api/member/auth/register", {
      method: "POST",
      body: {
        name: "Vũ Thơm",
        email: "thomvu0911@gmail.com",
        phone: "0988776655",
        password: "ThomPassword123!",
        organization: "Hòa Lạc",
      },
    }),
    env,
  });
  assert.equal(regRes.status, 201);
  const memberId = (await regRes.json()).member.id;

  // Assign NGV + modern Ban role `event_ops` (which violates legacy CHECK(role IN ('super_admin','editor','media')))
  const grantRes = await adminMemberActions({
    params: { id: memberId },
    request: makeReq(`/api/admin/members/${memberId}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "set_ngv_access",
        isNgv: true,
        ngvDepartment: "Ban Sự Kiện",
        roleTitle: "Điều phối hiện trường",
        managerRoles: ["event_ops"],
        canAccessMediaPortal: false,
        canViewAllMedia: false,
        albumIds: [],
        sendEmail: false,
      },
    }),
    env,
  });
  assert.equal(grantRes.status, 200);
  const grantJson = await grantRes.json();
  assert.equal(grantJson.ok, true);
  assert.deepEqual(grantJson.managerRoles, ["event_ops"]);

  // Verify Member 360 detail & directory list return exact `event_ops` (never placeholder `editor`)
  const detailRes = await adminMemberDetail({
    params: { id: memberId },
    request: makeReq(`/api/admin/members/${memberId}`, { cookie: adminCookie }),
    env,
  });
  assert.equal(detailRes.status, 200);
  const detailJson = await detailRes.json();
  assert.equal(detailJson.ngvAccess.managerRole, "event_ops");
  assert.deepEqual(detailJson.ngvAccess.managerRoles, ["event_ops"]);

  const listRes = await adminMembersList({
    request: makeReq("/api/admin/members", { cookie: adminCookie }),
    env,
  });
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  const listed = listJson.items.find((x) => x.id === memberId);
  assert.equal(listed.managerRole, "event_ops");
  assert.deepEqual(listed.managerRoles, ["event_ops"]);

  // Verify logging in grants ONLY `event_ops` permissions (ZERO leakage from legacy `editor` placeholder!)
  const loginRes = await authLogin({
    request: makeReq("/api/auth/login", {
      method: "POST",
      body: { email: "thomvu0911@gmail.com", password: "ThomPassword123!" },
    }),
    env,
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.equal(loginJson.user.canonicalRole, "event_ops");
  assert.equal(loginJson.permissions.includes("events.write"), true);
  assert.equal(loginJson.permissions.includes("posts.publish"), false);
  assert.equal(loginJson.permissions.includes("media.approve"), false);

  const staffCookie = extractCookie(loginRes);
  const statusRes = await authStatus({
    request: makeReq("/api/auth/status", { cookie: staffCookie }),
    env,
  });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.user.canonicalRole, "event_ops");
  assert.equal(statusJson.permissions.includes("events.write"), true);
  assert.equal(statusJson.permissions.includes("posts.publish"), false);

  // Updating existing legacy staff row to multi-role `['event_ops', 'media_manager']` also succeeds without 500
  const updateRes = await adminMemberActions({
    params: { id: memberId },
    request: makeReq(`/api/admin/members/${memberId}/actions`, {
      method: "POST",
      cookie: adminCookie,
      body: {
        action: "set_ngv_access",
        isNgv: true,
        ngvDepartment: "Ban Sự Kiện, Ban Hình Ảnh",
        roleTitle: "Điều phối · Quản lý ảnh",
        managerRoles: ["event_ops", "media_manager"],
        canAccessMediaPortal: true,
        sendEmail: false,
      },
    }),
    env,
  });
  assert.equal(updateRes.status, 200);
  const statusRes2 = await authStatus({
    request: makeReq("/api/auth/status", { cookie: staffCookie }),
    env,
  });
  const statusJson2 = await statusRes2.json();
  assert.equal(statusJson2.permissions.includes("events.write"), true);
  assert.equal(statusJson2.permissions.includes("media.approve"), true);
  assert.equal(statusJson2.permissions.includes("posts.publish"), false);
});
