import { getAdminUserProfile } from "../../_lib/admin-passkey-schema.js";
import { ensureChatAndCapabilitySchema, hasMemberCapability } from "../../_lib/capabilities.js";
import { ensureEventCrewSchema } from "../../_lib/event-crew.js";
import { getMediaAccessPin } from "../../_lib/gate-token.js";
import { getMemberPermissions } from "../../_lib/media-access.js";
import {
  canAccessManagerShell,
  canAccessMediaPortalRole,
  DEPARTMENTS,
  ensureManagerSchema,
  getDefaultDepartmentForRole,
  getRoleMeta,
  getRolePermissions,
  listRolesCatalog,
  normalizeRole,
  resolveEffectiveRoles,
} from "../../_lib/rbac.js";
import { errorResponse, getSessionMember, getSessionUser, isSoleAdminAccount, jsonResponse } from "../../_lib/security.js";

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa được kết nối.");
  }
  const [countRow, sessionUser, sessionMember] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS cnt FROM admin_users").first(),
    getSessionUser(env.DB, request),
    getSessionMember(env.DB, request).catch(() => null),
  ]);
  const initialized = Number(countRow?.cnt || 0) > 0;
  let profile = null;
  let isSole = false;
  let permissions = [];
  if (sessionUser) {
    const rawProfile =
      (await getAdminUserProfile(env.DB, sessionUser.id).catch(() => null)) || {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.name,
        phone: sessionUser.phone || "",
        department: sessionUser.department || "",
        role: sessionUser.role,
        hasPasskey: false,
      };
    isSole = isSoleAdminAccount(rawProfile, env);
    const extraRoles = sessionUser.extra_roles || "";
    const effectiveRoles = resolveEffectiveRoles(rawProfile.role, extraRoles);
    const canonicalRole = effectiveRoles[0] || normalizeRole(rawProfile.role) || rawProfile.role;
    const roleMeta = getRoleMeta(canonicalRole);
    const cleanExtraRoles = effectiveRoles.slice(1).join(",");
    permissions = getRolePermissions(rawProfile.role, isSole, extraRoles);
    profile = {
      ...rawProfile,
      role: canonicalRole,
      canonicalRole,
      extraRoles: cleanExtraRoles,
      roleLabel: effectiveRoles.length > 1 ? effectiveRoles.map((r) => getRoleMeta(r).label).join(" · ") : roleMeta.label,
      roleShortLabel: roleMeta.shortLabel,
      department: rawProfile.department || getDefaultDepartmentForRole(canonicalRole),
      permissions,
      canAccessManager: canAccessManagerShell(rawProfile.role, isSole, extraRoles),
      canAccessMedia: canAccessMediaPortalRole(rawProfile.role, isSole, extraRoles),
    };
  }
  let mediaContributor = null;
  let ngvUser = null;
  if (!profile && sessionMember) {
    await Promise.all([
      ensureEventCrewSchema(env.DB),
      ensureChatAndCapabilitySchema(env.DB),
      ensureManagerSchema(env.DB),
    ]);
    const [perms, hasMediaCap, shiftsRes, tasksRes, capsRes] = await Promise.all([
      getMemberPermissions(env.DB, sessionMember.id),
      hasMemberCapability(env.DB, sessionMember.id, "media.portal").catch(() => false),
      env.DB.prepare(
        `SELECT role_title, can_checkin, can_companion, can_overview, can_media, is_lead
         FROM event_crew_assignments
         WHERE assignee_type = 'member' AND assignee_id = ?
         ORDER BY created_at DESC LIMIT 20`
      )
        .bind(sessionMember.id)
        .all()
        .catch(() => ({ results: [] })),
      env.DB.prepare(
        "SELECT id, department FROM ops_tasks WHERE assignee_type = 'member' AND assignee_id = ? LIMIT 20"
      )
        .bind(sessionMember.id)
        .all()
        .catch(() => ({ results: [] })),
      env.DB.prepare(
        "SELECT capability FROM member_capabilities WHERE member_id = ? AND status IN ('active', 'pending_accept') LIMIT 20"
      )
        .bind(sessionMember.id)
        .all()
        .catch(() => ({ results: [] })),
    ]);
    const shifts = shiftsRes.results || [];
    const tasks = tasksRes.results || [];
    const caps = capsRes.results || [];
    const isNgvMedia = perms.canAccessMediaPortal || hasMediaCap || shifts.some((s) => Number(s.can_media || 0) === 1);
    const isNgvCard = Boolean(perms.isNgv);
    if (isNgvMedia) {
      mediaContributor = {
        id: sessionMember.id,
        email: sessionMember.email || "",
        name: sessionMember.name || "Người Giúp Việc",
        phone: sessionMember.phone_display || "",
        department: `NGV · ${sessionMember.member_code || "Ban Hình Ảnh"}`,
        memberCode: sessionMember.member_code || "",
        role: "ngv",
        hasPasskey: false,
        canUpload: true,
      };
    }
    const hasNgvAccess = isNgvCard || isNgvMedia || shifts.length > 0 || tasks.length > 0 || caps.length > 0;
    if (hasNgvAccess) {
      const stations = Array.from(
        new Set(
          [
            perms.ngvDepartment,
            ...shifts.map((s) => s.role_title).filter(Boolean),
            ...tasks.map((t) => t.department).filter(Boolean),
          ].filter(Boolean)
        )
      );
      ngvUser = {
        id: sessionMember.id,
        email: sessionMember.email || "",
        name: sessionMember.name || sessionMember.member_code || "Người Giúp Việc",
        phone: sessionMember.phone_display || "",
        memberCode: sessionMember.member_code || "",
        avatarUrl: sessionMember.avatar_url || "",
        role: "ngv",
        canonicalRole: "ngv",
        roleLabel: "Người Giúp Việc (NGV)",
        roleShortLabel: "NGV",
        roleTitle: perms.roleTitle || sessionMember.role_title || "",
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
    }
  }
  const googleEnabled = Boolean(
    String(env?.GOOGLE_CLIENT_ID || "").trim() && String(env?.GOOGLE_CLIENT_SECRET || "").trim()
  );
  return jsonResponse({
    ok: true,
    initialized,
    googleEnabled,
    authenticated: Boolean(profile),
    ngvWorkspace: Boolean(ngvUser),
    isSoleAdmin: isSole,
    canAccessManager: Boolean(profile?.canAccessManager),
    canAccessNgvWorkspace: Boolean(ngvUser),
    canAccessMedia: Boolean(profile?.canAccessMedia || mediaContributor),
    permissions,
    departments: DEPARTMENTS,
    rolesCatalog: profile ? listRolesCatalog() : undefined,
    mediaGateEnabled: Boolean(getMediaAccessPin(env)),
    user: profile,
    ngvUser,
    mediaContributor,
    mediaViewer: mediaContributor,
  });
}
