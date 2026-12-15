/**
 * ============================================================================
 *  Api.gs  –  CỬA GIAO TIẾP GIỮA MÀN HÌNH (trình duyệt) VÀ MÁY CHỦ
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    - doGet: hàm chạy khi ai đó mở đường dẫn ứng dụng; trả về trang web (Index.html).
 *    - Các hàm bắt đầu bằng api_: là những hàm DUY NHẤT màn hình (Js.html) được phép gọi.
 *      Mỗi hàm: (1) xác định người đang đăng nhập, (2) kiểm tra quyền (trong Workflow.gs / các tệp khác),
 *      (3) làm việc, (4) trả kết quả dạng { ok: true, data } hoặc { ok: false, error: 'lý do' }.
 *    - Các thao tác GHI dữ liệu đều đi qua withLock_ (khóa) để hai người bấm cùng lúc không làm hỏng dữ liệu
 *      hoặc cấp trùng mã phiếu.
 *
 *  KHI NÀO PHẢI SỬA TỆP NÀY?
 *    Khi thêm một chức năng mới mà màn hình cần gọi: viết hàm api_… mới theo mẫu các hàm có sẵn
 *    (nhớ gọi currentUser_ để lấy người dùng và kiểm tra quyền).
 * ============================================================================
 */

/** Chạy khi mở đường dẫn ứng dụng: trả về trang web */
function doGet() {
  var t = HtmlService.createTemplateFromFile('Index');
  t.appName = APP.NAME;
  var out = t.evaluate()
    .setTitle(APP.NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  // Meta bổ sung cho điện thoại (màu thanh trình duyệt, "Thêm vào màn hình chính"); lỗi thì bỏ qua, không ảnh hưởng chạy
  try {
    out.addMetaTag('theme-color', '#0369D9')
      .addMetaTag('mobile-web-app-capable', 'yes')
      .addMetaTag('apple-mobile-web-app-capable', 'yes');
  } catch (e) { /* không sao */ }
  return out;
}

/** Nhúng nội dung một tệp HTML (Css, Js) vào trang chính */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/** Bọc một việc: thành công -> {ok:true,data}; lỗi -> {ok:false,error} (lỗi được ghi lại để quản trị xem trong "Thực thi") */
function safe_(fn) {
  try {
    return { ok: true, data: fn() };
  } catch (e) {
    console.error(e && e.stack ? e.stack : e);
    return { ok: false, error: e && e.message ? e.message : String(e), code: e && e.code || '', email: e && e.email || '' };
  }
}

/** Khóa: chỉ một người ghi dữ liệu tại một thời điểm (chờ tối đa 20 giây) */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Thông tin người dùng được phép gửi xuống trình duyệt */
function publicUser_(u) {
  return { email: u.email, ten: u.ten, chucVu: u.chucVu, phong: u.phong, roles: u.roles, actingAs: !!u.actingAs, boPhan: u.boPhan, phamVi: u.phamVi, active: u.active,
    mail: u.mail || '', daCoMK: !!u.hash, doiMK: !!u.doiMK, biKhoa: !!(u.khoaDen && u.khoaDen > Date.now()) };   // KHÔNG gửi mật khẩu (kể cả bản băm) xuống trình duyệt
}

/* ---------- Đăng nhập (xem Auth.gs) ---------- */

/** Đăng nhập bằng tên đăng nhập + mật khẩu. Thành công trả về { token, doiMK }. KHÔNG cần mã phiên. */
function api_login(username, password) {
  return safe_(function () { return loginDo_(username, password); });
}

/** Đăng xuất: hủy mã phiên */
function api_logout(ctx) {
  return safe_(function () { endSession_(str_(ctx).split('|')[0]); return true; });
}

/** Tự đổi mật khẩu (cũng dùng cho lần đổi bắt buộc sau khi nhận mật khẩu tạm). Trả về mã phiên mới. */
function api_changePw(ctx, oldPw, newPw) {
  return safe_(function () { return withLock_(function () { return changePwDo_(currentUser_(ctx, true), oldPw, newPw); }); });
}

/** Tiêu đề và mã biểu mẫu in theo loại đề nghị (lấy từ sheet CauHinh) */
function printTemplates_(cfg) {
  return {
    'Sửa chữa': { tieuDe: str_(cfg.TIEU_DE_SUA_CHUA), ma: str_(cfg.MA_BM_SUA_CHUA) },
    'Thay thế': { tieuDe: str_(cfg.TIEU_DE_THAY_THE), ma: str_(cfg.MA_BM_THAY_THE) },
    'Trang bị mới': { tieuDe: str_(cfg.TIEU_DE_TRANG_BI), ma: str_(cfg.MA_BM_TRANG_BI) },
    'Cấp phát': { tieuDe: str_(cfg.TIEU_DE_CAP_PHAT), ma: str_(cfg.MA_BM_CAP_PHAT) }
  };
}

/** Người này được dùng những mục nào (để màn hình chỉ hiện menu phù hợp; máy chủ vẫn kiểm tra lại mọi yêu cầu) */
function capabilities_(user) {
  var sc = phongScope_(user);
  return {
    thietBi: sc === null || sc.length > 0,
    quanTri: isAdminReal_(user),
    suaThietBi: isAdmin_(user) || user.roles.indexOf('VANPHONG') >= 0 || user.roles.indexOf('TRUONGPHONG') >= 0
  };
}

/** Dữ liệu khởi tạo màn hình: người dùng, danh mục, trạng thái, cấu hình hiển thị, lựa chọn giao diện đã lưu */
function api_init(ctx) {
  return safe_(function () {
    var user = currentUser_(ctx);
    var cfg = readConfig_();
    var real = user.actingAs ? user.realEmail : user.email;
    var out = {
      user: publicUser_(user),
      realEmail: real,
      isAdmin: !!user.realIsAdmin,
      caps: capabilities_(user),
      roleLabels: ROLES,
      catalog: readCatalog_(),
      statuses: STATUS,
      invStatus: INV_STATUS,
      kiemKe: KIEM_KE_RESULTS,
      capPhat: CAP_PHAT,
      prefs: readPrefs_(real),
      fields: ALL_FIELDS.filter(function (f) { return !f.hidden; }).map(function (f) { return { key: f.key, label: f.label, type: f.type, group: f.group, rep: f.rep ? 1 : 0 }; }),
      dims: DIMS,
      bases: BASES,
      config: {
        tenCoQuan: cfg.TEN_CO_QUAN, buocLanhDao: cfg.BUOC_LANH_DAO,
        nguongLanhDao: cfg.NGUONG_LANH_DAO, guiEmail: cfg.GUI_EMAIL, sapQuaHan: cfg.SO_NGAY_SAP_QUA_HAN,
        aiSan: aiReady_(cfg), aiLuotCon: (Number(cfg.AI_GIOI_HAN_NGAY) || 0) ? Math.max(0, Number(cfg.AI_GIOI_HAN_NGAY) - aiUsed_(user.actingAs ? user.realEmail : user.email)) : -1,
        thanhPho: cfg.THANH_PHO, mauIn: printTemplates_(cfg), logoUrl: /^https:\/\//.test(str_(cfg.LOGO_URL)) ? str_(cfg.LOGO_URL) : ''
      }
    };
    if (user.realIsAdmin) {
      out.users = readUsers_().map(publicUser_);
      out.sheetUrl = ss_().getUrl();
      out.appUrl = appUrl_();
      out.soThietBiHienCo = readInventory_('').length;
    }
    return out;
  });
}

/** Danh sách phiếu người dùng được xem (đã lọc theo quyền), mới nhất trước */
function api_list(ctx) {
  return safe_(function () {
    var user = currentUser_(ctx), cfg = readConfig_();
    return readAll_().filter(function (p) { return sees_(user, p); }).map(function (p) {
      var acts = actions_(user, p, cfg);
      return {
        ma: p.ma, ngayTao: p.ngayTao, nguoiTaoTen: p.nguoiTaoTen, nguoiTaoEmail: p.nguoiTaoEmail,
        phong: p.phong, loaiDeNghi: p.loaiDeNghi, nhomTaiSan: p.nhomTaiSan, boPhanXuLy: p.boPhanXuLy, nguoiThucHien: p.nguoiThucHien,
        tomTat: p.tomTat, soDong: p.soDong, tongSoLuong: p.tongSoLuong,
        tongDuKien: p.tongDuKien, tongDuyet: p.tongDuyet, mucUuTien: p.mucUuTien, ngayCan: p.ngayCan,
        hanXuLy: p.hanXuLy, han: dueOf_(p, cfg).han, hanNguon: dueOf_(p, cfg).nguon,
        trangThai: p.trangThai, capNhat: p.capNhat,
        canAct: canAct_(acts), own: p.nguoiTaoEmail === user.email
      };
    }).sort(function (a, b) { return a.ngayTao < b.ngayTao ? 1 : -1; });
  });
}

/** Chi tiết một phiếu: nội dung, thiết bị, người ký, nhật ký, các nút được phép bấm */
function api_get(ctx, ma) {
  return safe_(function () {
    var user = currentUser_(ctx), cfg = readConfig_();
    var p = findPhieu_(ma);
    if (!p || !sees_(user, p)) throw new Error('Không tìm thấy phiếu hoặc bạn không có quyền xem.');
    var acts = actions_(user, p, cfg);
    delete p._row;
    var files = [];
    try { files = JSON.parse(p.tepDinhKem || '[]'); } catch (e) { files = []; }
    p.tepDinhKem = files;
    var filesLd = [];
    try { filesLd = JSON.parse(p.tepLanhDao || '[]'); } catch (e) { filesLd = []; }
    p.tepLanhDao = filesLd;
    var due = dueOf_(p, cfg);
    p.han = due.han; p.hanNguon = due.nguon;
    var dir = readUsers_(), signers = {};
    ['tp', 'vp', 'cvp', 'ld'].forEach(function (k) {
      var u = findUser_(dir, p[k + 'Email']);
      signers[k] = { ten: p[k + 'Nguoi'] || '', chucVu: u ? u.chucVu : '' };
    });
    // Danh sách người có thể được giao thực hiện (cùng bộ phận xử lý của phiếu)
    var ds = dir.filter(function (u) {
      return u.active && (u.roles.indexOf('THUCHIEN') >= 0 || u.roles.indexOf('BOPHAN') >= 0 || u.roles.indexOf('VANPHONG') >= 0) &&
        (!p.boPhanXuLy || !u.boPhan || u.boPhan === p.boPhanXuLy);   // chưa chọn bộ phận (bước CVP): trả hết, màn hình lọc theo bộ phận được chọn
    }).map(function (u) { return { email: u.email, ten: u.ten, boPhan: u.boPhan }; });
    return {
      p: p, items: readItems_(ma), signers: signers, log: readLog_(ma), actions: acts,
      mustLeader: mustLeader_(p, cfg), mayLeader: mayLeader_(cfg), warnLeader: warnLeader_(p, cfg),
      nguoiThucHienDs: ds,
      cfg: { buoc: cfg.BUOC_LANH_DAO, nguong: cfg.NGUONG_LANH_DAO }
    };
  });
}

/** Tạo mới (ma rỗng) hoặc sửa & gửi lại (có ma). data.items là danh sách thiết bị; data.nhap=true là lưu nháp. */
function api_save(ctx, ma, data) {
  return safe_(function () {
    return withLock_(function () {
      var user = currentUser_(ctx);
      return ma ? resubmitPhieu_(user, ma, data || {}) : createPhieu_(user, data || {});
    });
  });
}

/** Thực hiện một thao tác trên phiếu (duyệt, trả lại, chuyển bộ phận, nghiệm thu…) – quyền kiểm tra trong applyAction_ */
function api_action(ctx, ma, action, payload) {
  return safe_(function () {
    return withLock_(function () {
      var user = currentUser_(ctx);
      applyAction_(user, ma, action, payload);
      return ma;
    });
  });
}

/** Thiết bị đang sử dụng của một phòng, để chọn khi lập phiếu */
function api_inventory(ctx, phong) {
  return safe_(function () {
    var user = currentUser_(ctx);
    var sc = phongScope_(user), p = str_(phong);
    // Người thường chỉ chọn thiết bị của phòng mình; người có phạm vi rộng chọn được phòng khác trong phạm vi
    if (!p || !(sc === null || sc.indexOf(p) >= 0)) p = user.phong;
    return readInventory_(p);
  });
}

/** Lưu lựa chọn giao diện của người dùng (vd kiểu biểu đồ). Giữ theo email người thật đăng nhập. */
function api_pref(ctx, key, value) {
  return safe_(function () {
    var user = currentUser_(ctx);
    key = str_(key).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60);
    if (!key) throw new Error('Khóa lựa chọn không hợp lệ.');
    return withLock_(function () { savePref_(user.actingAs ? user.realEmail : user.email, key, str_(value).slice(0, 200)); return true; });
  });
}

/** Số liệu cho màn hình Thống kê (chỉ trong phạm vi quyền của người xem) */
function api_stats(ctx, params) {
  return safe_(function () { return statsRun_(currentUser_(ctx), params); });
}

/** Xuất PDF phiếu từ Google Docs */
function api_pdf(ctx, ma) {
  return safe_(function () { return withLock_(function () { return exportPdf_(currentUser_(ctx), ma); }); });
}

/* ---------- Tệp đính kèm ---------- */

var UPLOAD_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'webp'];   // ✏️ các đuôi tệp được nhận

/** Tải tệp lên Drive (tối đa 25 MB). Chỉ nhận đuôi trong danh sách; chia sẻ xem theo cấu hình CHIA_SE_TEP. */
function api_upload(ctx, file) {
  return safe_(function () {
    currentUser_(ctx);
    var name = str_(file && file.name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
    var ext = (name.split('.').pop() || '').toLowerCase();
    if (UPLOAD_EXT.indexOf(ext) < 0) throw new Error('Chỉ nhận tệp: ' + UPLOAD_EXT.join(', '));
    var bytes = Utilities.base64Decode(file.data || '');
    if (bytes.length > 25 * 1024 * 1024) throw new Error('Tệp vượt quá 25 MB.');
    var folder = attachFolder_();
    var blob = Utilities.newBlob(bytes, file.mime || 'application/octet-stream', fmt_(new Date(), 'yyyyMMdd-HHmmss') + '_' + name);
    var f = folder.createFile(blob);
    shareFile_(f);
    return { name: name, url: f.getUrl() };
  });
}

/* ---------- Báo cáo ---------- */

function api_report(ctx, params) {
  return safe_(function () { return runReport_(currentUser_(ctx), params); });
}

function api_export(ctx, params) {
  return safe_(function () { return exportReport_(currentUser_(ctx), params); });
}

/* ---------- Màn hình "Thiết bị" (danh sách thiết bị đang sử dụng) ---------- */

/** Danh sách thiết bị trong phạm vi quyền. params: { phong, trangThai, q } */
function api_invList(ctx, params) {
  return safe_(function () { return invList_(currentUser_(ctx), params); });
}

/** Xóa mềm / khôi phục / ngừng dùng / dùng lại. action: delete | restore | stop | use */
function api_invAction(ctx, khoa, action) {
  return safe_(function () { return withLock_(function () { return invSetStatus_(currentUser_(ctx), khoa, action); }); });
}

function api_invKiemKe(ctx, khoa, ketQua, ghiChu) {
  return safe_(function () { return withLock_(function () { return invKiemKe_(currentUser_(ctx), khoa, ketQua, ghiChu); }); });
}

function api_invHistory(ctx, khoa) {
  return safe_(function () { return invHistory_(currentUser_(ctx), khoa); });
}

/** Nhập file – bước 1: xem trước (chưa ghi). rows = các dòng đọc từ CSV; mode = MERGE | REPLACE */
function api_invPreview(ctx, rows, mode) {
  return safe_(function () { return invImportPreview_(currentUser_(ctx), rows, mode); });
}

/** Nhập file – bước 2: áp dụng (cần token của bước 1; thay thế toàn bộ cần xacNhan = "XAC NHAN") */
function api_invApply(ctx, rows, mode, token, xacNhan) {
  return safe_(function () { return withLock_(function () { return invImportApply_(currentUser_(ctx), rows, mode, token, xacNhan); }); });
}

function api_invBackup(ctx) {
  return safe_(function () { return withLock_(function () { return invBackup_(currentUser_(ctx), 'Sao lưu thủ công'); }); });
}

function api_invBackups(ctx) {
  return safe_(function () { return invListBackups_(currentUser_(ctx)); });
}

function api_invRestore(ctx, name) {
  return safe_(function () { return withLock_(function () { return invRestoreBackup_(currentUser_(ctx), name); }); });
}

function api_invPurge(ctx) {
  return safe_(function () { return withLock_(function () { return invPurge_(currentUser_(ctx)); }); });
}

/* ---------- Màn hình "Quản trị" ---------- */

function api_adminUsers(ctx) {
  return safe_(function () { var u = currentUser_(ctx); needAdmin_(u); return readUsers_().map(publicUser_); });
}

function api_adminSaveUser(ctx, u) {
  return safe_(function () { return withLock_(function () { return adminSaveUser_(currentUser_(ctx), u); }); });
}

function api_adminImportUsers(ctx, rows, mode, apply) {
  return safe_(function () { return withLock_(function () { return adminImportUsers_(currentUser_(ctx), rows, mode, !!apply); }); });
}

function api_adminConfig(ctx) {
  return safe_(function () { return adminReadConfig_(currentUser_(ctx)); });
}

function api_adminSaveConfig(ctx, key, value) {
  return safe_(function () { return withLock_(function () { return adminSaveConfig_(currentUser_(ctx), key, value); }); });
}

function api_adminSaveCatalog(ctx, key, list) {
  return safe_(function () { return withLock_(function () { return adminSaveCatalog_(currentUser_(ctx), key, list); }); });
}

/* ---------- Trợ lý AI (xem Gemini.gs). AI chỉ gợi ý; không ghi dữ liệu phiếu ---------- */
function api_aiSoanPhieu(ctx, d) { return safe_(function () { return aiSoanPhieu_(currentUser_(ctx), d); }); }
function api_aiGoiYDuyet(ctx, ma) { return safe_(function () { return aiGoiYDuyet_(currentUser_(ctx), ma); }); }
function api_aiHoiDap(ctx, q) { return safe_(function () { return aiHoiDap_(currentUser_(ctx), q); }); }
function api_aiMapCot(ctx, headers, sample) { return safe_(function () { return aiMapCot_(currentUser_(ctx), headers, sample); }); }
function api_aiBaoCao(ctx, params) { return safe_(function () { return aiBaoCao_(currentUser_(ctx), params); }); }
function api_adminAiStatus(ctx) { return safe_(function () { return aiAdminStatus_(currentUser_(ctx)); }); }
function api_adminAiSaveKey(ctx, key) { return safe_(function () { return withLock_(function () { return aiSaveKey_(currentUser_(ctx), key); }); }); }
function api_adminAlertGet(ctx) { return safe_(function () { return alertAdminGet_(currentUser_(ctx)); }); }
function api_adminAlertSave(ctx, s) { return safe_(function () { return withLock_(function () { return alertAdminSave_(currentUser_(ctx), s); }); }); }
function api_adminAlertSchedule(ctx, on) { return safe_(function () { var u = currentUser_(ctx); needAdmin_(u); var r = alertSchedule_(!!on); adminLog_(u, on ? 'Cài lịch cảnh báo email' : 'Gỡ lịch cảnh báo email', ''); return r; }); }
function api_adminAlertPreview(ctx) { return safe_(function () { return alertAdminPreview_(currentUser_(ctx)); }); }
function api_adminAlertTest(ctx) { return safe_(function () { return alertAdminTest_(currentUser_(ctx)); }); }
function api_adminAlertSendNow(ctx) { return safe_(function () { return alertAdminSendNow_(currentUser_(ctx)); }); }
function api_adminAiTest(ctx) { return safe_(function () { return aiTest_(currentUser_(ctx)); }); }
