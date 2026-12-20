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
    if (response.status === 400) {
      // The Pages handler keeps the original error for retry decisions.
      // Only allowlisted protocol identifiers may enter the Worker log.
      const error = (await response.clone().json().catch(() => null))?.error;
      const code = [error?.status, error?.code].find(value =>
        ["INVALID_ARGUMENT", "FAILED_PRECONDITION", "invalid_request", "invalid_argument"].includes(value));
      const violations = Array.isArray(error?.details)
        ? error.details.flatMap(item => Array.isArray(item?.fieldViolations) ? item.fieldViolations : [])
        : [];
      const field = violations.map(item => item?.field).find(value =>
        ["model", "input", "contents", "generation_config.thinking_level", "generation_config.max_output_tokens"].includes(value));
      console.warn("Gemini rejection", code || "unknown", field || "unspecified");
    }
    return response;
  },
};
