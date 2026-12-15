/**
 * ============================================================================
 *  Inventory.gs  –  QUẢN LÝ DANH SÁCH THIẾT BỊ ĐANG SỬ DỤNG (sheet ThietBiHienCo)
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    - Cho xem danh sách thiết bị theo phạm vi quyền (lãnh đạo phòng chỉ thấy phòng mình).
 *    - XÓA MỀM: "xóa" chỉ chuyển thiết bị sang trạng thái "Đã xóa", lịch sử còn nguyên;
 *      chỉ Quản trị mới khôi phục được; xóa vĩnh viễn chỉ sau thời hạn lưu (CauHinh).
 *    - NHẬP TỪ FILE (CSV xuất từ Excel) theo hai cách:
 *        1) "Cập nhật theo mã tài sản" (mặc định, an toàn): thêm mới + cập nhật, không xóa gì.
 *        2) "Thay thế toàn bộ": phải xem trước số dòng bị ảnh hưởng, gõ xác nhận, có sao lưu trước.
 *           Thiết bị không còn trong file chuyển sang "Ngừng dùng", KẾT QUẢ KIỂM KÊ CŨ ĐƯỢC GIỮ NGUYÊN.
 *    - Sao lưu và khôi phục sao lưu.
 *    - Ghi kết quả kiểm kê, xem lịch sử sửa chữa của thiết bị (các phiếu liên quan).
 *
 *  KHÓA ĐỐI CHIẾU: bộ ba (Phòng + Tên thiết bị + Cấu hình) cho biết hai dòng là cùng một thiết bị.
 *  Hai dòng trùng hệt nhau được tự đánh #2, #3… (cột "Mã tài sản" cũ vẫn còn trong sheet nhưng không dùng nữa).
 * ============================================================================
 */

var INV_COLS = INV_FIELDS.length;   // số cột của sheet ThietBiHienCo
var INV_TEXT_MAX = 500;             // ✏️ độ dài tối đa mỗi ô chữ khi nhập

/* ---------- Đọc / ghi sheet ---------- */

/** Một dòng sheet -> đối tượng thiết bị */
function invRowToObj_(row, rowNum) {
  var o = { _row: rowNum };
  INV_FIELDS.forEach(function (f, i) {
    var v = row[i];
    if (v instanceof Date) v = fmt_(v, 'yyyy-MM-dd HH:mm:ss');
    o[f.key] = (v === null || v === undefined) ? '' : v;
  });
  o.soLuong = Number(o.soLuong) || 1;
  // Dòng nhập bằng CSV chưa có trạng thái -> coi là "Đang dùng"
  if (!o.trangThai) o.trangThai = INV_STATUS.DANG_DUNG;
  return o;
}

function invToRow_(o) {
  return INV_FIELDS.map(function (f) { return o[f.key] === undefined || o[f.key] === null ? '' : o[f.key]; });
}

/** Đọc toàn bộ thiết bị (kể cả đã xóa/ngừng dùng) và tự sinh khóa đối chiếu nếu thiếu */
function readInvAll_() {
  var sh = ss_().getSheetByName(SHEETS.THIETBI);
  if (!sh || sh.getLastRow() < 2) return [];
  var out = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, INV_COLS).getValues().forEach(function (r, i) {
    if (!str_(r[0]) || !str_(r[4])) return;       // bỏ dòng thiếu Phòng hoặc Tên thiết bị
    out.push(invRowToObj_(r, i + 2));
  });
  assignKeys_(out);
  return out;
}

/** Tạo khóa duy nhất cho từng dòng (hai dòng giống hệt nhau được thêm #2, #3…) */
function assignKeys_(list) {
  var seen = {};
  list.forEach(function (o) {
    var base = invBaseKey_(o);
    seen[base] = (seen[base] || 0) + 1;
    o.khoa = seen[base] > 1 ? base + '#' + seen[base] : base;
  });
}

function invBaseKey_(o) {
  return 'k:' + [o.phong, o.tenThietBi, o.cauHinh].map(function (x) { return str_(x).toLowerCase(); }).join('|');
}

/** Ghi lại TOÀN BỘ danh sách thiết bị (thay nội dung các dòng dữ liệu, giữ tiêu đề) */
function writeInvAll_(list) {
  var sh = sheet_(SHEETS.THIETBI);
  var last = sh.getLastRow();
  // Ô văn bản: định dạng "Văn bản thuần" để Sheets không biến =, +, - ở đầu thành công thức
  sh.getRange(2, 1, Math.max(list.length, last - 1, 1), INV_COLS).setNumberFormat('@');
  if (last >= 2) sh.getRange(2, 1, last - 1, INV_COLS).clearContent();
  if (list.length) sh.getRange(2, 1, list.length, INV_COLS).setValues(list.map(function (o) { o.khoa = o.khoa || ''; return invToRow_(o); }));
}

/* ---------- Phạm vi xem ---------- */

/** Người dùng có được thao tác với thiết bị của phòng này không? (kiểm tra Ở MÁY CHỦ, không chỉ ẩn nút) */
function canSeeInv_(user, phong) {
  var sc = phongScope_(user);       // null = tất cả
  return sc === null || sc.indexOf(phong) >= 0;
}

/** Có quyền đánh dấu xóa / kiểm kê thiết bị của phòng này? (Quản trị, Văn phòng, lãnh đạo phòng đúng phòng) */
function canEditInv_(user, phong) {
  if (!canSeeInv_(user, phong)) return false;
  return isAdmin_(user) || user.roles.indexOf('VANPHONG') >= 0 || user.roles.indexOf('TRUONGPHONG') >= 0;
}

/* ---------- Danh sách phục vụ màn hình "Thiết bị" ---------- */

/**
 * params: { phong, trangThai ('' = chỉ Đang dùng + Ngừng dùng; 'ALL'; hoặc một giá trị), q }
 * Chỉ trả những dòng nằm trong phạm vi người xem.
 */
function invList_(user, params) {
  params = params || {};
  var q = str_(params.q).toLowerCase(), st = str_(params.trangThai), phong = str_(params.phong);
  var rows = readInvAll_().filter(function (o) {
    if (!canSeeInv_(user, o.phong)) return false;
    if (phong && o.phong !== phong) return false;
    if (st === 'ALL') { /* tất cả */ }
    else if (st) { if (o.trangThai !== st) return false; }
    else if (o.trangThai === INV_STATUS.DA_XOA) return false;   // mặc định giấu thiết bị đã xóa
    if (q && (o.tenThietBi + ' ' + o.nguoiSuDung + ' ' + o.cauHinh).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  return rows.map(function (o) {
    delete o._row;
    o.coTheSua = canEditInv_(user, o.phong);
    return o;
  });
}

/** Danh sách để CHỌN KHI LẬP PHIẾU: chỉ thiết bị "Đang dùng" của phòng được chọn */
function readInventory_(phong) {
  return readInvAll_().filter(function (o) {
    return o.trangThai === INV_STATUS.DANG_DUNG && (!phong || o.phong === phong);
  }).map(function (o) { delete o._row; return o; });
}

/* ---------- Xóa mềm, khôi phục, kiểm kê ---------- */

/** Tìm một thiết bị theo khóa và kiểm tra quyền; trả về { all, o } để ghi lại */
function invFind_(user, khoa) {
  var all = readInvAll_(), o = null;
  all.forEach(function (x) { if (x.khoa === khoa) o = x; });
  if (!o) throw new Error('Không tìm thấy thiết bị.');
  if (!canSeeInv_(user, o.phong)) throw new Error('Bạn không có quyền với thiết bị của đơn vị này.');
  return { all: all, o: o };
}

/** action: 'delete' (xóa mềm) | 'restore' (chỉ Quản trị) | 'stop' (ngừng dùng) | 'use' (dùng lại) */
function invSetStatus_(user, khoa, action) {
  var f = invFind_(user, khoa), o = f.o;
  if (action === 'restore' || action === 'use') {
    if (!(isAdmin_(user)) && action === 'restore') throw new Error('Chỉ quản trị mới khôi phục được thiết bị đã xóa.');
    if (action === 'use' && !canEditInv_(user, o.phong)) throw new Error('Bạn không có quyền sửa thiết bị này.');
  } else if (!canEditInv_(user, o.phong)) {
    throw new Error('Bạn không có quyền xóa/ngừng dùng thiết bị này.');
  }
  var from = o.trangThai;
  if (action === 'delete') { o.trangThai = INV_STATUS.DA_XOA; o.ngayXoa = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'); }
  else if (action === 'stop') { o.trangThai = INV_STATUS.NGUNG_DUNG; }
  else if (action === 'restore' || action === 'use') { o.trangThai = INV_STATUS.DANG_DUNG; o.ngayXoa = ''; }
  else throw new Error('Thao tác không hợp lệ.');
  o.capNhat = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
  writeInvAll_(f.all);
  appendLog_('TB:' + o.khoa, user, { 'delete': 'Xóa thiết bị (xóa mềm)', restore: 'Khôi phục thiết bị', stop: 'Ngừng dùng thiết bị', use: 'Dùng lại thiết bị' }[action],
    from, o.trangThai, o.tenThietBi);
  return true;
}

/** Ghi kết quả kiểm kê cho một thiết bị (không ảnh hưởng thông tin khác) */
function invKiemKe_(user, khoa, ketQua, ghiChu) {
  var f = invFind_(user, khoa), o = f.o;
  if (!canEditInv_(user, o.phong)) throw new Error('Bạn không có quyền kiểm kê thiết bị này.');
  ketQua = str_(ketQua);
  if (KIEM_KE_RESULTS.indexOf(ketQua) < 0) throw new Error('Kết quả kiểm kê không hợp lệ.');
  o.ketQuaKiemKe = ketQua + (str_(ghiChu) ? ' – ' + str_(ghiChu).slice(0, 300) : '');
  o.ngayKiemKe = fmt_(new Date(), 'yyyy-MM-dd');
  o.capNhat = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
  writeInvAll_(f.all);
  appendLog_('TB:' + o.khoa, user, 'Kiểm kê thiết bị', '', '', o.ketQuaKiemKe);
  return true;
}

/** Các phiếu có nhắc đến thiết bị này (lịch sử sửa chữa) – chỉ phiếu người xem được phép xem */
function invHistory_(user, khoa) {
  var o = invFind_(user, khoa).o, items = readItemsMap_(), out = [];
  readAll_().forEach(function (p) {
    if (!sees_(user, p)) return;
    (items[p.ma] || []).forEach(function (it) {
      var same = p.phong === o.phong && str_(it.tenThietBi).toLowerCase() === str_(o.tenThietBi).toLowerCase() &&
           str_(it.cauHinh).toLowerCase() === str_(o.cauHinh).toLowerCase();
      if (same) out.push({ ma: p.ma, ngayTao: p.ngayTao, loaiDeNghi: p.loaiDeNghi, trangThai: p.trangThai, hienTrang: it.hienTrang, phuongAn: it.phuongAn });
    });
  });
  var log = [];
  readLogByPrefix_('TB:' + khoa).forEach(function (l) { log.push(l); });
  return { phieu: out, nhatKy: log };
}

function readLogByPrefix_(ma) { return readLog_(ma); }

/* ---------- Nhập từ file ---------- */

/** Chuẩn hóa một dòng nhập: cắt độ dài, bỏ ký tự lạ. KHÔNG thêm dấu nháy vì ô là "văn bản thuần"; khi xuất đã có safeText_ */
function cleanInvRow_(r) {
  function T(k) { return str_(r[k]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, INV_TEXT_MAX); }
  var o = {
    phong: T('phong'), nhom: T('nhom'), nguoiSuDung: T('nguoiSuDung'), loaiThietBi: T('loaiThietBi'), tenThietBi: T('tenThietBi'),
    cauHinh: T('cauHinh'), soLuong: Number(num_(r.soLuong)) || 1, tinhTrang: T('tinhTrang'), ghiChu: T('ghiChu'), maTaiSan: ''
  };
  return o;
}

/** Một hàm băm đơn giản để nhận biết "file xem trước" và "file áp dụng" là một */
function hashStr_(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}

/**
 * Tính trước các thay đổi (CHƯA ghi). mode: 'MERGE' (mặc định) | 'REPLACE'.
 * Trả về { plan, them, capNhat, khongDoi, ngungDung, boQua, tong, loi }
 */
function invPlan_(rows, mode, phamViPhong) {
  var catalog = readCatalog_();
  var incoming = [], errs = [];
  (rows || []).slice(0, 5000).forEach(function (r, i) {
    var o = cleanInvRow_(r);
    if (!o.phong && !o.tenThietBi) return;                          // dòng trống
    if (!o.tenThietBi) { errs.push('Dòng ' + (i + 2) + ': thiếu tên thiết bị.'); return; }
    if ((catalog.PhongBan || []).indexOf(o.phong) < 0) { errs.push('Dòng ' + (i + 2) + ': phòng "' + o.phong + '" không có trong danh mục.'); return; }
    incoming.push(o);
  });
  assignKeys_(incoming);
  var current = readInvAll_(), byKey = {};
  current.forEach(function (c) { byKey[c.khoa] = c; });
  var plan = { add: [], update: [], same: 0, stop: [], skip: 0 }, seen = {};
  incoming.forEach(function (o) {
    seen[o.khoa] = 1;
    var c = byKey[o.khoa];
    if (!c) { plan.add.push(o); return; }
    if (c.trangThai === INV_STATUS.DA_XOA) { plan.skip++; return; }     // thiết bị đã xóa mềm: không tự sống lại
    var changed = false;
    ['phong', 'nhom', 'nguoiSuDung', 'loaiThietBi', 'tenThietBi', 'cauHinh', 'soLuong', 'tinhTrang', 'ghiChu'].forEach(function (k) {
      if (String(c[k]) !== String(o[k])) changed = true;
    });
    if (c.trangThai === INV_STATUS.NGUNG_DUNG) changed = true;           // có lại trong file -> dùng lại
    if (changed) plan.update.push({ cur: c, nw: o }); else plan.same++;
  });
  if (mode === 'REPLACE') {
    current.forEach(function (c) {
      if (c.trangThai === INV_STATUS.DANG_DUNG && !seen[c.khoa]) plan.stop.push(c);
    });
  }
  return {
    plan: plan, loi: errs.slice(0, 20), soLoi: errs.length, tong: incoming.length,
    them: plan.add.length, capNhat: plan.update.length, khongDoi: plan.same, ngungDung: plan.stop.length, boQua: plan.skip
  };
}

/** Bước 1: XEM TRƯỚC. Không ghi gì vào sheet. Trả về mã xác nhận (token) để dùng ở bước 2. */
function invImportPreview_(user, rows, mode) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị được nhập danh sách thiết bị.');
  mode = mode === 'REPLACE' ? 'REPLACE' : 'MERGE';
  var r = invPlan_(rows, mode);
  var sig = hashStr_(mode + '|' + JSON.stringify(rows || []));
  var token = hashStr_(sig + '|' + Date.now()) + '-' + sig;
  PropertiesService.getScriptProperties().setProperty('INV_PREVIEW', JSON.stringify({ token: token, sig: sig, mode: mode, t: Date.now() }));
  return { token: token, mode: mode, tong: r.tong, them: r.them, capNhat: r.capNhat, khongDoi: r.khongDoi, ngungDung: r.ngungDung,
    boQua: r.boQua, loi: r.loi, soLoi: r.soLoi };
}

/**
 * Bước 2: ÁP DỤNG. Phải có token của bước 1 (cùng file, cùng cách nhập, trong 15 phút).
 * Riêng "Thay thế toàn bộ" phải có xacNhan = 'XAC NHAN'. Luôn SAO LƯU trước khi ghi.
 */
function invImportApply_(user, rows, mode, token, xacNhan) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị được nhập danh sách thiết bị.');
  mode = mode === 'REPLACE' ? 'REPLACE' : 'MERGE';
  var saved;
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty('INV_PREVIEW') || '{}'); } catch (e) { saved = {}; }
  var sig = hashStr_(mode + '|' + JSON.stringify(rows || []));
  if (!saved.token || saved.token !== token || saved.sig !== sig || saved.mode !== mode || Date.now() - saved.t > 15 * 60000) {
    throw new Error('Cần xem trước lại: dữ liệu hoặc cách nhập đã thay đổi, hoặc xem trước đã quá 15 phút.');
  }
  if (mode === 'REPLACE' && str_(xacNhan) !== 'XAC NHAN') throw new Error('Gõ đúng chữ XAC NHAN để xác nhận thay thế toàn bộ.');
  var backup = invBackup_(user, 'Trước khi nhập (' + mode + ')');
  var r = invPlan_(rows, mode), now = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
  var all = readInvAll_();
  var byKey = {}; all.forEach(function (c) { byKey[c.khoa] = c; });
  r.plan.update.forEach(function (u) {
    var c = byKey[u.cur.khoa];
    ['phong', 'nhom', 'nguoiSuDung', 'loaiThietBi', 'tenThietBi', 'cauHinh', 'soLuong', 'tinhTrang', 'ghiChu'].forEach(function (k) { c[k] = u.nw[k]; });
    c.trangThai = INV_STATUS.DANG_DUNG; c.capNhat = now;      // KHÔNG đụng tới ketQuaKiemKe / ngayKiemKe
  });
  r.plan.stop.forEach(function (s) {
    var c = byKey[s.khoa]; c.trangThai = INV_STATUS.NGUNG_DUNG; c.capNhat = now;
  });
  r.plan.add.forEach(function (o) {
    o.trangThai = INV_STATUS.DANG_DUNG; o.capNhat = now; all.push(o);
  });
  assignKeys_(all);
  writeInvAll_(all);
  PropertiesService.getScriptProperties().deleteProperty('INV_PREVIEW');
  appendLog_('TB:(nhập file)', user, 'Nhập danh sách thiết bị (' + (mode === 'REPLACE' ? 'thay thế toàn bộ' : 'cập nhật theo phòng + tên + cấu hình') + ')', '', '',
    'Thêm ' + r.them + ', cập nhật ' + r.capNhat + ', ngừng dùng ' + r.ngungDung + '. Sao lưu: ' + backup);
  return { them: r.them, capNhat: r.capNhat, ngungDung: r.ngungDung, khongDoi: r.khongDoi, boQua: r.boQua, sao_luu: backup };
}

/* ---------- Sao lưu & khôi phục ---------- */

var BACKUP_PREFIX = 'SaoLuuTB_';

/** Sao chép toàn bộ sheet ThietBiHienCo sang một sheet mới tên SaoLuuTB_ngày-giờ; trả về tên sheet sao lưu */
function invBackup_(user, ghiChu) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị được sao lưu.');
  var src = sheet_(SHEETS.THIETBI), book = ss_();
  var name = BACKUP_PREFIX + fmt_(new Date(), 'yyyyMMdd-HHmmss');
  var n = 1, base = name;
  while (book.getSheetByName(name)) { n++; name = base + '_' + n; }
  var bk = book.insertSheet(name);
  var last = src.getLastRow();
  if (last >= 1) {
    bk.getRange(1, 1, last, INV_COLS).setNumberFormat('@');
    bk.getRange(1, 1, last, INV_COLS).setValues(src.getRange(1, 1, last, INV_COLS).getValues());
  }
  try { bk.hideSheet(); } catch (e) { /* không bắt buộc */ }
  appendLog_('TB:(sao lưu)', user, 'Sao lưu danh sách thiết bị', '', '', name + (ghiChu ? ' – ' + ghiChu : ''));
  return name;
}

/** Danh sách các bản sao lưu hiện có (mới nhất trước) */
function invListBackups_(user) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị xem được sao lưu.');
  return ss_().getSheets().map(function (s) { return s.getName(); })
    .filter(function (n) { return n.indexOf(BACKUP_PREFIX) === 0; }).sort().reverse();
}

/** Khôi phục từ một bản sao lưu (tự sao lưu hiện trạng trước khi khôi phục) */
function invRestoreBackup_(user, name) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị được khôi phục.');
  name = str_(name);
  if (name.indexOf(BACKUP_PREFIX) !== 0) throw new Error('Tên bản sao lưu không hợp lệ.');
  var bk = ss_().getSheetByName(name);
  if (!bk) throw new Error('Không tìm thấy bản sao lưu ' + name);
  var before = invBackup_(user, 'Trước khi khôi phục ' + name);
  var last = bk.getLastRow();
  var data = last >= 2 ? bk.getRange(2, 1, last - 1, INV_COLS).getValues() : [];
  var cur = sheet_(SHEETS.THIETBI), curLast = cur.getLastRow();
  cur.getRange(2, 1, Math.max(data.length, curLast - 1, 1), INV_COLS).setNumberFormat('@');
  if (curLast >= 2) cur.getRange(2, 1, curLast - 1, INV_COLS).clearContent();
  if (data.length) cur.getRange(2, 1, data.length, INV_COLS).setValues(data);
  appendLog_('TB:(khôi phục)', user, 'Khôi phục danh sách thiết bị', '', '', 'Từ ' + name + '; bản trước khi khôi phục: ' + before);
  return { khoiPhuc: name, banTruoc: before, soDong: data.length };
}

/** Xóa VĨNH VIỄN các thiết bị "Đã xóa" đã quá thời hạn lưu (CauHinh: SO_NGAY_LUU_TRU_XOA). Chỉ quản trị. */
function invPurge_(user) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị được xóa vĩnh viễn.');
  var days = readConfig_().SO_NGAY_LUU_TRU_XOA, limit = Date.now() - days * 86400000;
  var all = readInvAll_(), keep = [], gone = 0;
  all.forEach(function (o) {
    var t = parseDate_(o.ngayXoa);
    if (o.trangThai === INV_STATUS.DA_XOA && t && t.getTime() <= limit) gone++; else keep.push(o);
  });
  if (!gone) return { daXoa: 0, soNgay: days };
  invBackup_(user, 'Trước khi xóa vĩnh viễn');
  writeInvAll_(keep);
  appendLog_('TB:(xóa vĩnh viễn)', user, 'Xóa vĩnh viễn thiết bị quá hạn lưu', '', '', gone + ' thiết bị, quá ' + days + ' ngày');
  return { daXoa: gone, soNgay: days };
}
