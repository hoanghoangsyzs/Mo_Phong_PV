# Hệ thống mô phỏng phỏng vấn giọng nói

Phỏng vấn hai chiều: AI đọc câu hỏi (TTS) → ứng viên trả lời (STT/micro) → nhận xét ngắn bằng giọng nói → báo cáo chi tiết cuối buổi.

## Cấu trúc

- `backend/` — FastAPI + SQLAlchemy (SQLite local; MySQL qua `DATABASE_URL` khi deploy)
- `frontend/` — React + Vite, Web Speech API (TTS/STT), fallback nhập text

## Chạy nhanh

```bash
start-all.bat
```

Hoặc chạy riêng từng phần:

```bash
start-backend.bat
start-frontend.bat
```

## Chạy backend thủ công

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Chạy frontend thủ công

```bash
cd frontend
npm install
npm run dev
```

Mở http://localhost:5173 hoặc http://127.0.0.1:5173. Frontend proxy `/api` sang backend `http://127.0.0.1:8000`.

## Triển khai online

GitHub Pages có thể host frontend; backend FastAPI và cơ sở dữ liệu MySQL cần chạy trên các dịch vụ riêng. Xem [TRIEN_KHAI_DOMAIN.md](TRIEN_KHAI_DOMAIN.md) để cấu hình biến môi trường, CORS, GitHub Pages và domain.

**Lưu ý:** Micro và STT/TTS hoạt động tốt nhất trên **Chrome/Edge**, trang **HTTPS** hoặc `localhost`.

## Luồng nghiệp vụ

1. AI avatar + TTS câu hỏi
2. Chờ trả lời → ghi âm → STT → xác nhận transcript
3. Chấm điểm + TTS nhận xét ngắn (1–3 câu)
4. Hết câu → báo cáo tổng hợp + TTS tổng kết
5. Xuất JSON / CSV / HTML

## API chính

- `POST /api/sessions` — tạo phiên
- `GET /api/sessions` — danh sách phiên cho dashboard
- `GET /api/statistics` — thống kê overview dashboard
- `GET /api/questions` — ngân hàng câu hỏi theo vị trí
- `GET|PUT /api/profile` — xem và lưu hồ sơ luyện tập của tài khoản
- `GET|POST|PUT|DELETE /api/job-descriptions` — quản lý mô tả công việc của tài khoản
- `GET|POST|PUT|DELETE /api/prepared-answers` — quản lý câu trả lời đã chuẩn bị
- `GET /api/sessions/{id}/questions/{index}` — câu hỏi
- `POST /api/sessions/{id}/answers/evaluate` — lưu transcript + chấm điểm
- `POST /api/sessions/{id}/finalize` — báo cáo cuối
- `GET /api/sessions/{id}/export?format=json|csv|html` — xuất báo cáo

Database: `backend/interview.db`

## Ghi chú môi trường

Nếu chạy trong Codex sandbox có thể gặp lỗi `Access is denied` khi thực thi Python tùy ý do chính sách sandbox. Trên máy Windows của bạn, hãy chạy trực tiếp `start-backend.bat` hoặc lệnh backend trong terminal thường.

## Đăng nhập và phân quyền

- Hỗ trợ đăng ký / đăng nhập bằng email và mật khẩu.
- Tài khoản đăng ký thông thường có quyền `user`.
- Admin đầu tiên được khởi tạo bằng `ADMIN_BOOTSTRAP_TOKEN` dùng một lần; sau khi tạo tài khoản admin, gỡ biến này khỏi môi trường.
- Các tài khoản tiếp theo có quyền `user`.
- `user` chỉ xem được phiên phỏng vấn của mình.
- `admin` xem được thống kê toàn hệ thống và danh sách người dùng trong trang Account.

## Cấu hình đăng nhập Google

1. Tạo OAuth Client ID trong Google Cloud Console, loại Web application.
2. Thêm origin local: `http://localhost:5173` và `http://127.0.0.1:5173`.
3. Tạo file `backend/.env` từ `backend/.env.example` và điền `GOOGLE_CLIENT_ID`.
4. Tạo file `frontend/.env` từ `frontend/.env.example` và điền `VITE_GOOGLE_CLIENT_ID`.
5. Khởi động lại backend và frontend.

## Cấu hình Gemini AI

Backend vẫn chấm điểm bằng thuật toán rule-based để hệ thống chạy ổn định khi chưa có API key. Nếu cấu hình `GEMINI_API_KEY`, hệ thống sẽ gọi Gemini để viết nhận xét câu trả lời, tóm tắt nội dung và lời kết báo cáo tự nhiên hơn.

1. Tạo API key trong Google AI Studio.
2. Tạo hoặc cập nhật file `backend/.env`:

```env
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_SECONDS=45
GEMINI_QUESTION_TIMEOUT_SECONDS=20
```

3. Khởi động lại backend.
4. Kiểm tra `GET /api/health`; nếu cấu hình đúng, response có `"gemini_enabled": true`.

Khi Gemini không khả dụng hoặc quá thời gian giới hạn, phiên vẫn bắt đầu bằng ngân hàng câu hỏi mẫu; giao diện sẽ ghi rõ nguồn câu hỏi. Mốc 20 giây chỉ áp dụng cho bước tạo câu hỏi để người dùng không phải chờ quá lâu.

## Hồ sơ, mô tả công việc và câu trả lời đã chuẩn bị

Các trang Hồ sơ ứng viên, Mô tả công việc và Câu trả lời đã chuẩn bị lưu dữ liệu theo tài khoản trong database backend. User chỉ truy cập được dữ liệu của chính mình.

### Đánh giá CV bằng Gemini

Trong trang Hồ sơ ứng viên, tải CV dạng PDF, DOCX hoặc TXT (tối đa 10 MB), nhập vị trí mục tiêu và có thể dán mô tả công việc để Gemini đối chiếu. Kết quả gồm điểm phù hợp tham khảo, bằng chứng theo tiêu chí, điểm mạnh, khoảng trống, gợi ý chỉnh sửa và câu hỏi phỏng vấn nên chuẩn bị. PDF scan/ảnh chưa có OCR; hãy OCR trước hoặc tải bản DOCX/TXT có thể chọn văn bản.

Endpoint `POST /api/cv/evaluate` yêu cầu đăng nhập. Backend trích xuất văn bản tạm thời, gửi nội dung tới Gemini và không lưu file hay văn bản CV vào database hoặc hồ sơ. Hãy chỉ tải CV mà bạn có quyền xử lý và cân nhắc bỏ thông tin cá nhân không cần thiết. Điểm số là gợi ý hỗ trợ cải thiện hồ sơ, không phải quyết định tuyển dụng.

## Chấm điểm và quyền riêng tư

Điểm phỏng vấn là ước lượng để luyện tập, tính từ transcript theo trọng tâm (28%), mạch lạc (22%), trôi chảy (20%), từ khóa (15%), STAR (10%) và diễn đạt (5%). Gemini hỗ trợ viết nhận xét và tóm tắt, không quyết định điểm phỏng vấn. Đánh giá CV gửi văn bản CV tới Gemini nhưng không lưu file hay văn bản CV trong ứng dụng. Ứng dụng không phân tích cảm xúc hoặc danh tính qua camera, không lưu file âm thanh/video. Transcript được lưu trong database và có thể được gửi tới Gemini để tạo phản hồi; nhận dạng giọng nói được cung cấp bởi trình duyệt; nếu bật ElevenLabs, văn bản cần đọc được gửi tới dịch vụ đó để tạo âm thanh.


## Cập nhật ổn định phiên phỏng vấn (13/11/2026)

- Chỉ hoàn tất khi mọi câu hỏi có câu trả lời hợp lệ; không nhận transcript chỉ có khoảng trắng và thời lượng không hợp lệ.
- Tổng kết lặp trả báo cáo đã lưu; thời điểm kết thúc được chốt trước khi tạo báo cáo. API phiên trả timestamp có UTC offset.
- Rubric `transcript-heuristic-v2` khớp từ/cụm từ có ranh giới, không đếm từ đệm nằm trong từ tiếng Việt khác, giảm điểm liệt kê từ khóa và lặp câu. Rubric vẫn là heuristic, chưa thay thế việc chấm tính đúng/sai chuyên môn.
- Thời lượng được chốt lúc dừng thu; STT tự kết thúc chuyển sang kiểm tra transcript; ngắt/phát lại TTS giải phóng lượt phát cũ.
- Có nút nhập text ngay khi đến lượt trả lời, nút luyện phiên mới và menu chọn trang trên mobile.
- `GET /api/sessions/{id}/progress` trả tiến độ có kiểm tra quyền. Tải lại trang trong cùng tab sẽ khôi phục phiên từ sessionStorage theo tài khoản; có thể mở phiên active trong lịch sử để tiếp tục ở tab khác. Nội dung chưa gửi chưa được lưu; khôi phục bắt đầu từ câu đầu tiên chưa gửi thành công.
- Bản sửa áp dụng cho các phiên tiếp theo, không tự tính lại điểm hoặc sửa báo cáo lịch sử.

Kiểm thử frontend (không cần dịch vụ AI/micro thật): `cd frontend` rồi `npm test`.
Kiểm thử backend: `cd backend` rồi `.venv\Scripts\python.exe -B -m unittest discover -s tests -v`.
Kiểm thử backend dùng SQLite trong bộ nhớ; hãy để GEMINI_API_KEY và GEMINI_MODEL rỗng trong môi trường test để không gọi dịch vụ thật.

+
+## Ba chức năng mới (14/11/2026)
+
+### CV + JD → phỏng vấn
+
+Trong **Resumes**, chọn CV rồi dùng **Trích kỹ năng và dự án từ CV đã chọn**. Kiểm tra/sửa từng dòng, đánh dấu xác nhận và lưu. Có thể nhập thủ công khi không có Gemini. Tệp CV gốc và bản nháp chưa duyệt không được lưu; chỉ nội dung người dùng duyệt được lưu theo tài khoản.
+
+Trong **Mock Interview**, chọn JD đã lưu và bật **Dùng kỹ năng và dự án từ CV tôi đã duyệt**. Giao diện hiển thị từ khóa trùng hồ sơ và yêu cầu nên xác minh thêm. Chọn AI để sinh câu hỏi dựa trên dự án/khoảng trống JD, hoặc ngân hàng để ưu tiên câu đã có. Việc chưa thấy một từ khóa không chứng minh ứng viên thiếu năng lực. Phiên lưu bản chụp ngữ cảnh và câu hỏi, nên sửa CV/JD sau đó không đổi phiên cũ.
+
+### Bài luyện và tiến bộ
+
+Khi hoàn tất một phiên mới, hệ thống giao tối đa ba bài luyện từ những câu có điểm thấp nhất. Vào **Luyện tập & tiến bộ**, chọn bài, đọc hướng dẫn/đáp án tham chiếu, trả lời và nộp. Bài được đánh dấu đạt mục tiêu khi một lượt luyện đạt điểm đích; lịch sử vẫn giữ mọi lượt nộp.
+
+Điểm mốc được tính lại từ transcript theo chế độ văn bản, dùng cùng câu hỏi và rubric với bài luyện. Chỉ ghép nhóm tiến bộ khi câu hỏi, phiên bản, rubric, độ khó, vị trí và trình độ tương đương. Không dùng trung bình các phiên ngẫu nhiên làm bằng chứng cải thiện. Điểm vẫn là heuristic tham khảo; đáp án tham chiếu hướng dẫn tự học và góp ý AI, không phải bộ chấm ngữ nghĩa.
+
+### Ngân hàng câu hỏi cho admin
+
+Tài khoản **admin** có menu **Quản trị câu hỏi**. Có thể thêm/sửa vị trí, trình độ, nhóm, nội dung, từ khóa, kỹ năng, độ khó, gợi ý, đáp án và rubric. Trọng số rubric phải có tổng 100%; bỏ chọn trạng thái hoạt động để ngừng dùng cho phiên mới. Backend kiểm tra quyền admin và phiên bản để tránh ghi đè thay đổi của người khác. User thường không có quyền sửa.
+
+Ngân hàng mẫu cũ được nạp vào database một lần, không tự phục hồi câu đã ngừng dùng. Phiên và bài luyện giữ bản chụp câu hỏi/rubric đã sử dụng.
+
+### Dữ liệu và kiểm thử
+
+Backend tự tạo thêm các bảng mới bằng cơ chế create_all hiện có; với MySQL, hai cột questions_json và final_report_json được mở rộng sang LONGTEXT để chứa bản chụp câu hỏi/rubric/đáp án; không xóa bảng/dữ liệu cũ và không cần cài thêm dependency. Nên sao lưu database trước khi triển khai backend. Các báo cáo lịch sử không tự được tính lại hoặc tạo lộ trình hồi tố.
+
+Kiểm thử: `cd backend` → `.venv\Scripts\python.exe -B -m unittest discover -s tests -v`; `cd frontend` → `npm test`, `npm run build`.
+Các bài kiểm thử dùng dữ liệu giả và tắt gọi AI thật. Backend/frontend phải được triển khai cùng phiên bản để dùng các endpoint mới trên website online.
+