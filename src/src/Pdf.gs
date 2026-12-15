/**
 * ============================================================================
 *  Pdf.gs  –  XUẤT PHIẾU RA FILE PDF (từ Google Docs)
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Khi người dùng bấm "Xuất PDF" trong chi tiết phiếu, hàm exportPdf_:
 *      1) tạo một tài liệu Google Docs tạm có đủ nội dung phiếu (tiêu đề theo loại đề nghị, các dòng thiết bị,
 *         tổng tiền bằng chữ, chữ ký), 2) đổi sang PDF, 3) lưu vào thư mục Drive "Tệp đính kèm", 4) xóa Docs tạm,
 *         5) ghi liên kết vào cột "Liên kết PDF phiếu" của phiếu.
 *    Ai xem được phiếu thì xuất được PDF của phiếu đó.
 *
 *  ✏️ MUỐN ĐỔI BỐ CỤC/CHỮ TRÊN PDF? Sửa hàm buildPdfDoc_ (mỗi dòng body.appendParagraph(...) là một đoạn chữ).
 *  Tiêu đề và mã biểu mẫu lấy từ sheet CauHinh (TIEU_DE_*, MA_BM_*), không cần sửa code.
 * ============================================================================
 */

/** Đọc số tiền thành chữ tiếng Việt: 1250000 -> "Một triệu hai trăm năm mươi nghìn đồng chẵn" */
function vnWords_(n) {
  n = Math.round(Number(n) || 0);
  if (n <= 0) return 'Không đồng';
  var d = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function three(x, full) {
    var tr = Math.floor(x / 100), ch = Math.floor(x % 100 / 10), dv = x % 10, s = [];
    if (tr > 0 || full) s.push(d[tr], 'trăm');
    if (ch > 1) {
      s.push(d[ch], 'mươi');
      s.push(dv === 1 ? 'mốt' : dv === 4 ? 'tư' : dv === 5 ? 'lăm' : dv > 0 ? d[dv] : '');
    } else if (ch === 1) {
      s.push('mười');
      s.push(dv === 5 ? 'lăm' : dv > 0 ? d[dv] : '');
    } else if (dv > 0) {
      if (tr > 0 || full) s.push('lẻ');
      s.push(d[dv]);
    }
    return s.filter(function (z) { return z; }).join(' ');
  }
  var units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'], groups = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  var out = [];
  for (var i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    out.push(three(groups[i], i < groups.length - 1) + (units[i] ? ' ' + units[i] : ''));
  }
  var s = out.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng chẵn';
}

/** Thư mục Drive chứa tệp đính kèm và PDF (tự tạo lần đầu, ghi nhớ trong thuộc tính FOLDER_ID) */
function attachFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folder, fid = props.getProperty('FOLDER_ID');
  try { folder = fid ? DriveApp.getFolderById(fid) : null; } catch (e) { folder = null; }
  if (!folder) {
    folder = DriveApp.createFolder('Tệp đính kèm – Đề nghị thiết bị');
    props.setProperty('FOLDER_ID', folder.getId());
  }
  return folder;
}

/** "2026-03-15 08:30:00" -> "ngày 15 tháng 03 năm 2026" */
function dayLine_(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? 'ngày ' + m[3] + ' tháng ' + m[2] + ' năm ' + m[1] : 'ngày ….. tháng ….. năm 20…';
}

function money_(n) { return n === '' || n === null || n === undefined ? '' : Number(n).toLocaleString('vi-VN'); }

/** Dựng nội dung phiếu trong tài liệu Docs (mỗi dòng appendParagraph là một đoạn chữ) */
function buildPdfDoc_(doc, p, items, cfg, tpl, signers) {
  var body = doc.getBody();
  var verb = String(p.loaiDeNghi || '').toLowerCase();
  var amount = p.tongDuyet !== '' ? p.tongDuyet : p.tongDuKien;
  body.appendParagraph('SỞ KHOA HỌC VÀ CÔNG NGHỆ                    CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM');
  body.appendParagraph('                                                                    Độc lập – Tự do – Hạnh phúc');
  body.appendParagraph(cfg.THANH_PHO + ', ' + dayLine_(p.ngayTao));
  body.appendParagraph(String(tpl.tieuDe || ('GIẤY ĐỀ NGHỊ ' + verb.toUpperCase())).toUpperCase());
  body.appendParagraph('Mã phiếu: ' + p.ma + '    Nhóm tài sản: ' + p.nhomTaiSan + '    Bộ phận xử lý: ' + p.boPhanXuLy);
  body.appendParagraph('Tên phòng ban: ' + p.phong);
  body.appendParagraph('Người đề nghị: ' + p.nguoiTaoTen + (p.chucVu ? ' – ' + p.chucVu : ''));
  body.appendParagraph('Yêu cầu kiểm tra, ' + verb + ' các thiết bị / dụng cụ sau:');
  var rows = [['STT', 'Tên thiết bị', 'Cấu hình', 'ĐVT', 'SL', 'Tình trạng / lý do', 'Phương án', 'Thành tiền (đ)']];
  items.forEach(function (i, k) {
    rows.push([String(k + 1), safeText_(i.tenThietBi), safeText_(i.cauHinh), i.donViTinh, String(i.soLuong), safeText_(i.hienTrang),
      [i.phuongAn, i.nhaCungCap].filter(function (z) { return z; }).join(' – '), money_(i.giaTriDuyet !== '' ? i.giaTriDuyet : i.giaTriDuKien)]);
  });
  body.appendTable(rows);
  body.appendParagraph('Với số tiền: ' + (amount === '' ? '………………' : money_(amount) + ' đồng'));
  body.appendParagraph('Bằng chữ: ' + (amount === '' ? '…………………………………' : vnWords_(amount) + '.'));
  if (p.vpYKien) body.appendParagraph('Ý kiến bộ phận xử lý: ' + p.vpYKien);
  if (p.ketQuaThucHien) body.appendParagraph('Kết quả thực hiện: ' + p.ketQuaThucHien);
  body.appendParagraph('');
  var sg = function (t, s) { return t + ': ' + (s && s.ten ? s.ten : '…………………') ; };
  body.appendTable([[sg('LÃNH ĐẠO PHÒNG', signers.tp), sg('NGƯỜI ĐỀ NGHỊ', { ten: p.nguoiTaoTen })],
    [sg('NGƯỜI KIỂM TRA', signers.vp), sg('CHÁNH VĂN PHÒNG', signers.cvp)],
    [sg('THỦ TRƯỞNG DUYỆT', signers.ld), '']]);
  body.appendParagraph((tpl.ma || '') + ' · Phiếu ' + p.ma);
}

/** Xuất PDF cho phiếu `ma`; trả về { url, name } */
function exportPdf_(user, ma) {
  var p = findPhieu_(ma);
  if (!p || !sees_(user, p)) throw new Error('Không tìm thấy phiếu hoặc bạn không có quyền xem.');
  var cfg = readConfig_(), items = readItems_(ma);
  var tpl = printTemplates_(cfg)[p.loaiDeNghi] || {};
  var signers = {};
  ['tp', 'vp', 'cvp', 'ld'].forEach(function (k) { signers[k] = { ten: p[k + 'Nguoi'] || '' }; });
  var doc = DocumentApp.create('Phiếu ' + ma);
  buildPdfDoc_(doc, p, items, cfg, tpl, signers);
  doc.saveAndClose();
  var tmp = DriveApp.getFileById(doc.getId());
  var blob = tmp.getAs('application/pdf');
  blob.setName(ma + '.pdf');
  var f = attachFolder_().createFile(blob);
  shareFile_(f);
  try { tmp.setTrashed(true); } catch (e2) { console.error('setTrashed: ' + e2); }
  p.linkPdf = f.getUrl();
  savePhieu_(p);
  appendLog_(ma, user, 'Xuất PDF', '', '', p.linkPdf);
  return { url: p.linkPdf, name: ma + '.pdf' };
}
