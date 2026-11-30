/**
 * Private Chat Photo Attachment Upload Endpoint (POST /api/chat/attachment)
 * - Stores compressed images in MEDIA_KV under `chatatt:<id>` with 14-day auto-expiry TTL (Decree 13).
 * - Magic-byte MIME validation (JPEG / PNG / WebP only) + 1.2 MB max size.
 * - Scoped to thread participants (or pending actor ownerKey until bound to newly created thread).
 */

import { ensureChatAndCapabilitySchema } from "../../../_lib/capabilities.js";
import {
  buildGuestChatCookie,
  canActorAccessThread,
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_TTL_SECONDS,
  createGuestChatToken,
  detectImageMimeFromBytes,
  primaryActorOwnerKey,
  resolveChatActor,
  resolveRequestChatPerspective,
} from "../../../_lib/chat.js";
import {
  checkRateLimit,
  errorResponse,
  getClientIpHash,
  jsonResponse,
  randomTokenHex,
  sha256Hex,
  verifyCsrfOrigin,
} from "../../../_lib/security.js";
import { cleanStr } from "../../../_lib/validation.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }
  if (!env?.MEDIA_KV) {
    return errorResponse(503, "KV_UNAVAILABLE", "Kho lưu ảnh tạm thời chưa được kết nối.");
  }
  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn gửi yêu cầu không hợp lệ.");
  }

  const contentTypeHeader = String(request.headers.get("Content-Type") || "").toLowerCase();
  if (!contentTypeHeader.includes("multipart/form-data")) {
    return errorResponse(400, "INVALID_CONTENT_TYPE", "Vui lòng gửi ảnh qua biểu mẫu multipart/form-data.");
  }

  await ensureChatAndCapabilitySchema(env.DB);

  let form;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "INVALID_FORM", "Không đọc được dữ liệu ảnh tải lên.");
  }

  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    return errorResponse(400, "MISSING_FILE", "Vui lòng chọn hoặc chụp một tấm ảnh.");
  }

  const threadId = cleanStr(form.get("threadId") || "", 80);
  const perspective = resolveRequestChatPerspective(request, form.get("perspective"));
  const width = Math.max(0, Math.min(4096, Math.round(Number(form.get("width") || 0) || 0)));
  const height = Math.max(0, Math.min(4096, Math.round(Number(form.get("height") || 0) || 0)));

  const actor = await resolveChatActor(env.DB, request);
  const extraHeaders = {};
  let boundThreadId = "";
  let actorRole = "guest";

  if (threadId) {
    const thread = await env.DB.prepare("SELECT * FROM chat_threads WHERE id = ?")
      .bind(threadId)
      .first()
      .catch(() => null);
    if (!thread) {
      return errorResponse(404, "NOT_FOUND", "Không tìm thấy hộp thoại.");
    }
    const access = await canActorAccessThread(env.DB, actor, thread, { perspective });
    if (!access.allowed) {
      return errorResponse(403, "FORBIDDEN", "Bạn không có quyền gửi ảnh vào hộp thoại này.");
    }
    boundThreadId = thread.id;
    actorRole = access.role;
  } else {
    // Pre-thread upload (first message on public event page)
    if (perspective === "admin") {
      if (!actor.adminUser) return errorResponse(401, "UNAUTHORIZED", "Vui lòng đăng nhập Ban Điều phối.");
      actorRole = "admin";
    } else if (actor.member) {
      actorRole = "member";
    } else {
      actorRole = "guest";
      if (!actor.guestToken) {
        const token = createGuestChatToken();
        actor.guestToken = token;
        actor.guestTokenHash = await sha256Hex(token);
        extraHeaders["Set-Cookie"] = buildGuestChatCookie(token, request, false);
      }
    }
  }

  // Rate limit uploads (stricter for unauthenticated guests)
  const ipHash = await getClientIpHash(request);
  const isStaffOrMember = actorRole === "admin" || actorRole === "member" || actorRole === "companion";
  const rlKey =
    actorRole === "admin" && actor.adminUser
      ? `chat_att_adm:${actor.adminUser.id}`
      : (actorRole === "member" || actorRole === "companion") && actor.member
        ? `chat_att_mbr:${actor.member.id}`
        : `chat_att_ip:${ipHash}`;
  const rl = await checkRateLimit(env.DB, rlKey, isStaffOrMember ? 20 : 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    return errorResponse(429, "RATE_LIMITED", "Bạn gửi ảnh hơi nhanh, vui lòng đợi ít phút rồi thử lại.");
  }

  const buf = await file.arrayBuffer();
  if (!buf || buf.byteLength < 32) {
    return errorResponse(400, "EMPTY_FILE", "Ảnh tải lên bị trống hoặc hỏng.");
  }
  if (buf.byteLength > CHAT_ATTACHMENT_MAX_BYTES) {
    return errorResponse(413, "FILE_TOO_LARGE", "Ảnh vượt quá 1.2 MB. Vui lòng chọn ảnh gọn hơn.");
  }

  const bytes = new Uint8Array(buf);
  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    return errorResponse(415, "UNSUPPORTED_TYPE", "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.");
  }

  const id = `ca_${randomTokenHex(12)}`;
  const ownerKey = primaryActorOwnerKey(actor, perspective) || `gst:${(actor.guestTokenHash || ipHash).slice(0, 24)}`;

  await env.MEDIA_KV.put(`chatatt:${id}`, buf, {
    expirationTtl: CHAT_ATTACHMENT_TTL_SECONDS,
    metadata: {
      contentType: detectedMime,
      threadId: boundThreadId,
      ownerKey,
      uploadedAt: new Date().toISOString(),
      size: buf.byteLength,
      width,
      height,
    },
  });

  return jsonResponse(
    {
      ok: true,
      attachment: {
        type: "image",
        id,
        url: `/api/chat/attachment/${id}`,
        contentType: detectedMime,
        width,
        height,
      },
    },
    201,
    extraHeaders
  );
}
