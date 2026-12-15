/**
 * ============================================================================
 *  Stats.gs  –  SỐ LIỆU CHO MÀN HÌNH "THỐNG KÊ" (DASHBOARD)
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Đếm phiếu để vẽ các ô số liệu và biểu đồ: theo trạng thái, loại đề nghị, nhóm tài sản, phòng,
 *    bộ phận xử lý, tháng; kèm bảng cảnh báo phiếu quá hạn / sắp quá hạn.
 *    CHỈ ĐẾM PHIẾU TRONG PHẠM VI QUYỀN CỦA NGƯỜI XEM (hàm sees_), phiếu nháp không tính.
 *    Việc VẼ biểu đồ nằm ở Js.html; tệp này chỉ trả con số.
 *
 *  ✏️ MUỐN ĐỔI CÁCH TÍNH "QUÁ HẠN"? Sửa hàm daysLeft_ và đoạn "cảnh báo" cuối hàm statsRun_.
 *     Số ngày coi là "sắp quá hạn" chỉnh trong sheet CauHinh (SO_NGAY_SAP_QUA_HAN).
 * ============================================================================
 */

/** Số ngày từ hôm nay đến ngày `s` (âm = đã qua). Chỉ tính theo ngày, bỏ giờ. */
function daysLeft_(s) {
  var d = parseDate_(s);
  if (!d) return null;
  var t0 = parseDate_(fmt_(new Date(), 'yyyy-MM-dd'));
  var d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((d0.getTime() - t0.getTime()) / 86400000);
}

/**
 * HẠN ĐỂ TÍNH QUÁ HẠN của một phiếu: "Hạn xử lý" do Chánh/Phó Chánh VP đặt.
 * Phiếu chưa có Hạn xử lý: nếu CauHinh QUA_HAN_DUNG_NGAY_CAN = TRUE thì tạm dùng "Ngày cần hoàn thành", ngược lại không tính quá hạn.
 * Trả về { han: 'yyyy-MM-dd' | '', nguon: 'hanXuLy' | 'ngayCan' | '' }.
 */
function dueOf_(p, cfg) {
  if (p.hanXuLy) return { han: p.hanXuLy, nguon: 'hanXuLy' };
  if (cfg.QUA_HAN_DUNG_NGAY_CAN && p.ngayCan) return { han: p.ngayCan, nguon: 'ngayCan' };
  return { han: '', nguon: '' };
}

/** Đếm theo một khóa: trả về [{ k: giá trị, n: số phiếu }] sắp giảm dần */
function countBy_(list, keyFn) {
  var m = {}, order = [];
  list.forEach(function (p) {
    var k = keyFn(p) || '(chưa có)';
    if (m[k] === undefined) { m[k] = 0; order.push(k); }
    m[k]++;
  });
  return order.map(function (k) { return { k: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; });
}

/**
 * params: { tuNgay, denNgay (theo ngày tạo phiếu), phong, boPhan }
 * Trả về các ô số liệu, các bảng đếm và danh sách cảnh báo.
 */
function statsRun_(user, params) {
  params = params || {};
  var cfg = readConfig_();
  var from = /^\d{4}-\d{2}-\d{2}$/.test(params.tuNgay || '') ? params.tuNgay : '';
  var to = /^\d{4}-\d{2}-\d{2}$/.test(params.denNgay || '') ? params.denNgay : '';
  var phong = str_(params.phong), boPhan = str_(params.boPhan);
  var list = readAll_().filter(function (p) {
    if (p.trangThai === 'NHAP' || !sees_(user, p)) return false;          // quyền xem + bỏ nháp
    if (phong && p.phong !== phong) return false;
    if (boPhan && p.boPhanXuLy !== boPhan) return false;
    var d = str_(p.ngayTao).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
  var tiles = { tong: list.length, choXuLy: 0, dangThucHien: 0, hoanThanh: 0, khongDat: 0, quaHan: 0, sapQuaHan: 0, giaTri: 0 };
  var warn = [];
  list.forEach(function (p) {
    if (WAITING_STATUS.indexOf(p.trangThai) >= 0) tiles.choXuLy++;
    if (['DA_DUYET', 'DANG_THUC_HIEN', 'CHO_NGHIEM_THU'].indexOf(p.trangThai) >= 0) tiles.dangThucHien++;
    if (p.trangThai === 'HOAN_THANH') tiles.hoanThanh++;
    if (p.trangThai === 'TU_CHOI' || p.trangThai === 'TRA_LAI') tiles.khongDat++;
    var gt = p.tongThucTe !== '' ? p.tongThucTe : (p.tongDuyet !== '' ? p.tongDuyet : p.tongDuKien);
    tiles.giaTri += Number(gt) || 0;
    // Cảnh báo: phiếu chưa kết thúc có "Hạn xử lý" (hoặc tạm là Ngày cần hoàn thành, xem dueOf_) đã qua hoặc sắp tới
    var due = dueOf_(p, cfg);
    if (CLOSED_STATUS.indexOf(p.trangThai) < 0 && due.han) {
      var left = daysLeft_(due.han);
      if (left !== null && left < 0) { tiles.quaHan++; warn.push({ ma: p.ma, tomTat: p.tomTat, phong: p.phong, han: due.han, nguon: due.nguon, trangThai: p.trangThai, loai: 'quaHan', soNgay: -left }); }
      else if (left !== null && left <= cfg.SO_NGAY_SAP_QUA_HAN) { tiles.sapQuaHan++; warn.push({ ma: p.ma, tomTat: p.tomTat, phong: p.phong, han: due.han, nguon: due.nguon, trangThai: p.trangThai, loai: 'sapQuaHan', soNgay: left }); }
    }
  });
  warn.sort(function (a, b) { return (a.loai === b.loai ? 0 : a.loai === 'quaHan' ? -1 : 1) || (a.loai === 'quaHan' ? b.soNgay - a.soNgay : a.soNgay - b.soNgay); });

  // Theo trạng thái: liệt kê đủ mọi trạng thái (kể cả 0) để biểu đồ ổn định
  var byTT = Object.keys(STATUS).filter(function (k) { return k !== 'NHAP'; }).map(function (k) {
    return { k: k, l: STATUS[k].label, tone: STATUS[k].tone, n: list.filter(function (p) { return p.trangThai === k; }).length };
  });
  var byThang = countBy_(list, function (p) { return str_(p.ngayTao).slice(0, 7); }).sort(function (a, b) { return a.k < b.k ? -1 : 1; });
  return {
    tiles: tiles,
    byTrangThai: byTT,
    byLoai: countBy_(list, function (p) { return p.loaiDeNghi; }),
    byNhom: countBy_(list, function (p) { return p.nhomTaiSan; }),
    byPhong: countBy_(list, function (p) { return p.phong; }),
    byBoPhan: countBy_(list, function (p) { return p.boPhanXuLy; }),
    byThang: byThang,
    canhBao: warn.slice(0, 15), soCanhBao: warn.length
  };
}
