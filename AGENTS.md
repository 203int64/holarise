# AGENTS.md — Hiến Pháp Tổ Chức, Sản Phẩm, Câu Từ & Kỹ Thuật của HolaRise

Tài liệu này là **nguồn sự thật tối cao (Single Source of Truth)** của repo `HolaRise`. Mọi tài liệu cũ trong `docs/` hoặc `README.md` nếu mâu thuẫn với `AGENTS.md` đều mặc nhiên hết hiệu lực.

---

## 0. Nghiên cứu, phản biện và quyền quyết định

Áp dụng các bước 0.1–0.3 theo phạm vi công việc. Với quyết định sản phẩm mới, hoàn tất cả ba bước trước khi đề xuất. Với việc đã duyệt, dùng lại kết quả còn hiệu lực và kiểm tra phần thay đổi. Mục 0.4 quy định khi nào phải dừng.

### 0.1. Giải mã Ý định — Cấm sao chép Lời nháp (Intent Distillation)
Mọi yêu cầu ngắn từ chủ dự án là **đề bài thô (raw brief)**, không phải văn bản xuất bản hay thiết kế cuối cùng. Agent cấm làm "thư ký chép ý" bê nguyên câu nháp hay ví dụ hội thoại vào giao diện, dữ liệu hoặc quy chuẩn; bắt buộc bóc tách động cơ cốt lõi, phản biện độ vênh với người đọc cuối và tự chưng cất thành phương án/ngôn từ sắc gọn nhất.

### 0.2. Tra cứu Thực tế Thế giới & GitHub (Mandatory World & GitHub Research)
Cấm đề xuất theo cảm tính hoặc chỉ dựa vào trí nhớ cũ. Với quyết định sản phẩm mới theo mục 0.4, trước khi lên kế hoạch, Agent **BẮT BUỘC** tra cứu thực tế qua công cụ tìm kiếm hoặc tài liệu trên cả hai mặt sau.
1. **Thế giới đang làm thế nào?** Khảo sát chuẩn mực thực tế từ ít nhất `2–3` sản phẩm đầu ngành tương đồng (như *Luma* cho sự kiện thực địa, *Ghost* cho xuất bản & thành viên, *Linear* cho điều phối tác vụ, *Circle* cho cộng đồng...) để chắt lọc cấu trúc UX/kiến trúc đã được kiểm chứng.
2. **GitHub & Mã nguồn mở đang giải bài toán này ra sao?** Soi các repo tiêu biểu, kiến trúc tham chiếu, thư viện nhẹ hoặc pattern thực chiến trên **GitHub** (nêu rõ tên sản phẩm/repo/pattern cụ thể đã tham khảo, điểm đáng học và điểm cần loại bỏ).
3. **Lọc qua Thang 4 bậc chống tự chế bánh xe** từ trên xuống dưới (chỉ xuống bậc dưới khi bậc trên không đáp ứng được):
   - *Bậc 1 (`0` dòng code):* Dùng thẳng nền tảng người dùng mở hằng ngày (Nhóm Zalo giữ nhiệt/nhắc lịch/ghép xe, Google Photos/Drive trả ảnh gốc, Google Calendar, Google Sheets).
   - *Bậc 2 (`< 20` dòng code):* Dùng chuẩn gốc của Trình duyệt (`<dialog>`, `details/summary`, CSS `scroll-snap`, `@container`, `navigator.share`) thay cho thư viện ngoài hoặc JS nặng.
   - *Bậc 3 (Bản địa hóa tinh hoa UX):* Học cấu trúc tối giản & tâm lý giảm bùng kèo chuẩn ngành nhưng đổi trục định danh/nhắc lịch về **Số điện thoại / Zalo** phù hợp sinh viên Việt Nam.
   - *Bậc 4 (Lựa chọn cuối cùng):* Tự viết phần lõi không công cụ miễn phí nào thay thế được, với số dòng tối thiểu.

### 0.3. Soi Kỹ Tác động 3 Trục (`Hiện tại × Định hướng × Tương lai`)
Bắt buộc đọc codebase thật và kiểm tra kỹ toàn bộ ảnh hưởng trước khi đề xuất phương án:
1. **Tính năng & Luồng Hiện tại (Current Blast Radius):**
   - *Bề mặt sản phẩm:* Có làm lệch/xung đột với trang công khai VN & EN (`/*`, `/en/*`), cổng thành viên (`/tham-gia/`, `/tv/[code]`), cổng ảnh (`/media/`), `/admin/` & phân quyền RBAC, hộp thoại/trợ lý đang chạy, hay đường dẫn/bookmark cũ không?
   - *Trải nghiệm Zalo/Messenger WebView:* Có đẻ ra luồng thứ 2 mâu thuẫn không? Thao tác chính có thêm hay bớt bước và giữ tốc độ `< 60 giây` không?
   - *Đồng bộ 3 tầng & Luật `1 vào = 1 ra`:* Chỉ rõ thay đổi chạm tầng nào (`Static Build` ↔ `Edge SSR` ↔ `D1 Production`), chi phí thao tác thủ công tăng thêm cho đội tình nguyện, và thành phần/CSS/JS cũ nào được hợp nhất hoặc xóa bỏ tương ứng.
2. **Định hướng & Hiến pháp HolaRise (Strategic Alignment):**
   - Đối chiếu trực tiếp với **Bản sắc, North Star, Phân vai Website ↔ Zalo** (Mục 1) và toàn bộ **Tầng 1 – Tầng 2 – Tầng 3** (Product/i18n, Bút pháp, Đạo đức NGO & Nghị định 13/2023) — khẳng định không biến web thành mạng xã hội nặng hay enterprise CRM gây kiệt sức cho đội tình nguyện.
3. **Tương lai & Khả năng Mở rộng (Future Trajectory & Lock-in):**
   - *Tái sử dụng tự động:* Giải pháp phải chạy chung cho sự kiện thứ 2, thứ 10, thứ 50 (kể cả khi tạo từ `/admin`); **cấm tuyệt đối** fix cứng ID/đường dẫn một sự kiện đơn lẻ vào logic dùng chung.
   - *Độ mở tổ chức & An toàn chuyển đổi:* Đón nhận tự nhiên khi cả 3 trụ cột và mạng lưới CLB/đối tác cùng mở rộng; đổi URL bắt buộc kèm `301` tại `functions/_middleware.js`; thay đổi D1 schema phải tương thích ngược với dữ liệu production.

### 0.4. Phân quyền theo phạm vi và tác động

- **Ý tưởng, chiến lược hoặc thay đổi trải nghiệm chưa duyệt.** Trước khi lập kế hoạch chi tiết hay sửa tệp, trình bày đúng ba phương án khác biệt. Nêu cách làm, lý do phù hợp theo 0.2–0.3 và đánh đổi của từng phương án. Đánh dấu phương án khuyến nghị và chờ chủ dự án chọn. Phản biện thẳng giải pháp vi phạm các tầng khóa hoặc tốn công hơn giá trị mang lại.
- **Thực thi trong phạm vi đã duyệt.** Chủ động lập kế hoạch, lập trình, sửa lỗi, sửa chính tả, kiểm thử, tối ưu, chuẩn bị bản phát hành và diễn tập khôi phục trên dữ liệu mẫu cô lập. Không hỏi lại về lựa chọn đã duyệt. Giữ nguyên trải nghiệm đã chốt, kiểm tra theo mục 5 và báo cáo bằng chứng cùng rủi ro còn lại. Nếu phát sinh quyết định sản phẩm mới, chỉ dừng phần phụ thuộc vào quyết định đó.
- **Phát hành và dữ liệu thật.** Phải có xác nhận rõ ràng của chủ dự án cho đúng hành động và môi trường trước khi phát hành chính thức, chuyển lưu lượng, đổi cấu hình production, quay lại bản cũ trên production hoặc ghi, di chuyển, xóa hay khôi phục dữ liệu thật. Duyệt chuẩn bị hoặc diễn tập không cấp quyền thực thi trên production. Chỉ đưa bản thử lên mạng trong phạm vi đã được cho phép.

---

## 1. Bản Sắc Tổ Chức, Tầm Vóc & Phân Vai Hệ Sinh Thái

- **Bản sắc:** HolaRise là **cộng đồng của người trẻ Hòa Lạc** hoạt động phi lợi nhuận, nuôi dưỡng thế hệ thanh niên có tài, có đức và biết phụng sự xã hội. Quy mô hướng tới toàn bộ người trẻ tại Hòa Lạc, đồng thời kết nối cùng các câu lạc bộ, nhà trường, tổ chức và địa phương.
- **Ba trụ cột hoạt động (không gò theo lịch tuần cố định — vận hành linh hoạt theo lịch thực tế):**
  1. **HolaConnect (Kết nối và hoạt động ngoài trời):** Dã ngoại, âm nhạc và hoạt động ngoài trời (rừng thông FPT, Vườn Tri Thức ĐHQG, Núi Luốt...) giúp người trẻ Hòa Lạc gặp gỡ tự nhiên và thể hiện thế mạnh riêng.
  2. **HolaHeart (Đối thoại và trưởng thành):** Các buổi trò chuyện ngang hàng về gia đình, kỹ năng sống và định hướng tuổi 18–25, kết hợp đêm nhạc mộc. Ai muốn chỉ ngồi nghe đều được tôn trọng.
  3. **HolaGreen (Chiến dịch môi trường):** Các chiến dịch bảo vệ môi trường tổ chức theo từng đợt, liên minh cùng các câu lạc bộ, nhà trường và đối tác. Hiện đang mời đối tác đồng tổ chức chiến dịch đầu tiên.
- **Tủ sách thiếu nhi và giáo dục:** Tạm gác trong giai đoạn hiện tại; chỉ mở lại theo đợt khi 3 trụ cột chính đã vận hành ổn định.
- **Vai trò của Website và Kênh cộng đồng:** Website `holarise.org` là mặt tiền quảng bá chuyên nghiệp tạo độ uy tín khi hợp tác cùng các câu lạc bộ, nhà trường, tổ chức và địa phương; đồng thời đăng lịch hoạt động, nhận giữ chỗ không cần tài khoản trong dưới 15 giây và lưu trữ hành trình thực tế. Nhóm Zalo dùng để ghép xe, nhắc giờ và gửi ảnh sau buổi gặp. Cổng thành viên chỉ dành cho người muốn đồng hành dài hạn.
- **Chuẩn ngôn ngữ ứng dụng:** Ngắn gọn, rõ ràng, uy tín; không viết tắt suồng sã trên văn bản công khai (viết đầy đủ *câu lạc bộ*, *số điện thoại*); không dùng văn triết lý xa vời, khẩu hiệu rỗng hay dấu chấm than `!`.

---

## 2. Tầng 1 — Khóa Chiến Lược, Trải Nghiệm & Ngôn Ngữ Quốc Tế (Product & i18n Gate)

Mọi tính năng hoặc trang mới phải vượt qua **cả 3 phép thử phủ quyết** (trượt 1 = **Không triển khai**):
1. **Zalo In-App Speed Test:** Mở trong WebView của Zalo/Messenger trên mạng di động có mượt và hoàn tất thao tác chính dưới `60 giây` không? (Không phụ thuộc cơ chế đăng nhập bị chặn trong WebView như Google OAuth `disallowed_useragent`).
2. **Operational Sustainability Test:** Đội ngũ tình nguyện có duy trì đều đặn quy trình này suốt nhiều tháng mà không kiệt sức vì nhập liệu kép hay kiểm duyệt thủ công không?
3. **Verifiable Reality Test:** Tính năng/hình ảnh có dựa trên hoạt động đã hoặc sắp diễn ra thật tại Hòa Lạc không? (Mảng chưa triển khai ghi rõ trạng thái chuẩn bị khởi động, cấm lấy ảnh AI đóng giả tư liệu hoạt động thật).

### Danh mục Cấm Đẻ Thêm & Thu Hẹp Nợ Kỹ Thuật
- **Tài khoản Thành viên Mở (Progressive Account — Không Cản Khách Mới):** Hệ thống **có Tài khoản Thành viên chính thức** (`/tham-gia/` & Thẻ Thành Viên `/tv/[code]`) để người trẻ giữ chỗ 1 chạm, xem lại lịch sử tham dự, mở khóa album ảnh gốc và lưu nhật ký cảm nhận dài hạn. Tuy nhiên, **cấm dựng tường đăng nhập bắt buộc** chặn người mới đăng ký sự kiện lần đầu từ Zalo — khách mới luôn có thể giữ chỗ trong `15 giây` chỉ bằng `Tên + SĐT/Zalo`, sau đó mới gợi ý kích hoạt Tài khoản Thành viên để gắn bó lâu dài.
- **Cấm mã vé/mã vạch trang trí giả** không gắn với bản ghi check-in thực tế.
- **Cấm hiệu ứng hijack scroll, cuộn ngang cưỡng bức nhiều màn hình, hoặc PWA Service Worker precache nặng** gây giật trên điện thoại tầm trung hoặc lưu nhầm giờ/địa điểm cũ sát giờ sự kiện.
- **Chuẩn Ngôn ngữ Quốc tế — Cấm song ngữ chắp vá:** Tuyệt đối cấm pha trộn 30% tiếng Anh – 70% tiếng Việt trên cùng một trang hoặc fix cứng từ điển dịch trong JS tách rời dữ liệu gốc. Website vận hành song song hai hệ đường dẫn thuần nhất: **100% tiếng Việt chuẩn mực (`/*`)** và **100% tiếng Anh hoàn chỉnh (`/en/*`)** phục vụ cả sinh viên/chuyên gia quốc tế lẫn đối tác nước ngoài (kèm liên kết `VN ↔ EN` đúng cặp trang, `hreflang` 2 chiều, ghi chú rõ ngôn ngữ diễn ra của từng sự kiện, và không bắt buộc nhập liệu kép khi sự kiện chỉ diễn ra bằng tiếng Việt).

---

## 3. Tầng 2 — Khóa Bút Pháp: Tinh Tuyển, Sức Nặng, Giàu Hình Ảnh & Gần Gũi (Copy & Craft Gate)

### Hệ Thẩm Mỹ Ngôn Từ & Quy Tắc Phân Bổ `30 / 70`
- **Đại từ & Thái độ ("Ngang tầm bàn gỗ — Đĩnh đạc mà Thân tình"):** Tuyệt đối bỏ lối xưng hô suồng sã kiểu hội nhóm tự phát (*"tụi mình"*). Dùng **`chúng mình` / `Hola` – `bạn`** khi trò chuyện, mời gọi người trẻ tham dự; dùng **`chúng tôi` / `HolaRise`** ở tuyên bố sứ mệnh, minh bạch và đối ngoại tổ chức.
- **Bút pháp "Sang Thật — Điện ảnh & Chạm giác quan" (`30%` Vùng Cảm xúc: Hero, Triết lý, Lời dẫn Thư mời, Mở bài Hành trình):** Dùng từ thuần Việt tinh tuyển kết hợp từ Hán–Việt đĩnh đạc đặt đúng điểm rơi; mượn ánh sáng, thiên nhiên và dáng hình con người hữu hình (*khởi nguồn, tĩnh tại, mạch ngầm, buổi sớm sườn đồi, tán thông, mặt nước phẳng lặng, ánh đèn vàng, mặt bàn gỗ, dáng lưng trầm mặc*) để chở tư tưởng lớn. Mỗi đoạn chỉ đặt **1–2 hình ảnh đắt giá nhất**, tiết chế tính từ trang trí và bỏ dấu chấm than `!` hô hào.
- **Bút pháp "Biên bản Chuẩn xác" (`70%` Vùng Hành động: Thời gian, Địa điểm, Chi phí, Biểu mẫu, FAQ, Chính sách):** Không ẩn dụ văn hoa; dùng câu gãy gọn (`<= 22` chữ/câu), chuẩn xác từng con số và dữ kiện để tạo uy tín tuyệt đối.

### 4 Cổng Kiểm duyệt Câu chữ Bắt buộc (Trượt 1 cổng = Biên tập lại)
1. **Cổng Diệt "Sang Giả" & Khẩu hiệu Rỗng (Concrete Evocation over Purple Prose & AI Slop):** Cấm ghép từ Hán–Việt kêu rỗng hoặc ẩn dụ sướt mướt không có cảnh thực (*"kiến tạo di sản"*, *"bức tranh muôn màu"*, *"giữa nhịp sống số hối hả..."*, *"khoảng lặng cần thiết"*, *"điểm tựa cảm xúc"*, *"cùng tần số"*); cấm giọng bề trên dạy bảo, câu tự thanh minh yếu thế (*"không bán khóa học ẩn"*, *"không giáo điều"*), và thuật ngữ kỹ thuật lộ ra giao diện công khai.
2. **Cổng Tự nhiên & Sạch Chính tả (Anti-Cringe):** Cấm nhồi tiếng lóng mạng xã hội gượng ép, cố tình viết sai chính tả, hoặc lặp từ sến (*"che chở, chở che"*). Đọc thành tiếng phải có nhịp điệu điềm tĩnh, sang và thuận tai.
3. **Cổng Thực địa, Không bó hẹp Địa phương & An toàn:** Không đóng khung lý tưởng của HolaRise "chỉ vì Hòa Lạc", nhưng tại mỗi buổi gặp thực địa phải ghi rõ tên/vai trò thật của người dẫn dắt và địa mốc cụ thể, không hứa tần suất vượt thực tế. Mọi nội dung liên quan khu vực **hồ Tân Xã / đập Quán Trăn** chỉ đề cập tuyến đường bộ và không gian công cộng an toàn trên bờ, tuyệt đối không gợi ý hoạt động sát mép nước sâu.
4. **Cổng Thấu cảm với Người đi lần đầu:** Mọi thư mời sự kiện phải làm rõ ngay màn hình đầu 4 điều: *(a) Đi một mình có người đón và không ép phát biểu*, *(b) Chi phí cụ thể bằng con số rõ ràng*, *(c) Hướng dẫn di chuyển/ghép xe thuận tiện*, *(d) Hành động ngay sau khi giữ chỗ (Lưu lịch & Vào Nhóm Zalo buổi gặp)*.

---

## 4. Tầng 3 — Đạo Đức Truyền Thông, An Toàn & Minh Bạch Tổ Chức Xã Hội (NGO Safeguarding)

1. **Đạo đức Kể chuyện & An toàn Tâm lý – Trẻ em (Ethical Storytelling & Safeguarding):**
   - Không đăng ảnh cận mặt người tham dự đang khóc/xúc động mạnh tại `HolaHeart` để câu tương tác; không chụp ảnh hay viết bài theo lối "ban phát từ thiện" ở `HolaConnect`; không công khai cận mặt hoặc thông tin định danh trẻ vị thành niên khi chưa có sự đồng thuận của phụ huynh/nhà trường.
   - Các vòng tròn `HolaHeart` là **không gian chia sẻ đồng đẳng**, không phải tham vấn hay trị liệu tâm lý lâm sàng; cấm dùng ngôn từ chẩn đoán tâm lý hoặc hứa hẹn chữa trị sang chấn/trầm cảm.
2. **Kỷ luật Minh bạch Nguồn lực (In-Kind First & Open Traceability):**
   - Khi chưa có pháp nhân quỹ độc lập, ưu tiên nhận đồng hành bằng *không gian, sách, cây giống, học cụ* hoặc thành viên tự chi trả phần cá nhân trực tiếp tại điểm hẹn; không lập quỹ thu tiền mặt tự phát qua tài khoản cá nhân mập mờ. Mọi nguồn lực tiếp nhận cho một chiến dịch phải đối soát kết quả bàn giao ngay trong bài tổng kết chiến dịch đó.
3. **Chỉ số Tác động Kiểm chứng (Verified Outcomes Only):**
   - Chỉ công bố số liệu đếm thật tại hiện trường (số người thực sự có mặt check-in, số đầu sách đưa vào tủ sách hoạt động, khối lượng rác phân loại bàn giao đúng điểm thu gom, tỷ lệ người trẻ quay lại). Chưa có số thật thì để trống; cấm dùng lượt xem hay số ước lượng làm tròn.
4. **Bảo vệ Dữ liệu Cá nhân & Tâm sự Ẩn danh (Chuẩn Nghị định 13/2023/NĐ-CP):**
   - Thu thập tối thiểu trường thông tin cần cho buổi gặp; tách bạch tuyệt đối danh tính/SĐT khỏi các chia sẻ người tham dự chọn gửi ẩn danh; cấm để lộ SĐT/email thành viên qua API công khai (bao gồm lỗi dò tài khoản *Account Enumeration*) hoặc tài liệu mở.

---

## 5. Khung Kỹ Thuật, Bẫy Ngầm Repo & Cổng Nghiệm Thu

- **Tech Stack & Thư viện ngoài:** Python 3 stdlib qua `build.py` (`data/*.json` + `templates/*.html` + `assets/` → `dist/`), Cloudflare Pages Functions (`functions/`), cơ sở dữ liệu **Cloudflare D1 (`DB`, `migrations/`)**, lưu trữ ảnh hiển thị web (`<= 1280px`) trên **Workers KV (`MEDIA_KV`)**, đồng bộ ngoài qua Google Apps Script (`functions/_lib/gas.js`). Được phép thêm thư viện ngoài gọn nhẹ (ưu tiên tự host tại `assets/vendor/` và nạp trễ *lazy-load* khi không cần ngay lúc mở trang) nếu mang lại giá trị trải nghiệm rõ rệt mà chuẩn gốc trình duyệt chưa đáp ứng được; tại mỗi thời điểm chỉ giữ tối đa `1` bản kế hoạch đang chạy (`docs/ACTIVE-PLAN.md`), tài liệu cũ lưu vào `docs/_archive/`.
- **Bẫy Kỹ thuật Ngầm & Vùng Cấm Sửa Tay (Repo Gotchas):**
  1. **Cấm sửa tay `dist/*`:** `dist/` là đầu ra sinh tự động nhưng được commit lên Git để phục vụ Cloudflare Pages; mọi thay đổi ở `data/`, `templates/`, `assets/` bắt buộc chạy lại `python3 build.py --check` để đồng bộ `dist/`.
  2. **Bảo toàn điểm neo Edge SSR:** Cấm xóa hoặc đổi tên các cặp comment `<!-- CMS:...:START -->` / `<!-- CMS:...:END -->` trong `templates/*.html` khi chưa cập nhật khớp với `functions/_lib/render.js`.
  3. **Ràng buộc Link-Checker tĩnh:** Mọi đường dẫn tĩnh `href="/..."` và `src="/..."` (ngoài `/api/*`) đều bị `build.py --check` đối chiếu sự tồn tại thật trong `dist/`.
  4. **Bất biến D1 Migration & Đồng bộ Công cụ:** Chỉ thêm file `migrations/000X_*.sql` đánh số nối tiếp, cấm sửa lùi migration cũ đã chạy trên production; giữ symlink `CLAUDE.md -> AGENTS.md` để mọi công cụ AI đọc chung một nguồn luật.
- **Bất biến Bảo mật:** Escape toàn bộ dữ liệu động khi SSR (`functions/_lib/render.js`) chống XSS; kiểm tra session hợp lệ + header `Origin` chống CSRF (`functions/_lib/security.js`) cho mọi request ghi tại `/api/admin/*`; giữ honeypot và rate-limit trên biểu mẫu công khai.
- **Cổng Nghiệm thu 3 Bước Bắt buộc (PASS cả 3 mới được coi là hoàn thành):**
  1. `python3 build.py --check` (gồm cả kiểm tra `[COPY-WARN]` / `--strict-copy`)
  2. `node --test tests/*.test.mjs`
  3. Đối chiếu toàn bộ thay đổi qua **Tầng 1, Tầng 2 & Tầng 3** (`0` pha tạp ngôn ngữ nửa vời, `0` văn sáo rỗng/tự thanh minh, `0` ảnh AI giả tư liệu thật, `0` rò rỉ dữ liệu cá nhân).


<!-- hana:begin -->
Read `.hana/entry.md` once per request for the pinned Hana workflow. Existing project instructions remain authoritative.
<!-- hana:end -->