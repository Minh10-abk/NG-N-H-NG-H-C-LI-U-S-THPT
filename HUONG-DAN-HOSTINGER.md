# Hướng dẫn đưa app lên Hostinger

Yêu cầu: gói Hostinger có PHP (Single, Premium, Business hoặc Cloud). Gói "Website Builder" không dùng được.

## Bước 1. Chuẩn bị trong hPanel

1. **Websites → chọn tên miền → Advanced → PHP Configuration**: chọn PHP **8.2** (hoặc 8.1 trở lên). Ở tab *PHP extensions* đảm bảo `pdo_sqlite` được bật (mặc định đã bật).
2. **Security → SSL**: bật SSL miễn phí cho tên miền (file `.htaccess` của app tự chuyển sang https).

## Bước 2. Đưa code lên (chọn MỘT trong ba cách)

### Cách A. Tự động từ GitHub bằng GitHub Actions (khuyên dùng)

Mỗi lần sửa code và push lên nhánh `main`, GitHub tự upload lên Hostinger.

1. hPanel → **Files → FTP Accounts**: ghi lại *FTP IP (hoặc hostname)*, *FTP username*; đặt lại mật khẩu FTP nếu chưa nhớ.
2. Trên GitHub, mở repo → **Settings → Secrets and variables → Actions → New repository secret**, tạo 3 secret:
   - `FTP_SERVER` = FTP IP/hostname
   - `FTP_USERNAME` = FTP username
   - `FTP_PASSWORD` = mật khẩu FTP
3. Vào tab **Actions** → chọn *Deploy lên Hostinger* → **Run workflow**. Lần sau chỉ cần push code.

Workflow upload vào thư mục `public_html/`. Nếu app nằm ở tên miền phụ, sửa dòng `server-dir` trong
`.github/workflows/deploy-hostinger.yml` (ví dụ `domains/hoclieu.tenmien.com/public_html/`).

### Cách B. Dùng tính năng Git có sẵn của Hostinger

1. hPanel → **Websites → Advanced → Git**.
2. Repository: `https://github.com/<tai-khoan>/<ten-repo>.git`, Branch: `main`, Directory: để trống (= public_html).
   - Repo riêng tư: bấm *Generate SSH key* trong hPanel, dán khóa vào GitHub repo → **Settings → Deploy keys**, và dùng địa chỉ dạng `git@github.com:<tai-khoan>/<ten-repo>.git`.
3. Bấm **Create**, sau đó **Deploy**. Có thể bật *Auto Deployment* và dán Webhook URL vào GitHub repo → **Settings → Webhooks**.

Lưu ý: `public_html` phải trống trước khi tạo (xóa file `default.php` mà Hostinger tạo sẵn).

### Cách C. Upload thủ công

1. Tải code về dạng ZIP (GitHub → Code → Download ZIP).
2. hPanel → **Files → File Manager → public_html** → Upload file ZIP → chuột phải **Extract**.
3. Chuyển toàn bộ nội dung trong thư mục vừa giải nén ra thẳng `public_html` (để `index.html` nằm ngay trong `public_html`).

## Bước 3. Thiết lập lần đầu

1. Mở `https://tenmien-cua-ban.com`. Màn hình **Thiết lập lần đầu** hiện ra.
2. Nhập họ tên, tên đăng nhập, mã PIN của tài khoản quản trị. Có thể tích *Tạo dữ liệu mẫu* để xem thử.
3. Khi dùng thật: bấm **Xóa toàn bộ dữ liệu mẫu** ở đầu trang Tổng quan.

Học sinh vào cùng địa chỉ, chọn tab **Học sinh** và nhập mã 6 ký tự (in từ trang Học sinh → *In mã đăng nhập*).

## Sao lưu dữ liệu

Toàn bộ dữ liệu nằm trong file `public_html/data/app.sqlite`, file học liệu tải lên nằm trong `public_html/uploads/`. Định kỳ tải hai mục này về qua File Manager để sao lưu.
File này được `.htaccess` chặn tải trực tiếp từ web.

## (Tùy chọn) Dùng MySQL thay cho SQLite

1. hPanel → **Databases → MySQL Databases**: tạo database và user.
2. Trong File Manager, copy `api/config.sample.php` thành `api/config.php` và điền tên database, user, mật khẩu.
3. Mở lại trang web: app tự tạo bảng và hiện màn hình thiết lập.

## Gặp lỗi?

- *“Máy chủ không phản hồi đúng”*: kiểm tra phiên bản PHP (cần 8.1+) ở Bước 1.
- *Không tải được file lớn*: hPanel → Advanced → PHP Configuration → PHP options, tăng `upload_max_filesize` và `post_max_size` (VD 64M). App giới hạn tối đa 50 MB/file.
- *Lỗi cơ sở dữ liệu*: đảm bảo thư mục `data` có quyền ghi (File Manager → chuột phải `data` → Permissions → 755).
- Quên mật khẩu quản trị: hPanel → File Manager → `public_html/data` → tạo file mới tên `dat-lai-mat-khau.txt`, nội dung là mật khẩu mới (ít nhất 4 ký tự), lưu lại. Mở trang web: app đặt lại mật khẩu cho tài khoản quản trị đầu tiên, hiện tên đăng nhập và tự xóa file. Dữ liệu không bị mất.
