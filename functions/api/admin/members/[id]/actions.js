import { notifyNgvUpgraded } from "../../../../_lib/manager-notify.js";
import { ensureDeepControlSchema } from "../../../../_lib/media-access.js";
import { isReceptionEvent } from "../../../../_lib/registration-scope.js";
import {
  DELEGATABLE_ROLES,
  ensureManagerSchema,
  getDefaultDepartmentForRole,
  getRoleMeta,
  logAudit,
  normalizeRole,
  parseExtraRoles,
  roleHasPermission,
} from "../../../../_lib/rbac.js";
import { errorResponse, hashPassword, isSoleAdminAccount, jsonResponse, readJsonBody, requireAdmin } from "../../../../_lib/security.js";
import { cleanStr, VALID_REG_STATUSES } from "../../../../_lib/validation.js";
import { ensureMemberProfileColumns } from "../index.js";

function isSchemaColumnError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such column") || msg.includes("has no column named") || msg.includes("no such table");
}

function isRoleCheckConstraintError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("check constraint failed") || (msg.includes("constraint") && msg.includes("role"));
}

function dbErrorDetail(err) {
  const msg = String(err?.message || err || "Lỗi cơ sở dữ liệu").replace(/\s+/g, " ").trim();
  return msg.slice(0, 180);
}

async function upsertLinkedAdminUserRole(db, { existingStaff, memberEmail, memberName, memberPhone, primaryRole, extraRolesStr, requestedRolesList, dept, pwHash, pwSalt, now }) {
  const safeName = cleanStr(memberName, 120) || memberEmail.split("@")[0] || "NGV";
  const safePhone = cleanStr(memberPhone, 40);

  const runWrite = async (roleValue, extraValue, minimalCols = false) => {
    if (existingStaff) {
      if (minimalCols) {
        await db
          .prepare("UPDATE admin_users SET role = ?, extra_roles = ?, name = ?, is_active = 1 WHERE id = ?")
          .bind(roleValue, extraValue, safeName, existingStaff.id)
          .run();
      } else {
        await db
          .prepare("UPDATE admin_users SET role = ?, department = ?, extra_roles = ?, name = ?, is_active = 1 WHERE id = ?")
          .bind(roleValue, dept, extraValue, safeName, existingStaff.id)
          .run();
      }
      return;
    }
    const staffId = crypto.randomUUID();
    if (minimalCols) {
      await db
        .prepare(
          `INSERT INTO admin_users
           (id, email, name, role, extra_roles, password_hash, password_salt, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .bind(staffId, memberEmail, safeName, roleValue, extraValue, pwHash, pwSalt, now)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO admin_users
           (id, email, name, role, department, extra_roles, phone, password_hash, password_salt, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .bind(staffId, memberEmail, safeName, roleValue, dept, extraValue, safePhone, pwHash, pwSalt, now)
        .run();
    }
  };

  try {
    await runWrite(primaryRole, extraRolesStr, false);
    return;
  } catch (err) {
    if (isSchemaColumnError(err)) {
      await ensureManagerSchema(db, { force: true });
      try {
        await runWrite(primaryRole, extraRolesStr, false);
        return;
      } catch (err2) {
        if (isRoleCheckConstraintError(err2)) {
          await ensureManagerSchema(db, { force: true });
          const overrideExtra = `override:${requestedRolesList.join(",")}`;
          await runWrite("editor", overrideExtra, false).catch(() => runWrite("editor", overrideExtra, true));
          return;
        }
        await runWrite(primaryRole, extraRolesStr, true);
        return;
      }
    }
    if (isRoleCheckConstraintError(err)) {
      // Production D1 still has legacy CHECK(role IN ('super_admin', 'editor', 'media')) before migration 0026:
      // Persist legacy-safe placeholder 'editor' in `role` and exact roles in `extra_roles = 'override:...'`
      // so RBAC resolves ONLY the exact requested roles with zero privilege leakage.
      await ensureManagerSchema(db, { force: true });
      const overrideExtra = `override:${requestedRolesList.join(",")}`;
      try {
        await runWrite("editor", overrideExtra, false);
      } catch (err2) {
        if (isSchemaColumnError(err2)) {
          await ensureManagerSchema(db, { force: true });
          await runWrite("editor", overrideExtra, true);
        } else {
          throw err2;
        }
      }
      return;
    }
    throw err;
  }
}

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, {
    anyPermissions: ["members.write", "members.capabilities", "members.album_grant", "registrations.write"],
  });
  if (!auth.ok) return auth.response;

  const canPerm = (p) => auth.isSoleAdmin || roleHasPermission(auth.user?.role || auth.canonicalRole, p, auth.isSoleAdmin, auth.extraRoles || "");

  const db = context.env.DB;
  await ensureDeepControlSchema(db);

  const memberId = String(context.params?.id || "").trim();
  const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
  if (!member) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy thành viên.");
  }

  const parsed = await readJsonBody(context.request, 32 * 1024);
  if (!parsed.ok) return parsed.response;
  const d = parsed.data || {};
  const action = cleanStr(d.action, 40);
  const now = new Date().toISOString();

  if (action === "revoke_sessions") {
    if (!canPerm("members.write")) {
      return errorResponse(403, "FORBIDDEN", "Chỉ Quản trị chính mới có quyền thu hồi phiên đăng nhập.");
    }
    const res = await db.prepare("DELETE FROM member_sessions WHERE member_id = ?").bind(memberId).run();
    return jsonResponse({
      ok: true,
      action,
      revokedCount: Number(res?.meta?.changes || 0),
      message: "Đã đăng xuất toàn bộ thiết bị của thành viên.",
    });
  }

  if (action === "assign_event") {
    if (!canPerm("registrations.write") && !canPerm("members.write")) {
      return errorResponse(403, "FORBIDDEN", "Vai trò của bạn chưa có quyền gán sự kiện cho thành viên.");
    }
    const eventId = cleanStr(d.eventId || d.event_id, 120);
    if (!eventId) {
      return errorResponse(400, "MISSING_EVENT", "Vui lòng chọn sự kiện cần gán.");
    }
    const ev = await db.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first();
    if (!ev) {
      return errorResponse(404, "EVENT_NOT_FOUND", "Không tìm thấy sự kiện.");
    }
    if (!isReceptionEvent(ev)) {
      return errorResponse(409, "RECEPTION_CLOSED", "Sự kiện này không còn nhận khách.");
    }
    const rawStatus = cleanStr(d.status, 20) || "attended";
    const status = VALID_REG_STATUSES.has(rawStatus) ? rawStatus : "attended";
    const adminNote = cleanStr(d.adminNote || d.admin_note, 500) || `Gán trực tiếp bởi Quản trị (${auth.user.email})`;

    const existingReg = await db
      .prepare(`SELECT id, status FROM registrations WHERE member_id = ? AND event_id = ?
                ORDER BY (status = 'cancelled') ASC, created_at DESC LIMIT 1`)
      .bind(memberId, eventId)
      .first();

    if (existingReg) {
      if (existingReg.status === "cancelled" && status === "attended") {
        return errorResponse(409, "REGISTRATION_CANCELLED", "Đơn đã hủy. Vui lòng kiểm tra lại đăng ký.");
      }
      const update = await db
        .prepare("UPDATE registrations SET status = ?, admin_note = ?, updated_at = ? WHERE id = ? AND status = ?")
        .bind(status, adminNote, now, existingReg.id, existingReg.status)
        .run();
      if (!update.meta.changes) return errorResponse(409, "STATUS_CHANGED", "Trạng thái đơn đã thay đổi. Vui lòng tải lại.");
      return jsonResponse({ ok: true, action, registrationId: existingReg.id, updated: true });
    }

    const regId = `REG-${now.slice(2, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    await db
      .prepare(
        `INSERT INTO registrations
         (id, member_id, source, event_id, activity_title, full_name, phone, email, role, organization, note, status, admin_note, sync_status, sync_error, ip_hash, created_at, updated_at)
         VALUES (?, ?, 'event_modal', ?, ?, ?, ?, ?, ?, ?, '', ?, ?, 'skipped', '', 'admin', ?, ?)`
      )
      .bind(
        regId,
        memberId,
        ev.id,
        ev.title,
        member.name,
        member.phone_display || member.email || member.member_code,
        member.email || "",
        `Thành viên (${member.member_code})`,
        member.organization || "",
        status,
        adminNote,
        now,
        now
      )
      .run();

    return jsonResponse({ ok: true, action, registrationId: regId, created: true }, 201);
  }

  if (action === "remove_registration") {
    if (!canPerm("registrations.write") && !canPerm("members.write")) {
      return errorResponse(403, "FORBIDDEN", "Vai trò của bạn chưa có quyền gỡ đơn đăng ký.");
    }
    const regId = cleanStr(d.registrationId || d.registration_id, 80);
    if (!regId) return errorResponse(400, "MISSING_REG_ID", "Thiếu mã đơn đăng ký.");
    const event = await db.prepare("SELECT * FROM events WHERE id = (SELECT event_id FROM registrations WHERE id = ?)")
      .bind(regId).first();
    if (!isReceptionEvent(event)) {
      return errorResponse(409, "RECEPTION_CLOSED", "Chỉ có thể gỡ đơn của sự kiện đang đón khách.");
    }
    const res = await db
      .prepare(`DELETE FROM registrations WHERE id = ? AND event_id = ?
                AND (member_id = ? OR (COALESCE(member_id, '') = '' AND TRIM(email) != '' AND LOWER(TRIM(email)) = ?))`)
      .bind(regId, event.id, memberId, String(member.email || "").trim().toLowerCase())
      .run();
    return jsonResponse({ ok: true, action, deleted: Number(res?.meta?.changes || 0) > 0 });
  }

  if (action === "set_album_grants") {
    if (!canPerm("members.album_grant") && !canPerm("members.write")) {
      return errorResponse(403, "FORBIDDEN", "Vai trò của bạn chưa có quyền cấp quyền xem Media.");
    }
    const canViewAllMedia =
      d.canViewAllMedia !== undefined ? (Boolean(d.canViewAllMedia) ? 1 : 0) : Number(member.can_view_all_media || 0);
    const canAccessMediaPortal =
      d.canAccessMediaPortal !== undefined
        ? Boolean(d.canAccessMediaPortal)
          ? 1
          : 0
        : Number(member.can_access_media_portal || 0);
    const albumIds = Array.isArray(d.albumIds)
      ? Array.from(new Set(d.albumIds.map((x) => cleanStr(x, 80)).filter(Boolean))).slice(0, 100)
      : [];

    const stmts = [
      db
        .prepare("UPDATE members SET can_view_all_media = ?, can_access_media_portal = ?, updated_at = ? WHERE id = ?")
        .bind(canViewAllMedia, canAccessMediaPortal, now, memberId),
      db.prepare("DELETE FROM member_album_grants WHERE member_id = ?").bind(memberId),
    ];

    for (const albumId of albumIds) {
      stmts.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO member_album_grants (member_id, album_id, granted_by, note, created_at) VALUES (?, ?, ?, '', ?)"
          )
          .bind(memberId, albumId, auth.user.email, now)
      );
    }

    await db.batch(stmts);
    return jsonResponse({
      ok: true,
      action,
      canViewAllMedia: canViewAllMedia === 1,
      canAccessMediaPortal: canAccessMediaPortal === 1,
      grantedAlbumIds: albumIds,
    });
  }

  if (action === "set_ngv_access") {
    if (!canPerm("members.write") && !canPerm("members.capabilities") && !canPerm("members.album_grant")) {
      return errorResponse(403, "FORBIDDEN", "Vai trò của bạn chưa có quyền quản lý thẻ NGV và phân quyền.");
    }
    try {
      await Promise.all([ensureMemberProfileColumns(db), ensureManagerSchema(db)]);

      const wasNgv = Number(member.is_ngv || 0) === 1 || Number(member.can_access_media_portal || 0) === 1;
      const isNgv = d.isNgv !== undefined ? Boolean(d.isNgv) : wasNgv;
      const ngvDepartment = cleanStr(d.ngvDepartment ?? d.department ?? member.ngv_department, 240);
      const roleTitle = d.roleTitle !== undefined ? cleanStr(d.roleTitle, 180) : member.role_title || "";
      const isPublicTeam =
        d.isPublicTeam !== undefined ? (Boolean(d.isPublicTeam) ? 1 : 0) : Number(member.is_public_team || 0);
      const canViewAllMedia =
        d.canViewAllMedia !== undefined ? (Boolean(d.canViewAllMedia) ? 1 : 0) : Number(member.can_view_all_media || 0);
      const canAccessMediaPortal =
        d.canAccessMediaPortal !== undefined
          ? Boolean(d.canAccessMediaPortal)
            ? 1
            : 0
          : isNgv
            ? Number(member.can_access_media_portal || 0)
            : 0;

      const upgradedAt = isNgv ? member.ngv_upgraded_at || now : "";
      const upgradedBy = isNgv ? member.ngv_upgraded_by || auth.user.name || auth.user.email : "";

      const buildMemberBatch = () => {
        const stmts = [
          db
            .prepare(
              `UPDATE members
               SET is_ngv = ?, ngv_department = ?, ngv_upgraded_at = ?, ngv_upgraded_by = ?,
                   role_title = ?, is_public_team = ?, can_view_all_media = ?, can_access_media_portal = ?, updated_at = ?
               WHERE id = ?`
            )
            .bind(
              isNgv ? 1 : 0,
              isNgv ? ngvDepartment : "",
              upgradedAt,
              upgradedBy,
              roleTitle,
              isPublicTeam,
              canViewAllMedia,
              isNgv ? canAccessMediaPortal : 0,
              now,
              memberId
            ),
        ];

        if (Array.isArray(d.albumIds)) {
          const albumIds = Array.from(new Set(d.albumIds.map((x) => cleanStr(x, 80)).filter(Boolean))).slice(0, 100);
          stmts.push(db.prepare("DELETE FROM member_album_grants WHERE member_id = ?").bind(memberId));
          for (const albumId of albumIds) {
            stmts.push(
              db
                .prepare(
                  "INSERT OR IGNORE INTO member_album_grants (member_id, album_id, granted_by, note, created_at) VALUES (?, ?, ?, '', ?)"
                )
                .bind(memberId, albumId, auth.user.email || "", now)
            );
          }
        }
        return stmts;
      };

      try {
        await db.batch(buildMemberBatch());
      } catch (err) {
        if (isSchemaColumnError(err)) {
          await Promise.all([
            ensureDeepControlSchema(db, { force: true }),
            ensureMemberProfileColumns(db),
          ]);
          await db.batch(buildMemberBatch());
        } else {
          console.error("[members/actions set_ngv_access] member batch failed:", err);
          return errorResponse(500, "NGV_MEMBER_UPDATE_FAILED", `Không thể lưu Thẻ NGV (${dbErrorDetail(err)}).`);
        }
      }

      // Optional: Sole Admin can grant/update/revoke ONE OR MULTIPLE Ban Manager roles on `admin_users`
      let appliedManagerRole = "";
      let appliedManagerRoles = [];
      let appliedManagerRoleLabel = "";
      const hasMgrRoleField = d.managerRoles !== undefined || d.managerRole !== undefined;
      const requestedRolesList = Array.isArray(d.managerRoles)
        ? parseExtraRoles(d.managerRoles)
        : d.managerRole !== undefined
          ? parseExtraRoles([d.managerRole])
          : [];
      const memberEmail = String(member.email || "").trim().toLowerCase();
      if (hasMgrRoleField) {
        if (!auth.isSoleAdmin && requestedRolesList.length > 0) {
          return errorResponse(403, "FORBIDDEN", "Chỉ Chủ nhiệm mới có quyền cấp vai Ban Điều hành trên /admin/.");
        }
        if (auth.isSoleAdmin && memberEmail) {
          const existingStaff = await db
            .prepare("SELECT id, email, name, role, is_active FROM admin_users WHERE LOWER(email) = ? LIMIT 1")
            .bind(memberEmail)
            .first()
            .catch(() => null);
          const targetIsSole = existingStaff ? isSoleAdminAccount(existingStaff, context.env) : false;

          if (!isNgv || requestedRolesList.length === 0) {
            if (existingStaff && !targetIsSole && Number(existingStaff.is_active || 0) === 1) {
              await db.prepare("UPDATE admin_users SET is_active = 0, extra_roles = '' WHERE id = ?").bind(existingStaff.id).run().catch(() =>
                db.prepare("UPDATE admin_users SET is_active = 0 WHERE id = ?").bind(existingStaff.id).run()
              );
              await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(existingStaff.id).run().catch(() => {});
            }
          } else {
            const primaryRole = requestedRolesList[0];
            const extraRolesStr = requestedRolesList.slice(1).join(",");
            const dept = ngvDepartment || getDefaultDepartmentForRole(primaryRole);
            appliedManagerRole = primaryRole;
            appliedManagerRoles = [...requestedRolesList];
            appliedManagerRoleLabel = requestedRolesList.map((r) => getRoleMeta(r).label).join(" · ");

            if (!targetIsSole) {
              let pwHash = member.password_hash || "";
              let pwSalt = member.password_salt || "";
              if (!existingStaff && (!pwHash || !pwSalt)) {
                const gen = await hashPassword(crypto.randomUUID() + crypto.randomUUID());
                pwHash = gen.hash;
                pwSalt = gen.salt;
              }
              try {
                await upsertLinkedAdminUserRole(db, {
                  existingStaff,
                  memberEmail,
                  memberName: member.name,
                  memberPhone: member.phone_display || "",
                  primaryRole,
                  extraRolesStr,
                  requestedRolesList,
                  dept,
                  pwHash,
                  pwSalt,
                  now,
                });
              } catch (err) {
                console.error("[members/actions set_ngv_access] admin_users sync failed:", err);
                return errorResponse(
                  500,
                  "NGV_MANAGER_ROLE_FAILED",
                  `Đã lưu Thẻ NGV nhưng không thể đồng bộ quyền Ban trên /admin/ (${dbErrorDetail(err)}).`
                );
              }
            }
          }
        }
      }

      // Best-effort notification email when upgrading to NGV or updating NGV permissions (unless sendEmail === false)
      let emailStatus = "skipped";
      if (isNgv && d.sendEmail !== false && memberEmail) {
        const mailRes = await notifyNgvUpgraded(context.env, {
          recipientEmail: memberEmail,
          recipientName: member.name,
          memberCode: member.member_code || "",
          department: ngvDepartment,
          roleTitle,
          managerRoleLabel: appliedManagerRoleLabel,
          canAccessMediaPortal: canAccessMediaPortal === 1,
          canViewAllMedia: canViewAllMedia === 1,
          actorName: auth.user.name || "Ban Điều Hành HolaRise",
          isUpdate: wasNgv,
        }).catch(() => ({ ok: false, status: "failed" }));
        emailStatus = mailRes?.ok ? "sent" : mailRes?.status || "skipped";
      }

      await logAudit(db, auth.user, {
        action: isNgv ? (wasNgv ? "member.ngv_update" : "member.ngv_upgrade") : "member.ngv_revoke",
        targetType: "member",
        targetId: memberId,
        summary: isNgv
          ? `${wasNgv ? "Cập nhật phân quyền NGV" : "Trao Thẻ NGV"} cho ${member.name} (${member.member_code}) · ${ngvDepartment || "NGV"}${appliedManagerRoleLabel ? ` · ${appliedManagerRoleLabel}` : ""}`
          : `Thu hồi Thẻ NGV của ${member.name} (${member.member_code})`,
        meta: {
          isNgv,
          ngvDepartment,
          roleTitle,
          managerRole: appliedManagerRole,
          managerRoles: appliedManagerRoles,
          canAccessMediaPortal: canAccessMediaPortal === 1,
          canViewAllMedia: canViewAllMedia === 1,
          emailStatus,
        },
      });

      return jsonResponse({
        ok: true,
        action,
        isNgv,
        ngvDepartment: isNgv ? ngvDepartment : "",
        roleTitle,
        isPublicTeam: isPublicTeam === 1,
        canViewAllMedia: canViewAllMedia === 1,
        canAccessMediaPortal: isNgv && canAccessMediaPortal === 1,
        managerRole: appliedManagerRole,
        managerRoles: appliedManagerRoles,
        managerRoleLabel: appliedManagerRoleLabel,
        emailStatus,
        message: isNgv
          ? emailStatus === "sent"
            ? `Đã cập nhật Thẻ NGV cho ${member.name} và gửi thư mời vào /admin/.`
            : `Đã cập nhật Thẻ NGV cho ${member.name} — có thể đăng nhập /admin/ ngay.`
          : `Đã gỡ Thẻ NGV của ${member.name}.`,
      });
    } catch (err) {
      console.error("[members/actions set_ngv_access] unexpected error:", err);
      return errorResponse(500, "NGV_ACCESS_FAILED", `Không thể cập nhật phân quyền NGV (${dbErrorDetail(err)}).`);
    }
  }

  return errorResponse(400, "UNKNOWN_ACTION", "Thao tác không được hỗ trợ.");
}
