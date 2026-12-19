# Đợt 2 · Nội dung cộng đồng bằng tiếng Việt và tiếng Anh

Khôi phục theo 5df56ab trên nền 28273d0. Bốn giá trị, năm nguyên tắc, sáu định hướng. Các chương trình chưa triển khai vẫn ghi đúng trạng thái. Hai giao diện chính sách dùng lại nội dung từng ngôn ngữ từ mẫu chính. Trang Hợp tác và Đăng nhập có đường dẫn tương ứng.

Đã kiểm tra hai chế độ build, mỗi chế độ qua 148 kiểm thử Node. Chạy scripts/test_rise_bilingual.cjs với scripts/preview_rise.py trên cùng REVIEW_PORT để kiểm tra sáu cặp trang trên Chromium và WebKit. Đã thử lại test_rise và test_rise_edges với dữ liệu riêng.

Chờ duyệt bản thử. Chưa phát hành đợt 2. Cần kiểm tra lại email trên tên miền thật sau khi Cloudflare xử lý HTML.

---

## Đợt 1 · Khôi phục công cụ quản trị

Bắt đầu từ c976dcb. Giữ giao diện Rise, mở trình quản lý đầy đủ theo quyền tại /admin/manage/ và /media/manage/. Hai chế độ dùng chung mẫu, API và phân quyền gốc. Không thay đổi D1, Drive hoặc cấu hình thật.

Đã kiểm tra cả hai chế độ build, mỗi chế độ qua 148 kiểm thử Node. Với từng bộ kiểm thử trình duyệt, chạy scripts/preview_rise.py bằng cơ sở dữ liệu mẫu mới sau khi build --rise --check. Dùng cùng REVIEW_PORT cho máy chủ và kịch bản.

- test_ops_entry.cjs kiểm tra lối vào, quay lại, liên kết cũ và trang xem thử /thu/.
- test_ops_content.cjs kiểm tra sự kiện nháp, chỉnh sửa đã đăng, đổi trạng thái, chỉnh sửa và xuất bản bài.
- test_ops_people_media.cjs kiểm tra sửa hồ sơ, bảo mật, Photobooth và vòng đời album nháp.
- test_rise.cjs, test_rise_edges.cjs, test_rise_gallery.cjs và test_rise_media.mjs kiểm tra hồi quy với KV cục bộ.

Đã phát hành đợt 1 tại 28273d0. Chưa thử thiết bị vật lý, camera, Drive hoặc ghi dữ liệu thật.

---

## Tài liệu nền · Kế hoạch Kiểm soát Toàn bộ Admin & Đồ thị Trực quan (Chart.js v4)

Ngày cập nhật: 02/12/2026. Phương án đã duyệt: **Lựa chọn 2 (Cân bằng — Ghost × Directus Insights)**.

## Phạm vi triển khai

1. **Vá lỗi & Kiểm soát vận hành toàn bộ 12 tab `/admin/`:**
   - Sửa lỗi time-bomb ngày cố định trong `tests/event-crew-shifts.test.mjs` để toàn bộ test suite luôn xanh độc lập với ngày hệ thống.
   - Rà soát liên kết tab, nút hành động nhanh, RBAC role preview, modal/drawer và các hợp đồng API `/api/admin/*`.
2. **Mở rộng API `/api/admin/overview` (tương thích ngược 100%):**
   - Bổ sung chuỗi dữ liệu `charts` tổng hợp trực tiếp từ D1 thật (`registrationTrend30d`, `eventPerformance`, `pillarBreakdown`, `taskBreakdown`, `registrationStatus`) — không lưu PII, tự ẩn theo quyền RBAC.
3. **Bộ đồ thị tương tác Chart.js v4 tự host (`assets/vendor/chart.umd.min.js`, lazy-load chỉ trong `/admin/`):**
   - Module dùng chung `assets/js/admin-charts.js`: quản lý vòng đời Chart instance (auto-destroy chống rò rỉ Canvas), bảng màu đồng bộ `admin-system.css` (`#145A40`, `#B85D3B`), tooltip sắc nét hỗ trợ cả desktop & mobile.
   - **Tab Tổng quan (`#panel-overview`):**
     - Biểu đồ Area/Line **Nhịp Đăng ký & Check-in 30 ngày** (có bộ lọc `7N / 14N / 30N`).
     - Biểu đồ Bar nhóm **Lấp đầy chỗ & Có mặt thật theo sự kiện**.
     - Biểu đồ Doughnut **Sức khỏe Nhiệm vụ & Phễu trạng thái đơn**.
   - **Tab Analytics (`#panel-analytics`):**
     - Thay thế biểu đồ SVG tĩnh cũ bằng biểu đồ Line/Bar đa chuỗi **Lượt xem · Phiên · Thời gian ở lại** có nút chuyển metric.
     - Biểu đồ Doughnut **Chân dung khách & Nguồn truy cập (Zalo / Google / AI / Direct)**.
     - Biểu đồ Horizontal Bar **Phễu Chuyển đổi theo Sự kiện & Trụ cột**.
     - Biểu đồ Line **Lịch sử điểm PageSpeed & Core Web Vitals**.
4. **Nghiệm thu:**
   - `python3 build.py --check --strict-copy`
   - `node --test tests/*.test.mjs` (bao gồm unit test mới cho `/api/admin/overview` charts + kiểm chứng toàn bộ contract).
   - Kiểm tra trực quan thực tế trên trình duyệt headless / dev server.
