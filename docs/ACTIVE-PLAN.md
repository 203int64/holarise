# Active Plan — Hệ thống Phân Vai & Ca Trực theo Từng Sự Kiện (`/admin` ↔ `/tham-gia/`)

**Trạng thái:** Hoàn thành 4/4 Phases (sẵn sàng triển khai cho buổi tối 29/11 & mọi sự kiện sau)

## Mục tiêu & Ràng buộc (`AGENTS.md`)
- Phục vụ vận hành ngay cho buổi tối 29/11/2026 (*Workshop "Cuộc Đời Của Cha"*) và tự động tái sử dụng cho mọi sự kiện tương lai (0 hardcode).
- Tách bạch **Tầng 1 (Vị trí mềm + Giờ có mặt/Hết ca + Checklist + Nội dung/Kịch bản buổi cho MC)** và **Tầng 2 (4 công tắc quyền cứng: `canCheckin`, `canCompanion`, `canOverview`, `canMedia`)**.
- Bảo mật Nghị định 13/2023 & Safeguarding: CTV Check-in chỉ thấy Tên + Đơn vị + 4 số cuối SĐT; MC & Hậu cần Zero-PII (chỉ đọc Kịch bản + Checklist + Sĩ số tổng); Điều phối thấy Chân dung nhóm đối tượng tham dự (Zero-PII) & tiến độ toàn đội; bảng DB độc lập `event_briefs` + `event_crew_assignments` có auto self-heal (0 rủi ro phá D1 production).

## Phases
- [x] **Phase 1 — Schema D1 (`0031`) & API Đội hình Sự kiện**
  - `migrations/0031_event_crew_shifts.sql`, `functions/_lib/event-crew.js`
  - `functions/api/admin/events/[id]/crew.js`, `functions/api/member/crew.js`, cập nhật `functions/api/member/checkin.js`
- [x] **Phase 2 — Nâng cấp `/admin` (Tab Đội hình & Phân vai, Quét QR, Vá lỗi mobile)**
  - `templates/admin.html`, `assets/js/admin.js`, `assets/js/admin-manager.js`, `assets/css/admin.css`
  - Tab `Đội hình & Phân vai` trong `Event Command Center`, Tạo nhanh CTV, Copy bảng gửi Zalo, Quét QR tại cửa, thay `window.prompt` bằng `<dialog>`, ẩn `Xuất CSV` gây 403 cho non-`super_admin`.
- [x] **Phase 3 — Phiếu Ca Trực, Kịch bản MC & Bảng Điều phối trên `/tham-gia/` & `/en/join/`**
  - `templates/join.html`, `templates/en_join.html`, `assets/js/member-desk.js`, `assets/css/styles.css`
- [x] **Phase 4 — Kiểm thử tự động & 3 Cổng nghiệm thu**
  - `tests/event-crew-shifts.test.mjs`, `python3 build.py --check --strict-copy`, `node --test tests/*.test.mjs`
