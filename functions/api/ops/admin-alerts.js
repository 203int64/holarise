import { runAdminAlerts, testAdminAlert } from "../../_lib/admin-alerts.js";
import { getTodayVnIso } from "../../_lib/render.js";
import { timingSafeEqualHex } from "../../_lib/security.js";

// Machine-only endpoint. No session, user input, destination or clock overrides.
export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") || "")?.[1];
  if (url.origin !== "https://holarise.org" || !token || !timingSafeEqualHex(token, env.ADMIN_ALERTS_TOKEN)) {
    return new Response(null, { status: 403 });
  }
  const action = url.searchParams.get("action") ?? "tick";
  if (action === "tick") {
    await runAdminAlerts(env);
    return new Response(null, { status: 204 });
  }
  if (action === "test") {
    const id = await testAdminAlert(env);
    return Response.json({ id }, { status: id ? 200 : 502 });
  }
  if (action === "status") {
    const test = await env.DB.prepare("SELECT resend_id FROM admin_alerts WHERE alert_id=?")
      .bind("test/" + getTodayVnIso(new Date(Date.now()))).first();
    const id = test?.resend_id;
    if (!id) return new Response(null, { status: 404 });
    const res = await fetch("https://api.resend.com/emails/" + encodeURIComponent(id), {
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY },
      redirect: "manual",
    });
    if (!res.ok) return Response.json({ id, providerStatus: res.status });
    return Response.json({ id, event: (await res.json()).last_event });
  }
  return new Response(null, { status: 400 });
}
