import { errorResponse, jsonResponse, readJsonBody, requireAdmin } from "../../../../_lib/security.js";
import { findWritableRegistration, isReceptionEvent } from "../../../../_lib/registration-scope.js";
import { cleanStr, VALID_REG_STATUSES } from "../../../../_lib/validation.js";

export async function onRequestPatch(context) {
  const auth = await requireAdmin(context, { permission: "registrations.write" });
  if (!auth.ok) return auth.response;

  const id = String(context.params?.id || "");
  const existing = await findWritableRegistration(context.env.DB, id, auth.isSoleAdmin);
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy đơn đăng ký.");
  }

  const parsed = await readJsonBody(context.request, 32 * 1024);
  if (!parsed.ok) return parsed.response;

  if (parsed.data.expectedStatus !== undefined && parsed.data.expectedStatus !== existing.status) {
    return errorResponse(409, "REGISTRATION_CHANGED", "Trạng thái đã thay đổi. Vui lòng tải lại danh sách.");
  }
  const nextStatus =
    parsed.data.status !== undefined ? cleanStr(parsed.data.status, 20) : existing.status;
  if (!VALID_REG_STATUSES.has(nextStatus)) {
    return errorResponse(400, "VALIDATION_ERROR", "Trạng thái không hợp lệ.", {
      status: "Chỉ chấp nhận: new, contacted, attended, cancelled.",
    });
  }

  // A stale editor must not undo someone else's check-in, nor mark a row
  // attended once the underlying event has closed or changed.
  let event = null;
  if (nextStatus !== existing.status) {
    if (existing.event_id) {
      event = await context.env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(existing.event_id).first();
      if (!isReceptionEvent(event)) {
        return errorResponse(409, "EVENT_UNAVAILABLE", "Sự kiện này không còn đón khách.");
      }
    }
    if (nextStatus === "attended" && (!event || existing.status === "cancelled")) {
      return errorResponse(409, "INVALID_ATTENDANCE", "Chỉ có thể xác nhận khách có đăng ký sự kiện còn hiệu lực.");
    }
  }

  const nextNote =
    parsed.data.admin_note !== undefined || parsed.data.adminNote !== undefined
      ? cleanStr(parsed.data.admin_note ?? parsed.data.adminNote, 1000)
      : existing.admin_note;

  const now = new Date().toISOString();
  const result = await context.env.DB.prepare(
    `UPDATE registrations SET status = ?, admin_note = ?, updated_at = ?
     WHERE id = ? AND status = ? AND event_id = ? AND updated_at = ?
     ${event ? "AND EXISTS (SELECT 1 FROM events WHERE id = registrations.event_id AND status = 'published' AND updated_at = ?)" : ""}`
  )
    .bind(nextStatus, nextNote, now, id, existing.status, existing.event_id, existing.updated_at, ...(event ? [event.updated_at] : []))
    .run();
  if (result.meta?.changes !== 1) {
    return errorResponse(409, "REGISTRATION_CHANGED", "Thông tin đã thay đổi. Vui lòng tải lại danh sách.");
  }

  const updated = await context.env.DB.prepare(
    `SELECT id, source, event_id, activity_title, full_name, phone, email, role, organization, note,
            status, admin_note, sync_status, sync_error, created_at, updated_at
     FROM registrations WHERE id = ?`
  )
    .bind(id)
    .first();

  return jsonResponse({ ok: true, item: updated });
}

export async function onRequestDelete(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;

  const id = String(context.params?.id || "");
  const res = await context.env.DB.prepare("DELETE FROM registrations WHERE id = ?").bind(id).run();
  if (Number(res?.meta?.changes || 0) === 0) {
    return errorResponse(404, "NOT_FOUND", "Không tìm thấy đơn đăng ký để xóa.");
  }
  return jsonResponse({ ok: true, id });
}
