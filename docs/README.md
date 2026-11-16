# Báo cáo đồ án

Báo cáo **Hệ thống mô phỏng phỏng vấn xin việc bằng AI** được đối chiếu mã nguồn ngày 16/11/2026.

- [Đọc hoặc tải báo cáo PDF](BAO_CAO_DO_AN_AI.pdf).
- [Mã nguồn LaTeX có thể chỉnh sửa](latex/document.tex).
- [Ảnh và logo dùng trong báo cáo](latex/assets/).

Báo cáo gồm **45 trang, 10 hình nội dung và 13 bảng**. Hình có mô tả ở dưới, bảng có mô tả ở trên. Danh mục hình ảnh và danh mục bảng được tạo riêng, có số trang tự động. Thông tin sinh viên, lớp, học phần và giảng viên được giữ theo bản báo cáo gốc.

## Biên dịch

Trên Overleaf, tải toàn bộ thư mục `latex`, đặt `document.tex` làm Main document và chọn **XeLaTeX**. Giữ nguyên thư mục `assets` để ảnh được tải đúng đường dẫn. Biên dịch ít nhất hai lần để cập nhật mục lục và các tham chiếu.

Trên máy đã cài TeX Live hoặc MiKTeX, chạy từ `docs/latex`:

```powershell
xelatex -interaction=nonstopmode document.tex
xelatex -interaction=nonstopmode document.tex
```

Mã nguồn ưu tiên Times New Roman; nếu không có font này, tự dùng TeX Gyre Termes. Các tệp trung gian khi biên dịch không cần đưa lên Git. Khi cập nhật báo cáo, hãy kiểm tra bố cục rồi thay bản PDF ở `docs/BAO_CAO_DO_AN_AI.pdf`.

## Phạm vi kết quả

Ngày 16/11/2026, đã chạy đạt 41 kiểm thử backend, 24 kiểm thử frontend và build TypeScript/Vite. Các kiểm thử tự động dùng dữ liệu giả, tắt hoặc mô phỏng dịch vụ AI/giọng nói; không phải chứng nhận độ chính xác AI hoặc micro thật. Ảnh giao diện là dữ liệu demo trong đợt kiểm thử local ngày 14/11/2026.
