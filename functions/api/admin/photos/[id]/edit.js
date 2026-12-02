import { ensureMediaApprovalSchema } from "../../../../_lib/media-approval-schema.js";
import { savePhotoWebVariant } from "../../../../_lib/photo-web-variant.js";
import { errorResponse, jsonResponse, requireAdmin, sniffImageMime } from "../../../../_lib/security.js";

const MAX_WEB_BYTES = 4.5 * 1024 * 1024;
const MAX_WEB_EDGE = 2560;

function getImageDimensions(bytes, mime) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (mime === "image/png") {
    if (bytes.length < 24 || view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return null;
    return [view.getUint32(16), view.getUint32(20)];
  }

  if (mime === "image/webp") {
    const chunk = String.fromCharCode(...bytes.subarray(12, 16));
    if (chunk === "VP8X" && bytes.length >= 30) {
      const width = view.getUint16(24, true) + bytes[26] * 65536 + 1;
      const height = view.getUint16(27, true) + bytes[29] * 65536 + 1;
      return [width, height];
    }
    if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (chunk === "VP8 " && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a) {
      return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
    }
    return null;
  }

  let offset = 2;
  while (offset < bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) break;
    const size = view.getUint16(offset);
    if (size < 2 || offset + size > bytes.length) break;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame && size >= 8) return [view.getUint16(offset + 5), view.getUint16(offset + 3)];
    offset += size;
  }
  return null;
}

export async function onRequestPost(context) {
  const auth = await requireAdmin(context, { permission: "media.approve" });
  if (!auth.ok) return auth.response;

  const { request, env, params } = context;
  if (Number(request.headers.get("Content-Length")) > MAX_WEB_BYTES + 16 * 1024) {
    return errorResponse(413, "FILE_TOO_LARGE", "Ảnh hiển thị vượt quá 4,5 MB.");
  }
  if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data")) {
    return errorResponse(415, "UNSUPPORTED_FORM", "Định dạng yêu cầu lưu ảnh không hợp lệ.");
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "INVALID_FORM", "Không đọc được dữ liệu ảnh gửi lên.");
  }

  const action = form.get("action") || "save";
  if (action !== "save" && action !== "reset") {
    return errorResponse(400, "INVALID_ACTION", "Thao tác chỉnh ảnh không hợp lệ.");
  }
  const expected = form.get("expectedUpdatedAt");
  if (typeof expected !== "string" || !expected || expected.length > 40) {
    return errorResponse(400, "MISSING_PHOTO_VERSION", "Mở lại ảnh trước khi lưu thay đổi.");
  }

  await ensureMediaApprovalSchema(env.DB);
  const id = String(params?.id || "");
  const photo = await env.DB.prepare("SELECT * FROM media_photos WHERE id = ?").bind(id).first();
  if (!photo) return errorResponse(404, "NOT_FOUND", "Không tìm thấy ảnh trong kho.");
  if ((photo.updated_at || "") !== expected) {
    return errorResponse(409, "PHOTO_EDIT_STALE", "Ảnh đã được cập nhật. Mở lại ảnh trước khi lưu.", {
      currentUpdatedAt: photo.updated_at || "",
    });
  }
  if ((photo.media_type && photo.media_type !== "image") ||
    /[?&]kind=(?:audio|video)\b|\.(?:mp4|mov|m4v|webm)(?:[?#]|$)/i.test(photo.url)) {
    return errorResponse(400, "UNSUPPORTED_MEDIA_TYPE", "Chỉ có thể chỉnh ảnh tĩnh.");
  }

  let bytes;
  let detected;
  if (action === "reset") {
    if (!/^(edit|ai)-/.test(photo.web_media_key || "")) {
      return errorResponse(409, "NO_PHOTO_EDIT", "Ảnh này đang dùng bản hiển thị từ nguồn.");
    }
  } else {
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function" || !file.size) {
      return errorResponse(400, "MISSING_IMAGE", "Chưa có ảnh đã chỉnh để lưu.");
    }
    if (file.size > MAX_WEB_BYTES) {
      return errorResponse(413, "FILE_TOO_LARGE", "Ảnh hiển thị vượt quá 4,5 MB.");
    }
    bytes = new Uint8Array(await file.arrayBuffer());
    detected = sniffImageMime(bytes);
    const dimensions = detected && getImageDimensions(bytes, detected.mime);
    if (!dimensions?.every((edge) => edge > 0)) {
      return errorResponse(415, "INVALID_IMAGE", "Ảnh phải ở định dạng JPEG, PNG hoặc WebP hợp lệ.");
    }
    if (Math.max(...dimensions) > MAX_WEB_EDGE) {
      return errorResponse(422, "IMAGE_TOO_WIDE", "Cạnh dài của ảnh hiển thị tối đa 2.560 pixel.");
    }
  }

  try {
    const result = await savePhotoWebVariant(context, { photo, bytes, detected, authUser: auth.user, kind: "edit" });
    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    if (err.code === "PHOTO_EDIT_STALE" || err.code === "KV_UNAVAILABLE") {
      return errorResponse(err.status, err.code, err.message);
    }
    return errorResponse(503, "PHOTO_EDIT_FAILED", "Chưa lưu được bản chỉnh. Mở lại ảnh rồi thử lại.");
  }
}
