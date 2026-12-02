/**
 * POST /api/admin/photos/[id]/ai-retouch
 * 1-click Authentic AI Photo Retouch Studio for /media/ & /admin/:
 * - action: "generate" -> generates 3 documentary film-style retouched variants in parallel via Gemini API
 * - action: "apply"    -> stores a web copy in MEDIA_KV while preserving the original
 */

import {
  AI_RETOUCH_PRESETS,
  bytesToBase64,
  decodeDataUrl,
  generateThreeRetouchVariants,
  inspectDataUrlFast,
  normalizeAspectRatio,
  normalizeImageSize,
  resolveFullAiRuntime,
  streamGeminiImageEditWithFallback,
} from "../../../../_lib/ai-retouch.js";
import {
  buildEventFolderName,
  extractDriveFolderId,
  fetchDriveImage,
  fetchDriveThumbnail,
  isDriveConfigured,
  uploadImageToDrive,
} from "../../../../_lib/drive.js";
import { ensureMediaApprovalSchema } from "../../../../_lib/media-approval-schema.js";
import { savePhotoWebVariant } from "../../../../_lib/photo-web-variant.js";
import {
  checkRateLimit,
  errorResponse,
  jsonResponse,
  readJsonBody,
  requireAdmin,
  sniffImageMime,
} from "../../../../_lib/security.js";
const ALLOWED_ROLES = ["super_admin", "editor", "media"];
const MAX_SOURCE_BYTES = 3 * 1024 * 1024; // 3 MB max for AI retouch input
const MAX_APPLY_BYTES = 5 * 1024 * 1024; // 5 MB max for KV high-res web display copy
const MAX_DRIVE_4K_BYTES = 18 * 1024 * 1024; // 18 MB max for optional 4K Drive export

async function readDriveSource(fetched) {
  if (!fetched.ok || !fetched.body) return null;
  const range = /^bytes 0-(\d+)\/(\d+)$/.exec(fetched.contentRange || "");
  const total = Number(range?.[2] || fetched.contentLength);
  if (total > MAX_SOURCE_BYTES) {
    await fetched.body.cancel().catch(() => {});
    return { tooLarge: true };
  }
  if (fetched.status === 206 && (!range || Number(range[1]) + 1 !== total)) {
    await fetched.body.cancel().catch(() => {});
    return null;
  }

  let size = 0;
  const bounded = fetched.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > MAX_SOURCE_BYTES) throw new RangeError("AI source exceeds the size limit");
      controller.enqueue(chunk);
    },
  }));
  const buffer = await new Response(bounded).arrayBuffer().catch(() => null);
  if (size > MAX_SOURCE_BYTES) return { tooLarge: true };
  if (!buffer) return null;
  const bytes = new Uint8Array(buffer);
  const sniffed = sniffImageMime(bytes);
  return sniffed ? { bytes, mime: sniffed.mime } : null;
}

async function loadPhotoBytesFromStorage(env, photo, fetchImpl = fetch) {
  const sourceKey = String(photo.media_key || "");
  const webKey = String(photo.web_media_key || "");
  const driveOriginal = sourceKey.startsWith("drive:");
  // Use a KV original where available, or a web copy that has not been edited.
  const uneditedWebKey = /^(ai|edit)-/.test(webKey) ? "" : webKey;
  const candidates = new Set([driveOriginal ? "" : sourceKey, uneditedWebKey]);
  let tooLarge = false;
  if (env?.MEDIA_KV) {
    for (const key of candidates) {
      if (!key) continue;
      const { value } = await env.MEDIA_KV.getWithMetadata(`media:${key}`, { type: "arrayBuffer" });
      if (!value) continue;
      if (value.byteLength > MAX_SOURCE_BYTES) {
        tooLarge = true;
        continue;
      }
      const bytes = new Uint8Array(value);
      const sniffed = sniffImageMime(bytes);
      if (sniffed) return { bytes, mime: sniffed.mime };
    }
  }
  if (driveOriginal && isDriveConfigured(env)) {
    const fileId = sourceKey.slice(6);
    const raw = await fetchDriveImage(env, fileId, fetchImpl, {
      range: `bytes=0-${MAX_SOURCE_BYTES}`,
    }).then(readDriveSource).catch(() => null);
    if (raw?.bytes) return raw;
    const thumb = await fetchDriveThumbnail(env, fileId, fetchImpl, {
      width: 1280,
    }).then(readDriveSource).catch(() => null);
    if (thumb || raw) return thumb || raw;
  }
  return tooLarge ? { tooLarge: true } : null;
}

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { allowedRoles: ALLOWED_ROLES });
  if (!auth.ok) return auth.response;

  const runtime = await resolveFullAiRuntime(context.env, context.env.DB);
  return jsonResponse({
    ok: true,
    configured: runtime.keyPool.length > 0,
    model: runtime.model,
    fallbackModel: runtime.fallbackModel || undefined,
    defaultImageSize: runtime.defaultImageSize,
    defaultAspectRatio: runtime.defaultAspectRatio,
    defaultSlogan: runtime.defaultSlogan,
    keyCount: runtime.keyPool.length,
    slots: runtime.slots,
    canApply: auth.isSoleAdmin || auth.permissions.includes("media.approve"),
  });
}

export async function onRequestPost(context) {
  try {
    return await handleAiRetouchPost(context);
  } catch (err) {
    return errorResponse(
      502,
      "AI_RETOUCH_UNEXPECTED",
      `Lỗi xử lý ảnh AI: ${String(err?.message || "không xác định").slice(0, 220)}`
    );
  }
}

async function handleAiRetouchPost(context) {
  const auth = await requireAdmin(context, { allowedRoles: ALLOWED_ROLES });
  if (!auth.ok) return auth.response;

  const { request, env, params } = context;
  const fetchImpl = context.fetchImpl || fetch;
  await ensureMediaApprovalSchema(env.DB);

  const id = String(params?.id || "").trim();
  if (!id) {
    return errorResponse(400, "MISSING_ID", "Thiếu mã ảnh.");
  }

  const existing = await env.DB.prepare("SELECT * FROM media_photos WHERE id = ?")
    .bind(id)
    .first();
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy ảnh trong kho.");
  }
  if (String(existing.media_type || "image").toLowerCase() === "video") {
    return errorResponse(400, "UNSUPPORTED_MEDIA_TYPE", "Chỉnh màu AI chỉ hỗ trợ ảnh tĩnh, không áp dụng cho video.");
  }

  const parsed = await readJsonBody(request, 24 * 1024 * 1024);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data?.action || "generate").trim().toLowerCase();

  if (action === "generate") {
    const runtime = await resolveFullAiRuntime(env, env.DB);
    if (runtime.keyPool.length === 0) {
      return errorResponse(
        503,
        "GEMINI_NOT_CONFIGURED",
        "Chưa có khóa Gemini API nào. Vào /admin/ → Cài đặt → Tích hợp để thêm khóa ngay."
      );
    }

    const rl = await checkRateLimit(env.DB, `ai_retouch:${auth.user.id}`, 45, 15 * 60 * 1000);
    if (!rl.allowed) {
      return errorResponse(
        429,
        "RATE_LIMITED",
        `Bạn đã tạo nhiều lượt ảnh AI liên tiếp. Vui lòng chờ ${rl.retryAfterSec} giây.`,
        null,
        { "Retry-After": String(rl.retryAfterSec) }
      );
    }

    let sourceBase64 = "";
    let sourceMime = "image/jpeg";

    if (typeof parsed.data?.imageDataUrl === "string" && parsed.data.imageDataUrl) {
      const inspected = inspectDataUrlFast(parsed.data.imageDataUrl);
      if (!inspected || inspected.byteLength === 0 || inspected.byteLength > MAX_SOURCE_BYTES) {
        return errorResponse(400, "INVALID_IMAGE", "Ảnh nguồn gửi lên không hợp lệ hoặc vượt quá 3 MB.");
      }
      const sniffed = sniffImageMime(inspected.headerBytes);
      if (!sniffed) {
        return errorResponse(415, "UNSUPPORTED_IMAGE", "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.");
      }
      sourceBase64 = inspected.base64;
      sourceMime = sniffed.mime;
    } else {
      const loaded = await loadPhotoBytesFromStorage(env, existing, fetchImpl);
      if (!loaded) {
        return errorResponse(404, "SOURCE_UNAVAILABLE", "Không đọc được dữ liệu ảnh gốc để xử lý AI.");
      }
      if (loaded.tooLarge) {
        return errorResponse(
          413,
          "SOURCE_TOO_LARGE",
          "Ảnh gốc vượt quá 3 MB — vui lòng gửi ảnh đã thu nhỏ từ trình duyệt."
        );
      }
      sourceBase64 = bytesToBase64(loaded.bytes);
      sourceMime = loaded.mime;
    }

    const model = runtime.model;
    const fallbackModel = runtime.fallbackModel;
    const imageSize = normalizeImageSize(parsed.data?.imageSize || runtime.defaultImageSize);
    const aspectRatio = normalizeAspectRatio(parsed.data?.aspectRatio || runtime.defaultAspectRatio);
    const presetId = String(parsed.data?.presetId || "").trim().slice(0, 40);
    const preferredSlotId = String(parsed.data?.providerSlot || "auto").trim().slice(0, 24);
    const responseMode = String(parsed.data?.responseMode || "").trim().toLowerCase();
    const wantsStream = responseMode === "binary" || responseMode === "stream";
    try {
      if (wantsStream) {
        const preset =
          AI_RETOUCH_PRESETS.find((p) => p.id === presetId) || AI_RETOUCH_PRESETS[0];
        const streamed = await streamGeminiImageEditWithFallback({
          keyPool: runtime.keyPool,
          startIndex: Math.max(0, AI_RETOUCH_PRESETS.indexOf(preset)),
          preferredSlotId,
          model,
          fallbackModel,
          imageBase64: sourceBase64,
          mimeType: sourceMime,
          prompt: preset.prompt,
          imageSize,
          aspectRatio,
          fetchImpl,
        });
        return new Response(streamed.body, {
          status: 200,
          headers: {
            "Content-Type": streamed.contentType || "application/octet-stream",
            "Cache-Control": "no-store",
            "X-AI-Mode": streamed.mode || "binary",
            "X-AI-Preset-Id": String(preset.id || ""),
            "X-AI-Preset-Label": encodeURIComponent(String(preset.label || "")),
            "X-AI-Preset-Subtitle": encodeURIComponent(String(preset.subtitle || "")),
            "X-AI-Model": String(streamed.usedModel || model),
            "X-AI-Image-Size": String(streamed.imageSize || imageSize),
            "X-AI-Aspect-Ratio": String(aspectRatio),
            "X-AI-Slot-Id": String(streamed.usedSlotId || ""),
            "X-AI-Slot-Label": encodeURIComponent(String(streamed.usedSlotLabel || "")),
          },
        });
      }

      const { variants, errors } = await generateThreeRetouchVariants({
        keyPool: runtime.keyPool,
        preferredSlotId,
        model,
        fallbackModel,
        imageBase64: sourceBase64,
        mimeType: sourceMime,
        imageSize,
        aspectRatio,
        presetId,
        fetchImpl,
      });

      if (variants.length === 0) {
        return errorResponse(
          502,
          "AI_RETOUCH_FAILED",
          `Không thể tạo mẫu ảnh AI lúc này (${errors[0] || "lỗi kết nối Gemini"}).`
        );
      }

      const firstSize = variants[0].imageSize;
      const outputSize = variants.every((variant) => variant.imageSize === firstSize) ? firstSize : imageSize;
      return jsonResponse({
        ok: true,
        photoId: id,
        model,
        imageSize: outputSize,
        requestedImageSize: imageSize,
        aspectRatio,
        keyCount: runtime.keyPool.length,
        slots: runtime.slots,
        variants,
        partialErrors: errors.length > 0 ? errors : undefined,
      });
    } catch (err) {
      return errorResponse(
        502,
        "AI_RETOUCH_ERROR",
        `Lỗi xử lý ảnh AI: ${String(err?.message || "không xác định").slice(0, 220)}`
      );
    }
  }

  if (action === "apply") {
    if (!auth.isSoleAdmin && !auth.permissions.includes("media.approve")) {
      return errorResponse(403, "FORBIDDEN", "Tài khoản của bạn chưa có quyền lưu bản chỉnh màu.");
    }
    if (!env?.MEDIA_KV) {
      return errorResponse(503, "KV_UNAVAILABLE", "Kho lưu ảnh MEDIA_KV chưa được kết nối.");
    }
    const decoded = decodeDataUrl(parsed.data?.imageDataUrl || "");
    if (!decoded || decoded.bytes.byteLength === 0) {
      return errorResponse(400, "MISSING_IMAGE", "Thiếu dữ liệu ảnh đã chọn để lưu thay thế.");
    }
    if (decoded.bytes.byteLength > MAX_APPLY_BYTES) {
      return errorResponse(413, "FILE_TOO_LARGE", "Ảnh đã chỉnh vượt quá giới hạn 5 MB.");
    }
    const sniffed = sniffImageMime(decoded.bytes);
    if (!sniffed) {
      return errorResponse(415, "UNSUPPORTED_IMAGE", "Dữ liệu ảnh không hợp lệ (chỉ nhận JPEG/PNG/WebP).");
    }

    const presetId = String(parsed.data?.presetId || "ai-retouch").slice(0, 40);
    const isDriveOriginal = String(existing.media_key || "").startsWith("drive:");
    let item;
    try {
      ({ item } = await savePhotoWebVariant(context, {
        photo: existing,
        bytes: decoded.bytes,
        detected: sniffed,
        authUser: auth.user,
        kind: "ai",
        metadata: { aiPreset: presetId },
      }));
    } catch (err) {
      if (err?.code === "PHOTO_EDIT_STALE") {
        return errorResponse(409, err.code, "Ảnh vừa được cập nhật. Mở lại ảnh rồi thử lưu.");
      }
      return errorResponse(503, "PHOTO_EDIT_FAILED", "Chưa lưu được bản chỉnh màu. Vui lòng thử lại.");
    }

    // Optional: archive full-res 4K branded copy to Google Drive inside ai-4k/ subfolder
    let driveExportUrl = "";
    if (typeof parsed.data?.highResDataUrl === "string" && parsed.data.highResDataUrl && isDriveConfigured(env)) {
      const hiRes = decodeDataUrl(parsed.data.highResDataUrl);
      if (hiRes && hiRes.bytes.byteLength > 0 && hiRes.bytes.byteLength <= MAX_DRIVE_4K_BYTES) {
        const hiSniffed = sniffImageMime(hiRes.bytes);
        if (hiSniffed) {
          try {
            const albRow = await env.DB.prepare("SELECT id, slug, title, event_date, drive_url FROM media_albums WHERE id = ?")
              .bind(existing.album_id)
              .first();
            const parentFolderId = extractDriveFolderId(albRow?.drive_url || "");
            const eventFolderName = buildEventFolderName({
              eventDate: albRow?.event_date || "",
              title: albRow?.title || "",
              fallback: albRow?.slug || existing.album_id,
            });
            const uploaded4k = await uploadImageToDrive(env, {
              bytes: hiRes.bytes,
              mimeType: hiSniffed.mime,
              filename: `${id}_${presetId}_4K.${hiSniffed.ext}`,
              category: "album",
              parentFolderId,
              subfolder: parentFolderId ? ["ai-4k"] : [eventFolderName, "ai-4k"],
              description: `HolaRise AI Studio 4K (${presetId}) · Áp dụng bởi ${auth.user.email} · Lúc ${item.updatedAt}`,
              fetchImpl,
            });
            driveExportUrl = uploaded4k.driveUrl || uploaded4k.url || "";
          } catch {
            // Non-fatal: web KV copy is already saved safely
          }
        }
      }
    }

    return jsonResponse({
      ok: true,
      item,
      appliedPreset: presetId,
      preservedDriveOriginal: isDriveOriginal,
      driveExportUrl: driveExportUrl || undefined,
    });
  }

  return errorResponse(400, "INVALID_ACTION", "Hành động không hợp lệ (chỉ hỗ trợ generate hoặc apply).");
}
