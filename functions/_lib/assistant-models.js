export const DEFAULT_GEMINI_CHAT_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_CHAT_FALLBACK_MODEL = "gemini-4-hydrogen";
// 2.5 Flash now routes to the primary model. Use a distinct Flash-Lite model
// within the normal three-call budget before the last daily-quota reserve.
export const DEFAULT_GEMINI_CHAT_TERTIARY_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_GEMINI_CHAT_QUATERNARY_MODEL = "gemini-3.6-flash";

export const HEALTH_MODELS = Object.freeze([
  DEFAULT_GEMINI_CHAT_MODEL,
  DEFAULT_GEMINI_CHAT_FALLBACK_MODEL,
  DEFAULT_GEMINI_CHAT_TERTIARY_MODEL,
  DEFAULT_GEMINI_CHAT_QUATERNARY_MODEL
]);
