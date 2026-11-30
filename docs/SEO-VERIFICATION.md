# Nghiệm thu SEO và xuất bản HolaRise

Ngày 30/11/2026. Nhánh `codex/holarise-seo-publishing`, bắt đầu từ `d1f0c6a`.

## Kết quả

- Build tĩnh tạo 24 URL công khai, qua `python3 build.py --check --strict-copy`.
- Bộ Node tests có 103 ca, bao gồm test mới cho CTA, bài có và thiếu bản dịch, rút bài, D1 lỗi, URL cũ và ảnh có quyền hạn chế.
- Trình kiểm tra `scripts/check_public_seo.py` đọc toàn bộ 24 URL sitemap ở bản tĩnh và preview Cloudflare Pages Functions. Cả hai không phát hiện lỗi HTTP, canonical, ngôn ngữ, hreflang, robots và CTA chính.
- API quản trị trên D1 cục bộ thực hiện 14 kiểm tra. Đã tạo một sự kiện VI mới, kiểm tra thư mời và sitemap tự cập nhật, thêm EN, chuyển sang kỷ niệm, rút bài và xác nhận 404 cùng sitemap. API từ chối thư mời thiếu chi phí. SEO Hub đếm đúng số URL trong XML.
- Trình duyệt Edge ở 390×844 kiểm tra 6 trang Việt–Anh. Mỗi trang có một H1 và chiều rộng 390 px. CTA hai trang chủ dẫn đến lịch khi trống. Nút đồng tổ chức nằm ở khoảng 320 px bản Việt và 284 px bản Anh. Cả hai mở biểu mẫu và chuyển focus đến tiêu đề.
- Đường dẫn trực tiếp `/_templates/drive-web/*` bị middleware chặn 404. Proxy ảnh vẫn kiểm tra quyền trước khi đọc cache hoặc biến thể được đóng gói.

## Ảnh

Ảnh 960×540 đang được production dùng tại thời điểm audit được tái mã hóa giữ kích thước.

| Ảnh | Dung lượng audit | Biến thể mới | Giảm |
|---|---:|---:|---:|
| Hero ngồi quanh bàn | 787.592 B | 118.670 B | 84,9% |
| Ảnh nhóm | 819.788 B | 138.190 B | 83,1% |
| Poster Cuộc Đời Của Cha, bản 640 px | 283.480 B ở ảnh nguồn | 36.056 B | 87,3% |

Các biến thể Drive được đặt trong template nội bộ. Trình duyệt truy cập thông qua proxy có kiểm tra quyền và URL phiên bản. Test kiểm tra byte trả về, phiên bản cache và cỡ 960 px đúng nguồn. Local preview thiếu cấu hình Drive nên chưa đo lại LCP với chính nội dung D1 và tài nguyên ảnh production. Mốc LCP 8,24 giây là số đo audit trước thay đổi. Chưa có số LCP sau phát hành để so trực tiếp.

## Ngăn lỗi tái diễn

- Admin yêu cầu dữ kiện thật khi xuất bản thư mời mới, chặn ảnh từ album hạn chế.
- Trạng thái D1 và danh mục bản dịch dùng chung cho bài chi tiết, danh sách, URL ngôn ngữ và sitemap. Bài VI mới không cần nhập một bản EN chưa sử dụng.
- CI chạy strict build, toàn bộ tests và trình kiểm tra sitemap tĩnh. Sau deploy lên main, CI kiểm tra URL production với lượt thử lại có giới hạn.
- Sau khi xuất bản trên domain chính, tác vụ nền kiểm tra HTTP, canonical và noindex trước khi gửi URL qua IndexNow. Các lỗi được ghi trong SEO Hub. Traffic preview không gửi URL ra IndexNow.
- SEO Hub hiển thị số URL từ sitemap thật, tách khỏi thông tin Search Console về Google index.

## Phần còn cần dữ liệu hoặc xác minh production

Thông tin tác giả, vai trò, tiểu sử và ảnh hồ sơ phải do người có trách nhiệm cung cấp và đồng thuận công khai. Chưa thêm tác giả giả để hoàn thiện schema. Bản EN bài Hành trình hiện dùng bản dịch đã duyệt trong nguồn JSON. CMS chưa có trình biên tập thân bài EN mới.

Các chỉnh sửa hiện nằm ở nhánh cục bộ. Chưa có lần deploy của nhánh này, cập nhật D1/KV production hoặc thay quy tắc redirect trong Cloudflare dashboard. HTTP www đi qua HTTPS ở lớp Cloudflare trước khi vào middleware cần được xác minh tại lần phát hành. Bản Google Search Console Pages và Performance chưa được cung cấp. WebView Zalo/Messenger trên điện thoại thật và luồng giữ chỗ sự kiện thật chưa được nghiệm thu trong lượt này.

Khi dựng preview D1 trắng từ migration lịch sử, migration `0015_restore_event_1511_and_post_slug.sql` dùng cột `pillar`, `category`, `time_display` không tồn tại trong schema gốc. Preview tạm bỏ qua riêng seed đó rồi áp dụng các migration sau. Nguồn migration đã chạy trước đây không bị sửa. Đây là giới hạn của việc tái dựng lịch sử, cần xử lý riêng nếu khởi tạo D1 trắng.

## Bằng chứng cục bộ

- `/tmp/holarise-seo-tests-final.log` lưu kết quả tests.
- `/tmp/holarise-seo-preview.SqE4ea/acceptance.json` lưu 14 kết quả API cục bộ.
- `/tmp/holarise-seo-preview.SqE4ea/mobile-check.json` lưu số đo trình duyệt cùng ảnh chụp trong thư mục đó.

Các file bằng chứng không chứa mật khẩu, cookie hoặc token của tài khoản thật.
