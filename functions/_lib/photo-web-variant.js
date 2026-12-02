import { serializePhotoRow } from "../api/admin/albums/[id]/index.js";

function editError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export async function savePhotoWebVariant(context, { photo, bytes, detected, authUser, kind, metadata = {} }) {
  const { DB, MEDIA_KV } = context.env;
  if (bytes && !MEDIA_KV) {
    throw editError(503, "KV_UNAVAILABLE", "Kho lưu ảnh chưa được kết nối.");
  }

  const previousKey = photo.web_media_key || "";
  const previousUrl = photo.web_url || "";
  const timestamp = Date.parse(photo.updated_at);
  const now = new Date(Math.max(Date.now(), Number.isFinite(timestamp) ? timestamp + 1 : 0)).toISOString();
  const nextKey = bytes ? `${kind}-${crypto.randomUUID()}.${detected.ext}` : "";
  const nextUrl = nextKey ? `/api/media/${nextKey}` : "";

  if (nextKey) {
    await MEDIA_KV.put(`media:${nextKey}`, bytes.buffer, {
      metadata: {
        ...metadata,
        contentType: detected.mime,
        size: bytes.byteLength,
        sourcePhotoId: photo.id,
        appliedBy: authUser.email,
        appliedAt: now,
      },
    });
  }

  // Keep the approved status and the underlying source while replacing the web rendition.
  const [updated, cover] = await DB.batch([
    DB.prepare(
      `UPDATE media_photos SET web_url = ?, web_media_key = ?, updated_at = ?
       WHERE id = ? AND COALESCE(updated_at, '') = ? AND url = ? AND COALESCE(media_key, '') = ?
         AND COALESCE(web_media_key, '') = ? AND COALESCE(NULLIF(approval_status, ''), 'approved') = ?`
    ).bind(
      nextUrl, nextKey, now, photo.id, photo.updated_at || "", photo.url,
      photo.media_key || "", previousKey, photo.approval_status || "approved"
    ),
    DB.prepare(
      `UPDATE media_albums SET cover_url = ?, updated_at = ?
       WHERE changes() = 1 AND id = ? AND (cover_url = ? OR (? <> '' AND cover_url = ?))`
    ).bind(nextUrl || photo.url, now, photo.album_id, photo.url, previousUrl, previousUrl),
  ]);

  const changedRows = Number(updated?.meta?.changes ?? updated?.meta?.rows_written ?? 0);
  if (changedRows === 0) {
    if (nextKey) await MEDIA_KV.delete(`media:${nextKey}`).catch(() => {});
    throw editError(409, "PHOTO_EDIT_STALE", "Ảnh đã được cập nhật. Mở lại ảnh trước khi lưu.");
  }

  if (MEDIA_KV && previousKey && previousKey !== photo.media_key) {
    const oldUrl = `/api/media/${previousKey}`;
    try {
      const referenced = await DB.prepare(
        `SELECT 1 FROM media_photos WHERE media_key = ? OR web_media_key = ? OR url = ? OR web_url = ?
         UNION ALL SELECT 1 FROM media_albums WHERE cover_url = ? LIMIT 1`
      ).bind(previousKey, previousKey, oldUrl, oldUrl, oldUrl).first();
      if (!referenced) await MEDIA_KV.delete(`media:${previousKey}`);
    } catch {
      // A failed reference check must keep the bytes.
    }
  }

  const row = await DB.prepare("SELECT * FROM media_photos WHERE id = ?").bind(photo.id).first();
  return { item: serializePhotoRow(row), albumCoverUpdated: Number(cover?.meta?.changes || 0) > 0 };
}
