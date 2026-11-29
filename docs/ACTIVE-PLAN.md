# Active Plan — Lựa chọn 2: Editorial Bio Hub (/bio) + Thẻ Story IG 9:16 1 Chạm + Lite YouTube Sync

**Trạng thái:** Hoàn thành 4/4 Phases (được duyệt theo Giao thức 0.4)

## Mục tiêu & Ràng buộc (`AGENTS.md`)
- **North Star:** Chuyển khách từ Bio Instagram (`@holarise_org`) & YouTube (`@holarise_org`) sang giữ chỗ sự kiện trên `holarise.org` dưới `60s` trên WebView di động, đồng thời kích hoạt vòng lặp lan truyền tự nhiên qua thẻ **Instagram Story 9:16** chuẩn studio.
- **Tầng 1–3:** 0 thư viện ngoài nặng, 0 YouTube API key/quota, 100% VN ở `/bio/` & 100% EN ở `/en/bio/`, ẩn hoàn toàn SĐT/email trên mọi thẻ chia sẻ (Nghị định 13/2023), tự ẩn khối video khi kênh chưa có clip thật.

## Phases
- [x] **Phase 1 — YouTube Edge Sync, D1 `youtube_url` & Lite Facade Player (`VideoObject` JSON-LD)**
  - `migrations/0030_social_youtube_video.sql`, `functions/_lib/youtube.js`
  - Validation + Admin API + Admin UI cho `youtubeUrl` trên Sự kiện & Bài viết
  - SSR nhúng `<lite-youtube>` + `VideoObject` vào Memory Stage (`/su-kien/<slug>`, `/en/events/<slug>`) và Chi tiết bài viết (`/hanh-trinh/<slug>`, `/en/journey/<slug>`)
- [x] **Phase 2 — Editorial Bio Hub (`/bio/` & `/en/bio/`) + `/go` Redirect**
  - `templates/bio.html`, `templates/en_bio.html`, `functions/bio/index.js`, `functions/en/bio/index.js`
  - Đăng ký `build.py` (`resolve_lang_pair`, `sitemap.xml`, `write_page`), `functions/sitemap.xml.js`, `/go -> /bio/` (301) trong `functions/_middleware.js`
- [x] **Phase 3 — 1-Tap 9:16 Instagram Story Share Card (Canvas 2D + QR SVG + `navigator.share`)**
  - `assets/js/story-card.js` (kèm hydrator `.hr-yt-facade` click-to-load) + CSS trong `assets/css/styles.css`
  - Gắn nút **Thẻ Story 9:16** tại Memory Stage (VN & EN, nhúng QR SVG qua `functions/_lib/qr.js`) và Thẻ Thành Viên (`/tv/[code]`)
- [x] **Phase 4 — Automated Tests, 3-Gate Build Check & Verification**
  - `tests/social-ecosystem.test.mjs`, `python3 build.py --check --strict-copy`, `node --test tests/*.test.mjs`
