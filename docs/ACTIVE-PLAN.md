# Menu di động và chữ HolaRise · Phương án A

Chủ dự án chọn nền lan tròn từ nút mở và thu về cùng vị trí. Rise và Classic dùng chung chuyển động CSS cho cả hai ngôn ngữ. Hai nét xoay thành dấu đóng. Khi cuộn, phần chữ thu dần về biểu tượng. Khi mở menu hoặc về đầu trang, chữ hiện trở lại. Người dùng có thể bấm đảo chiều giữa chừng. Chế độ giảm chuyển động hiện ngay trạng thái cuối.

- Giữ thao tác ngắn theo [Fluent](https://fluent2.microsoft.design/motion) và [Carbon](https://carbondesignsystem.com/elements/motion/overview/). Tham khảo cách xác định tâm hiệu ứng của [Material UI](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/ButtonBase/TouchRipple.js). Hai thanh điều hướng có sẵn vị trí nút nên dùng CSS, không thêm thư viện hoặc tác vụ chạy theo từng khung hình.
- Giữ dòng thời gian có sẵn trong HTML trên Rise. Nếu truy vấn quyền xem album quá 3,2 giây, trang giữ các mục công khai. Không thay đổi quyền xem ảnh.
- Trang Giới thiệu dùng cùng cách xưng hô khi nói về tổ chức, khôi phục hai nhãn Sứ mệnh và Tầm nhìn từ mẫu gốc và sắp nhịp xuất hiện riêng cho từng nhóm nội dung. Chân trang di động hiển thị nhãn tài khoản và chừa chỗ cho nút Hỏi Hola.
- Cả hai bản dựng qua kiểm tra nghiêm ngặt. Đã chạy 220 kiểm thử Node. Chromium và WebKit đã kiểm tra menu, liên kết tài khoản và nhãn trên cả Rise và Classic bằng `test_nav_stability.cjs` và `test_about_feedback.cjs`. Rise còn qua `test_journey_timeline.cjs`, `test_page_motion.cjs` và `test_touch.cjs`. Chưa thử thiết bị thật hoặc WebView Zalo. Không đổi D1, URL hoặc quy trình quản trị.

---

# Email quản trị qua Resend · Phương án B

Chủ dự án chọn báo ngay tin nhắn và đơn mới, nhắc việc còn chờ bằng một thư lúc 8 giờ sáng theo giờ Việt Nam. Nếu không còn việc thì không gửi. Đọc tin chưa tính là trả lời. Phản hồi của người đón hoặc quản trị viên kết thúc lượt chờ. Một câu hỏi mới sau đó được báo lại.

- Hộp thư nhận nằm trong [Cài đặt quản trị](https://holarise.org/admin/manage/?tab=settings&subtab=integrations). Thư dẫn về các mục có sẵn trong trang quản trị. Không chép nội dung trò chuyện, lời nhắn, nhật ký, tên hoặc liên hệ của khách vào thư báo. Luồng gửi cho người tham gia vẫn tách riêng.
- Báo tin nhắn, đơn giữ chỗ, đề xuất hợp tác, đơn thành viên, liên hệ, hỗ trợ tài khoản, yêu cầu gỡ ảnh, góp ý và nội dung chờ duyệt. Bản sáng tính thêm công việc quá hạn hoặc chờ duyệt. Loại đơn sự kiện đã kết thúc, hủy hoặc hoãn. Bỏ qua tin nội bộ, việc đã xong và các mục vừa báo trong 15 phút hoặc đang gửi lại.
- Gộp tin cùng cuộc trò chuyện và ảnh cùng album trong 15 phút. Trong mỗi khung 10 phút, báo ngay 5 mục đầu, gộp phần còn lại thành một thư. Đọc lại trạng thái trước mỗi lần gửi. Việc đồng bộ lại Google Sheets không gửi thêm email cho quản trị viên.
- Tham khảo cách [Slack](https://slack.com/help/articles/360003868571-manage-your-slack-email-subscriptions) gom thư và [Zendesk](https://support.zendesk.com/hc/en-us/articles/4408832701850-About-automations-and-how-they-work) kiểm tra việc chưa xong. Giữ một địa chỉ nhận chung và dùng [Idempotency-Key của Resend](https://github.com/resend/resend-openapi/blob/main/resend.yaml) qua hàm gửi sẵn có. Thời điểm gửi do [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) điều phối. Không cần mở máy, nhập thêm dữ liệu hay cho khách đăng nhập.

**Đã kiểm tra cục bộ** · Classic và Rise, kiểm thử Node, D1 mô phỏng với thư giả, đóng gói Pages Functions và Worker. Edge ở 390 và 1280 px đã mở đúng hội thoại từ email với phiên quản trị giả. Chủ dự án đã duyệt phát hành lên production và gửi một thư thử cho quản trị viên. Xem [vận hành và khôi phục](../workers/admin-alerts/README.md).

---

# Hành trình · Dòng thời gian và Chuyện chúng mình

Chủ dự án chọn phương án B thay cho hai cột B2. Trên cả điện thoại và máy tính, Hành trình mở đầu bằng sự kiện đã qua. Chuyện chúng mình dành cho bài viết quảng bá bên dưới. Khi chưa có bài, ẩn cả mục và liên kết nhảy tới đó. Giữ đường dẫn, nhật ký và album cũ. Không đưa bài mẫu lên website.

- Chủ dự án chọn chuyển động A cho phần sự kiện. Ngày gần nhất ở trên. Từng ảnh mở theo vị trí cuộn, mặt trời đi dọc đường nối các mốc. Khi vuốt ngược, cả hai về đúng vị trí trước đó. Giữ cuộn tự nhiên, phóng to và điều hướng bàn phím. Khi bật giảm chuyển động, nội dung hiện sẵn.
- Rise dựng sẵn dòng thời gian trong HTML từ lịch công khai và nhật ký đã đăng. Trình duyệt gắn chuyển động và nút chọn ảnh vào các mốc hiện có. Không dựng lại danh sách khi tải xong album. Ảnh ưu tiên không làm thay đổi thứ tự. Classic ghép ảnh đã duyệt với sự kiện theo mã liên kết album công khai tại máy chủ. Sự kiện chưa có ảnh vẫn có ngày, tên và địa điểm. Không cần nhập lại sự kiện hoặc tạo album.
- Chỉ tách các bài đã liên kết với nhật ký theo đường dẫn trong dữ liệu hoạt động. Giữ các bài độc lập đã đăng từ trình soạn cũ. Không tự chuyển bài tường thuật thành bài quảng bá để lấp chỗ trống.
- Đã đối chiếu cách [Luma](https://help.luma.com/p/luma-ios-app) tách sự kiện đã qua, [Ghost](https://ghost.org/help/tags/) nhóm bài và [WordPress Gutenberg](https://github.com/WordPress/gutenberg/blob/trunk/packages/block-library/src/query-no-results/index.php) xử lý danh sách trống. Dùng lại lịch, chuyên mục và album hiện có, không thêm nhãn bắt buộc hay công cụ quản trị.

**Nghiệm thu trên máy** · Trên nhánh riêng của Hành trình, Classic và Rise qua kiểm tra nội dung nghiêm ngặt và 206 kiểm thử Node mỗi bản. Trên Rise, Chromium và WebKit hiển thị đúng thứ tự hai mục ở 13 chiều rộng từ 320 đến 1920 px với 0, 1 và 3 bài thử trong cả hai ngôn ngữ. Đã đo chuyển động giữa các mốc, khi giữ tay, cuộn ngược, bật giảm chuyển động và chặn tải mô-đun. Đã thử quyền album, điều hướng bàn phím, mở bài và quay lại. Chưa thử Zalo hoặc Messenger trên điện thoại thật. Chưa phát hành.

Chạy `scripts/test_journey_timeline.cjs` và `scripts/test_event_diary.cjs` trên bản thử Rise cô lập với `REVIEW_DIARY=1 REVIEW_VOICES=1` trước khi chạy `scripts/test_rise_gallery.cjs`. Bài kiểm tra thư viện duyệt ảnh mẫu cho chính sự kiện mà bài kiểm tra nhật ký cần để trống.

**Phần quản trị và nhật ký kế thừa từ B2**

- Mở rộng trình soạn bài hiện có để lưu nháp, xem trước, gửi duyệt, xuất bản và sửa. Giữ quyền đăng bài và quyền ảnh riêng.
- Dùng danh sách bài đã xuất bản của D1, đồng bộ kết xuất tĩnh và Edge. Bản tiếng Anh chỉ hiển thị bài có bản dịch đã duyệt.
- Hành trình kiểm tra trạng thái công khai mỗi lần mở. Bỏ bộ nhớ đệm HTML tại Edge cho danh sách và trang bài ở cả hai ngôn ngữ sau khi tái hiện trường hợp bài đã gỡ vẫn đọc được.
- Dữ liệu địa điểm tùy chọn nằm trong nội dung bài. Không đổi cấu trúc bảng. Bài cũ giữ nguyên mảng đoạn văn.

Đã kiểm tra cục bộ trên Classic và Rise, với D1 và KV riêng. Trên trình duyệt, đã thử tải nhiều ảnh, xem trước, lưu và mở lại bản nháp, trả bài kèm góp ý, gửi lại, duyệt đăng và gỡ. Đã đối chiếu bốn nhật ký ở cả hai ngôn ngữ và các khổ 320, 390, 768, 1440 px. Chưa kiểm tra điện thoại thật trong Zalo hoặc Messenger, chưa phát hành hay ghi dữ liệu thật.

---

# Bảy hoạt cảnh trên tiêu đề trang chủ

Chủ dự án đã duyệt bảy cảnh và yêu cầu phát hành qua nhánh `main`. Hai người bạn cùng nhặt rác, cùng học, che ô, chơi bóng, giúp nhau qua chỗ khó và chơi đàn. Giữ nguyên vóc dáng trong mỗi cảnh. Dùng chung một lớp Canvas cho trang Việt và Anh. Mã chuyển động nén gzip khoảng 14 KB. Tạm dừng khi tiêu đề ra khỏi màn hình, người xem đổi thẻ hoặc bật giảm chuyển động. Không tải video hay thêm tệp vào bộ nhớ đệm ngoại tuyến ban đầu.

Sau khi sửa cảnh trong `scripts/hero-friends/`, chạy `node scripts/hero-friends/bundle.cjs` với esbuild 0.28.2 và dựng lại trang bằng Python. Có thể kiểm tra đồng bộ mã bằng tùy chọn `--check` của trình đóng gói. Cloudflare Pages dùng mô-đun có sẵn trong `assets/js/`.

Trước khi đẩy, cả hai chế độ dựng đều qua kiểm tra nghiêm ngặt và 191 kiểm thử Node. Đã kiểm tra trang Việt và Anh trên Chromium và WebKit ở 12 kích thước, chuyển qua 7 cảnh, tạm dừng, giảm chuyển động, xoay màn hình và 24 URL trong sitemap cục bộ. Chưa thử trên điện thoại thật trong Zalo hoặc Messenger. Sau khi triển khai, kiểm tra mô-đun và các nút trên hai trang chủ. Nếu cần khôi phục, bản liền trước là `4a0f274`. Không có thay đổi cấu trúc dữ liệu.

---

# Hành trình · Máy ảnh lấy liền

Chủ dự án chọn phương án A. Trên giao diện Rise, **Tìm ảnh của bạn** mở lưới ảnh của buổi gặp ngay trong Hành trình hoặc từ nhật ký. Chạm một tấm để xem trước bản Điện ảnh 9:16, giữ trọn ảnh và tắt QR khi mới mở. Người xem có thể phủ kín khung, căn lại ảnh, viết lời riêng, bật QR hoặc chọn khổ bài đăng 4:5. Nhật ký ghép hai ảnh, Thước phim ghép ba ảnh. Khi ít ảnh hơn, mẫu tự giảm số khung.

- Chỉ dùng ảnh tuyển chọn công khai hoặc ảnh đã duyệt công khai của đúng buổi gặp. Giữ trình xem cũ cho album riêng hoặc chưa liên kết. Buổi chưa có ảnh vẫn có thể chia sẻ liên kết. Bài quảng bá ở dưới các sự kiện đã qua.
- Tạo JPEG trong trình duyệt. Ảnh thường lấy từ bản hiển thị công khai, không truy cập tệp gốc riêng tư. Không lưu lời viết, danh tính hay ảnh xuất lên máy chủ. Người xem tự chọn lưu, chia sẻ hoặc sao chép tên Instagram của HolaRise. Hiệu ứng hiện ảnh tuân theo cài đặt giảm chuyển động.
- Kiểm tra cục bộ bằng `scripts/preview_rise.py` với `REVIEW_DIARY=1 REVIEW_VOICES=1`. Chạy `test_event_diary.cjs`, `test_journey_timeline.cjs` và `test_page_motion.cjs`. Dùng một cơ sở dữ liệu mẫu riêng cho `test_rise_gallery.cjs` vì bài thử đó tải và duyệt ảnh.
- Classic và Rise qua kiểm tra nội dung nghiêm ngặt và 220/220 kiểm thử Node mỗi bản. Khi giữ lại JavaScript, trang đã có sẵn ảnh, các mốc và đường dẫn. Khi cho chạy tiếp, các thẻ giữ nguyên vị trí trên WebKit 390 px và Chromium 1440 px ở cả hai ngôn ngữ. Bốn nhật ký Việt và Anh đã qua kiểm tra trên Chromium và WebKit. Đã kiểm tra QR của 12 tệp JPEG từ hai sự kiện, bao gồm ảnh tin che 400 px cuối. Chưa xác nhận đăng tin trong ứng dụng mạng xã hội trên điện thoại thật.

---

# Nhật ký sự kiện và bưu thiếp

Chủ dự án chọn A cho dải phim lớn và phương án 1 cho chia sẻ. Từ Hành trình, chạm vào một thẻ để đọc bài, xem ảnh và cảm nhận. Người đọc có thể phóng to ảnh, chọn khung khác rồi lưu bưu thiếp 9:16 hoặc 4:5. Lời người tham dự giữ nguyên ngôn ngữ gốc.

- Học cách gắn ảnh với sự kiện từ [Luma](https://help.luma.com/p/luma-ios-app) và cách đưa một hoạt động lên ảnh từ [Strava](https://support.strava.com/en-us/articles/15401840-sharing-your-strava-activities). Dùng [Web Share](https://github.com/w3c/web-share) qua [trình duyệt](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share). Chuẩn bị tệp trước khi chạm nút gửi. Có thể lưu ảnh và sao chép liên kết nếu thiết bị không hỗ trợ.
- Rise dùng lại bài tường thuật ở địa chỉ cũ, thư viện ảnh đã chọn và bài đã duyệt. Thẻ sự kiện mới lấy từ lịch công khai và bộ ảnh đã liên kết. Bộ ảnh riêng hoặc chưa gắn với sự kiện vẫn dùng trình xem cũ. Không ghép ảnh theo ngày. Không đưa ảnh cảm nhận, thông tin thành viên hoặc tham số cá nhân lên bưu thiếp. Dùng lại bộ tạo QR của trang sự kiện. Không thay đổi lược đồ D1.
- Bản Classic và Rise đạt kiểm tra nội dung nghiêm ngặt và 185/185 kiểm thử Node mỗi bản. Thư mục dist trùng với dist-rise. Bản thử dùng `REVIEW_DIARY=1 REVIEW_VOICES=1` với `scripts/preview_rise.py`. Các cảm nhận ghi Mẫu chỉ có trong cơ sở dữ liệu tạm.
- Đã chạy các kiểm thử trình duyệt `test_event_diary.cjs`, `test_touch.cjs`, `test_page_motion.cjs`, `test_event_voices.cjs`, `test_rise_gallery.cjs` và `test_rise_bilingual.cjs`. Đã giải mã đúng liên kết từ 16 ảnh JPEG ở hai khổ cho bốn nhật ký tiếng Việt và tiếng Anh bằng Core Image. Đã mô phỏng luồng chia sẻ trên trình duyệt. Chưa thử gửi qua ứng dụng mạng xã hội trên điện thoại thật.
- Chưa phát hành. Có thể quay về phiên bản trước bằng cách hoàn tác thay đổi mã nguồn và dựng lại Rise. Không cần khôi phục dữ liệu.

---

# Sau buổi gặp · phát hành cùng Hỏi Hola

Chủ dự án đã duyệt đưa phần Cảm nhận và hộp thoại Hỏi Hola lên `main` cùng đợt. Giữ thư mời đang dùng. Trang chủ và Giới thiệu hiển thị ảnh, bài thành viên đã duyệt và bài biên tập đã ghim. Liên kết đến từng buổi gặp mở danh sách đầy đủ các cảm nhận công khai.

Bật `REVIEW_VOICES=1` khi chạy `scripts/preview_rise.py` sau `python3 build.py --rise --check --strict-copy`. Mở `/#huong-khi`. Bài viết gắn nhãn Mẫu chỉ được tạo trong cơ sở dữ liệu thử tách riêng. Ảnh lấy từ bộ ảnh có sẵn của buổi gặp.

Đã chạy `scripts/test_event_voices.cjs` ở 320, 390 và 1440 px. Đã kiểm tra bốn buổi mẫu, cả bài được ghim ngoài hai buổi đầu và bài đã bỏ ghim. Buổi đầu hiện ba bài trên trang chủ và đủ bốn bài đã duyệt trên trang sự kiện. Bài chờ duyệt và lời nhắn ẩn danh không xuất hiện. Đã thử mở ảnh, gửi ẩn danh và thả cảm xúc trên dữ liệu thử. Bài kiểm thử song ngữ chờ chuyển động của mục Chính sách và dùng thao tác chạm trong WebKit. Không đổi giao diện trang Chính sách.

Chủ dự án đã chốt giữ ngôn ngữ gốc cho cảm nhận trên cả hai hệ trang. Phần trích và toàn văn giữ nguyên lời người viết. Tiêu đề, nút và hướng dẫn theo ngôn ngữ trang. Đã thử đăng nhập, lưu nhật ký riêng và gửi bài kèm ảnh trên Chromium và WebKit với tài khoản mẫu. Bài chờ duyệt được ẩn khỏi danh sách công khai. Không có thay đổi cấu hình, migration hay ghi dữ liệu thật.

---

# Hỏi Hola và Góp ý · sửa khung hội thoại

Nền `20b3056`. Giữ hai thẻ, kiểu chữ, màu và đường gửi hiện tại. Khung cao tối đa 640 px, thu theo vùng nhìn thấy khi bàn phím mở. Câu trả lời dài, ảnh, trạng thái chờ và báo lỗi cuộn trong phần giữa. Không đổi API trò chuyện hay dữ liệu thành viên.

- Giữ đầu và chân hộp thoại theo [Fluent 2](https://fluent2.microsoft.design/components/web/react/core/dialog/usage). Tham khảo cách chia vùng cuộn trong [MUI Dialog](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/Dialog/Dialog.js). Dùng dialog có sẵn, CSS Grid và [VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport) để theo dõi bàn phím. Không thêm thư viện.
- Với cùng nội dung thử, mép trên dao động 151,6 px trên Chromium và 76,4 px trên WebKit trước khi sửa. Sau khi sửa, chênh lệch là 0 px ở cả hai. Đã đo lúc mở, chờ, trả lời ngắn, trả lời dài, chuyển sang Góp ý, mở liên hệ và làm mới.
- Hai chế độ Classic và Rise đều đạt kiểm tra nội dung nghiêm ngặt và 184/184 bài kiểm thử Node. Đã thử thao tác chạm, bàn phím, giảm chuyển động, đóng mở nhanh và gửi lỗi bằng scripts/test_hola_hub.cjs, scripts/test_touch.cjs và kịch bản trình duyệt với dữ liệu mẫu.
- Chưa thử bàn phím trên thiết bị thật trong Zalo hoặc Messenger. Video dùng phản hồi mô phỏng. Sau khi đẩy, đối chiếu mã commit với Cloudflare Pages, GitHub Actions và kiểm tra hai hệ trang trên holarise.org.

---

# Thao tác chạm và xem ảnh trên điện thoại

Chủ dự án chọn giữ khung trang cố định khi dùng hai ngón. Chỉ ảnh đã mở được phóng to. Kéo để xem chi tiết, thu về 1× để vuốt đổi ảnh. Bản thử đặt giới hạn 4×. Nút và trình đơn phản hồi khi nhấn, còn nội dung đọc, số điện thoại, email và ô nhập vẫn cho phép chọn chữ.

Dùng quy tắc chạm chung cho Rise, giao diện cũ và hai cổng quản lý. Ba trình xem ảnh dùng hộp thoại gốc chia sẻ một bộ xử lý cử chỉ. Giữ PhotoSwipe sẵn có cho album tương thích ở giao diện cũ. Không đổi đường dẫn, nội dung, dữ liệu hay quyền truy cập.

- Đối chiếu [WebKit](https://webkit.org/blog/5610/more-responsive-tapping-on-ios/), [Ionic](https://github.com/ionic-team/ionic-framework/blob/main/core/src/css/core.scss) và [MUI ButtonBase](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/ButtonBase/ButtonBase.js). Giới hạn chọn chữ trên nút. Theo [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action), `manipulation` vẫn cho phép phóng trang bằng hai ngón. Dùng `pan-x pan-y` trên trang và xử lý riêng cử chỉ trong ảnh. Người cần đọc chữ lớn sẽ mất cách phóng trang bằng hai ngón. Giữ nguyên khả năng tăng cỡ chữ qua trình duyệt.
- Bản cục bộ `c9dd0c7069` trên nền `a02c031`. Đã kiểm tra dựng trang nghiêm ngặt và 184/184 kiểm thử Node ở từng chế độ Classic và Rise. Hai thư mục đầu ra Rise khớp nhau. Đã rà soát nội dung Việt và Anh, nguồn ảnh và phạm vi dữ liệu của thay đổi.
- Dùng `scripts/preview_rise.py` với dữ liệu mẫu. Đã chạy `test_touch.cjs`, `test_nav_stability.cjs`, `test_page_motion.cjs`, `test_hola_hub.cjs`, `test_rise_gallery.cjs` và `test_rise.cjs`. Thử hai ngón ở cấp trình duyệt trên Chromium, mô phỏng sự kiện chạm trong WebKit. Đã kiểm tra riêng kho ảnh với album mẫu, kể cả ảnh lỗi và trường hợp không tải được mã cử chỉ.
- Chưa phát hành. Trước khi nghiệm thu trên máy thật, thử trong Safari và Zalo với trang Hành trình, mở ảnh, phóng, kéo, thu nhỏ, đổi ảnh và đóng. Kiểm tra thêm khả năng đọc với cỡ chữ lớn.

---

## Đợt 2 · Nội dung cộng đồng bằng tiếng Việt và tiếng Anh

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
