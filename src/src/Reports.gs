/**
 * ============================================================================
 *  Reports.gs  –  BÁO CÁO TỔNG HỢP (màn hình "Báo cáo")
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Lọc phiếu theo thời gian/phòng/loại…, gộp nhóm theo 1-3 chiều (tháng, phòng, loại thiết bị…),
 *    cho chọn cột tùy ý và xuất ra Google Sheet. Mỗi dòng báo cáo là MỘT THIẾT BỊ trong phiếu;
 *    cột "Số phiếu" được đếm KHÔNG TRÙNG (phiếu 3 thiết bị vẫn chỉ tính 1 phiếu).
 *    Báo cáo chỉ lấy phiếu trong phạm vi quyền của người xem (hàm sees_ trong Workflow.gs).
 *    Phiếu NHÁP không đưa vào báo cáo.
 *
 *  MUỐN THÊM MỘT CHIỀU TỔNG HỢP MỚI? Thêm một dòng vào DIMS (key là tên cột trong Config.gs).
 *  MUỐN THÊM MỘT CỘT BÁO CÁO MỚI? Chỉ cần thêm cột vào PHIEU_FIELDS / ITEM_FIELDS, báo cáo tự có.
 * ============================================================================
 */

/** Các chiều có thể gộp nhóm. key = tên trường; label = tên hiển thị (✏️ sửa label tùy ý) */
var DIMS = [
  { key: 'thang', label: 'Tháng' },
  { key: 'quy', label: 'Quý' },
  { key: 'nam', label: 'Năm' },
  { key: 'phong', label: 'Phòng / đơn vị' },
  { key: 'loaiThietBi', label: 'Loại thiết bị' },
  { key: 'loaiDeNghi', label: 'Loại đề nghị' },
  { key: 'nhomTaiSan', label: 'Nhóm tài sản' },
  { key: 'boPhanXuLy', label: 'Bộ phận xử lý' },
  { key: 'trangThai', label: 'Trạng thái' },
  { key: 'mucUuTien', label: 'Mức ưu tiên' },
  { key: 'phuongAn', label: 'Phương án xử lý' },
  { key: 'nguoiTaoTen', label: 'Người đề nghị' }
];

/** Mốc ngày dùng để lọc "từ ngày – đến ngày" */
var BASES = {
  ngayTao: 'Ngày tạo phiếu',
  ngayCan: 'Ngày cần hoàn thành',
  ngayHoanThanh: 'Ngày hoàn thành'
};

/** Tìm định nghĩa cột theo tên trường */
function fieldByKey_(k) {
  for (var i = 0; i < ALL_FIELDS.length; i++) if (ALL_FIELDS[i].key === k) return ALL_FIELDS[i];
  return null;
}

/** Lấy phần ngày (yyyy-MM-dd) của mốc thời gian */
function baseDate_(r, basis) { return str_(r[basis]).slice(0, 10); }

/** Giá trị nhóm của một dòng theo chiều `dim` (vd chiều 'thang' -> '2026-03') */
function dimValue_(r, dim, basis) {
  var d = baseDate_(r, basis);
  switch (dim) {
    case 'thang': return d ? d.slice(0, 7) : '(chưa có)';
    case 'nam': return d ? d.slice(0, 4) : '(chưa có)';
    case 'quy': return d ? d.slice(0, 4) + '-Q' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1) : '(chưa có)';
    case 'trangThai': return STATUS[r.trangThai] ? STATUS[r.trangThai].label : r.trangThai;
    default: return str_(r[dim]) || '(chưa có)';
  }
}

/** Bộ lọc nhiều lựa chọn: không chọn gì = lấy tất cả */
function inFilter_(arr, v) { return !arr || !arr.length || arr.indexOf(v) >= 0; }

/** Trả về các dòng thiết bị (đã gộp thông tin phiếu) mà người dùng được xem và thỏa bộ lọc */
function filterRows_(user, params) {
  var basis = BASES[params.moc] ? params.moc : 'ngayTao';
  var from = str_(params.tuNgay), to = str_(params.denNgay), q = str_(params.q).toLowerCase();
  var itemsMap = readItemsMap_(), rows = [];
  readAll_().forEach(function (p) {
    if (!sees_(user, p) || p.trangThai === 'NHAP') return;           // quyền xem + bỏ phiếu nháp
    if (!inFilter_(params.boPhanXuLy, p.boPhanXuLy) || !inFilter_(params.nhomTaiSan, p.nhomTaiSan)) return;
    if (!inFilter_(params.phong, p.phong) || !inFilter_(params.loaiDeNghi, p.loaiDeNghi) ||
        !inFilter_(params.trangThai, p.trangThai) || !inFilter_(params.mucUuTien, p.mucUuTien)) return;
    if (from || to) {
      var d = baseDate_(p, basis);
      if (!d || (from && d < from) || (to && d > to)) return;
    }
    (itemsMap[p.ma] || []).forEach(function (it) {
      if (!inFilter_(params.loaiThietBi, it.loaiThietBi)) return;
      var r = {};
      Object.keys(p).forEach(function (k) { r[k] = p[k]; });
      Object.keys(it).forEach(function (k) { r[k] = it[k]; });
      if (q) {
        var hay = (r.ma + ' ' + r.tenThietBi + ' ' + r.nguoiTaoTen + ' ' + r.hienTrang + ' ' + r.nguoiSuDung + ' ' + r.cauHinh).toLowerCase();
        if (hay.indexOf(q) < 0) return;
      }
      rows.push(r);
    });
  });
  rows.sort(function (a, b) {
    var x = baseDate_(a, basis), y = baseDate_(b, basis);
    if (x !== y) return x < y ? 1 : -1;
    if (a.ma !== b.ma) return a.ma < b.ma ? 1 : -1;
    return (a.stt || 0) - (b.stt || 0);
  });
  return { rows: rows, basis: basis };
}

/** Giá trị hiển thị của một ô (trạng thái -> nhãn; tệp đính kèm -> tên + liên kết) */
function displayValue_(r, f) {
  var v = r[f.key];
  if (f.type === 'status') return STATUS[v] ? STATUS[v].label : v;
  if (f.type === 'json') {
    try {
      return JSON.parse(v || '[]').map(function (x) { return x.name + ' (' + x.url + ')'; }).join('\n');
    } catch (e) { return ''; }
  }
  return v === undefined || v === null ? '' : v;
}

/** Bộ cộng dồn số liệu cho một nhóm (dùng map để đếm phiếu không trùng) */
function newAgg_() {
  return { phieu: {}, hoanThanh: {}, tuChoi: {}, choXuLy: {}, soDong: 0, soLuong: 0, duKien: 0, duyet: 0, thucTe: 0 };
}

/** Cộng một dòng thiết bị vào nhóm */
function addAgg_(g, r) {
  g.phieu[r.ma] = 1;
  g.soDong++;
  g.soLuong += Number(r.soLuong) || 0;
  g.duKien += Number(r.giaTriDuKien) || 0;
  g.duyet += Number(r.giaTriDuyet) || 0;
  g.thucTe += Number(r.chiPhiThucTe) || 0;
  if (r.trangThai === 'HOAN_THANH') g.hoanThanh[r.ma] = 1;
  if (r.trangThai === 'TU_CHOI') g.tuChoi[r.ma] = 1;
  if (WAITING_STATUS.indexOf(r.trangThai) >= 0) g.choXuLy[r.ma] = 1;
}

/** Đổi bộ cộng dồn thành số liệu hiển thị */
function aggOut_(g) {
  return {
    soPhieu: Object.keys(g.phieu).length, soDong: g.soDong, soLuong: g.soLuong, duKien: g.duKien,
    duyet: g.duyet, thucTe: g.thucTe, hoanThanh: Object.keys(g.hoanThanh).length,
    tuChoi: Object.keys(g.tuChoi).length, choXuLy: Object.keys(g.choXuLy).length
  };
}

/** Gộp các dòng theo các chiều đã chọn, sắp xếp (theo thời gian hoặc theo số phiếu giảm dần) */
function groupRows_(rows, dims, basis) {
  var map = {}, order = [];
  rows.forEach(function (r) {
    var keys = dims.map(function (d) { return dimValue_(r, d, basis); });
    var id = keys.join('\u0001');
    if (!map[id]) { map[id] = { keys: keys, agg: newAgg_() }; order.push(id); }
    addAgg_(map[id].agg, r);
  });
  var list = order.map(function (id) {
    var o = aggOut_(map[id].agg);
    o.keys = map[id].keys;
    return o;
  });
  var timeFirst = dims.length && ['thang', 'quy', 'nam'].indexOf(dims[0]) >= 0;
  list.sort(function (a, b) {
    if (timeFirst) return a.keys.join('|') < b.keys.join('|') ? -1 : 1;
    return b.soPhieu - a.soPhieu || (a.keys.join('|') < b.keys.join('|') ? -1 : 1);
  });
  return list;
}

/** Làm sạch tham số báo cáo từ trình duyệt: chỉ nhận chiều/cột hợp lệ, cắt độ dài (chống dữ liệu lạ) */
function sanitizeParams_(params) {
  params = params || {};
  var dims = (params.groupBy || []).filter(function (k) {
    return DIMS.some(function (d) { return d.key === k; });
  }).slice(0, 3);
  var cols = (params.columns || []).filter(function (k) { return !!fieldByKey_(k); });
  if (!cols.length) cols = ALL_FIELDS.filter(function (f) { return f.rep; }).map(function (f) { return f.key; });
  return {
    moc: BASES[params.moc] ? params.moc : 'ngayTao',
    tuNgay: /^\d{4}-\d{2}-\d{2}$/.test(params.tuNgay || '') ? params.tuNgay : '',
    denNgay: /^\d{4}-\d{2}-\d{2}$/.test(params.denNgay || '') ? params.denNgay : '',
    phong: params.phong || [], loaiThietBi: params.loaiThietBi || [], loaiDeNghi: params.loaiDeNghi || [],
    trangThai: params.trangThai || [], mucUuTien: params.mucUuTien || [],
    boPhanXuLy: params.boPhanXuLy || [], nhomTaiSan: params.nhomTaiSan || [],
    q: str_(params.q).slice(0, 100),
    groupBy: dims.length ? dims : ['thang'],
    columns: cols
  };
}

/** Chạy báo cáo: trả về các dòng chi tiết, bảng tổng hợp và số liệu tổng */
function runReport_(user, rawParams) {
  var params = sanitizeParams_(rawParams);
  var f = filterRows_(user, params);
  var cols = params.columns.map(fieldByKey_);
  var groups = groupRows_(f.rows, params.groupBy, f.basis);
  var total = newAgg_();
  f.rows.forEach(function (r) { addAgg_(total, r); });
  var truncated = f.rows.length > 5000;
  var rows = f.rows.slice(0, 5000).map(function (r) {
    return cols.map(function (c) { return displayValue_(r, c); });
  });
  return {
    params: params,
    columns: cols.map(function (c) { return { key: c.key, label: c.label, type: c.type }; }),
    rows: rows,
    truncated: truncated,
    kpi: aggOut_(total),
    dims: params.groupBy.map(function (k) { return DIMS.filter(function (d) { return d.key === k; })[0]; }),
    groups: groups
  };
}

/** Xuất báo cáo ra Google Sheet mới; chia sẻ cho người yêu cầu (quyền xem) */
function exportReport_(user, rawParams) {
  var r = runReport_(user, rawParams);
  var stamp = fmt_(new Date(), 'yyyy-MM-dd HHmm');
  var book = SpreadsheetApp.create('Báo cáo đề nghị thiết bị ' + stamp);
  // Chống "công thức độc hại": ô chữ bắt đầu bằng = + - @ hoặc tab được thêm dấu ' phía trước
  function safe(v) { return safeText_(v); }

  // Sheet 1: Tổng hợp
  var s1 = book.getActiveSheet();
  s1.setName('Tổng hợp');
  var head = r.dims.map(function (d) { return d.label; })
    .concat(['Số phiếu', 'Số dòng thiết bị', 'Tổng số lượng', 'Giá trị dự kiến', 'Giá trị thẩm định', 'Chi phí thực tế', 'Phiếu hoàn thành', 'Phiếu bị từ chối']);
  var data = [head];
  r.groups.forEach(function (g) {
    data.push(g.keys.map(safe).concat([g.soPhieu, g.soDong, g.soLuong, g.duKien, g.duyet, g.thucTe, g.hoanThanh, g.tuChoi]));
  });
  var k = r.kpi;
  data.push(['TỔNG CỘNG'].concat(r.dims.slice(1).map(function () { return ''; }),
    [k.soPhieu, k.soDong, k.soLuong, k.duKien, k.duyet, k.thucTe, k.hoanThanh, k.tuChoi]));
  s1.getRange(1, 1, data.length, head.length).setValues(data);
  s1.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#0b5cab').setFontColor('#ffffff');
  s1.getRange(data.length, 1, 1, head.length).setFontWeight('bold').setBackground('#eef3fa');
  var nd = r.dims.length;
  if (data.length > 1) s1.getRange(2, nd + 2, data.length - 1, 6).setNumberFormat('#,##0');
  s1.setFrozenRows(1);
  s1.autoResizeColumns(1, head.length);

  // Sheet 2: Chi tiết (mỗi dòng một thiết bị)
  var s2 = book.insertSheet('Chi tiết');
  var h2 = r.columns.map(function (c) { return c.label; });
  var d2 = [h2];
  r.rows.forEach(function (row) {
    d2.push(row.map(function (v, i) {
      var t = r.columns[i].type;
      if (t === 'number') return v === '' ? '' : Number(v);
      return safe(v);
    }));
  });
  s2.getRange(1, 1, d2.length, h2.length).setValues(d2);
  s2.getRange(1, 1, 1, h2.length).setFontWeight('bold').setBackground('#0b5cab').setFontColor('#ffffff');
  r.columns.forEach(function (c, i) {
    if (c.type === 'number' && d2.length > 1) s2.getRange(2, i + 1, d2.length - 1, 1).setNumberFormat('#,##0');
    if (c.type === 'longtext' || c.key === 'tenThietBi') s2.setColumnWidth(i + 1, 280);
  });
  s2.setFrozenRows(1);
  if (d2.length > 1) {
    s2.getRange(1, 1, d2.length, h2.length).createFilter();
    s2.getRange(2, 1, d2.length - 1, h2.length).setVerticalAlignment('top');
  }

  // Sheet 3: Bộ lọc
  var s3 = book.insertSheet('Bộ lọc');
  var p = r.params;
  var info = [
    ['Báo cáo xuất lúc', fmt_(new Date(), 'dd/MM/yyyy HH:mm')],
    ['Người xuất', user.ten + ' (' + user.email + ')'],
    ['Đơn vị thống kê', 'Mỗi dòng chi tiết là một thiết bị trong phiếu'],
    ['Mốc thời gian', BASES[p.moc]],
    ['Từ ngày', p.tuNgay || '(không giới hạn)'],
    ['Đến ngày', p.denNgay || '(không giới hạn)'],
    ['Phòng / đơn vị', p.phong.join(', ') || 'Tất cả'],
    ['Loại thiết bị', p.loaiThietBi.join(', ') || 'Tất cả'],
    ['Loại đề nghị', p.loaiDeNghi.join(', ') || 'Tất cả'],
    ['Trạng thái', p.trangThai.map(function (x) { return STATUS[x] ? STATUS[x].label : x; }).join(', ') || 'Tất cả'],
    ['Tổng hợp theo', r.dims.map(function (d) { return d.label; }).join(' > ')],
    ['Số phiếu / số dòng thiết bị', k.soPhieu + ' / ' + k.soDong]
  ];
  s3.getRange(1, 1, info.length, 2).setValues(info.map(function (x) { return [x[0], safe(x[1])]; }));
  s3.getRange(1, 1, info.length, 1).setFontWeight('bold');
  s3.autoResizeColumns(1, 2);

  var file = DriveApp.getFileById(book.getId());
  shareFile_(file);
  return { url: book.getUrl(), name: book.getName() };
}
