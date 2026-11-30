/**
 * Private Chat Photo Attachment Read Endpoint (GET /api/chat/attachment/<id>)
 * - Strictly enforces thread access control via canActorAccessThread (Admin, Member owner,
 *   Event Companion for that event, or Guest with matching HttpOnly chat cookie).
 * - Never exposes chat photos publicly (Decree 13/2023 safeguarding).
 */

import { ensureChatAndCapabilitySchema } from "../../../_lib/capabilities.js";
import {
  buildActorOwnerKeys,
  canActorAccessThread,
  resolveChatActor,
  SAFE_CHAT_ATTACHMENT_ID_RE,
} from "../../../_lib/chat.js";
import { errorResponse } from "../../../_lib/security.js";

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const id = String(params?.id || "");
  if (!SAFE_CHAT_ATTACHMENT_ID_RE.test(id)) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy ảnh đính kèm.");
  }
  if (!env?.DB) {
    return errorResponse(503, "DB_UNAVAILABLE", "Cơ sở dữ liệu D1 chưa sẵn sàng.");
  }
  if (!env?.MEDIA_KV) {
    return errorResponse(503, "KV_UNAVAILABLE", "Kho lưu ảnh tạm thời chưa được kết nối.");
  }

  const record = await env.MEDIA_KV.getWithMetadata(`chatatt:${id}`, {
    type: "arrayBuffer",
  }).catch(() => null);
  if (!record || !record.value) {
    return errorResponse(404, "NOT_FOUND", "Ảnh đính kèm không tồn tại hoặc đã tự hủy sau 14 ngày.");
  }

  await ensureChatAndCapabilitySchema(env.DB);
  const actor = await resolveChatActor(env.DB, request);
  const meta = record.metadata || {};

  let allowed = false;
  if (meta.threadId) {
    const thread = await env.DB.prepare("SELECT * FROM chat_threads WHERE id = ?")
      .bind(meta.threadId)
      .first()
      .catch(() => null);
    if (thread) {
      const access = await canActorAccessThread(env.DB, actor, thread, { perspective: "auto" });
      allowed = access.allowed;
    }
  } else if (meta.ownerKey) {
    const ownerKeys = buildActorOwnerKeys(actor);
    allowed = ownerKeys.has(meta.ownerKey);
  }

  if (!allowed) {
    return errorResponse(403, "FORBIDDEN", "Bạn không có quyền xem ảnh đính kèm này.");
  }

  const contentType = meta.contentType || "image/jpeg";
  const ext = MIME_TO_EXT[contentType] || "jpg";
  return new Response(record.value, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${id}.${ext}"`,
    },
  });
}
