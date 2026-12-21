import {
  BRAND_FULL_NAME,
  SITE_URL,
  absUrl,
  resolveEventHref,
  resolvePublicEventHrefEn,
  splitEventsByDate,
} from "./_lib/render.js";
import { loadStoryTranslations, localizedStory, publishedStoryPaths, storyUnavailable } from "./_lib/stories.js";

const PILLARS_SUMMARY = [
  "- **HolaConnect (Kết nối và hoạt động ngoài trời)**: Dã ngoại, âm nhạc và hoạt động ngoài trời giúp người trẻ Hòa Lạc gặp gỡ tự nhiên, mở rộng kết nối liên trường và thể hiện thế mạnh riêng.",
  "- **HolaHeart (Đối thoại và trưởng thành)**: Các buổi trò chuyện ngang hàng về gia đình, kỹ năng sống và định hướng tuổi 18–25, kết hợp đêm nhạc mộc. Ai muốn chỉ ngồi nghe đều được tôn trọng.",
  "- **HolaGreen (Chiến dịch môi trường)**: Chiến dịch bảo vệ môi trường tổ chức theo từng đợt, liên minh cùng các câu lạc bộ, nhà trường và đối tác. Hiện đang mời đối tác đồng tổ chức chiến dịch đầu tiên.",
];

export async function buildLiveLlmsTxt({ request, env }) {
  const [postsRes, eventsRes, catalog] = await Promise.all([
    env.DB.prepare("SELECT * FROM posts WHERE status = 'published' ORDER BY date DESC, created_at DESC LIMIT 100").all(),
    env.DB.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY sort_order ASC, date ASC LIMIT 100").all(),
    loadStoryTranslations(env, request),
  ]);

  const { upcoming, past } = splitEventsByDate(eventsRes.results || []);

  const upcomingLines = upcoming
    .map((ev) => {
      const href = resolveEventHref(ev);
      const titleMd = href ? `[${ev.title}](${absUrl(href)})` : ev.title;
      const metaParts = [ev.fee, ev.seats].map((v) => String(v || "").trim()).filter(Boolean);
      const meta = metaParts.length ? ` (${metaParts.join(", ")})` : "";
      const when = [ev.dateDisplay || ev.date, ev.time ? `(${ev.time})` : ""].filter(Boolean).join(" ");
      const where = ev.location ? ` — ${ev.location}` : "";
      return `- ${when}: ${titleMd}${where}${meta}`;
    })
    .filter(Boolean);

  if (upcomingLines.length === 0) {
    upcomingLines.push(
      `- Ngày và điểm hẹn được công bố theo từng buổi. Theo dõi lịch cập nhật tại ${absUrl("/lich-hoat-dong/")}.`
    );
  }

  const pastLines = past
    .map((ev) => {
      const href = resolveEventHref(ev);
      if (!href) return "";
      const when = [ev.dateDisplay || ev.date, ev.time ? `(${ev.time})` : ""].filter(Boolean).join(" ");
      const where = ev.location ? ` — ${ev.location}` : "";
      return `- ${when}: [${ev.title}](${absUrl(href)})${where}`;
    })
    .filter(Boolean);

  const storyLines = (postsRes.results || [])
    .map((row) => {
      const story = localizedStory(row, catalog, "vi");
      const { vi: viPath, en: enPath } = publishedStoryPaths(row.slug, catalog);
      if (!story || !viPath) return "";
      const enSuffix = enPath ? ` ([English](${absUrl(enPath)}))` : "";
      const excerpt = String(story.excerpt || "").trim();
      const dateLabel = story.dateDisplay ? ` (${story.dateDisplay})` : "";
      return `- [${story.title}](${absUrl(viPath)})${enSuffix}: ${excerpt}${dateLabel}`;
    })
    .filter(Boolean);

  const eventEnLines = [...upcoming, ...past]
    .map((ev) => {
      const enHref = resolvePublicEventHrefEn(ev);
      if (!enHref) return "";
      return `- [${ev.titleEn}](${absUrl(enHref)}): ${String(ev.summaryEn || "").trim()}`;
    })
    .filter(Boolean);

  const pastSection = pastLines.length
    ? `\n## Dấu mốc đã tổ chức\n${pastLines.join("\n")}\n`
    : "";
  const storySection = storyLines.length
    ? `\n## Dấu mốc & Tường thuật mới nhất\n${storyLines.join("\n")}\n`
    : "";
  const eventEnSection = eventEnLines.length
    ? `\n## English Gatherings & Archives\n${eventEnLines.join("\n")}\n`
    : "";

  return `# ${BRAND_FULL_NAME}

> Cộng đồng thanh niên phi lợi nhuận tại Hòa Lạc, phụng sự xã hội cùng sinh viên, nhà trường và các câu lạc bộ qua ba chương trình HolaConnect, HolaHeart và HolaGreen.

- Website: ${SITE_URL}
- Địa bàn khởi nguồn: Khởi nguồn từ Hòa Lạc, Hà Nội
- Văn phòng liên hệ: Tân Xã – Hòa Lạc – Thạch Thất, Hà Nội
- Nhịp sinh hoạt: Lịch cập nhật theo từng buổi
- Liên hệ: phungsu@holarise.org | Hotline/Zalo: 077.777.1948
- Kênh chính thức: YouTube: https://www.youtube.com/@holarise_org | Instagram: https://www.instagram.com/holarise_org/
- Nguyên tắc: Cộng đồng phi lợi nhuận, công khai minh bạch chi phí (nếu phát sinh) trước mỗi hoạt động.

## Các trang chính (Flagship 3+1)
- [Trang chủ](${absUrl("/")}): Tuyên ngôn, khoảnh khắc gặp gỡ tại Hòa Lạc và ba trụ cột HolaConnect, HolaHeart, HolaGreen.
- [Về HolaRise](${absUrl("/gioi-thieu/")}): Câu chuyện khởi nguồn tại Hòa Lạc, ba trụ cột, giá trị cốt lõi, nguyên tắc minh bạch và các mục tiêu phát triển bền vững.
- [Lịch hoạt động](${absUrl("/lich-hoat-dong/")}): Lịch các buổi đã chốt, lọc theo HolaConnect, HolaHeart, HolaGreen.
- [Hành trình](${absUrl("/hanh-trinh/")}): Tường thuật sự kiện, lưu bút cảm nhận thành viên và triển lãm khoảnh khắc tại Hòa Lạc.
- [Tham gia & Thẻ Thành Viên](${absUrl("/tham-gia/")}): Tạo Thẻ Thành Viên Hola (giữ chỗ nhanh, viết lưu bút) và cổng hợp tác cùng nhà trường, câu lạc bộ và đối tác.
- [Kết nối nhanh](${absUrl("/bio/")}): Lịch gặp sắp tới, Nhóm Zalo, YouTube và Instagram chính thức của HolaRise.
- [Chuẩn mực Minh bạch & An toàn](${absUrl("/chinh-sach/")}): Quy tắc cộng đồng và quyền riêng tư dữ liệu, hình ảnh.

## English Experience (\`/en/*\`)
- [Home (English)](${absUrl("/en/")}): Non-profit youth community in Hoa Lac, three pillars, upcoming gatherings, and photo moments.
- [About HolaRise (English)](${absUrl("/en/about/")}): Origin story, mission, vision, three pillars, values, transparency principles, and related UN SDGs.
- [Schedule (English)](${absUrl("/en/schedule/")}): Confirmed dates, guest reservations, and the language of each gathering.
- [Journey (English)](${absUrl("/en/journey/")}): Past gathering stories, photo archives, and participant guestbook.
- [Join & Partner (English)](${absUrl("/en/join/")}): Member Pass sign-in, university and club partnerships, and FAQs.
- [Quick Hub (English)](${absUrl("/en/bio/")}): Official links for HolaRise in Hoa Lac.
- [Transparency & Privacy (English)](${absUrl("/en/privacy/")}): NGO safeguarding standards and Decree 13/2023/ND-CP data privacy.

## Ba trụ cột
${PILLARS_SUMMARY.join("\n")}

## Lịch hoạt động sắp tới
${upcomingLines.join("\n")}
${pastSection}${storySection}${eventEnSection}
## Câu hỏi thường gặp (FAQ)
- **Ai có thể tham gia HolaRise?** HolaRise chào đón sinh viên, người trẻ đi làm và bạn bè quốc tế tại Hòa Lạc. Thư mời ghi rõ ngôn ngữ của từng buổi.
- **Làm sao để giữ chỗ?** Chọn một buổi trong Lịch hoạt động, nhập tên và số điện thoại hoặc Zalo. Bạn không cần tài khoản hay thẻ thành viên.
- **Đến một mình thì gặp ai?** Bạn có thể nhắn người đón từ thư mời. Khi bạn tới, sẽ có người ra đón và rủ bạn vào chơi cùng.
- **Chi phí thế nào?** Thư mời ghi rõ chi phí trước khi bạn giữ chỗ, kể cả những khoản tự trả như đồ uống tại quán.
- **Nhà trường và câu lạc bộ có thể cùng tổ chức không?** Bạn có thể gửi đề xuất qua mục Hợp tác. HolaRise cùng đơn vị của bạn trao đổi về hoạt động, địa điểm và cách phối hợp.
`;
}

export async function onRequestGet({ request, env }) {
  if (!env?.DB) {
    return env?.ASSETS
      ? env.ASSETS.fetch(new Request(new URL("/llms.txt", request.url)))
      : new Response("Not Found", { status: 404 });
  }

  const text = await buildLiveLlmsTxt({ request, env }).catch(() => null);
  if (!text) return storyUnavailable();

  return new Response(text, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
