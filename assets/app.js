/* Ngân hàng học liệu số THPT — giao diện (không cần build, chạy thẳng trên hosting) */
(() => {
'use strict';

// ---------------------------------------------------------------- tiện ích
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = document.getElementById('app');

async function api(action, data = {}) {
  const res = await fetch('api/', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...data }),
  });
  let body;
  try { body = await res.json(); } catch { throw new Error('Máy chủ không phản hồi đúng. Kiểm tra lại PHP trên hosting.'); }
  if (!res.ok) {
    if (res.status === 401 && !['login', 'student_login', 'state'].includes(action)) { state.user = null; state.student = null; route(); }
    throw new Error(body.error || 'Có lỗi xảy ra');
  }
  return body;
}

function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

const LEVELS = {
  'nhan-biet':  { name: 'Nhận biết',  color: '#1e4766' },
  'thong-hieu': { name: 'Thông hiểu', color: '#2bb39a' },
  'van-dung':   { name: 'Vận dụng',   color: '#f5c04f' },
};
const ALL_LEVEL = { name: 'Tất cả cấp độ', color: '#7fcfbf' };
const TYPES = {
  'bai-giang': 'Bài giảng', 'ke-hoach': 'Kế hoạch bài dạy', 'video': 'Video',
  'phieu-hoc-tap': 'Phiếu học tập', 'de-kiem-tra': 'Đề kiểm tra', 'tu-lieu': 'Tư liệu tham khảo',
};
const levelInfo = (l) => (l === 'tat-ca' ? ALL_LEVEL : LEVELS[l] || { name: l, color: '#9aa9b3' });
const levelPill = (l) => l === 'auto'
  ? '<span class="pill" style="background:#eef2f4">Theo năng lực</span>'
  : `<span class="pill" style="background:${levelInfo(l).color}22"><span class="dot" style="background:${levelInfo(l).color}"></span>${levelInfo(l).name}</span>`;
/* opts: { auto: thêm "Tự động theo năng lực", all: thêm "Tất cả cấp độ" } */
const levelOptions = (sel, opts = {}) => (opts.auto ? `<option value="auto" ${sel === 'auto' ? 'selected' : ''}>Tự động theo năng lực từng em</option>` : '') +
  (opts.all ? `<option value="tat-ca" ${sel === 'tat-ca' ? 'selected' : ''}>Tất cả cấp độ (Nhận biết, Thông hiểu, Vận dụng)</option>` : '') +
  Object.entries(LEVELS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v.name}</option>`).join('');
const fmtSize = (b) => (!b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const fileExt = (n) => (String(n || '').split('.').pop() || '').toLowerCase();
const fmtDate = (d) => d ? d.slice(0, 10).split('-').reverse().join('/') : '';

// ---------------------------------------------------------------- biểu tượng
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.6.2 4.5 1.9 5 5.4"/>',
  file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h7M9 9h3"/>',
  chart: '<path d="M4 20h16"/><path d="M7 20v-5M11 20V9M15 20v-7M19 20V5"/>',
  book: '<path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  role: '<circle cx="7" cy="6" r="2.5"/><path d="M4 13c0-2 1.3-3.5 3-3.5h3"/><path d="M13 6h7M13 10h5"/><circle cx="7" cy="17" r="2.5"/><path d="M13 17h7"/>',
  key: '<circle cx="7.5" cy="15.5" r="4"/><path d="m10.5 12.5 9-9M16 7l2.5 2.5M18.5 4.5 21 7"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/><path d="M22 9v6"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m8.5 13 2.5 2.5 4.5-5"/>',
  bars: '<path d="M3 21h18"/><path d="M5 21v-6h3v6M10.5 21v-9h3v9M16 21V8h3v13"/><path d="m4 11 5-5 4 3 7-6"/><path d="M17 3h3v3"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  send: '<path d="M21 3 10 14"/><path d="M21 3 14.5 21 10 14 3 9.5z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  signal: '<path d="M5 20v-3M9.5 20v-6M14 20v-9M18.5 20V5"/>',
  filePlus: '<path d="M6 3h8l5 5v6"/><path d="M14 3v5h5"/><path d="M6 3v18h7"/><path d="M18 16v6M15 19h6"/><path d="M9 12h5M9 16h2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
  headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.5-2 2.5-5 2.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  paperclip: '<path d="M20 11.5 12.5 19a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7L10.2 16.7a1.7 1.7 0 0 1-2.4-2.4L14.5 7.6"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
};
const ic = (n, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24">${P[n]}</svg>`;

const LOGO = `<svg viewBox="0 0 56 56" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
  <path d="M4 14c7-4 15-4 24 2v30c-9-6-17-6-24-2z"/><path d="M52 14c-7-4-15-4-24 2v30c9-6 17-6 24-2z"/>
  <path d="M41 9l5-4" stroke="#2bb39a"/><rect x="46" y="3" width="4" height="4" fill="#2bb39a" stroke="none"/></svg>`;
const BRAND = `<a class="brand" href="#/">${LOGO}<div><div class="brand-name">Ngân hàng<br>học liệu số</div><span class="badge-thpt">THPT</span></div></a>`;
const WAVE = `<svg viewBox="0 0 270 90" preserveAspectRatio="none"><path d="M0 40 C60 10 120 70 190 40 S270 20 270 20 V90 H0z" fill="#2a6a7c" opacity=".55"/><path d="M0 62 C70 40 130 90 200 62 S270 52 270 52 V90 H0z" fill="#1f9a84"/></svg>`;
const BOOKS = `<svg class="books" viewBox="0 0 110 110"><path d="M30 0h80v80C80 70 50 40 30 0z" fill="#ddf1ec"/>
  <rect x="24" y="66" width="56" height="12" rx="4" fill="#f5c04f"/><rect x="28" y="52" width="52" height="11" rx="4" fill="#1f9a84"/>
  <rect x="26" y="40" width="54" height="10" rx="4" fill="#2bb39a"/><rect x="30" y="28" width="50" height="10" rx="4" fill="#1f9a84"/>
  <path d="M58 26c-2-8 2-14 8-16 1 7-2 12-8 16z" fill="#2bb39a"/><path d="M28 70h48M32 57h44M30 45h46M34 33h42" stroke="#fff" stroke-width="1.6" opacity=".7"/></svg>`;

// ---------------------------------------------------------------- trạng thái
const state = {
  boot: null, user: null, student: null,
  classes: [], classId: Number(localStorage.getItem('classId')) || null,
  catalog: null,
};
const currentClass = () => state.classes.find((c) => c.id == state.classId);

async function loadClasses() {
  state.classes = await api('classes');
  if (!currentClass()) state.classId = state.classes[0]?.id ?? null;
}
async function loadCatalog() { state.catalog = await api('catalog'); return state.catalog; }

function classPicker() {
  if (!state.classes.length) return `<button class="btn" data-act="new-class">${ic('plus')} Tạo lớp đầu tiên</button>`;
  return `<label class="class-picker">${ic('users')}<select id="class-select">${state.classes.map((c) =>
    `<option value="${c.id}" ${c.id == state.classId ? 'selected' : ''}>Lớp ${esc(c.name)}</option>`).join('')}</select></label>`;
}

// ---------------------------------------------------------------- modal
function modal(title, bodyHtml, { okText = 'Lưu', onOk, wide = false, noFooter = false } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<form class="modal" style="${wide ? 'max-width:820px' : ''}"><header><h3>${esc(title)}</h3><button type="button" class="x" data-close>${ic('x')}</button></header>
    <div class="body">${bodyHtml}</div>${noFooter ? '' : `<footer><button type="button" class="btn ghost" data-close>Hủy</button><button class="btn">${esc(okText)}</button></footer>`}</form>`;
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  $('form', bg).addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onOk) return close();
    const btn = $('footer .btn:not(.ghost)', bg); btn.disabled = true;
    try { if ((await onOk(new FormData(e.target), bg)) !== false) close(); }
    catch (err) { toast(err.message, true); }
    finally { btn.disabled = false; }
  });
  document.body.appendChild(bg);
  $('input, textarea, select', bg)?.focus();
  return bg;
}
const confirmBox = (msg, okText = 'Xóa') => new Promise((resolve) => {
  const m = modal('Xác nhận', `<p style="margin:0">${esc(msg)}</p>`, { okText, onOk: () => resolve(true) });
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) resolve(false); });
});
const formObj = (fd) => Object.fromEntries(fd.entries());

// ---------------------------------------------------------------- định tuyến
const TEACHER_PAGES = {
  'tong-quan': { title: 'Bảng điều khiển giáo viên', nav: 'Tổng quan', icon: 'home', render: pageDashboard, needClass: true },
  'hoc-sinh': { title: 'Học sinh', nav: 'Học sinh', icon: 'users', render: pageStudents, needClass: true },
  'giao-bai': { title: 'Giao bài', nav: 'Giao bài', icon: 'file', render: pageAssign, needClass: true },
  'bao-cao': { title: 'Báo cáo', nav: 'Báo cáo', icon: 'chart', render: pageReport, needClass: true },
  'hoc-lieu': { title: 'Học liệu', nav: 'Học liệu', icon: 'book', render: pageMaterials, group: true },
  'cau-hoi': { title: 'Ngân hàng câu hỏi', nav: 'Câu hỏi', icon: 'help', render: pageQuestions },
  'thu-vai': { title: 'Thử vai học sinh', nav: 'Thử vai học sinh', icon: 'role', render: pageRolePlay, needClass: true },
  'tai-khoan': { title: 'Tài khoản', nav: 'Tài khoản', icon: 'key', render: pageAccount },
};

window.addEventListener('hashchange', () => route());

async function boot() {
  try {
    state.boot = await api('state');
  } catch (e) {
    app.innerHTML = `<div class="stu-main"><div class="card"><h2>Không kết nối được máy chủ</h2><p class="muted">${esc(e.message)}</p></div></div>`;
    return;
  }
  if (state.boot.resetFor) setTimeout(() => modal('Đã đặt lại mật khẩu', `<p style="margin:0">Mật khẩu của tài khoản quản trị <b>${esc(state.boot.resetFor)}</b> đã được đổi thành nội dung trong file bạn tạo. File đó đã tự xóa.</p><p style="margin:0">Hãy đăng nhập với tên <b>${esc(state.boot.resetFor)}</b> và mật khẩu mới.</p>`, { noFooter: true }), 300);
  state.user = state.boot.user;
  state.student = state.boot.student;
  if (state.user) await loadClasses();
  route();
}

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (state.boot.setup) return renderSetup();
  if (state.student && !state.user) return renderStudentApp(null, parts);
  if (!state.user) return renderLogin();
  if (parts[0] === 'thu-vai' && parts[1]) return renderStudentApp(Number(parts[1]), parts.slice(2));
  const key = TEACHER_PAGES[parts[0]] ? parts[0] : 'tong-quan';
  renderShell(key);
}

// ---------------------------------------------------------------- màn hình thiết lập & đăng nhập
const AUTH_ART = `<svg class="auth-art" viewBox="0 0 520 330" fill="none">
  <defs>
    <linearGradient id="cA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a7f99"/><stop offset="1" stop-color="#2e5f78"/></linearGradient>
    <linearGradient id="cB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe6ee"/><stop offset="1" stop-color="#8fb9c9"/></linearGradient>
    <linearGradient id="cC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcebf0"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#2bb39a" stop-opacity=".55"/><stop offset="1" stop-color="#2bb39a" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="250" cy="200" rx="215" ry="62" stroke="#a9cbd8" stroke-width="2" stroke-dasharray="6 7" opacity=".8"/>
  <circle cx="72" cy="175" r="6" fill="#2bd4b0"/><circle cx="453" cy="160" r="7" fill="#f5c04f"/><circle cx="365" cy="245" r="6" fill="#2bd4b0"/>
  <g transform="rotate(5 380 90)"><rect x="285" y="20" width="200" height="130" rx="14" fill="url(#cA)" opacity=".9"/>
    <rect x="440" y="60" width="10" height="28" rx="2" fill="#bfe0ea"/><rect x="456" y="48" width="10" height="40" rx="2" fill="#bfe0ea"/><rect x="424" y="72" width="10" height="16" rx="2" fill="#bfe0ea"/>
    <rect x="305" y="105" width="120" height="8" rx="4" fill="#6f9fb4"/><rect x="305" y="122" width="90" height="8" rx="4" fill="#6f9fb4"/></g>
  <g transform="rotate(4 330 140)"><rect x="235" y="70" width="190" height="125" rx="14" fill="url(#cB)"/>
    <circle cx="270" cy="105" r="16" fill="#2bb39a" opacity=".85"/><path d="m262 105 6 6 11-12" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="298" y="96" width="100" height="7" rx="3.5" fill="#fff" opacity=".85"/><rect x="298" y="110" width="70" height="7" rx="3.5" fill="#fff" opacity=".7"/>
    <rect x="255" y="140" width="150" height="7" rx="3.5" fill="#fff" opacity=".6"/><rect x="255" y="155" width="120" height="7" rx="3.5" fill="#fff" opacity=".5"/></g>
  <g transform="rotate(4 230 200)"><rect x="125" y="120" width="225" height="150" rx="16" fill="url(#cC)"/>
    <rect x="145" y="140" width="90" height="62" rx="9" fill="#2bb39a"/><circle cx="190" cy="171" r="17" fill="#fff"/><path d="m185 162 14 9-14 9z" fill="#2bb39a"/>
    <rect x="248" y="146" width="82" height="7" rx="3.5" fill="#9fc3cf"/><rect x="248" y="161" width="72" height="7" rx="3.5" fill="#b8d4dd"/><rect x="248" y="176" width="78" height="7" rx="3.5" fill="#b8d4dd"/><rect x="248" y="191" width="60" height="7" rx="3.5" fill="#b8d4dd"/>
    <rect x="145" y="220" width="185" height="7" rx="3.5" fill="#c6dce4"/><rect x="145" y="236" width="150" height="7" rx="3.5" fill="#d3e5eb"/></g>
  <ellipse cx="235" cy="300" rx="120" ry="22" fill="url(#glow)"/>
  <path d="M160 252c30-10 55-6 78 10v52c-23-16-48-20-78-10z M316 252c-30-10-55-6-78 10v52c23-16 48-20 78-10z" fill="#1b3f5a" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
</svg>`;

function authFrame(inner, below = '') {
  app.innerHTML = `<div class="auth"><div class="auth-side">
    <a class="auth-brand" href="#/">${LOGO}<span class="auth-brand-sep"></span><span class="auth-brand-name">NGÂN HÀNG<br>HỌC LIỆU SỐ <span class="badge-thpt">THPT</span></span></a>
    <div class="auth-copy"><h2>Học đúng mức độ.<br><span>Tiến bộ mỗi ngày.</span></h2>
      <svg class="swoosh" viewBox="0 0 230 24"><path d="M4 18C70 4 150 2 226 14" stroke="#f5c04f" stroke-width="5" stroke-linecap="round" fill="none"/></svg>
      <p>Kho học liệu phân tầng, giao bài linh hoạt<br>và theo dõi tiến độ học tập.</p></div>
    ${AUTH_ART}
    <svg class="auth-wave" viewBox="0 0 760 140" preserveAspectRatio="none"><path d="M0 70C140 20 260 110 420 80S650 10 760 30V140H0z" fill="#2a6a7c" opacity=".55"/><path d="M0 100C160 60 300 130 470 100S680 60 760 70V140H0z" fill="url(#wv)"/>
      <defs><linearGradient id="wv" x1="0" x2="1"><stop offset="0" stop-color="#1f9a84"/><stop offset="1" stop-color="#3cc4ad"/></linearGradient></defs></svg>
  </div><div class="auth-main"><div class="auth-box">${inner}${below}</div></div></div>`;
}

function renderSetup() {
  authFrame(`<div class="login-card"><div class="login-ico">${ic('key')}</div><h1>Thiết lập lần đầu</h1>
    <p class="muted" style="margin:-8px 0 0">Tạo tài khoản quản trị. Sau này có thể thêm tài khoản giáo viên khác trong mục Tài khoản.</p>
    <form id="f" style="display:grid;gap:14px">
      <label class="field">Họ tên hiển thị<div class="with-icon">${ic('user')}<input class="input" name="name" required placeholder="VD: Cô Phương"></div></label>
      <label class="field">Tên đăng nhập<div class="with-icon">${ic('users')}<input class="input" name="username" required autocomplete="username" placeholder="VD: phuong"></div></label>
      <label class="field">Mật khẩu / Mã PIN<div class="with-icon">${ic('lock')}<input class="input" name="pin" required minlength="4" type="password" autocomplete="new-password" placeholder="Ít nhất 4 ký tự"></div></label>
      <label class="check"><input type="checkbox" name="sample" checked> Tạo dữ liệu mẫu (lớp 10A1, 36 học sinh, học liệu và câu hỏi) để xem thử. Có thể xóa bằng một nút.</label>
      <button class="btn lg">Bắt đầu</button></form></div>`);
  $('#f').addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const d = formObj(new FormData(e.target));
    await api('setup', { ...d, sample: !!d.sample });
    location.hash = '#/tong-quan';
    await boot();
  }));
}

function renderLogin(tab = 'gv') {
  authFrame(`<div class="login-card"><div class="login-ico">${ic('key')}</div>
    <h1 class="login-title">Đăng nhập</h1><p class="login-sub">Chọn đúng vai trò để tiếp tục</p>
    <div class="role-tabs"><button type="button" data-tab="gv" class="${tab === 'gv' ? 'on' : ''}">${ic('users')} Giáo viên</button><button type="button" data-tab="hs" class="${tab === 'hs' ? 'on' : ''}">${ic('cap')} Học sinh</button></div>
    ${tab === 'gv' ? `<form id="f" style="display:grid;gap:16px">
      <label class="field">Tên đăng nhập<div class="with-icon">${ic('user')}<input class="input" name="username" required autocomplete="username" placeholder="Nhập tên đăng nhập"></div></label>
      <label class="field">Mật khẩu / Mã PIN<div class="with-icon">${ic('lock')}<input class="input" name="pin" type="password" required autocomplete="current-password" placeholder="Nhập mật khẩu hoặc mã PIN">
        <button type="button" class="eye" id="show-pin" title="Hiện / ẩn">${ic('eye')}</button></div></label>
      <button class="btn lg login-btn">Đăng nhập</button>
      <button type="button" class="linkbtn forgot" id="forgot">Quên mật khẩu hoặc mã PIN?</button></form>`
    : `<form id="f" style="display:grid;gap:16px">
      <label class="field">Mã học sinh<div class="with-icon">${ic('key')}<input class="input code-input" name="code" required autocomplete="off" maxlength="12" placeholder="Nhập mã 6 ký tự"></div></label>
      <button class="btn lg login-btn">Vào học</button>
      <button type="button" class="linkbtn forgot" id="forgot">Quên mã học sinh?</button></form>`}</div>`,
  `<button type="button" class="help-link" id="help">${ic('headset')} Hỗ trợ đăng nhập</button>`);
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => renderLogin(b.dataset.tab)));
  $('#show-pin')?.addEventListener('click', () => { const i = $('input[name=pin]'); i.type = i.type === 'password' ? 'text' : 'password'; });
  $('#forgot').addEventListener('click', () => modal(tab === 'gv' ? 'Quên mật khẩu hoặc mã PIN' : 'Quên mã học sinh',
    tab === 'gv' ? '<p style="margin:0">Vì lý do bảo mật, mật khẩu không gửi qua email. Hãy nhờ <b>quản trị viên</b> của trường vào mục <b>Tài khoản</b> và bấm <b>Đặt lại PIN</b> cho bạn, sau đó đăng nhập và đổi lại mật khẩu riêng.</p>'
      : '<p style="margin:0">Hãy hỏi thầy cô chủ nhiệm hoặc giáo viên bộ môn. Thầy cô xem và in lại mã của em ở trang <b>Học sinh</b>, hoặc cấp mã mới nếu cần.</p>',
    { noFooter: true }));
  $('#help').addEventListener('click', () => modal('Hỗ trợ đăng nhập', `<ul style="margin:0;padding-left:20px;display:grid;gap:8px">
    <li><b>Giáo viên</b>: chọn tab Giáo viên, nhập tên đăng nhập và mật khẩu / mã PIN do quản trị viên cấp.</li>
    <li><b>Học sinh</b>: chọn tab Học sinh, nhập mã 6 ký tự thầy cô phát (không phân biệt chữ hoa, chữ thường).</li>
    <li>Báo “Sai tên đăng nhập hoặc PIN”: kiểm tra phím Caps Lock và bộ gõ tiếng Việt (tắt Unikey khi gõ mật khẩu).</li>
    <li>Vẫn không vào được: liên hệ quản trị viên của trường.</li></ul>`, { noFooter: true }));
  $('#f input').focus();
  $('#f').addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    await api(tab === 'gv' ? 'login' : 'student_login', formObj(new FormData(e.target)));
    location.hash = tab === 'gv' ? '#/tong-quan' : '#/';
    await boot();
  }));
}

// ---------------------------------------------------------------- khung giáo viên
function renderShell(key) {
  const page = TEACHER_PAGES[key];
  const nav = Object.entries(TEACHER_PAGES).map(([k, p]) =>
    (p.group ? '<div class="nav-label">Kho và quản lý</div>' : '') +
    `<a href="#/${k}" class="${k === key ? 'active' : ''}">${ic(p.icon)}${p.nav}</a>`).join('');
  app.innerHTML = `<div class="layout"><aside class="sidebar">${BRAND}<nav class="nav">${nav}</nav>
    <div class="side-user"><div class="who">${esc(state.user.name)}</div><div class="chip-row">
      ${state.user.role === 'admin' ? '<span class="chip solid">Quản trị</span>' : ''}<button class="chip" data-act="pin">Đổi PIN</button></div>
      <div class="chip-row" style="margin-top:10px"><button class="chip" data-act="logout">Đăng xuất</button></div></div>
    <div class="side-wave">${WAVE}</div></aside>
    <main class="main"><div class="page-head"><h1>${page.title}</h1>${page.needClass ? classPicker() : ''}</div>
    ${state.boot.hasSample && state.user.role === 'admin' ? `<div class="notice">Đang có dữ liệu mẫu (đánh dấu "Mẫu"). <button class="linkbtn" data-act="clear-sample">Xóa toàn bộ dữ liệu mẫu</button> khi đã sẵn sàng dùng thật.</div>` : ''}
    <div id="page"><div class="empty">Đang tải…</div></div></main></div>`;

  $('#class-select')?.addEventListener('change', (e) => {
    state.classId = Number(e.target.value);
    localStorage.setItem('classId', state.classId);
    renderShell(key);
  });
  const el = $('#page');
  if (page.needClass && !currentClass()) {
    el.innerHTML = `<div class="card empty"><h2>Chưa có lớp nào</h2><p>Tạo lớp để thêm học sinh và giao bài.</p><button class="btn" data-act="new-class">${ic('plus')} Tạo lớp</button></div>`;
    return;
  }
  guard(page.render)(el);
}

const shellActions = guard(async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || !b.closest('.sidebar, .page-head, .notice, .empty')) return;
  const act = b.dataset.act;
  if (act === 'logout') { await api('logout'); location.hash = ''; await boot(); }
  if (act === 'pin') pinModal();
  if (act === 'new-class') classModal();
  if (act === 'clear-sample') {
    if (!(await confirmBox('Xóa toàn bộ dữ liệu mẫu (lớp, học sinh, học liệu, câu hỏi, bài giao đánh dấu Mẫu)? Dữ liệu thầy cô tự tạo trong lớp/môn mẫu cũng bị xóa theo.'))) return;
    await api('clear_sample');
    toast('Đã xóa dữ liệu mẫu');
    await boot();
  }
});
app.addEventListener('click', shellActions);

function pinModal() {
  modal('Đổi mật khẩu / PIN', `<label class="field">Mật khẩu / PIN hiện tại<input class="input" type="password" name="old" required></label>
    <label class="field">Mật khẩu / PIN mới (ít nhất 4 ký tự)<input class="input" type="password" name="pin" required minlength="4"></label>`,
  { onOk: async (fd) => { await api('change_pin', formObj(fd)); toast('Đã đổi PIN'); } });
}

function classModal(c = null) {
  modal(c ? 'Sửa tên lớp' : 'Tạo lớp mới', `<label class="field">Tên lớp<input class="input" name="name" required value="${esc(c?.name)}" placeholder="VD: 10A1"></label>`, {
    onOk: async (fd) => {
      const r = await api('class_save', { id: c?.id, name: fd.get('name') });
      state.classId = r.id; localStorage.setItem('classId', r.id);
      await loadClasses(); route();
    },
  });
}

// ---------------------------------------------------------------- Tổng quan
function donut(groups, total) {
  const R = 122, r = 62, cx = 125, cy = 125;
  let a0 = -Math.PI / 2, paths = '', labels = '';
  const keys = Object.keys(LEVELS);
  if (!total) paths = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" stroke="#e1e8ea" stroke-width="${R - r}" fill="none"/>`;
  keys.forEach((k) => {
    const n = groups[k] || 0;
    if (!n) return;
    const frac = n / total, a1 = a0 + frac * 2 * Math.PI;
    if (frac >= 0.9999) {
      paths += `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" stroke="${LEVELS[k].color}" stroke-width="${R - r}" fill="none"/>`;
    } else {
      const big = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad, a) => `${cx + rad * Math.cos(a)} ${cy + rad * Math.sin(a)}`;
      paths += `<path d="M${p(R, a0)} A${R} ${R} 0 ${big} 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 ${big} 0 ${p(r, a0)}Z" fill="${LEVELS[k].color}" stroke="#fff" stroke-width="2"/>`;
    }
    if (frac > 0.06) {
      const am = (a0 + a1) / 2, lr = (R + r) / 2 + 3;
      labels += `<text x="${cx + lr * Math.cos(am)}" y="${cy + lr * Math.sin(am) + 6}" text-anchor="middle" font-size="17" font-weight="700" fill="${k === 'mo-rong' || k === 'van-dung' ? '#fff' : '#fff'}">${Math.round(frac * 100)}%</text>`;
    }
    a0 = a1;
  });
  return `<svg class="donut" viewBox="0 0 250 250">${paths}<circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="#fff"/>${labels}
    <text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="40" font-weight="800" fill="#1b3f5a">${total}</text>
    <text x="${cx}" y="${cy + 32}" text-anchor="middle" font-size="15" fill="#1b3f5a">học sinh</text></svg>`;
}

async function pageDashboard(el, topicId = null) {
  const [d, cat] = await Promise.all([api('dashboard', { class_id: state.classId, topic_id: topicId }), state.catalog || loadCatalog()]);
  const pctOf = (n) => (d.students ? Math.round((100 * n) / d.students) : 0);
  const subjId = d.topic?.subject_id || cat.subjects[0]?.id;
  el.innerHTML = `
  <div class="grid grid-2">
    <div class="card progress-card">${BOOKS}<h2>Tiến độ lớp</h2><div class="sub">Tỉ lệ hoàn thành học liệu được giao</div>
      <div class="big-pct">${d.progress}%</div><div class="bar"><span style="width:${d.progress}%"></span></div>
      <ul class="checks"><li>${ic('check')}<span>Đã hoàn thành: <b>${d.progress}%</b> (${d.completeStudents} học sinh)</span></li>
      <li>${ic('clock')}<span>Chưa hoàn thành: <b>${d.students ? 100 - d.progress : 0}%</b> (${d.students - d.completeStudents} học sinh)</span></li></ul></div>
    <div class="card"><h2>Nhóm học sinh theo mức năng lực</h2>
      <div class="sub">${d.topic ? `Chủ đề: ${esc(d.topic.subject_name)} · ${esc(d.topic.name)} (đổi ở ô Giao bài bên dưới)` : 'Theo mức mặc định của từng học sinh'}</div>
      <div class="donut-wrap">${donut(d.groups, d.students)}<ul class="legend">${Object.entries(LEVELS).map(([k, v]) =>
        `<li><i class="sw" style="background:${v.color}"></i><b>${v.name}</b><span>${pctOf(d.groups[k])}% (${d.groups[k]} học sinh)</span></li>`).join('')}</ul></div></div>
  </div>
  <div class="grid grid-4 mt">
    <div class="stat">${ic('cap')}<div><div class="num">${d.students}</div><div class="lbl">Tổng số học sinh</div></div></div>
    <div class="stat">${ic('book')}<div><div class="num">${d.assignments}</div><div class="lbl">Học liệu đã giao</div></div></div>
    <div class="stat yellow">${ic('clip')}<div><div class="num">${d.submissions}</div><div class="lbl">Bài đã hoàn thành</div></div></div>
    <div class="stat">${ic('bars')}<div><div class="num">${d.completionRate}%</div><div class="lbl">Tỉ lệ hoàn thành</div></div></div>
  </div>
  <div class="card section mt"><div class="section-head">${ic('filePlus')}<h2>Giao bài cho học sinh</h2></div>
    <form class="section-body form-row" id="quick-assign">
      <label class="field">Môn học<div class="with-icon">${ic('book')}<select class="input" name="subject">${cat.subjects.map((s) => `<option value="${s.id}" ${s.id == subjId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div></label>
      <label class="field">Chủ đề<div class="with-icon">${ic('target')}<select class="input" name="topic_id" required></select></div></label>
      <label class="field">Mức độ<div class="with-icon">${ic('signal')}<select class="input" name="level">${levelOptions('auto', { auto: true, all: true })}</select></div></label>
      <button class="btn lg">${ic('send')} Giao bài</button>
    </form></div>`;
  const f = $('#quick-assign', el);
  const fillTopics = (keep) => {
    const list = cat.topics.filter((t) => t.subject_id == f.subject.value);
    f.topic_id.innerHTML = list.length ? list.map((t) => `<option value="${t.id}" ${t.id == keep ? 'selected' : ''}>${esc(t.name)}</option>`).join('') : '<option value="">(Chưa có chủ đề — thêm ở mục Học liệu)</option>';
  };
  fillTopics(d.topic?.id);
  f.subject.addEventListener('change', () => { fillTopics(); if (f.topic_id.value) pageDashboard(el, Number(f.topic_id.value)); });
  f.topic_id.addEventListener('change', () => pageDashboard(el, Number(f.topic_id.value)));
  f.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    if (!f.topic_id.value) return toast('Chọn chủ đề trước', true);
    await api('assignment_save', { class_id: state.classId, topic_id: f.topic_id.value, level: f.level.value });
    toast(`Đã giao bài cho lớp ${currentClass().name}`);
    pageDashboard(el, Number(f.topic_id.value));
  }));
}

// ---------------------------------------------------------------- Học sinh
async function pageStudents(el) {
  const list = await api('students', { class_id: state.classId });
  const c = currentClass();
  el.innerHTML = `<div class="card"><div class="toolbar">
      <input class="input" id="filter" placeholder="Tìm học sinh…">
      <span class="spacer"></span>
      <button class="btn ghost sm" data-a="print">${ic('print')} In mã đăng nhập</button>
      <button class="btn ghost sm" data-a="edit-class">${ic('edit')} Sửa tên lớp</button>
      <button class="btn ghost sm" data-a="new-class">${ic('plus')} Lớp mới</button>
      <button class="btn danger sm" data-a="del-class">${ic('trash')} Xóa lớp</button>
      <button class="btn sm" data-a="add">${ic('plus')} Thêm học sinh</button></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Họ tên</th><th>Mã đăng nhập</th><th>Mức mặc định</th><th>Đã làm</th><th>Điểm TB</th><th></th></tr></thead><tbody>
    ${list.map((s, i) => `<tr data-name="${esc(s.name.toLowerCase())}"><td>${i + 1}</td><td>${esc(s.name)}${s.is_sample == 1 ? '<span class="tag-sample">Mẫu</span>' : ''}</td>
      <td class="code">${esc(s.code)}</td><td>${levelPill(s.level)}</td><td>${s.done}/${s.assigned}</td><td>${s.avg ?? '—'}${s.avg != null ? '%' : ''}</td>
      <td class="actions"><button class="btn ghost sm" data-a="view" data-id="${s.id}" title="Xem như học sinh">${ic('eye')}</button>
      <button class="btn ghost sm" data-a="edit" data-id="${s.id}">${ic('edit')}</button>
      <button class="btn ghost sm" data-a="code" data-id="${s.id}" title="Cấp mã mới">${ic('refresh')}</button>
      <button class="btn danger sm" data-a="del" data-id="${s.id}">${ic('trash')}</button></td></tr>`).join('')}
    </tbody></table>${list.length ? '' : '<div class="empty">Lớp chưa có học sinh. Bấm “Thêm học sinh” và dán danh sách tên.</div>'}</div></div>`;
  $('#filter', el).addEventListener('input', (e) => {
    const v = e.target.value.toLowerCase();
    $$('tbody tr', el).forEach((tr) => tr.classList.toggle('hidden', !tr.dataset.name.includes(v)));
  });
  el.onclick = guard(async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const s = list.find((x) => x.id == b.dataset.id);
    switch (b.dataset.a) {
      case 'add': modal('Thêm học sinh vào lớp ' + c.name, `<label class="field">Danh sách họ tên (mỗi dòng một em)<textarea class="input" name="names" rows="10" required placeholder="Nguyễn Văn An&#10;Trần Thị Bình"></textarea></label>
          <label class="field">Mức năng lực mặc định<select class="input" name="level">${levelOptions('thong-hieu')}</select></label>
          <p class="muted small" style="margin:0">Mỗi em được cấp một mã đăng nhập riêng gồm 6 ký tự. Mức năng lực sẽ tự cập nhật theo kết quả làm bài.</p>`,
        { okText: 'Thêm', onOk: async (fd) => { const r = await api('students_add', { class_id: state.classId, ...formObj(fd) }); toast(`Đã thêm ${r.added} học sinh`); pageStudents(el); } }); break;
      case 'edit': modal('Sửa học sinh', `<label class="field">Họ tên<input class="input" name="name" required value="${esc(s.name)}"></label>
          <label class="field">Mức năng lực mặc định<select class="input" name="level">${levelOptions(s.level)}</select></label>`,
        { onOk: async (fd) => { await api('student_update', { id: s.id, ...formObj(fd) }); pageStudents(el); } }); break;
      case 'code': if (await confirmBox(`Cấp mã đăng nhập mới cho ${s.name}? Mã cũ sẽ không dùng được nữa.`, 'Cấp mã mới')) { await api('student_newcode', { id: s.id }); pageStudents(el); } break;
      case 'del': if (await confirmBox(`Xóa học sinh ${s.name} và toàn bộ bài làm của em?`)) { await api('student_delete', { id: s.id }); pageStudents(el); } break;
      case 'view': location.hash = `#/thu-vai/${s.id}`; break;
      case 'edit-class': classModal(c); break;
      case 'new-class': classModal(); break;
      case 'del-class': if (await confirmBox(`Xóa lớp ${c.name} cùng toàn bộ học sinh, bài giao và bài làm?`)) { await api('class_delete', { id: c.id }); await loadClasses(); route(); } break;
      case 'print': {
        const w = window.open('', '_blank');
        w.document.write(`<html><head><meta charset="utf-8"><title>Mã đăng nhập lớp ${esc(c.name)}</title><style>body{font-family:sans-serif;padding:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:8px 10px;text-align:left}td.c{font-family:monospace;font-size:18px;font-weight:bold;letter-spacing:2px}</style></head><body>
          <h2>Mã đăng nhập học sinh — Lớp ${esc(c.name)}</h2><p>Truy cập: ${esc(location.origin + location.pathname)} → chọn “Học sinh” → nhập mã.</p>
          <table><tr><th>#</th><th>Họ tên</th><th>Mã</th></tr>${list.map((s2, i) => `<tr><td>${i + 1}</td><td>${esc(s2.name)}</td><td class="c">${esc(s2.code)}</td></tr>`).join('')}</table></body></html>`);
        w.document.close(); w.print(); break;
      }
    }
  });
}

// ---------------------------------------------------------------- Giao bài
async function pageAssign(el) {
  const [list, cat] = await Promise.all([api('assignments', { class_id: state.classId }), loadCatalog()]);
  el.innerHTML = `<div class="card section"><div class="section-head">${ic('filePlus')}<h2>Giao bài mới cho lớp ${esc(currentClass().name)}</h2></div>
    <form class="section-body" id="af" style="display:grid;gap:16px">
      <div class="form-row" style="grid-template-columns:1fr 1fr 1fr">
        <label class="field">Môn học<select class="input" name="subject">${cat.subjects.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
        <label class="field">Chủ đề<select class="input" name="topic_id" required></select></label>
        <label class="field">Mức độ<select class="input" name="level">${levelOptions('auto', { auto: true, all: true })}</select></label></div>
      <div class="form-row" style="grid-template-columns:1fr 2fr auto">
        <label class="field">Hạn nộp<input class="input" type="date" name="due_date"></label>
        <label class="field">Lời nhắn cho học sinh<input class="input" name="note" placeholder="Không bắt buộc"></label>
        <button class="btn lg">${ic('send')} Giao bài</button></div>
      <p class="muted small" style="margin:0">“Tự động theo năng lực từng em”: mỗi học sinh nhận học liệu và câu hỏi đúng mức của mình theo kết quả làm bài gần nhất ở chủ đề này (chưa làm thì dùng mức mặc định).</p>
    </form></div>
    <div class="card mt"><h2 style="margin-bottom:12px">Bài đã giao</h2><div class="table-wrap"><table class="tbl"><thead><tr><th>Môn</th><th>Chủ đề</th><th>Mức độ</th><th>Hạn nộp</th><th>Đã nộp</th><th></th></tr></thead><tbody>
    ${list.map((a) => `<tr><td>${esc(a.subject_name)}</td><td>${esc(a.topic_name)}${a.is_sample == 1 ? '<span class="tag-sample">Mẫu</span>' : ''}${a.note ? `<div class="muted small">${esc(a.note)}</div>` : ''}</td><td>${levelPill(a.level)}</td>
      <td>${fmtDate(a.due_date) || '—'}</td><td>${a.done_count}/${a.student_count}</td><td class="actions"><button class="btn danger sm" data-del="${a.id}">${ic('trash')}</button></td></tr>`).join('')}
    </tbody></table>${list.length ? '' : '<div class="empty">Chưa giao bài nào.</div>'}</div></div>`;
  const f = $('#af', el);
  const fill = () => {
    const ts = cat.topics.filter((t) => t.subject_id == f.subject.value);
    f.topic_id.innerHTML = ts.length ? ts.map((t) => `<option value="${t.id}">${esc(t.name)} (${t.material_count} học liệu, ${t.question_count} câu hỏi)</option>`).join('') : '<option value="">(Chưa có chủ đề)</option>';
  };
  fill(); f.subject.addEventListener('change', fill);
  f.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    if (!f.topic_id.value) return toast('Chọn chủ đề trước', true);
    await api('assignment_save', { class_id: state.classId, ...formObj(new FormData(f)) });
    toast('Đã giao bài'); pageAssign(el);
  }));
  el.onclick = guard(async (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (await confirmBox('Xóa bài giao này và toàn bộ bài làm của học sinh?')) { await api('assignment_delete', { id: b.dataset.del }); pageAssign(el); }
  });
}

// ---------------------------------------------------------------- Báo cáo
async function pageReport(el) {
  const r = await api('report', { class_id: state.classId });
  const color = (p) => (p >= 90 ? '#d6f3ec' : p >= 70 ? '#e4f6f1' : p >= 50 ? '#fdf3d8' : '#fde4e1');
  const rowsData = r.students.map((s) => {
    let sc = 0, tt = 0, n = 0;
    const cells = r.assignments.map((a) => {
      const x = r.cells[`${s.id}-${a.id}`];
      if (!x) return null;
      n++; sc += +x.score; tt += +x.total;
      return x.total > 0 ? Math.round((100 * x.score) / x.total) : 100;
    });
    return { s, cells, n, avg: tt ? Math.round((100 * sc) / tt) : null };
  });
  el.innerHTML = `<div class="card"><div class="toolbar"><div><h2>Kết quả lớp ${esc(r.class.name)}</h2><div class="sub">Điểm theo % số câu đúng. Ô trống: chưa làm.</div></div><span class="spacer"></span>
    <button class="btn ghost sm" id="csv">${ic('download')} Tải file Excel (CSV)</button></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Học sinh</th>${r.assignments.map((a) => `<th title="${esc(a.subject_name)}">${esc(a.topic_name)}</th>`).join('')}<th>Hoàn thành</th><th>TB</th></tr></thead><tbody>
    ${rowsData.map(({ s, cells, n, avg }) => `<tr><td>${esc(s.name)}</td>${cells.map((p) => `<td>${p == null ? '<span class="muted">—</span>' : `<span class="cell-score" style="background:${color(p)}">${p}%</span>`}</td>`).join('')}
      <td>${n}/${r.assignments.length}</td><td><b>${avg ?? '—'}${avg != null ? '%' : ''}</b></td></tr>`).join('')}
    </tbody></table>${r.students.length ? '' : '<div class="empty">Chưa có học sinh.</div>'}</div></div>`;
  $('#csv', el).addEventListener('click', () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Học sinh', 'Mã', ...r.assignments.map((a) => `${a.subject_name} - ${a.topic_name}`), 'Hoàn thành', 'Trung bình (%)'].map(q).join(',')];
    rowsData.forEach(({ s, cells, n, avg }) => lines.push([s.name, s.code, ...cells.map((p) => (p == null ? '' : p)), `${n}/${r.assignments.length}`, avg ?? ''].map(q).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bao-cao-lop-${r.class.name}.csv`; a.click();
  });
}

// ---------------------------------------------------------------- Học liệu (kèm quản lý môn, chủ đề)
function topicSelect(cat, sel, name = 'topic_id') {
  return `<select class="input" name="${name}" required>${cat.subjects.map((s) => `<optgroup label="${esc(s.name)}">${cat.topics.filter((t) => t.subject_id == s.id)
    .map((t) => `<option value="${t.id}" ${t.id == sel ? 'selected' : ''}>${esc(t.name)}${t.grade ? ` (lớp ${t.grade})` : ''}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
function filterBar(cat) {
  return `<select class="input" data-f="subject"><option value="">Tất cả môn</option>${cat.subjects.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
    <select class="input" data-f="level"><option value="">Mọi mức độ</option>${levelOptions('', { all: true })}</select><input class="input" data-f="q" placeholder="Tìm theo tên…">`;
}
function applyFilter(el, items, keyText) {
  const sv = $('[data-f=subject]', el).value, lv = $('[data-f=level]', el).value, qv = $('[data-f=q]', el).value.toLowerCase();
  return items.filter((m) => (!sv || m.subject_id == sv) && (!lv || m.level === lv || (lv !== 'tat-ca' && m.level === 'tat-ca')) && (!qv || keyText(m).toLowerCase().includes(qv)));
}

async function pageMaterials(el) {
  const [items, cat] = await Promise.all([api('materials'), loadCatalog()]);
  el.innerHTML = `<div class="card"><div class="toolbar">${filterBar(cat)}<span class="spacer"></span>
      <button class="btn ghost sm" data-a="topics">${ic('target')} Môn & chủ đề</button><button class="btn sm" data-a="add">${ic('plus')} Thêm học liệu</button></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Tên học liệu</th><th>Loại</th><th>Môn · Chủ đề</th><th>Mức độ</th><th></th></tr></thead><tbody id="rows"></tbody></table></div></div>`;
  const draw = () => {
    const list = applyFilter(el, items, (m) => m.title + ' ' + m.topic_name);
    $('#rows', el).innerHTML = list.map((m) => `<tr><td><b>${esc(m.title)}</b>${m.is_sample == 1 ? '<span class="tag-sample">Mẫu</span>' : ''}${m.file_path ? ` <a href="${esc(m.file_path)}" target="_blank" rel="noopener" title="${esc(m.file_name)}">${ic('paperclip')}</a>` : ''}${m.url ? ` <a href="${esc(m.url)}" target="_blank" rel="noopener" title="Mở liên kết">${ic('link')}</a>` : ''}${m.file_name ? `<div class="muted small">${esc(m.file_name)} · ${fmtSize(m.file_size)}</div>` : ''}</td>
      <td>${esc(TYPES[m.type] || m.type)}</td><td>${esc(m.subject_name)} · ${esc(m.topic_name)}</td><td>${levelPill(m.level)}</td>
      <td class="actions"><button class="btn ghost sm" data-a="edit" data-id="${m.id}">${ic('edit')}</button><button class="btn danger sm" data-a="del" data-id="${m.id}">${ic('trash')}</button></td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">Chưa có học liệu phù hợp.</td></tr>';
  };
  draw();
  $$('[data-f]', el).forEach((i) => i.addEventListener('input', draw));
  const form = (m = {}) => {
    if (!cat.topics.length) return toast('Hãy tạo môn và chủ đề trước (nút “Môn & chủ đề”)', true);
    let file = m.file_path ? { file_path: m.file_path, file_name: m.file_name, file_size: m.file_size } : null;
    const bg = modal(m.id ? 'Sửa học liệu' : 'Thêm học liệu', `<label class="field">Tên học liệu<input class="input" name="title" required value="${esc(m.title)}"></label>
      <div class="two"><label class="field">Chủ đề${topicSelect(cat, m.topic_id)}</label>
      <label class="field">Mức độ<select class="input" name="level">${levelOptions(m.level || 'tat-ca', { all: true })}</select></label></div>
      <label class="field">Loại<select class="input" name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === m.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="field" style="display:grid;gap:8px"><b style="color:var(--navy)">Tải tài liệu lên (Word, PDF, PowerPoint, Excel, ảnh, video… tối đa 50 MB)</b>
        <label class="dropzone" id="dz"><input type="file" id="file-input" accept="${UPLOAD_ACCEPT}" hidden>
          ${ic('upload')}<span id="dz-text">Bấm để chọn file hoặc kéo thả file vào đây</span></label>
        <div id="file-info"></div></div>
      <label class="check hidden" id="quiz-opt"><input type="checkbox" name="as_quiz" checked> Đây là đề trắc nghiệm: đọc câu hỏi và đáp án gạch chân để thêm vào ngân hàng câu hỏi
        (<a href="assets/mau-de-trac-nghiem.docx" download>tải file mẫu</a>)</label>
      <label class="field">Hoặc liên kết (Google Drive, YouTube, Canva…)<input class="input" name="url" type="url" value="${esc(m.url)}" placeholder="https://"></label>
      <label class="field">Nội dung / hướng dẫn cho học sinh<textarea class="input" name="content" rows="4">${esc(m.content)}</textarea></label>`,
    { wide: true, okText: 'Lưu học liệu', onOk: async (fd) => {
      const picked = $('#file-input', bg).files[0];
      if (picked) {
        $('#dz-text', bg).textContent = `Đang tải lên ${picked.name}…`;
        file = await uploadFile(picked, (pct) => { $('#dz-text', bg).textContent = `Đang tải lên ${picked.name}… ${pct}%`; });
      }
      const d = formObj(fd);
      if (!file && !d.url && !d.content.trim()) throw new Error('Hãy tải file lên, dán liên kết hoặc nhập nội dung');
      await api('material_save', { id: m.id, ...d, file_path: file?.file_path || '', file_name: file?.file_name || '' });
      state.catalog = null; pageMaterials(el);
      if (picked && d.as_quiz && /\.docx$/i.test(picked.name)) importQuizModal(cat, { file_path: file.file_path, topic_id: d.topic_id, level: d.level });
    } });
    const info = $('#file-info', bg), input = $('#file-input', bg), dz = $('#dz', bg);
    const showInfo = () => {
      const f = input.files[0];
      info.innerHTML = f ? `<div class="file-chip">${fileIcon(f.name)}<b>${esc(f.name)}</b><span class="muted small">${fmtSize(f.size)} · sẽ tải lên khi bấm Lưu</span><button type="button" class="x" id="rm-file">${ic('x')}</button></div>`
        : file ? `<div class="file-chip">${fileIcon(file.file_name)}<a href="${esc(file.file_path)}" target="_blank" rel="noopener"><b>${esc(file.file_name)}</b></a><span class="muted small">${fmtSize(file.file_size)}</span><button type="button" class="x" id="rm-file" title="Bỏ file">${ic('x')}</button></div>` : '';
      $('#rm-file', bg)?.addEventListener('click', () => { if (input.files[0]) input.value = ''; else file = null; showInfo(); });
    };
    input.addEventListener('change', () => {
      const f = input.files[0];
      if (f && f.size > 50 * 1048576) { toast('File tối đa 50 MB', true); input.value = ''; }
      else if (f && !$('input[name=title]', bg).value) $('input[name=title]', bg).value = f.name.replace(/\.[^.]+$/, '');
      const isDocx = !!(input.files[0] && /\.docx$/i.test(input.files[0].name));
      $('#quiz-opt', bg).classList.toggle('hidden', !isDocx);
      if (isDocx) $('select[name=type]', bg).value = 'de-kiem-tra';
      showInfo();
    });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) { input.files = e.dataTransfer.files; input.dispatchEvent(new Event('change')); } });
    showInfo();
  };

  el.onclick = guard(async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const m = items.find((x) => x.id == b.dataset.id);
    if (b.dataset.a === 'add') form();
    if (b.dataset.a === 'edit') form(m);
    if (b.dataset.a === 'del' && await confirmBox(`Xóa học liệu “${m.title}”?`)) { await api('material_delete', { id: m.id }); pageMaterials(el); }
    if (b.dataset.a === 'topics') topicsModal(() => pageMaterials(el));
  });
}

async function topicsModal(after) {
  const cat = await loadCatalog();
  const m = modal('Môn học & chủ đề', `<div id="tm"></div>`, { wide: true, noFooter: true });
  const body = $('#tm', m);
  const draw = () => {
    body.innerHTML = `<div class="toolbar" style="margin:0"><button type="button" class="btn sm" data-t="add-subject">${ic('plus')} Thêm môn</button><button type="button" class="btn ghost sm" data-t="add-topic">${ic('plus')} Thêm chủ đề</button></div>
      ${cat.subjects.map((s) => `<div class="mat"><div class="mat-head"><b>${esc(s.name)}</b>
        <button type="button" class="btn ghost sm" data-t="edit-subject" data-id="${s.id}">${ic('edit')}</button><button type="button" class="btn danger sm" data-t="del-subject" data-id="${s.id}">${ic('trash')}</button></div>
        ${cat.topics.filter((t) => t.subject_id == s.id).map((t) => `<div class="mat-head small" style="padding-left:12px"><span style="flex:1">• ${esc(t.name)}${t.grade ? ` <span class="muted">(lớp ${t.grade})</span>` : ''} <span class="muted">— ${t.material_count} học liệu, ${t.question_count} câu hỏi</span></span>
          <button type="button" class="btn ghost sm" data-t="edit-topic" data-id="${t.id}">${ic('edit')}</button><button type="button" class="btn danger sm" data-t="del-topic" data-id="${t.id}">${ic('trash')}</button></div>`).join('') || '<div class="muted small">Chưa có chủ đề</div>'}</div>`).join('') || '<div class="empty">Chưa có môn học</div>'}`;
  };
  const reload = async () => { Object.assign(cat, await loadCatalog()); draw(); after?.(); };
  draw();
  body.addEventListener('click', guard(async (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const id = b.dataset.id, s = cat.subjects.find((x) => x.id == id), t = cat.topics.find((x) => x.id == id);
    switch (b.dataset.t) {
      case 'add-subject': case 'edit-subject':
        modal(s ? 'Sửa môn' : 'Thêm môn', `<label class="field">Tên môn<input class="input" name="name" required value="${esc(s?.name)}"></label>`, { onOk: async (fd) => { await api('subject_save', { id: s?.id, name: fd.get('name') }); await reload(); } }); break;
      case 'add-topic': case 'edit-topic':
        if (!cat.subjects.length) return toast('Thêm môn trước', true);
        modal(t ? 'Sửa chủ đề' : 'Thêm chủ đề', `<label class="field">Môn<select class="input" name="subject_id">${cat.subjects.map((x) => `<option value="${x.id}" ${x.id == t?.subject_id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <label class="field">Tên chủ đề<input class="input" name="name" required value="${esc(t?.name)}"></label>
          <label class="field">Khối lớp<select class="input" name="grade"><option value="">—</option>${[10, 11, 12].map((g) => `<option ${g == t?.grade ? 'selected' : ''}>${g}</option>`).join('')}</select></label>`,
        { onOk: async (fd) => { await api('topic_save', { id: t?.id, ...formObj(fd) }); await reload(); } }); break;
      case 'del-subject': if (await confirmBox(`Xóa môn “${s.name}”?`)) { await api('subject_delete', { id }); await reload(); } break;
      case 'del-topic': if (await confirmBox(`Xóa chủ đề “${t.name}” cùng học liệu và câu hỏi của nó?`)) { await api('topic_delete', { id }); await reload(); } break;
    }
  }));
}

// ---------------------------------------------------------------- Câu hỏi
const QTYPES = { mcq: 'Nhiều phương án', tf: 'Đúng / Sai', short: 'Trả lời ngắn' };
const qtypePill = (t) => `<span class="pill qtype-${t || 'mcq'}">${QTYPES[t || 'mcq']}</span>`;
function answerSummary(q) {
  const t = q.qtype || 'mcq';
  if (t === 'tf') return (q.options || []).map((_, i) => `${'abcd'[i] || i + 1}) ${(q.answer_data || [])[i] ? '<b class="t-ok">Đ</b>' : '<b class="t-no">S</b>'}`).join(' &nbsp;');
  if (t === 'short') return esc((q.answer_data || []).join('; ')) || '<span class="t-no">Chưa có</span>';
  return q.answer >= 0 && q.options?.[q.answer] != null ? `${'ABCDEF'[q.answer]}. ${esc(q.options[q.answer])}` : '<span class="t-no">Chưa chọn</span>';
}

async function pageQuestions(el) {
  const [items, cat] = await Promise.all([api('questions'), loadCatalog()]);
  el.innerHTML = `<div class="card"><div class="toolbar">${filterBar(cat)}
      <select class="input" data-f2="qtype"><option value="">Mọi dạng câu</option>${Object.entries(QTYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <span class="spacer"></span>
      <button class="btn ghost sm" data-a="topics">${ic('target')} Môn & chủ đề</button>
      <button class="btn ghost sm" data-a="import">${ic('upload')} Nhập đề từ Word</button>
      <button class="btn sm" data-a="add">${ic('plus')} Thêm câu hỏi</button></div>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>Câu hỏi</th><th>Dạng</th><th>Đáp án đúng</th><th>Chủ đề</th><th>Mức độ</th><th></th></tr></thead><tbody id="rows"></tbody></table></div></div>`;
  const draw = () => {
    const qt = $('[data-f2=qtype]', el).value;
    const list = applyFilter(el, items, (q) => q.text + ' ' + q.topic_name).filter((q) => !qt || (q.qtype || 'mcq') === qt);
    $('#rows', el).innerHTML = list.map((q) => `<tr><td style="max-width:420px">${esc(q.text.length > 220 ? q.text.slice(0, 220) + '…' : q.text)}${q.is_sample == 1 ? '<span class="tag-sample">Mẫu</span>' : ''}</td>
      <td>${qtypePill(q.qtype)}</td><td style="max-width:260px">${answerSummary(q)}</td><td>${esc(q.subject_name)} · ${esc(q.topic_name)}</td><td>${levelPill(q.level)}</td>
      <td class="actions"><button class="btn ghost sm" data-a="edit" data-id="${q.id}">${ic('edit')}</button><button class="btn danger sm" data-a="del" data-id="${q.id}">${ic('trash')}</button></td></tr>`).join('')
      || '<tr><td colspan="6" class="empty">Chưa có câu hỏi phù hợp.</td></tr>';
  };
  draw();
  $$('[data-f], [data-f2]', el).forEach((i) => i.addEventListener('input', draw));
  el.onclick = guard(async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const q = items.find((x) => x.id == b.dataset.id);
    if (b.dataset.a === 'add') questionForm(cat, {}, () => pageQuestions(el));
    if (b.dataset.a === 'edit') questionForm(cat, q, () => pageQuestions(el));
    if (b.dataset.a === 'import') importQuizModal(cat, {}, () => pageQuestions(el));
    if (b.dataset.a === 'del' && await confirmBox('Xóa câu hỏi này?')) { await api('question_delete', { id: q.id }); pageQuestions(el); }
    if (b.dataset.a === 'topics') topicsModal(() => pageQuestions(el));
  });
}

function questionForm(cat, q, after) {
  if (!cat.topics.length) return toast('Hãy tạo môn và chủ đề trước', true);
  let type = q.qtype || 'mcq';
  const bg = modal(q.id ? 'Sửa câu hỏi' : 'Thêm câu hỏi', `<div class="two"><label class="field">Chủ đề${topicSelect(cat, q.topic_id)}</label>
      <label class="field">Mức độ<select class="input" name="level">${levelOptions(q.level || 'nhan-biet', { all: true })}</select></label></div>
    <label class="field">Dạng câu hỏi<select class="input" name="qtype">${Object.entries(QTYPES).map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field">Đoạn thông tin dùng chung (không bắt buộc)<textarea class="input" name="context" rows="2" placeholder="VD: đoạn tình huống dùng cho nhiều câu">${esc(q.context)}</textarea></label>
    <label class="field">Nội dung câu hỏi<textarea class="input" name="text" rows="3" required>${esc(q.text)}</textarea></label>
    <div id="ans-area"></div>
    <label class="field">Giải thích (hiện sau khi nộp bài)<textarea class="input" name="explanation" rows="2">${esc(q.explanation)}</textarea></label>`,
  { wide: true, onOk: async (fd) => {
    const d = formObj(fd);
    const payload = { id: q.id, topic_id: d.topic_id, level: d.level, qtype: type, text: d.text, context: d.context, explanation: d.explanation };
    if (type === 'mcq') { payload.options = [0, 1, 2, 3].map((i) => d['opt' + i] || ''); payload.answer = d.answer == null ? -1 : Number(d.answer); }
    if (type === 'tf') { payload.options = [0, 1, 2, 3].map((i) => d['opt' + i] || ''); payload.answer_data = [0, 1, 2, 3].map((i) => d['tf' + i] === '1'); }
    if (type === 'short') payload.answer_data = String(d.accepted || '').split(/\n|;/).map((x) => x.trim()).filter(Boolean);
    await api('question_save', payload);
    state.catalog = null; after?.();
  } });
  const area = $('#ans-area', bg);
  const drawAns = () => {
    const opts = type === (q.qtype || 'mcq') ? [...(q.options || []), '', '', '', ''].slice(0, 4) : ['', '', '', ''];
    if (type === 'mcq') area.innerHTML = `<div class="field" style="display:grid;gap:8px"><b style="color:var(--navy)">Phương án (chọn đáp án đúng)</b>${opts.map((o, i) =>
      `<div class="opt-row"><input type="radio" name="answer" value="${i}" ${type === (q.qtype || 'mcq') && i == q.answer ? 'checked' : ''}><input class="input" name="opt${i}" value="${esc(o)}" placeholder="Phương án ${'ABCD'[i]}"></div>`).join('')}</div>`;
    if (type === 'tf') area.innerHTML = `<div class="field" style="display:grid;gap:8px"><b style="color:var(--navy)">Các ý a), b), c), d) và đáp án</b>${opts.map((o, i) =>
      `<div class="opt-row" style="grid-template-columns:28px 1fr 120px"><b>${'abcd'[i]})</b><input class="input" name="opt${i}" value="${esc(o)}" placeholder="Nội dung ý ${'abcd'[i]}">
      <select class="input" name="tf${i}"><option value="1" ${q.qtype === 'tf' && (q.answer_data || [])[i] ? 'selected' : ''}>Đúng</option><option value="0" ${q.qtype === 'tf' && !(q.answer_data || [])[i] ? 'selected' : ''}>Sai</option></select></div>`).join('')}</div>`;
    if (type === 'short') area.innerHTML = `<label class="field">Đáp án chấp nhận (mỗi dòng một cách viết, VD "0,5" và "1/2")<textarea class="input" name="accepted" rows="3" required>${esc(q.qtype === 'short' ? (q.answer_data || []).join('\n') : '')}</textarea></label>
      <p class="muted small" style="margin:0">Khi chấm, app bỏ qua khoảng trắng, chữ hoa/thường và coi dấu phẩy, dấu chấm thập phân là như nhau.</p>`;
  };
  $('select[name=qtype]', bg).addEventListener('change', (e) => { type = e.target.value; drawAns(); });
  drawAns();
}

/* Nhập đề trắc nghiệm từ file Word: tải lên → app đọc câu hỏi và đáp án gạch chân → xem lại → lưu vào ngân hàng câu hỏi */
function importQuizModal(cat, preset = {}, after) {
  if (!cat.topics.length) return toast('Hãy tạo môn và chủ đề trước (nút “Môn & chủ đề”)', true);
  let items = null;
  const bg = modal('Nhập đề trắc nghiệm từ file Word', `
    <div class="notice" style="margin:0">Soạn đề theo <b>file mẫu</b>: mỗi câu bắt đầu bằng “Câu 1.”; <b>gạch chân</b> phương án đúng (phần I) và các ý đúng (phần II); phần trả lời ngắn ghi dòng “Đáp án: …”. Môn không có trả lời ngắn (GDKT&amp;PL, Lịch sử…) chỉ cần phần I và II.
      <a href="assets/mau-de-trac-nghiem.docx" download>${ic('download')} Tải file mẫu (.docx)</a></div>
    <div class="two"><label class="field">Lưu vào chủ đề${topicSelect(cat, preset.topic_id)}</label>
      <label class="field">Mức độ cho các câu<select class="input" name="level">${levelOptions(preset.level || 'tat-ca', { all: true })}</select></label></div>
    <div id="pick" ${preset.file_path ? 'class="hidden"' : ''}><label class="dropzone" id="dz"><input type="file" id="docx-input" accept=".docx" hidden>${ic('upload')}<span id="dz-text">Bấm để chọn file đề (.docx) hoặc kéo thả vào đây</span></label></div>
    <div id="preview"></div>`,
  { wide: true, okText: 'Lưu vào ngân hàng câu hỏi', onOk: async (fd) => {
    if (!items) throw new Error('Hãy chọn file đề trước');
    const keep = items.filter((_, i) => $(`#keep${i}`, bg)?.checked);
    if (!keep.length) throw new Error('Chưa chọn câu nào để lưu');
    const bad = keep.find((it) => (it.qtype === 'mcq' && it.answer < 0) || (it.qtype === 'short' && !(it.answer_data || []).length));
    if (bad) throw new Error(`Câu ${bad.number} chưa có đáp án. Bỏ chọn câu đó hoặc sửa file rồi tải lại.`);
    const d = formObj(fd);
    const r = await api('questions_import', { topic_id: d.topic_id, level: d.level, items: keep });
    toast(`Đã thêm ${r.added} câu hỏi vào ngân hàng`);
    state.catalog = null; after?.();
  } });
  bg.querySelector('.modal').style.maxWidth = '980px';
  const prev = $('#preview', bg);
  const parse = async (filePath) => {
    prev.innerHTML = '<div class="empty">Đang đọc đề…</div>';
    try {
      items = (await api('parse_docx', { file_path: filePath })).items;
    } catch (e) { prev.innerHTML = `<div class="notice err-box">${esc(e.message)}</div>`; items = null; return; }
    const counts = { mcq: 0, tf: 0, short: 0 }; items.forEach((it) => counts[it.qtype]++);
    const warn = items.filter((it) => it.warning).length;
    prev.innerHTML = `<div class="toolbar" style="margin:0"><b>Tìm thấy ${items.length} câu</b><span class="muted small">${counts.mcq} nhiều phương án · ${counts.tf} đúng/sai · ${counts.short} trả lời ngắn</span>
      ${warn ? `<span class="pill" style="background:#fdeceb;color:#b3261e">${warn} câu cần kiểm tra</span>` : '<span class="pill" style="background:#e3f6ef;color:#14806f">Đủ đáp án</span>'}</div>
      <div class="import-list">${items.map((it, i) => `<div class="imp ${it.warning ? 'warn' : ''}"><label class="imp-head"><input type="checkbox" id="keep${i}" ${it.warning && it.qtype !== 'tf' ? '' : 'checked'}>
        <b>${it.qtype === 'tf' ? 'Phần II' : it.qtype === 'short' ? 'Phần III' : 'Phần I'} · Câu ${it.number}</b> ${qtypePill(it.qtype)}${it.warning ? `<span class="t-no small">⚠ ${esc(it.warning)}</span>` : ''}</label>
        ${it.context ? `<div class="imp-ctx">${esc(it.context)}</div>` : ''}<div class="imp-text">${esc(it.text)}</div>
        ${it.qtype === 'mcq' ? `<ol class="imp-opts" type="A">${it.options.map((o, j) => `<li class="${j === it.answer ? 'ok' : ''}">${esc(o)}${j === it.answer ? ' ✓' : ''}</li>`).join('')}</ol>` : ''}
        ${it.qtype === 'tf' ? `<ol class="imp-opts" type="a">${it.options.map((o, j) => `<li>${esc(o)} <b class="${it.answer_data[j] ? 't-ok' : 't-no'}">${it.answer_data[j] ? 'Đúng' : 'Sai'}</b></li>`).join('')}</ol>` : ''}
        ${it.qtype === 'short' ? `<div class="small">Đáp án: <b class="t-ok">${esc((it.answer_data || []).join('; ') || '—')}</b></div>` : ''}</div>`).join('')}</div>`;
  };
  if (preset.file_path) parse(preset.file_path);
  const input = $('#docx-input', bg), dz = $('#dz', bg);
  const go = guard(async (f) => {
    if (!f) return;
    if (!/\.docx$/i.test(f.name)) return toast('Hãy chọn file Word dạng .docx (nếu là .doc, mở bằng Word rồi Lưu thành .docx)', true);
    $('#dz-text', bg).textContent = `Đang tải ${f.name}…`;
    const up = await uploadFile(f, (p) => { $('#dz-text', bg).textContent = `Đang tải ${f.name}… ${p}%`; });
    $('#dz-text', bg).textContent = `${f.name} — bấm để chọn file khác`;
    await parse(up.file_path);
  });
  input.addEventListener('change', () => go(input.files[0]));
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); go(e.dataTransfer.files[0]); });
}

// ---------------------------------------------------------------- Thử vai học sinh
async function pageRolePlay(el) {
  const list = await api('students', { class_id: state.classId });
  el.innerHTML = `<div class="card"><h2>Xem app dưới góc nhìn học sinh</h2><p class="muted">Chọn một học sinh để xem danh sách bài, học liệu và làm thử bài đúng như em đó thấy. Bài làm thử <b>không</b> được lưu vào kết quả.</p>
    <div class="toolbar"><select class="input" id="pick" style="min-width:320px">${list.map((s) => `<option value="${s.id}">${esc(s.name)} — ${levelInfo(s.level).name}</option>`).join('')}</select>
    <button class="btn" id="go">${ic('eye')} Thử vai</button></div>${list.length ? '' : '<div class="empty">Lớp chưa có học sinh.</div>'}</div>`;
  $('#go', el).addEventListener('click', () => { const v = $('#pick', el).value; if (v) location.hash = `#/thu-vai/${v}`; });
}

// ---------------------------------------------------------------- Tài khoản
async function pageAccount(el) {
  const isAdmin = state.user.role === 'admin';
  const users = isAdmin ? await api('users') : [];
  el.innerHTML = `<div class="grid grid-2"><div class="card"><h2>Thông tin của bạn</h2>
      <p>Họ tên: <b>${esc(state.user.name)}</b><br>Tên đăng nhập: <b>${esc(state.user.username)}</b><br>Vai trò: <b>${isAdmin ? 'Quản trị' : 'Giáo viên'}</b></p>
      <button class="btn ghost" data-act="pin">${ic('key')} Đổi PIN</button></div>
    ${isAdmin ? `<div class="card"><div class="toolbar"><h2>Tài khoản giáo viên</h2><span class="spacer"></span><button class="btn sm" id="add-u">${ic('plus')} Thêm giáo viên</button></div>
      <table class="tbl"><tbody>${users.map((u) => `<tr><td><b>${esc(u.name)}</b><div class="muted small">${esc(u.username)} · ${u.role === 'admin' ? 'Quản trị' : 'Giáo viên'}</div></td>
      <td class="actions"><button class="btn ghost sm" data-r="${u.id}">Đặt lại PIN</button>${u.id != state.user.id ? `<button class="btn danger sm" data-d="${u.id}">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  el.onclick = guard(async (e) => {
    if (e.target.closest('[data-act=pin]')) return pinModal();
    if (e.target.closest('#add-u')) return modal('Thêm giáo viên', `<label class="field">Họ tên<input class="input" name="name" required></label>
      <label class="field">Tên đăng nhập<input class="input" name="username" required></label>
      <label class="field">Mật khẩu / PIN ban đầu (ít nhất 4 ký tự)<input class="input" name="pin" required minlength="4"></label>
      <label class="field">Vai trò<select class="input" name="role"><option value="teacher">Giáo viên</option><option value="admin">Quản trị</option></select></label>`,
      { onOk: async (fd) => { await api('user_save', formObj(fd)); pageAccount(el); } });
    const r = e.target.closest('[data-r]');
    if (r) return modal('Đặt lại PIN', `<label class="field">Mật khẩu / PIN mới (ít nhất 4 ký tự)<input class="input" name="pin" required minlength="4"></label>`,
      { onOk: async (fd) => { await api('user_reset_pin', { id: r.dataset.r, pin: fd.get('pin') }); toast('Đã đặt lại PIN'); } });
    const d = e.target.closest('[data-d]');
    if (d && await confirmBox('Xóa tài khoản giáo viên này? Các lớp của họ sẽ chuyển sang bạn.')) { await api('user_delete', { id: d.dataset.d }); pageAccount(el); }
  });
}

// ---------------------------------------------------------------- Ứng dụng học sinh
const UPLOAD_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.odp,.ods,.txt,.rtf,.jpg,.jpeg,.png,.gif,.webp,.mp3,.m4a,.wav,.mp4,.webm,.zip,.rar';
function fileIcon(name) {
  const e = fileExt(name);
  const map = { pdf: ['PDF', '#d64541'], doc: ['W', '#2b579a'], docx: ['W', '#2b579a'], ppt: ['P', '#c43e1c'], pptx: ['P', '#c43e1c'], xls: ['X', '#217346'], xlsx: ['X', '#217346'] };
  const [t, c] = map[e] || [e.toUpperCase().slice(0, 4) || 'FILE', '#5d6f7d'];
  return `<span class="file-badge" style="background:${c}">${esc(t)}</span>`;
}
function uploadFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', 'api/upload.php');
    x.setRequestHeader('X-Requested-With', 'hoclieu');
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((100 * e.loaded) / e.total));
    x.onload = () => { let b = {}; try { b = JSON.parse(x.responseText); } catch {} x.status === 200 && b.file_path ? resolve(b) : reject(new Error(b.error || `Tải file thất bại (mã ${x.status}). File có thể vượt giới hạn của hosting.`)); };
    x.onerror = () => reject(new Error('Mất kết nối khi tải file'));
    const fd = new FormData(); fd.append('file', file); x.send(fd);
  });
}
/* Xem trước file ngay trong bài: PDF, ảnh, video, âm thanh; Word/PowerPoint/Excel qua trình xem Office Online */
function filePreview(m) {
  if (!m.file_path) return '';
  const e = fileExt(m.file_path), src = esc(m.file_path);
  if (e === 'pdf') return `<div class="embed tall"><iframe src="${src}#view=FitH" loading="lazy"></iframe></div>`;
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(e)) return `<img src="${src}" alt="${esc(m.file_name)}" style="max-width:100%;border-radius:10px">`;
  if (['mp4', 'webm'].includes(e)) return `<video src="${src}" controls style="width:100%;border-radius:10px"></video>`;
  if (['mp3', 'm4a', 'wav'].includes(e)) return `<audio src="${src}" controls style="width:100%"></audio>`;
  if (['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'].includes(e) && !/^(localhost|127\.|192\.168\.)/.test(location.hostname)) {
    const abs = new URL(m.file_path, location.href).href;
    return `<div class="embed tall"><iframe src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(abs)}" loading="lazy"></iframe></div>`;
  }
  return '';
}
function embedFor(url) {
  if (!url) return '';
  let m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return `https://www.youtube.com/embed/${m[1]}`;
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  m = url.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([\w-]+)/);
  if (m) return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  return '';
}

async function renderStudentApp(asStudent, parts) {
  const extra = asStudent ? { as_student: asStudent } : {};
  const base = asStudent ? `#/thu-vai/${asStudent}` : '#';
  app.innerHTML = `${asStudent ? `<div class="preview-bar">${ic('eye')} Đang thử vai học sinh — bài làm thử không được lưu. <a class="btn ghost sm" href="#/thu-vai">Thoát thử vai</a></div>` : ''}
    <div class="stu-top">${BRAND}<span class="spacer"></span><span id="who"></span>${asStudent ? '' : `<button class="chip" id="out">${ic('logout')} Đăng xuất</button>`}</div>
    <div class="stu-main" id="page"><div class="empty">Đang tải…</div></div>`;
  $('#out')?.addEventListener('click', guard(async () => { await api('logout'); location.hash = ''; await boot(); }));
  const el = $('#page');
  try {
    const data = await api('my_assignments', extra);
    $('#who').textContent = `${data.student.name} · Lớp ${data.student.class_name}`;
    if (parts[0] === 'bai' && parts[1]) return await studentAssignment(el, Number(parts[1]), extra, base);
    const todo = data.assignments.filter((a) => !a.submission), done = data.assignments.filter((a) => a.submission);
    const item = (a) => `<a class="card assign" href="${base}/bai/${a.id}" style="text-decoration:none;color:inherit"><div class="ico">${ic(a.submission ? 'check' : 'book')}</div>
      <div class="info"><h3>${esc(a.topic_name)}</h3><div class="muted small">${esc(a.subject_name)}${a.due_date ? ` · Hạn nộp ${fmtDate(a.due_date)}` : ''}</div>${a.note ? `<div class="small">${esc(a.note)}</div>` : ''}</div>
      ${levelPill(a.my_level)}${a.submission ? `<span class="cell-score" style="background:#e4f6f1">${a.submission.total ? Math.round((100 * a.submission.score) / a.submission.total) : 100}%</span>` : '<span class="btn sm">Làm bài</span>'}</a>`;
    el.innerHTML = `<h1 style="margin-bottom:6px">Chào ${esc(data.student.name.split(' ').pop())}!</h1><p class="muted" style="margin-top:0">Bạn có ${todo.length} bài cần làm.</p>
      <h2 style="margin:22px 0 12px;font-size:20px">Bài cần làm</h2><div class="assign-list">${todo.map(item).join('') || '<div class="card empty">Không có bài nào cần làm. 🎉</div>'}</div>
      ${done.length ? `<h2 style="margin:28px 0 12px;font-size:20px">Đã hoàn thành</h2><div class="assign-list">${done.map(item).join('')}</div>` : ''}`;
  } catch (e) { el.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
}

function renderQuestions(qs) {
  let lastCtx = null, n = 0;
  return qs.map((q) => {
    const t = q.qtype || 'mcq';
    n++;
    const ctx = q.context && q.context !== lastCtx ? `<div class="q-ctx">${esc(q.context)}</div>` : '';
    lastCtx = q.context || null;
    let body = '';
    if (t === 'mcq') body = q.options.map((o, j) => `<label data-o="${j}"><input type="radio" name="q${q.id}" value="${j}"> <b>${'ABCDEF'[j]}.</b> ${esc(o)}</label>`).join('');
    if (t === 'tf') body = `<div class="tf-grid">${q.options.map((o, j) => `<div class="tf-row" data-i="${j}"><span><b>${'abcdef'[j]})</b> ${esc(o)}</span>
      <label class="tf-btn"><input type="radio" name="q${q.id}_${j}" value="1"> Đúng</label><label class="tf-btn"><input type="radio" name="q${q.id}_${j}" value="0"> Sai</label></div>`).join('')}</div>`;
    if (t === 'short') body = `<input class="input short-ans" name="q${q.id}" placeholder="Nhập câu trả lời" autocomplete="off" style="max-width:320px">`;
    return `${ctx}<div class="q" data-q="${q.id}" data-t="${t}"><div class="qt">Câu ${n}. <span class="muted small">(${QTYPES[t]})</span><br>${esc(q.text).replace(/\n/g, '<br>')}</div>${body}<div class="exp hidden"></div></div>`;
  }).join('');
}
function collectAnswers(f, qs) {
  const answers = {};
  qs.forEach((q) => {
    const t = q.qtype || 'mcq';
    if (t === 'mcq') { const v = $(`input[name="q${q.id}"]:checked`, f); if (v) answers[q.id] = Number(v.value); }
    if (t === 'tf') answers[q.id] = q.options.map((_, j) => { const v = $(`input[name="q${q.id}_${j}"]:checked`, f); return v ? v.value === '1' : null; });
    if (t === 'short') { const v = $(`input[name="q${q.id}"]`, f).value.trim(); if (v) answers[q.id] = v; }
  });
  return answers;
}
function showResults(f, r) {
  r.result.forEach((x) => {
    const box = $(`[data-q="${x.id}"]`, f);
    $$('input', box).forEach((i) => (i.disabled = true));
    if (x.qtype === 'tf') {
      x.answer.forEach((v, j) => {
        const row = $(`.tf-row[data-i="${j}"]`, box);
        row.classList.add(x.chosen[j] === v ? 'right' : 'wrong');
        row.insertAdjacentHTML('beforeend', `<span class="tf-key">${v ? 'Đúng' : 'Sai'}</span>`);
      });
      box.insertAdjacentHTML('beforeend', `<div class="small muted">Điểm câu này: ${String(x.points).replace('.', ',')}/1</div>`);
    } else if (x.qtype === 'short') {
      const inp = $('input', box); inp.classList.add(x.correct ? 'right' : 'wrong');
      if (!x.correct) inp.insertAdjacentHTML('afterend', `<div class="small">Đáp án đúng: <b class="t-ok">${esc(x.answer.join(' hoặc '))}</b></div>`);
    } else {
      $(`[data-o="${x.answer}"]`, box)?.classList.add('right');
      if (!x.correct && x.chosen >= 0) $(`[data-o="${x.chosen}"]`, box)?.classList.add('wrong');
    }
    if (x.explanation) { const ex = $('.exp', box); ex.textContent = 'Giải thích: ' + x.explanation; ex.classList.remove('hidden'); }
  });
}
async function studentAssignment(el, id, extra, base) {
  const d = await api('assignment_open', { id, ...extra });
  const a = d.assignment;
  el.innerHTML = `<a href="${base}/" class="small">← Danh sách bài</a>
    <div class="card mt"><div class="toolbar" style="margin:0"><div><h1 style="font-size:26px">${esc(a.topic_name)}</h1><div class="muted">${esc(a.subject_name)}${a.due_date ? ` · Hạn nộp ${fmtDate(a.due_date)}` : ''}</div></div><span class="spacer"></span>${levelPill(d.level)}</div>
      ${a.note ? `<div class="notice mt" style="margin-bottom:0">${esc(a.note)}</div>` : ''}</div>
    <div class="card mt"><h2 style="margin-bottom:12px">1. Học liệu</h2><div style="display:grid;gap:12px">
      ${d.materials.map((m) => { const emb = embedFor(m.url); return `<div class="mat"><div class="mat-head">${ic(m.type === 'video' ? 'eye' : 'book')}<b>${esc(m.title)}</b><span class="muted small">${esc(TYPES[m.type] || '')}</span></div>
        ${m.content ? `<pre>${esc(m.content)}</pre>` : ''}${filePreview(m)}${emb ? `<div class="embed"><iframe src="${esc(emb)}" allowfullscreen loading="lazy"></iframe></div>` : ''}
        <div class="toolbar" style="margin:0">${m.file_path ? `<a class="btn sm" href="${esc(m.file_path)}" download="${esc(m.file_name)}">${ic('download')} Tải về ${esc(m.file_name)} (${fmtSize(m.file_size)})</a>` : ''}
        ${m.url ? `<a class="btn ghost sm" href="${esc(m.url)}" target="_blank" rel="noopener">${ic('link')} Mở liên kết</a>` : ''}</div></div>`; }).join('') || '<div class="muted">Chủ đề này chưa có học liệu.</div>'}</div></div>
    <form class="card mt" id="quiz"><h2 style="margin-bottom:12px">2. Luyện tập (${d.questions.length} câu)</h2><div style="display:grid;gap:12px">
      ${renderQuestions(d.questions) || '<div class="muted">Chưa có câu hỏi. Đọc xong học liệu, bấm Hoàn thành.</div>'}</div>
      <div id="res"></div><div class="mt"><button class="btn lg">${ic('send')} ${d.questions.length ? 'Nộp bài' : 'Hoàn thành'}</button></div></form>`;
  const f = $('#quiz', el);
  f.addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    const answers = collectAnswers(f, d.questions);
    const missing = d.questions.filter((q) => answers[q.id] == null || (Array.isArray(answers[q.id]) && answers[q.id].some((v) => v == null))).length;
    if (missing && !(await confirmBox(`Bạn còn ${missing} câu chưa trả lời đủ. Vẫn nộp bài?`, 'Nộp bài'))) return;
    const r = await api('submit', { id, answers, ...extra });
    showResults(f, r);
    const pct = r.total ? Math.round((100 * r.score) / r.total) : 100;
    const pts = String(r.points).replace('.', ',');
    $('#res', f).innerHTML = `<div class="result-box"><div class="muted">Kết quả</div><div class="big-pct">${pct}%</div><div>Đạt ${pts}/${r.count} điểm${r.saved ? '' : ' · (thử vai, không lưu)'}</div>
      <a class="btn mt" href="${base}/">Về danh sách bài</a></div>`;
    $('button.lg', f).remove();
    $('#res', f).scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
}

boot();
})();
