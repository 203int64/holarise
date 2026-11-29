import { ensureChatAndCapabilitySchema, hasMemberCapability } from "../../_lib/capabilities.js";
import { ensureEventCrewSchema } from "../../_lib/event-crew.js";
import { getMemberPermissions } from "../../_lib/media-access.js";
import {
  canAccessManagerShell,
  canAccessMediaPortalRole,
  ensureManagerSchema,
  getDefaultDepartmentForRole,
  getRoleMeta,
  getRolePermissions,
  logAudit,
  normalizeRole,
  resolveEffectiveRoles,
} from "../../_lib/rbac.js";
import {
  buildMemberSessionCookie,
  buildSessionCookie,
  checkRateLimit,
  createMemberSession,
  createSession,
  ensureMemberSchema,
  errorResponse,
  getClientIpHash,
  isSoleAdminAccount,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
  verifyPassword,
} from "../../_lib/security.js";
import { cleanStr, isValidEmail, normalizePhone } from "../../_lib/validation.js";

const DUMMY_SALT = "00112233445566778899aabbccddeeff";
const DUMMY_HASH = "0".repeat(64);

export async function onRequestPost({ request, env }) {
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa được kết nối.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn yêu cầu không hợp lệ.");
  }

  const ipHash = await getClientIpHash(request);
  const rl = await checkRateLimit(env.DB, `login:${ipHash}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      `Bạn thử đăng nhập quá nhiều lần. Vui lòng chờ ${rl.retryAfterSec} giây rồi thử lại.`,
      null,
      { "Retry-After": String(rl.retryAfterSec) }
    );
  }

  const parsed = await readJsonBody(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;

  const identifier = cleanStr(parsed.data.email ?? parsed.data.identifier, 160);
  const email = identifier.toLowerCase();
  const password = String(parsed.data.password || "");

  if (!identifier || !password) {
    return errorResponse(400, "INVALID_CREDENTIALS", "Email/SĐT hoặc mật khẩu không đúng.");
  }

  // 1. Check Ban Staff (`admin_users`) first when identifier is an email
  const user = isValidEmail(email)
    ? await env.DB.prepare(
        "SELECT id, email, name, role, password_hash, password_salt, is_active FROM admin_users WHERE LOWER(TRIM(email)) = ? ORDER BY is_active DESC LIMIT 1"
      )
        .bind(email)
        .first()
    : null;

  if (user && user.is_active) {
    const valid = await verifyPassword(password, user.password_hash, user.password_salt);
    if (valid) {
      const now = new Date().toISOString();
      const [{ rawToken }] = await Promise.all([
        createSession(env.DB, user.id),
        env.DB.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").bind(now, user.id).run(),
        env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run(),
      ]);

      const isSole = isSoleAdminAccount(user, env);
      let department = "";
      let extraRoles = "";
      try {
        const ext = await env.DB.prepare("SELECT department, extra_roles FROM admin_users WHERE id = ?").bind(user.id).first();
        department = ext?.department || "";
        extraRoles = ext?.extra_roles || "";
      } catch {
        try {
          const ext = await env.DB.prepare("SELECT department FROM admin_users WHERE id = ?").bind(user.id).first();
          department = ext?.department || "";
        } catch {}
      }
      const effectiveRoles = resolveEffectiveRoles(user.role, extraRoles);
      const canonicalRole = effectiveRoles[0] || normalizeRole(user.role) || user.role;
      const roleMeta = getRoleMeta(canonicalRole);
      const cleanExtraRoles = effectiveRoles.slice(1).join(",");
      const permissions = getRolePermissions(user.role, isSole, extraRoles);
      await logAudit(env.DB, user, {
        action: "auth.login",
        targetType: "admin_user",
        targetId: user.id,
        summary: `${user.name} (${roleMeta.shortLabel}) đăng nhập HolaRise Manager`,
      });

      return jsonResponse(
        {
          ok: true,
          isSoleAdmin: isSole,
          canAccessManager: canAccessManagerShell(user.role, isSole, extraRoles),
          canAccessMedia: canAccessMediaPortalRole(user.role, isSole, extraRoles),
          permissions,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: canonicalRole,
            canonicalRole,
            extraRoles: cleanExtraRoles,
            roleLabel: effectiveRoles.length > 1 ? effectiveRoles.map((r) => getRoleMeta(r).label).join(" · ") : roleMeta.label,
            roleShortLabel: roleMeta.shortLabel,
            department: department || getDefaultDepartmentForRole(canonicalRole),
            permissions,
          },
        },
        200,
        { "Set-Cookie": buildSessionCookie(rawToken, request, false) }
      );
    }
    // If password didn't match admin_users, fall through to check members (in case NGV has a separate Member password)
  }

  // 2. Fallback: Authenticate NGV (Người Giúp Việc) from `members` by Email or VN Phone (Zalo WebView friendly)
  await Promise.all([
    ensureMemberSchema(env.DB),
    ensureEventCrewSchema(env.DB),
    ensureChatAndCapabilitySchema(env.DB),
    ensureManagerSchema(env.DB),
  ]);

  let memberRow = null;
  if (isValidEmail(email)) {
    memberRow = await env.DB.prepare("SELECT * FROM members WHERE LOWER(TRIM(email)) = ? ORDER BY is_active DESC, created_at DESC LIMIT 1")
      .bind(email)
      .first();
  } else {
    const ph = normalizePhone(identifier);
    if (ph.ok && ph.phoneNorm) {
      memberRow = await env.DB.prepare("SELECT * FROM members WHERE phone_norm = ? ORDER BY is_active DESC, created_at DESC LIMIT 1")
        .bind(ph.phoneNorm)
        .first();
    }
  }

  if (!memberRow || Number(memberRow.is_active) !== 1) {
    await verifyPassword(password, DUMMY_HASH, DUMMY_SALT);
    return errorResponse(401, "INVALID_CREDENTIALS", "Email/SĐT hoặc mật khẩu không đúng.");
  }

  const validMemberPw = await verifyPassword(password, memberRow.password_hash, memberRow.password_salt);
  if (!validMemberPw) {
    return errorResponse(401, "INVALID_CREDENTIALS", "Email/SĐT hoặc mật khẩu không đúng.");
  }

  const [perms, hasMediaCap, shiftsRes, tasksRes, capsRes] = await Promise.all([
    getMemberPermissions(env.DB, memberRow.id),
    hasMemberCapability(env.DB, memberRow.id, "media.portal").catch(() => false),
    env.DB.prepare(
      `SELECT role_title, can_checkin, can_companion, can_overview, can_media
       FROM event_crew_assignments
       WHERE assignee_type = 'member' AND assignee_id = ?
       ORDER BY created_at DESC LIMIT 20`
    )
      .bind(memberRow.id)
      .all()
      .catch(() => ({ results: [] })),
    env.DB.prepare("SELECT id, department FROM ops_tasks WHERE assignee_type = 'member' AND assignee_id = ? LIMIT 20")
      .bind(memberRow.id)
      .all()
      .catch(() => ({ results: [] })),
    env.DB.prepare(
      "SELECT capability FROM member_capabilities WHERE member_id = ? AND status IN ('active', 'pending_accept') LIMIT 20"
    )
      .bind(memberRow.id)
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const shifts = shiftsRes.results || [];
  const tasks = tasksRes.results || [];
  const caps = capsRes.results || [];
  const isNgvMedia = perms.canAccessMediaPortal || hasMediaCap || shifts.some((s) => Number(s.can_media || 0) === 1);
  const isNgvCard = Boolean(perms.isNgv);
  const hasNgvAccess = isNgvCard || isNgvMedia || shifts.length > 0 || tasks.length > 0 || caps.length > 0;

  if (!hasNgvAccess) {
    return errorResponse(
      403,
      "NGV_NOT_ASSIGNED",
      "Tài khoản Thành viên này chưa được gắn Thẻ NGV hoặc phân công sự kiện. Bạn có thể mở Thẻ Thành Viên tại /tham-gia/."
    );
  }

  const now = new Date().toISOString();
  const [{ rawToken: memberToken }] = await Promise.all([
    createMemberSession(env.DB, memberRow.id),
    env.DB.prepare("UPDATE members SET last_login_at = ?, updated_at = ? WHERE id = ?")
      .bind(now, now, memberRow.id)
      .run()
      .catch(() => {}),
  ]);

  const stations = Array.from(
    new Set(
      [
        perms.ngvDepartment,
        ...shifts.map((s) => s.role_title).filter(Boolean),
        ...tasks.map((t) => t.department).filter(Boolean),
      ].filter(Boolean)
    )
  );
  const ngvUser = {
    id: memberRow.id,
    email: memberRow.email || "",
    name: memberRow.name || memberRow.member_code || "Người Giúp Việc",
    phone: memberRow.phone_display || "",
    memberCode: memberRow.member_code || "",
    avatarUrl: memberRow.avatar_url || "",
    role: "ngv",
    canonicalRole: "ngv",
    roleLabel: "Người Giúp Việc (NGV)",
    roleShortLabel: "NGV",
    roleTitle: memberRow.role_title || "",
    isNgvCard,
    ngvDepartment: perms.ngvDepartment || "",
    department: perms.ngvDepartment || stations[0] || "Đội ngũ Người Giúp Việc",
    stations,
    permissions: ["ngv.workspace", ...(isNgvMedia ? ["media.upload"] : [])],
    canAccessManager: false,
    canAccessNgvWorkspace: true,
    canAccessMedia: isNgvMedia,
    hasShifts: shifts.length > 0,
    hasTasks: tasks.length > 0,
    canCheckin: shifts.some((s) => Number(s.can_checkin || 0) === 1) || caps.some((c) => c.capability === "event.checkin"),
    canCompanion: shifts.some((s) => Number(s.can_companion || 0) === 1) || caps.some((c) => c.capability === "event.companion"),
    canOverview: shifts.some((s) => Number(s.can_overview || 0) === 1),
  };

  await logAudit(
    env.DB,
    { id: memberRow.id, email: memberRow.email || memberRow.member_code, name: ngvUser.name, role: "ngv" },
    {
      action: "auth.ngv_login",
      targetType: "member",
      targetId: memberRow.id,
      summary: `NGV ${ngvUser.name} (${memberRow.member_code || "NGV"}) đăng nhập Không gian NGV tại /admin/`,
    }
  );

  const ngvRes = jsonResponse(
    {
      ok: true,
      isSoleAdmin: false,
      ngvWorkspace: true,
      canAccessManager: false,
      canAccessNgvWorkspace: true,
      canAccessMedia: isNgvMedia,
      permissions: ngvUser.permissions,
      user: null,
      ngvUser,
    },
    200
  );
  ngvRes.headers.append("Set-Cookie", buildSessionCookie("", request, true));
  ngvRes.headers.append("Set-Cookie", buildMemberSessionCookie(memberToken, request));
  return ngvRes;
}
