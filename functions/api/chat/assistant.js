/**
 * POST /api/chat/assistant
 * Hola — Grounded HolaRise Community Assistant endpoint.
 * - CSRF origin check + tiered rate limit (15 req / 15m guest, 25 req / 15m signed-in member)
 * - Optional Turnstile check when TURNSTILE_SECRET is configured
 * - Grounded in live D1 events/posts + active page context + deterministic crisis guardrail
 */

import { HEALTH_MODELS } from "../../_lib/assistant-models.js";
import { healthRequest } from "../../_lib/health.js";
import { createAssistantSseStream, runGeminiAssistant } from "../../_lib/assistant.js";
import {
  checkRateLimit,
  errorResponse,
  getClientIpHash,
  getSessionMember,
  jsonResponse,
  readJsonBody,
  verifyCsrfOrigin,
} from "../../_lib/security.js";
import { verifyTurnstileToken } from "../../_lib/turnstile.js";
import { cleanStr } from "../../_lib/validation.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!verifyCsrfOrigin(request)) {
    return errorResponse(403, "CSRF_BLOCKED", "Nguồn gửi yêu cầu không hợp lệ.");
  }

  const parsed = await readJsonBody(request, 18 * 1024);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data || {};
  const isEn = cleanStr(body.lang, 10).toLowerCase() === "en";

  // Honeypot trap
  if (cleanStr(body.website || body._hp, 100) !== "") {
    return jsonResponse({ ok: true, reply: "", mode: "accepted", suggestedLinks: [], citations: [], followUps: [] }, 200);
  }

  const message = cleanStr(body.message, 500);
  if (message.length < 2) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      isEn ? "Please enter a question (at least 2 characters)." : "Vui lòng nhập câu hỏi ngắn (tối thiểu 2 ký tự)."
    );
  }

  const sessionMember = env?.DB ? await getSessionMember(env.DB, request).catch(() => null) : null;
  if (!sessionMember) {
    const tsToken = body["cf-turnstile-response"] ?? body.turnstileToken ?? "";
    const tsCheck = await verifyTurnstileToken(request, env, tsToken, "assistant_chat");
    if (!tsCheck.ok) {
      return errorResponse(
        403,
        tsCheck.code || "TURNSTILE_FAILED",
        isEn
          ? "Bot verification failed. Please reload and try again."
          : "Xác minh chống bot chưa thành công. Vui lòng tải lại trang và thử lại."
      );
    }
  }

  let actorId = "";
  let priorServerStrikes = 0;

  if (env?.DB) {
    const ipHash = await getClientIpHash(request);
    actorId = sessionMember ? `mbr:${sessionMember.id}` : `ip:${ipHash}`;
    const rlKey = sessionMember ? `ai_chat_mbr:${sessionMember.id}` : `ai_chat_ip:${ipHash}`;
    const rlLimit = sessionMember ? 25 : 15;
    const rl = await checkRateLimit(env.DB, rlKey, rlLimit, 15 * 60 * 1000);
    if (!rl.allowed) {
      return errorResponse(
        429,
        "RATE_LIMITED",
        isEn
          ? "You have asked several questions in a row. Please try again in a few minutes or email phungsu@holarise.org."
          : "Bạn đã hỏi khá nhiều lượt liên tiếp. Vui lòng thử lại sau ít phút hoặc nhắn Zalo 077.777.1948 nhé.",
        null,
        { "Retry-After": String(rl.retryAfterSec) }
      );
    }

    const strikeKey = `ai_offtopic:${actorId}`;
    const nowMs = Date.now();
    const strikeRow = await env.DB.prepare("SELECT count, window_start FROM rate_limits WHERE key = ?")
      .bind(strikeKey)
      .first()
      .catch(() => null);
    if (strikeRow && nowMs - Number(strikeRow.window_start || 0) < 15 * 60 * 1000) {
      priorServerStrikes = Number(strikeRow.count || 0);
    }
  }

  const recordOffTopicStrike = async () => {
    if (!env?.DB || !actorId) return;
    await checkRateLimit(env.DB, `ai_offtopic:${actorId}`, 100, 15 * 60 * 1000).catch(() => {});
  };

  const rawPageUrl = cleanStr(body.pageUrl ?? body.page_url, 220);
  const pageUrl = rawPageUrl.startsWith("/") ? rawPageUrl : isEn ? "/en/" : "/";
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const memberName = sessionMember ? cleanStr(sessionMember.name, 40) : "";
  const wantsStream =
    Boolean(body.stream) ||
    String(request.headers.get("Accept") || "")
      .toLowerCase()
      .includes("text/event-stream");

  if (wantsStream) {
    const stream = createAssistantSseStream({
      env,
      db: env?.DB || null,
      message,
      history,
      lang: isEn ? "en" : "vi",
      pageUrl,
      memberName,
      priorServerStrikes,
      onOffTopicStrike: recordOffTopicStrike,
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  let probe;
  const model = request.headers.get("X-Hola-Model");
  if (model !== null) {
    if (!HEALTH_MODELS.includes(model) || !(await healthRequest(context, "verify")).ok) {
      return new Response(null, {status:403});
    }
    probe = {model, status:0};
  }
  const result = await runGeminiAssistant({
    probe,
    env,
    db: env?.DB || null,
    message,
    history,
    lang: isEn ? "en" : "vi",
    pageUrl,
    memberName,
    priorServerStrikes,
  });

  if (result.offTopicBlocked) {
    await recordOffTopicStrike();
  }

  return jsonResponse({
    ok: true,
    ...(probe ? {probe, model:result.model} : {}),
    reply: result.reply,
    mode: result.mode,
    handoffSuggested: Boolean(result.handoffSuggested),
    suggestedLinks: Array.isArray(result.suggestedLinks) ? result.suggestedLinks : [],
    citations: Array.isArray(result.citations) ? result.citations : [],
    followUps: Array.isArray(result.followUps) ? result.followUps : [],
  });
}
