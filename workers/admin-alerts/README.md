# Vận hành email quản trị HolaRise

Pages gửi thư ngay sau khi lưu thành công. Worker riêng chỉ có lịch chạy, không có điểm truy cập HTTP. Mỗi 5 phút Worker lấy thư chờ gửi lại và các nhóm thông báo dồn. Lượt đầu trong giờ 8 giờ sáng Việt Nam (01 giờ UTC) kiểm tra việc tồn. Khóa theo ngày ngăn hai lượt chạy cùng gửi báo cáo. Nếu việc đã xử lý hết thì không gửi.

## Trình tự phát hành sau khi chủ dự án duyệt đúng môi trường

1. Kiểm tra phiên bản ứng dụng có đủ chức năng phân loại đăng ký trong `functions/_lib/registration-scope.js`. Xác nhận Pages trỏ tới đúng D1. Rà lịch sử migration trước khi áp dụng riêng [0036](../../migrations/0036_admin_alerts.sql). Bản này thêm bảng, chỉ mục và trigger. Không nhập lại dữ liệu cũ.
2. Kiểm tra địa chỉ `notify_email` trong Cài đặt quản trị. Nếu để trống, luồng dùng địa chỉ chung của HolaRise. Chỉ Pages giữ `RESEND_API_KEY`. Đặt cùng một bí mật `ADMIN_ALERTS_TOKEN` gồm 32 byte ngẫu nhiên dạng hex chữ thường cho Pages production và Worker. Worker chỉ gọi POST đến `https://holarise.org/api/ops/admin-alerts` với Bearer token này. Không chép khóa vào kho mã hay nhật ký.
3. Phát hành Pages và Worker với cấu hình [wrangler.toml](wrangler.toml) sau khi đã sẵn sàng gửi thư. Không nối bản thử với D1 hay dịch vụ mail thật. Không kích hoạt hai lịch gửi độc lập. Kiểm tra Google Sheets là thao tác riêng, không xác nhận Resend.
4. Sau khi được phép thử thư thật, dùng cùng POST với `?action=test` để gửi tối đa một thư thử mỗi ngày. Thư dùng số liệu tổng hợp thật. Xem trạng thái qua `?action=status` nếu khóa Resend có quyền đọc. Kiểm tra tiếp lượt 8 giờ sáng. Việc còn tồn từ trước có thể xuất hiện trong bản sáng, không phát lại từng thông báo cũ.

## Theo dõi và khôi phục

Bảng `admin_alerts` lưu mã sự kiện gửi, mã đối tượng nội bộ, mốc thời gian, số lần thử và mã thư Resend trong 30 ngày. Các bản ghi cùng `delivery_id` thuộc một thư. `sent_ms` chỉ cho biết Resend đã chấp nhận yêu cầu. Khi hội thoại đã được trả lời, trạng thái chuyển sang `closed` và vẫn giữ mốc gửi nếu có.

```sql
SELECT kind, state, COUNT(DISTINCT delivery_id) AS deliveries, MAX(attempts) AS attempts
FROM admin_alerts
WHERE created_ms >= (unixepoch() - 86400) * 1000
GROUP BY kind, state;
```

Thư tức thời lỗi được thử lại sau 5, 15 và 60 phút với cùng khóa chống trùng. Dừng khi việc đã xong hoặc quá 23 giờ. Thư nhắc chỉ được thử lại trong giờ 8 giờ sáng. Nếu thiếu thư, kiểm tra lỗi `admin_alert`, trạng thái Worker và cấu hình Resend trên Pages. Không chạy lại đồng bộ đơn để gửi bù.

Nếu có thư trùng hoặc sai người nhận, cần chủ dự án duyệt việc dừng lịch và quay về bản Pages trước đó. Dừng Worker chỉ dừng phần nhắc và gửi lại. Giữ bảng và trigger tương thích ngược để đối chiếu. Không xóa hoặc sửa dữ liệu đơn. Trước khi bật lại, rà các bản ghi còn chờ để tránh gửi bù ngoài ý muốn.
