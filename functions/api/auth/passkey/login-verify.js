import { ensureAdminPasskeySchema, getAdminUserProfile } from "../../../_lib/admin-passkey-schema.js";
import {
  canAccessManagerShell,
  canAccessMediaPortalRole,
  getDefaultDepartmentForRole,
  getRoleMeta,
  getRolePermissions,
  logAudit,
  normalizeRole,
} from "../../../_lib/rbac.js";
import {
  buildSessionCookie,
  checkRateLimit,
  createSession,
  errorResponse,
  getClientIpHash,
  isSoleAdminAccount,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
} from "../../../_lib/security.js";
import { cleanStr } from "../../../_lib/validation.js";
import {
  resolveRpId,
  verifyAssertionSignature,
  verifyAuthenticatorData,
  verifyClientData,
} from "../../../_lib/webauthn.js";

export async function onRequestPost({ request, env }) {
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa được kết nối.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn yêu cầu không hợp lệ.");
  }

  const ipHash = await getClientIpHash(request);
  const rl = await checkRateLimit(env.DB, `passkey-login:${ipHash}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      `Bạn thử quá nhiều lần. Vui lòng chờ ${rl.retryAfterSec} giây.`,
      null,
      { "Retry-After": String(rl.retryAfterSec) }
    );
  }

  await ensureAdminPasskeySchema(env.DB);
  const parsed = await readJsonBody(request, 32 * 1024);
  if (!parsed.ok) return parsed.response;

  const credentialId = cleanStr(parsed.data.credentialId, 512);
  const clientDataJSON = cleanStr(parsed.data.clientDataJSON, 4096);
  const authenticatorData = cleanStr(parsed.data.authenticatorData, 4096);
  const signature = cleanStr(parsed.data.signature, 2048);
  const challenge = cleanStr(parsed.data.challenge, 256);

  if (!credentialId || !clientDataJSON || !authenticatorData || !signature || !challenge) {
    return errorResponse(400, "INVALID_PASSKEY_PAYLOAD", "Thiếu dữ liệu xác thực sinh trắc học.");
  }

  const nowIso = new Date().toISOString();
  const chRow = await env.DB.prepare(
    "DELETE FROM admin_passkey_challenges WHERE challenge = ? AND kind = 'login' AND expires_at > ? RETURNING challenge"
  )
    .bind(challenge, nowIso)
    .first();
  if (!chRow) {
    return errorResponse(400, "EXPIRED_CHALLENGE", "Phiên xác thực sinh trắc học đã hết hạn.");
  }

  const cred = await env.DB.prepare(
    `SELECT p.credential_id, p.user_id, p.public_key_spki, p.algorithm, p.sign_count, u.is_active
     FROM admin_passkeys p
     JOIN admin_users u ON u.id = p.user_id
     WHERE p.credential_id = ?`
  )
    .bind(credentialId)
    .first();

  if (!cred) {
    return errorResponse(404, "PASSKEY_NOT_FOUND", "Không tìm thấy khóa sinh trắc học trên thiết bị này. Hãy đăng nhập bằng Email và Mật khẩu.");
  }
  if (!cred.is_active) {
    return errorResponse(403, "ACCOUNT_DISABLED", "Tài khoản này hiện đang bị tạm khóa.");
  }

  try {
    const expectedOrigin = new URL(request.url).origin;
    const rpId = resolveRpId(request);
    const cdCheck = await verifyClientData(clientDataJSON, "webauthn.get", challenge, expectedOrigin);
    if (!cdCheck.ok) {
      return errorResponse(401, "INVALID_CLIENT_DATA", cdCheck.error || "Dữ liệu xác thực sinh trắc học không hợp lệ.");
    }
    const authCheck = await verifyAuthenticatorData(authenticatorData, rpId);
    if (!authCheck.ok) {
      return errorResponse(401, "INVALID_AUTH_DATA", authCheck.error || "Thông tin thiết bị sinh trắc học không hợp lệ.");
    }
    if (cred.sign_count > 0 && authCheck.signCount > 0 && authCheck.signCount <= cred.sign_count) {
      return errorResponse(401, "PASSKEY_REPLAY", "Phát hiện chữ ký sinh trắc học không hợp lệ.");
    }
    const valid = await verifyAssertionSignature({
      publicKeySpki: cred.public_key_spki,
      algorithm: cred.algorithm,
      authenticatorDataBytes: authCheck.authData,
      clientDataRawBytes: cdCheck.rawBytes,
      signatureB64: signature,
    });
    if (!valid) {
      return errorResponse(401, "PASSKEY_INVALID", "Xác thực sinh trắc học không khớp.");
    }

    await env.DB.prepare(
      "UPDATE admin_passkeys SET sign_count = ?, last_used_at = ? WHERE credential_id = ?"
    )
      .bind(Math.max(Number(cred.sign_count || 0), authCheck.signCount), nowIso, cred.credential_id)
      .run();
  } catch (err) {
    return errorResponse(401, "PASSKEY_VERIFY_FAILED", err?.message || "Xác thực sinh trắc học thất bại.");
  }

  const [{ rawToken }, profile] = await Promise.all([
    createSession(env.DB, cred.user_id),
    getAdminUserProfile(env.DB, cred.user_id),
    env.DB.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").bind(nowIso, cred.user_id).run(),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(nowIso).run(),
  ]);

  const isSole = isSoleAdminAccount(profile, env);
  const canonicalRole = normalizeRole(profile?.role) || profile?.role || "";
  const roleMeta = getRoleMeta(canonicalRole);
  const permissions = getRolePermissions(canonicalRole, isSole);
  const canAccessManager = canAccessManagerShell(canonicalRole, isSole);
  const canAccessMedia = canAccessMediaPortalRole(canonicalRole, isSole);
  const enrichedUser = {
    ...profile,
    canonicalRole,
    roleLabel: roleMeta.label,
    roleShortLabel: roleMeta.shortLabel,
    department: profile?.department || getDefaultDepartmentForRole(canonicalRole),
    permissions,
    canAccessManager,
    canAccessMedia,
  };

  await logAudit(env.DB, enrichedUser, {
    action: "auth.passkey_login",
    targetType: "admin_user",
    targetId: enrichedUser.id,
    summary: `${enrichedUser.name} (${roleMeta.shortLabel}) đăng nhập bằng Passkey`,
  });

  return jsonResponse(
    {
      ok: true,
      isSoleAdmin: isSole,
      canAccessManager,
      canAccessMedia,
      permissions,
      user: enrichedUser,
    },
    200,
    { "Set-Cookie": buildSessionCookie(rawToken, request, false) }
  );
}
