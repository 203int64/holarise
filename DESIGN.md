# DESIGN.md — Bộ Quy Tắc Thiết Kế Tạp Chí Cao Cấp (HolaRise Public Site)

> Nguồn sự thật giao diện cho toàn bộ mặt tiền công khai của **HolaRise** (`/*` và `/en/*`), vận hành song hành với `AGENTS.md` (Hiến pháp tổ chức) và `assets/css/admin-system.css` (hệ thống `/admin/`).

---

## 1. Triết lý Cốt lõi: Tạp chí Cao cấp & Phòng tối Trưng bày
Giao diện công khai HolaRise đi theo tinh thần xuất bản đương đại (**Cereal Magazine · Kinfolk · Monocle**):
- **Không gian thở thay cho viền hộp:** Loại bỏ tư duy *card-in-card* (hộp trắng viền dày + đổ bóng chồng chất). Phân tách nội dung bằng khoảng trắng rộng, chuyển tầng nền phẳng (`#F9F7F2` ↔ `#F1ECE2` ↔ `#16201C`) và đường kẻ siêu mảnh khi thật sự cần.
- **Tối giản chữ ở màn hình đầu:** Không dựng các khối "Hướng dẫn nhanh" lặp lại thanh điều hướng. Mỗi màn hình giữ đúng 1 tiêu đề lớn sắc gọn, 1 câu dẫn ngắn không dấu em dash, và 1 hành động chính.
- **Ảnh thực địa là trung tâm thị giác:** Khung ảnh luôn lấp đầy `100%` (cấm để hở dải xám/trắng bên cạnh), tỷ lệ rõ ràng (`21:9` Hero toàn cảnh, `16:10` / `4:3` bộ sưu tập), và trải nghiệm xem ảnh toàn màn hình mượt chuẩn ứng dụng ảnh gốc.

---

## 2. Hệ Màu Lưu Trữ (Warm Editorial Paper & Forest Ink)

| Vai trò | Token | Giá trị | Ứng dụng |
| :--- | :--- | :--- | :--- |
| **Giấy biên tập (Primary Canvas)** | `--bg` | `#F9F7F2` | Nền chính toàn site |
| **Đá ấm (Secondary Canvas)** | `--surface` | `#F1ECE2` | Section xen kẽ, thẻ tĩnh nhẹ, footer |
| **Đen triển lãm (Obsidian)** | `--obsidian` | `#16201C` | Chương Tuyên ngôn, CTA kết trang |
| **Phòng tối xem ảnh (Darkroom)** | `--darkroom` | `#0B0D0C` | Nền toàn màn hình khi mở PhotoSwipe v5 |
| **Mực chính (Ink)** | `--ink` | `#0E1512` | Tiêu đề, nút hành động chính, văn bản chính |
| **Mực phụ (Secondary Ink)** | `--ink-secondary` | `#4C5853` | Đoạn dẫn, mô tả |
| **Mực chú thích (Muted Ink)** | `--ink-muted` | `#76837D` | Eyebrow, ngày tháng, chú thích ảnh |
| **Xanh rừng sâu (Brand Accent)** | `--accent` | `#145A40` | Điểm nhấn thương hiệu tiết chế (hover, link, active) |

---

## 3. Tiêu Chuẩn Hệ Chữ 2 Webfont Toàn Hệ Sinh Thái (Chuẩn Kinfolk / Linear)

> Loại bỏ hoàn toàn `Lora` khỏi webfont để giữ đúng **ngưỡng vàng 2 Google Fonts** (`Be Vietnam Pro` + `Comfortaa`) kèm `System Mono` (`0 KB`), đồng nhất ngôn ngữ thị giác từ Trang chủ đến Lịch, Sự kiện, Thẻ Thành Viên và Admin.

| Vai trò | Font Family | CSS Token | Phạm vi áp dụng | Ghi chú kỹ thuật |
| :--- | :--- | :--- | :--- | :--- |
| **1. Xương sống UI & Biên tập** | `Be Vietnam Pro` (`300–700`) | `--font-sans` | Toàn bộ UI, 100% Display H1/H2/H3, nút bấm, biểu mẫu, thân bài, Tuyên ngôn (`weight 300`), `/admin/`, `/media/`, `/tv/[code]` | Thiết kế riêng cho dấu tiếng Việt; phân cấp bằng weight (`300/400/600/700`), size & tracking |
| **2. Tiếng nói người trẻ (Cmt / Lưu bút)** | `Comfortaa` (`400–600`) | `--font-voice` | 100% cảm nhận & lưu bút: Hero quote (`.hero-voice-quote`), Testimonial, Guestbook (`.gb-pull-quote`, `.gb-quote-wrap input`), Memory Reel (`.apple-reel-ref-quote`), Sheet cảm nhận, `/tv/[code]` reflections | Bo tròn mềm mại, thân thiện nhưng hiện đại; luôn dùng `font-style: normal`, `letter-spacing: -0.01em` |
| **3. Mã định danh & Số liệu kỹ thuật** | System Monospace (`ui-monospace`) | `--font-mono` | Mã thẻ `HR-YYMMDD-STT`, mã đơn, số thứ tự FAQ, log kỹ thuật (`/admin/`, `/tv/[code]`) | `0 KB` tải mạng, đi kèm `font-variant-numeric: tabular-nums` |

- **Luật Token tuyệt đối:** 100% CSS phải dùng biến (`var(--font-sans)`, `var(--font-voice)`, `var(--font-mono)`), cấm hardcode tên font rời rạc trong stylesheet.
- **Display H1 (Hero):** `Be Vietnam Pro`, `clamp(2.4rem, 1.5rem + 3vw, 4.25rem)`, `font-weight: 700`, `line-height: 1.08`, `letter-spacing: -0.035em`, `text-wrap: balance`.
- **Section H2:** `Be Vietnam Pro`, `clamp(1.6rem, 1.2rem + 1.3vw, 2.5rem)`, `font-weight: 700`, `line-height: 1.18`, `letter-spacing: -0.025em`.
- **Eyebrow / Metadata:** `0.78rem`, uppercase, `letter-spacing: 0.14em`, `color: var(--ink-muted)`.
- **Văn bản (Lead / Body):** `1rem – 1.1rem`, `line-height: 1.68`, `max-width: 56ch`, `text-wrap: pretty`.
- **Email tự động:** Giữ system font stack (`-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` + `Georgia, serif`) để Gmail/Outlook hiển thị ổn định.

---

## 4. Bộ Luật Đánh Số & Kỷ Luật Ít Viền (Áp dụng toàn site)
- **`R1` (0 tràn ngang ở `375px`):** Mọi trang và thanh lọc `.filter-bar` không được tràn ngang hay cắt cụt nhãn nút ở viewport `375px`.
- **`M13` (Phẳng, không bóng đổ nặng):** Loại bỏ `box-shadow` trang trí trên toàn bộ card, khung ảnh, drawer và header khi cuộn; viền cấu trúc tối đa `1px` (cấm viền dày `>= 1.5px`).
- **`I3` (1 nút chính mỗi vùng):** Mỗi chương nội dung chỉ có đúng 1 nút hành động chính nổi bật; hành động phụ dùng liên kết chữ không viền.
- **`B1` (Thang bo góc & Hairline Craft):**
  - Ảnh Hero tràn khung: `0px`
  - Nút hành động chính, bộ lọc, input: `6px` (`--radius-sm`)
  - Thẻ nội dung, khung ảnh trong lưới, drawer, CTA band: `10px – 12px` (áp dụng bo đồng tâm giữa vỏ ngoài và ảnh bên trong)
  - **Micro-action cảm xúc (thả tim, phản hồi):** Tuyệt đối **không đóng hộp chữ nhật bo `6px` tô nền pastel/hồng kiểu thẻ báo lỗi**. Dùng **Borderless Editorial** (không khung, chỉ icon + số `tabular-nums`, vùng chạm vô hình `>= 40px`) trên nền tạp chí hoặc **Hairline Capsule (`999px`)** nền trong suốt với viền tóc `box-shadow: inset 0 0 0 1px rgba(14, 21, 18, 0.10)`.
- **`C1` (Tương phản WCAG AA):** Toàn bộ chữ đọc đạt tương phản `>= 4.5:1`.

---

## 5. Chuẩn Xem Ảnh Phòng Tối (`PhotoSwipe v5` Self-Hosted Lazy-Load)
- **Thư viện:** `dimsemenov/photoswipe` (`v5.4.4`) tự host tại `assets/vendor/photoswipe/` (`photoswipe.esm.min.js` + `photoswipe.css`).
- **Hiệu năng Zalo WebView:** `0 KB` lúc mới mở trang; chỉ tải JS/CSS của PhotoSwipe trong lần đầu người dùng chạm vào ảnh.
- **Trải nghiệm tương tác:**
  - Hiển thị tràn khung `100%` (`padding: 0`) trên nền phòng tối `#070908` (`bgOpacity: 1`, không lộ nền trang phía sau), không hiển thị nút tải ảnh công khai (tải bản gốc thuộc cổng ảnh thành viên `/media/`).
  - Mở ảnh bằng **shared-element FLIP zoom** (`420ms`, `cubic-bezier(0.16, 1, 0.3, 1)`) từ đúng khung thumbnail/ảnh bìa, kết hợp **staggered chrome reveal** và **auto-hide chrome** sau `2.4s` không tương tác (hoặc 1 chạm nhẹ để ẩn/hiện).
  - Hỗ trợ **pinch-to-zoom 2 ngón vật lý**, **chạm đúp phóng to**, **cuộn chuột zoom** trên Desktop, **vuốt ngang chuyển ảnh**, và **vuốt dọc kéo thả để đóng** như iOS Photos.
  - Bộ đếm (`02 / 11`), nút đóng `×` và mũi tên `< >` dạng khung kính tối siêu mảnh (`1px` border, bo `6px` chuẩn `B1`), kèm chú thích tạp chí ở mép dưới tách rõ tên sự kiện và credit người chụp (song ngữ VN/EN).
  - Video tự động chạy qua `<dialog id="gallery-lightbox">` native.
