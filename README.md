# Ngân hàng học liệu số THPT

Ứng dụng web cho giáo viên THPT: lưu kho học liệu và câu hỏi theo môn, chủ đề; giao bài cho lớp theo mức độ
(Nhận biết, Thông hiểu, Vận dụng, hoặc tất cả cấp độ); học sinh đăng nhập bằng mã riêng để học và làm bài trắc nghiệm, hệ thống tự chấm
và tự xếp nhóm năng lực.

## Tính năng

| Mục | Nội dung |
|---|---|
| Tổng quan | Tiến độ lớp, biểu đồ nhóm năng lực theo chủ đề, số liệu tổng hợp, giao bài nhanh |
| Học sinh | Thêm cả danh sách (dán mỗi dòng một tên), mã đăng nhập 6 ký tự, in mã, đặt mức mặc định |
| Giao bài | Chọn môn, chủ đề, mức độ (hoặc tự động theo năng lực từng em), hạn nộp, lời nhắn |
| Báo cáo | Bảng điểm học sinh × bài giao, tải file CSV mở bằng Excel |
| Học liệu | Tải file lên (Word, PDF, PowerPoint, Excel, ảnh, video, tối đa 50 MB), học sinh xem trước và tải về. Bài giảng, kế hoạch bài dạy, video, phiếu học tập, đề kiểm tra, tư liệu. Link YouTube / Google Drive hiện xem trực tiếp |
| Câu hỏi | 3 dạng: nhiều phương án, đúng/sai, trả lời ngắn. **Nhập đề từ Word**: gạch chân đáp án đúng theo file mẫu `assets/mau-de-trac-nghiem.docx`, app tự đọc câu hỏi và đáp án. Chấm đúng/sai theo thang thi tốt nghiệp (1 ý 0,1; 2 ý 0,25; 3 ý 0,5; 4 ý 1 điểm) |
| Thử vai học sinh | Xem và làm thử bài đúng như một học sinh cụ thể (không lưu kết quả) |
| Tài khoản | Đổi PIN, quản trị viên thêm / xóa giáo viên, đặt lại PIN |

Dữ liệu mẫu (lớp 10A1, 36 học sinh, học liệu và câu hỏi Toán, GDKT&PL) được tạo khi thiết lập lần đầu và xóa được bằng một nút.

## Công nghệ

- Giao diện: HTML + CSS + JavaScript thuần (không cần build), font Be Vietnam Pro.
- Máy chủ: PHP 8.1 trở lên, cơ sở dữ liệu SQLite (mặc định, không cần cài) hoặc MySQL.
- Chạy được trên gói hosting chia sẻ của Hostinger (Single / Premium / Business).

## Chạy thử trên máy

```bash
php -S localhost:8000
```

Mở http://localhost:8000, tạo tài khoản quản trị ở màn hình thiết lập.

## Cấu trúc

```
index.html              Trang duy nhất của app
assets/app.css          Giao diện
assets/app.js           Toàn bộ màn hình giáo viên và học sinh
api/index.php           API (POST JSON {"action": ...})
api/db.php              Kết nối CSDL, tạo bảng, dữ liệu mẫu
api/config.sample.php   Mẫu cấu hình MySQL (không bắt buộc)
data/                   Nơi lưu file SQLite (bị chặn truy cập từ web)
uploads/                File học liệu giáo viên tải lên (không chạy được mã PHP)
api/upload.php          Nhận file tải lên
api/docx_import.php     Đọc đề trắc nghiệm từ file Word
.github/workflows/      Tự động deploy lên Hostinger qua FTP
```

## Đưa lên Hostinger

Xem [HUONG-DAN-HOSTINGER.md](HUONG-DAN-HOSTINGER.md).
