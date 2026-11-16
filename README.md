# Hệ thống mô phỏng phỏng vấn giọng nói

Ứng dụng web hỗ trợ luyện phỏng vấn: tạo câu hỏi theo vị trí và trình độ, nghe câu hỏi bằng giọng nói, trả lời qua micro hoặc nhập văn bản, nhận phản hồi và xem báo cáo cuối phiên. Hệ thống kết nối thông tin CV đã duyệt với mô tả công việc (JD), giao bài luyện sau phỏng vấn và cho phép quản trị ngân hàng câu hỏi.

- **Website:** [Mô phỏng phỏng vấn](https://hoanghoangsyzs.github.io/Mo_Phong_PV/)
- **Mã nguồn:** [hoanghoangsyzs/Mo_Phong_PV](https://github.com/hoanghoangsyzs/Mo_Phong_PV)
- **Backend triển khai:** <https://mo-phong-pv.onrender.com>
- **Báo cáo đồ án:** [Xem PDF](docs/BAO_CAO_DO_AN_AI.pdf) · [Mã LaTeX và hướng dẫn](docs/README.md)

> Điểm số phục vụ luyện tập và tham khảo. Điểm phỏng vấn được tính bằng thuật toán dựa trên transcript; Gemini hỗ trợ tạo câu hỏi và phản hồi, không quyết định điểm phỏng vấn.

## Mục lục

- [Chức năng](#chức-năng)
- [Công nghệ và cấu trúc](#công-nghệ-và-cấu-trúc)
- [Cài đặt và chạy local](#cài-đặt-và-chạy-local)
- [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Hướng dẫn sử dụng](#hướng-dẫn-sử-dụng)
- [Cơ chế chấm điểm](#cơ-chế-chấm-điểm)
- [API chính](#api-chính)
- [Kiểm thử](#kiểm-thử)
- [Triển khai](#triển-khai)
- [Dữ liệu và giới hạn](#dữ-liệu-và-giới-hạn)

## Chức năng

### Tài khoản và dữ liệu cá nhân

- Đăng ký, đăng nhập bằng email/mật khẩu; hỗ trợ đăng nhập Google khi cấu hình OAuth.
- Phân quyền `user` và `admin`; người dùng chỉ truy cập dữ liệu cá nhân và phiên của mình.
- Quản lý hồ sơ ứng viên, JD và câu trả lời đã chuẩn bị.
- Xem lịch sử, thống kê và báo cáo; admin xem thêm danh sách người dùng và thống kê toàn hệ thống.

### Phỏng vấn bằng giọng nói hoặc văn bản

- Chọn vị trí, trình độ, độ khó và nguồn câu hỏi: Gemini hoặc ngân hàng câu hỏi.
- Phát câu hỏi/nhận xét bằng TTS; nhận dạng lời nói bằng Web Speech API hoặc nhập văn bản trực tiếp.
- Cho phép kiểm tra, chỉnh transcript trước khi gửi; thời lượng trả lời dừng tính khi kết thúc thu, không cộng thời gian sửa transcript.
- Chấm từng câu, tổng kết phiên và xuất báo cáo JSON, CSV hoặc HTML.
- Chỉ hoàn tất khi đã trả lời đủ; từ chối câu trả lời chỉ có khoảng trắng. Gọi tổng kết lại trả báo cáo đã lưu và giữ thời điểm kết thúc.
- Luyện phiên mới hoặc tiếp tục phiên đang diễn ra. Tải lại trong cùng tab khôi phục phiên theo tài khoản bằng `sessionStorage`; có thể mở phiên đang diễn ra từ lịch sử. Phần trả lời chưa gửi chưa được lưu.
- Có menu chọn trang trên thiết bị di động.

### Kết nối CV + JD với phiên phỏng vấn

- Tải CV PDF, DOCX hoặc TXT, tối đa **10 MB**. Đánh giá CV bằng Gemini để nhận góp ý theo vị trí và JD.
- Trích kỹ năng/dự án để người dùng kiểm tra, sửa và xác nhận trước khi lưu. Khi không có Gemini, có thể dùng trích xuất cục bộ hoặc nhập thủ công.
- Chọn JD đã lưu và dùng thông tin CV đã duyệt để xem các từ khóa trùng khớp, yêu cầu cần xác minh thêm và tạo ngữ cảnh phỏng vấn.
- Chế độ AI tạo câu hỏi theo ngữ cảnh; chế độ ngân hàng ưu tiên những câu đã có liên quan đến ngữ cảnh.
- Lưu bản chụp ngữ cảnh và câu hỏi của phiên; chỉnh CV, JD hoặc ngân hàng sau đó không thay đổi phiên cũ.

### Bài luyện và theo dõi tiến bộ

- Sau khi hoàn tất phiên mới, tạo tối đa **ba bài luyện** từ các câu có điểm thấp nhất.
- Cung cấp hướng dẫn và đáp án tham chiếu; lưu các lượt nộp và đánh dấu đạt khi người dùng đạt điểm mục tiêu.
- Tính lại điểm mốc theo chế độ văn bản để so sánh với lượt luyện cùng chế độ.
- Chỉ nhóm tiến bộ khi câu hỏi, phiên bản, rubric, độ khó, vị trí và trình độ tương đương; không dùng trung bình các phiên ngẫu nhiên để kết luận cải thiện.

### Quản trị ngân hàng câu hỏi

- Admin thêm/sửa nội dung, vị trí, trình độ, nhóm, kỹ năng, từ khóa, độ khó, gợi ý, đáp án tham chiếu và rubric.
- Trọng số rubric phải có tổng **100%**; có thể ngừng sử dụng câu hỏi cho phiên mới bằng cách tắt trạng thái hoạt động.
- Kiểm tra phiên bản khi cập nhật để tránh ghi đè thay đổi của người khác.
- Ngân hàng mẫu được nạp vào database một lần; câu đã ngừng dùng không tự được kích hoạt lại.
- Phiên phỏng vấn và bài luyện giữ bản chụp câu hỏi/rubric đã sử dụng.

## Công nghệ và cấu trúc

- **Frontend:** React 19, TypeScript 5.7, Vite 6, Web Speech API.
- **Backend:** Python, FastAPI, Pydantic, SQLAlchemy, Uvicorn.
- **Database:** SQLite khi chạy local; hỗ trợ MySQL qua PyMySQL.
- **Dịch vụ tùy chọn:** Gemini (câu hỏi, phản hồi, xử lý CV), ElevenLabs (TTS), Google OAuth.
- **Triển khai:** GitHub Pages cho frontend; Render cho backend; MySQL trên dịch vụ database riêng.

```text
Mo_Phong_PV/
├── backend/
│   ├── app/
│   │   ├── main.py               # API, phiên phỏng vấn, CV, báo cáo
│   │   ├── auth.py               # Xác thực và phân quyền
│   │   ├── database.py           # Kết nối database, nạp .env
│   │   ├── models.py             # Mô hình dữ liệu
│   │   ├── schemas.py            # Kiểm tra dữ liệu API
│   │   ├── feature_routes.py     # CV + JD, bài luyện, quản trị câu hỏi
│   │   ├── feature_schemas.py
│   │   └── services/             # Gemini, chấm điểm, CV, rubric, bài luyện
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Giao diện và luồng ứng dụng
│   │   ├── api/                 # Gọi backend
│   │   ├── components/          # Các trang và thành phần giao diện
│   │   └── hooks/useSpeech.ts   # Điều phối STT/TTS
│   ├── tests/
│   ├── package.json
│   └── .env.example
├── .github/workflows/deploy-pages.yml
├── start-all.bat
├── start-backend.bat
├── start-frontend.bat
├── HUONG_DAN_RUN.md
└── TRIEN_KHAI_DOMAIN.md
```

Frontend gọi REST API của backend; backend quản lý xác thực, dữ liệu và chấm điểm, đồng thời gọi dịch vụ AI khi được cấu hình. Nhận dạng giọng nói chạy qua trình duyệt; ElevenLabs được gọi từ backend để giữ API key phía máy chủ.

## Cài đặt và chạy local

### Yêu cầu

- Python **3.10 trở lên**.
- Node.js **20 trở lên**, npm.
- Chrome hoặc Edge để thử nhận dạng giọng nói; cho phép quyền micro. Chức năng micro yêu cầu HTTPS hoặc `localhost`.

### 1. Lấy mã nguồn

```powershell
git clone https://github.com/hoanghoangsyzs/Mo_Phong_PV.git
cd Mo_Phong_PV
```

### 2. Cài và chạy backend

Chạy tại thư mục gốc của repository:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Không cần kích hoạt virtual environment nếu gọi trực tiếp Python như trên. Mặc định backend dùng SQLite và tạo `backend/interview.db` khi chạy từ thư mục `backend`. Không cần khóa AI để luyện bằng ngân hàng câu hỏi và chấm điểm cơ bản.

- API: <http://127.0.0.1:8000/api/health>
- Tài liệu API tương tác: <http://127.0.0.1:8000/docs>

### 3. Cài và chạy frontend

Mở terminal khác tại thư mục gốc repository:

```powershell
cd frontend
npm ci
npm run dev
```

Mở <http://localhost:5173>. Khi chạy local, Vite chuyển tiếp `/api` sang `http://127.0.0.1:8000`; hãy để `VITE_API_BASE_URL` chưa được đặt để dùng proxy này.

Sau khi cài xong môi trường, trên Windows có thể dùng `start-all.bat` để mở cả hai phần, hoặc `start-backend.bat` và `start-frontend.bat` để chạy riêng.

## Cấu hình môi trường

Backend đọc `backend/.env`; biến do dịch vụ hosting cung cấp được ưu tiên. Frontend đọc các biến `VITE_*` khi khởi động Vite hoặc build. **Không commit `.env`, API key, mật khẩu database hay token thật.** Biến `VITE_*` được đưa vào mã frontend nên không dùng để chứa bí mật.

### Backend

Có thể tham khảo `backend/.env.example` và `backend/.env.production.example`. Khi sao chép file mẫu, hãy thay giá trị mẫu hoặc để trống dịch vụ chưa sử dụng.

- `APP_ENV`: đặt `production` khi triển khai.
- `APP_SECRET_KEY`: khóa ký token; ở production bắt buộc dùng giá trị ngẫu nhiên ít nhất 32 ký tự.
- `AUTH_TOKEN_TTL_SECONDS`: thời hạn token, mặc định `86400` giây.
- `DATABASE_URL`: bỏ trống cấu hình này bằng cách **không khai báo biến** để dùng SQLite mặc định; MySQL dùng dạng `mysql+pymysql://USER:PASSWORD@HOST:3306/DATABASE?charset=utf8mb4`.
- `CORS_ORIGINS`: danh sách origin frontend, phân tách bằng dấu phẩy. Với website hiện tại: `https://hoanghoangsyzs.github.io`, không kèm đường dẫn `/Mo_Phong_PV/`.
- `ADMIN_BOOTSTRAP_TOKEN`: mã tùy chọn để tạo admin đầu tiên một lần; gỡ khỏi môi trường sau khi tạo admin.
- `GOOGLE_CLIENT_ID`: OAuth Client ID nếu dùng đăng nhập Google.
- `GEMINI_API_KEY`, `GEMINI_MODEL`: bật Gemini; đặt model mà API key của bạn được phép sử dụng. Giá trị mặc định trong mã/file mẫu là `gemini-3.5-flash-lite`.
- `GEMINI_TIMEOUT_SECONDS`: thời gian chờ Gemini thông thường, mặc định `45` giây.
- `GEMINI_QUESTION_TIMEOUT_SECONDS`: thời gian chờ tạo câu hỏi, mặc định `20` giây.
- `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`: TTS tùy chọn; model mặc định `eleven_flash_v2_5`.

`GET /api/health` trả `gemini_enabled` để cho biết đã có cấu hình Gemini; giá trị `true` **không chứng minh** API key/model gọi dịch vụ thành công. Cần kiểm tra một thao tác AI thực tế.

Khi Gemini không khả dụng hoặc quá thời gian tạo câu hỏi, hệ thống dùng ngân hàng câu hỏi và hiển thị nguồn câu hỏi. Nhận xét có phương án cục bộ; riêng đánh giá CV bằng Gemini cần dịch vụ AI khả dụng. TTS có phương án giọng đọc của trình duyệt khi không dùng được ElevenLabs.

### Frontend và Google OAuth

- `VITE_API_BASE_URL`: URL backend kết thúc bằng `/api`, ví dụ `https://mo-phong-pv.onrender.com/api`; để chưa khai báo khi chạy local bằng proxy.
- `VITE_GOOGLE_CLIENT_ID`: cùng Client ID với backend; để trống nếu không dùng Google.
- `VITE_BASE_PATH`: tùy chọn đường dẫn build. Workflow GitHub Pages tự suy ra `/Mo_Phong_PV/` từ tên repository nếu chưa đặt.

Để bật đăng nhập Google, tạo OAuth Client loại Web application và thêm đúng JavaScript origins, chẳng hạn `http://localhost:5173`, `http://127.0.0.1:5173`, `https://hoanghoangsyzs.github.io`. Cập nhật cả backend và frontend rồi khởi động lại/build lại.

## Hướng dẫn sử dụng

1. **Đăng ký/đăng nhập.** Cập nhật hồ sơ, lưu JD và câu trả lời chuẩn bị nếu cần.
2. **Chuẩn bị CV.** Trong `Resumes`, có thể đánh giá CV hoặc trích kỹ năng/dự án. Kiểm tra từng thông tin, sửa và xác nhận lưu để dùng cho phỏng vấn.
3. **Tạo phiên.** Trong `Mock Interview`, chọn vị trí, trình độ, độ khó, nguồn câu hỏi và JD. Bật dùng thông tin CV đã duyệt nếu muốn cá nhân hóa.
4. **Trả lời.** Nghe câu hỏi, dùng micro hoặc nhập văn bản; kiểm tra transcript trước khi nộp và xem phản hồi từng câu.
5. **Xem kết quả.** Trả lời đủ câu để hoàn tất, xem báo cáo và xuất JSON/CSV/HTML. Có thể luyện phiên mới hoặc xem lại lịch sử.
6. **Luyện điểm yếu.** Vào `Luyện tập & tiến bộ`, chọn bài được giao, đọc gợi ý, nộp câu trả lời và theo dõi các lượt luyện tương đương.
7. **Quản trị.** Tài khoản admin mở `Quản trị câu hỏi` để quản lý ngân hàng và rubric. Tài khoản user không được phép chỉnh sửa ngân hàng.

## Cơ chế chấm điểm

Rubric mặc định `transcript-heuristic-v2` gồm:

- Đúng trọng tâm: **28%**.
- Mạch lạc: **22%**.
- Trôi chảy: **20%**.
- Từ khóa: **15%**.
- Cấu trúc STAR: **10%**.
- Diễn đạt: **5%**.

Admin có thể cấu hình trọng số theo câu hỏi; tổng trọng số phải bằng 100%. Thuật toán khớp từ/cụm từ có ranh giới và hạn chế điểm khi liệt kê từ khóa hoặc lặp nội dung. Đây vẫn là heuristic, chưa xác minh đầy đủ tính đúng/sai chuyên môn hay mức độ tương đương ngữ nghĩa với đáp án mẫu.

Đáp án tham chiếu phục vụ tự học và phản hồi AI. Tiêu chí “diễn đạt” được suy ra từ transcript, không phải phân tích cảm xúc qua khuôn mặt. Điểm mốc và lượt luyện dùng cùng chế độ văn bản để hạn chế chênh lệch do thời lượng nói.

## API chính

Ngoại trừ các endpoint công khai như health, đăng ký/đăng nhập, các API nghiệp vụ yêu cầu token theo `Authorization: Bearer <access_token>`. Chi tiết schema và tham số xem tại `/docs` của backend.

- `GET /api/health`: trạng thái ứng dụng và cấu hình AI.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/me`: tài khoản.
- `GET|PUT /api/profile`: hồ sơ cá nhân.
- `GET|POST /api/job-descriptions`, `PUT|DELETE /api/job-descriptions/{item_id}`: quản lý JD.
- `GET|POST /api/prepared-answers`, `PUT|DELETE /api/prepared-answers/{item_id}`: câu trả lời đã chuẩn bị.
- `POST /api/cv/evaluate`, `POST /api/cv/prepare`: đánh giá CV và chuẩn bị thông tin để duyệt.
- `GET|PUT|DELETE /api/candidate-context`: thông tin CV đã duyệt.
- `GET /api/interview-context`: xem trước ngữ cảnh CV + JD.
- `GET /api/positions`, `GET /api/questions`: vị trí và ngân hàng câu hỏi.
- `GET|POST /api/sessions`: danh sách hoặc tạo phiên.
- `GET /api/sessions/{session_id}`, `GET /api/sessions/{session_id}/progress`: phiên và tiến độ.
- `GET /api/sessions/{session_id}/questions/{index}`: lấy câu hỏi.
- `POST /api/sessions/{session_id}/answers/evaluate`: nộp và chấm câu trả lời.
- `POST /api/sessions/{session_id}/finalize`: hoàn tất và lưu báo cáo.
- `GET /api/sessions/{session_id}/report`, `GET /api/sessions/{session_id}/export?format=json|csv|html`: xem/xuất báo cáo.
- `GET /api/statistics`: thống kê theo quyền truy cập.
- `POST /api/tts`: tạo giọng đọc qua dịch vụ TTS.
- `GET /api/learning/tasks`, `GET /api/learning/progress`, `POST /api/learning/tasks/{task_id}/attempts`: bài luyện và tiến bộ.
- `GET|POST /api/admin/questions`, `PUT /api/admin/questions/{question_id}`, `GET /api/admin/users`: quản trị, yêu cầu quyền admin.

## Kiểm thử

Backend, chạy từ thư mục `backend`:

```powershell
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v
```

Bộ kiểm thử dùng SQLite trong bộ nhớ và vô hiệu hóa/mock lời gọi Gemini để kiểm tra logic mà không cần API key thật. Các trường hợp gồm quyền truy cập, transcript rỗng, hoàn tất phiên, thời điểm kết thúc, chấm điểm, ngữ cảnh CV + JD, bài luyện và quản trị câu hỏi.

Frontend, chạy từ thư mục `frontend`:

```powershell
npm test
npm run build
```

`npm test` kiểm tra các luồng hồi quy bằng Node test runner; `npm run build` kiểm tra TypeScript và build Vite. Các kiểm thử tự động này không xác nhận chất lượng AI, thiết bị micro, dịch vụ STT/TTS thật hoặc triển khai MySQL thực tế. Cần kiểm tra thủ công các phần đó trên môi trường sử dụng.

## Triển khai

### Frontend: GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` dùng Node.js 20, cài bằng `npm ci`, build và triển khai khi có thay đổi trong `frontend/**` hoặc chính workflow trên nhánh `main`; cũng có thể chạy thủ công bằng `workflow_dispatch`.

Trong GitHub repository, cấu hình Actions variables:

- `VITE_API_BASE_URL=https://mo-phong-pv.onrender.com/api` — bắt buộc với workflow hiện tại.
- `VITE_GOOGLE_CLIENT_ID` — nếu bật Google OAuth.
- `VITE_BASE_PATH` — chỉ cần khi muốn ghi đè đường dẫn mặc định theo repository.

Chọn nguồn GitHub Pages là **GitHub Actions**. Sửa riêng README không kích hoạt workflow frontend theo bộ lọc đường dẫn hiện tại.

### Backend: Render

- Root Directory: `backend`.
- Build Command: `pip install -r requirements.txt`.
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Cấu hình `APP_ENV=production`, `APP_SECRET_KEY`, `DATABASE_URL`, `CORS_ORIGINS` và các dịch vụ tùy chọn như phần môi trường.
- Dùng database có lưu trữ bền vững. SQLite trên filesystem tạm của dịch vụ hosting có thể mất dữ liệu khi triển khai lại.

Ba chức năng CV + JD, bài luyện và quản trị câu hỏi **không yêu cầu thêm biến môi trường riêng**. Frontend và backend cần triển khai phiên bản tương thích để sử dụng các API mới.

Backend tạo bảng còn thiếu khi khởi động bằng `create_all` và thực hiện một số cập nhật cột hiện có. Với MySQL, các cột JSON lớn của phiên được mở rộng sang `LONGTEXT`. Đây chưa phải hệ thống migration có phiên bản đầy đủ; cần sao lưu database trước khi nâng cấp. Báo cáo cũ không tự tính lại điểm hoặc tạo bài luyện hồi tố.

Xem thêm [hướng dẫn chạy](HUONG_DAN_RUN.md) và [hướng dẫn triển khai/domain](TRIEN_KHAI_DOMAIN.md).

## Dữ liệu và giới hạn

- Không lưu tệp CV gốc hoặc văn bản CV thô vào database. Thông tin kỹ năng/dự án chỉ được lưu cho chức năng liên kết sau khi người dùng duyệt; có thể xóa qua phần ngữ cảnh ứng viên.
- Khi đánh giá CV bằng Gemini, nội dung trích xuất được gửi tới dịch vụ này. Chỉ tải tài liệu bạn được phép xử lý và cân nhắc loại bỏ thông tin cá nhân không cần thiết.
- Transcript và kết quả phỏng vấn được lưu trong database; transcript có thể được gửi tới Gemini để tạo phản hồi. Web Speech API có thể dùng dịch vụ nhận dạng của nhà cung cấp trình duyệt; ElevenLabs nhận văn bản cần đọc khi được bật.
- Camera dùng để xem trước; ứng dụng không lưu file âm thanh/video và không phân tích khuôn mặt hay cảm xúc từ camera.
- PDF dạng scan/ảnh chưa có OCR. Cần OCR trước hoặc dùng DOCX/TXT có văn bản đọc được.
- Micro/STT phụ thuộc trình duyệt, quyền thiết bị và kết nối tới dịch vụ nhận dạng. Nếu không nhận được giọng nói, có thể nhập câu trả lời bằng văn bản.
- Đối chiếu CV + JD dựa một phần vào từ khóa; không tìm thấy kỹ năng trong CV không chứng minh ứng viên thiếu năng lực đó.
- Chất lượng phản hồi AI phụ thuộc dữ liệu đầu vào, model và dịch vụ. Hệ thống chưa phải công cụ đánh giá tuyển dụng đã được kiểm định; cần tiếp tục đánh giá độ chính xác ngữ nghĩa, bảo mật và hiệu năng trước khi mở rộng sử dụng.
