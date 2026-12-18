import {
  checkRateLimit, getClientIpHash, hashPassword, jsonResponse,
  readJsonBody, sha256Hex, verifyCsrfOrigin
} from "../../../_lib/security.js";
import { isValidEmail } from "../../../_lib/validation.js";
import { getEmailProviderStatus, sendTransactionalEmail } from "../../../_lib/email.js";

const lifetime = 10 * 60 * 1000;
const response = (status, code) => jsonResponse(
  { ok: status < 400, code }, status, { "Cache-Control": "private, no-store" }
);

function newCode() {
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= 4294000000);
  return String(value[0] % 1000000).padStart(6, "0");
}

// Pages service bindings use fetch. Only the isolated preview uses this transport.
function previewTransport(service) {
  return {
    async send(message) {
      const res = await service.fetch("https://mail.internal/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(message)
      });
      if (!res.ok || (await res.json()).ok !== true) throw new Error("Preview delivery failed");
      return { messageId: "accepted" };
    }
  };
}

async function issue(env, email, en) {
  const db = env.DB;
  const member = await db.prepare(
    "SELECT id,password_salt FROM members WHERE email=? AND is_active=1"
  ).bind(email).first();
  if (!member) return;
  const code = newCode();
  const { hash, salt } = await hashPassword(code);
  const now = Date.now();
  const [, created] = await db.batch([
    db.prepare("DELETE FROM member_recovery WHERE expires_at<=?").bind(now),
    db.prepare("INSERT INTO member_recovery(member_id,code_hash,code_salt,password_version,expires_at) VALUES(?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET code_hash=excluded.code_hash,code_salt=excluded.code_salt,password_version=excluded.password_version,expires_at=excluded.expires_at,attempts=0 WHERE member_recovery.expires_at<=?")
      .bind(member.id,hash,salt,member.password_salt,now+lifetime,now+lifetime-60000)
  ]);
  if (!created.meta.changes) return;
  const subject = en ? "Reset your HolaRise password" : "Đặt lại mật khẩu HolaRise";
  const text = en
    ? "Your HolaRise password reset code is " + code + ". It expires in 10 minutes. Do not share it. If you did not request this, ignore this email."
    : "Mã đặt lại mật khẩu HolaRise của bạn là " + code + ". Mã có hiệu lực trong 10 phút. Đừng chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua thư.";
  const result = await sendTransactionalEmail(env, { to:email, subject, text, html:"<p>"+text+"</p>" });
  if (!result.ok) {
    await db.prepare("DELETE FROM member_recovery WHERE member_id=? AND code_salt=?").bind(member.id,salt).run();
    console.warn("Recovery email delivery failed");
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return response(503,"UNAVAILABLE");
  if (!verifyCsrfOrigin(request)) return response(403,"ORIGIN");
  const parsed = await readJsonBody(request, 4096);
  if (!parsed.ok) return parsed.response;
  const {email:raw, action, code, password, lang, website} = parsed.data || {};
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (website || !isValidEmail(email) || email.length>160 || !["request","confirm"].includes(action))
    return response(400,"INPUT");
  const first = action==="request";
  const bucket = "recovery:"+action+":";
  const ip = await getClientIpHash(request);
  if (!(await checkRateLimit(db,bucket+ip,first?20:40,lifetime)).allowed)
    return response(429,"LIMIT");
  if (first) {
    const restricted = env.RECOVERY_VERIFIED_ONLY === "1";
    const channel = getEmailProviderStatus(env);
    // Only the isolated Pages preview has a Worker restricted to a single verified inbox.
    const preview = restricted && typeof env.EMAIL?.fetch === "function" &&
      new URL(request.url).hostname.endsWith(".holarise.pages.dev") &&
      env.EMAIL_PROVIDER === "cloudflare";
    if (restricted ? !preview : !channel.canSendToGuests) return response(503,"MAIL_UNAVAILABLE");
    const key = bucket+"email:"+await sha256Hex(email);
    const allowed = await checkRateLimit(db,key,4,lifetime);
    if (allowed.allowed) {
      const mailEnv = preview ? { ...env, DB: db, EMAIL: previewTransport(env.EMAIL) } : env;
      context.waitUntil(issue(mailEnv,email,lang==="en").catch(()=>console.warn("Recovery request failed")));
    }
    return response(202,"ACCEPTED");
  }
  if (typeof code!=="string" || !/^\d{6}$/.test(code) ||
      typeof password!=="string" || password.trim().length<8 || password.length>128)
    return response(400,"INPUT");

  // Reserve an attempt before comparing. Concurrent requests cannot exceed the limit.
  const row = await db.prepare(
    "UPDATE member_recovery SET attempts=attempts+1 WHERE member_id=(SELECT id FROM members WHERE email=? AND is_active=1) AND expires_at>? AND attempts<5 RETURNING member_id,code_salt"
  ).bind(email,Date.now()).first();
  const candidate = await hashPassword(code,row?.code_salt);
  const next = await hashPassword(password);
  if (!row) return response(400,"INVALID_CODE");
  const now = Date.now();
  // Only the successful conditional change revokes sessions and consumes the challenge.
  const [changed] = await db.batch([
    db.prepare("UPDATE members SET password_hash=?,password_salt=?,updated_at=? WHERE id=? AND email=? AND is_active=1 AND EXISTS(SELECT 1 FROM member_recovery r WHERE r.member_id=members.id AND r.password_version=members.password_salt AND r.code_hash=? AND r.code_salt=? AND r.expires_at>?)")
      .bind(next.hash,next.salt,new Date(now).toISOString(),row.member_id,email,candidate.hash,row.code_salt,now),
    db.prepare("DELETE FROM member_sessions WHERE member_id=? AND EXISTS(SELECT 1 FROM members WHERE id=? AND password_salt=?)")
      .bind(row.member_id,row.member_id,next.salt),
    db.prepare("DELETE FROM member_recovery WHERE member_id=? AND code_salt=? AND EXISTS(SELECT 1 FROM members WHERE id=? AND password_salt=?)")
      .bind(row.member_id,row.code_salt,row.member_id,next.salt)
  ]);
  return changed.meta.changes ? response(200,"UPDATED") : response(400,"INVALID_CODE");
}
