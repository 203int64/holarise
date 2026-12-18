import { applyNextGathering } from "../_lib/render.js";

export async function onRequestGet({ request, env }) {
  const response = await env.ASSETS.fetch(new Request(new URL("/media/index.html", request.url)));
  if (!response.ok || !env.DB) return response;
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Cache-Control", "no-store");
  return new Response(await applyNextGathering(await response.text(), env.DB), { headers });
}
