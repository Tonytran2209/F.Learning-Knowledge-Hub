# F.Learning Knowledge Hub · Pilot

Nơi học nội bộ của F.Learning Studio: hỏi Pip → học đúng phần cần → được ghi nhận. Bản pilot gồm 4 phần dưới một thanh tab:

| Trang | Ai thấy | Nội dung |
|---|---|---|
| **Knowledge Hub** (`public/hub.html`) | Mọi người | Hỏi Pip (tiếng Việt, gõ có dấu hay không dấu đều được), Làm việc với AI, Thư viện, Đường đua học tập |
| **Khóa học** (`public/course.html`) | Mọi người | Các module đang mở. Hiện có Khóa Giao tiếp · Module 1: Xây dựng nền tảng nội tâm (3 tình huống, 8 bài thực hành, 2 phản tư) |
| **Báo cáo** (`public/report.html`) | Team Lead, L&D | Tổng hợp theo **ngày / tuần / tháng** từ dữ liệu học thật của từng người, chọn được module |
| **Quản trị** (`public/admin.html`) | L&D | Học viên (đổi team, sửa nickname/email, gộp, xóa) · Bài AI hằng tuần · Danh mục kiến thức · Module khóa học · Sao lưu và xuất CSV |

## Nội dung do L&D quản lý

Bài AI, 44 đơn vị kiến thức và các module khóa học nằm trong cơ sở dữ liệu, không còn nằm cứng trong code. Lần chạy đầu tiên server nạp bản gốc từ `seed/content.json` và `seed/modules/*.json`; sau đó L&D sửa trong tab Quản trị và file seed không còn được đọc lại.

- **Bài AI:** form theo khung 4 câu hỏi (Có gì mới · Vì sao quan trọng · Việc nào được lợi · Áp dụng thế nào). Bài mới lên đầu Hub. Ẩn thay vì xóa, để lịch sử đọc bài vẫn còn.
- **Danh mục:** sửa tiêu đề, tóm tắt, thời lượng, từ khóa để Pip tìm ra bài; thêm đơn vị mới; ẩn đơn vị.
- **Module:** viết bằng JSON (5 loại bài thực hành: `mc`, `rank`, `match`, `fill`, `reflect`). Server kiểm tra cấu trúc trước khi lưu và cảnh báo nếu một mục đã có người làm bị xóa. Module hoàn thành ở ≥ 70% hoạt động. `unit` nối module với một đơn vị trong danh mục. Bỏ dấu "Mở cho học viên" để giữ module ở dạng nháp; L&D vẫn "Xem thử" được.
- Nội dung module được hiển thị dạng HTML (để chứa hình SVG minh họa), nên chỉ tài khoản quản trị mới sửa được.

## Chạy local

Yêu cầu Node ≥ 24 (dùng `node:sqlite` có sẵn, **không cần cài package nào**).

```bash
npm start          # http://localhost:3000
npm test           # self-check: điểm, module 70%, streak, báo cáo
```

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng HTTP | `3000` |
| `DATA_DIR` | Thư mục chứa `hub.db` (trên Railway: volume `/data`) | `./data` |
| `ADMIN_ACCOUNTS` | Tài khoản quản trị tạo sẵn, mỗi dòng `email\|Tên hiển thị\|mật khẩu` (ngăn bằng `;` hoặc xuống dòng, mật khẩu ≥ 8 ký tự) | trống |
| `PILOT_CODE` | Mã tham gia, chỉ hỏi khi học viên đăng ký lần đầu. Để trống = ai có link cũng đăng ký được | trống |
| `LEAD_EMAILS` | Email học viên được xem báo cáo của team mình (Team Lead) | trống |
| `TEAMS` | Danh sách team học viên chọn khi đăng ký (L&D đổi được sau) | `Account,BD,Production,L&D,Khác` |
| `SHOW_MEMBERS` | `0` để ẩn bảng thành viên trong báo cáo (quyết định #1 của brief) | hiện |
| `RESEND_API_KEY`, `MAIL_FROM` | Gửi mã xác nhận 6 số khi đăng ký và đặt lại PIN, qua [Resend](https://resend.com). `MAIL_FROM` dạng `F.Learning Hub <hub@tenmien.com>`, tên miền phải được xác minh trên Resend | tắt |
| `APP_URL` | Địa chỉ gốc dùng trong link email | `https://$RAILWAY_PUBLIC_DOMAIN` |
| `OPENAI_API_KEY` | Bật Pip AI: câu hỏi tự do được OpenAI đọc hiểu để chọn bài trong danh mục. Để trống = Pip so khớp từ khóa như cũ | tắt |
| `OPENAI_MODEL` | Model OpenAI cho Pip | `gpt-5-nano` |
| `MODULE_AI_MODEL` | Model Responses/Structured Outputs mặc định để dựng module nháp | `OPENAI_MODEL` hoặc `gpt-6.1-terra` |

## Tài khoản: 2 luồng

Màn đăng nhập có 2 lựa chọn ở đầu: **Học viên** (chia tiếp "Đã có tài khoản" / "Đăng ký mới") và **Quản trị L&D**. Trong app, góc phải thanh tab hiện tên và vai trò (Học viên · Team Lead · Quản trị L&D); bấm vào để xem email, team, quyền của vai trò và nút Đăng xuất.

- **Quản trị (L&D):** tạo sẵn qua `ADMIN_ACCOUNTS`, đăng nhập bằng email + mật khẩu ở "Đăng nhập quản trị". Danh sách được áp lại mỗi lần server khởi động: đổi mật khẩu trong biến là có hiệu lực, xóa một dòng là tài khoản đó mất quyền quản trị. Quản trị xem báo cáo mọi team, gán team cho học viên và duyệt tài liệu chia sẻ; không xuất hiện trong báo cáo hay bảng xếp hạng.
- **Học viên:** đăng nhập bằng **email + mã PIN 6 số** do chính họ đặt, trên máy nào cũng được, phiên giữ 1 năm.
  - **Đăng ký (một lần):** email, nickname, team (và mã tham gia nếu có `PILOT_CODE`), rồi nhập **mã xác nhận 6 số** gửi qua email ngay trên trang và đặt PIN. Tài khoản chỉ được tạo khi mã đúng.
  - **Quên hoặc chưa có PIN:** "Quên hoặc chưa có mã PIN?", nhập email, nhận mã 6 số, đặt PIN mới. Đặt PIN mới sẽ đăng xuất các thiết bị khác. Học viên cũ (trước khi có PIN) dùng đường này lần đầu.
  - Mã xác nhận hiệu lực 10 phút, dùng một lần; tối đa 4 lần gửi mã và 6 lần nhập trong 15 phút mỗi email. PIN được lưu dạng băm (scrypt); PIN quá dễ đoán (111111, 123456…) bị từ chối.
  - **Khi chưa cấu hình email:** bước mã xác nhận được thay bằng nickname đã đăng ký (yếu hơn, chỉ nên dùng khi pilot khép kín).
  - L&D có nút **Đặt lại mã PIN** trong Quản trị → Học viên.
- Chống dò: tối đa 6 lần thử mỗi email và 100 lần mỗi IP trong 15 phút (5 lần cho đăng nhập quản trị). Sai PIN, email không tồn tại và email quản trị nhận cùng một thông báo.
- Phiên đăng nhập hết hạn sau 1 năm. Đổi email hoặc nickname trong tab Quản trị sẽ đăng xuất người đó khỏi mọi thiết bị.

## Pip AI (OpenAI)

Khi có `OPENAI_API_KEY`, mỗi câu hỏi tự do gửi tới OpenAI kèm danh mục nội dung đang hiện (id, tên, mô tả, từ khóa) và tối đa 6 lượt chat gần nhất. Model trả về 1–2 câu tiếng Việt và tối đa 3 id bài; server bỏ mọi id không có thật hoặc đang ẩn. Không có bài phù hợp thì câu hỏi được ghi thành nhu cầu học cho L&D.

- **Không gửi danh tính:** tên, email, team của người hỏi không rời server.
- **Giới hạn chi phí:** mỗi người tối đa 40 câu/giờ và 150 câu/ngày. Với `gpt-5-nano`, mỗi câu tốn chưa tới 0,001 USD.
- **Dự phòng:** OpenAI lỗi, chậm quá 20 giây hoặc chưa có key thì Pip tự quay về so khớp từ khóa. 4 câu gợi ý ở trang chủ luôn dùng luồng có sẵn.

## Hệ điểm đề xuất (một đơn vị: XP, chung cho Hub và Khóa học)

Nguyên tắc: **XP chỉ đến từ việc học xong nội dung thật, không bao giờ từ thời gian online.** Server quyết định số XP (client không tự cộng), và mỗi (người, loại, nội dung) chỉ được cộng một lần.

| Sự kiện tracking | XP | Ghi chú |
|---|---|---|
| `ai_read` — đọc xong bài Làm việc với AI | 5 | |
| `course_read` — đọc xong một tình huống trong khóa | 5 | |
| `unit_complete` — hoàn thành đơn vị kiến thức trong Hub | 10 | |
| `practice_check` — làm một bài thực hành | 10 | Tính dù đúng hay sai; lưu `correct` để báo cáo tỉ lệ đúng ngay lần đầu |
| `reflection` — nộp bài phản tư | 10 | |
| `apply` — viết kế hoạch áp dụng sau lộ trình / bài tích hợp | 20 | |
| `path_complete` — xong mọi phần của lộ trình / bài tích hợp | 20 | Server kiểm tra đã xong hết các phần |
| `module_complete` — xong ≥ 70% hành động của module (Module 1: 10/13) | 30 | Server tự tạo, đồng thời đánh dấu đơn vị `unit` của module trong Hub là xong |
| `share_validated` — tài liệu chia sẻ được L&D duyệt | 15 | Chỉ L&D tạo |
| `ask`, `ask_gap`, `more_read` | 0 | Chỉ tracking: câu hỏi cho Pip, câu Pip chưa có nội dung, đọc thêm |

**Thời gian học** được đo riêng: mỗi 30 giây trang gửi một "nhịp" nếu người học có tương tác (click, gõ, cuộn) trong 60 giây gần nhất. Iframe bị ẩn không tính. Phút học dùng cho **mục tiêu ngày** (5 / 10 / 15 phút), **chuỗi học** (ngày có ≥ 1 phút học hoặc có XP; cuối tuần không làm đứt chuỗi) và báo cáo.

Huy hiệu: Ngày học đầu tiên · Nhà thám hiểm AI (3 bài AI) · Xong module đầu tiên · Người kết nối kiến thức (bài tích hợp) · Chuỗi 7 ngày · Người đóng góp · Thói quen 30 ngày.

## Báo cáo

`GET /api/report?period=day|week|month&date=YYYY-MM-DD[&team=…][&module=…]` (giờ Việt Nam, tuần bắt đầu từ thứ Hai):

1. Tóm tắt · 2. Mức độ tham gia (người có học, tổng phút, số người đạt mục tiêu ngày ≥ 1 / 3 / 12 ngày theo kỳ, biểu đồ phút theo ngày) · 3. Tiến độ module đang chọn (tính dồn đến hết kỳ, thời gian trung bình để xong) · 4. 3 bài thực hành có tỉ lệ đúng ngay lần đầu thấp nhất · 5. Làm việc với AI · 6. Câu hỏi Pip chưa trả lời được · 7. Gợi ý hành động (tự sinh từ dữ liệu) · 8. Bảng thành viên (không xếp hạng, không XP).

### Email báo cáo tự động

Khi đã cấu hình email (`RESEND_API_KEY`, `MAIL_FROM`), server tự gửi bản tóm tắt báo cáo (giờ Việt Nam):

- **Thứ Hai, từ 9h:** báo cáo tuần trước. **Ngày 1, từ 9h:** báo cáo tháng trước.
- **Người nhận:** Team Lead (email trong `LEAD_EMAILS`, đã chọn team) nhận báo cáo team mình; mọi tài khoản quản trị nhận báo cáo tất cả các team. Team chưa có học viên thì không gửi.
- **Nội dung:** người có học, tổng phút học, số người đạt mục tiêu ngày, tiến độ module, 3 bài thực hành team vướng nhất, câu hỏi team muốn học, gợi ý cho kỳ tới, nút mở báo cáo đầy đủ.
- Mỗi kỳ chỉ gửi một lần (đánh dấu trong bảng `meta`), kể cả khi server khởi động lại. Nếu server tắt suốt thứ Hai hoặc ngày 1, kỳ đó bị bỏ qua.
- L&D gửi thử cho chính mình ở Quản trị → Dữ liệu & sao lưu → Email báo cáo tự động.

## Deploy (Railway)

Service Node từ repo này, có **volume gắn vào `/data`** và `DATA_DIR=/data`. Chạy 1 replica (SQLite, giới hạn nhịp và giới hạn đăng nhập trong bộ nhớ). Health check: `/api/health`.

**Sao lưu:** server dùng online backup bất đồng bộ của SQLite, ghi vào file tạm rồi đổi tên khi hoàn tất; người dùng vẫn có thể học trong lúc sao lưu. Mỗi ngày server ghi một bản sao vào `/data/backups` (giữ 14 bản). Bản này cứu được khi dữ liệu bị sửa sai, nhưng nằm cùng volume nên không cứu được khi mất volume: bật thêm backup volume của Railway, và định kỳ tải bản sao về từ tab Quản trị → Dữ liệu & sao lưu.

Lệnh khởi động đặt bằng biến `RAILPACK_START_CMD=node --no-warnings server.js` (chạy thẳng Node, không qua `npm`). Mỗi lần deploy Railway dừng bản cũ bằng SIGTERM; server bắt tín hiệu này, đóng SQLite rồi thoát mã 0. Nếu chạy qua `npm`, bản cũ bị báo "Crashed" và trạng thái commit trên GitHub chuyển sang "Deployment failed" dù bản mới vẫn chạy tốt.

## Chưa có trong pilot

- Email báo cáo tự động sáng thứ Hai: hiện Team Lead mở tab Báo cáo. Khi đã cấu hình Resend, phần gửi email đã sẵn để làm tiếp.
- Đo trước/sau theo mục tiêu học tập của module.
- Pip dùng so khớp từ khóa/ý định (không phải LLM). Các bài AI hiện có vẫn là bài mẫu, và 44 đơn vị kiến thức phần lớn chưa có tóm tắt: L&D thay dần trong tab Quản trị.
- Sắp xếp lại thứ tự bài AI và đơn vị trong danh mục (hiện: bài AI mới nhất lên đầu, đơn vị mới xuống cuối).
- Học viên quên nickname (khi chưa bật email): L&D tra trong tab Quản trị → Học viên.

## Hiệu năng giao diện và server

- Khóa học chỉ dựng lại bài tập khi chọn đáp án; mở/đóng mục lục giữ nguyên DOM bài học và nội dung đang nhập. Thanh tiến độ và mục lục được cập nhật khi hoàn thành hoạt động hoặc chuyển bài.
- Băm PIN/mật khẩu, gzip và đọc file tĩnh chạy bất đồng bộ. Định dạng hash và cookie không đổi, tài khoản hiện có tiếp tục đăng nhập bình thường.
- SQLite vẫn chạy một replica; index `events(user_id, day)` hỗ trợ thống kê tuần và bảng điểm team. Các truy vấn vẫn đồng bộ: khi dữ liệu báo cáo tăng lớn cần đo lại thời gian truy vấn trước khi tách sang worker hoặc chuyển hệ quản trị dữ liệu.

### Kiểm tra và làm lại bài thực hành

Với bài sắp xếp, nối cặp, trắc nghiệm và điền từ: chọn đáp án rồi bấm **Kiểm tra**. Khi sai, chỉ hiện **Chưa đúng**, không hiển thị đáp án đúng; bấm **Làm lại** để chọn lại. Nút này hiện cả trước khi kiểm tra và sau kết quả sai, chỉ ẩn khi kiểm tra đúng. Sidebar giữ dấu X cho kết quả sai đến khi một lần kiểm tra sau trả lời đúng, kể cả khi chuyển bài, làm lại hoặc tải lại trang. Bài phản tư vẫn dùng thao tác lưu, không chấm đúng/sai.

Thanh trên cùng hiển thị phần trăm hoạt động thực tế đã thực hiện: bài đã đánh dấu đọc + bài thực hành đã kiểm tra + bài phản tư đã lưu, chia cho tổng hoạt động của module. Chỉ chọn đáp án hoặc mở bài chưa tăng tiến độ; bài đã kiểm tra sai vẫn được tính là đã thực hiện. Làm lại không làm giảm phần trăm hay cộng trùng XP. Mốc hoàn thành module vẫn là ít nhất 70% hoạt động; báo cáo vẫn giữ kết quả đúng/sai của lần kiểm tra đầu tiên. Dữ liệu bài làm cũ được chuyển đổi khi mở module, không cần xóa tiến độ.

### Menu tab thu gọn và lề header

Menu tab chính mặc định thu thành nút tròn ở đáy. Bấm nút để mở menu pill phía trên; chọn tab, bấm vùng trang hoặc nhấn Escape để đóng. Nút tròn luôn truy cập được khi cuộn. Menu tài khoản vẫn nằm trong menu mở rộng và chỉ hiện các tab theo quyền hiện có.

Header Knowledge Hub dùng cùng lề với khối `.band .wrap` (rộng tối đa 1200px, lề tối thiểu 16px/4vw), kể cả màn hình rộng. Trên màn hình hẹp, các liên kết xuống hàng và vẫn cuộn ngang khi cần.

### Điều hướng khóa học

Cụm mũi tên tròn và bộ đếm là điều hướng duy nhất của bài học, nằm sticky phía trên nội dung. Bộ đếm hiển thị vị trí trong phần Học/Thực hành/Đọc thêm hiện tại; mũi tên đi tiếp/lùi xuyên các phần, bỏ qua phần rỗng và bị vô hiệu hóa ở đầu/cuối. Đọc thêm hiển thị từng tài liệu để điều hướng và trạng thái đã xem khớp đúng mục. Cụm Trở lại/Tiếp theo cũ ở cuối bài đã bỏ.

Sidebar ẩn scrollbar nhưng vẫn giữ cuộn bằng chuột/cảm ứng và có thể focus để cuộn bằng bàn phím. Các thao tác đánh dấu đã đọc, kiểm tra/làm lại và lưu phản tư vẫn nằm trong bài; quy tắc XP và tiến độ không đổi.

Trên mobile (≤760px), tên phần ở bên trái thanh điều hướng cũng là nút mở mục lục dropdown; không còn hàng Mục lục riêng. Dropdown nằm dưới thanh sticky, tự đóng khi chọn bài, bấm ngoài hoặc Escape; mục lục trở về sidebar khi chuyển sang desktop. Các vòng tròn mũi tên hiển thị 32px với icon 16px trên cả desktop/mobile, giữ vùng bấm 44px.

## Admin: dựng module nháp từ tài liệu bằng AI

Quản trị → **Module khóa học → Dựng module từ tài liệu** → upload PDF, DOCX, TXT hoặc Markdown (tối đa 8 MB) → chọn dịch vụ → **Tạo bản nháp**. AI tự đặt tên module, phân loại khóa học, mô tả và tags theo tài liệu và tham chiếu tối đa 40 module trong thư viện. ID module/hoạt động do Hub cấp, không do AI chọn. Công việc chạy nền; đóng trang không làm mất việc đang chạy.

Khi gửi, form hiển thị tiến độ tải và kiểm tra file; chỉ xóa input sau khi server nhận thành công. Hàng chờ cập nhật mỗi 2 giây khi tab hiển thị, báo bước đọc tài liệu / dựng nội dung / kiểm tra bản nháp; dấu check xuất hiện khi sẵn sàng duyệt. Thời gian còn lại là ước tính theo tối đa 10 lượt hoàn tất cùng dịch vụ/model (ban đầu 5 phút cho CLI, 2 phút cho API), gồm số việc chờ phía trước; không hiện đếm ngược khi chưa có kết nối sẵn sàng. Thời gian thực có thể vượt ước tính. Bộ kết nối Mac cần cập nhật script để báo chi tiết các bước; bản cũ vẫn nhận việc bình thường.

- **OpenAI API:** cấu hình `OPENAI_API_KEY` trên server. `MODULE_AI_MODEL` chọn model mặc định cho dựng bài (mặc định `OPENAI_MODEL`, rồi `gpt-6.1-terra`); model phải hỗ trợ Responses, Structured Outputs và loại file cần dùng. API có phí riêng. PDF/DOCX gửi trực tiếp dưới dạng file, TXT/MD gửi nội dung; `store:false`, không gửi danh tính học viên. Không tự thử lại khi lỗi để tránh phát sinh phí ngoài ý muốn.
- **Codex CLI trên Mac:** không cần API key trên Hub. Mac chủ động nhận việc bằng token riêng; không mở port và không gửi thông tin đăng nhập Codex lên Hub. Codex vẫn gửi nội dung tới dịch vụ AI qua tài khoản đã đăng nhập, không chạy mô hình offline. Hạn mức/chi phí theo tài khoản Codex.

Quy chuẩn biên tập dùng chung cho OpenAI API và Codex CLI nằm tại [docs/ai-module-authoring.md](docs/ai-module-authoring.md), được server nạp trực tiếp vào prompt (không gửi HTML/SVG của bài mẫu). Tham chiếu Module 1 về mạch tình huống → ý chính → đổi góc nhìn → mô hình → câu chốt; không sao chép kiến thức sang tài liệu khác. Quy chuẩn hướng dẫn chọn loại sơ đồ theo quan hệ, giải nghĩa thuật ngữ, viết câu chốt áp dụng và bài tập nhất quán với điều đã giải thích. Admin vẫn kiểm chứng nội dung trước khi xuất bản.

Mỗi bài đọc có thể có 0–3 khối trình bày `blocks` (keypoint: ý then chốt, stat: số liệu nguyên văn trong nguồn, checklist, dialogue: hội thoại mẫu, beforeafter: bảng thay vì/hãy), mỗi khối có trích dẫn riêng; Hub tự vẽ và escape nội dung như sơ đồ. Mỗi bài đọc có thể có `reframe:{from,to,source}` khi nguồn hỗ trợ đổi góc nhìn, hoặc null; from/to tối đa 500 ký tự. Sơ đồ `diagram` hỗ trợ **process** (thứ tự), **cycle** (vòng lặp), **hub** (nhóm nguyên tắc song song), **pillars** (các trụ cùng nâng đỡ năng lực), **compare** (2–3 lựa chọn), **matrix** (2×2 theo hai trục), **spectrum** (các mức trên một thang) và **timeline** (mốc thời gian); không phù hợp thì null. Mỗi mục trong `steps` có title/description, `icon` chọn từ bộ icon cố định của Hub (hoặc none) và `emphasis` (tối đa 2 mục trọng tâm); matrix/spectrum có thêm `axes`. Module 1 dùng chung bộ vẽ này (server tự chuyển dữ liệu cũ một lần, cờ `diagrams-v3`). Mỗi sơ đồ có title, `caption` giải thích quan hệ tối đa 400 ký tự, source.location/source.quote riêng. Hub/pillars không có số thứ tự hay mũi tên chuỗi. Hub tự render cùng component trong trang duyệt và bài học, hỗ trợ mobile/sáng/tối; không nhận HTML/SVG/Mermaid hay mã từ AI. Sửa dữ liệu trong JSON nháp rồi lưu để cập nhật preview góc nhìn/sơ đồ. Các draft/module cũ thiếu reframe/caption vẫn được chấp nhận. TXT/Markdown kiểm tra trích dẫn thuộc nguồn, PDF/DOCX và tính đúng của quan hệ cần admin đối chiếu thủ công.

Sơ đồ thuộc bài đọc, không có ID/XP/điểm hoàn thành riêng. Giữ nguyên tracking/XP/báo cáo và danh mục PiP của module. Bài cũ không có diagram và sơ đồ `concept` hiện có vẫn hoạt động; không tự thêm sơ đồ vào module đã xuất bản. Cả OpenAI API và Codex CLI nhận cùng schema/prompt từ server, không cần nâng cấp script Mac cho thay đổi schema này.

Module đã có (viết tay hoặc AI đã xuất bản) sửa tại **Module hiện có** bằng cùng trình sửa trực quan (bài đọc, góc nhìn, khối, sơ đồ) cạnh JSON cho bài tập; thanh Lưu/Xuất bản luôn ghim ở đáy màn hình. Bỏ mục đã có người học vẫn cần xác nhận lần hai để không mất tiến độ. **Nhập file JSON** (cạnh **Module mới**) mở một module soạn sẵn theo định dạng Hub vào trình sửa, chưa lưu; id đã có thì hỏi trước khi thay nội dung, server kiểm tra toàn bộ khi bấm Lưu (kể cả `more` — Đọc thêm: tối đa 20 mục, mỗi mục cần `t`, còn `s`/`d` là chữ). **Dành cho team** (trường `teams` trong JSON) giới hạn module cho các team được chọn; để trống thì mọi team đều thấy, người đã bắt đầu học vẫn thấy module. Trang chủ Hub hiện 2 khóa đầu (đang học dở trước, rồi chưa bắt đầu; trong mỗi nhóm khóa có nhiều đồng đội đang học hơn đứng trước, kèm dòng "N người trong team đang học"), phần còn lại mở bằng **Xem thêm**. Đơn vị kiến thức do một module dạy theo đúng module đó: chỉ hiện trong Thư viện, gợi ý của Pip và link trực tiếp với team của module (người đã học giữ quyền xem), và tự ẩn khi module tắt. Khi duyệt bản nháp AI, khối **Thư viện & Pip** cho xem và sửa nhóm trong Thư viện, trụ cột và từ khóa (AI chọn nhóm có sẵn nếu khớp và viết 8–20 từ khóa); xuất bản sẽ dùng đúng các mục này. Pip ưu tiên bài người học chưa học xong. Trang chủ, tab **Gợi ý hôm nay** và Pip dùng chung một thứ tự khóa: đang học dở → đồng đội cùng team đang học → khóa **Mới** (mở cho học viên trong 14 ngày, chưa bắt đầu; mới nhất trước) → còn lại; Hub lưu thời điểm module được mở lần đầu để gắn nhãn Mới ở trang chủ và Thư viện, và Pip chào khóa mới. Thư viện hiện tiến độ "Đang học n/N hoạt động" của module đang học dở. Bài AI hằng tuần cũng có **Dành cho team** với cùng luật (để trống = mọi team, bài đã đọc vẫn hiện); Hub, Thư viện và gợi ý của Pip chỉ dùng bài AI người học được thấy. Khi công việc **Chờ duyệt**, mở **Duyệt bản nháp**, đối chiếu trích dẫn với tài liệu gốc. Phần **Bài đọc · sửa trực tiếp** cho sửa chữ, icon, điểm nhấn, loại sơ đồ và bỏ khối/sơ đồ/đổi góc nhìn với bản xem thử cập nhật ngay; thêm/bớt mục và sửa bài tập, đáp án vẫn làm trong JSON. Lưu rồi **Xem thử module**. **AI soát lại bản nháp** gọi thêm một lượt AI (cùng dịch vụ và model, tính phí như khi dựng) để đối chiếu bản nháp đã lưu với tài liệu và quy chuẩn; kết quả qua cùng bước kiểm tra, kèm danh sách thay đổi cho admin. Lượt soát lỗi thì bản nháp trước được giữ nguyên. Xác nhận đã duyệt mới bật **Xuất bản vào Hub**. Nếu có admin khác lưu trước, phải tải lại để tránh ghi đè. Trích dẫn TXT/MD được kiểm tra có trong nguồn; PDF/DOCX cần admin tự đối chiếu. AI có thể hiểu sai nội dung dù trích dẫn đúng: luôn duyệt đáp án trước khi xuất bản.

Module xuất bản dùng renderer và luật hiện có: 5 XP/bài đọc, 10 XP/bài thực hành hoặc phản tư, thưởng 30 XP ở ≥70% hoạt động; lần kiểm tra sai vẫn ghi nhận đã thực hiện, làm lại không cộng trùng và báo cáo giữ kết quả lần đầu. ID module/hoạt động do server tạo, không do AI quyết định. Theo dõi tiến độ, lưu trạng thái, thời gian học và báo cáo dùng cùng hệ thống. Xuất bản đồng thời tạo đơn vị kiến thức trong Hub và danh mục của Pip; Pip gợi ý được bài và Hub mở đúng module. Bản nháp chỉ admin xem được, không cộng XP/thời gian khi xem thử. Nội dung AI được chuyển sang schema cố định và escape HTML, không thực thi HTML/script do AI cung cấp.

Bản đã xuất bản giữ nguyên để bảo toàn tiến độ; khi thay đổi tài liệu, tạo module mới. Xóa tài liệu nguồn/công việc đã xuất bản không xóa module hay tiến độ. Tài liệu nguồn và bản nháp nằm trong SQLite, được sao lưu cùng dữ liệu Hub; chỉ admin và kết nối Mac được cấp quyền nhận việc mới tải được. Tổng kho nguồn giới hạn 100 MB, tối đa 20 việc chờ/đang chạy và 10 upload/giờ/admin. Xóa công việc cũ để giải phóng kho. Cần HTTPS khi chạy thật.

### Kết nối Mac (Terminal zsh)

1. Dùng Node.js 24+, clone/cập nhật repo chứa tính năng này, cài Codex CLI mới nhất và chạy `codex login` trên Mac. PDF cần `brew install poppler` (`pdftotext`); DOCX dùng `/usr/bin/textutil` của macOS. PDF scan không có chữ cần OCR trước; trình kết nối không tự OCR. Tối đa 150.000 ký tự đã trích xuất mỗi tài liệu qua CLI; chia nhỏ tài liệu nếu vượt giới hạn.
2. Trong **Module khóa học → Kết nối Codex CLI trên Mac**, tạo mã kết nối. Mã chỉ hiện một lần; server chỉ lưu hash, tối đa 5 kết nối/admin.
3. Từ thư mục repo, chạy (thay URL bằng origin Hub thật, không thêm đường dẫn):

```zsh
read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN
HUB_URL=https://your-hub.example node scripts/install-mac-worker.mjs
```

Token không được ghi vào lịch sử lệnh. Có thể đặt model mặc định qua `CODEX_MODULE_MODEL` và đường dẫn Codex qua `CODEX_BIN` lúc cài. Không cần giữ Terminal mở sau khi cài. Nếu chỉ muốn chạy thủ công một lượt, dùng `scripts/codex-module-worker.mjs --once` với HUB_URL và HUB_WORKER_TOKEN. Thu hồi token trên trang admin khi không dùng nữa, và `unset HUB_WORKER_TOKEN` trên Mac. Không đưa token, API key hay file auth của Codex vào Git.

Mỗi lần dựng bài, CLI chạy trong thư mục tạm riêng, sandbox read-only, bỏ qua cấu hình/rules cá nhân, tắt shell, browser, apps, web search, code mode và multi-agent. Token Hub được loại khỏi môi trường tiến trình Codex. Đầu vào gửi qua stdin; kết quả JSON theo schema được xác thực lại trên server. File tạm được xóa sau khi xong; nếu máy tắt đột ngột có thể cần dọn thư mục `hub-module-*` trong thư mục tạm của hệ điều hành. Phiên CLI ephemeral, không ghi lịch sử hội thoại thông thường; cơ chế lưu giữ phía nhà cung cấp vẫn theo tài khoản sử dụng.

Mac offline: việc chờ. Mất kết nối/thoát giữa chừng: quyền nhận việc hết hạn sau 2 phút, việc được đưa lại vào hàng đợi và kết quả từ phiên cũ bị từ chối. Dựng quá 10 phút hoặc CLI lỗi: công việc báo lỗi; xem trạng thái và bấm **Thử lại** sau khi xử lý. Server restart không tự gọi lại OpenAI đang chạy; admin quyết định thử lại. API key và đăng nhập CLI thật cần cấu hình riêng sau triển khai; bộ test dùng provider/CLI giả để không phát sinh phí.

### Tab module và lựa chọn model

**Module khóa học** quản lý cả module hiện có, chỉnh sửa thủ công (khối thu gọn ở đầu trang), dựng bài AI, bản nháp chờ duyệt và kết nối Mac. Link cũ `admin.html#generate` chuyển về `#modules`. Đổi module trong danh sách không xóa nội dung form AI đang nhập.

Hai toggle **Codex CLI trên Mac** và **OpenAI API** loại trừ nhau: bật một cái tự tắt cái còn lại. Có thể tắt cả hai để chưa dùng AI; nút tạo nháp bị khóa. OpenAI chưa có API key vẫn cho xem/chọn model nhưng chưa cho gửi công việc.

Model gợi ý gồm GPT-6.1 Terra, GPT-6.2 Sol và GPT-6.2 Astra, kèm mô tả giúp chọn theo tài liệu. Đây là danh sách gợi ý, không phải xác nhận quyền sử dụng của tài khoản. Tham khảo [model Codex hiện hành](https://learn.chatgpt.com/docs/models?surface=cli) và [GPT-6.2 Sol API](https://developers.openai.com/api/docs/models/gpt-6.2-sol). OpenAI còn hiển thị model mặc định do server cấu hình nếu khác danh sách. Model đã chọn được lưu theo công việc, hiện trong lịch sử và giữ nguyên khi thử lại. API dùng model đó trong Responses; Codex nhận model đó qua `--model`. Lựa chọn **Mặc định trên Mac** giữ cách dùng `CODEX_MODULE_MODEL` hoặc mặc định của CLI.

**Cập nhật trình kết nối Mac sau khi nâng cấp Hub:** `git pull` trong repo đã checkout `main`, dừng chương trình cũ rồi chạy lại. Worker cũ vẫn nhận việc dùng model mặc định; công việc có chọn model cụ thể yêu cầu worker phiên bản 2 để tránh chạy nhầm model. Khi chuyển sang tính năng này, database tự thêm cột model, giữ nguyên module, bản nháp và dữ liệu tracking/XP trước đó.

### Bộ kết nối Mac tự chạy và điều khiển từ site

Sau khi tạo mã kết nối tại Quản trị → Module khóa học → Kết nối Mac, dùng repo đã cập nhật và chạy trên Mac:

```zsh
read -s 'HUB_WORKER_TOKEN?Dán mã kết nối rồi Enter: '; export HUB_WORKER_TOKEN
HUB_URL=https://your-hub.example node scripts/install-mac-worker.mjs
unset HUB_WORKER_TOKEN
```

Trình cài kiểm tra Codex đã đăng nhập rồi tạo LaunchAgent riêng cho tài khoản macOS hiện tại. Cấu hình và các script nằm trong `~/Library/Application Support/F.Learning Knowledge Hub`; cấu hình chứa mã Hub có quyền `600`, thư mục quyền `700`, plist không chứa mã. Chỉ đường dẫn Node được tham chiếu từ nơi cài Node sẵn có. Không sao chép `auth.json` của Codex hoặc gửi thông tin đăng nhập lên Hub. Agent tự chạy khi đăng nhập Mac và được launchd khởi động lại nếu tiến trình thoát; máy ngủ/tắt mạng sẽ hiện offline và tiếp tục khi máy hoạt động trở lại.

Trong **Kết nối Mac**, chủ kết nối có thể:

- **Làm mới:** yêu cầu Mac kiểm tra phiên bản CLI và trạng thái `codex login status`, rồi cập nhật kết quả trên site. Không gọi model hoặc tạo phí sinh bài. Trạng thái “đã đăng nhập” là kết quả kiểm tra cục bộ; quyền dùng từng model được kiểm tra khi dựng bài.
- **Kết nối lại:** yêu cầu bộ kết nối dừng và được launchd khởi động lại bằng cấu hình đã lưu. Nếu đang dựng bài, đợi công việc hoàn tất trước khi thực hiện. Lệnh chờ được lưu trong database và xác nhận bằng ID riêng, không bị mất khi tải lại trang.
- **Thu hồi:** hủy mã kết nối. Muốn ghép lại cần mã mới và chạy lại trình cài trên Mac. Nút Kết nối lại không tạo hay thay mã đăng nhập.

Hai thao tác đầu chỉ hỗ trợ agent mới (worker version 3). Nếu Mac offline, yêu cầu chờ đến khi Mac trở lại; site không thể đánh thức máy đang tắt hoặc đăng nhập ChatGPT thay người dùng. Nếu CLI hết đăng nhập, chạy `codex login` trên Mac rồi bấm Làm mới. Quyền truy cập model và hạn mức vẫn theo tài khoản Codex. Không có server HTTP mở cổng trên Mac và không nhận lệnh shell từ site; chỉ có hai thao tác cố định nêu trên.

Giao diện cập nhật trạng thái mỗi 5 giây khi đang xem kết nối hoặc chọn Codex, giữ nguyên model và nội dung form đang nhập. CLI tự kiểm tra đăng nhập định kỳ khoảng một phút. Agent mới vẫn nhận job từ server phiên bản cũ; điều khiển từ site có hiệu lực sau khi backend mới được triển khai.

Chờ công việc đang chạy hoàn tất trước khi cập nhật/cài lại agent. Trình cài từ chối dừng một job đang chạy hoặc khi chưa kiểm tra được trạng thái rảnh. Log nằm trong cùng thư mục riêng, không ghi mã kết nối hoặc đầu ra chứa thông tin đăng nhập. Để gỡ khỏi tài khoản macOS hiện tại:

```zsh
launchctl bootout "gui/$(id -u)/com.flearning.knowledgehub.codex"
rm "$HOME/Library/LaunchAgents/com.flearning.knowledgehub.codex.plist"
```

Sau đó thu hồi kết nối trên site; khi không dùng nữa có thể xóa thư mục cấu hình riêng. PDF qua CLI vẫn cần `pdftotext`, DOCX cần macOS `textutil`, TXT/Markdown không cần công cụ trích xuất bổ sung.
