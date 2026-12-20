import { healthRequest } from "../../_lib/health.js";
import { readJsonBody, verifyCsrfOrigin } from "../../_lib/security.js";

export async function onRequestPost(context) {
  if (!verifyCsrfOrigin(context.request)) return new Response(null, {status:403});
  const data = await readJsonBody(context.request, 4096);
  if (!data.ok) return data.response;
  if (data.data?.action === "verify") return healthRequest(context,"verify");
  return healthRequest(context,"report",data.data);
}
