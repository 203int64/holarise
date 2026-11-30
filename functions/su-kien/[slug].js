import { autoProvisionFinishedEventAlbums } from "../_lib/albums.js";
import { listEventCompanions } from "../_lib/capabilities.js";
import { canActorViewAlbum, ensureDeepControlSchema, resolveActorContext } from "../_lib/media-access.js";
import { ensureMediaApprovalSchema } from "../_lib/media-approval-schema.js";
import {
  absUrl,
  BRAND_SHORT_NAME,
  buildEventIsoTimes,
  buildEventsJsonLd,
  escHtml,
  eventArchiveSummary,
  findPublishedEvent,
  fullImageUrl,
  getEventBookingState,
  getEventSeoImage,
  imageAttrs,
  isEventFinished,
  renderClosedHeroRsvpBtnHtml,
  renderClosedRsvpBlockHtml,
  renderEventCompanionsHtml,
  renderEventLocaleLinks,
  renderSeatBarHtml,
  replaceMarker,
  resolveEventSlug,
} from "../_lib/render.js";
import { generateQrSvg } from "../_lib/qr.js";
import { ensureReflectionsSchema } from "../_lib/security.js";
import {
  extractYoutubeVideoId,
  renderLiteYoutubeHtml,
  renderVideoObjectScriptTag,
} from "../_lib/youtube.js";

const DEFAULT_ZALO_GROUP = "https://zalo.me/g/7fock88aizzrdkmr9ggf";

function isVideoRow(p) {
  return (
    p?.media_type === "video" ||
    /[?&]kind=video\b|\.(mp4|mov|webm)(?:[?#]|$)/i.test(String(p?.url || ""))
  );
}

function renderMemoryGalleryHtml(photos, ev, albumId) {
  const safeEventId = escHtml(ev.id || "");
  const safeSlug = escHtml(resolveEventSlug(ev) || "");
  const safeTitle = escHtml(ev.title || "Buổi gặp HolaRise");
  const safeAlbumId = escHtml(albumId || "");

  if (!photos || photos.length === 0) {
    return `<p class="memory-gallery-quiet">Những khung hình đầu tiên đang được Ban Hình Ảnh chọn lọc.</p>`;
  }

  const pad2 = (n) => (n < 10 ? `0${n}` : String(n));
  const tiles = photos
    .map((p, idx) => {
      const caption = p.caption || ev.title || "Khoảnh khắc HolaRise";
      const alt = p.alt || caption;
      const credit = p.photographer ? ` · Ảnh: ${p.photographer}` : "";
      const fullCap = `${caption}${credit}`;
      const isVideo =
        p.media_type === "video" ||
        /[?&]kind=video\b|\.(mp4|mov|webm)(?:[?#]|$)/i.test(String(p.url || ""));
      const isLead = idx === 0 && photos.length >= 3;
      const isWide = !isLead && idx % 6 === 3 && photos.length >= 6;
      const mediaInner = isVideo
        ? `<video src="${escHtml(p.url)}" muted playsinline preload="metadata" aria-hidden="true"></video>
           <span class="memory-video-badge" aria-hidden="true">
             <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
             <span>Video</span>
           </span>`
        : `<img ${imageAttrs(p.url, isLead || isWide ? "(max-width: 820px) 94vw, 680px" : "(max-width: 640px) 46vw, 340px")} alt="${escHtml(alt)}" width="480" height="360" loading="lazy" decoding="async">`;
      return `<button class="archive-thumb memory-stage-thumb${isLead ? " is-lead" : ""}${isWide ? " is-wide" : ""}${isVideo ? " is-video" : ""}" type="button" data-media-kind="${isVideo ? "video" : "image"}" aria-label="Xem ${isVideo ? "video" : "ảnh"} ${pad2(idx + 1)}: ${escHtml(alt)}" data-lightbox-src="${escHtml(isVideo ? p.url : fullImageUrl(p.full_url || p.url))}" data-lightbox-type="${isVideo ? "video" : "image"}" data-lightbox-alt="${escHtml(alt)}" data-lightbox-caption="${escHtml(fullCap)}">
        ${mediaInner}
        <span class="archive-thumb-idx" aria-hidden="true">${pad2(idx + 1)}</span>
        <span class="archive-thumb-cap" aria-hidden="true">${escHtml(p.photographer || caption)}</span>
      </button>`;
    })
    .join("\n        ");

  return `<div class="memory-exhibition-grid">
        ${tiles}
      </div>`;
}

async function renderMemoryStageResponse({ request, env, matched, slug }) {
  const shellRes = await env.ASSETS.fetch(
    new Request(new URL("/_templates/event-memory-shell.tpl", request.url))
  );
  if (!shellRes || !shellRes.ok) {
    return null;
  }

  await Promise.all([
    ensureMediaApprovalSchema(env.DB),
    ensureReflectionsSchema(env.DB),
    ensureDeepControlSchema(env.DB),
  ]);
  await autoProvisionFinishedEventAlbums(env);

  // Locate album linked to this finished event (by event_id first, then matching event_date)
  let album = await env.DB.prepare(
    `SELECT id, slug, title, cover_url, event_id, COALESCE(visibility, 'public') AS visibility
     FROM media_albums
     WHERE status = 'published' AND event_id = ?
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(matched.id)
    .first()
    .catch(() => null);

  if (!album && matched.date) {
    album = await env.DB.prepare(
      `SELECT id, slug, title, cover_url, event_id, COALESCE(visibility, 'public') AS visibility
       FROM media_albums
       WHERE status = 'published' AND event_date = ?
       ORDER BY created_at DESC LIMIT 1`
    )
      .bind(matched.date)
      .first()
      .catch(() => null);
  }

  const albumId = album?.id || "";
  const isRestrictedAlbum = Boolean(album && String(album.visibility || "public") !== "public");
  let canViewGallery = true;
  if (isRestrictedAlbum) {
    const actor = await resolveActorContext(env, request);
    canViewGallery = await canActorViewAlbum(env.DB, album, actor);
  }

  const [photosRes, refCountRow] = await Promise.all([
    albumId && canViewGallery
      ? env.DB.prepare(
          `SELECT id, COALESCE(NULLIF(web_url, ''), url) AS url,
                  CASE WHEN web_media_key LIKE 'ai-%' OR web_media_key LIKE 'edit-%' THEN COALESCE(NULLIF(web_url, ''), url) ELSE url END AS full_url,
                  caption, alt, photographer,
                  COALESCE(NULLIF(media_type, ''), 'image') AS media_type
           FROM media_photos
           WHERE album_id = ? AND COALESCE(approval_status, 'approved') = 'approved'
           ORDER BY sort_order ASC, created_at DESC
           LIMIT 120`
        )
          .bind(albumId)
          .all()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM activity_reflections WHERE activity_slug = ? AND status = 'approved'"
    )
      .bind(slug)
      .first()
      .catch(() => null),
  ]);

  const approvedPhotos = photosRes?.results || [];
  const approvedRefCount = Number(refCountRow?.cnt || 0);
  const pillarMeta = derivePillarMeta(matched);
  const canonicalUrl = absUrl(`/su-kien/${slug}/`);
  const firstApprovedImg = !isRestrictedAlbum
    ? approvedPhotos.find((p) => !isVideoRow(p))
    : null;
  const coverImage =
    firstApprovedImg?.url ||
    (!isRestrictedAlbum && album?.cover_url) ||
    matched.image ||
    "/assets/images/og-cover.jpg";
  const ogImage = getEventSeoImage(coverImage) || getEventSeoImage(matched.image) || "/assets/images/og-cover.jpg";
  const cleanDisplayTitle =
    String(matched.title || "")
      .replace(new RegExp(`^${pillarMeta.label}\\s*[·\\-–—:]\\s*`, "i"), "")
      .trim() || matched.title;
  const pageTitle = `Kỷ niệm · ${cleanDisplayTitle.replace(/^Workshop\s+["“](.+?)["”]$/i, "$1")} | HolaRise`;
  const archiveSummary = eventArchiveSummary(matched);
  const statsParts = [];
  if (canViewGallery && approvedPhotos.length > 0) statsParts.push(`${approvedPhotos.length} khoảnh khắc`);
  if (approvedRefCount > 0) statsParts.push(`${approvedRefCount} hương khí`);
  const statsInlineHtml = statsParts.length
    ? `<span aria-hidden="true">·</span><span>${escHtml(statsParts.join(" · "))}</span>`
    : "";

  const galleryHtml = !canViewGallery
    ? `<div class="memory-gallery-empty">
        <p>Bộ ảnh của buổi gặp này đang ở chế độ riêng tư dành cho Thành viên tham dự hoặc đã được Ban Điều Phối cấp quyền xem.</p>
        <a class="btn btn--primary btn--sm" href="/tham-gia/?next=${encodeURIComponent(`/su-kien/${slug}/`)}">Đăng nhập Thành viên để mở khóa ảnh</a>
      </div>`
    : renderMemoryGalleryHtml(approvedPhotos, matched, albumId);

  const ytVideoId = extractYoutubeVideoId(matched.youtubeUrl || "");
  const memoryVideoHtml = ytVideoId
    ? `<section class="apple-video-section" aria-label="Thước phim tổng kết buổi gặp">
    <div class="container apple-stage-container">
      ${renderLiteYoutubeHtml({
        videoId: ytVideoId,
        title: `${cleanDisplayTitle} · HolaRise`,
        isEn: false,
        kicker: "Thước phim YouTube chính thức",
      })}
    </div>
  </section>`
    : "";
  const extraJsonLd =
    buildEventsJsonLd([matched], "vi", { archive: true, image: ogImage }) +
    (ytVideoId
      ? renderVideoObjectScriptTag({
          videoId: ytVideoId,
          title: `${cleanDisplayTitle} · HolaRise`,
          description: archiveSummary,
          uploadDate: matched.date || "",
          pageUrl: canonicalUrl,
        })
      : "");
  let storyQrSvg = "";
  try {
    storyQrSvg = generateQrSvg(canonicalUrl, {
      quietZone: 2,
      fg: "#12251C",
      bg: "#FFFFFF",
      sizePx: 220,
      label: `Mã QR ${cleanDisplayTitle}`,
    });
  } catch {
    storyQrSvg = "";
  }

  const replacements = {
    __SSR_PAGE_TITLE__: escHtml(pageTitle),
    __SSR_PAGE_DESCRIPTION__: escHtml(archiveSummary),
    __SSR_CANONICAL_URL__: escHtml(canonicalUrl),
    __SSR_OG_IMAGE_URL__: escHtml(absUrl(ogImage)),
    __SSR_EXTRA_JSON_LD__: extraJsonLd,
    __SSR_EVENT_ID__: escHtml(matched.id),
    __SSR_EVENT_SLUG__: escHtml(slug),
    __SSR_EVENT_PILLAR__: escHtml(pillarMeta.key),
    __SSR_EVENT_PILLAR_LABEL__: escHtml(pillarMeta.label),
    __SSR_EVENT_TITLE__: escHtml(cleanDisplayTitle),
    __SSR_EVENT_DATE__: escHtml(matched.date || ""),
    __SSR_EVENT_DATE_DISPLAY__: escHtml(matched.dateDisplay || matched.date),
    __SSR_EVENT_LOCATION__: escHtml(matched.location),
    __SSR_EVENT_SUMMARY__: escHtml(archiveSummary),
    __SSR_MEMORY_ALBUM_ID__: escHtml(albumId),
    __SSR_MEMORY_COVER_IMAGE__: escHtml(coverImage),
    __SSR_MEMORY_COVER_IMAGE_ATTRS__: imageAttrs(coverImage, "100vw"),
    __SSR_MEMORY_STATS_INLINE_HTML__: statsInlineHtml,
    __SSR_MEMORY_GALLERY_HTML__: galleryHtml,
    __SSR_MEMORY_VIDEO_HTML__: memoryVideoHtml,
    __SSR_MEMORY_STORY_QR_SVG__: storyQrSvg,
    __SSR_MEMORY_REEL_AUDIO_URL__: escHtml(matched.reelAudioUrl || ""),
    __SSR_MEMORY_REEL_AUDIO_TITLE__: escHtml(matched.reelAudioTitle || ""),
  };

  const html = (await shellRes.text()).replace(/__SSR_[A-Z0-9_]+__/g, (token) =>
    Object.prototype.hasOwnProperty.call(replacements, token) ? replacements[token] : token
  );

  return new Response(renderEventLocaleLinks(html, matched), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": isRestrictedAlbum ? "private, no-store" : "public, max-age=0, must-revalidate",
      ...(isRestrictedAlbum ? { Vary: "Cookie" } : {}),
    },
  });
}

function derivePillarMeta(ev) {
  const key = String(ev?.pillar || "").toLowerCase();
  if (key === "holagreen") return { key: "holagreen", label: "HolaGreen" };
  if (key === "holaconnect") return { key: "holaconnect", label: "HolaConnect" };
  return { key: "holaheart", label: "HolaHeart" };
}

function formatEventShareTitle(ev, recipientName = "") {
  const { label } = derivePillarMeta(ev);
  const rawTitle = String(ev?.shortTitle || ev?.title || "").trim();
  const cleanTitle = (
    rawTitle
      .replace(new RegExp(`^${label}\\s*[·\\-–—:]\\s*`, "i"), "")
      .replace(/^Workshop\s+["“](.+?)["”]$/i, "$1")
      .trim() || rawTitle
  );
  const m = String(ev?.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const shortDate = m ? ` | ${m[3]}/${m[2]}` : "";
  const rec = String(recipientName || "").trim().slice(0, 60);
  const recPart = rec ? ` | ${rec}` : "";
  return `${label} · ${cleanTitle}${shortDate}${recPart}`;
}

function injectPersonalizedTitleTags(html, recipientName) {
  const rec = String(recipientName || "").trim().slice(0, 60);
  if (!rec) return html;
  const safeRec = escHtml(rec);
  const appendRec = (val) => (val.includes(`| ${safeRec}`) ? val : `${val} | ${safeRec}`);
  let out = html.replace(/<title>([^<]+)<\/title>/i, (_, t) => `<title>${appendRec(t)}</title>`);
  out = out.replace(
    /(<meta\s+property="og:title"\s+content=")([^"]+)(")/i,
    (_, a, t, c) => `${a}${appendRec(t)}${c}`
  );
  out = out.replace(
    /(<meta\s+name="twitter:title"\s+content=")([^"]+)(")/i,
    (_, a, t, c) => `${a}${appendRec(t)}${c}`
  );
  return out;
}

async function countWebRegistrations(db, eventId) {
  if (!db || !eventId) return 0;
  const row = await db
    .prepare("SELECT COUNT(*) AS cnt FROM registrations WHERE event_id = ? AND status != 'cancelled'")
    .bind(eventId)
    .first()
    .catch(() => null);
  return row ? Number(row.cnt) : null;
}

async function eventNotFound(request, env) {
  const asset = env?.ASSETS && await env.ASSETS.fetch(new Request(new URL("/404.html", request.url)));
  return new Response(asset?.ok ? await asset.text() : "Không tìm thấy buổi gặp.", {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function eventTemporarilyUnavailable() {
  return new Response("Chưa thể tải thông tin buổi gặp. Vui lòng thử lại sau.", {
    status: 503,
    headers: { "Cache-Control": "no-store", "Retry-After": "60" },
  });
}

export async function onRequestGet({ request, env, params }) {
  const slug = String(params?.slug || "").trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return new Response("Not Found", { status: 404 });
  }

  const reqUrl = new URL(request.url);
  const recipientParam = (reqUrl.searchParams.get("gui") || reqUrl.searchParams.get("to") || "").trim().slice(0, 60);

  // Query live D1 event first so finished events automatically transform into the Post-Event Memory Stage
  // on the exact same /su-kien/<slug>/ URL (even if a pre-rendered static invitation exists in dist/).
  let matchedEvent = null;
  if (env?.DB) {
    try {
      matchedEvent = await findPublishedEvent(env.DB, slug);
    } catch {
      return eventTemporarilyUnavailable();
    }
    if (!matchedEvent) return eventNotFound(request, env);
    if (matchedEvent.slug !== slug) {
      return Response.redirect(absUrl(`/su-kien/${matchedEvent.slug}/`) + reqUrl.search, 301);
    }

    if (matchedEvent && isEventFinished(matchedEvent) && env?.ASSETS) {
      const memoryRes = await renderMemoryStageResponse({
        request,
        env,
        matched: matchedEvent,
        slug,
      });
      return memoryRes || eventTemporarilyUnavailable();
    }
  }

  // Serve pre-rendered static invitation if it exists, enriched with live D1 seat bar, fee & personalized title
  if (env?.ASSETS) {
    const staticRes = await env.ASSETS.fetch(new Request(new URL(`/su-kien/${slug}/index.html`, request.url)));
    const staticHtml = staticRes?.ok ? await staticRes.text() : "";
    if (staticRes?.ok && (!matchedEvent || !staticHtml.includes('class="memory-stage-root'))) {
      let html = staticHtml;
      if (recipientParam) {
        html = injectPersonalizedTitleTags(html, recipientParam);
      }
      if (matchedEvent && env?.DB) {
        const needsCount = Boolean(matchedEvent.showSeatBar || Number(matchedEvent.seatCapacity || 0) > 0);
        const [webBooked, companions] = await Promise.all([
          needsCount ? countWebRegistrations(env.DB, matchedEvent.id) : Promise.resolve(0),
          listEventCompanions(env.DB, matchedEvent.id).catch(() => []),
        ]);
        const booking = getEventBookingState(matchedEvent, webBooked);
        html = replaceMarker(html, "EVENT_SEAT_BAR", webBooked === null ? "" : renderSeatBarHtml(matchedEvent, webBooked));
        html = replaceMarker(html, "EVENTS_JSON_LD", buildEventsJsonLd([matchedEvent], "vi", {
          booking: webBooked === null ? null : booking,
        }));
        html = renderEventLocaleLinks(html, matchedEvent);
        html = replaceMarker(html, "EVENT_COMPANIONS", renderEventCompanionsHtml(matchedEvent, companions, "vi"));
        if (!booking.canBook) {
          html = replaceMarker(html, "EVENT_HERO_RSVP_BTN", renderClosedHeroRsvpBtnHtml(booking, "vi"));
          html = replaceMarker(html, "EVENT_RSVP_BLOCK", renderClosedRsvpBlockHtml(matchedEvent, booking, "vi", DEFAULT_ZALO_GROUP));
        }
        if (matchedEvent.fee) {
          html = replaceMarker(html, "EVENT_FEE", escHtml(matchedEvent.fee));
        }
        if (matchedEvent.zaloGroupUrl) {
          html = html.replaceAll(DEFAULT_ZALO_GROUP, escHtml(matchedEvent.zaloGroupUrl));
        }
      }
      const headers = new Headers(staticRes.headers);
      headers.set("Content-Type", "text/html; charset=utf-8");
      headers.set("Cache-Control", recipientParam ? "private, max-age=0, must-revalidate" : "public, max-age=0, must-revalidate");
      headers.delete("Content-Length");
      headers.delete("ETag");
      return new Response(html, { status: 200, headers });
    }
  }

  if (!env?.DB || !env?.ASSETS) {
    return eventNotFound(request, env);
  }

  const shellRes = await env.ASSETS.fetch(
    new Request(new URL("/_templates/event-invitation-shell.tpl", request.url))
  );
  if (!shellRes || !shellRes.ok) {
    return eventTemporarilyUnavailable();
  }

  const matched = matchedEvent;

  const canonicalUrl = absUrl(`/su-kien/${slug}/`);
  const times = buildEventIsoTimes(matched.date, matched.time);
  const timeLabel = [matched.time, matched.dateDisplay].filter(Boolean).join(", ");
  const gcalParams = new URLSearchParams({
    action: "TEMPLATE",
    text: matched.title,
    dates: times.icsStart && times.icsEnd ? `${times.icsStart}/${times.icsEnd}` : "",
    details: `${matched.summary}\n\nChi tiết: ${canonicalUrl}`,
    location: matched.location || "Hòa Lạc, Hà Nội",
  });
  const gcalUrl = `https://calendar.google.com/calendar/render?${gcalParams.toString()}`;

  const letterParts = [];
  if (matched.summary) letterParts.push(`<p>${escHtml(matched.summary)}</p>`);
  if (matched.highlights && matched.highlights.length > 0) {
    letterParts.push(
      `<p>Điểm nhấn buổi gặp: ${matched.highlights.map((h) => escHtml(h)).join(" · ")}.</p>`
    );
  }
  letterParts.push(
    `<p class="invite-closing">Mời bạn giữ chỗ trước để chúng mình sắp xếp chu đáo và gửi định vị chi tiết trong Nhóm Zalo buổi gặp.</p>`
  );

  const needsCount = Boolean(matched.showSeatBar || Number(matched.seatCapacity || 0) > 0);
  const [webBooked, companions] = await Promise.all([
    needsCount ? countWebRegistrations(env.DB, matched.id) : Promise.resolve(0),
    listEventCompanions(env.DB, matched.id).catch(() => []),
  ]);
  const booking = getEventBookingState(matched, webBooked);
  const seatBarHtml = webBooked === null ? "" : renderSeatBarHtml(matched, webBooked);
  const companionsHtml = renderEventCompanionsHtml(matched, companions, "vi");
  const pillarMeta = derivePillarMeta(matched);
  const shareTitle = formatEventShareTitle(matched, recipientParam);

  const replacements = {
    __SSR_PAGE_TITLE__: escHtml(shareTitle),
    __SSR_PAGE_DESCRIPTION__: escHtml(matched.summary || matched.title),
    __SSR_CANONICAL_URL__: escHtml(canonicalUrl),
    __SSR_OG_IMAGE_URL__: escHtml(absUrl(matched.image)),
    __SSR_EXTRA_JSON_LD__: buildEventsJsonLd([matched], "vi", { booking: webBooked === null ? null : booking }),
    __SSR_EVENT_ID__: escHtml(matched.id),
    __SSR_EVENT_SLUG__: escHtml(slug),
    __SSR_EVENT_PILLAR__: escHtml(pillarMeta.key),
    __SSR_EVENT_PILLAR_LABEL__: escHtml(pillarMeta.label),
    __SSR_EVENT_SHARE_TITLE__: escHtml(shareTitle),
    __SSR_EVENT_KICKER__: escHtml(matched.type || "HolaRise · Thư mời tham dự"),
    __SSR_EVENT_TITLE__: escHtml(matched.title),
    __SSR_EVENT_DATE_DISPLAY__: escHtml(matched.dateDisplay || matched.date),
    __SSR_EVENT_LOCATION__: escHtml(matched.location || "Hòa Lạc, Hà Nội"),
    __SSR_EVENT_FEE__: escHtml(matched.fee || "Chi phí đang được xác nhận"),
    __SSR_EVENT_SEATS__: escHtml(matched.seats || ""),
    __SSR_EVENT_SEAT_BAR_HTML__: seatBarHtml,
    __SSR_EVENT_COMPANIONS_HTML__: companionsHtml,
    __SSR_EVENT_IMAGE__: escHtml(matched.image),
    __SSR_EVENT_IMAGE_ALT__: escHtml(matched.imageAlt || matched.title),
    __SSR_EVENT_ZALO_GROUP__: escHtml(matched.zaloGroupUrl || DEFAULT_ZALO_GROUP),
    __SSR_EVENT_HOST_SIGNATURE__: escHtml(`${(matched.type || "HolaRise").split("·")[0].trim()} · ${BRAND_SHORT_NAME}`),
    __SSR_EVENT_RSVP_HEADING__: escHtml(`Giữ chỗ cho ${matched.dateDisplay || matched.date}`),
    __SSR_INVITE_HEADLINE__: escHtml(matched.title),
    __SSR_INVITE_START_ISO__: escHtml(times.startIso || matched.date),
    __SSR_INVITE_END_ISO__: escHtml(times.endIso || matched.date),
    __SSR_INVITE_ICS_START__: escHtml(times.icsStart),
    __SSR_INVITE_ICS_END__: escHtml(times.icsEnd),
    __SSR_INVITE_TIME_LABEL__: escHtml(timeLabel),
    __SSR_INVITE_VENUE_NAME__: escHtml(matched.location || "Hòa Lạc"),
    __SSR_LETTER_BODY_HTML__: letterParts.join("\n      "),
    __SSR_GOOGLE_CAL_URL__: escHtml(gcalUrl),
  };

  let html = (await shellRes.text()).replace(/__SSR_[A-Z0-9_]+__/g, (token) =>
    Object.prototype.hasOwnProperty.call(replacements, token) ? replacements[token] : token
  );
  if (!booking.canBook) {
    html = replaceMarker(html, "EVENT_HERO_RSVP_BTN", renderClosedHeroRsvpBtnHtml(booking, "vi"));
    html = replaceMarker(html, "EVENT_RSVP_BLOCK", renderClosedRsvpBlockHtml(matched, booking, "vi", DEFAULT_ZALO_GROUP));
  }

  return new Response(renderEventLocaleLinks(html, matched), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": recipientParam ? "private, max-age=0, must-revalidate" : "public, max-age=0, must-revalidate",
    },
  });
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
