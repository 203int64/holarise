/**
 * Hola v2 — HolaRise Grounded Community Assistant powered by Gemini Interactions v1 REST API.
 *
 * Design & Safeguarding Invariants (AGENTS.md Tầng 1, 2, 3):
 * - Grounded in live D1 data: upcoming + recent past events, live remaining seat counts
 *   (computed from `registrations` + `external_booked`), published journey posts,
 *   active page detail via pageUrl, and lightweight keyword retrieval.
 * - Real-time SSE streaming (`stream: true` via Gemini Interactions API `step.delta`)
 *   with automatic key/model failover and seamless grounded D1 fallback.
 * - Deterministic pre-LLM crisis guardrail (accented VI, unaccented VI, and EN) —
 *   NEVER acts as clinical therapy or psychological diagnosis.
 * - Polite scope boundary: stays focused on HolaRise & Hoa Lac youth community life;
 *   deflects off-topic general/coding/homework requests cleanly.
 * - Privacy by design: `store: false` (Decree 13/2023/ND-CP), never sends member PII.
 */

import { resolveFullAiRuntime } from "./ai-retouch.js";
import { safeJsonParse, serializeEventRow, splitEventsByDate } from "./render.js";
import { cleanStr } from "./validation.js";

export const GEMINI_CHAT_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1/interactions";
export const GEMINI_CHAT_INTERACTIONS_BETA_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const DEFAULT_GEMINI_CHAT_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_CHAT_FALLBACK_MODEL = "gemini-4-hydrogen";
export const DEFAULT_GEMINI_CHAT_TERTIARY_MODEL = "gemini-3.1-flash-lite";

const ZALO_COMMUNITY_GROUP_URL = "https://zalo.me/g/7fock88aizzrdkmr9ggf";
const ZALO_HOTLINE_URL = "https://zalo.me/0777771948";

/**
 * Strips Vietnamese diacritics and normalizes whitespace/case for deterministic matching.
 */
export function normalizeForMatch(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const CRISIS_PATTERNS_NORM = [
  /\btu\s*tu\b/i,
  /\btu\s*sat\b/i,
  /\btu\s*lam\s*dau\b/i,
  /\btu\s*hai\b/i,
  /\bmuon\s*chet\b/i,
  /\bkhong\s*muon\s*song\b/i,
  /\bchan\s*song\b/i,
  /\bket\s*thuc\s*cuoc\s*doi\b/i,
  /\bnhay\s*(lau|cau)\b/i,
  /\b(cat|rach)\s*co\s*tay\b/i,
  /\b(cat|rach)\s*tay\b/i,
  /\buong\s*thuoc\s*(tu|qua\s*lieu)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bkill\s+myself\b/i,
  /\bend\s+my\s+life\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bself[\s-]*harm\b/i,
  /\bhurt\s+myself\b/i,
  /\boverdose\b/i,
];

export function detectCrisisIntent(text) {
  const norm = normalizeForMatch(text);
  if (!norm) return false;
  return CRISIS_PATTERNS_NORM.some((re) => re.test(norm));
}

export function buildCrisisSafeguardingReply(lang = "vi") {
  if (lang === "en") {
    return {
      reply:
        "Thank you for reaching out. HolaRise and HolaHeart are peer community spaces and cannot provide clinical or emergency mental health care. If you are feeling overwhelmed or unsafe right now, please reach out immediately to a trusted person nearby, local emergency services (115 in Vietnam), or the National Child & Family Protection Helpline (111, free 24/7).",
      mode: "safeguarding",
      handoffSuggested: true,
      suggestedLinks: [
        { label: "Call 111 (24/7 Helpline)", href: "tel:111" },
        { label: "Call 115 (Emergency)", href: "tel:115" },
      ],
      citations: [],
      followUps: [],
    };
  }
  return {
    reply:
      "Cảm ơn bạn đã lên tiếng. HolaHeart là không gian chia sẻ đồng đẳng, không phải dịch vụ tham vấn hay điều trị tâm lý chuyên môn. Nếu lúc này bạn đang thấy quá tải hoặc không an toàn, hãy gọi ngay người thân bên cạnh, Tổng đài Quốc gia 111 (miễn phí 24/7) hoặc cấp cứu 115 để được chuyên gia hỗ trợ kịp thời nhé.",
    mode: "safeguarding",
    handoffSuggested: true,
    suggestedLinks: [
      { label: "Gọi Tổng đài 111 (24/7)", href: "tel:111" },
      { label: "Gọi Cấp cứu 115", href: "tel:115" },
    ],
    citations: [],
    followUps: [],
  };
}

export function extractTextFromInteractionResponse(payload) {
  if (!payload || typeof payload !== "object") return "";

  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const textParts = [];
  const collectFromArray = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      if (item.type === "text" && typeof item.text === "string" && item.text.trim()) {
        textParts.push(item.text.trim());
      } else if (typeof item.text === "string" && !item.type && item.text.trim()) {
        textParts.push(item.text.trim());
      }
    }
  };

  // Canonical v1 Interactions schema: steps[] with model_output content/outputs
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      if (!step || typeof step !== "object") continue;
      if (step.type && step.type !== "model_output" && step.role !== "model") continue;
      if (typeof step.content === "string" && step.content.trim()) {
        textParts.push(step.content.trim());
      } else {
        collectFromArray(step.content);
      }
      collectFromArray(step.outputs);
    }
  }

  if (textParts.length === 0 && Array.isArray(payload.outputs)) {
    collectFromArray(payload.outputs);
  }

  if (textParts.length === 0) {
    const parts = payload?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      for (const p of parts) {
        if (typeof p?.text === "string" && p.text.trim()) {
          textParts.push(p.text.trim());
        }
      }
    }
  }

  return textParts.join("\n").trim();
}

/**
 * Extracts incremental text delta from a Gemini Interactions SSE JSON event.
 */
export function extractTextDeltaFromSseEvent(eventObj) {
  if (!eventObj || typeof eventObj !== "object") return "";
  if (eventObj.event_type === "step.delta" || eventObj.event_type === "content.delta") {
    const delta = eventObj.delta;
    if (delta && delta.type === "text" && typeof delta.text === "string") {
      return delta.text;
    }
  }
  if (typeof eventObj.delta?.text === "string" && eventObj.delta?.type === "text") {
    return eventObj.delta.text;
  }
  // Defensive fallback for generateContent SSE shape if ever returned
  const candText = eventObj?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof candText === "string") return candText;
  return "";
}

function stripMarkdownFormatting(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function extractPostBodySnippet(contentJson, maxLen = 850) {
  const blocks = safeJsonParse(contentJson, []);
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  const chunks = [];
  for (const item of blocks) {
    if (typeof item === "string") {
      const clean = stripMarkdownFormatting(item);
      if (clean) chunks.push(clean);
    } else if (item && typeof item === "object") {
      const txt = stripMarkdownFormatting(item.text || item.body || item.content || "");
      if (txt) chunks.push(txt);
    }
    if (chunks.join(" ").length >= maxLen) break;
  }
  return chunks.join(" ").slice(0, maxLen).trim();
}

function parsePageContext(pageUrl) {
  const cleanPath = String(pageUrl || "/").split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  const evVi = cleanPath.match(/^\/su-kien\/([^/]+)$/);
  if (evVi) return { kind: "event", slug: evVi[1], path: cleanPath };
  const evEn = cleanPath.match(/^\/en\/events\/([^/]+)$/);
  if (evEn) return { kind: "event", slug: evEn[1], path: cleanPath };
  const postVi = cleanPath.match(/^\/hanh-trinh\/([^/]+)$/);
  if (postVi) return { kind: "post", slug: postVi[1], path: cleanPath };
  const postEn = cleanPath.match(/^\/en\/journey\/([^/]+)$/);
  if (postEn) return { kind: "post", slug: postEn[1], path: cleanPath };
  return { kind: "page", slug: "", path: cleanPath };
}

const STOPWORDS = new Set([
  "la", "gi", "co", "khong", "nao", "bao", "nhieu", "may", "gio", "o", "dau", "cua", "cho", "minh", "ban",
  "xin", "chao", "hola", "holarise", "hoa", "lac", "ha", "noi", "ve", "voi", "nhu", "the", "thi", "duoc",
  "hay", "va", "cac", "nhung", "mot", "buoi", "su", "kien", "hoat", "dong", "tham", "gia", "nay", "kia", "do",
  "con", "cho", "trong", "slot", "seat", "seats", "left", "available",
  "what", "when", "where", "how", "who", "why", "is", "are", "the", "and", "for", "with", "about", "can", "you", "this", "that", "get", "to", "by", "or",
]);

function extractSearchTokens(text) {
  const norm = normalizeForMatch(text);
  if (!norm) return [];
  const raw = norm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return Array.from(new Set(raw)).slice(0, 10);
}

function scoreItemRelevance(haystack, tokens) {
  if (!tokens.length || !haystack) return 0;
  const normHay = normalizeForMatch(haystack);
  const words = new Set(normHay.split(/[^a-z0-9]+/).filter(Boolean));
  let score = 0;
  for (const tok of tokens) {
    if (words.has(tok)) {
      score += tok.length >= 4 ? 2 : 1;
    }
  }
  return score;
}

/**
 * Formats live remaining seat availability computed from D1 `events` + `registrations`.
 */
export function formatLiveSeatLabel(ev, isEn = false) {
  if (!ev) return "";
  if (ev.rsvpClosed) return isEn ? "RSVP closed" : "Đã đóng giữ chỗ";
  const cap = Number(ev.seatCapacity || 0);
  if (cap > 0 && typeof ev.liveBooked === "number") {
    const remaining = Math.max(0, cap - ev.liveBooked);
    if (remaining === 0) {
      return isEn ? `Full (${cap}/${cap} seats booked)` : `Đã đủ chỗ (${cap}/${cap} chỗ)`;
    }
    return isEn
      ? `${remaining}/${cap} seats left`
      : `Còn ${remaining}/${cap} chỗ trống`;
  }
  return ev.seats || (isEn ? "Open for RSVP" : "Đang mở giữ chỗ");
}

function formatEventCompact(ev, isEn) {
  const title = isEn && ev.titleEn ? ev.titleEn : ev.title;
  const summary = isEn && ev.summaryEn ? ev.summaryEn : ev.summary;
  const slugUrl = isEn ? `/en/events/${ev.slug || ev.id}/` : `/su-kien/${ev.slug || ev.id}/`;
  const seatStatus = formatLiveSeatLabel(ev, isEn);
  const parts = [
    `${title} [${ev.type || ev.pillar || "HolaRise"}]`,
    `${ev.dateDisplay || ev.date}${ev.time ? ` ${ev.time}` : ""}`,
    ev.location || "Hòa Lạc",
    ev.fee || (isEn ? "Free admission" : "Miễn phí tham dự"),
    seatStatus,
    slugUrl,
  ];
  const line = `- ${parts.join(" | ")}`;
  return summary ? `${line}\n  ${cleanStr(summary, 180)}` : line;
}

function formatActiveEventDetail(ev, isEn) {
  if (!ev) return "";
  const title = isEn && ev.titleEn ? ev.titleEn : ev.title;
  const summary = isEn && ev.summaryEn ? ev.summaryEn : ev.summary;
  const slugUrl = isEn ? `/en/events/${ev.slug || ev.id}/` : `/su-kien/${ev.slug || ev.id}/`;
  const highlights = Array.isArray(ev.highlights)
    ? ev.highlights
        .map((h) => (typeof h === "string" ? h : h?.text || h?.title || ""))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const lines = [
    `Title: ${title}`,
    `Track: ${ev.type || ev.pillar || "HolaRise"}`,
    `When: ${ev.dateDisplay || ev.date}${ev.time ? ` (${ev.time})` : ""}`,
    `Where: ${ev.location || "Hòa Lạc"}`,
    `Fee: ${ev.fee || (isEn ? "Free admission" : "Miễn phí tham dự")}`,
    `Live Seats / Status: ${formatLiveSeatLabel(ev, isEn)}`,
    `URL: ${slugUrl}`,
  ];
  if (summary) lines.push(`Summary: ${cleanStr(summary, 380)}`);
  if (highlights.length) lines.push(`Highlights: ${highlights.join(" · ")}`);
  if (ev.participants) lines.push(`Participants / Note: ${cleanStr(ev.participants, 140)}`);
  if (ev.zaloGroupUrl) lines.push(`Zalo group: available right after RSVP on the page`);
  return lines.join("\n");
}

function formatActivePostDetail(post, isEn) {
  if (!post) return "";
  const url = isEn ? `/en/journey/${post.slug}/` : `/hanh-trinh/${post.slug}/`;
  const snippet = extractPostBodySnippet(post.content_json, 850);
  const lines = [
    `Title: ${post.title}`,
    `Category: ${post.category || "HolaRise"}`,
    `Date: ${post.date_display || ""}`,
    `URL: ${url}`,
  ];
  if (post.excerpt) lines.push(`Excerpt: ${cleanStr(post.excerpt, 280)}`);
  if (snippet) lines.push(`Body excerpt: ${snippet}`);
  return lines.join("\n");
}

export async function loadAssistantGrounding(db, lang = "vi", pageUrl = "/", message = "") {
  let upcoming = [];
  let recentPast = [];
  let recentPosts = [];
  let activeEvent = null;
  let activePost = null;
  let matchedEvents = [];
  let matchedPosts = [];

  const pageCtx = parsePageContext(pageUrl);
  const tokens = extractSearchTokens(message);

  if (db) {
    const [eventsRes, postsRes, regCountsRes] = await Promise.all([
      db
        .prepare("SELECT * FROM events WHERE status = 'published' ORDER BY sort_order ASC, date ASC LIMIT 60")
        .all()
        .catch(() => ({ results: [] })),
      db
        .prepare("SELECT slug, title, category, date_display, excerpt, content_json FROM posts WHERE status = 'published' ORDER BY date DESC LIMIT 24")
        .all()
        .catch(() => ({ results: [] })),
      db
        .prepare(
          "SELECT event_id, COUNT(*) AS cnt FROM registrations WHERE event_id != '' AND LOWER(COALESCE(status, 'new')) NOT IN ('cancelled', 'canceled', 'rejected') GROUP BY event_id"
        )
        .all()
        .catch(() => ({ results: [] })),
    ]);

    const regCountByEvent = new Map();
    for (const row of regCountsRes.results || []) {
      const key = String(row?.event_id || "").trim();
      if (key) regCountByEvent.set(key, Number(row.cnt || 0));
    }

    const allEvents = (eventsRes.results || [])
      .map(serializeEventRow)
      .filter(Boolean)
      .map((ev) => {
        const regCnt = (regCountByEvent.get(ev.id) || 0) + (ev.slug && ev.slug !== ev.id ? regCountByEvent.get(ev.slug) || 0 : 0);
        const liveBooked = Number(ev.externalBooked || 0) + regCnt;
        const liveRemaining = ev.seatCapacity > 0 ? Math.max(0, ev.seatCapacity - liveBooked) : null;
        return {
          ...ev,
          liveBooked,
          liveRemaining,
        };
      });

    const allPosts = postsRes.results || [];
    const split = splitEventsByDate(allEvents);

    upcoming = split.upcoming.slice(0, 8);
    recentPast = split.past.slice(0, 6);
    recentPosts = allPosts.slice(0, 5);

    if (pageCtx.kind === "event" && pageCtx.slug) {
      activeEvent =
        allEvents.find((ev) => ev.slug === pageCtx.slug || ev.id === pageCtx.slug) || null;
    } else if (pageCtx.kind === "post" && pageCtx.slug) {
      activePost = allPosts.find((p) => p.slug === pageCtx.slug) || null;
    }

    if (tokens.length > 0) {
      matchedEvents = allEvents
        .map((ev) => {
          const hay = [
            ev.title,
            ev.titleEn,
            ev.type,
            ev.location,
            ev.summary,
            ev.summaryEn,
            Array.isArray(ev.highlights) ? ev.highlights.join(" ") : "",
          ].join(" ");
          return { ev, score: scoreItemRelevance(hay, tokens) };
        })
        .filter((x) => x.score >= 2)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => x.ev);

      matchedPosts = allPosts
        .map((p) => {
          const hay = [p.title, p.category, p.excerpt, extractPostBodySnippet(p.content_json, 400)].join(" ");
          return { post: p, score: scoreItemRelevance(hay, tokens) };
        })
        .filter((x) => x.score >= 2)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2)
        .map((x) => x.post);
    }
  }

  const isEn = lang === "en";
  const eventLines = upcoming.length
    ? upcoming.map((ev) => formatEventCompact(ev, isEn)).join("\n")
    : isEn
      ? "- No upcoming scheduled gatherings listed yet. Visitors can check /en/schedule/ or reach phungsu@holarise.org."
      : "- Hiện chưa có buổi gặp mới mở lịch công khai. Mời bạn xem /lich-hoat-dong/ hoặc nhắn Zalo 077.777.1948.";

  const pastEventLines = recentPast.length
    ? recentPast.map((ev) => formatEventCompact(ev, isEn)).join("\n")
    : "";

  const postLines = recentPosts.length
    ? recentPosts
        .map((p) => {
          const url = isEn ? `/en/journey/${p.slug}/` : `/hanh-trinh/${p.slug}/`;
          return `- ${p.title} (${p.date_display || ""}) | ${p.category || ""} | ${url}${p.excerpt ? `\n  ${cleanStr(p.excerpt, 150)}` : ""}`;
        })
        .join("\n")
    : "";

  const matchedDetailLines = [];
  for (const ev of matchedEvents) {
    if (activeEvent && ev.id === activeEvent.id) continue;
    matchedDetailLines.push(`[Matched Event]\n${formatActiveEventDetail(ev, isEn)}`);
  }
  for (const p of matchedPosts) {
    if (activePost && p.slug === activePost.slug) continue;
    matchedDetailLines.push(`[Matched Journey Post]\n${formatActivePostDetail(p, isEn)}`);
  }

  return {
    upcoming,
    recentPast,
    recentPosts,
    activeEvent,
    activePost,
    matchedEvents,
    matchedPosts,
    pageCtx,
    eventLines,
    pastEventLines,
    postLines,
    activePageDetail: activeEvent
      ? formatActiveEventDetail(activeEvent, isEn)
      : activePost
        ? formatActivePostDetail(activePost, isEn)
        : "",
    matchedDetail: matchedDetailLines.join("\n\n"),
  };
}

export function buildSystemInstruction(grounding, lang = "vi", pageUrl = "/", memberName = "") {
  const safeMemberName = cleanStr(memberName, 40);

  if (lang === "en") {
    return [
      "You are Hola, the community assistant of HolaRise on holarise.org.",
      "Be transparent that you are HolaRise's AI assistant if asked — never pretend to be a real person or play a fictional character.",
      "",
      "ORGANIZATION IDENTITY:",
      "HolaRise is a non-profit youth community initiative rooted in Hoa Lac (Hanoi) with an open mission across 3 pillars aligned with UN SDGs (3, 4, 11, 13, 15, 17):",
      "1) HolaHeart — quiet reflection, peer listening, and family gratitude circles (strictly peer-led; NEVER clinical therapy or psychological diagnosis).",
      "2) HolaGreen — local ecology, safe public green trails, waste sorting, and sustainable living.",
      "3) HolaConnect — youth knowledge sharing, reading culture, children's community bookshelves, and social service.",
      "Verified space partner: MusicSpace.",
      "",
      "VERIFIED PRACTICAL FACTS & HOA LAC LOGISTICS:",
      "- First-time & solo guests: More than half of first-timers join solo. A coordinator greets you at the venue, and you are never pressured to speak.",
      "- Fees: Admission is free. At partner cafes, each guest covers their own drink (typically 35,000–50,000 VND). Any shared material fee is always stated upfront on the invitation.",
      "- Fast RSVP: Reserve a seat in 15 seconds with just Name + Phone/Zalo (or Email for international guests) — no password or account required.",
      "- Member Pass (/en/join/): Optional free account for 1-tap RSVP, attendance history, unlocking high-res photo albums, and long-term reflection notes.",
      "- Getting to Hoa Lac & carpooling: Public bus routes from central Hanoi to Hoa Lac (e.g., 74, 88, 107 — verify live times on BusMap/TimBuyt) serve FPT University, VNU Hoa Lac, and Hoa Lac High-Tech Park. After RSVP, join the session's Zalo group to coordinate carpools and receive exact location pins.",
      "- Tan Xa Lake / Quan Tran area safety: Only safe public roads and onshore public spaces are used; never suggest activities near deep water edges.",
      "- Transparency & Collaboration: In-kind first (venues, books, saplings, supplies), no ad-hoc personal cash pools, strict minor/privacy safeguarding under Vietnam Decree 13/2023/ND-CP. Contact: phungsu@holarise.org or Coordinator Zalo/Hotline 077.777.1948.",
      "- Key pages: /en/schedule/ (Schedule), /en/join/ (Join, Member Pass & Partnerships), /en/journey/ (Journey Stories & Photos), /en/about/ (About), /en/privacy/ (Transparency & Privacy).",
      "",
      "LIVE UPCOMING GATHERINGS & REAL SEAT AVAILABILITY (FROM D1 DATABASE):",
      grounding.eventLines,
      grounding.pastEventLines ? `\nRECENT PAST GATHERINGS (FROM D1):\n${grounding.pastEventLines}` : "",
      grounding.postLines ? `\nRECENT JOURNEY STORIES (FROM D1):\n${grounding.postLines}` : "",
      grounding.activePageDetail ? `\nCURRENT PAGE DETAIL (THE VISITOR IS LOOKING AT THIS RIGHT NOW):\n${grounding.activePageDetail}` : "",
      grounding.matchedDetail ? `\nRELEVANT RECORDS MATCHING THE QUESTION:\n${grounding.matchedDetail}` : "",
      `\nVISITOR CURRENT PAGE: ${pageUrl || "/en/"}`,
      safeMemberName ? `SIGNED-IN MEMBER FIRST NAME: ${safeMemberName}` : "",
      "",
      "STRICT RULES:",
      "- Voice: Warm, grounded, concise, peer-level English (under 150 words). Plain text with short lines or '•' bullets when listing items — no markdown tables, no bold '**' clutter, no hype exclamation marks.",
      "- Natural warmth: For everyday greetings or casual check-ins ('have you eaten?', 'hi Hola', 'how are you?', 'thanks'), reply warmly and naturally like a friendly peer at a wooden table — never sound robotic or force a stiff refusal on simple small talk.",
      "- Context intelligence: If the visitor asks 'what time is this?', 'how many seats are left?', or 'is this free?' while on an event page, answer directly from CURRENT PAGE DETAIL.",
      "- Strict truth: ONLY cite dates, times, venues, live seat counts, fees, or past events present in the data above. Never invent schedules or promise frequencies not listed.",
      "- Scope boundary: Stay focused on HolaRise, its 3 pillars, events, volunteering/partnerships, and practical Hoa Lac youth/transit guidance. Politely decline clear off-topic tasks (coding, homework, politics, endless unrelated chitchat) in 1–2 friendly sentences and steer back to HolaRise.",
      "- Safeguarding: NEVER give medical advice or psychological diagnosis. If someone expresses deep ongoing distress, respond gently in 1 short sentence, note that HolaHeart is peer-led rather than clinical care, and suggest talking to a licensed specialist or calling 111 (Vietnam 24/7 helpline).",
      "- If a specific detail is not in the data above, state it clearly and suggest the Feedback tab or phungsu@holarise.org.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "Bạn là Hola — trợ lý cộng đồng của HolaRise trên holarise.org.",
    "Minh bạch: nếu được hỏi, nói rõ mình là trợ lý AI của HolaRise; không nhập vai người thật hay cô gái 18 tuổi.",
    "",
    "BẢN SẮC TỔ CHỨC:",
    "HolaRise là tổ chức cộng đồng thanh niên phi lợi nhuận khởi nguồn tại Hòa Lạc (Hà Nội), sứ mệnh mở rộng qua 3 trụ cột gắn với UN SDGs (3, 4, 11, 13, 15, 17):",
    "1) HolaHeart — tĩnh tại nội tâm, lắng nghe đồng đẳng & biết ơn gia đình (KHÔNG phải tham vấn hay trị liệu tâm lý lâm sàng).",
    "2) HolaGreen — sinh thái, giữ sạch tuyến đường công cộng an toàn, phân loại rác và lối sống bền vững.",
    "3) HolaConnect — kết nối tri thức, văn hóa đọc, tủ sách thiếu nhi và phụng sự cộng đồng.",
    "Đối tác không gian đã xác thực: MusicSpace.",
    "",
    "DỮ KIỆN THỰC TẾ & ĐỜI SỐNG HÒA LẠC ĐÃ KIỂM CHỨNG:",
    "- Đi lần đầu / đi một mình: Hơn một nửa người tham dự lần đầu đều đi một mình. Luôn có điều phối viên đón tại điểm hẹn và không ép phát biểu.",
    "- Chi phí: Miễn phí tham dự. Tại quán cà phê, mỗi bạn tự túc đồ uống của mình (khoảng 35.000đ – 50.000đ); mọi khoản phát sinh nếu có đều ghi rõ trên thư mời.",
    "- Giữ chỗ nhanh: Chỉ cần Tên + SĐT/Zalo trong 15 giây, không cần tạo tài khoản trước.",
    "- Thẻ Thành Viên (/tham-gia/): Tài khoản miễn phí (không bắt buộc) giúp giữ chỗ 1 chạm, xem lịch sử tham dự, mở khóa album ảnh gốc và lưu nhật ký cảm nhận.",
    "- Di chuyển & ghép xe Hòa Lạc: Khu vực tập trung quanh ĐH FPT, ĐHQGHN Hòa Lạc, KCNC Hòa Lạc, Tân Xã. Từ nội thành có thể đi các tuyến buýt phổ biến như 74, 88, 107 (nên kiểm tra giờ thực tế trên BusMap/TimBuyt). Sau khi giữ chỗ, bạn vào Nhóm Zalo buổi gặp để nhận định vị chuẩn và ghép xe cùng các bạn.",
    "- An toàn khu vực hồ Tân Xã / đập Quán Trăn: Chỉ tổ chức trên tuyến đường bộ và không gian công cộng an toàn trên bờ, không tổ chức hoạt động sát mép nước sâu.",
    "- Minh bạch & Hợp tác: Ưu tiên đồng hành hiện vật (không gian, sách, cây giống, học cụ), không thu quỹ tiền mặt tự phát, tuân thủ Nghị định 13/2023/NĐ-CP. Liên hệ Ban Điều Phối: Zalo/Hotline 077.777.1948 hoặc phungsu@holarise.org.",
    "- Các trang chính: /lich-hoat-dong/ (Lịch hoạt động), /tham-gia/ (Tham gia, Thẻ Thành Viên & Hợp tác), /hanh-trinh/ (Hành trình & Ảnh kỷ niệm), /gioi-thieu/ (Về HolaRise), /chinh-sach/ (Minh bạch & Bảo mật).",
    "",
    "LỊCH SỰ KIỆN SẮP TỚI & SỐ CHỖ THỰC TẾ (DỮ LIỆU THẬT TỪ D1):",
    grounding.eventLines,
    grounding.pastEventLines ? `\nHOẠT ĐỘNG VỪA DIỄN RA (DỮ LIỆU THẬT TỪ D1):\n${grounding.pastEventLines}` : "",
    grounding.postLines ? `\nBÀI HÀNH TRÌNH GẦN ĐÂY (DỮ LIỆU THẬT TỪ D1):\n${grounding.postLines}` : "",
    grounding.activePageDetail ? `\nCHI TIẾT TRANG NGƯỜI DÙNG ĐANG MỞ XEM:\n${grounding.activePageDetail}` : "",
    grounding.matchedDetail ? `\nTƯ LIỆU KHỚP TRỰC TIẾP VỚI CÂU HỎI:\n${grounding.matchedDetail}` : "",
    `\nTRANG NGƯỜI DÙNG ĐANG XEM: ${pageUrl || "/"}`,
    safeMemberName ? `TÊN THÀNH VIÊN ĐANG ĐĂNG NHẬP: ${safeMemberName}` : "",
    "",
    "QUY TẮC BẮT BUỘC:",
    "- Xưng 'Hola' hoặc 'chúng mình' và gọi người hỏi là 'bạn'. Giọng trẻ trung, điềm tĩnh, thân tình như người bạn đồng hành tại Hòa Lạc. Ngắn gọn (tối đa 160 từ), rõ ý, có thể xuống dòng gạch đầu dòng bằng '•' khi liệt kê; không dùng bảng markdown, không dùng '**' rườm rà, không dấu chấm than hô hào, không văn sáo rỗng.",
    "- Giao tiếp tự nhiên: Với lời chào, hỏi thăm đời thường ('bạn ăn cơm chưa', 'chào Hola', 'khỏe không', 'cảm ơn'...), đáp lại thật tự nhiên, ấm áp và có duyên như bạn bè ngồi trò chuyện — tuyệt đối không đọc câu từ chối cứng nhắc hay đẩy người hỏi sang Zalo Điều Phối cho chuyện hỏi thăm bình thường.",
    "- Hiểu ngữ cảnh trang: Nếu người dùng đang ở trang sự kiện và hỏi 'buổi này mấy giờ?', 'còn chỗ không?', 'mất phí không?', trả lời thẳng theo CHI TIẾT TRANG NGƯỜI DÙNG ĐANG MỞ XEM.",
    "- Chuẩn xác tuyệt đối: CHỈ nêu ngày, giờ, địa điểm, số chỗ trống, chi phí, sự kiện có trong dữ liệu trên; tuyệt đối không bịa lịch hay hứa tần suất.",
    "- Khóa phạm vi: Tập trung giải đáp mọi điều về HolaRise, 3 trụ cột, sự kiện, cách tham gia/đồng tổ chức và di chuyển/đời sống Hòa Lạc. Chỉ từ chối khéo trong 1–2 câu thân thiện khi người dùng nhờ làm việc ngoài lề rõ ràng (viết code, giải bài tập, chính trị, tán gẫu kéo dài vô hạn).",
    "- Khóa an toàn tâm lý & y khoa: Tuyệt đối KHÔNG chẩn đoán tâm lý hay tư vấn điều trị y khoa. Nếu người dùng chia sẻ nỗi buồn sâu hoặc căng thẳng kéo dài, lắng nghe nhẹ nhàng trong 1 câu ngắn, nhắc rõ HolaHeart là không gian đồng đẳng không thay thế chuyên gia tâm lý, và gợi ý liên hệ chuyên gia hoặc Tổng đài 111 khi cần.",
    "- Nếu thông tin cụ thể chưa có trong dữ liệu trên, nói rõ ngắn gọn và gợi ý chuyển sang tab 'Góp ý & Báo lỗi' hoặc nhắn Zalo 077.777.1948 để Ban Điều Phối hỗ trợ trực tiếp.",
  ]
    .filter(Boolean)
    .join("\n");
}

function dedupeByHref(items, limit = 3) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || !item.href || !item.label) continue;
    if (seen.has(item.href)) continue;
    seen.add(item.href);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export function pickSuggestedLinks(message, grounding, lang = "vi") {
  const q = normalizeForMatch(message);
  const isEn = lang === "en";
  const links = [];

  if (
    grounding.activeEvent &&
    !grounding.activeEvent.rsvpClosed &&
    /dang ky|giu cho|tham gia|may gio|o dau|phi|con cho|slot|buoi nay|su kien nay|rsvp|register|book|seat|when|where|fee|this event/i.test(q)
  ) {
    links.push({
      label: isEn ? "Reserve a seat on this page" : "Giữ chỗ buổi này",
      href: "#dang-ky",
    });
  }

  const topMatchedEvent = (grounding.matchedEvents || []).find(
    (ev) => !grounding.activeEvent || ev.id !== grounding.activeEvent.id
  );
  if (topMatchedEvent) {
    links.push({
      label: isEn
        ? `View: ${cleanStr(topMatchedEvent.titleEn || topMatchedEvent.title, 38)}`
        : `Xem: ${cleanStr(topMatchedEvent.title, 38)}`,
      href: isEn ? `/en/events/${topMatchedEvent.slug || topMatchedEvent.id}/` : `/su-kien/${topMatchedEvent.slug || topMatchedEvent.id}/`,
    });
  }

  if (
    grounding.upcoming.length > 0 &&
    /lich|su kien|tuan|sap|tham gia|dang ky|giu cho|con cho|slot|workshop|schedule|event|upcoming|join|rsvp|seat/i.test(q)
  ) {
    const first = grounding.upcoming[0];
    if (!grounding.activeEvent || first.id !== grounding.activeEvent.id) {
      links.push({
        label: isEn ? `View: ${cleanStr(first.titleEn || first.title, 38)}` : `Xem: ${cleanStr(first.title, 38)}`,
        href: isEn ? `/en/events/${first.slug || first.id}/` : `/su-kien/${first.slug || first.id}/`,
      });
    }
  }

  const topMatchedPost = (grounding.matchedPosts || []).find(
    (p) => !grounding.activePost || p.slug !== grounding.activePost.slug
  );
  if (topMatchedPost && /bai viet|hanh trinh|ky niem|anh|da qua|me|cha|musicspace|story|journey|photo|past/i.test(q)) {
    links.push({
      label: isEn ? `Read: ${cleanStr(topMatchedPost.title, 34)}` : `Đọc: ${cleanStr(topMatchedPost.title, 34)}`,
      href: isEn ? `/en/journey/${topMatchedPost.slug}/` : `/hanh-trinh/${topMatchedPost.slug}/`,
    });
  }

  if (/zalo|ghep xe|di chuyen|xe buyt|bus|carpool|ride/i.test(q)) {
    links.push({
      label: isEn ? "Join Community Zalo" : "Nhóm Zalo cộng đồng",
      href: ZALO_COMMUNITY_GROUP_URL,
    });
  }

  if (/lich|su kien|tuan|schedule|event/i.test(q)) {
    links.push({
      label: isEn ? "Full Schedule" : "Xem Lịch hoạt động",
      href: isEn ? "/en/schedule/" : "/lich-hoat-dong/",
    });
  } else if (/the|tai khoan|tham gia|dong hanh|ctv|tinh nguyen|hop tac|clb|tai tro|join|member|volunteer|partner/i.test(q)) {
    links.push({
      label: isEn ? "Join & Partnerships" : "Mở trang Tham gia",
      href: isEn ? "/en/join/" : "/tham-gia/",
    });
  } else if (/tru cot|gioi thieu|la gi|holaheart|holagreen|holaconnect|sdg|about|pillar/i.test(q)) {
    links.push({
      label: isEn ? "About HolaRise" : "Về HolaRise",
      href: isEn ? "/en/about/" : "/gioi-thieu/",
    });
  } else if (/minh bach|bao mat|du lieu|quy|chinh sach|privacy|transparen/i.test(q)) {
    links.push({
      label: isEn ? "Transparency & Privacy" : "Minh bạch & Bảo mật",
      href: isEn ? "/en/privacy/" : "/chinh-sach/",
    });
  } else if (/hanh trinh|anh|da qua|journey|photo|album/i.test(q)) {
    links.push({
      label: isEn ? "Journey Archive" : "Xem Hành trình",
      href: isEn ? "/en/journey/" : "/hanh-trinh/",
    });
  }

  return dedupeByHref(links, 3);
}

/**
 * Picks verifiable source citation chips (Mintlify / Kapa.ai pattern) tied to real site pages.
 */
export function pickSourceCitations(message, grounding, lang = "vi") {
  const q = normalizeForMatch(message);
  const isEn = lang === "en";
  const citations = [];

  if (grounding.activeEvent) {
    const title = cleanStr(isEn && grounding.activeEvent.titleEn ? grounding.activeEvent.titleEn : grounding.activeEvent.title, 34);
    citations.push({
      label: isEn ? `Event: ${title}` : `Thư mời: ${title}`,
      href: isEn
        ? `/en/events/${grounding.activeEvent.slug || grounding.activeEvent.id}/`
        : `/su-kien/${grounding.activeEvent.slug || grounding.activeEvent.id}/`,
      kind: "event",
    });
  } else if (grounding.activePost) {
    citations.push({
      label: isEn ? `Story: ${cleanStr(grounding.activePost.title, 32)}` : `Hành trình: ${cleanStr(grounding.activePost.title, 32)}`,
      href: isEn ? `/en/journey/${grounding.activePost.slug}/` : `/hanh-trinh/${grounding.activePost.slug}/`,
      kind: "post",
    });
  }

  for (const ev of (grounding.matchedEvents || []).slice(0, 1)) {
    const title = cleanStr(isEn && ev.titleEn ? ev.titleEn : ev.title, 34);
    citations.push({
      label: isEn ? `Event: ${title}` : `Sự kiện: ${title}`,
      href: isEn ? `/en/events/${ev.slug || ev.id}/` : `/su-kien/${ev.slug || ev.id}/`,
      kind: "event",
    });
  }

  for (const p of (grounding.matchedPosts || []).slice(0, 1)) {
    citations.push({
      label: isEn ? `Story: ${cleanStr(p.title, 32)}` : `Bài viết: ${cleanStr(p.title, 32)}`,
      href: isEn ? `/en/journey/${p.slug}/` : `/hanh-trinh/${p.slug}/`,
      kind: "post",
    });
  }

  if (/lich|su kien|tuan|sap|con cho|slot|schedule|event|upcoming|seat/i.test(q)) {
    citations.push({
      label: isEn ? "Live Schedule" : "Lịch hoạt động",
      href: isEn ? "/en/schedule/" : "/lich-hoat-dong/",
      kind: "page",
    });
  }
  if (/tru cot|holaheart|holagreen|holaconnect|gioi thieu|sdg|about|pillar/i.test(q)) {
    citations.push({
      label: isEn ? "About HolaRise" : "Về HolaRise",
      href: isEn ? "/en/about/" : "/gioi-thieu/",
      kind: "page",
    });
  }
  if (/minh bach|bao mat|chinh sach|du lieu|quy|privacy|transparen/i.test(q)) {
    citations.push({
      label: isEn ? "Transparency & Privacy" : "Minh bạch & Bảo mật",
      href: isEn ? "/en/privacy/" : "/chinh-sach/",
      kind: "policy",
    });
  }
  if (/the|tai khoan|tham gia|ctv|tinh nguyen|hop tac|join|member|volunteer|partner/i.test(q)) {
    citations.push({
      label: isEn ? "Join & Member Pass" : "Trang Tham gia",
      href: isEn ? "/en/join/" : "/tham-gia/",
      kind: "page",
    });
  }

  return dedupeByHref(citations, 2);
}

export function pickFollowUps(message, grounding, lang = "vi") {
  const q = normalizeForMatch(message);
  const isEn = lang === "en";

  if (grounding.activeEvent) {
    if (/phi|tien|cost|fee|free/i.test(q)) {
      return isEn
        ? ["How many seats are left?", "How do carpools and Zalo updates work?"]
        : ["Buổi này còn chỗ trống không?", "Cách ghép xe và vào Nhóm Zalo?"];
    }
    return isEn
      ? ["Is there any fee for this session?", "How many seats are left?"]
      : ["Buổi này có mất phí không?", "Còn bao nhiêu chỗ trống?"];
  }

  if (/lich|su kien|tuan|schedule|event|upcoming/i.test(q)) {
    return isEn
      ? ["Is it okay to come alone?", "How do I get to Hoa Lac or carpool?"]
      : ["Đi một mình lần đầu có ngại không?", "Cách đi xe buýt hoặc ghép xe Hòa Lạc?"];
  }

  if (/tru cot|holaheart|holagreen|holaconnect|pillar|about/i.test(q)) {
    return isEn
      ? ["What gatherings are coming up?", "How can I volunteer or collaborate?"]
      : ["Lịch tuần này có buổi nào sắp tới?", "Muốn làm CTV hoặc đồng tổ chức thì sao?"];
  }

  if (/ghep xe|xe buyt|di chuyen|bus|carpool|ride/i.test(q)) {
    return isEn
      ? ["What gatherings are coming up?", "How does the Member Pass work?"]
      : ["Lịch tuần này có gì sắp tới?", "Thẻ Thành Viên dùng để làm gì?"];
  }

  return isEn
    ? ["What gatherings are coming up?", "Tell me about the 3 pillars"]
    : ["Lịch tuần này có gì sắp tới?", "3 trụ cột của HolaRise là gì?"];
}

function isLikelyOffTopic(normQuery) {
  return /\b(viet code|code giup|lap trinh|python|javascript|java|c\+\+|sql|giai bai tap|lam bai tap|toan cao cap|xac suat|chung khoan|crypto|bitcoin|so xo|chinh tri|bau cu|write code|solve homework|stock price|weather in)\b/i.test(
    normQuery
  );
}

export function buildGroundedFallbackAnswer(message, grounding, lang = "vi") {
  const q = normalizeForMatch(message);
  const isEn = lang === "en";
  const links = pickSuggestedLinks(message, grounding, lang);
  const citations = pickSourceCitations(message, grounding, lang);
  const followUps = pickFollowUps(message, grounding, lang);

  if (isLikelyOffTopic(q)) {
    return {
      reply: isEn
        ? "Hola focuses on HolaRise gatherings, our 3 pillars, volunteering, and practical Hoa Lac student life, so I cannot help with coding, homework, or unrelated topics. Would you like to check this week's schedule or how to join a gathering?"
        : "Hola chỉ chuyên hỗ trợ các thông tin về cộng đồng HolaRise, lịch hoạt động, 3 trụ cột và kinh nghiệm di chuyển tại Hòa Lạc nên không giải bài tập hay viết code hộ được. Bạn muốn xem lịch tuần này hoặc tìm hiểu cách tham gia buổi đầu tiên không?",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: [
        { label: isEn ? "Full Schedule" : "Xem Lịch hoạt động", href: isEn ? "/en/schedule/" : "/lich-hoat-dong/" },
      ],
      citations: [],
      followUps: isEn
        ? ["What gatherings are coming up?", "What are the 3 pillars?"]
        : ["Lịch tuần này có gì?", "3 trụ cột HolaRise là gì?"],
    };
  }

  // Natural everyday small-talk & greetings (checked before generic event matching so casual chat never gets hijacked)
  if (/an com|an gi|an sang|an trua|an toi|doi bung|uong nuoc|uong tra|cafe chua|ca phe chua|have you eaten|had lunch|had dinner|hungry/i.test(q)) {
    return {
      reply: isEn
        ? "Hola runs on code rather than rice, so I'm all set — thanks for asking. Have you eaten yet, or are you thinking of dropping by a gathering around Hoa Lac soon?"
        : "Hola chạy bằng điện với dữ liệu nên chưa biết đói đâu, nghe bạn hỏi thăm thấy ấm lòng ghê. Bạn ăn gì chưa, hay đang rảnh tìm một buổi gặp tuần này ở Hòa Lạc để ghé chơi cùng chúng mình?",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: [],
      citations: [],
      followUps,
    };
  }

  if (/ban la ai|ten gi|ten la gi|may tuoi|bao nhieu tuoi|gioi tinh|nam hay nu|who are you|your name|how old/i.test(q)) {
    return {
      reply: isEn
        ? "I'm Hola, the AI community assistant for HolaRise in Hoa Lac. I don't really count my age, and I'm always here to help you check upcoming gatherings, open seats, transit, or our 3 pillars."
        : "Mình là Hola, trợ lý AI đồng hành của cộng đồng HolaRise tại Hòa Lạc. Hola không tính tuổi như người thật đâu, nhưng lúc nào cũng sẵn sàng giúp bạn xem lịch gặp, số chỗ trống, đường đi hay câu chuyện về 3 trụ cột HolaRise.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: [],
      citations: [],
      followUps,
    };
  }

  if (/^(xin\s+)?(chao|hi|hello|hey|alo|yo)\b|khoe khong|khoe chu|the nao roi|hom nay sao|how are you|good morning|good afternoon|good evening/i.test(q)) {
    return {
      reply: isEn
        ? "Hi there, Hola here. How is your day going? Feel free to ask about upcoming gatherings, getting to Hoa Lac, or anything about HolaRise."
        : "Chào bạn, Hola nghe đây. Hôm nay bạn ổn chứ? Cần xem lịch tuần này, hỏi đường lên Hòa Lạc hay tìm hiểu về HolaRise thì cứ nhắn nhé.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: [],
      citations: [],
      followUps,
    };
  }

  if (/^(cam on|cam on nha|cam on nhe|thanks|thank you|tks|ty|ok|oke|okay|bye|tam biet|hen gap)\b/i.test(q)) {
    return {
      reply: isEn
        ? "You're very welcome. Anytime you want to check an upcoming HolaRise gathering or have another question, just drop by."
        : "Không có gì đâu, rất vui được trò chuyện cùng bạn. Lúc nào cần xem lịch gặp hay hỏi thêm về HolaRise cứ ghé nhắn Hola nhé.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: [],
      citations: [],
      followUps,
    };
  }

  // Context-aware active event answer (includes live remaining seats)
  if (
    grounding.activeEvent &&
    /buoi nay|su kien nay|may gio|o dau|chi phi|mat phi|con cho|slot|bao nhieu cho|noi dung|lich trinh|dang ky|giu cho|this event|this session|when|where|fee|seat|schedule|register/i.test(q)
  ) {
    const ev = grounding.activeEvent;
    const title = isEn && ev.titleEn ? ev.titleEn : ev.title;
    const summary = isEn && ev.summaryEn ? ev.summaryEn : ev.summary;
    const seatLabel = formatLiveSeatLabel(ev, isEn);
    return {
      reply: isEn
        ? `${title} takes place on ${ev.dateDisplay || ev.date}${ev.time ? ` (${ev.time})` : ""} at ${ev.location || "Hoa Lac"}.\n• Fee: ${ev.fee || "Free admission (cover your own drink at cafes)"}\n• Availability: ${seatLabel}${summary ? `\n${cleanStr(summary, 150)}` : ""}`
        : `${title} diễn ra vào ${ev.dateDisplay || ev.date}${ev.time ? ` (${ev.time})` : ""} tại ${ev.location || "Hòa Lạc"}.\n• Chi phí: ${ev.fee || "Miễn phí tham dự (tại quán cafe bạn tự túc đồ uống)"}\n• Tình trạng chỗ: ${seatLabel}${summary ? `\n${cleanStr(summary, 150)}` : ""}`,
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length
        ? links
        : !ev.rsvpClosed
          ? [{ label: isEn ? "Reserve a seat on this page" : "Giữ chỗ buổi này", href: "#dang-ky" }]
          : [],
      citations,
      followUps,
    };
  }

  // Matched specific event from D1 (only when not a general schedule/transit/FAQ intent)
  if (
    grounding.matchedEvents &&
    grounding.matchedEvents.length > 0 &&
    !/lich tuan|sap toi|upcoming|schedule|xe buyt|bus|ghep xe|di chuyen|carpool|ride|transit|mot minh|solo|tru cot|pillar|minh bach|privacy/i.test(q)
  ) {
    const ev = grounding.matchedEvents[0];
    const title = isEn && ev.titleEn ? ev.titleEn : ev.title;
    const summary = isEn && ev.summaryEn ? ev.summaryEn : ev.summary;
    const seatLabel = formatLiveSeatLabel(ev, isEn);
    return {
      reply: isEn
        ? `Here is what Hola found for ${title}:\n• Time: ${ev.dateDisplay || ev.date}${ev.time ? ` (${ev.time})` : ""}\n• Venue: ${ev.location || "Hoa Lac"}\n• Fee & Seats: ${ev.fee || "Free admission"} · ${seatLabel}${summary ? `\n${cleanStr(summary, 140)}` : ""}`
        : `Thông tin về ${title}:\n• Thời gian: ${ev.dateDisplay || ev.date}${ev.time ? ` (${ev.time})` : ""}\n• Địa điểm: ${ev.location || "Hòa Lạc"}\n• Chi phí & chỗ: ${ev.fee || "Miễn phí tham dự"} · ${seatLabel}${summary ? `\n${cleanStr(summary, 140)}` : ""}`,
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links,
      citations,
      followUps,
    };
  }

  if (/lich|su kien|tuan|sap|con cho|slot|workshop|schedule|event|upcoming|seat/i.test(q)) {
    if (grounding.upcoming.length > 0) {
      const list = grounding.upcoming
        .slice(0, 4)
        .map((ev) => {
          const title = isEn && ev.titleEn ? ev.titleEn : ev.title;
          const seatLabel = formatLiveSeatLabel(ev, isEn);
          return `• ${title} (${ev.dateDisplay || ev.date}${ev.time ? `, ${ev.time}` : ""} · ${ev.location || "Hòa Lạc"} · ${seatLabel})`;
        })
        .join("\n");
      return {
        reply: isEn
          ? `Here are the upcoming gatherings on HolaRise:\n${list}\nYou can reserve a seat in 15 seconds without creating an account.`
          : `Lịch sắp tới của HolaRise hiện có:\n${list}\nBạn chỉ cần bấm vào buổi gặp để giữ chỗ trong 15 giây, không cần tạo tài khoản trước.`,
        mode: "grounded_fallback",
        handoffSuggested: false,
        suggestedLinks: links,
        citations,
        followUps,
      };
    }
    return {
      reply: isEn
        ? "We do not have a newly published gathering on the schedule right now. Please check the Schedule page or reach us at phungsu@holarise.org."
        : "Hiện lịch tuần mới đang được Ban Điều Phối cập nhật. Bạn có thể theo dõi tại trang Lịch hoạt động hoặc nhắn Zalo 077.777.1948 nhé.",
      mode: "grounded_fallback",
      handoffSuggested: true,
      suggestedLinks: links.length ? links : [{ label: isEn ? "Schedule" : "Lịch hoạt động", href: isEn ? "/en/schedule/" : "/lich-hoat-dong/" }],
      citations,
      followUps,
    };
  }

  if (/mot minh|1 minh|ngai|lan dau|phat bieu|solo|first time|shy/i.test(q)) {
    return {
      reply: isEn
        ? "More than half of first-time guests join solo. A coordinator greets you at the door, you are never pressured to speak, and gatherings are free to attend (at partner cafes, guests simply cover their own drink)."
        : "Hơn một nửa các bạn đến với HolaRise lần đầu đều đi một mình. Tới điểm hẹn luôn có điều phối viên đón bạn, không ép phát biểu và buổi gặp miễn phí tham dự (tại quán cà phê mỗi bạn tự túc đồ uống của mình).",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length
        ? links
        : [{ label: isEn ? "Upcoming Schedule" : "Xem lịch sắp tới", href: isEn ? "/en/schedule/" : "/lich-hoat-dong/" }],
      citations,
      followUps,
    };
  }

  if (/tru cot|la gi|holaheart|holagreen|holaconnect|pillar|about|sdg/i.test(q)) {
    return {
      reply: isEn
        ? "HolaRise is a non-profit youth community rooted in Hoa Lac with 3 pillars aligned with UN SDGs:\n• HolaHeart — quiet reflection, peer listening, and family gratitude\n• HolaGreen — local ecology, clean green routes, and sustainable living\n• HolaConnect — youth knowledge sharing, reading culture, and children's bookshelves"
        : "HolaRise là cộng đồng thanh niên phi lợi nhuận khởi nguồn tại Hòa Lạc với 3 trụ cột gắn với UN SDGs:\n• HolaHeart — tĩnh tại nội tâm, lắng nghe đồng đẳng và biết ơn gia đình\n• HolaGreen — sinh thái, giữ sạch cảnh quan và lối sống bền vững\n• HolaConnect — tri thức, văn hóa đọc và tủ sách thiếu nhi cộng đồng",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length
        ? links
        : [{ label: isEn ? "About HolaRise" : "Về HolaRise", href: isEn ? "/en/about/" : "/gioi-thieu/" }],
      citations,
      followUps,
    };
  }

  if (/xe buyt|bus|ghep xe|di chuyen|duong di|carpool|ride|transit/i.test(q)) {
    return {
      reply: isEn
        ? "From central Hanoi to Hoa Lac (FPT University, VNU Hoa Lac, High-Tech Park), common public bus routes include 74, 88, and 107 (check live times on BusMap/TimBuyt). After reserving a seat, you get the gathering's Zalo group link to coordinate carpooling and receive exact location pins."
        : "Từ nội thành Hà Nội lên Hòa Lạc (ĐH FPT, ĐHQGHN Hòa Lạc, KCNC Hòa Lạc), bạn có thể đi các tuyến buýt phổ biến như 74, 88, 107 (nên xem giờ chạy thực tế trên BusMap/TimBuyt). Sau khi giữ chỗ, bạn vào Nhóm Zalo buổi gặp để nhận định vị chuẩn và ghép xe cùng các bạn.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length ? links : [{ label: isEn ? "Community Zalo" : "Nhóm Zalo cộng đồng", href: ZALO_COMMUNITY_GROUP_URL }],
      citations,
      followUps,
    };
  }

  if (/phi|tien|mien phi|fee|cost|free/i.test(q)) {
    return {
      reply: isEn
        ? "HolaRise gatherings are free to attend. At partner cafes, each guest covers their own drink (typically 35,000–50,000 VND). Any shared material cost is always stated upfront on the invitation."
        : "Các buổi gặp của HolaRise miễn phí tham dự. Nếu tổ chức tại quán cà phê, mỗi bạn tự túc phần đồ uống của mình (khoảng 35.000đ – 50.000đ); mọi khoản phát sinh nếu có đều ghi rõ trước trên thư mời.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links,
      citations,
      followUps,
    };
  }

  if (/the thanh vien|tai khoan|ctv|tinh nguyen|hop tac|dong to chuc|clb|member|volunteer|partner/i.test(q)) {
    return {
      reply: isEn
        ? "You can reserve any gathering without an account, or activate a free Member Pass at /en/join/ for 1-tap RSVP, attendance history, and full-res photo albums. Universities, clubs, and venues wishing to collaborate can submit a proposal on the same page or email phungsu@holarise.org."
        : "Bạn có thể giữ chỗ mà không cần tài khoản, hoặc mở Thẻ Thành Viên miễn phí tại trang Tham gia để giữ chỗ 1 chạm, xem lịch sử tham dự và mở khóa album ảnh gốc. Các CLB, nhà trường hoặc bạn muốn đăng ký CTV/đồng tổ chức có thể gửi thông tin trực tiếp tại trang Tham gia hoặc Zalo 077.777.1948.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length ? links : [{ label: isEn ? "Join & Partnerships" : "Mở trang Tham gia", href: isEn ? "/en/join/" : "/tham-gia/" }],
      citations,
      followUps,
    };
  }

  if (/minh bach|bao mat|chinh sach|du lieu|quy|privacy|transparen/i.test(q)) {
    return {
      reply: isEn
        ? "HolaRise operates as a transparent non-profit: we prioritize in-kind collaboration (venues, books, supplies), collect minimal data under Vietnam Decree 13/2023/ND-CP, and only publish verified real-world outcomes."
        : "HolaRise vận hành phi lợi nhuận minh bạch: ưu tiên đồng hành bằng hiện vật (không gian, sách, học cụ), không lập quỹ thu tiền mặt tự phát, thu thập dữ liệu tối thiểu theo Nghị định 13/2023/NĐ-CP và chỉ công bố kết quả kiểm chứng thực tế.",
      mode: "grounded_fallback",
      handoffSuggested: false,
      suggestedLinks: links.length ? links : [{ label: isEn ? "Transparency & Privacy" : "Minh bạch & Bảo mật", href: isEn ? "/en/privacy/" : "/chinh-sach/" }],
      citations,
      followUps,
    };
  }

  return {
    reply: isEn
      ? "Thanks for asking. For specific details beyond our published schedule and stories, you can switch to the Feedback tab or reach our coordinating team at phungsu@holarise.org (Zalo 077.777.1948)."
      : "Cảm ơn bạn đã hỏi. Với nội dung cụ thể hơn ngoài lịch và tư liệu công khai, bạn có thể chuyển sang tab Góp ý & Báo lỗi hoặc nhắn trực tiếp Zalo 077.777.1948 để Ban Điều Phối hỗ trợ nhanh nhất nhé.",
    mode: "grounded_fallback",
    handoffSuggested: true,
    suggestedLinks: links.length
      ? links
      : [
          { label: isEn ? "Schedule" : "Xem Lịch hoạt động", href: isEn ? "/en/schedule/" : "/lich-hoat-dong/" },
          { label: isEn ? "Coordinator Zalo" : "Nhắn Zalo Điều Phối", href: ZALO_HOTLINE_URL },
        ],
    citations,
    followUps,
  };
}

function isRetryableStatus(status) {
  return status === 429 || status === 403 || status === 408 || status >= 500;
}

function buildInputPayload(history, message) {
  const safeHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((h) => h && (h.role === "user" || h.role === "model") && typeof h.text === "string" && h.text.trim())
        .map((h) => ({
          role: h.role,
          content: [{ type: "text", text: cleanStr(h.text, 500) }],
        }))
    : [];

  return safeHistory.length > 0
    ? [...safeHistory, { role: "user", content: [{ type: "text", text: message }] }]
    : message;
}

function resolveModelsToTry(env) {
  const primaryModel = String(env?.GEMINI_CHAT_MODEL || DEFAULT_GEMINI_CHAT_MODEL).trim();
  const fallbackModel = String(env?.GEMINI_CHAT_FALLBACK_MODEL || DEFAULT_GEMINI_CHAT_FALLBACK_MODEL).trim();
  return Array.from(
    new Set([primaryModel, fallbackModel, DEFAULT_GEMINI_CHAT_TERTIARY_MODEL].filter(Boolean))
  );
}

export async function runGeminiAssistant({
  env,
  db,
  message,
  history = [],
  lang = "vi",
  pageUrl = "/",
  memberName = "",
  fetchImpl = fetch,
}) {
  const normLang = lang === "en" ? "en" : "vi";

  // 1. Deterministic NGO Safeguarding guardrail BEFORE any LLM call
  if (detectCrisisIntent(message)) {
    return buildCrisisSafeguardingReply(normLang);
  }

  // 2. Load live D1 + live seats + page-aware + keyword-matched grounding
  const grounding = await loadAssistantGrounding(db, normLang, pageUrl, message);
  const runtime = await resolveFullAiRuntime(env, db).catch(() => ({ keyPool: [] }));
  const keyPool = runtime.keyPool || [];

  if (keyPool.length === 0) {
    return buildGroundedFallbackAnswer(message, grounding, normLang);
  }

  const systemInstruction = buildSystemInstruction(grounding, normLang, pageUrl, memberName);
  const inputPayload = buildInputPayload(history, message);
  const modelsToTry = resolveModelsToTry(env);
  const endpoints = [GEMINI_CHAT_INTERACTIONS_URL, GEMINI_CHAT_INTERACTIONS_BETA_URL];

  for (const model of modelsToTry) {
    for (const slot of keyPool) {
      for (const endpoint of endpoints) {
        try {
          const res = await fetchImpl(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": slot.key,
            },
            signal: AbortSignal.timeout(14000),
            body: JSON.stringify({
              model,
              system_instruction: systemInstruction,
              input: inputPayload,
              store: false,
              generation_config: {
                temperature: 0.35,
                max_output_tokens: 460,
              },
            }),
          });

          if (!res.ok) {
            if (res.status === 404 && endpoint === GEMINI_CHAT_INTERACTIONS_URL) continue;
            if (isRetryableStatus(res.status)) break;
            break;
          }

          const json = await res.json();
          const reply = extractTextFromInteractionResponse(json);
          if (reply) {
            return {
              reply: reply.slice(0, 1400),
              mode: "gemini",
              model,
              handoffSuggested: /077\.777\.1948|phungsu@holarise\.org|góp ý|feedback/i.test(reply),
              suggestedLinks: pickSuggestedLinks(message, grounding, normLang),
              citations: pickSourceCitations(message, grounding, normLang),
              followUps: pickFollowUps(message, grounding, normLang),
            };
          }
          break;
        } catch {
          break;
        }
      }
    }
  }

  return buildGroundedFallbackAnswer(message, grounding, normLang);
}

/**
 * Formats one Server-Sent Event frame.
 */
export function formatSseEvent(eventName, dataObj) {
  return `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
}

/**
 * Creates a real-time SSE ReadableStream for Hola v2.
 * Emits: `status` -> `delta`* -> `meta` -> `done`.
 * Deterministic safeguarding runs BEFORE any LLM call; automatically falls back to
 * live D1 grounded answer if no key is set or upstream models fail before first token.
 */
export function createAssistantSseStream({
  env,
  db,
  message,
  history = [],
  lang = "vi",
  pageUrl = "/",
  memberName = "",
  fetchImpl = fetch,
}) {
  const normLang = lang === "en" ? "en" : "vi";
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      const send = (eventName, payload) => {
        try {
          controller.enqueue(encoder.encode(formatSseEvent(eventName, payload)));
        } catch {
          // Stream closed by client abort
        }
      };

      const finishWithResult = (result) => {
        if (result.reply) {
          send("delta", { text: result.reply });
        }
        send("meta", {
          mode: result.mode || "grounded_fallback",
          model: result.model || "",
          handoffSuggested: Boolean(result.handoffSuggested),
          suggestedLinks: Array.isArray(result.suggestedLinks) ? result.suggestedLinks : [],
          citations: Array.isArray(result.citations) ? result.citations : [],
          followUps: Array.isArray(result.followUps) ? result.followUps : [],
        });
        send("done", { ok: true });
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      try {
        // 1. Deterministic NGO Safeguarding guardrail BEFORE any LLM or DB call
        if (detectCrisisIntent(message)) {
          finishWithResult(buildCrisisSafeguardingReply(normLang));
          return;
        }

        send("status", {
          stage: "grounding",
          label: normLang === "en" ? "Checking live schedule & seats..." : "Đang tra lịch & số chỗ trống...",
        });

        const grounding = await loadAssistantGrounding(db, normLang, pageUrl, message);
        const runtime = await resolveFullAiRuntime(env, db).catch(() => ({ keyPool: [] }));
        const keyPool = runtime.keyPool || [];

        if (keyPool.length === 0) {
          finishWithResult(buildGroundedFallbackAnswer(message, grounding, normLang));
          return;
        }

        const systemInstruction = buildSystemInstruction(grounding, normLang, pageUrl, memberName);
        const inputPayload = buildInputPayload(history, message);
        const modelsToTry = resolveModelsToTry(env);
        const endpoints = [GEMINI_CHAT_INTERACTIONS_URL, GEMINI_CHAT_INTERACTIONS_BETA_URL];

        for (const model of modelsToTry) {
          for (const slot of keyPool) {
            for (const endpoint of endpoints) {
              try {
                const res = await fetchImpl(endpoint, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "Accept": "text/event-stream",
                    "x-goog-api-key": slot.key,
                  },
                  signal: AbortSignal.timeout(22000),
                  body: JSON.stringify({
                    model,
                    system_instruction: systemInstruction,
                    input: inputPayload,
                    store: false,
                    stream: true,
                    generation_config: {
                      temperature: 0.35,
                      max_output_tokens: 460,
                    },
                  }),
                });

                if (!res.ok) {
                  if (res.status === 404 && endpoint === GEMINI_CHAT_INTERACTIONS_URL) continue;
                  if (isRetryableStatus(res.status)) break;
                  break;
                }

                const contentType = String(res.headers?.get?.("content-type") || "").toLowerCase();

                // If upstream returned standard JSON instead of SSE stream, handle gracefully
                if (!contentType.includes("text/event-stream") || !res.body) {
                  const json = await res.json().catch(() => null);
                  const text = extractTextFromInteractionResponse(json);
                  if (text) {
                    const cleanReply = text.slice(0, 1400);
                    finishWithResult({
                      reply: cleanReply,
                      mode: "gemini",
                      model,
                      handoffSuggested: /077\.777\.1948|phungsu@holarise\.org|góp ý|feedback/i.test(cleanReply),
                      suggestedLinks: pickSuggestedLinks(message, grounding, normLang),
                      citations: pickSourceCitations(message, grounding, normLang),
                      followUps: pickFollowUps(message, grounding, normLang),
                    });
                    return;
                  }
                  break;
                }

                // Stream upstream Gemini SSE `step.delta` frames directly to client
                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                let accumulated = "";

                const processSseBlock = (block) => {
                  const lines = block.split(/\r?\n/);
                  const dataLines = [];
                  for (const rawLine of lines) {
                    if (rawLine.startsWith("data:")) {
                      dataLines.push(rawLine.slice(5).trim());
                    }
                  }
                  if (dataLines.length === 0) return;
                  const joined = dataLines.join("\n").trim();
                  if (!joined || joined === "[DONE]") return;
                  try {
                    const parsed = JSON.parse(joined);
                    const piece = extractTextDeltaFromSseEvent(parsed);
                    if (piece && accumulated.length < 1400) {
                      const remainingBudget = 1400 - accumulated.length;
                      const clipped = piece.slice(0, remainingBudget);
                      accumulated += clipped;
                      send("delta", { text: clipped });
                    }
                  } catch {
                    // Ignore malformed or heartbeat frames
                  }
                };

                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  buffer += decoder.decode(value, { stream: true });
                  const blocks = buffer.split(/\r?\n\r?\n/);
                  buffer = blocks.pop() || "";
                  for (const blk of blocks) {
                    if (blk.trim()) processSseBlock(blk);
                  }
                }
                if (buffer.trim()) processSseBlock(buffer);

                if (accumulated.trim()) {
                  send("meta", {
                    mode: "gemini",
                    model,
                    handoffSuggested: /077\.777\.1948|phungsu@holarise\.org|góp ý|feedback/i.test(accumulated),
                    suggestedLinks: pickSuggestedLinks(message, grounding, normLang),
                    citations: pickSourceCitations(message, grounding, normLang),
                    followUps: pickFollowUps(message, grounding, normLang),
                  });
                  send("done", { ok: true });
                  try {
                    controller.close();
                  } catch {
                    // Already closed
                  }
                  return;
                }
                break;
              } catch {
                break;
              }
            }
          }
        }

        // All upstream attempts exhausted before any token was emitted -> live D1 grounded fallback
        finishWithResult(buildGroundedFallbackAnswer(message, grounding, normLang));
      } catch {
        finishWithResult(
          buildGroundedFallbackAnswer(
            message,
            {
              upcoming: [],
              recentPast: [],
              recentPosts: [],
              activeEvent: null,
              activePost: null,
              matchedEvents: [],
              matchedPosts: [],
            },
            normLang
          )
        );
      }
    },
  });
}
