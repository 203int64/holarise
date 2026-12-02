# Kế hoạch SEO và xuất bản HolaRise

Ngày cập nhật 30/11/2026. Nhánh `codex/holarise-seo-publishing`.

## Phạm vi đã duyệt

Chủ dự án yêu cầu thực hiện toàn bộ phương án 2 trong hội thoại, gồm sửa luồng lịch và đồng tổ chức, tối ưu ảnh, đồng bộ xuất bản Việt–Anh và chặn lỗi tại CMS, CI và sau xuất bản.

## Thực hiện

- [x] CTA trang chủ dùng URL lịch khi trống, có nhiều buổi hoặc chưa xác nhận chỗ. Một buổi còn chỗ dẫn tới thư mời.
- [x] Nút đồng tổ chức hiện ngay dưới lời dẫn, mở biểu mẫu hiện có và chuyển tiêu điểm.
- [x] Tạo ảnh web có kích thước và URL phiên bản rõ ràng. Dùng responsive cover và ưu tiên ảnh đầu Hành trình.
- [x] D1 quyết định trạng thái công khai, danh mục bản dịch quyết định URL EN. Áp dụng cùng quy tắc cho bài, danh sách, hreflang và sitemap.
- [x] Sự kiện chuyển sang kỷ niệm theo giờ Việt Nam, bỏ Offer khi đã kết thúc. Nhánh thư mời tránh lấy bản kỷ niệm tĩnh cũ.
- [x] API xuất bản yêu cầu dữ kiện thư mời và chặn ảnh hạn chế. Bài đã xuất bản giữ slug.
- [x] Sitemap dùng ngày nội dung hoặc bỏ lastmod. SEO Hub đọc số URL từ XML.
- [x] CI chạy strict build, Node tests, crawl bản tĩnh và kiểm tra URL production sau deploy.
- [x] Kiểm tra URL nền sau xuất bản, ghi lỗi vào SEO Hub, chỉ gửi URL đã đọc được qua IndexNow.
- [x] Kiểm chứng trên preview Cloudflare Functions và D1 tách biệt, bằng ca tạo sự kiện mới qua API quản trị.
- [ ] Xác nhận bộ dữ liệu thật về tác giả, vai trò và tiểu sử được phép công bố.
- [x] Phát hành lên main và kiểm chứng trên domain production. Actions run 46344951409 và Cloudflare Pages của commit 9192c09 cùng thành công.
- [ ] Đối chiếu báo cáo Pages và truy vấn trong Search Console khi có quyền truy cập.

## Nghiệm thu

`python3 build.py --check --strict-copy`

`node --test tests/*.test.mjs`

`scripts/check_public_seo.py` kiểm tra bản tĩnh và preview Edge cùng toàn bộ sitemap.

Biên bản nghiệm thu ở `docs/SEO-VERIFICATION.md`. Dữ liệu mô phỏng và tài khoản thử chỉ tồn tại trong D1 cục bộ. Lịch sử migration 0015 dùng tên cột không tương thích schema khởi tạo, đã bỏ qua riêng seed đó trong preview tạm. Các test dùng SQLite kiểm chứng các luồng thực tế tương ứng. Đây là lỗi lịch sử cần xét riêng trước một lần khởi tạo D1 trắng.
