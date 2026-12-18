import { onRequestPost as register } from "./registrations.js";
import { randomTokenHex, sha256Hex, verifyCsrfOrigin, errorResponse } from "../_lib/security.js";

// Only a successful guest reservation creates a single-use proof for this browser.
export async function onRequestPost(ctx) {
  if (!verifyCsrfOrigin(ctx.request)) return errorResponse(403, "CSRF_BLOCKED", "Nguồn yêu cầu không hợp lệ.");
  const result = await register(ctx);
  if (result.status !== 201) return result;
  const { id, memberCode } = await result.clone().json();
  if (!id || memberCode) return result;
  const key = randomTokenHex(32);
  const db = ctx.env.DB;
  // A failed optional claim must not make the visitor submit a second booking.
  try {
    const [, created] = await db.batch([
      db.prepare("DELETE FROM community_claims WHERE expires_at <= ?").bind(new Date().toISOString()),
      db.prepare("INSERT INTO community_claims(token_hash,registration_id,expires_at) SELECT ?,id,? FROM registrations WHERE id=? AND source='event_modal' AND coalesce(member_id,'')=''")
        .bind(await sha256Hex(key), new Date(Date.now() + 1800000).toISOString(), id),
    ]);
    if (!created.meta.changes) return result;
  } catch {
    console.warn("Could not issue reservation claim");
    return result;
  }
  const response = new Response(result.body, result);
  const secure = new URL(ctx.request.url).protocol === "https:" ? "; Secure" : "";
  response.headers.append("Set-Cookie", "hr_claim=" + key + "; Max-Age=1800; Path=/api/community; HttpOnly; SameSite=Strict" + secure);
  return response;
}
