import {
  absUrl,
  escHtml,
  imageAttrs,
  replaceMarker,
  resolveEventHref,
  resolveEventHrefEn,
  serializeEventRow,
  serializePostRow,
  splitEventsByDate,
} from "../_lib/render.js";
import {
  fetchChannelYoutubeVideos,
  renderLiteYoutubeHtml,
  renderVideoObjectScriptTag,
  YOUTUBE_CHANNEL_URL,
} from "../_lib/youtube.js";

export function renderBioNextEventHtml(upcoming, bookedMap, isEn = false) {
  if (!upcoming || upcoming.length === 0) {
    const href = isEn ? "/en/schedule/" : "/lich-hoat-dong/";
    return `<article class="bio-card bio-card--featured bio-card--quiet">
        <span class="bio-card-kicker">${isEn ? "Weekly Gatherings" : "Lịch gặp định kỳ"}</span>
        <h2 class="bio-card-title">
          <a class="card-link" href="${href}">${isEn ? "See Upcoming Schedule & Past Memories" : "Xem Lịch hoạt động & Kỷ niệm đã qua"}</a>
        </h2>
        <p class="bio-card-desc">${
          isEn
            ? "New sessions open each week in Hoa Lac. Check the schedule or join our Zalo group for instant updates."
            : "Lịch buổi gặp mới được mở hằng tuần tại Hòa Lạc. Xem lịch hoặc vào Nhóm Zalo để nhận thông báo sớm."
        }</p>
        <span class="bio-card-arrow" aria-hidden="true">${isEn ? "Browse schedule →" : "Xem lịch hoạt động →"}</span>
      </article>`;
  }

  const ev = upcoming[0];
  const title = isEn ? (ev.titleEn || ev.title) : ev.title;
  const summary = isEn ? (ev.summaryEn || ev.summary) : ev.summary;
  const baseHref = isEn ? resolveEventHrefEn(ev) : resolveEventHref(ev);
  const rsvpHref = `${baseHref}${isEn ? "#rsvp" : "#dang-ky"}`;
  const booked = (bookedMap?.get(ev.id) || 0) + Number(ev.externalBooked || 0);
  const cap = Number(ev.seatCapacity || 0);
  const isFull = cap > 0 && booked >= cap;
  const canBook = !ev.rsvpClosed && !isFull;
  let seatPill = "";
  if (ev.rsvpClosed) {
    seatPill = isEn ? "RSVP Closed" : "Đã đóng đăng ký";
  } else if (cap > 0) {
    const left = Math.max(0, cap - booked);
    seatPill =
      left === 0
        ? isEn
          ? "All seats filled"
          : "Đã đủ chỗ tham dự"
        : isEn
          ? `${left}/${cap} seats left`
          : `Còn ${left}/${cap} chỗ`;
  } else {
    seatPill = isEn ? "Free entry · 15s RSVP" : "Miễn phí · Giữ chỗ 15 giây";
  }

  const actionsHtml = canBook
    ? `<a class="btn btn--primary btn--sm" href="${escHtml(rsvpHref)}">${isEn ? "Reserve a seat" : "Giữ chỗ ngay"}</a>
            <a class="btn btn--outline btn--sm" href="${escHtml(baseHref)}">${isEn ? "Details" : "Xem thư mời"}</a>`
    : `<a class="btn btn--outline btn--sm" href="${escHtml(baseHref)}">${isEn ? "View details" : "Xem chi tiết"}</a>`;

  return `<article class="bio-card bio-card--featured">
        <img ${imageAttrs(ev.image || "/assets/images/activity-workshop.jpg", "(max-width: 720px) 92vw, 320px")} alt="${escHtml(ev.imageAlt || title)}" width="640" height="420" loading="eager" decoding="async" class="bio-featured-img">
        <div class="bio-featured-body">
          <div class="bio-featured-meta">
            <span class="bio-live-dot" aria-hidden="true"></span>
            <span>${isEn ? "Next Gathering" : "Sắp diễn ra"}</span>
            <span aria-hidden="true">·</span>
            <span class="bio-seat-chip">${escHtml(seatPill)}</span>
          </div>
          <h2 class="bio-card-title">
            <a class="card-link" href="${escHtml(baseHref)}">${escHtml(title)}</a>
          </h2>
          <p class="bio-card-desc">${escHtml(summary)}</p>
          <p class="bio-card-facts">${escHtml(ev.dateDisplay || ev.date)}${ev.time ? ` · ${escHtml(ev.time)}` : ""} · ${escHtml(ev.location || (isEn ? "Hoa Lac, Hanoi" : "Hòa Lạc, Hà Nội"))}</p>
          <footer class="bio-featured-actions">
            ${actionsHtml}
          </footer>
        </div>
      </article>`;
}

export function renderBioYoutubeSectionHtml(videos, isEn = false) {
  if (!videos || videos.length === 0) return "";
  const cards = videos
    .slice(0, 2)
    .map((v) =>
      renderLiteYoutubeHtml({
        videoId: v.videoId,
        title: v.title,
        isEn,
        compact: true,
      })
    )
    .join("\n        ");

  return `<section class="bio-video-block" aria-labelledby="bio-yt-heading">
        <div class="bio-section-head">
          <h2 id="bio-yt-heading">${isEn ? "Latest on YouTube" : "Mới nhất trên YouTube"}</h2>
          <a href="${escHtml(YOUTUBE_CHANNEL_URL)}" target="_blank" rel="noopener noreferrer me">@holarise_org ↗</a>
        </div>
        <div class="bio-video-grid">
          ${cards}
        </div>
      </section>`;
}

export function renderBioLatestStoryHtml(post, isEn = false) {
  if (!post) return "";
  const href = isEn ? `/en/journey/${post.slug}/` : `/hanh-trinh/${post.slug}/`;
  return `<article class="bio-card bio-card--story">
        <img ${imageAttrs(post.image || "/assets/images/activity-environment.jpg", "(max-width: 720px) 92vw, 240px")} alt="${escHtml(post.imageAlt || post.title)}" width="480" height="320" loading="lazy" decoding="async" class="bio-story-img">
        <div class="bio-story-body">
          <span class="bio-card-kicker">${isEn ? "Latest Field Story" : "Hành trình mới ghi lại"} · ${escHtml(post.dateDisplay || post.date)}</span>
          <h2 class="bio-card-title">
            <a class="card-link" href="${escHtml(href)}">${escHtml(post.title)}</a>
          </h2>
          <p class="bio-card-desc">${escHtml(post.excerpt)}</p>
        </div>
      </article>`;
}

export async function renderBioPageResponse({ request, env, isEn = false, youtubeFetcher }) {
  const staticPath = isEn ? "/en/bio/index.html" : "/bio/index.html";
  if (!env?.ASSETS) {
    return new Response("Not Found", { status: 404 });
  }
  const assetRes = await env.ASSETS.fetch(new Request(new URL(staticPath, request.url)));
  if (!assetRes || !assetRes.ok) {
    return new Response("Not Found", { status: 404 });
  }

  let html = await assetRes.text();
  if (!env?.DB) {
    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" },
    });
  }

  const [eventsRes, bookedRes, latestPostRow, ytVideos] = await Promise.all([
    env.DB.prepare(
      "SELECT * FROM events WHERE status = 'published' ORDER BY sort_order ASC, date ASC, created_at DESC LIMIT 40"
    )
      .all()
      .catch(() => ({ results: [] })),
    env.DB.prepare(
      "SELECT event_id, COUNT(*) AS cnt FROM registrations WHERE status != 'cancelled' AND event_id != '' GROUP BY event_id"
    )
      .all()
      .catch(() => ({ results: [] })),
    env.DB.prepare("SELECT * FROM posts WHERE status = 'published' ORDER BY date DESC, created_at DESC LIMIT 1")
      .first()
      .catch(() => null),
    fetchChannelYoutubeVideos({
      limit: 2,
      ...(youtubeFetcher ? { fetcher: youtubeFetcher } : {}),
    }),
  ]);

  const bookedMap = new Map();
  for (const r of bookedRes?.results || []) {
    bookedMap.set(r.event_id, Number(r.cnt || 0));
  }
  const { upcoming } = splitEventsByDate((eventsRes?.results || []).map(serializeEventRow));
  const latestPost = latestPostRow ? serializePostRow(latestPostRow) : null;

  html = replaceMarker(html, "BIO_NEXT_EVENT", renderBioNextEventHtml(upcoming, bookedMap, isEn));
  html = replaceMarker(html, "BIO_YOUTUBE", renderBioYoutubeSectionHtml(ytVideos, isEn));
  if (latestPost) {
    html = replaceMarker(html, "BIO_LATEST_STORY", renderBioLatestStoryHtml(latestPost, isEn));
  }

  if (ytVideos.length > 0) {
    const pageUrl = absUrl(isEn ? "/en/bio/" : "/bio/");
    const videoLd = ytVideos
      .map((v) =>
        renderVideoObjectScriptTag({
          videoId: v.videoId,
          title: v.title,
          description: v.description || v.title,
          uploadDate: v.published,
          pageUrl,
        })
      )
      .join("");
    if (videoLd) {
      html = html.replace("</head>", `${videoLd}\n</head>`);
    }
  }

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}

export async function onRequestGet({ request, env }) {
  return renderBioPageResponse({ request, env, isEn: false });
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
