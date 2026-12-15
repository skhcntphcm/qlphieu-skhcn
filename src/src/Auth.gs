/**
 * ============================================================================
 *  Auth.gs  –  ĐĂNG NHẬP BẰNG TÊN ĐĂNG NHẬP + MẬT KHẨU (TÀI KHOẢN NỘI BỘ)
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    - Kiểm tra tên đăng nhập + mật khẩu (vd nttoan.skhcn), cấp "phiên" đăng nhập (mã ngẫu nhiên).
 *    - Mật khẩu KHÔNG lưu chữ thường: sheet NguoiDung (cột J) chỉ lưu bản băm (SHA-256 + muối ngẫu nhiên, lặp nhiều vòng).
 *    - Nhập sai quá số lần cho phép -> khóa tạm vài phút. Phiên hết hạn sau số giờ cấu hình.
 *    - Mật khẩu do quản trị cấp/đặt lại là mật khẩu TẠM: người dùng bắt buộc đổi ở lần đăng nhập kế tiếp.
 *
 *  ✏️ CÁC THÔNG SỐ DỄ ĐỔI (sheet CauHinh, hoặc Quản trị > Cấu hình):
 *    DANG_NHAP_SAI_TOI_DA  số lần nhập sai trước khi khóa tạm (mặc định 5)
 *    DANG_NHAP_KHOA_PHUT   số phút khóa tạm (mặc định 15)
 *    PHIEN_GIO             số giờ một lần đăng nhập còn hiệu lực (tối đa 6, do giới hạn của Google)
 *    MAT_KHAU_TOI_THIEU    độ dài mật khẩu tối thiểu (mặc định 8)
 *
 *  ĐÃ CÓ SẴN HAI HÀM CHẠY TRỰC TIẾP TRONG APPS SCRIPT (chọn tên hàm rồi bấm Chạy, xem kết quả ở "Nhật ký thực thi"):
 *    taoTaiKhoanQuanTri()   tạo tài khoản quản trị đầu tiên (tên "admin" hoặc đổi ở TAI_KHOAN_QUAN_TRI_DAU) + mật khẩu tạm
 *    datLaiMatKhauQuanTri() đặt lại mật khẩu tạm + mở khóa cho tài khoản quản trị đó (khi quên mật khẩu / bị khóa)
 *
 *  KHÔNG SỬA các hàm băm / kiểm tra bên dưới nếu không chắc: sửa sai sẽ làm không ai đăng nhập được.
 * ============================================================================
 */

var TAI_KHOAN_QUAN_TRI_DAU = 'admin';   // ✏️ tên đăng nhập của tài khoản quản trị tạo lần đầu
var PW_ITER_ = 1000;                    // số vòng băm (càng cao càng chậm, càng khó đoán)

/* ---------- Băm mật khẩu ---------- */

/** Băm mật khẩu với muối: trả về chuỗi base64. */
function hashPw_(pw, salt) {
  var base = Utilities.newBlob(salt + '|' + pw).getBytes();
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, base);
  for (var i = 0; i < PW_ITER_; i++) bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes.concat(base));
  return Utilities.base64Encode(bytes);
}

/** Tạo giá trị lưu vào sheet: "v1$muối$băm" */
function makeHash_(pw) {
  var salt = Utilities.getUuid().replace(/-/g, '');
  return 'v1$' + salt + '$' + hashPw_(pw, salt);
}

/** Đối chiếu mật khẩu với giá trị đã lưu (so sánh không dừng sớm để khó dò) */
function verifyPw_(pw, stored) {
  var parts = str_(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  var calc = hashPw_(pw, parts[1]), a = calc, b = parts[2], diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Dấu vân tay của mật khẩu hiện tại: đổi mật khẩu thì dấu này đổi -> mọi phiên cũ tự mất hiệu lực */
function stamp_(u) { return str_(u.hash).slice(-8); }

/** Quy tắc mật khẩu: đủ dài, có chữ và số, không trùng tên đăng nhập. Trả về lỗi (chữ) hoặc '' nếu hợp lệ. */
function pwPolicy_(pw, username, minLen) {
  pw = String(pw === null || pw === undefined ? '' : pw);
  if (pw.length < minLen) return 'Mật khẩu phải có ít nhất ' + minLen + ' ký tự.';
  if (pw.length > 100) return 'Mật khẩu tối đa 100 ký tự.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Mật khẩu phải có cả chữ và số.';
  if (str_(username) && pw.toLowerCase() === str_(username).toLowerCase()) return 'Mật khẩu không được trùng tên đăng nhập.';
  return '';
}

/** Mật khẩu tạm ngẫu nhiên (không dùng ký tự dễ nhầm) */
function randomPw_() {
  var chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
  var seed = Utilities.getUuid().replace(/-/g, '');
  for (var i = 0; i < 10; i++) out += chars.charAt(parseInt(seed.substr(i * 2, 2), 16) % chars.length);
  return out.slice(0, 5) + '7' + out.slice(5);   // chắc chắn có chữ và số
}

/* ---------- Tên đăng nhập ---------- */

/** Tên đăng nhập hợp lệ: 3–50 ký tự gồm chữ, số, dấu chấm, gạch dưới, gạch ngang, @ (cho phép dùng email làm tên). Trả về tên đã chuẩn hóa. */
function checkUsername_(s) {
  var v = str_(s).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{2,49}$/.test(v)) throw new Error('Tên đăng nhập 3–50 ký tự, gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang (vd nttoan.skhcn).');
  return v;
}

/* ---------- Phiên đăng nhập (lưu trong bộ nhớ đệm của Google, tự hết hạn) ---------- */

function sessionTtl_(cfg) { return Math.max(1, Math.min(6, Number(cfg.PHIEN_GIO) || 6)) * 3600; }

function newSession_(u, cfg) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('S_' + token, u.email + '|' + stamp_(u), sessionTtl_(cfg));
  return token;
}

/** Trả về tên đăng nhập của phiên, hoặc '' nếu không có / hết hạn */
function sessionOwner_(token) {
  token = str_(token);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  var v = CacheService.getScriptCache().get('S_' + token);
  if (!v) return null;
  var i = v.lastIndexOf('|');
  return { username: v.slice(0, i), stamp: v.slice(i + 1) };
}

function endSession_(token) {
  token = str_(token);
  if (/^[a-f0-9]{64}$/.test(token)) CacheService.getScriptCache().remove('S_' + token);
}

/* ---------- Đăng nhập / đổi mật khẩu ---------- */

var LOGIN_FAIL_MSG_ = 'Tên đăng nhập hoặc mật khẩu không đúng.';

/** Ghi sheet NguoiDung cột L (số lần sai) và M (khóa đến) */
function writeLoginState_(u, sai, khoaDen) {
  sheet_(SHEETS.NGUOIDUNG).getRange(u._row, 12, 1, 2).setValues([[sai, khoaDen || '']]);
}

/** Đăng nhập. Trả về { token, doiMK } hoặc báo lỗi. */
function loginDo_(username, password) {
  var cfg = readConfig_();
  var name = str_(username).toLowerCase();
  password = String(password === null || password === undefined ? '' : password);
  if (!name || !password) throw new Error('Vui lòng nhập tên đăng nhập và mật khẩu.');
  if (name.length > 60 || password.length > 100) throw new Error(LOGIN_FAIL_MSG_);
  var u = null;
  readUsers_().forEach(function (x) { if (x.email === name) u = x; });
  if (!u || !u.hash || !u.active) {
    Utilities.sleep(400);   // làm chậm để khó dò tên đăng nhập
    throw new Error(LOGIN_FAIL_MSG_);
  }
  var now = Date.now();
  if (u.khoaDen && u.khoaDen > now) {
    throw new Error('Tài khoản đang bị khóa tạm do nhập sai nhiều lần. Thử lại sau ' + Math.ceil((u.khoaDen - now) / 60000) + ' phút hoặc nhờ quản trị viên mở khóa.');
  }
  if (!verifyPw_(password, u.hash)) {
    var lockoutAlert = '';
    withLock_(function () {
      var fresh = null;
      readUsers_().forEach(function (x) { if (x.email === name) fresh = x; });
      if (!fresh) return;
      var sai = (fresh.soLanSai || 0) + 1, max = Number(cfg.DANG_NHAP_SAI_TOI_DA) || 5;
      if (sai >= max) {
        writeLoginState_(fresh, 0, now + (Number(cfg.DANG_NHAP_KHOA_PHUT) || 15) * 60000);
        appendLog_('DN:' + name, fresh, 'Khóa tạm do nhập sai mật khẩu', '', '', sai + ' lần');
        lockoutAlert = name;
      } else writeLoginState_(fresh, sai, '');
    });
    if (lockoutAlert) alertSystem_('khoa:' + lockoutAlert, 'Tài khoản bị khóa tạm do nhập sai mật khẩu', 'Tài khoản "' + lockoutAlert + '" vừa bị khóa tạm do nhập sai mật khẩu nhiều lần. Nếu không phải người dùng tự nhập sai, hãy kiểm tra (có thể có người dò mật khẩu).');
    throw new Error(LOGIN_FAIL_MSG_);
  }
  withLock_(function () { if (u.soLanSai || u.khoaDen) writeLoginState_(u, 0, ''); });
  appendLog_('DN:' + name, u, 'Đăng nhập', '', '', '');
  return { token: newSession_(u, cfg), doiMK: !!u.doiMK };
}

/** Người dùng tự đổi mật khẩu (cần mật khẩu hiện tại). Trả về phiên mới (phiên cũ mất hiệu lực). */
function changePwDo_(user, oldPw, newPw) {
  var cfg = readConfig_();
  var real = user.actingAs ? user.realEmail : user.email;
  if (user.actingAs) throw new Error('Đang ở chế độ thử vai, không đổi mật khẩu được.');
  var me = null;
  readUsers_().forEach(function (x) { if (x.email === real) me = x; });
  if (!me || !me.hash) throw new Error('Tài khoản chưa có mật khẩu.');
  if (!verifyPw_(String(oldPw || ''), me.hash)) throw new Error('Mật khẩu hiện tại không đúng.');
  var err = pwPolicy_(newPw, real, Number(cfg.MAT_KHAU_TOI_THIEU) || 8);
  if (err) throw new Error(err);
  if (String(newPw) === String(oldPw)) throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
  var h = makeHash_(String(newPw));
  sheet_(SHEETS.NGUOIDUNG).getRange(me._row, 10, 1, 2).setValues([[h, false]]);
  me.hash = h;
  appendLog_('DN:' + real, me, 'Đổi mật khẩu', '', '', '');
  return { token: newSession_(me, cfg) };
}

/** Quản trị đặt mật khẩu tạm cho một người (bắt buộc đổi ở lần đăng nhập đầu) và mở khóa */
function adminSetTempPw_(row, pw) {
  sheet_(SHEETS.NGUOIDUNG).getRange(row, 10, 1, 4).setValues([[makeHash_(pw), true, 0, '']]);
}

/* ---------- Chạy trực tiếp trong Apps Script ---------- */

/**
 * Bảo đảm có ít nhất một quản trị viên ĐĂNG NHẬP ĐƯỢC. Nếu chưa: tạo (hoặc đặt lại) tài khoản TAI_KHOAN_QUAN_TRI_DAU với mật khẩu tạm.
 * Trả về chữ hướng dẫn (có mật khẩu tạm) hoặc '' nếu đã có sẵn.
 */
function ensureAdmin_() {
  var users = readUsers_();
  var ok = users.some(function (u) { return u.active && u.roles.indexOf('ADMIN') >= 0 && u.hash; });
  if (ok) return '';
  var pw = randomPw_();
  var ex = users.filter(function (u) { return u.email === TAI_KHOAN_QUAN_TRI_DAU; })[0];
  var sh = sheet_(SHEETS.NGUOIDUNG);
  if (ex) {
    sh.getRange(ex._row, 6).setValue(true);
    adminSetTempPw_(ex._row, pw);
  } else {
    var r = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(r, 1, 1, 9).setValues([[TAI_KHOAN_QUAN_TRI_DAU, 'Quản trị hệ thống', 'Quản trị', 'Văn phòng Sở',
      'ADMIN,VANPHONG,CHANHVP,LANHDAO,TRUONGPHONG,CANBO', true, 'Hành chính quản trị', 'TATCA', '']]);
    adminSetTempPw_(r, pw);
  }
  return 'TÀI KHOẢN QUẢN TRỊ\n  Tên đăng nhập: ' + TAI_KHOAN_QUAN_TRI_DAU + '\n  Mật khẩu tạm: ' + pw + '\n  (Hãy ghi lại ngay; bạn sẽ phải đổi mật khẩu ở lần đăng nhập đầu. Quên thì chạy hàm datLaiMatKhauQuanTri.)';
}

/** Chạy trực tiếp: tạo tài khoản quản trị đầu tiên nếu chưa có. Mật khẩu tạm hiện trong "Nhật ký thực thi". */
function taoTaiKhoanQuanTri() {
  var m = ensureAdmin_();
  ui_(m || 'Đã có sẵn quản trị viên đăng nhập được. Nếu quên mật khẩu, chạy hàm datLaiMatKhauQuanTri.');
}

/** Chạy trực tiếp: đặt lại mật khẩu tạm + mở khóa cho tài khoản quản trị đầu tiên (khi quên mật khẩu hoặc bị khóa) */
function datLaiMatKhauQuanTri() {
  var u = readUsers_().filter(function (x) { return x.email === TAI_KHOAN_QUAN_TRI_DAU; })[0];
  if (!u) { taoTaiKhoanQuanTri(); return; }
  var pw = randomPw_();
  adminSetTempPw_(u._row, pw);
  sheet_(SHEETS.NGUOIDUNG).getRange(u._row, 6).setValue(true);
  ui_('Đã đặt lại mật khẩu.\n  Tên đăng nhập: ' + u.email + '\n  Mật khẩu tạm: ' + pw + '\n  (Phải đổi mật khẩu khi đăng nhập.)');
}
