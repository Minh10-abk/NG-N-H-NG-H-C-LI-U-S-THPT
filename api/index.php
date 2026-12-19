<?php
/**
 * API duy nhất của app. Mọi lời gọi: POST /api/ với JSON {"action": "...", ...}
 */
declare(strict_types=1);
require __DIR__ . '/db.php';
require __DIR__ . '/docx_import.php';

date_default_timezone_set('Asia/Ho_Chi_Minh');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
session_name('hoclieu');
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const LEVELS = ['nhan-biet', 'thong-hieu', 'van-dung'];
const TYPES = ['bai-giang', 'ke-hoach', 'video', 'phieu-hoc-tap', 'de-kiem-tra', 'tu-lieu'];

function out($data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): never { out(['error' => $msg], $code); }

function q(string $sql, array $args = []): PDOStatement {
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}
function rows(string $sql, array $args = []): array { return q($sql, $args)->fetchAll(); }
function row(string $sql, array $args = []): ?array { $r = q($sql, $args)->fetch(); return $r ?: null; }
function val(string $sql, array $args = []) { return q($sql, $args)->fetchColumn(); }

function str_in(array $in, string $key, int $max = 255, bool $required = true): string {
    $v = trim((string)($in[$key] ?? ''));
    if ($required && $v === '') fail("Thiếu thông tin: $key");
    return mb_substr($v, 0, $max);
}
function int_in(array $in, string $key): int {
    if (!isset($in[$key]) || !is_numeric($in[$key])) fail("Thiếu thông tin: $key");
    return (int)$in[$key];
}
/** Mức độ: nhan-biet / thong-hieu / van-dung; 'tat-ca' = mọi cấp độ; 'auto' = theo năng lực từng em (chỉ khi giao bài). */
function level_in(array $in, bool $allowAuto = false, bool $allowAll = true): string {
    $l = (string)($in['level'] ?? '');
    if (in_array($l, LEVELS, true) || ($allowAuto && $l === 'auto') || ($allowAll && $l === 'tat-ca')) return $l;
    fail('Mức độ không hợp lệ');
}

/** Kiểm tra & chuẩn hoá dữ liệu một câu hỏi (3 dạng: mcq, tf, short) */
function question_data(array $in): array {
    $type = in_array($in['qtype'] ?? 'mcq', ['mcq', 'tf', 'short'], true) ? ($in['qtype'] ?? 'mcq') : 'mcq';
    $text = str_in($in, 'text', 10000);
    $opts = array_values(array_filter(array_map(fn($o) => mb_substr(trim((string)$o), 0, 2000), (array)($in['options'] ?? [])), fn($o) => $o !== ''));
    $answer = 0; $answerData = null;
    if ($type === 'mcq') {
        if (count($opts) < 2) fail("Câu \"" . mb_substr($text, 0, 40) . "…\": cần ít nhất 2 phương án");
        $answer = (int)($in['answer'] ?? -1);
        if ($answer < 0 || $answer >= count($opts)) fail("Câu \"" . mb_substr($text, 0, 40) . "…\": chưa chọn đáp án đúng");
    } elseif ($type === 'tf') {
        $raw = array_values((array)($in['options'] ?? []));
        $flags = array_values((array)($in['answer_data'] ?? []));
        $opts = []; $key = [];
        foreach ($raw as $i => $o) { $o = trim((string)$o); if ($o === '') continue; $opts[] = mb_substr($o, 0, 2000); $key[] = !empty($flags[$i]) && $flags[$i] !== 'false'; }
        if (count($opts) < 2) fail("Câu \"" . mb_substr($text, 0, 40) . "…\": cần ít nhất 2 ý đúng/sai");
        $answerData = json_encode($key);
    } else {
        $acc = array_values(array_filter(array_map(fn($x) => mb_substr(trim((string)$x), 0, 200), (array)($in['answer_data'] ?? [])), fn($x) => $x !== ''));
        if (!$acc) fail("Câu \"" . mb_substr($text, 0, 40) . "…\": cần ít nhất một đáp án");
        $opts = [];
        $answerData = json_encode($acc, JSON_UNESCAPED_UNICODE);
    }
    $topic = (int)($in['topic_id'] ?? 0);
    if (!$topic || !val('SELECT 1 FROM topics WHERE id = ?', [$topic])) fail('Chọn chủ đề');
    return ['topic_id' => $topic, 'level' => level_in($in), 'qtype' => $type, 'text' => $text, 'context' => str_in($in, 'context', 20000, false),
            'options' => json_encode($opts, JSON_UNESCAPED_UNICODE), 'answer' => $answer, 'answer_data' => $answerData, 'explanation' => str_in($in, 'explanation', 5000, false)];
}

function level_from_pct(float $pct): string {
    if ($pct < 50) return 'nhan-biet';
    if ($pct < 80) return 'thong-hieu';
    return 'van-dung';
}

/** Mức năng lực của học sinh theo chủ đề: lấy bài làm gần nhất của chủ đề đó, nếu chưa có thì dùng mức mặc định. */
function student_topic_level(array $student, int $topicId): string {
    $s = row('SELECT s.score, s.total FROM submissions s JOIN assignments a ON a.id = s.assignment_id
              WHERE s.student_id = ? AND a.topic_id = ? AND s.total > 0 ORDER BY s.completed_at DESC, s.id DESC LIMIT 1', [$student['id'], $topicId]);
    return $s ? level_from_pct(100 * $s['score'] / $s['total']) : $student['level'];
}

function me(): ?array {
    if (empty($_SESSION['uid'])) return null;
    return row('SELECT id, name, username, role FROM users WHERE id = ?', [$_SESSION['uid']]);
}
function require_teacher(): array {
    $u = me();
    if (!$u) fail('Bạn cần đăng nhập', 401);
    return $u;
}
function require_admin(): array {
    $u = require_teacher();
    if ($u['role'] !== 'admin') fail('Chỉ quản trị viên được làm việc này', 403);
    return $u;
}
function own_class(array $u, int $classId): array {
    $c = row('SELECT * FROM classes WHERE id = ?', [$classId]);
    if (!$c) fail('Không tìm thấy lớp', 404);
    if ($u['role'] !== 'admin' && (int)$c['teacher_id'] !== (int)$u['id']) fail('Lớp này không thuộc quyền của bạn', 403);
    return $c;
}

/** Học sinh đang dùng app: học sinh đăng nhập bằng mã, hoặc giáo viên đang "thử vai" một học sinh. */
function current_student(array $in): array {
    if (!empty($in['as_student'])) {
        $u = require_teacher();
        $s = row('SELECT * FROM students WHERE id = ?', [(int)$in['as_student']]);
        if (!$s) fail('Không tìm thấy học sinh', 404);
        own_class($u, (int)$s['class_id']);
        $s['preview'] = true;
        return $s;
    }
    if (empty($_SESSION['sid'])) fail('Bạn cần đăng nhập', 401);
    $s = row('SELECT * FROM students WHERE id = ?', [$_SESSION['sid']]);
    if (!$s) { unset($_SESSION['sid']); fail('Bạn cần đăng nhập', 401); }
    $s['preview'] = false;
    return $s;
}

function assignment_level(array $a, array $student): string {
    if ($a['level'] === 'tat-ca') return 'tat-ca';
    // Đã làm bài này rồi thì giữ đúng mức lúc làm, để xem lại / làm lại không bị đổi đề
    $done = val('SELECT level FROM submissions WHERE assignment_id = ? AND student_id = ? AND level IS NOT NULL ORDER BY id DESC LIMIT 1', [$a['id'], $student['id']]);
    if ($done) return $done;
    return $a['level'] === 'auto' ? student_topic_level($student, (int)$a['topic_id']) : $a['level'];
}

/** Học liệu và câu hỏi của chủ đề theo mức; nếu mức đó chưa có thì lấy toàn bộ chủ đề. */
function content_for(int $topicId, string $level): array {
    $mCols = 'id, type, title, url, content, level, file_path, file_name, file_size';
    $qCols = 'id, qtype, text, context, options, answer, answer_data, explanation, level';
    $allM = rows("SELECT $mCols FROM materials WHERE topic_id = ? ORDER BY id", [$topicId]);
    $allQ = rows("SELECT $qCols FROM questions WHERE topic_id = ? ORDER BY id", [$topicId]);
    if ($level === 'tat-ca') return [$allM, $allQ];
    $fit = fn($x) => $x['level'] === $level || $x['level'] === 'tat-ca';
    $m = array_values(array_filter($allM, $fit));
    $qs = array_values(array_filter($allQ, $fit));
    return [$m ?: $allM, $qs ?: $allQ];
}

// ---------------------------------------------------------------------------

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Dùng POST', 405);
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) fail('Content-Type phải là application/json', 415);
$in = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($in)) fail('Dữ liệu không hợp lệ');
$action = (string)($in['action'] ?? '');

try {
    switch ($action) {

    // ---------------- Phiên đăng nhập ----------------
    case 'state':
        $needSetup = (int)val('SELECT COUNT(*) FROM users') === 0;
        // Quên mật khẩu quản trị: tạo file data/dat-lai-mat-khau.txt (qua File Manager của hosting),
        // nội dung là mật khẩu mới. App đặt lại cho tài khoản quản trị đầu tiên rồi xóa file.
        $resetFile = __DIR__ . '/../data/dat-lai-mat-khau.txt';
        $resetFor = null;
        // Cách 2: file data/dat-lai-mat-khau.hash chứa sẵn mã băm mật khẩu (đẩy qua Git). Chỉ áp dụng một lần cho mỗi mã băm.
        $hashFile = __DIR__ . '/../data/dat-lai-mat-khau.hash';
        if (!$needSetup && is_file($hashFile)) {
            $hash = trim((string)file_get_contents($hashFile));
            $applied = val("SELECT v FROM meta WHERE k = 'reset_hash'");
            $admin = row("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
            if ($admin && str_starts_with($hash, '$2y$') && $applied !== $hash) {
                q('UPDATE users SET pin_hash = ? WHERE id = ?', [$hash, $admin['id']]);
                // Đưa tên đăng nhập về "quantri" cho dễ nhớ (nếu chưa ai dùng tên này)
                if (!val("SELECT 1 FROM users WHERE username = 'quantri' AND id <> ?", [$admin['id']])) {
                    q("UPDATE users SET username = 'quantri' WHERE id = ?", [$admin['id']]);
                    $admin['username'] = 'quantri';
                }
                q("DELETE FROM meta WHERE k = 'reset_hash'");
                q("INSERT INTO meta (k, v) VALUES ('reset_hash', ?)", [$hash]);
                $resetFor = $admin['username'];
            }
        }
        if (!$needSetup && is_file($resetFile)) {
            $newPin = trim((string)file_get_contents($resetFile));
            $admin = row("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
            if ($admin && mb_strlen($newPin) >= 4 && mb_strlen($newPin) <= 64 && @unlink($resetFile)) {
                q('UPDATE users SET pin_hash = ? WHERE id = ?', [password_hash($newPin, PASSWORD_DEFAULT), $admin['id']]);
                $resetFor = $admin['username'];
            }
        }
        $student = null;
        if (!empty($_SESSION['sid'])) $student = row('SELECT s.id, s.name, s.code, c.name AS class_name FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?', [$_SESSION['sid']]);
        out(['setup' => $needSetup, 'resetFor' => $resetFor, 'user' => me(), 'student' => $student, 'hasSample' => (int)val('SELECT COUNT(*) FROM subjects WHERE is_sample = 1') + (int)val('SELECT COUNT(*) FROM classes WHERE is_sample = 1') > 0]);

    case 'setup':
        if ((int)val('SELECT COUNT(*) FROM users') > 0) fail('App đã được thiết lập');
        $name = str_in($in, 'name', 100);
        $username = strtolower(str_in($in, 'username', 60));
        $pin = (string)($in['pin'] ?? '');
        if (mb_strlen($pin) < 4 || mb_strlen($pin) > 64) fail('Mật khẩu / mã PIN cần từ 4 đến 64 ký tự');
        $uid = insert(db(), 'users', ['name' => $name, 'username' => $username, 'pin_hash' => password_hash($pin, PASSWORD_DEFAULT), 'role' => 'admin', 'created_at' => now()]);
        if (!empty($in['sample'])) seed_sample(db(), $uid);
        session_regenerate_id(true);
        $_SESSION = ['uid' => $uid];
        out(['ok' => true]);

    case 'login':
        $u = row('SELECT * FROM users WHERE username = ?', [strtolower(trim((string)($in['username'] ?? '')))]);
        if (!$u || !password_verify((string)($in['pin'] ?? ''), $u['pin_hash'])) { usleep(800000); fail('Sai tên đăng nhập hoặc PIN', 401); }
        session_regenerate_id(true);
        $_SESSION = ['uid' => (int)$u['id']];
        out(['ok' => true]);

    case 'student_login':
        $code = strtoupper(preg_replace('/\s+/', '', (string)($in['code'] ?? '')));
        $s = row('SELECT id FROM students WHERE code = ?', [$code]);
        if (!$s) { usleep(800000); fail('Mã học sinh không đúng', 401); }
        session_regenerate_id(true);
        $_SESSION = ['sid' => (int)$s['id']];
        out(['ok' => true]);

    case 'logout':
        $_SESSION = [];
        session_destroy();
        out(['ok' => true]);

    case 'change_pin':
        $u = require_teacher();
        $full = row('SELECT * FROM users WHERE id = ?', [$u['id']]);
        if (!password_verify((string)($in['old'] ?? ''), $full['pin_hash'])) fail('PIN hiện tại không đúng');
        $pin = (string)($in['pin'] ?? '');
        if (mb_strlen($pin) < 4 || mb_strlen($pin) > 64) fail('Mật khẩu / mã PIN mới cần từ 4 đến 64 ký tự');
        q('UPDATE users SET pin_hash = ? WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), $u['id']]);
        out(['ok' => true]);

    // ---------------- Tài khoản giáo viên (quản trị) ----------------
    case 'users':
        require_admin();
        out(rows('SELECT id, name, username, role, created_at FROM users ORDER BY id'));

    case 'user_save':
        require_admin();
        $pin = (string)($in['pin'] ?? '');
        if (mb_strlen($pin) < 4 || mb_strlen($pin) > 64) fail('Mật khẩu / mã PIN cần từ 4 đến 64 ký tự');
        $username = strtolower(str_in($in, 'username', 60));
        if (val('SELECT 1 FROM users WHERE username = ?', [$username])) fail('Tên đăng nhập đã tồn tại');
        $role = ($in['role'] ?? '') === 'admin' ? 'admin' : 'teacher';
        insert(db(), 'users', ['name' => str_in($in, 'name', 100), 'username' => $username, 'pin_hash' => password_hash($pin, PASSWORD_DEFAULT), 'role' => $role, 'created_at' => now()]);
        out(['ok' => true]);

    case 'user_reset_pin':
        require_admin();
        $pin = (string)($in['pin'] ?? '');
        if (mb_strlen($pin) < 4 || mb_strlen($pin) > 64) fail('Mật khẩu / mã PIN cần từ 4 đến 64 ký tự');
        q('UPDATE users SET pin_hash = ? WHERE id = ?', [password_hash($pin, PASSWORD_DEFAULT), int_in($in, 'id')]);
        out(['ok' => true]);

    case 'user_delete':
        $u = require_admin();
        $id = int_in($in, 'id');
        if ($id === (int)$u['id']) fail('Không thể xóa chính mình');
        q('UPDATE classes SET teacher_id = ? WHERE teacher_id = ?', [$u['id'], $id]);
        q('DELETE FROM users WHERE id = ?', [$id]);
        out(['ok' => true]);

    // ---------------- Lớp & học sinh ----------------
    case 'classes':
        $u = require_teacher();
        $sql = 'SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count FROM classes c';
        out($u['role'] === 'admin' ? rows("$sql ORDER BY c.name") : rows("$sql WHERE c.teacher_id = ? ORDER BY c.name", [$u['id']]));

    case 'class_save':
        $u = require_teacher();
        $name = str_in($in, 'name', 60);
        if (!empty($in['id'])) { own_class($u, (int)$in['id']); q('UPDATE classes SET name = ? WHERE id = ?', [$name, (int)$in['id']]); $id = (int)$in['id']; }
        else $id = insert(db(), 'classes', ['name' => $name, 'teacher_id' => $u['id'], 'created_at' => now()]);
        out(['id' => $id]);

    case 'class_delete':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'id'));
        q('DELETE FROM submissions WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)', [$c['id']]);
        q('DELETE FROM submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE class_id = ?)', [$c['id']]);
        q('DELETE FROM assignments WHERE class_id = ?', [$c['id']]);
        q('DELETE FROM students WHERE class_id = ?', [$c['id']]);
        q('DELETE FROM classes WHERE id = ?', [$c['id']]);
        out(['ok' => true]);

    case 'students':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        $list = rows('SELECT id, name, code, level, is_sample FROM students WHERE class_id = ? ORDER BY name', [$c['id']]);
        $assignCount = (int)val('SELECT COUNT(*) FROM assignments WHERE class_id = ?', [$c['id']]);
        foreach ($list as &$s) {
            $r = row('SELECT COUNT(*) AS n, SUM(score) AS sc, SUM(total) AS tt FROM submissions WHERE student_id = ? AND assignment_id IN (SELECT id FROM assignments WHERE class_id = ?)', [$s['id'], $c['id']]);
            $s['done'] = (int)$r['n'];
            $s['assigned'] = $assignCount;
            $s['avg'] = $r['tt'] ? round(100 * $r['sc'] / $r['tt']) : null;
        }
        out($list);

    case 'students_add':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        $names = array_filter(array_map('trim', preg_split('/\r?\n/', (string)($in['names'] ?? ''))));
        if (!$names) fail('Nhập ít nhất một tên học sinh');
        $level = in_array($in['level'] ?? '', LEVELS, true) ? $in['level'] : 'thong-hieu';
        foreach ($names as $n) insert(db(), 'students', ['class_id' => $c['id'], 'name' => mb_substr($n, 0, 100), 'code' => new_student_code(db()), 'level' => $level, 'created_at' => now()]);
        out(['added' => count($names)]);

    case 'student_update':
        $u = require_teacher();
        $s = row('SELECT * FROM students WHERE id = ?', [int_in($in, 'id')]);
        if (!$s) fail('Không tìm thấy học sinh', 404);
        own_class($u, (int)$s['class_id']);
        q('UPDATE students SET name = ?, level = ? WHERE id = ?', [str_in($in, 'name', 100), level_in($in, false, false), $s['id']]);
        out(['ok' => true]);

    case 'student_newcode':
    case 'student_delete':
        $u = require_teacher();
        $s = row('SELECT * FROM students WHERE id = ?', [int_in($in, 'id')]);
        if (!$s) fail('Không tìm thấy học sinh', 404);
        own_class($u, (int)$s['class_id']);
        if ($action === 'student_newcode') { $code = new_student_code(db()); q('UPDATE students SET code = ? WHERE id = ?', [$code, $s['id']]); out(['code' => $code]); }
        q('DELETE FROM submissions WHERE student_id = ?', [$s['id']]);
        q('DELETE FROM students WHERE id = ?', [$s['id']]);
        out(['ok' => true]);

    // ---------------- Môn & chủ đề ----------------
    case 'catalog':
        require_teacher();
        out(['subjects' => rows('SELECT * FROM subjects ORDER BY name'), 'topics' => rows('SELECT t.*, (SELECT COUNT(*) FROM materials m WHERE m.topic_id = t.id) AS material_count, (SELECT COUNT(*) FROM questions x WHERE x.topic_id = t.id) AS question_count FROM topics t ORDER BY t.grade, t.name')]);

    case 'subject_save':
        require_teacher();
        $name = str_in($in, 'name', 100);
        if (!empty($in['id'])) { q('UPDATE subjects SET name = ? WHERE id = ?', [$name, (int)$in['id']]); out(['id' => (int)$in['id']]); }
        out(['id' => insert(db(), 'subjects', ['name' => $name])]);

    case 'subject_delete':
        require_teacher();
        $id = int_in($in, 'id');
        if (val('SELECT COUNT(*) FROM topics WHERE subject_id = ?', [$id])) fail('Hãy xóa các chủ đề của môn này trước');
        q('DELETE FROM subjects WHERE id = ?', [$id]);
        out(['ok' => true]);

    case 'topic_save':
        require_teacher();
        $name = str_in($in, 'name', 200);
        $grade = isset($in['grade']) && $in['grade'] !== '' ? (int)$in['grade'] : null;
        $subject = int_in($in, 'subject_id');
        if (!empty($in['id'])) { q('UPDATE topics SET name = ?, grade = ?, subject_id = ? WHERE id = ?', [$name, $grade, $subject, (int)$in['id']]); out(['id' => (int)$in['id']]); }
        out(['id' => insert(db(), 'topics', ['subject_id' => $subject, 'name' => $name, 'grade' => $grade])]);

    case 'topic_delete':
        require_teacher();
        $id = int_in($in, 'id');
        if (val('SELECT COUNT(*) FROM assignments WHERE topic_id = ?', [$id])) fail('Chủ đề đã được giao bài, hãy xóa bài giao trước');
        delete_material_files(db(), 'topic_id = ?', [$id]);
        q('DELETE FROM materials WHERE topic_id = ?', [$id]);
        q('DELETE FROM questions WHERE topic_id = ?', [$id]);
        q('DELETE FROM topics WHERE id = ?', [$id]);
        out(['ok' => true]);

    // ---------------- Học liệu ----------------
    case 'materials':
        require_teacher();
        out(rows('SELECT m.*, t.name AS topic_name, t.subject_id, s.name AS subject_name FROM materials m JOIN topics t ON t.id = m.topic_id JOIN subjects s ON s.id = t.subject_id ORDER BY m.id DESC'));

    case 'material_save':
        $u = require_teacher();
        $type = in_array($in['type'] ?? '', TYPES, true) ? $in['type'] : 'tu-lieu';
        $url = str_in($in, 'url', 1000, false);
        if ($url !== '' && !preg_match('~^https?://~i', $url)) fail('Đường dẫn phải bắt đầu bằng http:// hoặc https://');
        $file = (string)($in['file_path'] ?? '');
        if ($file !== '' && (!preg_match('~^uploads/[a-f0-9]{24}\.[a-z0-9]+$~', $file) || !is_file(__DIR__ . '/../' . $file))) fail('File tải lên không hợp lệ, hãy chọn lại file');
        $data = ['topic_id' => int_in($in, 'topic_id'), 'level' => level_in($in), 'type' => $type, 'title' => str_in($in, 'title'), 'url' => $url, 'content' => str_in($in, 'content', 20000, false),
                 'file_path' => $file ?: null, 'file_name' => $file ? str_in($in, 'file_name', 255, false) : null, 'file_size' => $file ? (int)filesize(__DIR__ . '/../' . $file) : null];
        if (!empty($in['id'])) {
            $id = (int)$in['id'];
            delete_material_files(db(), 'id = ? AND (file_path <> ? OR ? = \'\')', [$id, $file, $file]);
            q('UPDATE materials SET topic_id = ?, level = ?, type = ?, title = ?, url = ?, content = ?, file_path = ?, file_name = ?, file_size = ? WHERE id = ?', [...array_values($data), $id]);
            out(['id' => $id]);
        }
        out(['id' => insert(db(), 'materials', $data + ['created_by' => $u['id'], 'created_at' => now()])]);

    case 'material_delete':
        require_teacher();
        delete_material_files(db(), 'id = ?', [int_in($in, 'id')]);
        q('DELETE FROM materials WHERE id = ?', [int_in($in, 'id')]);
        out(['ok' => true]);

    // ---------------- Câu hỏi ----------------
    case 'questions':
        require_teacher();
        $list = rows('SELECT x.*, t.name AS topic_name, t.subject_id, s.name AS subject_name FROM questions x JOIN topics t ON t.id = x.topic_id JOIN subjects s ON s.id = t.subject_id ORDER BY x.id DESC');
        foreach ($list as &$r) { $r['options'] = json_decode($r['options'], true); $r['answer_data'] = json_decode((string)$r['answer_data'], true); }
        out($list);

    case 'question_save':
        $u = require_teacher();
        $data = question_data($in);
        if (!empty($in['id'])) {
            q('UPDATE questions SET topic_id = ?, level = ?, qtype = ?, text = ?, context = ?, options = ?, answer = ?, answer_data = ?, explanation = ? WHERE id = ?', [...array_values($data), (int)$in['id']]);
            out(['id' => (int)$in['id']]);
        }
        out(['id' => insert(db(), 'questions', $data + ['created_by' => $u['id'], 'created_at' => now()])]);

    case 'parse_docx':
        require_teacher();
        $file = (string)($in['file_path'] ?? '');
        if (!preg_match('~^uploads/[a-f0-9]{24}\.docx$~', $file) || !is_file(__DIR__ . '/../' . $file)) fail('Hãy chọn file Word dạng .docx');
        try { $items = parse_quiz_docx(__DIR__ . '/../' . $file); }
        catch (RuntimeException $e) { fail($e->getMessage()); }
        if (!$items) fail('Không tìm thấy câu hỏi nào. Mỗi câu cần bắt đầu bằng "Câu 1.", "Câu 2."… (xem file mẫu).');
        out(['items' => $items]);

    case 'questions_import':
        $u = require_teacher();
        $items = (array)($in['items'] ?? []);
        if (!$items || count($items) > 500) fail('Không có câu hỏi để nhập');
        $rows = [];
        foreach ($items as $i => $it) {
            if (!is_array($it)) continue;
            try { $rows[] = question_data($it + ['topic_id' => $in['topic_id'] ?? 0, 'level' => $in['level'] ?? '']); }
            catch (Throwable $e) { throw $e; }
        }
        db()->beginTransaction();
        foreach ($rows as $r) insert(db(), 'questions', $r + ['created_by' => $u['id'], 'created_at' => now()]);
        db()->commit();
        out(['added' => count($rows)]);

    case 'question_delete':
        require_teacher();
        q('DELETE FROM questions WHERE id = ?', [int_in($in, 'id')]);
        out(['ok' => true]);

    // ---------------- Giao bài ----------------
    case 'assignments':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        out(rows('SELECT a.*, t.name AS topic_name, s.name AS subject_name, (SELECT COUNT(*) FROM submissions x WHERE x.assignment_id = a.id) AS done_count, (SELECT COUNT(*) FROM students st WHERE st.class_id = a.class_id) AS student_count
                  FROM assignments a JOIN topics t ON t.id = a.topic_id JOIN subjects s ON s.id = t.subject_id WHERE a.class_id = ? ORDER BY a.id DESC', [$c['id']]));

    case 'assignment_save':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        $topic = int_in($in, 'topic_id');
        if (!val('SELECT 1 FROM topics WHERE id = ?', [$topic])) fail('Chủ đề không tồn tại');
        $due = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['due_date'] ?? '')) ? $in['due_date'] : null;
        $id = insert(db(), 'assignments', ['class_id' => $c['id'], 'topic_id' => $topic, 'level' => level_in($in, true), 'note' => str_in($in, 'note', 2000, false), 'due_date' => $due, 'created_by' => $u['id'], 'created_at' => now()]);
        out(['id' => $id]);

    case 'assignment_delete':
        $u = require_teacher();
        $a = row('SELECT * FROM assignments WHERE id = ?', [int_in($in, 'id')]);
        if (!$a) fail('Không tìm thấy bài giao', 404);
        own_class($u, (int)$a['class_id']);
        q('DELETE FROM submissions WHERE assignment_id = ?', [$a['id']]);
        q('DELETE FROM assignments WHERE id = ?', [$a['id']]);
        out(['ok' => true]);

    // ---------------- Tổng quan & báo cáo ----------------
    case 'dashboard':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        $students = rows('SELECT * FROM students WHERE class_id = ?', [$c['id']]);
        $assignments = rows('SELECT a.id, a.topic_id FROM assignments a WHERE a.class_id = ?', [$c['id']]);
        $nS = count($students); $nA = count($assignments);
        $done = (int)val('SELECT COUNT(*) FROM submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE class_id = ?)', [$c['id']]);
        $complete = 0;
        if ($nA) foreach ($students as $s) {
            if ((int)val('SELECT COUNT(DISTINCT assignment_id) FROM submissions WHERE student_id = ? AND assignment_id IN (SELECT id FROM assignments WHERE class_id = ?)', [$s['id'], $c['id']]) >= $nA) $complete++;
        }
        $topicId = !empty($in['topic_id']) ? (int)$in['topic_id'] : (int)($assignments ? end($assignments)['topic_id'] : val('SELECT id FROM topics ORDER BY id LIMIT 1'));
        $topic = $topicId ? row('SELECT t.id, t.name, s.name AS subject_name, s.id AS subject_id FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE t.id = ?', [$topicId]) : null;
        $groups = array_fill_keys(LEVELS, 0);
        foreach ($students as $s) $groups[$topic ? student_topic_level($s, (int)$topic['id']) : $s['level']]++;
        out([
            'students' => $nS, 'assignments' => $nA, 'submissions' => $done,
            'completeStudents' => $complete,
            'progress' => $nS && $nA ? round(100 * $complete / $nS) : 0,
            'completionRate' => $nS && $nA ? round(100 * $done / ($nS * $nA)) : 0,
            'topic' => $topic, 'groups' => $groups,
        ]);

    case 'report':
        $u = require_teacher();
        $c = own_class($u, int_in($in, 'class_id'));
        $assignments = rows('SELECT a.id, a.level, a.due_date, t.name AS topic_name, s.name AS subject_name FROM assignments a JOIN topics t ON t.id = a.topic_id JOIN subjects s ON s.id = t.subject_id WHERE a.class_id = ? ORDER BY a.id', [$c['id']]);
        $students = rows('SELECT id, name, code FROM students WHERE class_id = ? ORDER BY name', [$c['id']]);
        $subs = rows('SELECT x.assignment_id, x.student_id, x.score, x.total, x.level, x.completed_at FROM submissions x JOIN assignments a ON a.id = x.assignment_id WHERE a.class_id = ? ORDER BY x.completed_at', [$c['id']]);
        $cells = [];
        foreach ($subs as $x) $cells[$x['student_id'] . '-' . $x['assignment_id']] = $x;
        out(['class' => $c, 'assignments' => $assignments, 'students' => $students, 'cells' => (object)$cells]);

    case 'clear_sample':
        require_admin();
        clear_sample(db());
        out(['ok' => true]);

    // ---------------- Phía học sinh ----------------
    case 'my_assignments':
        $s = current_student($in);
        $list = rows('SELECT a.*, t.name AS topic_name, sj.name AS subject_name FROM assignments a JOIN topics t ON t.id = a.topic_id JOIN subjects sj ON sj.id = t.subject_id WHERE a.class_id = ? ORDER BY a.id DESC', [$s['class_id']]);
        foreach ($list as &$a) {
            $a['my_level'] = assignment_level($a, $s);
            $a['submission'] = row('SELECT score, total, completed_at FROM submissions WHERE assignment_id = ? AND student_id = ? ORDER BY id DESC LIMIT 1', [$a['id'], $s['id']]);
        }
        $cls = row('SELECT name FROM classes WHERE id = ?', [$s['class_id']]);
        out(['student' => ['id' => $s['id'], 'name' => $s['name'], 'class_name' => $cls['name'], 'preview' => $s['preview']], 'assignments' => $list]);

    case 'assignment_open':
        $s = current_student($in);
        $a = row('SELECT a.*, t.name AS topic_name, sj.name AS subject_name FROM assignments a JOIN topics t ON t.id = a.topic_id JOIN subjects sj ON sj.id = t.subject_id WHERE a.id = ? AND a.class_id = ?', [int_in($in, 'id'), $s['class_id']]);
        if (!$a) fail('Không tìm thấy bài', 404);
        $level = assignment_level($a, $s);
        [$materials, $qs] = content_for((int)$a['topic_id'], $level);
        $qs = array_map(fn($x) => ['id' => $x['id'], 'qtype' => $x['qtype'] ?: 'mcq', 'text' => $x['text'], 'context' => $x['context'], 'options' => json_decode($x['options'], true)], $qs);
        out(['assignment' => $a, 'level' => $level, 'materials' => $materials, 'questions' => $qs]);

    case 'submit':
        $s = current_student($in);
        $a = row('SELECT * FROM assignments WHERE id = ? AND class_id = ?', [int_in($in, 'id'), $s['class_id']]);
        if (!$a) fail('Không tìm thấy bài', 404);
        $level = assignment_level($a, $s);
        [, $qs] = content_for((int)$a['topic_id'], $level);
        $answers = (array)($in['answers'] ?? []);
        $points = 0.0; $result = [];
        foreach ($qs as $x) {
            [$pts, $chosen, $key] = score_question($x, $answers[$x['id']] ?? null);
            $points += $pts;
            $result[] = ['id' => $x['id'], 'qtype' => $x['qtype'] ?: 'mcq', 'chosen' => $chosen, 'answer' => $key, 'points' => $pts, 'correct' => $pts >= 1, 'explanation' => $x['explanation']];
        }
        // Lưu theo đơn vị 1/100 điểm để chấm được điểm lẻ của câu đúng sai
        $score = (int)round($points * 100);
        $total = count($qs) * 100;
        if (!$s['preview']) {
            insert(db(), 'submissions', ['assignment_id' => $a['id'], 'student_id' => $s['id'], 'level' => $level, 'score' => $score, 'total' => $total, 'answers' => json_encode($answers), 'completed_at' => now()]);
        }
        out(['score' => $score, 'total' => $total, 'points' => round($points, 2), 'count' => count($qs), 'result' => $result, 'saved' => !$s['preview']]);

    default:
        fail('Không rõ yêu cầu: ' . $action, 404);
    }
} catch (PDOException $e) {
    error_log($e->getMessage());
    fail('Lỗi cơ sở dữ liệu. Vui lòng thử lại.', 500);
}
