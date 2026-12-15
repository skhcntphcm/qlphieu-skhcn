/**
 * ============================================================================
 *  Data.gs  –  ĐỌC VÀ GHI DỮ LIỆU TRONG GOOGLE SHEETS
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Là "thủ kho": mọi chỗ khác trong ứng dụng muốn lấy hay lưu dữ liệu đều nhờ các hàm ở đây.
 *    Đọc danh mục, cấu hình, người dùng, phiếu, thiết bị trong phiếu, nhật ký, lựa chọn giao diện.
 *
 *  QUY ƯỚC ĐẶT TÊN: hàm có dấu gạch dưới ở cuối (vd readUsers_) là hàm nội bộ, giao diện
 *  web KHÔNG gọi trực tiếp được. Chỉ các hàm api_… trong Api.gs mới được giao diện gọi.
 *
 *  ÍT KHI PHẢI SỬA TỆP NÀY. Nếu cần thêm cột vào sheet NguoiDung, xem readUsers_.
 * ============================================================================
 */

/* ---------- Tiện ích nhỏ ---------- */

/** Múi giờ của dự án (đã đặt Asia/Ho_Chi_Minh trong appsscript.json) */
function tz_() { return Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh'; }

/** Định dạng ngày giờ thành chữ, vd fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss') */
function fmt_(d, f) { return Utilities.formatDate(d, tz_(), f); }

/** Mở file Google Sheets dữ liệu (file đang gắn với script, hoặc file ghi trong thuộc tính SS_ID) */
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

/** Chia sẻ tệp Drive theo cấu hình CHIA_SE_TEP (ai có liên kết / chỉ người trong tổ chức), chỉ quyền xem. Lỗi chia sẻ không làm hỏng thao tác. */
function shareFile_(file) {
  try {
    var mode = readConfig_().CHIA_SE_TEP;
    file.setSharing(mode === 'DOMAIN_WITH_LINK' ? DriveApp.Access.DOMAIN_WITH_LINK : DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { console.error('setSharing: ' + e); }
}

/** Lấy một trang tính theo tên; báo lỗi dễ hiểu nếu chưa khởi tạo */
function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) {
    throw new Error('Chưa khởi tạo hệ thống (thiếu sheet "' + name + '"). Mở Google Sheet > menu "Quản lý phiếu" > "Khởi tạo hệ thống".');
  }
  return s;
}

/** Biến mọi giá trị thành chữ đã cắt khoảng trắng đầu/cuối (rỗng nếu không có) */
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

/** TRUE/true/"TRUE" -> đúng; còn lại -> sai */
function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

/** Chuyển thành số (bỏ dấu phẩy, khoảng trắng); không phải số -> chuỗi rỗng */
function num_(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(String(v).replace(/[\s,]/g, ''));
  return isNaN(n) ? '' : n;
}

/** Chuyển chữ "2026-03-15" hoặc "2026-03-15 08:30:00" thành ngày; không hiểu -> rỗng */
function parseDate_(s) {
  if (s === '' || s === null || s === undefined) return '';
  if (s instanceof Date) return s;
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return '';
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}

/** Chặn "công thức độc hại": ô văn bản bắt đầu bằng = + - @ hoặc tab sẽ được thêm dấu ' phía trước */
function safeText_(v) {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v;
}

/* ---------- Danh mục & cấu hình ---------- */

/**
 * Đọc sheet DanhMuc: dòng 1 là tên danh mục, các dòng dưới là giá trị.
 * Trả về dạng { PhongBan: ['Văn phòng Sở', ...], LoaiDeNghi: [...], ... }
 */
function readCatalog_() {
  var sh = sheet_(SHEETS.DANHMUC);
  var vals = sh.getDataRange().getValues();
  var cat = {};
  if (!vals.length) return cat;
  for (var j = 0; j < vals[0].length; j++) {
    var key = str_(vals[0][j]);
    if (!key) continue;
    var list = [];
    for (var i = 1; i < vals.length; i++) {
      var v = str_(vals[i][j]);
      if (v) list.push(v);
    }
    cat[key] = list;
  }
  // Cột "bộ phận mặc định theo nhóm tài sản" có thể chưa có ở bản cài cũ: bổ sung giá trị mặc định
  if (!cat.NhomTaiSan) cat.NhomTaiSan = CATALOG_DEFAULTS.NhomTaiSan.slice();
  if (!cat.BoPhan) cat.BoPhan = CATALOG_DEFAULTS.BoPhan.slice();
  if (!cat.BoPhanMacDinh) cat.BoPhanMacDinh = CATALOG_DEFAULTS.BoPhanMacDinh.slice();
  return cat;
}

/** Bộ phận xử lý mặc định theo nhóm tài sản (dòng thứ n của NhomTaiSan ứng với dòng thứ n của BoPhanMacDinh) */
function defaultBoPhan_(catalog, nhom) {
  var i = (catalog.NhomTaiSan || []).indexOf(nhom);
  var bp = i >= 0 ? (catalog.BoPhanMacDinh || [])[i] : '';
  return bp || (catalog.BoPhan || [])[0] || '';
}

/** Đọc sheet CauHinh thành một đối tượng; khóa nào thiếu thì dùng giá trị mặc định trong Config.gs */
function readConfig_() {
  var cfg = {};
  CONFIG_DEFAULTS.forEach(function (r) { cfg[r[0]] = r[1]; });
  var sh = ss_().getSheetByName(SHEETS.CAUHINH);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      var k = str_(r[0]);
      if (k && r[1] !== '' && r[1] !== null) cfg[k] = r[1];
    });
  }
  cfg.NGUONG_LANH_DAO = Number(cfg.NGUONG_LANH_DAO) || 0;
  cfg.BUOC_LANH_DAO = str_(cfg.BUOC_LANH_DAO).toUpperCase() || 'NGUONG';
  cfg.CHO_PHEP_TU_DUYET = bool_(cfg.CHO_PHEP_TU_DUYET);
  cfg.GUI_EMAIL = bool_(cfg.GUI_EMAIL);
  cfg.SO_NGAY_SAP_QUA_HAN = Number(cfg.SO_NGAY_SAP_QUA_HAN) || 3;
  cfg.QUA_HAN_DUNG_NGAY_CAN = bool_(cfg.QUA_HAN_DUNG_NGAY_CAN);
  cfg.SO_NGAY_LUU_TRU_XOA = Number(cfg.SO_NGAY_LUU_TRU_XOA) || 365;
  cfg.CHIA_SE_TEP = str_(cfg.CHIA_SE_TEP).toUpperCase() === 'DOMAIN_WITH_LINK' ? 'DOMAIN_WITH_LINK' : 'ANYONE_WITH_LINK';
  return cfg;
}

/* ---------- Người dùng (sheet NguoiDung) ---------- */

/**
 * Sheet NguoiDung có 13 cột:  A Tên đăng nhập | B Họ tên | C Chức vụ | D Phòng | E Vai trò | F Kích hoạt |
 *                            G Bộ phận | H Phạm vi xem | I Email thông báo | J Mật khẩu (băm) | K Phải đổi MK |
 *                            L Số lần sai | M Khóa đến (mili giây)
 *  - Cột A là MÃ ĐỊNH DANH nội bộ của người dùng (vd nttoan.skhcn). Trong mã nguồn nó được gọi là "email" (tên cũ,
 *    giữ nguyên để khỏi sửa hàng trăm chỗ): phiếu cũ gắn người dùng qua giá trị này.
 *  - Cột I: email thật chỉ để nhận thông báo (không bắt buộc, không dùng để đăng nhập).
 *  - Cột J–M do chương trình quản lý (đừng sửa tay): mật khẩu chỉ lưu dạng băm.
 *  - "Bộ phận": CNTT / Hành chính quản trị / … (chỉ cần với vai BOPHAN, THUCHIEN)
 *  - "Phạm vi xem": để trống hoặc TATCA = xem hết; hoặc liệt kê tên phòng, cách nhau dấu chấm phẩy (;)
 *     Chỉ áp dụng cho Văn phòng, Chánh Văn phòng, Lãnh đạo Sở.
 */
var USER_COLS = 13;

function readUsers_() {
  var sh = sheet_(SHEETS.NGUOIDUNG);
  if (sh.getLastRow() < 2) return [];
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, USER_COLS).getValues();
  var out = [];
  vals.forEach(function (r, i) {
    var email = str_(r[0]).toLowerCase();
    if (!email) return;
    var roles = str_(r[4]).toUpperCase().split(/[,;\s]+/).filter(function (x) { return x; });
    var pv = str_(r[7]);
    var phamVi = (!pv || pv.toUpperCase() === 'TATCA') ? [] : pv.split(/;/).map(str_).filter(function (x) { return x; });
    out.push({
      _row: i + 2,
      email: email,
      ten: str_(r[1]) || email,
      chucVu: str_(r[2]),
      phong: str_(r[3]),
      roles: roles,
      active: r[5] === '' ? true : bool_(r[5]),
      boPhan: str_(r[6]),
      phamVi: phamVi,           // [] = xem tất cả
      mail: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str_(r[8])) ? str_(r[8]).toLowerCase() : '',   // email nhận thông báo (nếu có)
      hash: str_(r[9]),         // mật khẩu đã băm ('' = chưa đặt, chưa đăng nhập được)
      doiMK: bool_(r[10]),      // phải đổi mật khẩu ở lần đăng nhập kế tiếp
      soLanSai: Number(r[11]) || 0,
      khoaDen: Number(r[12]) || 0
    });
  });
  return out;
}

/** Tìm người dùng đang kích hoạt theo tên đăng nhập */
function findUser_(users, email) {
  email = str_(email).toLowerCase();
  for (var i = 0; i < users.length; i++) if (users[i].email === email && users[i].active) return users[i];
  return null;
}

/** Lọc người dùng theo vai trò (và theo phòng nếu có) */
function usersWithRole_(users, role, phong) {
  return users.filter(function (u) {
    if (!u.active) return false;
    if (u.roles.indexOf(role) < 0) return false;
    return !phong || u.phong === phong;
  });
}

/* ---------- Lựa chọn giao diện của từng người (sheet TuyChon: Email | Khóa | Giá trị) ---------- */

function readPrefs_(email) {
  var sh = ss_().getSheetByName(SHEETS.TUYCHON);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) {
    if (str_(r[0]).toLowerCase() === email) out[str_(r[1])] = str_(r[2]);
  });
  return out;
}

function savePref_(email, key, value) {
  var sh = sheet_(SHEETS.TUYCHON);
  var n = sh.getLastRow();
  if (n >= 2) {
    var vals = sh.getRange(2, 1, n - 1, 3).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (str_(vals[i][0]).toLowerCase() === email && str_(vals[i][1]) === key) {
        sh.getRange(i + 2, 3).setValue(value);
        return;
      }
    }
  }
  sh.getRange(n + 1, 1, 1, 3).setValues([[email, key, value]]);
}

/* ---------- Chuyển đổi dòng <-> đối tượng (dùng chung cho Phieu và ChiTiet) ---------- */

/** Giá trị trong ô -> giá trị dùng trong code (ngày thành chữ, số thành số) */
function cellToVal_(v, f) {
  if (v instanceof Date) v = fmt_(v, f.type === 'date' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm:ss');
  else if (v === null || v === undefined) v = '';
  if (f.type === 'number') v = (v === '' ? '' : Number(v));
  return v;
}

/** Giá trị trong code -> giá trị ghi vào ô */
function valToCell_(v, f) {
  if (v === undefined || v === null) return '';
  if (f.type === 'date' || f.type === 'datetime') return parseDate_(v);
  if (f.type === 'number') return num_(v);
  return v;
}

/* ---------- Phiếu (sheet Phieu) ---------- */

function rowToObj_(row, rowNum) {
  var o = { _row: rowNum };
  for (var i = 0; i < PHIEU_FIELDS.length; i++) o[PHIEU_FIELDS[i].key] = cellToVal_(row[i], PHIEU_FIELDS[i]);
  return o;
}

function objToRow_(o) {
  return PHIEU_FIELDS.map(function (f) { return valToCell_(o[f.key], f); });
}

/** Đọc tất cả phiếu (chưa lọc quyền xem – nơi dùng phải tự lọc bằng sees_) */
function readAll_() {
  var sh = sheet_(SHEETS.PHIEU);
  var n = sh.getLastRow();
  if (n < 2) return [];
  var vals = sh.getRange(2, 1, n - 1, PHIEU_FIELDS.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    out.push(rowToObj_(vals[i], i + 2));
  }
  return out;
}

function findPhieu_(ma) {
  var all = readAll_();
  for (var i = 0; i < all.length; i++) if (all[i].ma === ma) return all[i];
  return null;
}

/** Sinh mã phiếu kế tiếp, dạng DN-2026-0001 (số tự tăng theo từng năm) */
function nextCode_(all) {
  var y = fmt_(new Date(), 'yyyy');
  var re = new RegExp('^' + APP.PREFIX + '-' + y + '-(\\d+)$');
  var max = 0;
  all.forEach(function (p) {
    var m = re.exec(p.ma);
    if (m) max = Math.max(max, +m[1]);
  });
  var s = String(max + 1);
  while (s.length < 4) s = '0' + s;
  return APP.PREFIX + '-' + y + '-' + s;
}

function appendPhieu_(o) {
  var sh = sheet_(SHEETS.PHIEU);
  sh.getRange(sh.getLastRow() + 1, 1, 1, PHIEU_FIELDS.length).setValues([objToRow_(o)]);
}

function savePhieu_(o) {
  var sh = sheet_(SHEETS.PHIEU);
  o.capNhat = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
  sh.getRange(o._row, 1, 1, PHIEU_FIELDS.length).setValues([objToRow_(o)]);
}

/* ---------- Thiết bị trong phiếu (sheet ChiTiet: cột A = mã phiếu) ---------- */

var ITEM_COLS = ITEM_FIELDS.length + 1;

function itemRowToObj_(row) {
  var o = { ma: row[0] };
  for (var i = 0; i < ITEM_FIELDS.length; i++) o[ITEM_FIELDS[i].key] = cellToVal_(row[i + 1], ITEM_FIELDS[i]);
  return o;
}

function itemToRow_(ma, it) {
  return [ma].concat(ITEM_FIELDS.map(function (f) { return valToCell_(it[f.key], f); }));
}

/** Trả về { mã phiếu: [các thiết bị theo STT] } */
function readItemsMap_() {
  var sh = sheet_(SHEETS.CHITIET);
  var n = sh.getLastRow(), map = {};
  if (n < 2) return map;
  sh.getRange(2, 1, n - 1, ITEM_COLS).getValues().forEach(function (r) {
    if (!r[0]) return;
    (map[r[0]] = map[r[0]] || []).push(itemRowToObj_(r));
  });
  Object.keys(map).forEach(function (k) { map[k].sort(function (a, b) { return (a.stt || 0) - (b.stt || 0); }); });
  return map;
}

function readItems_(ma) {
  return readItemsMap_()[ma] || [];
}

/** Thay toàn bộ thiết bị của phiếu `ma` bằng danh sách `items` (tự đánh lại STT) */
function saveItems_(ma, items) {
  var sh = sheet_(SHEETS.CHITIET);
  var n = sh.getLastRow(), keep = [];
  if (n >= 2) {
    sh.getRange(2, 1, n - 1, ITEM_COLS).getValues().forEach(function (r) { if (r[0] && r[0] !== ma) keep.push(r); });
    sh.getRange(2, 1, n - 1, ITEM_COLS).clearContent();
  }
  var all = keep.concat(items.map(function (it, i) { it.stt = i + 1; return itemToRow_(ma, it); }));
  if (all.length) sh.getRange(2, 1, all.length, ITEM_COLS).setValues(all);
}

function appendItems_(ma, items) {
  var sh = sheet_(SHEETS.CHITIET);
  var rows = items.map(function (it, i) { it.stt = i + 1; return itemToRow_(ma, it); });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, ITEM_COLS).setValues(rows);
}

/** Tính các ô tổng của phiếu (số dòng, tổng số lượng, tổng tiền, tóm tắt) từ danh sách thiết bị */
function applyTotals_(p, items) {
  var sl = 0, dk = 0, dy = 0, tt = 0, hasDy = false, hasTt = false;
  items.forEach(function (it) {
    sl += Number(it.soLuong) || 0;
    dk += Number(it.giaTriDuKien) || 0;
    if (it.giaTriDuyet !== '' && it.giaTriDuyet !== undefined && it.giaTriDuyet !== null) { dy += Number(it.giaTriDuyet) || 0; hasDy = true; }
    if (it.chiPhiThucTe !== '' && it.chiPhiThucTe !== undefined && it.chiPhiThucTe !== null) { tt += Number(it.chiPhiThucTe) || 0; hasTt = true; }
  });
  p.soDong = items.length;
  p.tongSoLuong = sl;
  p.tongDuKien = dk;
  p.tongDuyet = hasDy ? dy : '';
  p.tongThucTe = hasTt ? tt : '';
  var first = items[0] ? items[0].tenThietBi : '';
  p.tomTat = items.length > 1 ? first + ' (+' + (items.length - 1) + ' thiết bị khác)' : first;
}

/* ---------- Nhật ký (sheet NhatKy) – CHỈ GHI THÊM, không bao giờ sửa/xóa dòng cũ ---------- */

function appendLog_(ma, user, action, from, to, note) {
  var sh = sheet_(SHEETS.NHATKY);
  var who = user.ten + (user.actingAs ? ' (thử vai bởi ' + user.realEmail + ')' : '');
  sh.getRange(sh.getLastRow() + 1, 1, 1, 8).setValues([[
    new Date(), ma, user.email, who, action, from || '', to || '', safeText_(note || '')
  ]]);
}

function readLog_(ma) {
  var sh = sheet_(SHEETS.NHATKY);
  var n = sh.getLastRow();
  if (n < 2) return [];
  var out = [];
  sh.getRange(2, 1, n - 1, 8).getValues().forEach(function (r) {
    if (r[1] !== ma) return;
    out.push({
      time: r[0] instanceof Date ? fmt_(r[0], 'yyyy-MM-dd HH:mm:ss') : str_(r[0]),
      email: str_(r[2]), who: str_(r[3]), action: str_(r[4]),
      from: str_(r[5]), to: str_(r[6]), note: str_(r[7])
    });
  });
  return out;
}
