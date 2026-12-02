# Kế hoạch Kiểm soát Toàn bộ Admin & Đồ thị Trực quan (Chart.js v4)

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
