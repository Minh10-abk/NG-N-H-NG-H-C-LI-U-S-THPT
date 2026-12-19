<?php
/**
 * Tải file học liệu lên (Word, PDF, PowerPoint, Excel, ảnh, âm thanh, video, ZIP).
 * POST multipart/form-data, trường "file". Chỉ giáo viên đã đăng nhập.
 */
declare(strict_types=1);
require __DIR__ . '/db.php';

session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
session_name('hoclieu');
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const MAX_MB = 50;
const ALLOWED = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods', 'txt', 'rtf',
                 'jpg', 'jpeg', 'png', 'gif', 'webp', 'mp3', 'm4a', 'wav', 'mp4', 'webm', 'zip', 'rar'];

function done($data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') done(['error' => 'Dùng POST'], 405);
// Chặn gửi form từ trang web khác (trình duyệt không tự gắn header này khi gửi chéo trang)
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'hoclieu') done(['error' => 'Yêu cầu không hợp lệ'], 400);
if (empty($_SESSION['uid'])) done(['error' => 'Bạn cần đăng nhập'], 401);

if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
    // Vượt post_max_size của PHP thì $_FILES rỗng
    done(['error' => 'Không nhận được file. File có thể vượt giới hạn dung lượng của hosting (' . ini_get('post_max_size') . ').'], 400);
}
$f = $_FILES['file'];
if ($f['error'] !== UPLOAD_ERR_OK) {
    $msg = in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
        ? 'File quá lớn so với giới hạn của hosting (' . ini_get('upload_max_filesize') . ').'
        : 'Tải file thất bại (mã lỗi ' . $f['error'] . ').';
    done(['error' => $msg], 400);
}
if ($f['size'] > MAX_MB * 1024 * 1024) done(['error' => 'File tối đa ' . MAX_MB . ' MB'], 400);

$name = basename(str_replace('\\', '/', (string)$f['name']));
$ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
if (!in_array($ext, ALLOWED, true)) done(['error' => 'Không hỗ trợ loại file .' . $ext . '. Cho phép: ' . implode(', ', ALLOWED)], 400);

$dir = __DIR__ . '/../uploads';
if (!is_dir($dir)) mkdir($dir, 0755, true);
$stored = bin2hex(random_bytes(12)) . '.' . $ext;
if (!move_uploaded_file($f['tmp_name'], "$dir/$stored")) done(['error' => 'Không lưu được file. Kiểm tra quyền ghi thư mục uploads.'], 500);
@chmod("$dir/$stored", 0644);

done(['file_path' => 'uploads/' . $stored, 'file_name' => mb_substr($name, 0, 255), 'file_size' => (int)$f['size']]);
