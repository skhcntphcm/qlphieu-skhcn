/**
 * ============================================================================
 *  Admin.gs  –  MÀN HÌNH "QUẢN TRỊ": NGƯỜI DÙNG, DANH MỤC, CẤU HÌNH
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Cho quản trị viên thêm/sửa/khóa người dùng, sửa danh mục (phòng, loại thiết bị…) và các thông số
 *    (ngưỡng duyệt…) NGAY TRONG ỨNG DỤNG, không phải mở Google Sheets. Mọi thay đổi đều được kiểm tra
 *    kỹ ở đây rồi mới ghi vào sheet tương ứng, và được ghi nhật ký.
 *    Chỉ QUẢN TRỊ THẬT (không phải đang "thử vai") mới dùng được.
 *
 *  ✏️ MUỐN THÊM MỘT THÔNG SỐ CẤU HÌNH MỚI? Thêm 1 dòng vào CONFIG_DEFAULTS (Config.gs); nếu cần kiểm tra giá trị,
 *     thêm một nhánh vào hàm checkConfig_ ở dưới.
 * ============================================================================
 */

function needAdmin_(user) {
  if (!isAdminReal_(user)) throw new Error('Chỉ quản trị viên được thực hiện thao tác này.');
}

/** Ghi nhật ký việc quản trị (mã phiếu để dạng "QT:…" để không lẫn với phiếu) */
function adminLog_(user, what, note) {
  appendLog_('QT:' + what, user, 'Quản trị: ' + what, '', '', note || '');
}

/**
 * Thêm mới hoặc sửa một người dùng.
 * u = { email (= TÊN ĐĂNG NHẬP, vd nttoan.skhcn), ten, chucVu, phong, roles:[…], active, boPhan, phamVi:'TATCA' hoặc 'Phòng A;Phòng B',
 *       mail (email nhận thông báo, tùy chọn), matKhau (mật khẩu tạm, tùy chọn khi sửa), taoMK (true = tự sinh mật khẩu tạm ngẫu nhiên),
 *       moKhoa (true = bỏ khóa tạm do nhập sai) }
 * Trả về true, hoặc { matKhauTam } khi chương trình sinh / nhận mật khẩu tạm (chỉ hiện MỘT lần để quản trị chuyển cho người dùng).
 */
function adminSaveUser_(user, u) {
  needAdmin_(user);
  u = u || {};
  var cfg = readConfig_();
  var email = checkUsername_(u.email);   // "email" ở đây là tên đăng nhập
  var mail = str_(u.mail).toLowerCase();
  if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Error('Email nhận thông báo không hợp lệ (có thể để trống).');
  var cat = readCatalog_();
  var roles = (u.roles || []).map(function (r) { return str_(r).toUpperCase(); }).filter(function (r) { return ROLES[r]; });
  if (!roles.length) throw new Error('Chọn ít nhất một vai trò.');
  var phong = str_(u.phong);
  if (phong && (cat.PhongBan || []).indexOf(phong) < 0) throw new Error('Phòng không có trong danh mục.');
  var boPhan = str_(u.boPhan);
  if (boPhan && (cat.BoPhan || []).indexOf(boPhan) < 0) throw new Error('Bộ phận không có trong danh mục.');
  var pv = str_(u.phamVi);
  if (pv && pv.toUpperCase() !== 'TATCA') {
    pv.split(';').map(str_).filter(function (x) { return x; }).forEach(function (x) {
      if ((cat.PhongBan || []).indexOf(x) < 0) throw new Error('Phạm vi xem: phòng "' + x + '" không có trong danh mục.');
    });
  }
  var active = u.active === false || u.active === 'false' ? false : true;
  var self = (email === user.realEmail || email === user.email);
  // Không tự khóa mình / tự bỏ quyền quản trị (tránh mất quyền vào hệ thống)
  if (self && (roles.indexOf('ADMIN') < 0 || !active)) throw new Error('Không thể tự bỏ quyền quản trị hoặc tự khóa tài khoản của mình.');
  var users = readUsers_(), found = null, adminLeft = 0;
  users.forEach(function (x) {
    if (x.email === email) found = x;
    else if (x.active && x.roles.indexOf('ADMIN') >= 0 && x.hash) adminLeft++;
  });
  if ((roles.indexOf('ADMIN') >= 0 && active)) adminLeft++;
  if (adminLeft < 1) throw new Error('Phải còn ít nhất một quản trị viên đang hoạt động.');

  // Mật khẩu: tài khoản mới phải có mật khẩu tạm; tài khoản cũ chỉ đổi khi quản trị nhập mới / chọn tự sinh
  var tempPw = '';
  if (u.taoMK) tempPw = randomPw_();
  else if (str_(u.matKhau)) {
    var err = pwPolicy_(String(u.matKhau), email, Number(cfg.MAT_KHAU_TOI_THIEU) || 8);
    if (err) throw new Error(err);
    tempPw = String(u.matKhau);
  }
  if (!found && !tempPw) throw new Error('Tài khoản mới cần có mật khẩu tạm: nhập mật khẩu hoặc chọn "Tự tạo mật khẩu ngẫu nhiên".');
  if (self && tempPw) throw new Error('Muốn đổi mật khẩu của chính mình, dùng chức năng "Đổi mật khẩu" ở góc trên.');

  var row = [email, safeText_(str_(u.ten).slice(0, 100)), safeText_(str_(u.chucVu).slice(0, 100)), phong, roles.join(','), active, boPhan,
    pv && pv.toUpperCase() !== 'TATCA' ? pv : 'TATCA', mail];
  var sh = sheet_(SHEETS.NGUOIDUNG);
  var r = found ? found._row : Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(r, 1, 1, row.length).setValues([row]);
  if (tempPw) adminSetTempPw_(r, tempPw);
  else if (u.moKhoa) sh.getRange(r, 12, 1, 2).setValues([[0, '']]);
  adminLog_(user, found ? 'Sửa người dùng' : 'Thêm người dùng', email + ' – ' + roles.join(',') + (tempPw ? ' – đặt mật khẩu tạm' : '') + (u.moKhoa ? ' – mở khóa' : ''));
  return tempPw ? { matKhauTam: tempPw } : true;
}

/** Kiểm tra giá trị cấu hình theo từng khóa; trả về giá trị đã chuẩn hóa hoặc báo lỗi */
function checkConfig_(key, value) {
  var v = value === null || value === undefined ? '' : String(value).trim();
  if (key === 'NGUONG_LANH_DAO') {
    var n = Number(v.replace(/[\s,.]/g, ''));
    if (isNaN(n) || n < 0) throw new Error('Ngưỡng phải là số không âm (đồng).');
    return n;
  }
  if (key === 'BUOC_LANH_DAO') {
    v = v.toUpperCase();
    if (['LUON', 'NGUONG', 'KHONG'].indexOf(v) < 0) throw new Error('BUOC_LANH_DAO chỉ nhận LUON, NGUONG hoặc KHONG.');
    return v;
  }
  if (key === 'MAT_KHAU_MAC_DINH') {
    var e = pwPolicy_(v, '', 8);
    if (e) throw new Error(e);
    return v;
  }
  if (key === 'AI_MODEL') {
    v = v.replace(/^models\//, '');
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(v)) throw new Error('AI_MODEL chỉ gồm chữ, số, dấu chấm, gạch (ví dụ gemini-flash-latest).');
    return v;
  }
  if (key === 'AI_GIOI_HAN_NGAY') {
    var gh = Number(v);
    if (isNaN(gh) || gh < 0 || gh > 10000 || gh !== Math.floor(gh)) throw new Error('AI_GIOI_HAN_NGAY phải là số nguyên từ 0 đến 10000.');
    return gh;
  }
  if (key === 'CANH_BAO_EMAIL_THEM') return v.slice(0, 20000);   // JSON do alertAdminSave_ kiểm tra từng email
  if (key === 'CANH_BAO_UU_TIEN') return safeText_(v.slice(0, 200));
  if (key === 'CANH_BAO_GIO') {
    var gc = Number(v);
    if (isNaN(gc) || gc < 0 || gc > 23 || gc !== Math.floor(gc)) throw new Error('CANH_BAO_GIO phải là số nguyên từ 0 đến 23.');
    return gc;
  }
  if (key === 'CANH_BAO_TON_DONG_NGAY') {
    var td = Number(v);
    if (isNaN(td) || td < 1 || td > 365 || td !== Math.floor(td)) throw new Error('CANH_BAO_TON_DONG_NGAY phải là số nguyên từ 1 đến 365.');
    return td;
  }
  if (key === 'CANH_BAO_GIA_TRI') {
    var gt = Number(v.replace(/[\s,.]/g, ''));
    if (isNaN(gt) || gt < 0) throw new Error('CANH_BAO_GIA_TRI phải là số không âm (đồng).');
    return gt;
  }
  if (key === 'CHO_PHEP_TU_DUYET' || key === 'GUI_EMAIL' || key === 'AI_BAT' || key === 'CANH_BAO_BAT' || key === 'CANH_BAO_NGAY' || key === 'CANH_BAO_HE_THONG' || key === 'QUA_HAN_DUNG_NGAY_CAN') {
    v = v.toUpperCase();
    if (v !== 'TRUE' && v !== 'FALSE') throw new Error(key + ' chỉ nhận TRUE hoặc FALSE.');
    return v;
  }
  if (key === 'SO_NGAY_SAP_QUA_HAN' || key === 'SO_NGAY_LUU_TRU_XOA') {
    var d = Number(v);
    if (isNaN(d) || d < 0 || d !== Math.floor(d)) throw new Error(key + ' phải là số nguyên không âm.');
    return d;
  }
  if (key === 'DANG_NHAP_SAI_TOI_DA' || key === 'DANG_NHAP_KHOA_PHUT') {
    var k = Number(v);
    if (isNaN(k) || k < 1 || k !== Math.floor(k) || k > 1440) throw new Error(key + ' phải là số nguyên từ 1 đến 1440.');
    return k;
  }
  if (key === 'PHIEN_GIO') {
    var g = Number(v);
    if (isNaN(g) || g < 1 || g > 6 || g !== Math.floor(g)) throw new Error('PHIEN_GIO phải là số nguyên từ 1 đến 6 (Google chỉ cho tối đa 6 giờ).');
    return g;
  }
  if (key === 'MAT_KHAU_TOI_THIEU') {
    var m = Number(v);
    if (isNaN(m) || m < 6 || m > 64 || m !== Math.floor(m)) throw new Error('MAT_KHAU_TOI_THIEU phải là số nguyên từ 6 đến 64.');
    return m;
  }
  if (key === 'CHIA_SE_TEP') {
    v = v.toUpperCase();
    if (['ANYONE_WITH_LINK', 'DOMAIN_WITH_LINK'].indexOf(v) < 0) throw new Error('CHIA_SE_TEP chỉ nhận ANYONE_WITH_LINK hoặc DOMAIN_WITH_LINK.');
    return v;
  }
  if (key === 'LOGO_URL') {
    if (v && !/^https:\/\//.test(v)) throw new Error('Địa chỉ logo phải bắt đầu bằng https://');
    return v;
  }
  return safeText_(v.slice(0, 300));
}

/** Sửa một thông số trong sheet CauHinh (chỉ các khóa có trong CONFIG_DEFAULTS) */
function adminSaveConfig_(user, key, value) {
  needAdmin_(user);
  key = str_(key);
  var def = null;
  CONFIG_DEFAULTS.forEach(function (r) { if (r[0] === key) def = r; });
  if (!def) throw new Error('Khóa cấu hình không hợp lệ.');
  var val = checkConfig_(key, value);
  var sh = sheet_(SHEETS.CAUHINH), n = sh.getLastRow(), r = 0;
  if (n >= 2) sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (x, i) { if (str_(x[0]) === key) r = i + 2; });
  if (r) sh.getRange(r, 2).setValue(val); else sh.getRange(n + 1, 1, 1, 3).setValues([[key, val, def[2]]]);
  adminLog_(user, 'Sửa cấu hình', key + ' = ' + val);
  return true;
}

/** Đọc cấu hình để hiển thị: mỗi dòng { key, value, mota } */
function adminReadConfig_(user) {
  needAdmin_(user);
  var cfg = {}, sh = ss_().getSheetByName(SHEETS.CAUHINH);
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { cfg[str_(r[0])] = r[1]; });
  return CONFIG_DEFAULTS.map(function (r) { return { key: r[0], value: cfg[r[0]] === undefined || cfg[r[0]] === '' ? r[1] : cfg[r[0]], mota: r[2] }; });
}

/** Sửa một danh mục (một cột trong sheet DanhMuc). list = mảng chữ. */
function adminSaveCatalog_(user, key, list) {
  needAdmin_(user);
  key = str_(key);
  var sh = sheet_(SHEETS.DANHMUC);
  var head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(str_);
  var col = head.indexOf(key) + 1;
  if (col < 1) throw new Error('Danh mục không tồn tại: ' + key);
  var clean = (list || []).map(function (x) { return safeText_(str_(x).slice(0, 200)); }).filter(function (x) { return x; });
  if (clean.length > 300) throw new Error('Tối đa 300 mục.');
  if (!clean.length && key !== 'BoPhanMacDinh') throw new Error('Danh mục không được để trống.');
  var seen = {};
  if (key !== 'BoPhanMacDinh') clean.forEach(function (x) { if (seen[x]) throw new Error('Trùng giá trị: ' + x); seen[x] = 1; });
  if (key === 'BoPhanMacDinh') {
    var bp = readCatalog_().BoPhan || [];
    clean.forEach(function (x) { if (bp.indexOf(x) < 0) throw new Error('Bộ phận mặc định "' + x + '" không có trong danh mục BoPhan.'); });
  }
  var old = Math.max(sh.getLastRow() - 1, 0);
  sh.getRange(2, col, Math.max(old, clean.length, 1), 1).setNumberFormat('@');
  if (old) sh.getRange(2, col, old, 1).clearContent();
  if (clean.length) sh.getRange(2, col, clean.length, 1).setValues(clean.map(function (x) { return [x]; }));
  adminLog_(user, 'Sửa danh mục', key + ' (' + clean.length + ' mục)');
  return true;
}


/* ============================================================================
 *  NHẬP / XUẤT DANH SÁCH NGƯỜI DÙNG (CSV)
 * ============================================================================ */

/**
 * Nhập danh sách người dùng. rows = [{ username, ten, chucVu, phong, vaiTro, kichHoat, boPhan, phamVi, mail, matKhau }]
 *   mode = 'ADD'    : chỉ THÊM người chưa có (trùng tên đăng nhập thì bỏ qua, giữ nguyên vai trò và mật khẩu hiện tại).
 *   mode = 'UPDATE' : thêm người mới và CẬP NHẬT thông tin người đã có (không đổi mật khẩu).
 *   apply = false   : chỉ kiểm tra, KHÔNG ghi (xem trước). apply = true: ghi thật.
 * Người MỚI được đặt mật khẩu tạm = cột matKhau nếu có, không thì CauHinh MAT_KHAU_MAC_DINH; phải đổi ở lần đăng nhập đầu.
 * Máy chủ băm mật khẩu khá chậm nên màn hình gửi theo từng nhóm nhỏ (~20 dòng/lần) khi apply.
 * Trả về { them, capNhat, boQua, loi:[…], soLoi }.
 */
function adminImportUsers_(user, rows, mode, apply) {
  needAdmin_(user);
  mode = mode === 'UPDATE' ? 'UPDATE' : 'ADD';
  rows = (rows || []).slice(0, 500);
  var cfg = readConfig_(), cat = readCatalog_(), minLen = Number(cfg.MAT_KHAU_TOI_THIEU) || 8;
  var defPw = str_(cfg.MAT_KHAU_MAC_DINH);
  var existing = {};
  readUsers_().forEach(function (x) { existing[x.email] = x; });
  var seen = {}, errs = [], add = [], upd = [], skip = 0;
  rows.forEach(function (r, i) {
    var tag = 'Dòng ' + (i + 2) + ': ';
    try {
      var un = checkUsername_(r.username);
      if (seen[un]) throw new Error('trùng tên đăng nhập "' + un + '" trong file.');
      seen[un] = 1;
      var ten = safeText_(str_(r.ten).slice(0, 100));
      if (!ten) throw new Error('thiếu họ tên.');
      var phong = str_(r.phong);
      if (!phong || (cat.PhongBan || []).indexOf(phong) < 0) throw new Error('phòng "' + phong + '" không có trong danh mục.');
      var roles = str_(r.vaiTro).toUpperCase().split(/[,;\s]+/).filter(function (x) { return x; });
      roles.forEach(function (x) { if (!ROLES[x]) throw new Error('vai trò "' + x + '" không hợp lệ (dùng ' + Object.keys(ROLES).join(', ') + ').'); });
      if (!roles.length) roles = ['CANBO'];
      var bp = str_(r.boPhan);
      if (bp && (cat.BoPhan || []).indexOf(bp) < 0) throw new Error('bộ phận "' + bp + '" không có trong danh mục.');
      var pv = str_(r.phamVi);
      if (pv && pv.toUpperCase() !== 'TATCA') pv.split(';').map(str_).filter(function (x) { return x; }).forEach(function (x) {
        if ((cat.PhongBan || []).indexOf(x) < 0) throw new Error('phạm vi xem: phòng "' + x + '" không có trong danh mục.');
      }); else pv = 'TATCA';
      var mail = str_(r.mail).toLowerCase();
      if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Error('email nhận thông báo không hợp lệ.');
      var kh = str_(r.kichHoat).toUpperCase();
      var active = !(kh === 'FALSE' || kh === '0' || kh === 'KHONG' || kh === 'KHÔNG' || kh === 'NO');
      var row = [un, ten, safeText_(str_(r.chucVu).slice(0, 100)), phong, roles.join(','), active, bp, pv, mail];
      var cur = existing[un];
      if (cur) {
        if (mode === 'ADD') { skip++; return; }
        // Không để tự mất quyền quản trị / tự khóa mình khi nhập
        if (un === user.realEmail) { if (roles.indexOf('ADMIN') < 0) roles.push('ADMIN'); row[4] = roles.join(','); row[5] = true; }
        upd.push({ row: row, at: cur._row });
      } else {
        var pw = str_(r.matKhau) || defPw;
        var pe = pwPolicy_(pw, un, minLen);
        if (pe) throw new Error('mật khẩu tạm không hợp lệ: ' + pe);
        add.push({ row: row, pw: pw });
      }
    } catch (e) { errs.push(tag + e.message); }
  });
  if (apply && !errs.length) {
    var sh = sheet_(SHEETS.NGUOIDUNG);
    upd.forEach(function (u) { sh.getRange(u.at, 1, 1, 9).setValues([u.row]); });
    if (add.length) {
      var start = Math.max(sh.getLastRow(), 1) + 1;
      sh.getRange(start, 1, add.length, USER_COLS).setValues(add.map(function (a) {
        return a.row.concat([makeHash_(a.pw), true, 0, '']);          // J..M: mật khẩu băm, phải đổi, số lần sai, khóa đến
      }));
    }
    adminLog_(user, 'Nhập người dùng (' + mode + ')', 'Thêm ' + add.length + ', cập nhật ' + upd.length + ', bỏ qua ' + skip);
  }
  return { them: add.length, capNhat: upd.length, boQua: skip, loi: errs.slice(0, 30), soLoi: errs.length };
}
