/**
 * ============================================================================
 *  Workflow.gs  –  QUY TRÌNH DUYỆT, PHÂN QUYỀN, EMAIL THÔNG BÁO
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Đây là "bộ não nghiệp vụ": ai được xem phiếu nào, ai được bấm nút gì ở trạng thái nào,
 *    bấm xong phiếu chuyển sang trạng thái nào. MỌI KIỂM TRA QUYỀN ĐỀU LÀM Ở ĐÂY (ở máy chủ),
 *    nên dù ai đó cố mở trực tiếp đường dẫn hay gọi lén cũng không vượt được quyền.
 *
 *  LUỒNG PHIẾU (mã trạng thái -> ai xử lý -> chuyển tới đâu)
 *    NHAP            Người đề nghị lưu nháp                        -> CHO_TP (khi gửi)
 *    CHO_TP          Lãnh đạo phòng (Trưởng/Phó, một người là đủ)  -> CHO_CVP | TRA_LAI | TU_CHOI
 *    CHO_CVP         Chánh Văn phòng / Phó CVP (CHỌN BỘ PHẬN + NGƯỜI THỰC HIỆN; người lập phiếu không chọn bộ phận) -> CHO_LD hoặc CHO_VP | TRA_LAI | TU_CHOI
 *                    (có trình lãnh đạo Sở hay không do Chánh Văn phòng quyết định; từ ngưỡng giá trị chỉ cảnh báo)
 *    CHO_LD          Lãnh đạo Sở (Giám đốc hoặc Phó Giám đốc)      -> CHO_VP | TRA_LAI | TU_CHOI
 *    CHO_VP          Bộ phận xử lý (CNTT / Hành chính quản trị…)   -> DA_DUYET | TRA_LAI | TU_CHOI
 *                    (ghi phương án + giá trị thẩm định; có thể CHUYỂN bộ phận khác hoặc đổi người thực hiện)
 *    DA_DUYET        Người thực hiện bắt đầu                       -> DANG_THUC_HIEN
 *    DANG_THUC_HIEN  Người thực hiện cập nhật kết quả              -> CHO_NGHIEM_THU
 *    CHO_NGHIEM_THU  Người đề nghị nghiệm thu                      -> HOAN_THANH | DANG_THUC_HIEN (chưa đạt, ghi lý do)
 *    Trả lại / từ chối / chưa đạt đều BẮT BUỘC ghi lý do.
 *
 *  CÁC QUY TẮC DỄ ĐỔI KHÔNG CẦN SỬA CODE (sheet CauHinh): ngưỡng duyệt, bước lãnh đạo, cho phép tự duyệt.
 *  Muốn đổi AI ĐƯỢC LÀM GÌ: sửa hàm actions_ bên dưới (mỗi trạng thái một khối if, có ghi chú).
 * ============================================================================
 */

/* ============================================================================
 *  1. NHẬN DIỆN NGƯỜI DÙNG
 * ============================================================================ */

function noAccessError_(msg, code) {
  var e = new Error(msg || 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.');
  e.code = code || 'NO_SESSION';
  return e;
}

/**
 * Người đang đăng nhập. Tham số `ctx` do màn hình gửi lên mỗi lần gọi, có dạng "mã-phiên|tên-thử-vai":
 *   - mã-phiên: do hàm đăng nhập (Auth.gs) cấp; hết hạn / bị khóa / đổi mật khẩu thì mất hiệu lực.
 *   - tên-thử-vai (tùy chọn): chỉ Quản trị viên được "thử vai" người khác để kiểm thử.
 * allowMustChange = true chỉ dùng cho màn hình đổi mật khẩu (người đang bị bắt buộc đổi mật khẩu chưa được dùng chức năng khác).
 */
function currentUser_(ctx, allowMustChange) {
  var parts = str_(ctx).split('|');
  var sess = sessionOwner_(parts[0]);
  if (!sess) throw noAccessError_();
  var users = readUsers_();
  var me = findUser_(users, sess.username);
  if (!me || !me.hash || stamp_(me) !== sess.stamp) throw noAccessError_();
  if (me.doiMK && !allowMustChange) throw noAccessError_('Bạn cần đổi mật khẩu tạm trước khi sử dụng.', 'MUST_CHANGE_PW');
  var real = me.email;
  var target = str_(parts[1]).toLowerCase();
  if (target && target !== real) {
    if (me.roles.indexOf('ADMIN') < 0) throw new Error('Chỉ quản trị viên được xem với tư cách người khác.');
    var t = findUser_(users, target);
    if (!t) throw new Error('Không tìm thấy người dùng ' + target);
    t.actingAs = true;
    t.realEmail = real;
    t.realIsAdmin = true;
    return t;
  }
  me.realIsAdmin = me.roles.indexOf('ADMIN') >= 0;
  return me;
}

/** Người này có vai trò `role` không? (Quản trị đang ở chế độ thật được coi là có mọi vai trò) */
function can_(user, role) {
  return user.roles.indexOf(role) >= 0 || user.roles.indexOf('ADMIN') >= 0 && !user.actingAs;
}

function isAdmin_(user) { return user.roles.indexOf('ADMIN') >= 0; }

/** Quản trị THẬT (không phải đang thử vai người khác) – dùng cho việc nhạy cảm như nhập dữ liệu */
function isAdminReal_(user) { return !!user.realIsAdmin && !user.actingAs; }

/** Thuộc nhóm "Văn phòng" (chuyên viên Văn phòng hoặc Chánh Văn phòng) */
function isOffice_(user) { return can_(user, 'VANPHONG') || can_(user, 'CHANHVP'); }

/* ============================================================================
 *  2. PHẠM VI XEM DỮ LIỆU (ai được xem phiếu / thiết bị của phòng nào)
 * ============================================================================ */

/**
 * Danh sách phòng người này được xem: null = tất cả phòng; [] = không phòng nào.
 *   - Quản trị thật: tất cả.
 *   - Lãnh đạo phòng: chỉ phòng của mình.
 *   - Văn phòng, Chánh VP, Lãnh đạo Sở, Bộ phận xử lý: theo cột "Phạm vi xem" của sheet NguoiDung
 *     (để trống / TATCA = tất cả; hoặc liệt kê các phòng cách nhau dấu ;).
 */
function phongScope_(user) {
  if (isAdminReal_(user)) return null;
  var scope = [], all = false;
  if (user.roles.indexOf('TRUONGPHONG') >= 0 && user.phong) scope.push(user.phong);
  ['VANPHONG', 'CHANHVP', 'LANHDAO', 'BOPHAN'].forEach(function (r) {
    if (user.roles.indexOf(r) < 0) return;
    if (!user.phamVi || !user.phamVi.length) all = true; else scope = scope.concat(user.phamVi);
  });
  return all ? null : scope;
}

/**
 * Người này có được XEM phiếu p không? (kiểm tra ở máy chủ cho mọi yêu cầu)
 *   - Phiếu của chính mình: luôn xem được. Phiếu NHÁP: chỉ chủ phiếu xem được.
 *   - Quản trị thật: xem tất cả (trừ nháp của người khác).
 *   - Lãnh đạo phòng: phiếu của phòng mình.
 *   - Văn phòng / Chánh VP / Lãnh đạo Sở: phiếu trong phạm vi khai báo.
 *   - Bộ phận xử lý: phiếu đã qua Chánh Văn phòng (và lãnh đạo Sở nếu có), đã đến bước của bộ phận mình.
 *   - Người thực hiện: phiếu được giao cho mình.
 */
function sees_(user, p) {
  if (p.nguoiTaoEmail === user.email) return true;
  if (p.trangThai === 'NHAP') return false;
  if (isAdminReal_(user)) return true;
  var r = user.roles;
  if (r.indexOf('TRUONGPHONG') >= 0 && user.phong && p.phong === user.phong) return true;
  var officeLike = r.indexOf('VANPHONG') >= 0 || r.indexOf('CHANHVP') >= 0 || r.indexOf('LANHDAO') >= 0;
  if (officeLike && (!user.phamVi.length || user.phamVi.indexOf(p.phong) >= 0)) return true;
  if (r.indexOf('BOPHAN') >= 0 && user.boPhan && p.boPhanXuLy === user.boPhan && p.cvpThoiGian &&
      ['CHO_TP', 'CHO_CVP', 'CHO_LD', 'TRA_LAI'].indexOf(p.trangThai) < 0) return true;
  if (p.nguoiThucHienEmail && p.nguoiThucHienEmail === user.email) return true;
  return false;
}

/* ============================================================================
 *  3. QUY TẮC DUYỆT
 * ============================================================================ */

/** Giá trị dùng để so ngưỡng: giá trị thẩm định nếu có, không thì giá trị dự kiến */
function valueOf_(p) {
  return p.tongDuyet !== '' && p.tongDuyet !== undefined && p.tongDuyet !== null ? Number(p.tongDuyet) : Number(p.tongDuKien) || 0;
}

/** Phiếu này BẮT BUỘC lên lãnh đạo Sở duyệt không? Chỉ khi CauHinh BUOC_LANH_DAO = LUON.
 *  Với NGUONG: Chánh Văn phòng tự quyết, từ ngưỡng giá trị chỉ hiện cảnh báo (xem warnLeader_). */
function mustLeader_(p, cfg) { return cfg.BUOC_LANH_DAO === 'LUON'; }

/** Giá trị phiếu từ ngưỡng -> cảnh báo Chánh Văn phòng nên trình lãnh đạo Sở */
function warnLeader_(p, cfg) { return cfg.BUOC_LANH_DAO === 'NGUONG' && valueOf_(p) >= cfg.NGUONG_LANH_DAO; }

/** Chánh Văn phòng có được chọn "chuyển lãnh đạo Sở" khi chưa bắt buộc? */
function mayLeader_(cfg) { return cfg.BUOC_LANH_DAO !== 'KHONG'; }

/** Người này thuộc bộ phận đang xử lý phiếu (hoặc là chuyên viên Văn phòng)? */
function isHandler_(user, p) {
  if (can_(user, 'VANPHONG')) return true;
  return user.roles.indexOf('BOPHAN') >= 0 && !!user.boPhan && user.boPhan === p.boPhanXuLy;
}

/** Người này làm được việc "thực hiện" của phiếu không? (được giao, hoặc thuộc bộ phận xử lý) */
function isExecutor_(user, p) {
  if (p.nguoiThucHienEmail && user.email === p.nguoiThucHienEmail) return true;
  return isHandler_(user, p);
}

/**
 * DANH SÁCH NÚT người dùng được bấm trên phiếu ở trạng thái hiện tại.
 * Nút = 'edit' sửa/gửi | 'cancel' hủy | 'approve' duyệt/chuyển tiếp | 'return' trả lại | 'reject' từ chối |
 *       'transfer' chuyển bộ phận | 'assign' phân công | 'start' bắt đầu | 'complete' báo hoàn tất việc |
 *       'accept' nghiệm thu đạt | 'notpass' nghiệm thu chưa đạt
 * ✏️ MUỐN ĐỔI AI ĐƯỢC BẤM GÌ: sửa các khối if bên dưới.
 */
function actions_(user, p, cfg) {
  var a = [], st = p.trangThai, isOwner = p.nguoiTaoEmail === user.email;
  var notSelf = cfg.CHO_PHEP_TU_DUYET || !isOwner;          // không tự duyệt phiếu của chính mình
  // --- Người đề nghị
  if (isOwner) {
    if (st === 'NHAP' || st === 'TRA_LAI') a.push('edit');
    if (['NHAP', 'CHO_TP', 'CHO_VP', 'CHO_CVP', 'CHO_LD', 'TRA_LAI'].indexOf(st) >= 0) a.push('cancel');
    if (st === 'CHO_NGHIEM_THU') a.push('accept', 'notpass');
  }
  // --- Lãnh đạo phòng (đúng phòng)
  if (st === 'CHO_TP' && can_(user, 'TRUONGPHONG') && notSelf &&
      (isAdminReal_(user) || user.phong === p.phong)) {
    a.push('approve', 'return', 'reject');
  }
  // --- Bộ phận xử lý (kiểm tra, ghi phương án, chuyển duyệt; hoặc chuyển cho bộ phận khác)
  if (st === 'CHO_VP' && isHandler_(user, p) && notSelf) a.push('approve', 'return', 'reject', 'transfer');
  // --- Chánh Văn phòng (người kiểm tra không được tự duyệt tiếp ở bước này)
  if (st === 'CHO_CVP' && can_(user, 'CHANHVP') && notSelf) {
    a.push('approve', 'return', 'reject');
  }
  // --- Lãnh đạo Sở (Giám đốc hoặc Phó Giám đốc)
  if (st === 'CHO_LD' && can_(user, 'LANHDAO') && notSelf) a.push('approve', 'return', 'reject');
  // --- Thực hiện
  if (st === 'DA_DUYET' && isExecutor_(user, p)) a.push('start', 'complete');
  if (st === 'DANG_THUC_HIEN' && isExecutor_(user, p)) a.push('complete');
  if ((st === 'DA_DUYET' || st === 'DANG_THUC_HIEN') && isHandler_(user, p)) a.push('assign');
  // --- Chánh / Phó Chánh VP chỉnh lại "Hạn xử lý" sau khi đã phân công (khi phiếu chưa chờ nghiệm thu / chưa kết thúc)
  if (['CHO_LD', 'CHO_VP', 'DA_DUYET', 'DANG_THUC_HIEN'].indexOf(st) >= 0 && can_(user, 'CHANHVP')) a.push('deadline');
  return a;
}

/** Có việc cần người này xử lý ngay không? (dùng cho mục "Chờ tôi xử lý") */
function canAct_(acts) {
  return ['approve', 'edit', 'start', 'complete', 'accept'].some(function (x) { return acts.indexOf(x) >= 0; });
}

/* ============================================================================
 *  4. KIỂM TRA DỮ LIỆU NGƯỜI DÙNG NHẬP
 * ============================================================================ */

function inList_(list, v) { return list.indexOf(v) >= 0; }

/**
 * Kiểm tra phần chung của phiếu (loại đề nghị, nhóm tài sản, bộ phận, ngày cần, tệp…).
 * draft = true (lưu nháp): không báo lỗi thiếu, chỉ làm sạch dữ liệu.
 */
function cleanHeader_(d, catalog, user, privileged, draft) {
  var o = {}, errs = [];
  o.phong = str_(d.phong).slice(0, 200);
  if (!privileged || !o.phong) o.phong = user.phong;
  if (!o.phong) errs.push('Chưa xác định phòng/đơn vị.');
  else if (!inList_(catalog.PhongBan || [], o.phong)) errs.push('Phòng/đơn vị không có trong danh mục.');

  o.nhomTaiSan = str_(d.nhomTaiSan);
  if (!inList_(catalog.NhomTaiSan || [], o.nhomTaiSan)) { if (!draft) errs.push('Chọn nhóm tài sản.'); o.nhomTaiSan = ''; }

  o.loaiDeNghi = str_(d.loaiDeNghi);
  if (!inList_(catalog.LoaiDeNghi || [], o.loaiDeNghi)) { if (!draft) errs.push('Chọn loại đề nghị.'); o.loaiDeNghi = ''; }
  if (o.loaiDeNghi === CAP_PHAT.LOAI && o.nhomTaiSan !== CAP_PHAT.NHOM) {
    errs.push('Loại đề nghị "' + CAP_PHAT.LOAI + '" chỉ dùng cho nhóm tài sản "' + CAP_PHAT.NHOM + '".');
  }

  // Bộ phận xử lý: người lập được chọn; nếu không chọn thì lấy mặc định theo nhóm tài sản
  o.boPhanXuLy = '';                                         // người lập phiếu KHÔNG chọn; Chánh Văn phòng chọn khi duyệt

  o.mucUuTien = str_(d.mucUuTien) || (catalog.MucUuTien || [])[0] || '';
  o.ngayCan = d.ngayCan ? fmt_(parseDate_(d.ngayCan) || new Date(), 'yyyy-MM-dd') : '';
  o.tepDinhKem = cleanFiles_(d.tepDinhKem);
  return { o: o, errs: errs };
}

/** Làm sạch danh sách tệp đính kèm (JSON hoặc mảng): chỉ nhận đường dẫn https, tối đa 8 tệp. Trả về chuỗi JSON. */
function cleanFiles_(raw) {
  var files = raw;
  if (typeof raw === 'string') { try { files = JSON.parse(raw || '[]'); } catch (e) { files = []; } }
  files = (files || []).filter(function (f) { return f && /^https:\/\//.test(f.url || ''); })
    .slice(0, 8).map(function (f) { return { name: String(f.name || 'tệp').slice(0, 150), url: String(f.url) }; });
  return JSON.stringify(files);
}

/** Kiểm tra "Hạn xử lý" do Chánh/Phó Chánh VP nhập: bắt buộc, đúng ngày, không trước hôm nay. Trả về 'yyyy-MM-dd'. */
function cleanDeadline_(raw) {
  var s = str_(raw);
  if (!s) throw new Error('Nhập Hạn xử lý (ngày phải hoàn thành phiếu).');
  var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? parseDate_(s) : null;
  if (!d) throw new Error('Hạn xử lý không hợp lệ (cần dạng ngày/tháng/năm).');
  var out = fmt_(d, 'yyyy-MM-dd');
  if (daysLeft_(out) < 0) throw new Error('Hạn xử lý không được trước ngày hôm nay.');
  return out;
}

/** Kiểm tra từng dòng thiết bị. ✏️ Giới hạn độ dài/số dòng chỉnh ở các con số bên dưới. */
function cleanItems_(raw, catalog, draft) {
  var errs = [], items = [];
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { raw = []; } }
  raw = raw || [];
  if (!raw.length && !draft) errs.push('Thêm ít nhất 1 thiết bị.');
  if (raw.length > 30) errs.push('Tối đa 30 thiết bị trong một phiếu.');
  raw.slice(0, 30).forEach(function (d, i) {
    var tag = 'Thiết bị ' + (i + 1) + ': ';
    var it = {};
    function T(k, max) { return str_(d[k]).slice(0, max || 500); }
    it.tenThietBi = T('tenThietBi', 300);
    if (draft && !it.tenThietBi) return;                      // nháp: bỏ dòng trống
    it.loaiThietBi = T('loaiThietBi');
    if (!inList_(catalog.LoaiThietBi || [], it.loaiThietBi)) { if (!draft) errs.push(tag + 'chọn loại thiết bị.'); it.loaiThietBi = ''; }
    if (!it.tenThietBi) errs.push(tag + 'nhập tên thiết bị / dụng cụ.');
    it.cauHinh = T('cauHinh', 500);
    it.maTaiSan = '';                                         // đã bỏ trường này khỏi form; giữ cột trong sheet
    it.nguoiSuDung = T('nguoiSuDung', 200);
    it.soLuong = num_(d.soLuong);
    if (it.soLuong === '' || it.soLuong <= 0) { if (!draft) errs.push(tag + 'số lượng phải lớn hơn 0.'); else it.soLuong = 1; }
    it.donViTinh = T('donViTinh');
    if (it.donViTinh && !inList_(catalog.DonViTinh || [], it.donViTinh)) errs.push(tag + 'đơn vị tính không hợp lệ.');
    it.viTri = T('viTri', 300);
    it.hienTrang = T('hienTrang', 3000);
    if (!it.hienTrang && !draft) errs.push(tag + 'nhập tình trạng / lý do đề nghị.');
    it.giaTriDuKien = num_(d.giaTriDuKien);
    if (it.giaTriDuKien !== '' && it.giaTriDuKien < 0) errs.push(tag + 'giá trị dự kiến không được âm.');
    items.push(it);
  });
  return { items: items, errs: errs };
}

function validate_(d, catalog, user, privileged, draft) {
  var h = cleanHeader_(d, catalog, user, privileged, draft);
  var i = cleanItems_(d.items, catalog, draft);
  var errs = h.errs.concat(i.errs);
  if (errs.length) throw new Error(errs.slice(0, 8).join('\n'));
  return { o: h.o, items: i.items };
}

function isTrue_(v) { return v === true || v === 'true' || v === 1 || v === '1'; }

/* ============================================================================
 *  5. TẠO / SỬA / GỬI PHIẾU
 * ============================================================================ */

/**
 * Tạo phiếu mới. d.nhap = true -> chỉ lưu NHÁP (chưa vào luồng duyệt, chỉ chủ phiếu thấy).
 * LƯU Ý: mã phiếu được cấp ngay khi lưu lần đầu (kể cả nháp) để hai người lưu cùng lúc không trùng mã
 * (hàm gọi bên Api.gs đã khóa bằng LockService).
 */
function createPhieu_(user, d) {
  var catalog = readCatalog_(), cfg = readConfig_();
  var draft = isTrue_(d.nhap);
  var v = validate_(d, catalog, user, isOffice_(user) || isAdmin_(user), draft);
  var all = readAll_();
  var now = new Date();
  var p = {};
  PHIEU_FIELDS.forEach(function (f) { p[f.key] = ''; });
  Object.keys(v.o).forEach(function (k) { p[k] = v.o[k]; });
  p.ma = nextCode_(all);
  p.ngayTao = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
  p.nguoiTaoEmail = user.email;
  p.nguoiTaoTen = user.ten;
  p.chucVu = user.chucVu;
  applyTotals_(p, v.items);
  if (draft) p.trangThai = 'NHAP'; else startFlow_(p, user, now);
  appendPhieu_(p);
  appendItems_(p.ma, v.items);
  appendLog_(p.ma, user, draft ? 'Lưu nháp' : 'Gửi phiếu', '', p.trangThai, p.tomTat);
  if (!draft) notify_('submitted', p, cfg);
  return p.ma;
}

/**
 * Đưa phiếu vào luồng. Mỗi phòng có Trưởng phòng và Phó trưởng phòng (cùng vai TRUONGPHONG),
 * chỉ cần MỘT người duyệt. Lãnh đạo phòng tự lập phiếu:
 *  - còn lãnh đạo phòng khác trong phòng -> chờ người đó duyệt (không tự duyệt);
 *  - không còn ai khác -> bỏ qua bước lãnh đạo phòng.
 */
function startFlow_(p, user, now) {
  var isLead = user.roles.indexOf('TRUONGPHONG') >= 0 && user.phong === p.phong;
  var others = isLead ? usersWithRole_(readUsers_(), 'TRUONGPHONG', p.phong).filter(function (u) { return u.email !== user.email; }) : [];
  if (isLead && !others.length) {
    p.tpNguoi = user.ten; p.tpEmail = user.email;
    p.tpThoiGian = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
    p.tpYKien = 'Lãnh đạo phòng trực tiếp đề nghị.';
    p.trangThai = 'CHO_CVP';
  } else {
    p.trangThai = 'CHO_TP';
  }
}

/** Các ô phải xóa khi phiếu bị trả lại rồi gửi lại (để duyệt lại từ đầu) */
var CLEAR_ON_RESUBMIT = ['tpNguoi', 'tpEmail', 'tpThoiGian', 'tpYKien', 'vpNguoi', 'vpEmail', 'vpThoiGian', 'vpYKien',
  'cvpNguoi', 'cvpEmail', 'cvpThoiGian', 'cvpYKien', 'ldNguoi', 'ldEmail', 'ldThoiGian', 'ldYKien',
  'ngayBatDau', 'ngayHoanThanh', 'ghiChuHoanThanh', 'lyDo',
  'nguoiThucHien', 'nguoiThucHienEmail', 'ketQuaThucHien', 'ntThoiGian', 'ntYKien', 'hanXuLy', 'tepLanhDao'];

/**
 * Sửa phiếu NHÁP hoặc phiếu bị TRẢ LẠI rồi lưu nháp / gửi (giữ nguyên mã phiếu).
 * Chỉ người lập phiếu mới sửa được.
 */
function resubmitPhieu_(user, ma, d) {
  var catalog = readCatalog_(), cfg = readConfig_();
  var p = findPhieu_(ma);
  if (!p) throw new Error('Không tìm thấy phiếu ' + ma);
  if (p.nguoiTaoEmail !== user.email || (p.trangThai !== 'TRA_LAI' && p.trangThai !== 'NHAP')) {
    throw new Error('Chỉ người đề nghị được sửa phiếu đang ở trạng thái "Nháp" hoặc "Trả lại".');
  }
  var draft = isTrue_(d.nhap) && p.trangThai === 'NHAP';
  var v = validate_(d, catalog, user, isOffice_(user) || isAdmin_(user), draft);
  var from = p.trangThai;
  Object.keys(v.o).forEach(function (k) { p[k] = v.o[k]; });
  CLEAR_ON_RESUBMIT.forEach(function (k) { p[k] = ''; });
  applyTotals_(p, v.items);
  if (draft) p.trangThai = 'NHAP'; else startFlow_(p, user, new Date());
  saveItems_(ma, v.items);
  savePhieu_(p);
  appendLog_(ma, user, draft ? 'Lưu nháp' : (from === 'NHAP' ? 'Gửi phiếu' : 'Sửa và gửi lại'), from, p.trangThai, '');
  if (!draft) notify_('submitted', p, cfg);
  return p.ma;
}

/* ============================================================================
 *  6. XỬ LÝ MỘT THAO TÁC TRÊN PHIẾU (duyệt, trả lại, chuyển bộ phận, nghiệm thu…)
 * ============================================================================ */

/** Bước duyệt hiện tại -> tiền tố ô dữ liệu (tp, vp, cvp, ld) */
function stageOf_(status) {
  return { CHO_TP: 'tp', CHO_VP: 'vp', CHO_CVP: 'cvp', CHO_LD: 'ld' }[status] || '';
}

/** Ghi người xử lý, thời gian, ý kiến của một bước */
function setStage_(p, stage, user, now, ykien) {
  p[stage + 'Nguoi'] = user.ten;
  p[stage + 'Email'] = user.email;
  p[stage + 'ThoiGian'] = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
  p[stage + 'YKien'] = ykien || '';
}

/** Tên thao tác ghi vào nhật ký (✏️ sửa chữ tùy ý) */
var ACTION_LABEL = {
  approve: { CHO_TP: 'Lãnh đạo phòng duyệt', CHO_VP: 'Bộ phận xử lý xác nhận, chuyển thực hiện', CHO_CVP: 'Chánh Văn phòng duyệt, chọn người thực hiện', CHO_LD: 'Lãnh đạo Sở duyệt' },
  'return': 'Trả lại, yêu cầu bổ sung',
  reject: 'Từ chối',
  cancel: 'Hủy phiếu',
  transfer: 'Chuyển bộ phận xử lý',
  assign: 'Phân công người thực hiện',
  deadline: 'Điều chỉnh hạn xử lý',
  start: 'Bắt đầu thực hiện',
  complete: 'Báo hoàn tất, chờ nghiệm thu',
  accept: 'Nghiệm thu đạt',
  notpass: 'Nghiệm thu chưa đạt'
};

/** Kiểm tra email người thực hiện được chọn; trả về người dùng hoặc báo lỗi */
function pickExecutor_(email, p) {
  var u = findUser_(readUsers_(), email);
  if (!u) throw new Error('Không tìm thấy người thực hiện ' + email);
  var okRole = u.roles.indexOf('THUCHIEN') >= 0 || u.roles.indexOf('VANPHONG') >= 0 || u.roles.indexOf('BOPHAN') >= 0;
  var okBoPhan = !u.boPhan || u.boPhan === p.boPhanXuLy;
  if (!okRole || !okBoPhan) throw new Error('Người thực hiện phải thuộc bộ phận "' + p.boPhanXuLy + '".');
  return u;
}

/**
 * Thực hiện một thao tác. Luôn kiểm tra lại quyền ở đây (không tin vào nút bấm trên màn hình).
 * pl = dữ liệu đi kèm: ykien, items[], chuyenLanhDao, boPhan, nguoiThucHien, ketQua, ngayHoanThanh…
 */
function applyAction_(user, ma, action, pl) {
  pl = pl || {};
  var cfg = readConfig_(), catalog = readCatalog_();
  var p = findPhieu_(ma);
  if (!p) throw new Error('Không tìm thấy phiếu ' + ma);
  if (!sees_(user, p)) throw new Error('Bạn không có quyền với phiếu này.');
  if (actions_(user, p, cfg).indexOf(action) < 0) {
    throw new Error('Thao tác không hợp lệ với phiếu ở trạng thái "' + STATUS[p.trangThai].label + '" hoặc bạn không có quyền.');
  }
  var from = p.trangThai, stage = stageOf_(from), now = new Date();
  var ykien = str_(pl.ykien).slice(0, 2000);
  var label, event, items = null, note = '';

  if (action === 'approve') {
    label = ACTION_LABEL.approve[from];
    if (from === 'CHO_TP') {
      setStage_(p, 'tp', user, now, ykien);
      p.trangThai = 'CHO_CVP';
      event = 'forward';
    } else if (from === 'CHO_VP') {
      // Bộ phận xử lý: ghi phương án + giá trị thẩm định cho từng thiết bị, chọn người thực hiện (không bắt buộc)
      items = readItems_(ma);
      var inp = pl.items || [], errs = [];
      items.forEach(function (it, i) {
        var x = inp[i] || {}, pa = str_(x.phuongAn);
        if (!inList_(catalog.PhuongAn || [], pa)) errs.push('Thiết bị ' + (i + 1) + ': chọn phương án xử lý.');
        it.phuongAn = pa;
        it.nhaCungCap = str_(x.nhaCungCap).slice(0, 300);
        it.giaTriDuyet = num_(x.giaTriDuyet);
        if (it.giaTriDuyet !== '' && it.giaTriDuyet < 0) errs.push('Thiết bị ' + (i + 1) + ': giá trị thẩm định không được âm.');
      });
      if (errs.length) throw new Error(errs.join('\n'));
      // Chánh Văn phòng đã chọn người thực hiện từ trước; bộ phận xử lý có thể đổi, hoặc chọn nếu phiếu vừa chuyển bộ phận (chưa có người)
      if (str_(pl.nguoiThucHien)) {
        var ex = pickExecutor_(pl.nguoiThucHien, p);
        p.nguoiThucHien = ex.ten; p.nguoiThucHienEmail = ex.email;
      }
      if (!p.nguoiThucHienEmail) throw new Error('Chọn người thực hiện trước khi chuyển sang bước thực hiện.');
      setStage_(p, 'vp', user, now, ykien);
      applyTotals_(p, items);
      p.trangThai = 'DA_DUYET';
      event = 'approved';
    } else if (from === 'CHO_CVP') {
      // Chánh Văn phòng: BẮT BUỘC chọn người thực hiện; tự quyết định có trình lãnh đạo Sở hay không
      var bpSel = str_(pl.boPhan);
      if (!inList_(catalog.BoPhan || [], bpSel)) throw new Error('Chánh Văn phòng chọn bộ phận xử lý.');
      p.boPhanXuLy = bpSel;
      if (!str_(pl.nguoiThucHien)) throw new Error('Chọn người thực hiện trong bộ phận "' + bpSel + '".');
      var ex1 = pickExecutor_(pl.nguoiThucHien, p);
      p.nguoiThucHien = ex1.ten; p.nguoiThucHienEmail = ex1.email;
      p.hanXuLy = cleanDeadline_(pl.hanXuLy);
      note = (ykien ? ykien + ' — ' : '') + 'Hạn xử lý: ' + fmt_(parseDate_(p.hanXuLy), 'dd/MM/yyyy');
      setStage_(p, 'cvp', user, now, ykien);
      var forward = mustLeader_(p, cfg) || (mayLeader_(cfg) && isTrue_(pl.chuyenLanhDao));
      p.trangThai = forward ? 'CHO_LD' : 'CHO_VP';
      event = 'forward';
    } else {
      setStage_(p, 'ld', user, now, ykien);
      p.tepLanhDao = cleanFiles_(pl.tep);
      p.trangThai = 'CHO_VP';
      event = 'forward';
    }
  } else if (action === 'return' || action === 'reject') {
    if (!ykien) throw new Error('Vui lòng nhập lý do.');
    label = ACTION_LABEL[action];
    setStage_(p, stage, user, now, ykien);
    if (from === 'CHO_LD') p.tepLanhDao = cleanFiles_(pl.tep);
    p.lyDo = ykien;
    p.trangThai = action === 'return' ? 'TRA_LAI' : 'TU_CHOI';
    event = action === 'return' ? 'returned' : 'rejected';
  } else if (action === 'cancel') {
    label = ACTION_LABEL.cancel;
    p.lyDo = ykien || 'Người đề nghị hủy phiếu.';
    p.trangThai = 'HUY';
    event = 'cancelled';
  } else if (action === 'transfer') {
    // Chuyển sang bộ phận khác: bắt buộc ghi lý do; phiếu vẫn ở "Chờ bộ phận xử lý", ghi vào nhật ký
    var bp = str_(pl.boPhan);
    if (!inList_(catalog.BoPhan || [], bp)) throw new Error('Chọn bộ phận nhận phiếu.');
    if (bp === p.boPhanXuLy) throw new Error('Phiếu đang ở bộ phận này.');
    if (!ykien) throw new Error('Vui lòng nhập lý do chuyển bộ phận.');
    label = ACTION_LABEL.transfer;
    note = p.boPhanXuLy + ' → ' + bp + '. Lý do: ' + ykien;
    p.boPhanXuLy = bp;
    p.nguoiThucHien = ''; p.nguoiThucHienEmail = '';
    event = 'forward';
  } else if (action === 'assign') {
    var ex2 = pickExecutor_(pl.nguoiThucHien, p);
    label = ACTION_LABEL.assign;
    p.nguoiThucHien = ex2.ten; p.nguoiThucHienEmail = ex2.email;
    note = ex2.ten;
    event = 'assigned';
  } else if (action === 'deadline') {
    var nh = cleanDeadline_(pl.hanXuLy), oh = p.hanXuLy;
    if (nh === oh) throw new Error('Hạn xử lý không thay đổi.');
    if (!ykien) throw new Error('Vui lòng ghi lý do điều chỉnh hạn.');
    label = ACTION_LABEL.deadline;
    p.hanXuLy = nh;
    note = (oh ? fmt_(parseDate_(oh), 'dd/MM/yyyy') : 'chưa có') + ' → ' + fmt_(parseDate_(nh), 'dd/MM/yyyy') + '. Lý do: ' + ykien;
    event = 'deadline';
  } else if (action === 'start') {
    label = ACTION_LABEL.start;
    p.ngayBatDau = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
    p.trangThai = 'DANG_THUC_HIEN';
    event = 'started';
  } else if (action === 'complete') {
    // Người thực hiện cập nhật kết quả + chi phí thực tế; chuyển sang chờ người đề nghị nghiệm thu
    label = ACTION_LABEL.complete;
    items = readItems_(ma);
    var cin = pl.items || [], cerr = [];
    items.forEach(function (it, i) {
      var c = num_((cin[i] || {}).chiPhiThucTe);
      if (c !== '' && c < 0) cerr.push('Thiết bị ' + (i + 1) + ': chi phí không được âm.');
      it.chiPhiThucTe = c;
    });
    if (cerr.length) throw new Error(cerr.join('\n'));
    var kq = str_(pl.ketQua || pl.ghiChuHoanThanh).slice(0, 2000);
    if (!kq) throw new Error('Nhập kết quả thực hiện (đã sửa gì, mua gì, cấp phát gì).');
    applyTotals_(p, items);
    p.ketQuaThucHien = kq;
    if (!p.ngayBatDau) p.ngayBatDau = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
    p.trangThai = 'CHO_NGHIEM_THU';
    note = kq;
    event = 'toAccept';
  } else if (action === 'accept') {
    label = ACTION_LABEL.accept;
    p.ntThoiGian = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
    p.ntYKien = ykien;
    p.ngayHoanThanh = fmt_(parseDate_(pl.ngayHoanThanh) || now, 'yyyy-MM-dd');
    p.ghiChuHoanThanh = p.ketQuaThucHien;
    p.trangThai = 'HOAN_THANH';
    event = 'done';
  } else if (action === 'notpass') {
    if (!ykien) throw new Error('Vui lòng ghi lý do chưa đạt.');
    label = ACTION_LABEL.notpass;
    p.ntThoiGian = fmt_(now, 'yyyy-MM-dd HH:mm:ss');
    p.ntYKien = ykien;
    p.lyDo = ykien;
    p.trangThai = 'DANG_THUC_HIEN';
    event = 'notpass';
  } else {
    throw new Error('Thao tác không xác định.');
  }
  if (items) saveItems_(ma, items);
  savePhieu_(p);
  appendLog_(ma, user, label, from, p.trangThai, note || ykien);
  notify_(event, p, cfg);
  return p;
}

/* ============================================================================
 *  7. EMAIL THÔNG BÁO  (tắt mặc định; bật bằng CauHinh: GUI_EMAIL = TRUE)
 * ============================================================================ */

function appUrl_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

/** Gửi email theo sự kiện. Lỗi gửi email không làm hỏng thao tác chính. */
function notify_(event, p, cfg) {
  alertEvent_(event, p, cfg);   // email cảnh báo phiếu khẩn / giá trị lớn (Alerts.gs; độc lập với GUI_EMAIL, tự bắt lỗi)
  if (!cfg.GUI_EMAIL || event === 'deadline') return;     // chỉnh hạn xử lý: chỉ ghi nhật ký, không gửi email
  try {
    var users = readUsers_(), to = [], subject, lead;
    var creator = findUser_(users, p.nguoiTaoEmail);
    var name = p.ma + ' – ' + p.tomTat;
    function add(list) { list.forEach(function (u) { if (u.mail && to.indexOf(u.mail) < 0) to.push(u.mail); }); }   // chỉ gửi cho người có khai báo email thông báo
    function handlers() {
      return usersWithRole_(users, 'VANPHONG').concat(usersWithRole_(users, 'BOPHAN').filter(function (u) { return u.boPhan === p.boPhanXuLy; }));
    }
    if (event === 'submitted' || event === 'forward') {
      var who = [];
      if (p.trangThai === 'CHO_TP') who = usersWithRole_(users, 'TRUONGPHONG', p.phong);
      else if (p.trangThai === 'CHO_VP') who = handlers();
      else if (p.trangThai === 'CHO_CVP') who = usersWithRole_(users, 'CHANHVP');
      else if (p.trangThai === 'CHO_LD') who = usersWithRole_(users, 'LANHDAO');
      add(who.filter(function (u) { return u.email !== p.nguoiTaoEmail; }));
      subject = '[Cần xử lý] Phiếu đề nghị ' + name;
      lead = 'Có phiếu đề nghị đang chờ bạn xử lý (' + STATUS[p.trangThai].label + ').';
    } else if (event === 'approved') {
      if (creator) add([creator]);
      add(handlers());
      subject = '[Đã duyệt] Phiếu đề nghị ' + name;
      lead = 'Phiếu đề nghị đã được duyệt, bộ phận xử lý tổ chức thực hiện.';
    } else if (event === 'assigned') {
      var ex = findUser_(users, p.nguoiThucHienEmail);
      if (ex) add([ex]);
      subject = '[Được giao việc] Phiếu đề nghị ' + name;
      lead = 'Bạn được giao thực hiện phiếu đề nghị này.';
    } else if (event === 'toAccept') {
      if (creator) add([creator]);
      subject = '[Mời nghiệm thu] Phiếu đề nghị ' + name;
      lead = 'Việc đề nghị đã được thực hiện xong. Mời bạn kiểm tra và nghiệm thu trên ứng dụng.';
    } else if (event === 'notpass') {
      var ex3 = findUser_(users, p.nguoiThucHienEmail);
      if (ex3) add([ex3]);
      add(handlers());
      subject = '[Nghiệm thu chưa đạt] Phiếu đề nghị ' + name;
      lead = 'Người đề nghị báo chưa đạt. Lý do: ' + p.lyDo;
    } else {
      if (creator) add([creator]);
      var msg = { returned: 'bị trả lại, cần bổ sung', rejected: 'bị từ chối', cancelled: 'đã hủy',
        started: 'đang được thực hiện', done: 'đã hoàn thành' }[event];
      subject = '[Cập nhật] Phiếu đề nghị ' + name;
      lead = 'Phiếu đề nghị của bạn ' + (msg || 'có cập nhật') + '.' + (p.lyDo && (event === 'returned' || event === 'rejected') ? ' Lý do: ' + p.lyDo : '');
    }
    if (!to.length) return;
    var url = appUrl_();
    var html = '<p>' + esc_(lead) + '</p><p><b>' + esc_(name) + '</b><br>Phòng: ' + esc_(p.phong) +
      '<br>Người đề nghị: ' + esc_(p.nguoiTaoTen) + '<br>Trạng thái: ' + esc_(STATUS[p.trangThai].label) + '</p>' +
      (url ? '<p><a href="' + esc_(url) + '">Mở ứng dụng</a></p>' : '');
    MailApp.sendEmail({ to: to.join(','), subject: subject, htmlBody: html, name: cfg.TEN_CO_QUAN });
  } catch (e) {
    console.error('Lỗi gửi email: ' + e);
  }
}

/** Thoát ký tự đặc biệt khi đưa chữ vào HTML (chống chèn mã độc) */
function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
