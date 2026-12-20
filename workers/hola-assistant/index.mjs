// Accessible only via the Pages service binding. No stored key or public routes.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "POST" || url.origin !== "https://generativelanguage.googleapis.com" ||
        url.search || !/^\/(?:v1(?:beta)?\/interactions|v1beta\/models\/gemini-[a-z0-9.-]+:generateContent)$/.test(url.pathname)) {
      return new Response(null, {status: 404});
    }
    const key = request.headers.get("x-goog-api-key");
    if (!key) return new Response(null, {status: 401});
    const headers = new Headers({"Content-Type":"application/json","x-goog-api-key":key});
    const revision = request.headers.get("Api-Revision");
    if (revision) headers.set("Api-Revision", revision);
    const response = await fetch(url, {method:"POST", headers, body:request.body, duplex:"half", redirect:"manual", signal:request.signal});
    // Never forward a redirect to Pages or send the API key to another host.
    if (response.status >= 300 && response.status < 400) {
      return new Response(null, {status:502});
    }
    return response;
  },
};
