/**
 * demo-boot.js – KHỞI ĐỘNG BẢN CHẠY TRÊN TRÌNH DUYỆT
 *  1) Dựng "máy chủ" (backend.js) với các dịch vụ giả lập trong gas-shim.js.
 *  2) Lần đầu mở: khởi tạo hệ thống (như bấm "Khởi tạo hệ thống" trong Google Sheet), tạo 40 phiếu mẫu,
 *     nạp danh sách thiết bị mẫu (demo-data.js), đặt mật khẩu dùng thử cho các tài khoản mẫu.
 *  3) Hiện bảng "Tài khoản dùng thử" ở góc màn hình.
 */
(function (root) {
  'use strict';
  var DEMO_PW = 'Demo@2026';
  var DEMO_USERS = [
    ['admin', 'Quản trị hệ thống (mọi vai trò)'], ['canbo.mau', 'Người đề nghị'], ['truongphong.mau', 'Lãnh đạo phòng'], ['photruongphong.mau', 'Phó trưởng phòng'],
    ['vanphong.mau', 'Chuyên viên Văn phòng'], ['chanhvp.mau', 'Chánh Văn phòng'], ['giamdoc.mau', 'Giám đốc Sở'], ['phogiamdoc.mau', 'Phó Giám đốc Sở'],
    ['cntt.mau', 'Bộ phận CNTT'], ['hanhchinh.mau', 'Bộ phận Hành chính quản trị'], ['thuchien.mau', 'Người thực hiện']
  ];

  if (/[?&]reset=1/.test(root.location ? root.location.search : '')) {
    root.GAS.resetAll();
    if (root.history) root.history.replaceState(null, '', root.location.pathname);
  }

  var S = root.GAS.services;
  var B = root.createBackend(S.Utilities, S.SpreadsheetApp, S.PropertiesService, S.LockService, S.MailApp, S.ScriptApp, S.DriveApp, S.CacheService,
    S.DocumentApp, S.UrlFetchApp, S.Session, S.HtmlService);
  root.GAS.setBackend(B);

  function seed() {
    B.khoiTaoHeThong();          // tạo sheet, danh mục, cấu hình, người dùng mẫu, tài khoản admin
    B.taoDuLieuMau();            // 40 phiếu mẫu

    // Đặt mật khẩu dùng thử (không bắt buộc đổi) cho mọi tài khoản đang có
    var sh = S.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('NguoiDung'), n = sh.getLastRow();
    for (var r = 2; r <= n; r++) {
      if (!sh.getRange(r, 1).getValue()) continue;
      sh.getRange(r, 10, 1, 4).setValues([[B.makeHash_(DEMO_PW), false, 0, '']]);
    }

    // Danh sách thiết bị mẫu: đi qua đúng quy trình "xem trước → áp dụng" của chức năng nhập thiết bị
    if (root.DEMO_INVENTORY && root.DEMO_INVENTORY.length) {
      var admin = B.readUsers_().filter(function (u) { return u.email === 'admin'; })[0];
      admin.realIsAdmin = true;   // như khi quản trị đăng nhập thật (xem currentUser_ trong Workflow.gs)
      var pv = B.invImportPreview_(admin, root.DEMO_INVENTORY, 'MERGE');
      B.invImportApply_(admin, root.DEMO_INVENTORY, 'MERGE', pv.token, '');
    }
    root.GAS.persist();
  }

  if (!root.GAS.hasData()) {
    try { seed(); } catch (e) { console.error('Khởi tạo dữ liệu mẫu lỗi:', e); root.GAS.resetAll(); throw e; }
  }

  /* ---------- Bảng "Tài khoản dùng thử" ---------- */
  if (typeof document === 'undefined') return;
  function el(tag, attrs, html) { var e = document.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (html) e.innerHTML = html; return e; }
  var css = el('style', {}, '' +
    '#demo-fab{position:fixed;right:12px;bottom:72px;z-index:9000;background:#0369D9;color:#fff;border:0;border-radius:20px;padding:8px 14px;font:600 13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer}' +
    '#demo-panel{position:fixed;right:12px;bottom:114px;z-index:9000;width:min(340px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:#fff;color:#222;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:12px 14px;font:13px/1.45 system-ui,sans-serif}' +
    '#demo-panel[hidden]{display:none}#demo-panel h4{margin:0 0 6px;font-size:14px}#demo-panel table{width:100%;border-collapse:collapse;margin:6px 0}' +
    '#demo-panel td{padding:3px 4px;border-bottom:1px solid #eef2f7}#demo-panel code{background:#eef3fa;padding:1px 5px;border-radius:4px;cursor:pointer}' +
    '#demo-panel button{margin-top:6px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:5px 10px;cursor:pointer;font:inherit}' +
    '#demo-panel .warn{color:#b45309;font-size:12px}');
  document.head.appendChild(css);
  var fab = el('button', { id: 'demo-fab', type: 'button', title: 'Tài khoản dùng thử' }, '🔑 Tài khoản dùng thử');
  var panel = el('div', { id: 'demo-panel', hidden: '' });
  panel.innerHTML = '<h4>Bản demo chạy trên trình duyệt</h4>' +
    '<div>Mật khẩu mọi tài khoản: <code data-copy="' + DEMO_PW + '">' + DEMO_PW + '</code></div>' +
    '<table>' + DEMO_USERS.map(function (u) { return '<tr><td><code data-copy="' + u[0] + '">' + u[0] + '</code></td><td>' + u[1] + '</td></tr>'; }).join('') + '</table>' +
    '<div class="warn">Dữ liệu chỉ lưu trong trình duyệt này (không gửi đi đâu, không chia sẻ giữa các máy). Đây là dữ liệu giả để thử, đừng nhập thông tin thật.</div>' +
    '<button type="button" id="demo-reset">Xóa và nạp lại dữ liệu mẫu</button>';
  panel.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-copy]');
    if (c) {
      var u = document.querySelector('input[autocomplete=username], input[name=username], #lg-user, input[type=text]');
      var p = document.querySelector('input[type=password]');
      var v = c.getAttribute('data-copy');
      if (v === DEMO_PW) { if (p) { p.value = v; p.dispatchEvent(new Event('input', { bubbles: true })); } }
      else if (u) { u.value = v; u.dispatchEvent(new Event('input', { bubbles: true })); if (p) { p.value = DEMO_PW; p.dispatchEvent(new Event('input', { bubbles: true })); } }
    }
    if (e.target.id === 'demo-reset' && root.confirm('Xóa toàn bộ dữ liệu đã nhập trong trình duyệt này và nạp lại dữ liệu mẫu?')) { root.GAS.resetAll(); root.location.reload(); }
  });
  fab.addEventListener('click', function () { panel.hidden = !panel.hidden; });
  document.body.appendChild(panel); document.body.appendChild(fab);
})(typeof window !== 'undefined' ? window : globalThis);
