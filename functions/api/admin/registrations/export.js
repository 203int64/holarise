import { logAudit } from "../../../_lib/rbac.js";
import { errorResponse, requireAdmin } from "../../../_lib/security.js";
import { buildRegistrationsCsv } from "../../../_lib/validation.js";
import { registrationQuery } from "../../../_lib/registration-scope.js";

export async function onRequestGet(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;

  const params = new URL(context.request.url).searchParams;
  const { sql, binds, scope, status, event } = await registrationQuery(context.env.DB, params);
  if (!event && scope !== "proposals" && scope !== "other") {
    return errorResponse(409, "EVENT_UNAVAILABLE", "Vui lòng chọn lại sự kiện để xuất danh sách khách.");
  }

  const { results } = await context.env.DB.prepare(
    `SELECT id, created_at, source, activity_title, full_name, phone, email, role, organization, note, status, admin_note, sync_status
     FROM registrations
     WHERE ${sql}
     ORDER BY created_at DESC, id DESC
     LIMIT 2000`
  )
    .bind(...binds)
    .all();

  const csv = buildRegistrationsCsv(results || []);
  await logAudit(context.env.DB, auth.user, {
    action: "registrations.export_pii",
    targetType: "registrations",
    targetId: event?.id || scope,
    summary: `Xuất CSV danh sách đăng ký (${(results || []).length} dòng)`,
    meta: { count: (results || []).length, status, scope },
  });
  const dateTag = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="holarise-dang-ky-${dateTag}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
