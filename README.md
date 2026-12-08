# F.Learning Knowledge Hub · Pilot

Nơi học nội bộ của F.Learning Studio: hỏi Pip → học đúng phần cần → được ghi nhận. Bản pilot gồm 3 phần dưới một thanh tab:

| Trang | Ai thấy | Nội dung |
|---|---|---|
| **Knowledge Hub** (`public/hub.html`) | Mọi người | Hỏi Pip (tiếng Việt, gõ có dấu hay không dấu đều được), Làm việc với AI, Thư viện, Đường đua học tập |
| **Khóa học** (`public/course.html`) | Mọi người | Khóa Giao tiếp · Module 1: Xây dựng nền tảng nội tâm (3 tình huống, 8 bài thực hành, 2 phản tư) |
| **Báo cáo** (`public/report.html`) | Team Lead, L&D | Tổng hợp theo **ngày / tuần / tháng** từ dữ liệu học thật của từng người |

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

## Tài khoản: 2 luồng

- **Quản trị (L&D):** tạo sẵn qua `ADMIN_ACCOUNTS`, đăng nhập bằng email + mật khẩu ở "Đăng nhập quản trị". Danh sách được áp lại mỗi lần server khởi động: đổi mật khẩu trong biến là có hiệu lực, xóa một dòng là tài khoản đó mất quyền quản trị. Quản trị xem báo cáo mọi team, gán team cho học viên và duyệt tài liệu chia sẻ; không xuất hiện trong báo cáo hay bảng xếp hạng.
- **Học viên:** tự đăng ký trên giao diện Hub với **email + nickname + team** (thêm mã pilot nếu có đặt `PILOT_CODE`). Lần sau vào lại chỉ cần đúng email và nickname đó (không phân biệt hoa thường). L&D đổi team cho học viên trong tab Báo cáo → "L&D · Học viên" nếu chọn nhầm.
- Không có mật khẩu cho học viên: ai biết email và nickname của người khác thì vào được tài khoản đó. Chấp nhận được cho pilot nội bộ; nếu mở rộng nên chuyển sang link đăng nhập gửi qua email.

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
| `module_complete` — xong ≥ 70% hành động của module (10/13) | 30 | Server tự tạo, đồng thời đánh dấu đơn vị `comm-inner` trong Hub là xong |
| `share_validated` — tài liệu chia sẻ được L&D duyệt | 15 | Chỉ L&D tạo |
| `ask`, `ask_gap`, `more_read` | 0 | Chỉ tracking: câu hỏi cho Pip, câu Pip chưa có nội dung, đọc thêm |

**Thời gian học** được đo riêng: mỗi 30 giây trang gửi một "nhịp" nếu người học có tương tác (click, gõ, cuộn) trong 60 giây gần nhất. Iframe bị ẩn không tính. Phút học dùng cho **mục tiêu ngày** (5 / 10 / 15 phút), **chuỗi học** (ngày có ≥ 1 phút học hoặc có XP; cuối tuần không làm đứt chuỗi) và báo cáo.

Huy hiệu: Ngày học đầu tiên · Nhà thám hiểm AI (3 bài AI) · Xong module đầu tiên · Người kết nối kiến thức (bài tích hợp) · Chuỗi 7 ngày · Người đóng góp · Thói quen 30 ngày.

## Báo cáo

`GET /api/report?period=day|week|month&date=YYYY-MM-DD[&team=…]` (giờ Việt Nam, tuần bắt đầu từ thứ Hai):

1. Tóm tắt · 2. Mức độ tham gia (người có học, tổng phút, số người đạt mục tiêu ngày ≥ 1 / 3 / 12 ngày theo kỳ, biểu đồ phút theo ngày) · 3. Tiến độ Module 1 (tính dồn đến hết kỳ, thời gian trung bình để xong) · 4. 3 bài thực hành có tỉ lệ đúng ngay lần đầu thấp nhất · 5. Làm việc với AI · 6. Câu hỏi Pip chưa trả lời được · 7. Gợi ý hành động (tự sinh từ dữ liệu) · 8. Bảng thành viên (không xếp hạng, không XP).

## Deploy (Railway)

Service Node từ repo này, có **volume gắn vào `/data`** và `DATA_DIR=/data`. Chạy 1 replica (SQLite + giới hạn nhịp trong bộ nhớ). Health check: `/api/health`.

Lệnh khởi động đặt bằng biến `RAILPACK_START_CMD=node --no-warnings server.js` (chạy thẳng Node, không qua `npm`). Mỗi lần deploy Railway dừng bản cũ bằng SIGTERM; server bắt tín hiệu này, đóng SQLite rồi thoát mã 0. Nếu chạy qua `npm`, bản cũ bị báo "Crashed" và trạng thái commit trên GitHub chuyển sang "Deployment failed" dù bản mới vẫn chạy tốt.

## Chưa có trong pilot

- Email báo cáo tự động sáng thứ Hai (cần SMTP): hiện Team Lead mở tab Báo cáo.
- Màn hình L&D đăng bài AI hằng tuần: các bài AI vẫn là nội dung mẫu trong `hub.html`.
- Pip dùng so khớp từ khóa/ý định (không phải LLM); nội dung các khóa khác ngoài Module 1 chưa được tải lên.
- Học viên quên nickname: tạm thời L&D tra trong bảng "L&D · Học viên" (cột Nickname).
