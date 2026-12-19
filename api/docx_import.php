<?php
/**
 * Đọc đề trắc nghiệm từ file Word (.docx) theo mẫu chung:
 *  - PHẦN I  (nhiều phương án): "Câu 1. ..." + "A. ..." "B. ..." "C. ..." "D. ..." — GẠCH CHÂN phương án đúng.
 *  - PHẦN II (đúng sai):        "Câu 1. ..." + "a) ..." "b) ..." "c) ..." "d) ..." — GẠCH CHÂN các ý ĐÚNG, ý không gạch chân là SAI.
 *  - PHẦN III (trả lời ngắn):   "Câu 1. ..." + dòng "Đáp án: 12,5" (nhiều đáp án chấp nhận được cách nhau bằng dấu ;).
 *  - Đoạn dùng chung: "Đọc thông tin sau và trả lời câu 11, câu 12." + đoạn văn → gắn vào các câu đó.
 * Không có tiêu đề PHẦN thì tự đoán dạng câu theo phương án A–D / a)–d) / Đáp án.
 */

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Trả về danh sách đoạn văn: [['text' => string, 'u' => bool[] (gạch chân theo từng ký tự)], ...] */
function docx_paragraphs(string $file): array {
    if (!class_exists('ZipArchive')) throw new RuntimeException('Hosting chưa bật PHP extension "zip" (hPanel → PHP Configuration → PHP extensions).');
    $zip = new ZipArchive();
    if ($zip->open($file) !== true) throw new RuntimeException('Không mở được file. Hãy lưu đề dưới dạng .docx (Word 2007 trở lên).');
    $xml = $zip->getFromName('word/document.xml');
    $zip->close();
    if ($xml === false) throw new RuntimeException('File không phải tài liệu Word hợp lệ.');

    $dom = new DOMDocument();
    $dom->loadXML($xml, LIBXML_NONET | LIBXML_COMPACT | LIBXML_PARSEHUGE);
    $xp = new DOMXPath($dom);
    $xp->registerNamespace('w', W_NS);

    // Kiểu đoạn (style) có gạch chân sẵn
    $out = [];
    foreach ($xp->query('//w:body//w:p') as $p) {
        $text = ''; $u = [];
        foreach ($xp->query('.//w:r | .//w:hyperlink/w:r', $p) as $r) {
            if ($r->parentNode && $r->parentNode->localName === 'hyperlink' && $r->parentNode->parentNode !== $p) continue;
            $under = false;
            $uNode = $xp->query('./w:rPr/w:u', $r)->item(0);
            if ($uNode) {
                $val = $uNode->getAttributeNS(W_NS, 'val');
                $under = $val !== 'none' && $val !== '0';
            }
            foreach ($r->childNodes as $c) {
                $t = '';
                if ($c->localName === 't') $t = $c->textContent;
                elseif ($c->localName === 'tab') $t = "\t";
                elseif ($c->localName === 'br') $t = "\n";
                if ($t === '') continue;
                $text .= $t;
                $n = mb_strlen($t);
                for ($i = 0; $i < $n; $i++) $u[] = $under;
            }
        }
        if (trim($text) !== '') $out[] = ['text' => $text, 'u' => $u];
    }
    return $out;
}

/** Có ký tự chữ/số nào trong đoạn [start, start+len) được gạch chân không */
function seg_underlined(array $para, int $start, int $len): bool {
    for ($i = $start; $i < $start + $len; $i++) {
        if (!empty($para['u'][$i])) {
            $ch = mb_substr($para['text'], $i, 1);
            if (preg_match('/[\p{L}\p{N}]/u', $ch)) return true;
        }
    }
    return false;
}

function clean_text(string $s): string {
    return trim(preg_replace('/[ \t\x{00A0}]+/u', ' ', $s));
}

/** Tách các phương án A. B. C. D. trong một đoạn (có thể nhiều phương án trên một dòng) */
function split_options(array $para): array {
    $text = $para['text'];
    // Phương án đứng đầu dòng, hoặc sau dấu Tab / từ 2 khoảng trắng trở lên; các chữ cái phải theo thứ tự A, B, C, D
    if (!preg_match_all('/(?:^|\t| {2,}|\x{00A0}{2,})([A-D])\s*[.)]\s/u', $text . ' ', $m, PREG_OFFSET_CAPTURE)) return [];
    $res = [];
    $starts = [];
    $expect = null;
    foreach ($m[1] as $g) {
        if ($expect !== null && $g[0] !== $expect) continue;
        $starts[] = [$g[0], mb_strlen(substr($text, 0, $g[1]))];
        $expect = chr(ord($g[0]) + 1);
    }
    if (!$starts) return [];
    // Chỉ nhận khi phương án đầu tiên nằm ở đầu đoạn
    if (trim(mb_substr($text, 0, $starts[0][1])) !== '') return [];
    for ($k = 0; $k < count($starts); $k++) {
        [$letter, $pos] = $starts[$k];
        $end = $k + 1 < count($starts) ? $starts[$k + 1][1] : mb_strlen($text);
        $seg = mb_substr($text, $pos, $end - $pos);
        $body = preg_replace('/^[A-D]\s*[.)]\s*/u', '', $seg);
        $res[] = ['letter' => $letter, 'text' => clean_text($body), 'u' => seg_underlined($para, $pos, $end - $pos)];
    }
    return $res;
}

function parse_quiz_docx(string $file): array {
    $paras = docx_paragraphs($file);
    $questions = [];
    $section = null;        // mcq | tf | short | null (tự đoán)
    $cur = null;            // câu đang đọc
    $pendingCtx = null;     // ['nums' => [..], 'text' => '', 'section' => ..]
    $ctxCollect = false;
    $ctxBySection = [];

    $flush = function () use (&$cur, &$questions) {
        if ($cur) $questions[] = $cur;
        $cur = null;
    };

    foreach ($paras as $para) {
        $line = clean_text(str_replace("\n", ' ', $para['text']));
        if ($line === '') continue;

        if (preg_match('/^-*\s*HẾT\s*-*$/iu', $line) || preg_match('/^-{3,}.*HẾT/iu', $line)) { $flush(); break; }

        // Tiêu đề phần
        if (preg_match('/^PHẦN\s+([IVX]+|\d+)\b/iu', $line, $m)) {
            $flush(); $ctxCollect = false;
            $low = mb_strtolower($line);
            $num = strtoupper($m[1]);
            if (str_contains($low, 'đúng sai') || str_contains($low, 'đúng/sai') || str_contains($low, 'đúng – sai') || str_contains($low, 'đúng - sai')) $section = 'tf';
            elseif (str_contains($low, 'trả lời ngắn') || str_contains($low, 'điền')) $section = 'short';
            elseif (str_contains($low, 'phương án') || str_contains($low, 'nhiều lựa chọn')) $section = 'mcq';
            else $section = ['I' => 'mcq', '1' => 'mcq', 'II' => 'tf', '2' => 'tf', 'III' => 'short', '3' => 'short'][$num] ?? null;
            continue;
        }
        // Đoạn thông tin dùng chung cho nhiều câu
        if (preg_match('/^Đọc .*?(?:trả lời|làm) (?:các )?câu\s*(.+)$/iu', $line, $m) && !preg_match('/^Câu\s+\d+/u', $line)) {
            $flush();
            preg_match_all('/\d+/', $m[1], $nums);
            $nums = array_map('intval', $nums[0]);
            if (preg_match('/(\d+)\s*(?:đến|-|–)\s*(?:câu\s*)?(\d+)/iu', $m[1], $r)) $nums = range((int)$r[1], (int)$r[2]);
            $pendingCtx = ['nums' => $nums, 'text' => ''];
            $ctxCollect = true;
            continue;
        }
        // Bắt đầu câu hỏi
        if (preg_match('/^Câu\s+(\d+)\s*[.:)]?\s*(.*)$/su', $line, $m)) {
            $flush();
            $ctxCollect = false;
            if ($pendingCtx) $ctxBySection[$section ?? 'any'][] = $pendingCtx;
            $pendingCtx = null;
            $num = (int)$m[1];
            $context = '';
            foreach ($ctxBySection[$section ?? 'any'] ?? [] as $c) if (in_array($num, $c['nums'], true)) $context = trim($c['text']);
            $cur = ['number' => $num, 'section' => $section, 'text' => clean_text($m[2]), 'context' => $context, 'options' => [], 'items' => [], 'answers' => []];
            continue;
        }
        if ($ctxCollect && $pendingCtx) { $pendingCtx['text'] .= ($pendingCtx['text'] ? "\n" : '') . $line; continue; }
        if (!$cur) continue; // phần đầu đề, hướng dẫn…

        // Dòng đáp án
        if (preg_match('/^(?:Đáp án|ĐA|Trả lời|Kết quả)\s*[:.]\s*(.+)$/iu', $line, $m)) {
            $cur['answers'] = array_values(array_filter(array_map('trim', preg_split('/[;|]/u', $m[1])), fn($x) => $x !== ''));
            continue;
        }
        // Phương án A–D
        if ($cur['section'] !== 'tf' && ($opts = split_options($para))) { foreach ($opts as $o) $cur['options'][] = $o; continue; }
        // Ý a)–d)
        if ($cur['section'] !== 'mcq' && preg_match('/^([a-dđ])\s*\)\s*(.*)$/u', $line, $m)) {
            preg_match('/^\s*[a-dđ]\s*\)\s*/u', $para['text'], $mk);
            $skip = mb_strlen($mk[0] ?? '');
            $cur['items'][] = ['letter' => $m[1], 'text' => clean_text($m[2]), 'u' => seg_underlined($para, $skip, mb_strlen($para['text']) - $skip)];
            continue;
        }
        // Nối tiếp nội dung câu hỏi
        $cur['text'] .= ($cur['text'] === '' ? '' : "\n") . $line;
    }
    $flush();

    // Chuẩn hoá về dạng lưu trong ngân hàng câu hỏi
    $out = [];
    foreach ($questions as $q) {
        $type = $q['section'] ?? ($q['options'] ? 'mcq' : ($q['items'] ? 'tf' : 'short'));
        $item = ['number' => $q['number'], 'qtype' => $type, 'text' => trim($q['text']), 'context' => $q['context'], 'warning' => ''];
        if ($type === 'mcq') {
            $item['options'] = array_map(fn($o) => $o['text'], $q['options']);
            $correct = array_keys(array_filter($q['options'], fn($o) => $o['u']));
            if (!$correct && $q['answers'] && preg_match('/^[A-D]$/i', $q['answers'][0])) $correct = [ord(strtoupper($q['answers'][0])) - 65];
            $item['answer'] = $correct ? $correct[0] : -1;
            if (count($q['options']) < 2) $item['warning'] = 'Không tìm thấy các phương án A, B, C, D';
            elseif (!$correct) $item['warning'] = 'Chưa gạch chân phương án đúng';
            elseif (count($correct) > 1) $item['warning'] = 'Có nhiều phương án được gạch chân, đang lấy phương án đầu tiên';
        } elseif ($type === 'tf') {
            $item['options'] = array_map(fn($o) => $o['text'], $q['items']);
            $flags = array_map(fn($o) => $o['u'], $q['items']);
            // Cho phép ghi đáp án dạng "Đ S Đ Đ" hoặc "a-Đ, b-S, ..."
            if (!in_array(true, $flags, true) && $q['answers']) {
                preg_match_all('/(?<![\p{L}])(Đúng|Sai|Đ|S)(?![\p{L}])/iu', implode(' ', $q['answers']), $mm);
                if (count($mm[1]) === count($flags)) $flags = array_map(fn($x) => in_array(mb_strtolower($x), ['đ', 'đúng'], true), $mm[1]);
            }
            $item['answer_data'] = $flags;
            if (count($q['items']) < 2) $item['warning'] = 'Không tìm thấy các ý a), b), c), d)';
            elseif (!in_array(true, $flags, true)) $item['warning'] = 'Không có ý nào được gạch chân (đang coi tất cả là Sai)';
        } else {
            $item['options'] = [];
            $item['answer_data'] = $q['answers'];
            if (!$q['answers']) $item['warning'] = 'Thiếu dòng "Đáp án: ..."';
        }
        $out[] = $item;
    }
    return $out;
}

/** Chuẩn hoá câu trả lời ngắn để so sánh: bỏ khoảng trắng, chữ thường, dấu phẩy thập phân = dấu chấm */
function normalize_short(string $s): string {
    $s = mb_strtolower(trim($s));
    $s = preg_replace('/\s+/u', '', $s);
    $s = str_replace(',', '.', $s);
    $s = rtrim($s, '.');
    if (preg_match('/^-?\d+\.\d+$/', $s)) $s = rtrim(rtrim($s, '0'), '.');
    return $s;
}

/** Điểm một câu (0..1). Đúng sai theo cách tính của đề thi tốt nghiệp: 1 ý 0,1; 2 ý 0,25; 3 ý 0,5; 4 ý 1. */
function score_question(array $q, $given): array {
    $type = $q['qtype'] ?: 'mcq';
    if ($type === 'tf') {
        $key = json_decode((string)$q['answer_data'], true) ?: [];
        $n = count($key); $k = 0; $chosen = [];
        foreach ($key as $i => $v) {
            $g = is_array($given) && array_key_exists($i, $given) ? $given[$i] : null;
            $g = $g === null || $g === '' ? null : filter_var($g, FILTER_VALIDATE_BOOLEAN);
            $chosen[] = $g;
            if ($g !== null && $g === (bool)$v) $k++;
        }
        $pts = $n === 4 ? [0, 0.1, 0.25, 0.5, 1][$k] : ($n ? $k / $n : 0);
        return [$pts, $chosen, $key];
    }
    if ($type === 'short') {
        $key = json_decode((string)$q['answer_data'], true) ?: [];
        $g = is_scalar($given) ? (string)$given : '';
        $ok = $g !== '' && in_array(normalize_short($g), array_map('normalize_short', $key), true);
        return [$ok ? 1 : 0, $g, $key];
    }
    $chosen = is_numeric($given) ? (int)$given : -1;
    return [$chosen === (int)$q['answer'] ? 1 : 0, $chosen, (int)$q['answer']];
}
