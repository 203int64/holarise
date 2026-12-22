import { jsonResponse, requireAdmin } from "../../../_lib/security.js";
import { PROPOSAL_SQL, registrationCounts, registrationQuery } from "../../../_lib/registration-scope.js";

export async function onRequestGet(context) {
  const params = new URL(context.request.url).searchParams;
  const auth = await requireAdmin(context, params.get("scope") === "other"
    ? { superAdminOnly: true } : { permission: "registrations.read" });
  if (!auth.ok) return auth.response;

  const db = context.env.DB;
  const query = await registrationQuery(db, params);
  const { scope, event, events, facets, status } = query;
  const limit = Math.min(Math.max(parseInt(params.get("limit"), 10) || 50, 1), 200);
  const offset = Math.max(parseInt(params.get("offset"), 10) || 0, 0);
  const list = memberColumn => db.prepare(
    `SELECT id, ${memberColumn} AS member_id, source, event_id, activity_title, full_name, phone, email, role, organization, note,
            status, admin_note, sync_status, sync_error, created_at, updated_at
     FROM registrations WHERE ${query.sql}
     ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
  ).bind(...query.binds, limit, offset).all();

  async function loadRows() {
    try {
      return await list("member_id");
    } catch (err) {
      if (!String(err?.message || "").includes("member_id")) throw err;
      return list("''");
    }
  }

  const [listRes, countsRes, badges] = await Promise.all([
    loadRows(),
    db.prepare(`SELECT status, COUNT(*) AS cnt FROM registrations WHERE ${facets.sql} GROUP BY status`)
      .bind(...facets.binds).all(),
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM registrations WHERE event_id = ? AND status = 'new') AS new,
      (SELECT COUNT(*) FROM registrations WHERE ${PROPOSAL_SQL} AND status = 'new') AS proposals`)
      .bind(events[0]?.id ?? null).first(),
  ]);
  const counts = registrationCounts(countsRes.results || []);
  return jsonResponse({
    ok: true, scope, event, events, badges,
    items: listRes.results || [],
    total: counts[status || "all"],
    limit, offset, counts,
  });
}
