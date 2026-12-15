/**
 * ============================================================================
 *  Alerts.gs  –  EMAIL CẢNH BÁO GỬI BỘ PHẬN QUẢN TRỊ
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Gửi email CẢNH BÁO cho người phụ trách (khác với email "thông báo từng phiếu" ở Workflow.gs › notify_):
 *      1. BẢN TỔNG HỢP MỖI SÁNG (canhBaoHangNgay – chạy bằng trình kích hoạt theo giờ):
 *           - phiếu QUÁ HẠN / SẮP QUÁ HẠN (theo "ngày cần hoàn thành")
 *           - phiếu TỒN ĐỌNG: nằm ở một bước quá N ngày chưa ai xử lý
 *         Mỗi BỘ PHẬN (CNTT, Hành chính quản trị…) chỉ nhận phiếu thuộc bộ phận mình;
 *         Chánh / Phó Chánh Văn phòng (vai trò CHANHVP) nhận bản của TOÀN SỞ.
 *      2. BÁO NGAY (alertEvent_ – gọi từ notify_): phiếu KHẨN hoặc GIÁ TRỊ LỚN đi qua các bước
 *         Lãnh đạo phòng / Chánh Văn phòng / Bộ phận xử lý.
 *      3. CẢNH BÁO HỆ THỐNG (alertSystem_): tài khoản bị khóa do nhập sai, khóa API AI bị từ chối… → gửi ADMIN.
 *
 *  NGƯỜI NHẬN = người dùng có vai trò tương ứng và có điền "Email nhận thông báo" (cột I sheet NguoiDung)
 *               + danh sách email bổ sung do quản trị khai (CauHinh › CANH_BAO_EMAIL_THEM, sửa ở Quản trị › Cảnh báo email).
 *
 *  CẤU HÌNH (CauHinh):  CANH_BAO_BAT, CANH_BAO_GIO, CANH_BAO_TON_DONG_NGAY, CANH_BAO_GIA_TRI, CANH_BAO_UU_TIEN,
 *                       CANH_BAO_NGAY, CANH_BAO_HE_THONG, CANH_BAO_EMAIL_THEM.  (độc lập với GUI_EMAIL)
 *  AN TOÀN:  lỗi gửi cảnh báo không bao giờ làm hỏng thao tác chính; kiểm tra hạn mức email trong ngày trước khi gửi;
 *            mỗi lần gửi ghi 1 dòng NhatKy (không ghi nội dung); cảnh báo hệ thống chỉ gửi 1 lần/ngày/sự việc.
 * ============================================================================
 */

var ALERT_HANDLER = 'canhBaoHangNgay';
var ALERT_SENT_PROP = 'ALERT_SENT';
var ALERT_SYS_USER = { email: 'he-thong', ten: 'Hệ thống', actingAs: false };
var ALERT_WHOLE = '*';            // khóa "toàn Sở" trong danh sách email bổ sung
var ALERT_SYSTEM = 'HE_THONG';    // khóa "cảnh báo hệ thống" trong danh sách email bổ sung
var ALERT_STUCK_STATUS = ['CHO_TP', 'CHO_CVP', 'CHO_LD', 'CHO_VP', 'DA_DUYET', 'CHO_NGHIEM_THU'];   // "đang chờ ai đó xử lý"

/* ---------- Đọc cấu hình cảnh báo ---------- */

/** Gom các khóa CANH_BAO_* thành một đối tượng đã chuẩn hóa */
function alertCfg_(cfg) {
  var emails = {};
  try { emails = JSON.parse(str_(cfg.CANH_BAO_EMAIL_THEM) || '{}') || {}; } catch (e) { emails = {}; }
  return {
    bat: bool_(cfg.CANH_BAO_BAT),
    gio: Math.min(23, Math.max(0, Math.floor(Number(cfg.CANH_BAO_GIO)))) || 0,
    tonDong: Math.max(1, Math.floor(Number(cfg.CANH_BAO_TON_DONG_NGAY)) || 3),
    giaTri: Number(cfg.CANH_BAO_GIA_TRI) || 0,
    uuTien: str_(cfg.CANH_BAO_UU_TIEN).split(',').map(str_).filter(function (x) { return x; }),
    ngay: bool_(cfg.CANH_BAO_NGAY),
    heThong: bool_(cfg.CANH_BAO_HE_THONG),
    emails: emails
  };
}

function validMail_(s) { return /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(s); }

/** Tách chuỗi email (phân cách bằng dấu phẩy, chấm phẩy, xuống dòng, khoảng trắng) → mảng email hợp lệ không trùng */
function splitMails_(v) {
  var out = [];
  (Array.isArray(v) ? v : String(v || '').split(/[\s,;]+/)).forEach(function (x) {
    x = str_(x).toLowerCase();
    if (x && validMail_(x) && out.indexOf(x) < 0) out.push(x);
  });
  return out;
}

/** Nhóm người nhận: ALERT_WHOLE = Chánh/Phó Chánh VP + email bổ sung toàn Sở; tên bộ phận = người BOPHAN của bộ phận + email bổ sung của bộ phận;
 *  ALERT_SYSTEM = ADMIN + email bổ sung hệ thống. Trả về mảng email (đã bỏ trùng). */
function alertRecipients_(users, ac, group) {
  var to = [];
  var add = function (list) { list.forEach(function (m) { if (m && to.indexOf(m) < 0) to.push(m); }); };
  var mails = function (list) { return list.filter(function (u) { return u.active && u.mail; }).map(function (u) { return String(u.mail).toLowerCase(); }); };
  if (group === ALERT_WHOLE) add(mails(users.filter(function (u) { return u.roles.indexOf('CHANHVP') >= 0; })));
  else if (group === ALERT_SYSTEM) add(mails(users.filter(function (u) { return u.roles.indexOf('ADMIN') >= 0; })));
  else add(mails(users.filter(function (u) { return u.roles.indexOf('BOPHAN') >= 0 && u.boPhan === group; })));
  add(splitMails_(ac.emails[group]));
  return to;
}

/* ---------- Gửi thư (có kiểm tra hạn mức) ---------- */

/** Gửi một email cảnh báo; trả về số người nhận đã gửi (0 nếu không gửi). Không ném lỗi ra ngoài. */
function alertSend_(to, subject, html, cfg) {
  if (!to.length) return 0;
  try {
    var left = MailApp.getRemainingDailyQuota ? MailApp.getRemainingDailyQuota() : 1000;
    if (left < to.length) {
      console.error('Hết hạn mức email trong ngày (còn ' + left + ', cần ' + to.length + '), bỏ qua cảnh báo: ' + subject);
      return 0;
    }
    MailApp.sendEmail({ to: to.join(','), subject: subject, htmlBody: html, name: cfg.TEN_CO_QUAN });
    return to.length;
  } catch (e) { console.error('Lỗi gửi email cảnh báo: ' + e); return 0; }
}

function alertLog_(what, note) {
  try { appendLog_('CB:' + what, ALERT_SYS_USER, 'Gửi cảnh báo email: ' + what, '', '', note || ''); } catch (e) { console.error(e); }
}

function alertWrap_(cfg, lead, bodyHtml) {
  var url = appUrl_();
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1F2D3D"><p>' + esc_(lead) + '</p>' + bodyHtml +
    (url ? '<p><a href="' + esc_(url) + '">Mở ứng dụng</a></p>' : '') +
    '<p style="color:#778;font-size:12px">Email tự động từ ' + esc_(cfg.TEN_CO_QUAN) + '. Không trả lời email này.</p></div>';
}

/* ============================================================================
   1. BẢN TỔNG HỢP MỖI SÁNG
   ============================================================================ */

/** Số ngày (nguyên, ≥ 0) kể từ lần cập nhật cuối của phiếu; '' nếu không đọc được */
function alertDaysSince_(p) {
  var d = parseDate_(p.capNhat);
  if (!d) return '';
  var t0 = parseDate_(fmt_(new Date(), 'yyyy-MM-dd'));
  var d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((t0.getTime() - d0.getTime()) / 86400000));
}

/**
 * Tìm phiếu cần cảnh báo. Trả về { all: [item], theoBoPhan: { tenBoPhan: [item] } }.
 * item = { ma, tomTat, phong, trangThai, boPhan, nguoiThucHien, lyDo: [ 'Quá hạn 2 ngày', 'Tồn đọng 4 ngày' ], mucDo: 0|1|2 (càng cao càng gấp) }
 */
function alertCollect_(cfg, ac) {
  var res = { all: [], theoBoPhan: {} };
  readAll_().forEach(function (p) {
    if (p.trangThai === 'NHAP' || CLOSED_STATUS.indexOf(p.trangThai) >= 0) return;
    var lyDo = [], muc = 0;
    var due = dueOf_(p, cfg), left = due.han ? daysLeft_(due.han) : null;
    if (left !== null && left < 0) { lyDo.push('Quá hạn ' + (-left) + ' ngày'); muc = 2; }
    else if (left !== null && left <= cfg.SO_NGAY_SAP_QUA_HAN) { lyDo.push(left === 0 ? 'Đến hạn hôm nay' : 'Còn ' + left + ' ngày là đến hạn'); muc = Math.max(muc, 1); }
    if (ALERT_STUCK_STATUS.indexOf(p.trangThai) >= 0) {
      var ds = alertDaysSince_(p);
      if (ds !== '' && ds >= ac.tonDong) { lyDo.push('Tồn đọng ' + ds + ' ngày ở bước này'); muc = Math.max(muc, 1); }
    }
    if (!lyDo.length) return;
    var it = { ma: p.ma, tomTat: p.tomTat, phong: p.phong, trangThai: p.trangThai, boPhan: p.boPhanXuLy || '', nguoiThucHien: p.nguoiThucHien || '', lyDo: lyDo, mucDo: muc };
    res.all.push(it);
    if (it.boPhan) (res.theoBoPhan[it.boPhan] = res.theoBoPhan[it.boPhan] || []).push(it);
  });
  var sortFn = function (a, b) { return b.mucDo - a.mucDo || (a.ma < b.ma ? -1 : 1); };
  res.all.sort(sortFn);
  Object.keys(res.theoBoPhan).forEach(function (k) { res.theoBoPhan[k].sort(sortFn); });
  return res;
}

/** Bảng HTML các phiếu cần chú ý */
function alertTableHtml_(items, withBoPhan) {
  var th = 'style="border:1px solid #CBD5E1;padding:6px 8px;background:#0369D9;color:#fff;text-align:left;font-size:13px"';
  var td = function (c) { return 'style="border:1px solid #CBD5E1;padding:6px 8px;font-size:13px;' + (c ? 'color:' + c + ';font-weight:bold;' : '') + 'vertical-align:top"'; };
  var rows = items.slice(0, 100).map(function (it) {
    return '<tr><td ' + td() + '>' + esc_(it.ma) + '</td><td ' + td() + '>' + esc_(it.tomTat) + '</td><td ' + td() + '>' + esc_(it.phong) + '</td>' +
      '<td ' + td() + '>' + esc_((STATUS[it.trangThai] || {}).label || it.trangThai) + (withBoPhan && it.boPhan ? '<br><span style="color:#667">' + esc_(it.boPhan) + '</span>' : '') + '</td>' +
      '<td ' + td(it.mucDo >= 2 ? '#B3261E' : '#B26A00') + '>' + esc_(it.lyDo.join('; ')) + '</td></tr>';
  }).join('');
  return '<table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Mã phiếu</th><th ' + th + '>Nội dung</th><th ' + th + '>Phòng</th><th ' + th + '>Trạng thái</th><th ' + th + '>Cảnh báo</th></tr>' + rows + '</table>' +
    (items.length > 100 ? '<p>… và ' + (items.length - 100) + ' phiếu khác (xem trong ứng dụng).</p>' : '');
}

/** Lập kế hoạch gửi: mảng { group, tenNhom, to:[email], items:[…], subject, html }. Nhóm không có phiếu hoặc không có người nhận bị bỏ (kèm lý do trong skipped). */
function alertPlan_(cfg, ac) {
  var users = readUsers_(), col = alertCollect_(cfg, ac), plan = [], skipped = [];
  var today = fmt_(new Date(), 'dd/MM/yyyy');
  var seen = {};    // email đã nhận bản toàn Sở thì không nhận lại bản bộ phận
  var groups = [{ g: ALERT_WHOLE, ten: 'Toàn Sở', items: col.all }];
  Object.keys(col.theoBoPhan).sort().forEach(function (b) { groups.push({ g: b, ten: b, items: col.theoBoPhan[b] }); });
  groups.forEach(function (x) {
    if (!x.items.length) return;
    var to = alertRecipients_(users, ac, x.g).filter(function (m) { return !seen[m]; });
    if (!to.length) { skipped.push({ nhom: x.ten, soPhieu: x.items.length, lyDo: 'Chưa có người nhận (cần người có vai trò phù hợp và Email nhận thông báo, hoặc email bổ sung)' }); return; }
    to.forEach(function (m) { seen[m] = 1; });
    var nQ = x.items.filter(function (i) { return i.lyDo.some(function (l) { return /^Quá hạn/.test(l); }); }).length;
    plan.push({
      group: x.g, tenNhom: x.ten, to: to, items: x.items,
      subject: '[Cảnh báo] ' + x.items.length + ' phiếu cần chú ý' + (nQ ? ' (' + nQ + ' quá hạn)' : '') + ' – ' + x.ten + ' – ' + today,
      html: alertWrap_(cfg, x.g === ALERT_WHOLE ? 'Tổng hợp phiếu đề nghị cần chú ý của toàn Sở (quá hạn, sắp đến hạn, tồn đọng ≥ ' + ac.tonDong + ' ngày).' :
        'Tổng hợp phiếu đề nghị cần chú ý thuộc bộ phận ' + x.ten + ' (quá hạn, sắp đến hạn, tồn đọng ≥ ' + ac.tonDong + ' ngày).', alertTableHtml_(x.items, x.g === ALERT_WHOLE))
    });
  });
  return { plan: plan, skipped: skipped, tong: col.all.length };
}

/** HÀM CHẠY THEO GIỜ (trình kích hoạt). Cũng gọi được thủ công từ menu / nút "Gửi ngay". Trả về { soThu, soNguoi, nhom } */
function canhBaoHangNgay() {
  var cfg = readConfig_(), ac = alertCfg_(cfg);
  if (!ac.bat) return { soThu: 0, soNguoi: 0, nhom: [], tat: true };
  var pl = alertPlan_(cfg, ac), sent = 0, mails = 0, names = [];
  pl.plan.forEach(function (x) {
    var n = alertSend_(x.to, x.subject, x.html, cfg);
    if (n) { sent++; mails += n; names.push(x.tenNhom); }
  });
  alertLog_('tổng hợp', sent + ' thư, ' + mails + ' người nhận, ' + pl.tong + ' phiếu' + (pl.skipped.length ? ', ' + pl.skipped.length + ' nhóm chưa có người nhận' : ''));
  return { soThu: sent, soNguoi: mails, nhom: names, boQua: pl.skipped, soPhieu: pl.tong };
}

/* ============================================================================
   2. BÁO NGAY: PHIẾU KHẨN / GIÁ TRỊ LỚN
   ============================================================================ */

/** Gọi từ notify_ mỗi khi phiếu chuyển bước. Chỉ báo khi phiếu KHẨN hoặc GIÁ TRỊ ≥ ngưỡng và đang tới người xử lý ở các bước TP / CVP / bộ phận. */
function alertEvent_(event, p, cfg) {
  try {
    var ac = alertCfg_(cfg);
    if (!ac.bat || !ac.ngay) return;
    if (event !== 'submitted' && event !== 'forward') return;
    if (['CHO_TP', 'CHO_CVP', 'CHO_VP'].indexOf(p.trangThai) < 0) return;
    var khan = ac.uuTien.indexOf(str_(p.mucUuTien)) >= 0;
    var lon = ac.giaTri > 0 && (Number(p.tongDuKien) || 0) >= ac.giaTri;
    if (!khan && !lon) return;
    var users = readUsers_(), to = alertRecipients_(users, ac, ALERT_WHOLE);
    var why = [];
    if (khan) why.push('mức ưu tiên "' + p.mucUuTien + '"');
    if (lon) why.push('giá trị dự kiến ' + Number(p.tongDuKien).toLocaleString('vi-VN') + ' đồng (≥ ' + ac.giaTri.toLocaleString('vi-VN') + ')');
    if (p.trangThai === 'CHO_VP' && p.boPhanXuLy) alertRecipients_(users, ac, p.boPhanXuLy).forEach(function (m) { if (to.indexOf(m) < 0) to.push(m); });
    var name = p.ma + ' – ' + p.tomTat;
    var body = '<p><b>' + esc_(name) + '</b><br>Phòng: ' + esc_(p.phong) + '<br>Người đề nghị: ' + esc_(p.nguoiTaoTen) +
      '<br>Trạng thái: ' + esc_((STATUS[p.trangThai] || {}).label || p.trangThai) + (p.boPhanXuLy ? '<br>Bộ phận xử lý: ' + esc_(p.boPhanXuLy) : '') +
      '<br>Lý do cảnh báo: ' + esc_(why.join('; ')) + '</p>';
    var n = alertSend_(to, '[Cảnh báo ngay] Phiếu ' + (khan ? 'khẩn' : 'giá trị lớn') + ' ' + name, alertWrap_(cfg, 'Có phiếu đề nghị cần chú ý ngay.', body), cfg);
    if (n) alertLog_('báo ngay ' + p.ma, n + ' người nhận');
  } catch (e) { console.error('alertEvent_: ' + e); }
}

/* ============================================================================
   3. CẢNH BÁO HỆ THỐNG (gửi ADMIN, mỗi sự việc tối đa 1 lần / ngày)
   ============================================================================ */
function alertSystem_(key, subject, text) {
  try {
    var cfg = readConfig_(), ac = alertCfg_(cfg);
    if (!ac.bat || !ac.heThong) return;
    var props = PropertiesService.getScriptProperties(), today = fmt_(new Date(), 'yyyy-MM-dd'), s;
    try { s = JSON.parse(props.getProperty(ALERT_SENT_PROP) || '{}'); } catch (e) { s = {}; }
    if (s.d !== today) s = { d: today, k: {} };
    if (s.k[key]) return;
    var n = alertSend_(alertRecipients_(readUsers_(), ac, ALERT_SYSTEM), '[Cảnh báo hệ thống] ' + subject, alertWrap_(cfg, subject, '<p>' + esc_(text) + '</p>'), cfg);
    if (n) { s.k[key] = 1; props.setProperty(ALERT_SENT_PROP, JSON.stringify(s)); alertLog_('hệ thống ' + key, n + ' người nhận'); }
  } catch (e) { console.error('alertSystem_: ' + e); }
}

/* ============================================================================
   LỊCH GỬI HẰNG NGÀY (trình kích hoạt theo giờ)
   ============================================================================ */
function alertTriggers_() {
  return ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === ALERT_HANDLER; });
}

/** Cài (on = true) hoặc gỡ (on = false) lịch gửi hằng ngày. Luôn xóa lịch cũ trước để không bị trùng. Trả về trạng thái. */
function alertSchedule_(on) {
  alertTriggers_().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  var h = alertCfg_(readConfig_()).gio;
  if (on) ScriptApp.newTrigger(ALERT_HANDLER).timeBased().everyDays(1).atHour(h).inTimezone(tz_()).create();
  return alertScheduleStatus_();
}

function alertScheduleStatus_() { return { daCai: alertTriggers_().length > 0, soLich: alertTriggers_().length, gio: alertCfg_(readConfig_()).gio }; }

/** Chạy từ menu Google Sheet: cài / gỡ lịch (cần quyền quản lý trình kích hoạt – lần đầu Google sẽ hỏi cấp quyền) */
function caiLichCanhBao() {
  var s = alertSchedule_(true);
  ui_('Đã cài lịch gửi cảnh báo hằng ngày lúc khoảng ' + s.gio + ' giờ (Google chạy trong vòng 1 giờ quanh mốc này).\nNhớ bật CANH_BAO_BAT = TRUE (Quản trị › Cảnh báo email).');
}
function goLichCanhBao() { alertSchedule_(false); ui_('Đã gỡ lịch gửi cảnh báo hằng ngày.'); }

/* ============================================================================
   QUẢN TRỊ: đọc / lưu cài đặt, xem trước, gửi thử, gửi ngay
   ============================================================================ */
function alertAdminGet_(user) {
  needAdmin_(user);
  var cfg = readConfig_(), ac = alertCfg_(cfg), cat = readCatalog_(), users = readUsers_();
  var cnt = function (g) { return alertRecipients_(users, ac, g).length; };
  var nhom = [{ key: ALERT_WHOLE, ten: 'Toàn Sở (Chánh / Phó Chánh Văn phòng)', tuDong: cnt(ALERT_WHOLE) }]
    .concat((cat.BoPhan || []).map(function (b) { return { key: b, ten: 'Bộ phận ' + b, tuDong: cnt(b) }; }))
    .concat([{ key: ALERT_SYSTEM, ten: 'Cảnh báo hệ thống (ADMIN)', tuDong: cnt(ALERT_SYSTEM) }]);
  nhom.forEach(function (n) { n.emailThem = splitMails_(ac.emails[n.key]).join('\n'); });
  var quota = -1; try { quota = MailApp.getRemainingDailyQuota(); } catch (e) { quota = -1; }
  return { cfg: { bat: ac.bat, gio: ac.gio, tonDong: ac.tonDong, giaTri: ac.giaTri, uuTien: ac.uuTien, ngay: ac.ngay, heThong: ac.heThong },
    mucUuTien: cat.MucUuTien || [], nhom: nhom, lich: alertScheduleStatus_(), hanMucEmail: quota };
}

/** Lưu cài đặt. s = { bat, gio, tonDong, giaTri, uuTien:[…], ngay, heThong, emailThem: { khoa: 'email1\nemail2' } } */
function alertAdminSave_(user, s) {
  needAdmin_(user); s = s || {};
  var emails = {};
  Object.keys(s.emailThem || {}).forEach(function (k) {
    var raw = String(s.emailThem[k] || '').split(/[\s,;]+/).map(str_).filter(function (x) { return x; });
    var bad = raw.filter(function (x) { return !validMail_(x); });
    if (bad.length) throw new Error('Email không hợp lệ ở nhóm "' + (k === ALERT_WHOLE ? 'Toàn Sở' : k) + '": ' + bad.slice(0, 3).join(', '));
    var ok = splitMails_(raw);
    if (ok.length) emails[k] = ok;
  });
  var set = function (k, v) { adminSaveConfig_(user, k, v); };
  set('CANH_BAO_BAT', s.bat ? 'TRUE' : 'FALSE');
  set('CANH_BAO_GIO', s.gio);
  set('CANH_BAO_TON_DONG_NGAY', s.tonDong);
  set('CANH_BAO_GIA_TRI', s.giaTri);
  set('CANH_BAO_UU_TIEN', (s.uuTien || []).join(','));
  set('CANH_BAO_NGAY', s.ngay ? 'TRUE' : 'FALSE');
  set('CANH_BAO_HE_THONG', s.heThong ? 'TRUE' : 'FALSE');
  set('CANH_BAO_EMAIL_THEM', JSON.stringify(emails));
  // Đổi giờ gửi thì cập nhật luôn lịch đang chạy
  var st = alertScheduleStatus_();
  if (st.daCai) alertSchedule_(true);
  return alertScheduleStatus_();
}

/** Xem trước: ai sẽ nhận gì nếu gửi ngay bây giờ (KHÔNG gửi) */
function alertAdminPreview_(user) {
  needAdmin_(user);
  var cfg = readConfig_(), ac = alertCfg_(cfg), pl = alertPlan_(cfg, ac);
  return { tong: pl.tong, bat: ac.bat,
    thu: pl.plan.map(function (x) { return { nhom: x.tenNhom, soPhieu: x.items.length, nguoiNhan: x.to, tieuDe: x.subject, vi_du: x.items.slice(0, 3).map(function (i) { return i.ma + ' – ' + i.lyDo.join('; '); }) }; }),
    boQua: pl.skipped };
}

/** Gửi thử: toàn bộ nội dung chỉ gửi cho email nhận thông báo của chính quản trị đang đăng nhập */
function alertAdminTest_(user) {
  needAdmin_(user);
  var me = readUsers_().filter(function (u) { return u.email === user.email; })[0];
  if (!me || !me.mail) throw new Error('Tài khoản của bạn chưa có "Email nhận thông báo". Điền ở Quản trị › Người dùng › Sửa rồi thử lại.');
  var cfg = readConfig_(), ac = alertCfg_(cfg), pl = alertPlan_(cfg, ac);
  var body = pl.plan.length ? pl.plan.map(function (x) { return '<h3 style="margin:14px 0 4px">' + esc_(x.tenNhom) + ' (gửi tới ' + x.to.length + ' người)</h3>' + alertTableHtml_(x.items, x.group === ALERT_WHOLE); }).join('') :
    '<p>Hiện không có phiếu nào cần cảnh báo (hoặc chưa có người nhận).</p>';
  var n = alertSend_([me.mail], '[Cảnh báo – GỬI THỬ] Tổng hợp phiếu cần chú ý', alertWrap_(cfg, 'Đây là thư GỬI THỬ chỉ gửi cho bạn, để xem trước nội dung cảnh báo.', body), cfg);
  if (!n) throw new Error('Không gửi được (hết hạn mức email trong ngày hoặc lỗi dịch vụ gửi thư).');
  adminLog_(user, 'Gửi thử cảnh báo email', 'cho chính quản trị');
  return { guiToi: me.mail, soNhom: pl.plan.length };
}

/** Gửi thật ngay bây giờ (như lịch sáng). Cần CANH_BAO_BAT = TRUE. */
function alertAdminSendNow_(user) {
  needAdmin_(user);
  var r = canhBaoHangNgay();
  if (r.tat) throw new Error('Cảnh báo email đang tắt (CANH_BAO_BAT = FALSE).');
  adminLog_(user, 'Gửi cảnh báo email ngay', r.soThu + ' thư, ' + r.soNguoi + ' người nhận');
  return r;
}
