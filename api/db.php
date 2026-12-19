<?php
/**
 * Kết nối CSDL, tạo bảng và dữ liệu mẫu.
 * Mặc định dùng SQLite (file data/app.sqlite), không cần cấu hình.
 * Muốn dùng MySQL của Hostinger: copy api/config.sample.php thành api/config.php và điền thông tin.
 */

function app_config(): array {
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $cfg = [
        'driver' => 'sqlite',
        'sqlite_path' => __DIR__ . '/../data/app.sqlite',
        'mysql_host' => 'localhost',
        'mysql_db' => '',
        'mysql_user' => '',
        'mysql_pass' => '',
    ];
    $file = __DIR__ . '/config.php';
    if (is_file($file)) {
        $custom = require $file;
        if (is_array($custom)) $cfg = array_merge($cfg, $custom);
    }
    return $cfg;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $cfg = app_config();
    if ($cfg['driver'] === 'mysql') {
        $dsn = "mysql:host={$cfg['mysql_host']};dbname={$cfg['mysql_db']};charset=utf8mb4";
        $pdo = new PDO($dsn, $cfg['mysql_user'], $cfg['mysql_pass']);
    } else {
        $dir = dirname($cfg['sqlite_path']);
        if (!is_dir($dir)) mkdir($dir, 0775, true);
        $pdo = new PDO('sqlite:' . $cfg['sqlite_path']);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA journal_mode = WAL');
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    migrate($pdo, $cfg['driver']);
    return $pdo;
}

function migrate(PDO $pdo, string $driver): void {
    $id = $driver === 'mysql' ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $tail = $driver === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $tables = [
        "users (id $id, name VARCHAR(100) NOT NULL, username VARCHAR(60) NOT NULL UNIQUE, pin_hash VARCHAR(255) NOT NULL, role VARCHAR(20) NOT NULL DEFAULT 'teacher', created_at VARCHAR(19))",
        "classes (id $id, name VARCHAR(60) NOT NULL, teacher_id INT, is_sample INT NOT NULL DEFAULT 0, created_at VARCHAR(19))",
        "students (id $id, class_id INT NOT NULL, name VARCHAR(100) NOT NULL, code VARCHAR(12) NOT NULL UNIQUE, level VARCHAR(20) NOT NULL DEFAULT 'thong-hieu', is_sample INT NOT NULL DEFAULT 0, created_at VARCHAR(19))",
        "subjects (id $id, name VARCHAR(100) NOT NULL, is_sample INT NOT NULL DEFAULT 0)",
        "topics (id $id, subject_id INT NOT NULL, name VARCHAR(200) NOT NULL, grade INT, is_sample INT NOT NULL DEFAULT 0)",
        "materials (id $id, topic_id INT NOT NULL, level VARCHAR(20) NOT NULL, type VARCHAR(30) NOT NULL, title VARCHAR(255) NOT NULL, url TEXT, content TEXT, is_sample INT NOT NULL DEFAULT 0, created_by INT, created_at VARCHAR(19))",
        "questions (id $id, topic_id INT NOT NULL, level VARCHAR(20) NOT NULL, text TEXT NOT NULL, options TEXT NOT NULL, answer INT NOT NULL, explanation TEXT, is_sample INT NOT NULL DEFAULT 0, created_by INT, created_at VARCHAR(19))",
        "assignments (id $id, class_id INT NOT NULL, topic_id INT NOT NULL, level VARCHAR(20) NOT NULL, note TEXT, due_date VARCHAR(10), is_sample INT NOT NULL DEFAULT 0, created_by INT, created_at VARCHAR(19))",
        "submissions (id $id, assignment_id INT NOT NULL, student_id INT NOT NULL, level VARCHAR(20), score INT NOT NULL, total INT NOT NULL, answers TEXT, is_sample INT NOT NULL DEFAULT 0, completed_at VARCHAR(19))",
    ];
    foreach ($tables as $t) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS $t$tail");
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS meta (k VARCHAR(50) PRIMARY KEY, v TEXT)$tail");
    $version = (int)($pdo->query("SELECT v FROM meta WHERE k = 'version'")->fetchColumn() ?: 0);
    if ($version < 2) {
        // Phiên bản 2: mức độ Nhận biết / Thông hiểu / Vận dụng và tải file lên học liệu
        $pdo->exec('ALTER TABLE materials ADD COLUMN file_path VARCHAR(255)');
        $pdo->exec('ALTER TABLE materials ADD COLUMN file_name VARCHAR(255)');
        $pdo->exec('ALTER TABLE materials ADD COLUMN file_size INT');
        $map = ['nen-tang' => 'nhan-biet', 'cung-co' => 'thong-hieu', 'mo-rong' => 'van-dung'];
        foreach (['materials', 'questions', 'assignments', 'students', 'submissions'] as $tb) {
            foreach ($map as $old => $new) $pdo->prepare("UPDATE $tb SET level = ? WHERE level = ?")->execute([$new, $old]);
        }
        $pdo->exec("DELETE FROM meta WHERE k = 'version'");
        $pdo->exec("INSERT INTO meta (k, v) VALUES ('version', '2')");
        $version = 2;
    }
    if ($version < 3) {
        // Phiên bản 3: câu hỏi Đúng/Sai, Trả lời ngắn, đoạn thông tin dùng chung
        $pdo->exec("ALTER TABLE questions ADD COLUMN qtype VARCHAR(10) NOT NULL DEFAULT 'mcq'");
        $pdo->exec('ALTER TABLE questions ADD COLUMN context TEXT');
        $pdo->exec('ALTER TABLE questions ADD COLUMN answer_data TEXT');
        $pdo->exec("DELETE FROM meta WHERE k = 'version'");
        $pdo->exec("INSERT INTO meta (k, v) VALUES ('version', '3')");
    }
}

/** Xóa file đã tải lên của các học liệu (trước khi xóa bản ghi). */
function delete_material_files(PDO $pdo, string $where, array $args = []): void {
    $st = $pdo->prepare("SELECT file_path FROM materials WHERE file_path IS NOT NULL AND file_path <> '' AND ($where)");
    $st->execute($args);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $f) {
        $full = __DIR__ . '/../' . $f;
        if (preg_match('~^uploads/[a-f0-9]{24}\.[a-z0-9]+$~', $f) && is_file($full)) @unlink($full);
    }
}

function now(): string { return date('Y-m-d H:i:s'); }

function new_student_code(PDO $pdo): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do {
        $code = '';
        for ($i = 0; $i < 6; $i++) $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        $st = $pdo->prepare('SELECT 1 FROM students WHERE code = ?');
        $st->execute([$code]);
    } while ($st->fetchColumn());
    return $code;
}

function insert(PDO $pdo, string $table, array $row): int {
    $cols = array_keys($row);
    $sql = "INSERT INTO $table (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')';
    $pdo->prepare($sql)->execute(array_values($row));
    return (int)$pdo->lastInsertId();
}

/** Tạo dữ liệu mẫu (đánh dấu is_sample = 1 để xóa được bằng một nút). */
function seed_sample(PDO $pdo, int $teacherId): void {
    $t = now();
    $pdo->beginTransaction();

    $subjects = [];
    foreach (['Toán', 'Giáo dục Kinh tế và Pháp luật', 'Ngữ văn', 'Tiếng Anh'] as $s) {
        $subjects[$s] = insert($pdo, 'subjects', ['name' => $s, 'is_sample' => 1]);
    }
    $topicDefs = [
        ['Toán', 'Nguyên hàm – Tích phân', 12],
        ['Toán', 'Hàm số mũ và hàm số lôgarit', 11],
        ['Toán', 'Xác suất', 11],
        ['Giáo dục Kinh tế và Pháp luật', 'Thị trường và cơ chế thị trường', 10],
        ['Giáo dục Kinh tế và Pháp luật', 'Ngân sách nhà nước và thuế', 10],
        ['Giáo dục Kinh tế và Pháp luật', 'Tín dụng', 10],
        ['Ngữ văn', 'Nghị luận xã hội', 10],
        ['Tiếng Anh', 'Thì hiện tại hoàn thành', 10],
    ];
    $topics = [];
    foreach ($topicDefs as [$s, $name, $g]) {
        $topics[$name] = insert($pdo, 'topics', ['subject_id' => $subjects[$s], 'name' => $name, 'grade' => $g, 'is_sample' => 1]);
    }

    $materials = [
        ['Nguyên hàm – Tích phân', 'nhan-biet', 'bai-giang', 'Bảng nguyên hàm cơ bản', "∫xⁿdx = xⁿ⁺¹/(n+1) + C (n ≠ −1)\n∫1/x dx = ln|x| + C\n∫eˣdx = eˣ + C\n∫cos x dx = sin x + C\n∫sin x dx = −cos x + C"],
        ['Nguyên hàm – Tích phân', 'nhan-biet', 'video', 'Video: Khái niệm nguyên hàm', 'Xem video và ghi lại định nghĩa nguyên hàm của một hàm số.'],
        ['Nguyên hàm – Tích phân', 'thong-hieu', 'phieu-hoc-tap', 'Phiếu bài tập: Tính tích phân bằng định nghĩa', "Công thức Newton – Leibniz: ∫ₐᵇ f(x)dx = F(b) − F(a).\nLàm 10 bài tập trong phiếu, đối chiếu đáp án ở cuối."],
        ['Nguyên hàm – Tích phân', 'van-dung', 'bai-giang', 'Ứng dụng tích phân tính diện tích hình phẳng', 'S = ∫ₐᵇ |f(x) − g(x)| dx. Chú ý xét dấu f(x) − g(x) trên từng đoạn.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'tu-lieu', 'Tích phân và bài toán chuyển động', 'Quãng đường vật đi được từ t = a đến t = b: s = ∫ₐᵇ v(t) dt.'],
        ['Thị trường và cơ chế thị trường', 'nhan-biet', 'bai-giang', 'Khái niệm, các loại và chức năng của thị trường', "Thị trường có 3 chức năng: thừa nhận; thông tin; điều tiết, kích thích hoặc hạn chế sản xuất và tiêu dùng."],
        ['Thị trường và cơ chế thị trường', 'thong-hieu', 'phieu-hoc-tap', 'Phiếu học tập: Sơ đồ tư duy cơ chế thị trường', 'Hoàn thành sơ đồ tư duy về ưu điểm và nhược điểm của cơ chế thị trường.'],
        ['Thị trường và cơ chế thị trường', 'van-dung', 'tu-lieu', 'Tình huống: Giá thịt lợn tăng mạnh', 'Phân tích tác động của giá cả thị trường tới người sản xuất và người tiêu dùng.'],
        ['Ngân sách nhà nước và thuế', 'nhan-biet', 'bai-giang', 'Thuế là gì? Các loại thuế ở Việt Nam', 'Thuế trực thu (thu nhập cá nhân, thu nhập doanh nghiệp) và thuế gián thu (giá trị gia tăng, tiêu thụ đặc biệt, xuất nhập khẩu).'],
        ['Tín dụng', 'nhan-biet', 'bai-giang', 'Đặc điểm và vai trò của tín dụng', 'Tín dụng dựa trên sự tin tưởng, có tính tạm thời và tính hoàn trả cả gốc lẫn lãi.'],
    ];
    foreach ($materials as [$topic, $level, $type, $title, $content]) {
        insert($pdo, 'materials', ['topic_id' => $topics[$topic], 'level' => $level, 'type' => $type, 'title' => $title, 'url' => '', 'content' => $content, 'is_sample' => 1, 'created_by' => $teacherId, 'created_at' => $t]);
    }

    $questions = [
        ['Nguyên hàm – Tích phân', 'nhan-biet', '∫x² dx bằng', ['x³/3 + C', '2x + C', 'x³ + C', '3x³ + C'], 0, '∫xⁿdx = xⁿ⁺¹/(n+1) + C với n = 2.'],
        ['Nguyên hàm – Tích phân', 'nhan-biet', '∫cos x dx bằng', ['−sin x + C', 'sin x + C', 'cos x + C', '−cos x + C'], 1, '(sin x)′ = cos x.'],
        ['Nguyên hàm – Tích phân', 'nhan-biet', '∫eˣ dx bằng', ['xeˣ + C', 'eˣ⁺¹ + C', 'eˣ + C', 'eˣ/x + C'], 2, '(eˣ)′ = eˣ.'],
        ['Nguyên hàm – Tích phân', 'nhan-biet', 'Giá trị của ∫₀¹ 2x dx là', ['2', '1', '1/2', '0'], 1, '[x²]₀¹ = 1 − 0 = 1.'],
        ['Nguyên hàm – Tích phân', 'thong-hieu', 'Giá trị của ∫₁² (3x² − 2x) dx là', ['4', '6', '3', '5'], 0, '[x³ − x²]₁² = (8 − 4) − (1 − 1) = 4.'],
        ['Nguyên hàm – Tích phân', 'thong-hieu', 'Với x > 0, ∫(1/x) dx bằng', ['−1/x² + C', 'ln x + C', 'x·ln x + C', '1/x² + C'], 1, '(ln x)′ = 1/x.'],
        ['Nguyên hàm – Tích phân', 'thong-hieu', 'F(x) là một nguyên hàm của f(x) = 2x + 1 và F(0) = 3. Giá trị F(1) là', ['4', '5', '6', '3'], 1, 'F(x) = x² + x + 3 nên F(1) = 5.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'Diện tích hình phẳng giới hạn bởi y = x², y = 0, x = 0, x = 2 là', ['4', '8/3', '2', '16/3'], 1, 'S = ∫₀² x² dx = 8/3.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'Giá trị của ∫₀^(π/2) sin x dx là', ['0', '−1', '1', 'π/2'], 2, '[−cos x]₀^(π/2) = 0 − (−1) = 1.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'Giá trị của ∫₀¹ x·eˣ dx là', ['e', '1', 'e − 1', '2e − 1'], 1, 'Tích phân từng phần: [xeˣ − eˣ]₀¹ = 0 − (−1) = 1.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'Quay hình phẳng giới hạn bởi y = √x, y = 0, x = 0, x = 4 quanh trục Ox. Thể tích khối tròn xoay là', ['8π', '16π', '4π', '32π/3'], 0, 'V = π∫₀⁴ x dx = 8π.'],
        ['Nguyên hàm – Tích phân', 'van-dung', 'Một vật chuyển động với vận tốc v(t) = 3t² + 2 (m/s). Quãng đường vật đi được từ t = 0 đến t = 2 giây là', ['10 m', '12 m', '14 m', '8 m'], 1, 's = ∫₀² (3t² + 2) dt = [t³ + 2t]₀² = 12 m.'],
        ['Thị trường và cơ chế thị trường', 'nhan-biet', 'Căn cứ vào đối tượng giao dịch, thị trường được chia thành', ['Thị trường trong nước và thị trường thế giới', 'Thị trường hàng hoá và thị trường dịch vụ', 'Thị trường độc quyền và thị trường cạnh tranh', 'Thị trường truyền thống và thị trường trực tuyến'], 1, ''],
        ['Thị trường và cơ chế thị trường', 'nhan-biet', 'Đâu KHÔNG phải là chức năng của thị trường?', ['Chức năng thừa nhận', 'Chức năng thông tin', 'Chức năng cất trữ', 'Chức năng điều tiết, kích thích hoặc hạn chế sản xuất và tiêu dùng'], 2, 'Cất trữ là chức năng của tiền tệ.'],
        ['Thị trường và cơ chế thị trường', 'thong-hieu', 'Khi cung lớn hơn cầu, giá cả thị trường có xu hướng', ['Tăng', 'Giảm', 'Giữ nguyên', 'Không xác định'], 1, ''],
        ['Thị trường và cơ chế thị trường', 'van-dung', 'Giá thịt lợn tăng cao, nhiều hộ gia đình mở rộng quy mô chăn nuôi. Điều này thể hiện chức năng nào của thị trường?', ['Chức năng thừa nhận', 'Chức năng thông tin', 'Chức năng điều tiết, kích thích sản xuất', 'Chức năng thước đo giá trị'], 2, ''],
        ['Thị trường và cơ chế thị trường', 'van-dung', 'Biểu hiện nào sau đây là hạn chế của cơ chế thị trường?', ['Kích thích đổi mới công nghệ', 'Doanh nghiệp chạy theo lợi nhuận, gây ô nhiễm môi trường', 'Hàng hoá đa dạng, phong phú', 'Thúc đẩy cạnh tranh'], 1, ''],
        ['Ngân sách nhà nước và thuế', 'nhan-biet', 'Thuế là khoản nộp ngân sách nhà nước mang tính', ['Tự nguyện', 'Bắt buộc', 'Ủng hộ', 'Tuỳ theo thu nhập'], 1, ''],
        ['Ngân sách nhà nước và thuế', 'thong-hieu', 'Thuế nào sau đây là thuế gián thu?', ['Thuế thu nhập cá nhân', 'Thuế thu nhập doanh nghiệp', 'Thuế giá trị gia tăng', 'Thuế sử dụng đất nông nghiệp'], 2, ''],
        ['Tín dụng', 'nhan-biet', 'Đặc điểm nào sau đây KHÔNG phải của tín dụng?', ['Dựa trên sự tin tưởng', 'Có tính tạm thời', 'Có tính hoàn trả cả gốc lẫn lãi', 'Người vay không phải hoàn trả'], 3, ''],
    ];
    foreach ($questions as [$topic, $level, $text, $opts, $ans, $exp]) {
        insert($pdo, 'questions', ['topic_id' => $topics[$topic], 'level' => $level, 'text' => $text, 'options' => json_encode($opts, JSON_UNESCAPED_UNICODE), 'answer' => $ans, 'explanation' => $exp, 'is_sample' => 1, 'created_by' => $teacherId, 'created_at' => $t]);
    }

    $classId = insert($pdo, 'classes', ['name' => '10A1', 'teacher_id' => $teacherId, 'is_sample' => 1, 'created_at' => $t]);
    $last = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
    $mid = ['Thị', 'Văn', 'Minh', 'Ngọc', 'Gia', 'Thanh', 'Đức', 'Bảo', 'Hoài', 'Khánh'];
    $first = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hiếu', 'Hoa', 'Huy', 'Khang', 'Lan', 'Linh', 'Long', 'Mai', 'Minh', 'My', 'Nam', 'Ngân', 'Nhi', 'Phong', 'Phúc', 'Quân', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Thư', 'Trang', 'Trung', 'Tú', 'Tuấn', 'Uyên', 'Vy', 'Yến', 'Đạt'];
    // 9 nhận biết, 16 thông hiểu, 11 vận dụng
    $levels = array_merge(array_fill(0, 9, 'nhan-biet'), array_fill(0, 16, 'thong-hieu'), array_fill(0, 11, 'van-dung'));
    $students = [];
    for ($i = 0; $i < 36; $i++) {
        $name = $last[$i % 12] . ' ' . $mid[($i * 7) % 10] . ' ' . $first[$i];
        $students[] = ['id' => insert($pdo, 'students', ['class_id' => $classId, 'name' => $name, 'code' => new_student_code($pdo), 'level' => $levels[($i * 5) % 36], 'is_sample' => 1, 'created_at' => $t]), 'level' => $levels[($i * 5) % 36]];
    }

    $assignDefs = [
        ['Tín dụng', 'tat-ca'],
        ['Ngân sách nhà nước và thuế', 'nhan-biet'],
        ['Thị trường và cơ chế thị trường', 'auto'],
        ['Nguyên hàm – Tích phân', 'auto'],
    ];
    $assignIds = [];
    foreach ($assignDefs as $k => [$topic, $level]) {
        $assignIds[] = insert($pdo, 'assignments', ['class_id' => $classId, 'topic_id' => $topics[$topic], 'level' => $level, 'note' => '', 'due_date' => date('Y-m-d', strtotime('+' . (3 + $k * 2) . ' days')), 'is_sample' => 1, 'created_by' => $teacherId, 'created_at' => $t]);
    }
    // 28 bài nộp mẫu: 5 em làm đủ 4 bài, 8 em làm 1 bài
    $scoreFor = ['nhan-biet' => 25, 'thong-hieu' => 50, 'van-dung' => 100];
    foreach ($students as $i => $s) {
        $count = $i < 5 ? 4 : ($i < 13 ? 1 : 0);
        for ($a = 0; $a < $count; $a++) {
            $total = 4;
            $score = (int)round($total * $scoreFor[$s['level']] / 100);
            insert($pdo, 'submissions', ['assignment_id' => $assignIds[$a], 'student_id' => $s['id'], 'level' => $s['level'], 'score' => $score, 'total' => $total, 'answers' => '[]', 'is_sample' => 1, 'completed_at' => $t]);
        }
    }
    $pdo->commit();
}

function clear_sample(PDO $pdo): void {
    $pdo->beginTransaction();
    $pdo->exec('UPDATE topics SET is_sample = 1 WHERE subject_id IN (SELECT id FROM subjects WHERE is_sample = 1)');
    // Xóa cả bài nộp liên quan tới lớp / học sinh / bài giao mẫu
    $pdo->exec('DELETE FROM submissions WHERE is_sample = 1 OR student_id IN (SELECT id FROM students WHERE is_sample = 1 OR class_id IN (SELECT id FROM classes WHERE is_sample = 1)) OR assignment_id IN (SELECT id FROM assignments WHERE is_sample = 1 OR class_id IN (SELECT id FROM classes WHERE is_sample = 1) OR topic_id IN (SELECT id FROM topics WHERE is_sample = 1))');
    $pdo->exec('DELETE FROM assignments WHERE is_sample = 1 OR topic_id IN (SELECT id FROM topics WHERE is_sample = 1) OR class_id IN (SELECT id FROM classes WHERE is_sample = 1)');
    $pdo->exec('DELETE FROM students WHERE is_sample = 1 OR class_id IN (SELECT id FROM classes WHERE is_sample = 1)');
    $pdo->exec('DELETE FROM classes WHERE is_sample = 1');
    delete_material_files($pdo, 'is_sample = 1 OR topic_id IN (SELECT id FROM topics WHERE is_sample = 1)');
    $pdo->exec('DELETE FROM materials WHERE is_sample = 1 OR topic_id IN (SELECT id FROM topics WHERE is_sample = 1)');
    $pdo->exec('DELETE FROM questions WHERE is_sample = 1 OR topic_id IN (SELECT id FROM topics WHERE is_sample = 1)');
    $pdo->exec('DELETE FROM topics WHERE is_sample = 1');
    $pdo->exec('DELETE FROM subjects WHERE is_sample = 1');
    $pdo->commit();
}
