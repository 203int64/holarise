import { renderBioPageResponse } from "../../bio/index.js";

export async function onRequestGet({ request, env }) {
  return renderBioPageResponse({ request, env, isEn: true });
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
