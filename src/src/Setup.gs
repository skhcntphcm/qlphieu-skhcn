/**
 * ============================================================================
 *  Setup.gs  –  CÀI ĐẶT LẦN ĐẦU, NÂNG CẤP CẤU TRÚC, DỮ LIỆU MẪU, MENU TRONG GOOGLE SHEETS
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    - Thêm menu "Quản lý phiếu" vào Google Sheets (hàm onOpen).
 *    - "Khởi tạo hệ thống": tạo đủ các trang tính (sheet), tiêu đề cột, danh mục, cấu hình, người dùng mẫu.
 *      CHẠY LẠI AN TOÀN: không xóa dữ liệu; chỉ bổ sung sheet / cột / khóa cấu hình còn thiếu.
 *    - "Tạo dữ liệu mẫu": sinh khoảng 40 phiếu giả để xem thử báo cáo và thống kê.
 *    Chạy bằng: Google Sheet > menu "Quản lý phiếu" > "Khởi tạo hệ thống".
 *
 *  ✏️ NGƯỜI DÙNG MẪU (hàm khoiTaoHeThong, mục "4. NguoiDung"): đây chỉ là tài khoản giả để thử,
 *     xóa hoặc đổi sang tên đăng nhập thật (Quản trị > Người dùng) sau khi cài. Tài khoản mẫu CHƯA có mật khẩu nên không đăng nhập được.
 * ============================================================================
 */

/** Thêm menu vào Google Sheets mỗi khi mở file */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Quản lý phiếu')
    .addItem('Khởi tạo hệ thống / nâng cấp cấu trúc', 'khoiTaoHeThong')
    .addItem('Tạo dữ liệu mẫu để dùng thử', 'taoDuLieuMau')
    .addSeparator()
    .addItem('Tạo tài khoản quản trị (nếu chưa có)', 'taoTaiKhoanQuanTri')
    .addItem('Đặt lại mật khẩu quản trị (quên / bị khóa)', 'datLaiMatKhauQuanTri')
    .addSeparator()
    .addItem('Cài lịch gửi email cảnh báo hằng ngày', 'caiLichCanhBao')
    .addItem('Gỡ lịch gửi email cảnh báo', 'goLichCanhBao')
    .addSeparator()
    .addItem('Hiện đường dẫn ứng dụng', 'hienDuongDan')
    .addToUi();
}

/**
 * NÂNG CẤP DỮ LIỆU CŨ lên quy trình mới (chạy an toàn nhiều lần):
 *  1) Đổi tên bộ phận "Hành chính tổng hợp" -> "Hành chính quản trị" ở DanhMuc, NguoiDung, Phieu.
 *  2) Phiếu đang ở "Chờ bộ phận xử lý" nhưng CHƯA qua Chánh Văn phòng (quy trình cũ) -> trả về "Chờ Chánh Văn phòng".
 */
function nangCapQuyTrinh_() {
  var OLD = 'Hành chính tổng hợp', NEW = 'Hành chính quản trị', doi = 0, chuyen = 0;
  [SHEETS.DANHMUC, SHEETS.NGUOIDUNG, SHEETS.PHIEU].forEach(function (name) {
    var sh = ss_().getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    var rng = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()), v = rng.getValues(), dirty = false;
    v.forEach(function (row) {
      row.forEach(function (c, j) {
        if (typeof c === 'string' && c.indexOf(OLD) >= 0) { row[j] = c.split(OLD).join(NEW); dirty = true; doi++; }
      });
    });
    if (dirty) rng.setValues(v);
  });
  // Danh mục phòng: bảo đảm có "Ban Giám đốc" (dùng cho Giám đốc / Phó Giám đốc khi nhập người dùng)
  var dm = ss_().getSheetByName(SHEETS.DANHMUC);
  if (dm && dm.getLastRow() >= 1) {
    var hd = dm.getRange(1, 1, 1, dm.getLastColumn()).getValues()[0].map(str_), cPB = hd.indexOf('PhongBan') + 1;
    if (cPB > 0) {
      var cur = dm.getRange(2, cPB, Math.max(dm.getLastRow() - 1, 1), 1).getValues().map(function (r) { return str_(r[0]); }).filter(function (x) { return x; });
      if (cur.indexOf('Ban Giám đốc') < 0) { cur.unshift('Ban Giám đốc'); dm.getRange(2, cPB, cur.length, 1).setNumberFormat('@').setValues(cur.map(function (x) { return [x]; })); }
    }
  }
  var ph = ss_().getSheetByName(SHEETS.PHIEU);
  if (ph && ph.getLastRow() >= 2) {
    var keys = PHIEU_FIELDS.map(function (f) { return f.key; });
    var iT = keys.indexOf('trangThai'), iC = keys.indexOf('cvpThoiGian');
    var r2 = ph.getRange(2, 1, ph.getLastRow() - 1, keys.length), vals = r2.getValues(), d2 = false;
    vals.forEach(function (row) {
      if (row[iT] === 'CHO_VP' && !row[iC]) { row[iT] = 'CHO_CVP'; d2 = true; chuyen++; }
    });
    if (d2) r2.setValues(vals);
  }
  if (doi || chuyen) console.log('Nâng cấp quy trình: đổi tên bộ phận ' + doi + ' ô; chuyển ' + chuyen + ' phiếu về Chờ Chánh Văn phòng.');
}

/** Hiện hộp thông báo (nếu chạy ngoài Sheets thì ghi vào nhật ký script) */
function ui_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { console.log(msg); }
}

/** Hiện đường dẫn ứng dụng đã triển khai */
function hienDuongDan() {
  var url = appUrl_();
  ui_(url ? 'Đường dẫn ứng dụng:\n' + url :
    'Chưa triển khai web app. Vào Extensions > Apps Script > Deploy > New deployment > Web app.');
}

var HEAD_BG_ = '#0369D9';   // ✏️ màu nền dòng tiêu đề các sheet (xanh dương chủ đạo)

/** Ghi dòng tiêu đề (in đậm, nền xanh, cố định dòng đầu) */
function headerRow_(sh, headers) {
  sh.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground(HEAD_BG_).setFontColor('#ffffff').setWrap(true).setVerticalAlignment('middle');
  sh.setFrozenRows(1);
}

/** Định dạng cột: số có dấu phân cách, ngày, còn lại là văn bản thuần (để =, +, - đầu ô không thành công thức) */
function formatCols_(sh, fields, offset) {
  var maxRows = Math.max(sh.getMaxRows() - 1, 1);
  fields.forEach(function (f, i) {
    var rg = sh.getRange(2, i + 1 + offset, maxRows, 1);
    if (f.type === 'number') rg.setNumberFormat('#,##0');
    else if (f.type === 'date') rg.setNumberFormat('yyyy-mm-dd');
    else if (f.type === 'datetime') rg.setNumberFormat('yyyy-mm-dd hh:mm:ss');
    else rg.setNumberFormat('@');
    sh.setColumnWidth(i + 1 + offset, f.type === 'longtext' ? 280 : f.type === 'number' ? 120 : 150);
  });
}

/** Tạo / nâng cấp toàn bộ cấu trúc. An toàn khi chạy lại nhiều lần. */
function khoiTaoHeThong() {
  var book = ss_();

  // 1. Phieu (mỗi phiếu 1 dòng)
  var sh = book.getSheetByName(SHEETS.PHIEU) || book.insertSheet(SHEETS.PHIEU);
  headerRow_(sh, PHIEU_FIELDS.map(function (f) { return f.label; }));
  sh.setFrozenColumns(1);
  formatCols_(sh, PHIEU_FIELDS, 0);

  // 2. ChiTiet (mỗi thiết bị trong phiếu 1 dòng)
  var sc2 = book.getSheetByName(SHEETS.CHITIET) || book.insertSheet(SHEETS.CHITIET);
  headerRow_(sc2, ['Mã phiếu'].concat(ITEM_FIELDS.map(function (f) { return f.label; })));
  sc2.setFrozenColumns(1);
  sc2.getRange(2, 1, Math.max(sc2.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  formatCols_(sc2, ITEM_FIELDS, 1);

  // 3. ThietBiHienCo (danh sách thiết bị đang sử dụng). Nếu đã có bản cũ (9 cột) thì chỉ bổ sung tiêu đề các cột mới.
  var st = book.getSheetByName(SHEETS.THIETBI);
  if (!st) {
    st = book.insertSheet(SHEETS.THIETBI);
    st.setColumnWidths(1, INV_FIELDS.length, 150);
    st.getRange('R1').setValue('Nhập danh sách thiết bị: vào ứng dụng > Quản trị > Nhập danh sách thiết bị (có xem trước, sao lưu tự động). ' +
      'Có thể dùng File > Import với tệp thiet-bi-hien-co.csv. Cột Phòng phải trùng danh mục PhongBan.').setFontStyle('italic');
  }
  headerRow_(st, INV_FIELDS.map(function (f) { return f.label; }));
  st.getRange(2, 1, Math.max(st.getMaxRows() - 1, 1), INV_FIELDS.length).setNumberFormat('@');

  // 4. NguoiDung (đăng nhập bằng tên đăng nhập + mật khẩu; xem Auth.gs). Nếu đã có bản cũ (8 cột): chỉ bổ sung tiêu đề 5 cột mới.
  var HEAD_ND = ['Tên đăng nhập', 'Họ tên', 'Chức vụ', 'Phòng / đơn vị', 'Vai trò', 'Kích hoạt', 'Bộ phận', 'Phạm vi xem',
    'Email nhận thông báo (tùy chọn)', 'Mật khẩu (đã băm - đừng sửa tay)', 'Phải đổi mật khẩu', 'Số lần nhập sai', 'Khóa đến'];
  var su = book.getSheetByName(SHEETS.NGUOIDUNG);
  if (!su) {
    su = book.insertSheet(SHEETS.NGUOIDUNG);
    headerRow_(su, HEAD_ND);
    // Tài khoản mẫu để thử luồng duyệt: CHƯA có mật khẩu nên chưa đăng nhập được; quản trị đặt mật khẩu trong ứng dụng (Quản trị > Người dùng) khi cần thử.
    var rows = [
      ['canbo.mau', 'Nguyễn Văn An (mẫu)', 'Chuyên viên', 'Phòng Quản lý Khoa học', 'CANBO', true, '', ''],
      ['truongphong.mau', 'Trần Thị Bình (mẫu)', 'Trưởng phòng', 'Phòng Quản lý Khoa học', 'TRUONGPHONG', true, '', ''],
      ['photruongphong.mau', 'Hoàng Văn Em (mẫu)', 'Phó trưởng phòng', 'Phòng Quản lý Khoa học', 'TRUONGPHONG', true, '', ''],
      ['vanphong.mau', 'Lê Văn Cường (mẫu)', 'Chuyên viên Văn phòng', 'Văn phòng Sở', 'VANPHONG', true, 'Hành chính quản trị', 'TATCA'],
      ['chanhvp.mau', 'Vũ Thị Hoa (mẫu)', 'Chánh Văn phòng', 'Văn phòng Sở', 'CHANHVP', true, '', 'TATCA'],
      ['giamdoc.mau', 'Phạm Quốc Khánh (mẫu)', 'Giám đốc Sở', 'Văn phòng Sở', 'LANHDAO', true, '', 'TATCA'],
      ['phogiamdoc.mau', 'Phạm Thị Dung (mẫu)', 'Phó Giám đốc Sở', 'Văn phòng Sở', 'LANHDAO', true, '', 'TATCA'],
      ['cntt.mau', 'Đỗ Minh Tuấn (mẫu)', 'Chuyên viên CNTT', 'Phòng Chuyển đổi số', 'BOPHAN', true, 'CNTT', 'TATCA'],
      ['hanhchinh.mau', 'Ngô Thị Lan (mẫu)', 'Chuyên viên Hành chính', 'Văn phòng Sở', 'BOPHAN', true, 'Hành chính quản trị', 'TATCA'],
      ['thuchien.mau', 'Bùi Văn Nam (mẫu)', 'Kỹ thuật viên', 'Văn phòng Sở', 'THUCHIEN', true, 'CNTT', '']
    ].map(function (r) { while (r.length < USER_COLS) r.push(''); return r; });
    su.getRange(2, 1, rows.length, USER_COLS).setValues(rows);
    su.setColumnWidths(1, USER_COLS, 170);
    su.getRange('O1').setValue('Cột A là TÊN ĐĂNG NHẬP (vd nttoan.skhcn). Thêm/sửa người dùng và đặt mật khẩu trong ứng dụng: Quản trị > Người dùng (đừng sửa cột J–M bằng tay). ' +
      'Vai trò (nhiều vai cách nhau dấu phẩy): CANBO, TRUONGPHONG (Trưởng và Phó trưởng phòng), VANPHONG (chuyên viên kiểm tra), ' +
      'BOPHAN (nhân sự bộ phận CNTT / Hành chính quản trị: ghi tên bộ phận ở cột Bộ phận), THUCHIEN (người thực hiện việc được giao), ' +
      'CHANHVP (Chánh Văn phòng), LANHDAO (Giám đốc, Phó Giám đốc Sở), ADMIN. Phòng phải trùng danh mục PhongBan trong sheet DanhMuc. ' +
      'Phạm vi xem (cột H): TATCA hoặc liệt kê phòng, cách nhau dấu chấm phẩy. Mọi người dùng đều có thể tạo phiếu.').setFontStyle('italic');
  } else {
    headerRow_(su, HEAD_ND);
  }

  // 5. DanhMuc
  var sd = book.getSheetByName(SHEETS.DANHMUC);
  if (!sd) {
    sd = book.insertSheet(SHEETS.DANHMUC);
    var keys = Object.keys(CATALOG_DEFAULTS);
    var maxLen = 0;
    keys.forEach(function (k) { maxLen = Math.max(maxLen, CATALOG_DEFAULTS[k].length); });
    var grid = [keys];
    for (var i = 0; i < maxLen; i++) {
      grid.push(keys.map(function (k) { return CATALOG_DEFAULTS[k][i] || ''; }));
    }
    sd.getRange(1, 1, grid.length, keys.length).setValues(grid);
    headerRow_(sd, keys);
    sd.setColumnWidths(1, keys.length, 220);
    sd.getRange(1, keys.length + 2).setValue('Lưu ý: cột BoPhanMacDinh đi theo cặp với cột NhomTaiSan (cùng dòng). Chỉnh trong ứng dụng: Quản trị > Danh mục.').setFontStyle('italic');
  } else {
    // Bản cài cũ: bổ sung các cột danh mục mới còn thiếu (không động vào cột đang có)
    var hd = sd.getRange(1, 1, 1, Math.max(sd.getLastColumn(), 1)).getValues()[0].map(str_);
    Object.keys(CATALOG_DEFAULTS).forEach(function (k) {
      if (hd.indexOf(k) >= 0) return;
      var col = hd.length + 1; hd.push(k);
      var vals = CATALOG_DEFAULTS[k].map(function (x) { return [x]; });
      sd.getRange(1, col).setValue(k).setFontWeight('bold').setBackground(HEAD_BG_).setFontColor('#ffffff');
      sd.getRange(2, col, vals.length, 1).setValues(vals);
    });
    // Bổ sung loại đề nghị "Cấp phát" nếu chưa có
    var lc = hd.indexOf('LoaiDeNghi') + 1;
    if (lc > 0) {
      var cur = sd.getRange(2, lc, Math.max(sd.getLastRow() - 1, 1), 1).getValues().map(function (r) { return str_(r[0]); }).filter(function (x) { return x; });
      if (cur.indexOf(CAP_PHAT.LOAI) < 0) sd.getRange(cur.length + 2, lc).setValue(CAP_PHAT.LOAI);
    }
  }

  // 6. CauHinh (bổ sung khóa còn thiếu, không ghi đè giá trị đã chỉnh)
  var sc = book.getSheetByName(SHEETS.CAUHINH);
  if (!sc) {
    sc = book.insertSheet(SHEETS.CAUHINH);
    headerRow_(sc, ['Khóa', 'Giá trị', 'Mô tả']);
    sc.setColumnWidth(1, 200); sc.setColumnWidth(2, 260); sc.setColumnWidth(3, 620);
  }
  var have = {};
  if (sc.getLastRow() > 1) sc.getRange(2, 1, sc.getLastRow() - 1, 1).getValues().forEach(function (r) { have[str_(r[0])] = 1; });
  var missing = CONFIG_DEFAULTS.filter(function (r) { return !have[r[0]]; });
  if (missing.length) sc.getRange(sc.getLastRow() + 1, 1, missing.length, 3).setValues(missing);

  // 7. NhatKy
  var sn = book.getSheetByName(SHEETS.NHATKY);
  if (!sn) {
    sn = book.insertSheet(SHEETS.NHATKY);
    headerRow_(sn, ['Thời gian', 'Mã phiếu', 'Email', 'Người thực hiện', 'Hành động', 'Từ trạng thái', 'Đến trạng thái', 'Ghi chú']);
    sn.getRange(2, 1, sn.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sn.setColumnWidths(1, 8, 150);
  }

  // 8. TuyChon (lựa chọn giao diện của từng người: kiểu biểu đồ…)
  var stc = book.getSheetByName(SHEETS.TUYCHON);
  if (!stc) {
    stc = book.insertSheet(SHEETS.TUYCHON);
    headerRow_(stc, ['Email', 'Khóa', 'Giá trị']);
    stc.setColumnWidths(1, 3, 220);
  }

  // Xóa sheet mặc định trống nếu còn
  ['Sheet1', 'Trang tính1'].forEach(function (n) {
    var d = book.getSheetByName(n);
    if (d && book.getSheets().length > 1 && d.getLastRow() === 0) book.deleteSheet(d);
  });
  PropertiesService.getScriptProperties().setProperty('SS_ID', book.getId());
  nangCapQuyTrinh_();               // chuyển dữ liệu cũ sang quy trình mới (idempotent)
  var adminMsg = ensureAdmin_();   // bảo đảm có quản trị viên đăng nhập được
  ui_('Đã khởi tạo xong.\n' + (adminMsg ? adminMsg + '\n' : 'Đã có sẵn quản trị viên đăng nhập được.\n') +
    'Bước tiếp theo:\n1) Triển khai ứng dụng web (Thực thi với tư cách: Tôi; Người có quyền truy cập: Bất kỳ ai).\n2) Đăng nhập, đổi mật khẩu, vào Quản trị > Người dùng để tạo tài khoản cho cán bộ (vd nttoan.skhcn) và đặt mật khẩu tạm.\n3) Quản trị > Nhập thiết bị (tệp thiet-bi-hien-co.csv).');
}

/** Tạo khoảng 40 phiếu mẫu (1-3 thiết bị mỗi phiếu) rải trong 8 tháng để xem thử báo cáo và thống kê. Chỉ dùng để thử. */
function taoDuLieuMau() {
  var cat = readCatalog_();
  var users = readUsers_().filter(function (u) { return u.active; });
  var staff = users.filter(function (u) { return u.roles.indexOf('CANBO') >= 0 && /\(mẫu\)/.test(u.ten); });
  if (!staff.length) staff = users;
  function byRole(r) { return users.filter(function (u) { return u.roles.indexOf(r) >= 0; })[0] || users[0]; }
  var vp = byRole('VANPHONG'), cvp = byRole('CHANHVP'), ld = byRole('LANHDAO'), tpu = byRole('TRUONGPHONG');
  var seed = 7;
  function rnd(n) { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); }
  function pick(a) { return a[rnd(a.length)]; }
  var catalogItems = {
    'Máy vi tính để bàn': ['Máy vi tính để bàn FPT Elead i3-12100', 3500000, 18000000],
    'Máy vi tính xách tay': ['Laptop ASUS Core i5, RAM 16 GB', 12000000, 22000000],
    'Máy in': ['Máy in Canon LBP 226dw', 800000, 6500000],
    'Máy scan': ['Máy scan HP ScanJet Pro 3000 s2', 1200000, 9000000],
    'Máy photo': ['Máy photo Canon ImageRUNNER', 2500000, 45000000],
    'Máy chiếu / màn hình trình chiếu': ['Máy chiếu phòng họp', 1500000, 15000000],
    'Thiết bị mạng': ['Switch / Wifi access point', 600000, 8000000],
    'Điều hòa nhiệt độ': ['Điều hòa 18.000 BTU', 900000, 14000000],
    'Thiết bị điện, nước (máy bơm, quạt…)': ['Máy bơm nước', 700000, 6000000],
    'Bàn ghế, tủ văn phòng': ['Bàn làm việc, tủ hồ sơ', 700000, 6000000],
    'Thiết bị âm thanh, hội nghị': ['Micro, loa phòng họp', 500000, 12000000],
    'Phương tiện đi lại': ['Xe công vụ - bảo dưỡng', 2000000, 20000000],
    'Dụng cụ, vật tư văn phòng': ['Dụng cụ, vật tư văn phòng', 100000, 1500000],
    'Thiết bị khác': ['Thiết bị khác', 300000, 5000000]
  };
  var statuses = ['HOAN_THANH', 'HOAN_THANH', 'HOAN_THANH', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'DA_DUYET', 'CHO_LD', 'CHO_CVP', 'CHO_VP', 'CHO_TP', 'TU_CHOI', 'TRA_LAI', 'HUY'];
  var existing = readAll_(), count = 0, now = new Date(), p;
  function stage(k, u, at, y) {
    p[k + 'Nguoi'] = u.ten; p[k + 'Email'] = u.email; p[k + 'ThoiGian'] = fmt_(at, 'yyyy-MM-dd HH:mm:ss'); p[k + 'YKien'] = y;
  }
  for (var i = 0; i < 40; i++) {
    var u = pick(staff);
    var loai = pick(['Sửa chữa', 'Thay thế', 'Trang bị mới']);   // loại 'Cấp phát' được gán riêng bên dưới cho văn phòng phẩm
    var dt = new Date(now.getFullYear(), now.getMonth() - rnd(8), 1 + rnd(27), 8 + rnd(9), rnd(60));
    if (dt > now) dt = new Date(now.getTime() - rnd(10) * 86400000);
    var st = pick(statuses);
    var nItems = rnd(4) === 0 ? 2 + rnd(2) : 1;
    var items = [];
    for (var k = 0; k < nItems; k++) {
      var loaiTB = pick(cat.LoaiThietBi), it = catalogItems[loaiTB] || ['Thiết bị', 500000, 5000000];
      var gia = loai === 'Sửa chữa' ? it[1] * (1 + rnd(4)) : it[2] * (0.6 + rnd(8) / 10);
      var vpDone = ['DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0;
      var item = {
        loaiThietBi: loaiTB, tenThietBi: it[0] + (loai === 'Sửa chữa' ? ' – hỏng' : ''),
        cauHinh: loaiTB.indexOf('Máy vi tính') === 0 ? 'Intel Core i5, RAM 16 GB, SSD 512 GB' : '',
        nguoiSuDung: u.ten.replace(' (mẫu)', ''),
        soLuong: loaiTB === 'Dụng cụ, vật tư văn phòng' ? 1 + rnd(20) : 1 + (rnd(5) === 0 ? rnd(3) : 0),
        donViTinh: loaiTB === 'Dụng cụ, vật tư văn phòng' ? 'Bộ' : 'Cái',
        viTri: 'Phòng ' + (101 + rnd(20)),
        hienTrang: loai === 'Sửa chữa' ? 'Thiết bị hoạt động chập chờn, ảnh hưởng công việc.' :
          loai === 'Thay thế' ? 'Thiết bị đã cũ, hỏng nhiều lần, không còn hiệu quả sửa chữa.' : 'Bổ sung phục vụ nhu cầu công việc mới.',
        giaTriDuKien: Math.round(gia / 10000) * 10000
      };
      if (vpDone) {
        item.phuongAn = loai === 'Sửa chữa' ? pick(['Sửa chữa nội bộ', 'Thuê đơn vị sửa chữa']) : pick(['Mua sắm mới', 'Cấp từ kho / điều chuyển']);
        item.nhaCungCap = item.phuongAn === 'Sửa chữa nội bộ' ? 'Bộ phận kỹ thuật' : 'Công ty TNHH Thiết bị Văn phòng (mẫu)';
        item.giaTriDuyet = Math.round(item.giaTriDuKien * (0.9 + rnd(3) / 10) / 10000) * 10000;
        if (st === 'HOAN_THANH' || st === 'CHO_NGHIEM_THU') item.chiPhiThucTe = Math.round(item.giaTriDuyet * (0.85 + rnd(2) / 10) / 10000) * 10000;
      }
      items.push(item);
    }
    p = {};
    PHIEU_FIELDS.forEach(function (f) { p[f.key] = ''; });
    var yr = fmt_(dt, 'yyyy');
    p.ma = APP.PREFIX + '-' + yr + '-' + ('000' + (existing.filter(function (e) { return e.ma.indexOf('-' + yr + '-') > 0; }).length + 1)).slice(-4);
    p.ngayTao = fmt_(dt, 'yyyy-MM-dd HH:mm:ss');
    p.nguoiTaoEmail = u.email; p.nguoiTaoTen = u.ten; p.chucVu = u.chucVu;
    p.phong = (i % 3 === 0) ? pick(cat.PhongBan.filter(function (x) { return x !== 'Ban Giám đốc'; })) : (u.phong || pick(cat.PhongBan.filter(function (x) { return x !== 'Ban Giám đốc'; })));
    p.loaiDeNghi = loai; p.mucUuTien = pick(cat.MucUuTien);
    p.ngayCan = fmt_(new Date(dt.getTime() + 86400000 * (7 + rnd(14))), 'yyyy-MM-dd');
    p.tepDinhKem = '[]';
    applyTotals_(p, items);
    var total = p.tongDuyet !== '' ? p.tongDuyet : p.tongDuKien;
    var tpAt = new Date(dt.getTime() + 3600000 * (2 + rnd(20)));
    var cvpAt = new Date(tpAt.getTime() + 3600000 * (2 + rnd(20)));
    var ldAt = new Date(cvpAt.getTime() + 3600000 * (3 + rnd(30)));
    var vpAt = new Date(ldAt.getTime() + 3600000 * (2 + rnd(20)));
    // Nhóm tài sản + bộ phận xử lý theo thiết bị đầu tiên của phiếu
    var t0 = items[0].loaiThietBi;
    p.nhomTaiSan = t0 === 'Dụng cụ, vật tư văn phòng' ? (loai === 'Trang bị mới' && rnd(2) ? 'Văn phòng phẩm' : 'Công cụ, dụng cụ') :
      /^(Máy vi tính|Máy in|Máy scan|Thiết bị mạng)/.test(t0) ? 'Thiết bị CNTT' : 'Thiết bị văn phòng';
    if (p.nhomTaiSan === 'Văn phòng phẩm' && rnd(2)) p.loaiDeNghi = 'Cấp phát';
    // Bộ phận do Chánh Văn phòng chọn khi duyệt: phiếu chưa qua bước đó thì để trống
    p.boPhanXuLy = ['CHO_LD', 'CHO_VP', 'DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0 ? defaultBoPhan_(cat, p.nhomTaiSan) : '';
    if (st !== 'CHO_TP') stage('tp', tpu, tpAt, st === 'TU_CHOI' && rnd(2) ? 'Không cần thiết.' : 'Đồng ý đề nghị.');
    var passCvp = ['CHO_LD', 'CHO_VP', 'DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0;
    var big = total >= 5000000;
    if (passCvp) stage('cvp', cvp, cvpAt, big ? 'Đồng ý, trình lãnh đạo Sở.' : 'Đồng ý, giao bộ phận thực hiện.');
    if (['CHO_VP', 'DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0 && big) stage('ld', ld, ldAt, 'Đồng ý.');
    if (['DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0) stage('vp', vp, vpAt, 'Đã kiểm tra hiện trạng, đề xuất phương án.');
    if (st === 'TU_CHOI') p.lyDo = 'Không phù hợp kế hoạch năm.';
    if (st === 'TRA_LAI') p.lyDo = 'Đề nghị bổ sung báo giá, hình ảnh hiện trạng.';
    if (st === 'HUY') p.lyDo = 'Người đề nghị hủy phiếu.';
    if (['CHO_LD', 'CHO_VP', 'DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0) { p.nguoiThucHien = 'Bùi Văn Nam (mẫu)'; p.nguoiThucHienEmail = 'thuchien.mau'; }
    if (['DANG_THUC_HIEN', 'CHO_NGHIEM_THU', 'HOAN_THANH'].indexOf(st) >= 0) p.ngayBatDau = fmt_(new Date(vpAt.getTime() + 86400000), 'yyyy-MM-dd HH:mm:ss');
    if (st === 'CHO_NGHIEM_THU' || st === 'HOAN_THANH') p.ketQuaThucHien = 'Đã thực hiện xong theo phương án được duyệt.';
    if (st === 'HOAN_THANH') {
      p.ntThoiGian = fmt_(new Date(vpAt.getTime() + 86400000 * 3), 'yyyy-MM-dd HH:mm:ss'); p.ntYKien = 'Đạt yêu cầu.';
      p.ngayHoanThanh = fmt_(new Date(vpAt.getTime() + 86400000 * (2 + rnd(10))), 'yyyy-MM-dd');
      p.ghiChuHoanThanh = 'Đã bàn giao, nghiệm thu.';
    }
    p.trangThai = st;
    p.capNhat = p.ngayTao;
    appendPhieu_(p);
    appendItems_(p.ma, items);
    appendLog_(p.ma, u, 'Tạo phiếu (dữ liệu mẫu)', '', st, '');
    existing.push(p);
    count++;
  }
  ui_('Đã tạo ' + count + ' phiếu mẫu.');
}
