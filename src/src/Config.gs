/**
 * ============================================================================
 *  Config.gs  –  "BẢNG CÀI ĐẶT" CỦA ỨNG DỤNG  (tệp dễ sửa nhất)
 * ============================================================================
 *  TỆP NÀY LÀM GÌ?
 *    Khai báo các thứ cố định: tên ứng dụng, tên các trang tính (sheet), danh sách vai trò,
 *    danh sách trạng thái của phiếu, các cột dữ liệu và danh mục mặc định.
 *    Không có thao tác phức tạp nào ở đây, chỉ là danh sách. Rất an toàn để sửa.
 *
 *  CÁCH ĐỌC CODE Ở ĐÂY (dành cho người chưa biết lập trình)
 *    - Dòng bắt đầu bằng // hoặc nằm giữa / * và * / là GHI CHÚ, máy bỏ qua, chỉ để người đọc.
 *    - 'Chữ trong dấu nháy' là nội dung hiển thị hoặc tên gọi. Sửa nội dung bên trong nháy là được,
 *      nhớ GIỮ NGUYÊN dấu nháy ở hai đầu và dấu phẩy ở cuối dòng.
 *    - Mỗi dòng trong một danh sách [ ... ] cách nhau bằng dấu phẩy; dòng cuối cùng không cần dấu phẩy.
 *
 *  NHỮNG VIỆC THƯỜNG GẶP (làm xong nhớ: Triển khai > Quản lý triển khai > Phiên bản mới)
 *    * Đổi tên ứng dụng ........................ sửa APP.NAME ngay bên dưới
 *    * Đổi nhãn/mầu trạng thái ................. sửa STATUS
 *    * Thêm một cột dữ liệu mới vào phiếu ........ thêm 1 dòng vào CUỐI PHIEU_FIELDS rồi chạy
 *                                                  menu "Quản lý phiếu > Khởi tạo hệ thống"
 *    * Đổi danh sách phòng, loại thiết bị ....... KHÔNG sửa ở đây, sửa trong sheet "DanhMuc"
 *    * Đổi ngưỡng 5 triệu, tiêu đề phiếu in ..... KHÔNG sửa ở đây, sửa trong sheet "CauHinh"
 *      (mục CATALOG_DEFAULTS và CONFIG_DEFAULTS ở cuối tệp chỉ là GIÁ TRỊ BAN ĐẦU khi cài lần đầu)
 * ============================================================================
 */

/* ----------------------------------------------------------------------------
 * TÊN ỨNG DỤNG
 * ---------------------------------------------------------------------------- */
var APP = {
  NAME: 'Quản lý đề nghị thiết bị, dụng cụ – Sở KH&CN',   // ✏️ tên hiển thị trên thẻ trình duyệt
  PREFIX: 'DN'                                              // ✏️ tiền tố mã phiếu: DN-2026-0001
};

/* ----------------------------------------------------------------------------
 * TÊN CÁC TRANG TÍNH (sheet) TRONG FILE GOOGLE SHEETS
 * Nếu đổi tên ở đây thì phải đổi tên sheet tương ứng bên Google Sheets (hoặc chạy lại Khởi tạo).
 * ---------------------------------------------------------------------------- */
var SHEETS = {
  PHIEU: 'Phieu',            // mỗi phiếu một dòng
  CHITIET: 'ChiTiet',        // mỗi thiết bị trong phiếu một dòng
  THIETBI: 'ThietBiHienCo',  // danh sách thiết bị đang sử dụng (nhập từ Bản ghi nhận bàn giao)
  NGUOIDUNG: 'NguoiDung',    // ai được dùng ứng dụng, vai trò gì, thuộc phòng/bộ phận nào
  DANHMUC: 'DanhMuc',        // danh sách phòng, loại thiết bị, nhóm tài sản, bộ phận…
  CAUHINH: 'CauHinh',        // ngưỡng duyệt, tiêu đề phiếu in, bật/tắt email…
  NHATKY: 'NhatKy',          // nhật ký mọi thao tác (chỉ ghi thêm, không sửa)
  TUYCHON: 'TuyChon'         // lựa chọn giao diện của từng người (kiểu biểu đồ…)
};

/* ----------------------------------------------------------------------------
 * VAI TRÒ (ghi vào cột "Vai trò" của sheet NguoiDung, viết HOA đúng như bên trái)
 * Một người có thể có nhiều vai, cách nhau dấu phẩy. Bên phải là tên hiển thị.
 * ---------------------------------------------------------------------------- */
var ROLES = {
  CANBO: 'Người đề nghị',          // mọi người dùng đều lập được phiếu của mình
  TRUONGPHONG: 'Lãnh đạo phòng',   // Trưởng phòng / Phó trưởng phòng: xác nhận phiếu của phòng mình
  VANPHONG: 'Văn phòng',           // chuyên viên Văn phòng: tiếp nhận, kiểm tra, xem phiếu theo phạm vi
  BOPHAN: 'Bộ phận xử lý',         // nhân sự CNTT / Hành chính quản trị…: xử lý phiếu của bộ phận mình
  THUCHIEN: 'Người thực hiện',     // chỉ làm việc được giao: sửa chữa, mua sắm, cấp phát
  CHANHVP: 'Chánh Văn phòng',      // duyệt sau khi bộ phận kiểm tra
  LANHDAO: 'Lãnh đạo Sở',          // Giám đốc, Phó Giám đốc: duyệt cuối (bắt buộc từ ngưỡng)
  ADMIN: 'Quản trị'                // quản lý người dùng, danh mục, cấu hình
};

/* ----------------------------------------------------------------------------
 * TRẠNG THÁI PHIẾU
 *   label = chữ hiển thị cho người dùng (sửa thoải mái)
 *   tone  = màu huy hiệu: amber (cam vàng, đang chờ) | blue (xanh dương) | sky (xanh da trời)
 *           green (xanh lá) | orange (cam) | red (đỏ) | gray (xám)
 * Mã bên trái (CHO_TP…) được dùng trong code và dữ liệu, KHÔNG đổi mã, chỉ đổi label.
 * ---------------------------------------------------------------------------- */
var STATUS = {
  NHAP:           { label: 'Nháp',                         tone: 'gray'   },
  CHO_TP:         { label: 'Chờ lãnh đạo phòng',           tone: 'amber'  },
  CHO_CVP:        { label: 'Chờ Chánh Văn phòng duyệt',    tone: 'amber'  },
  CHO_LD:         { label: 'Chờ lãnh đạo Sở duyệt',        tone: 'amber'  },
  CHO_VP:         { label: 'Chờ bộ phận xử lý',            tone: 'amber'  },   // sau Chánh Văn phòng / lãnh đạo Sở
  DA_DUYET:       { label: 'Đã duyệt – chờ thực hiện',     tone: 'blue'   },
  DANG_THUC_HIEN: { label: 'Đang thực hiện',               tone: 'sky'    },
  CHO_NGHIEM_THU: { label: 'Chờ nghiệm thu',               tone: 'sky'    },
  HOAN_THANH:     { label: 'Hoàn thành',                   tone: 'green'  },
  TRA_LAI:        { label: 'Trả lại – cần bổ sung',        tone: 'orange' },
  TU_CHOI:        { label: 'Từ chối',                      tone: 'red'    },
  HUY:            { label: 'Đã hủy',                       tone: 'gray'   }
};

/** Các trạng thái được coi là "đang chờ ai đó duyệt" (dùng cho thống kê) */
var WAITING_STATUS = ['CHO_TP', 'CHO_CVP', 'CHO_LD', 'CHO_VP'];

/** Các trạng thái đã kết thúc (không còn bị tính là quá hạn) */
var CLOSED_STATUS = ['HOAN_THANH', 'TU_CHOI', 'HUY'];

/* ----------------------------------------------------------------------------
 * CÁC CỘT CỦA SHEET "Phieu"  (mỗi phiếu một dòng)
 *   key   = tên dùng trong code (không dấu, không đổi)
 *   label = tiêu đề cột trong Google Sheet và tên cột trong báo cáo (sửa được)
 *   type  = text | longtext | number | date | datetime | enum | status | json
 *   source= (chỉ enum) tên cột danh mục trong sheet DanhMuc để chọn giá trị
 *   rep:1 = cột được chọn sẵn trong báo cáo
 *   group = nhóm cột, chỉ để chia nhóm khi chọn cột báo cáo
 * QUAN TRỌNG: thêm cột mới thì thêm vào CUỐI danh sách, đừng chen vào giữa.
 * ---------------------------------------------------------------------------- */
var PHIEU_FIELDS = [
  // --- Thông tin chung
  { key: 'ma',            label: 'Mã phiếu',                 type: 'text',     group: 'Thông tin phiếu', rep: 1 },
  { key: 'ngayTao',       label: 'Ngày tạo',                 type: 'datetime', group: 'Thông tin phiếu', rep: 1 },
  { key: 'nguoiTaoEmail', label: 'Email người đề nghị',      type: 'text',     group: 'Thông tin phiếu' },
  { key: 'nguoiTaoTen',   label: 'Người đề nghị',            type: 'text',     group: 'Thông tin phiếu', rep: 1 },
  { key: 'chucVu',        label: 'Chức vụ người đề nghị',    type: 'text',     group: 'Thông tin phiếu' },
  { key: 'phong',         label: 'Phòng / đơn vị',           type: 'enum',     group: 'Thông tin phiếu', source: 'PhongBan', rep: 1 },
  { key: 'trangThai',     label: 'Trạng thái',               type: 'status',   group: 'Thông tin phiếu', rep: 1 },
  { key: 'loaiDeNghi',    label: 'Loại đề nghị',             type: 'enum',     group: 'Thông tin phiếu', source: 'LoaiDeNghi', rep: 1 },
  { key: 'mucUuTien',     label: 'Mức ưu tiên',              type: 'enum',     group: 'Thông tin phiếu', source: 'MucUuTien' },
  { key: 'ngayCan',       label: 'Ngày cần hoàn thành',      type: 'date',     group: 'Thông tin phiếu' },
  { key: 'tepDinhKem',    label: 'Tệp đính kèm / báo giá',   type: 'json',     group: 'Thông tin phiếu' },
  { key: 'tomTat',        label: 'Tóm tắt thiết bị',         type: 'text',     group: 'Tổng hợp phiếu' },
  { key: 'soDong',        label: 'Số dòng thiết bị',         type: 'number',   group: 'Tổng hợp phiếu' },
  { key: 'tongSoLuong',   label: 'Tổng số lượng',            type: 'number',   group: 'Tổng hợp phiếu' },
  { key: 'tongDuKien',    label: 'Tổng giá trị dự kiến (đồng)',   type: 'number', group: 'Tổng hợp phiếu' },
  { key: 'tongDuyet',     label: 'Tổng giá trị thẩm định (đồng)', type: 'number', group: 'Tổng hợp phiếu' },
  { key: 'tongThucTe',    label: 'Tổng chi phí thực tế (đồng)',   type: 'number', group: 'Tổng hợp phiếu' },
  // --- Lãnh đạo phòng
  { key: 'tpNguoi',       label: 'Lãnh đạo phòng xử lý',     type: 'text',     group: 'Lãnh đạo phòng' },
  { key: 'tpEmail',       label: 'Email lãnh đạo phòng',     type: 'text',     group: 'Lãnh đạo phòng' },
  { key: 'tpThoiGian',    label: 'Thời gian LĐ phòng xử lý', type: 'datetime', group: 'Lãnh đạo phòng' },
  { key: 'tpYKien',       label: 'Ý kiến lãnh đạo phòng',    type: 'longtext', group: 'Lãnh đạo phòng' },
  // --- Bộ phận xử lý / Văn phòng kiểm tra (bước CHO_VP)
  { key: 'vpNguoi',       label: 'Người kiểm tra (bộ phận xử lý)', type: 'text', group: 'Bộ phận xử lý' },
  { key: 'vpEmail',       label: 'Email người kiểm tra',     type: 'text',     group: 'Bộ phận xử lý' },
  { key: 'vpThoiGian',    label: 'Thời gian kiểm tra',       type: 'datetime', group: 'Bộ phận xử lý' },
  { key: 'vpYKien',       label: 'Ý kiến kiểm tra',          type: 'longtext', group: 'Bộ phận xử lý' },
  // --- Chánh Văn phòng
  { key: 'cvpNguoi',      label: 'Chánh Văn phòng xử lý',    type: 'text',     group: 'Chánh Văn phòng' },
  { key: 'cvpEmail',      label: 'Email Chánh Văn phòng',    type: 'text',     group: 'Chánh Văn phòng' },
  { key: 'cvpThoiGian',   label: 'Thời gian CVP xử lý',      type: 'datetime', group: 'Chánh Văn phòng' },
  { key: 'cvpYKien',      label: 'Ý kiến Chánh Văn phòng',   type: 'longtext', group: 'Chánh Văn phòng' },
  // --- Lãnh đạo Sở
  { key: 'ldNguoi',       label: 'Lãnh đạo Sở xử lý',        type: 'text',     group: 'Lãnh đạo Sở' },
  { key: 'ldEmail',       label: 'Email lãnh đạo Sở',        type: 'text',     group: 'Lãnh đạo Sở' },
  { key: 'ldThoiGian',    label: 'Thời gian LĐ Sở xử lý',    type: 'datetime', group: 'Lãnh đạo Sở' },
  { key: 'ldYKien',       label: 'Ý kiến lãnh đạo Sở',       type: 'longtext', group: 'Lãnh đạo Sở' },
  // --- Thực hiện
  { key: 'ngayBatDau',    label: 'Bắt đầu thực hiện',        type: 'datetime', group: 'Thực hiện' },
  { key: 'ngayHoanThanh', label: 'Ngày hoàn thành',          type: 'date',     group: 'Thực hiện' },
  { key: 'ghiChuHoanThanh', label: 'Ghi chú hoàn thành',     type: 'longtext', group: 'Thực hiện' },
  // --- Khác
  { key: 'lyDo',          label: 'Lý do trả lại / từ chối / hủy', type: 'longtext', group: 'Khác' },
  { key: 'capNhat',       label: 'Cập nhật lần cuối',        type: 'datetime', group: 'Khác' },
  // --- Bổ sung theo "Mô tả yêu cầu" (luôn thêm ở cuối)
  { key: 'nhomTaiSan',    label: 'Nhóm tài sản',             type: 'enum',     group: 'Thông tin phiếu', source: 'NhomTaiSan', rep: 1 },
  { key: 'boPhanXuLy',    label: 'Bộ phận xử lý',            type: 'enum',     group: 'Bộ phận xử lý', source: 'BoPhan', rep: 1 },
  { key: 'nguoiThucHien', label: 'Người thực hiện',          type: 'text',     group: 'Thực hiện' },
  { key: 'nguoiThucHienEmail', label: 'Email người thực hiện', type: 'text',   group: 'Thực hiện' },
  { key: 'ketQuaThucHien', label: 'Kết quả thực hiện',       type: 'longtext', group: 'Thực hiện' },
  { key: 'ntThoiGian',    label: 'Thời gian nghiệm thu',     type: 'datetime', group: 'Thực hiện' },
  { key: 'ntYKien',       label: 'Ý kiến nghiệm thu',        type: 'longtext', group: 'Thực hiện' },
  { key: 'linkPdf',       label: 'Liên kết PDF phiếu',       type: 'text',     group: 'Khác' },
  // --- Bổ sung: hạn xử lý (do Chánh/Phó Chánh VP đặt) và tệp của Lãnh đạo Sở
  { key: 'hanXuLy',       label: 'Hạn xử lý',                type: 'date',     group: 'Chánh Văn phòng', rep: 1 },
  { key: 'tepLanhDao',    label: 'Tệp đính kèm của Lãnh đạo Sở', type: 'json', group: 'Lãnh đạo Sở' }
];

/* ----------------------------------------------------------------------------
 * CÁC CỘT CỦA SHEET "ChiTiet"  (mỗi thiết bị trong phiếu một dòng; cột A luôn là Mã phiếu)
 * ---------------------------------------------------------------------------- */
var ITEM_FIELDS = [
  { key: 'stt',           label: 'STT',                      type: 'number',   group: 'Thiết bị trong phiếu' },
  { key: 'loaiThietBi',   label: 'Loại thiết bị',            type: 'enum',     group: 'Thiết bị trong phiếu', source: 'LoaiThietBi', rep: 1 },
  { key: 'tenThietBi',    label: 'Tên thiết bị / dụng cụ',   type: 'text',     group: 'Thiết bị trong phiếu', rep: 1 },
  { key: 'cauHinh',       label: 'Cấu hình / thông số',      type: 'text',     group: 'Thiết bị trong phiếu' },
  { key: 'maTaiSan',      label: 'Mã tài sản (không dùng)',  type: 'text',     group: 'Thiết bị trong phiếu', hidden: 1 },
  { key: 'nguoiSuDung',   label: 'Người sử dụng thiết bị',   type: 'text',     group: 'Thiết bị trong phiếu' },
  { key: 'soLuong',       label: 'Số lượng',                 type: 'number',   group: 'Thiết bị trong phiếu', rep: 1 },
  { key: 'donViTinh',     label: 'Đơn vị tính',              type: 'enum',     group: 'Thiết bị trong phiếu', source: 'DonViTinh', rep: 1 },
  { key: 'viTri',         label: 'Vị trí / nơi sử dụng',     type: 'text',     group: 'Thiết bị trong phiếu' },
  { key: 'hienTrang',     label: 'Tình trạng / lý do đề nghị', type: 'longtext', group: 'Thiết bị trong phiếu', rep: 1 },
  { key: 'giaTriDuKien',  label: 'Giá trị dự kiến (đồng)',   type: 'number',   group: 'Thiết bị trong phiếu', rep: 1 },
  { key: 'phuongAn',      label: 'Phương án xử lý',          type: 'enum',     group: 'Bộ phận xử lý', source: 'PhuongAn' },
  { key: 'nhaCungCap',    label: 'Đơn vị thực hiện / nhà cung cấp', type: 'text', group: 'Bộ phận xử lý' },
  { key: 'giaTriDuyet',   label: 'Giá trị thẩm định (đồng)', type: 'number',   group: 'Bộ phận xử lý', rep: 1 },
  { key: 'chiPhiThucTe',  label: 'Chi phí thực tế (đồng)',   type: 'number',   group: 'Thực hiện' }
];

/** Trường dùng cho báo cáo = trường phiếu + trường từng dòng thiết bị (không cần sửa) */
var ALL_FIELDS = PHIEU_FIELDS.concat(ITEM_FIELDS);

/* ----------------------------------------------------------------------------
 * CÁC CỘT CỦA SHEET "ThietBiHienCo" (danh sách thiết bị đang sử dụng)
 * Chín cột đầu giữ nguyên thứ tự của tệp thiet-bi-hien-co.csv để nhập bằng File > Import.
 * ---------------------------------------------------------------------------- */
var INV_FIELDS = [
  { key: 'phong',        label: 'Phòng' },
  { key: 'nhom',         label: 'Nhóm' },
  { key: 'nguoiSuDung',  label: 'Người sử dụng' },
  { key: 'loaiThietBi',  label: 'Loại thiết bị' },
  { key: 'tenThietBi',   label: 'Tên thiết bị' },
  { key: 'cauHinh',      label: 'Cấu hình' },
  { key: 'soLuong',      label: 'Số lượng' },
  { key: 'tinhTrang',    label: 'Tình trạng' },
  { key: 'ghiChu',       label: 'Ghi chú' },
  { key: 'maTaiSan',     label: 'Mã tài sản (không dùng)' },
  { key: 'trangThai',    label: 'Trạng thái' },        // Đang dùng | Ngừng dùng | Đã xóa
  { key: 'ketQuaKiemKe', label: 'Kết quả kiểm kê' },
  { key: 'ngayKiemKe',   label: 'Ngày kiểm kê' },
  { key: 'capNhat',      label: 'Cập nhật' },
  { key: 'ngayXoa',      label: 'Ngày xóa' },
  { key: 'khoa',         label: 'Khóa đối chiếu' }     // máy tự sinh, đừng sửa tay
];

/** Ba trạng thái của một thiết bị đang sử dụng (✏️ chỉ đổi chữ khi thật cần) */
var INV_STATUS = { DANG_DUNG: 'Đang dùng', NGUNG_DUNG: 'Ngừng dùng', DA_XOA: 'Đã xóa' };

/** Các kết quả kiểm kê cho chọn (✏️ thêm bớt tùy ý) */
var KIEM_KE_RESULTS = ['Đủ, đúng hiện trạng', 'Sai hiện trạng', 'Không tìm thấy', 'Cần sửa chữa / thay thế'];

/* ----------------------------------------------------------------------------
 * DANH MỤC MẶC ĐỊNH (chỉ dùng lúc cài lần đầu; sau đó sửa trực tiếp trong sheet DanhMuc)
 * Mỗi mục bên dưới là một CỘT của sheet DanhMuc.
 * Lưu ý: cột NhomTaiSan và BoPhanMacDinh đi theo cặp, cùng một dòng:
 *        "Thiết bị CNTT" (dòng 1) -> bộ phận mặc định "CNTT" (dòng 1)…
 * ---------------------------------------------------------------------------- */
var CATALOG_DEFAULTS = {
  PhongBan: ['Ban Giám đốc', 'Văn phòng Sở', 'Phòng Kế hoạch - Tài chính', 'Phòng Kiểm tra – Pháp chế',
    'Phòng Quản lý Khoa học', 'Phòng Quản lý Công nghệ', 'Phòng Phát triển Khoa học Công nghệ',
    'Phòng Quản lý Sở hữu trí tuệ và Đổi mới sáng tạo', 'Phòng Chuyển đổi số',
    'Phòng Bưu chính - Viễn thông', 'Phòng Kinh tế số - Xã hội số'],
  LoaiDeNghi: ['Sửa chữa', 'Thay thế', 'Trang bị mới', 'Cấp phát'],   // "Cấp phát" chỉ dùng cho nhóm Văn phòng phẩm
  NhomTaiSan: ['Thiết bị CNTT', 'Thiết bị văn phòng', 'Công cụ, dụng cụ', 'Văn phòng phẩm'],
  BoPhanMacDinh: ['CNTT', 'Hành chính quản trị', 'Hành chính quản trị', 'Hành chính quản trị'],
  BoPhan: ['CNTT', 'Hành chính quản trị'],   // thêm "bộ phận khác" ở đây khi cần
  LoaiThietBi: ['Máy vi tính để bàn', 'Máy vi tính xách tay', 'Máy in', 'Máy scan', 'Máy photo',
    'Máy chiếu / màn hình trình chiếu', 'Thiết bị mạng', 'Điều hòa nhiệt độ',
    'Thiết bị điện, nước (máy bơm, quạt…)', 'Bàn ghế, tủ văn phòng', 'Thiết bị âm thanh, hội nghị',
    'Phương tiện đi lại', 'Dụng cụ, vật tư văn phòng', 'Thiết bị khác'],
  MucUuTien: ['Bình thường', 'Cần sớm', 'Khẩn cấp'],
  PhuongAn: ['Sửa chữa nội bộ', 'Thuê đơn vị sửa chữa', 'Mua sắm mới', 'Cấp từ kho / điều chuyển', 'Khác'],
  DonViTinh: ['Cái', 'Chiếc', 'Bộ', 'Máy', 'Hộp', 'Cuộn', 'Lần']
};

/** Nhóm tài sản duy nhất được phép dùng loại "Cấp phát" (✏️ đổi nếu Sở quy định khác) */
var CAP_PHAT = { LOAI: 'Cấp phát', NHOM: 'Văn phòng phẩm' };

/* ----------------------------------------------------------------------------
 * CẤU HÌNH MẶC ĐỊNH (sheet CauHinh: Khóa | Giá trị | Mô tả). Sau khi cài, SỬA TRONG SHEET.
 * ---------------------------------------------------------------------------- */
var CONFIG_DEFAULTS = [
  ['TEN_CO_QUAN', 'Sở Khoa học và Công nghệ', 'Tên cơ quan hiển thị trên ứng dụng và email'],
  ['BUOC_LANH_DAO', 'NGUONG', 'Bước lãnh đạo Sở: LUON = mọi phiếu đều lên lãnh đạo Sở | NGUONG = Chánh Văn phòng tự chọn có trình lãnh đạo Sở hay không, từ ngưỡng giá trị thì hiện cảnh báo | KHONG = Chánh Văn phòng duyệt là xong'],
  ['NGUONG_LANH_DAO', 5000000, 'Ngưỡng tổng giá trị phiếu (đồng): từ mức này trở lên hiện cảnh báo "nên trình lãnh đạo Sở" cho Chánh Văn phòng (khi BUOC_LANH_DAO = NGUONG)'],
  ['MAT_KHAU_MAC_DINH', '1234@Abcd', 'Mật khẩu tạm đặt cho tài khoản MỚI khi nhập danh sách người dùng từ CSV (người dùng phải đổi ở lần đăng nhập đầu). Nên đổi giá trị này sau khi nhập xong.'],
  ['CHO_PHEP_TU_DUYET', 'FALSE', 'TRUE = cho phép tự duyệt phiếu do mình lập hoặc người kiểm tra tự duyệt ở bước Chánh Văn phòng (không khuyến nghị)'],
  ['THANH_PHO', 'Thành phố Hồ Chí Minh', 'Địa danh in trên phiếu ("…, ngày … tháng … năm …")'],
  ['TIEU_DE_SUA_CHUA', 'GIẤY YÊU CẦU SỬA CHỮA THIẾT BỊ', 'Tiêu đề phiếu in khi loại đề nghị = Sửa chữa'],
  ['MA_BM_SUA_CHUA', 'BM-BTSC-SKHCN-01', 'Mã biểu mẫu in ở chân phiếu - Sửa chữa'],
  ['TIEU_DE_THAY_THE', 'GIẤY YÊU CẦU THAY THẾ THIẾT BỊ', 'Tiêu đề phiếu in khi loại đề nghị = Thay thế'],
  ['MA_BM_THAY_THE', 'BM-BTSC-SKHCN-01', 'Mã biểu mẫu in - Thay thế (cập nhật khi có mẫu mới)'],
  ['TIEU_DE_TRANG_BI', 'GIẤY YÊU CẦU TRANG BỊ MỚI THIẾT BỊ', 'Tiêu đề phiếu in khi loại đề nghị = Trang bị mới'],
  ['MA_BM_TRANG_BI', 'BM-BTSC-SKHCN-01', 'Mã biểu mẫu in - Trang bị mới (cập nhật khi có mẫu mới)'],
  ['TIEU_DE_CAP_PHAT', 'GIẤY ĐỀ NGHỊ CẤP PHÁT VĂN PHÒNG PHẨM', 'Tiêu đề phiếu in khi loại đề nghị = Cấp phát'],
  ['MA_BM_CAP_PHAT', 'BM-BTSC-SKHCN-02', 'Mã biểu mẫu in - Cấp phát (mã tạm, cập nhật khi có mẫu thật)'],
  ['AI_BAT', 'FALSE', 'TRUE = bật Trợ lý AI (Google Gemini). Cần cài khóa API tại Quản trị › Trợ lý AI. AI chỉ gợi ý, không tự duyệt / tự ghi dữ liệu.'],
  ['AI_MODEL', 'gemini-flash-latest', 'Tên model Gemini dùng cho Trợ lý AI. Nếu báo "không tìm thấy model", dùng nút "Kiểm tra kết nối" ở Quản trị › Trợ lý AI để xem model nào dùng được.'],
  ['AI_GIOI_HAN_NGAY', 30, 'Số lượt hỏi AI tối đa của mỗi người mỗi ngày (0 = không giới hạn). Để kiểm soát chi phí API.'],
  ['GUI_EMAIL', 'FALSE', 'TRUE = gửi email thông báo khi có phiếu cần xử lý / có kết quả (bật sau khi nhập email thật)'],
  ['CANH_BAO_BAT', 'FALSE', 'TRUE = bật EMAIL CẢNH BÁO gửi bộ phận quản trị (độc lập với GUI_EMAIL). Cấu hình chi tiết tại Quản trị › Cảnh báo email'],
  ['CANH_BAO_GIO', 7, 'Giờ gửi bản tổng hợp cảnh báo mỗi sáng (0 đến 23). Google chạy trong vòng 1 giờ quanh mốc này'],
  ['CANH_BAO_TON_DONG_NGAY', 3, 'Phiếu nằm ở một bước (chờ duyệt / chờ xử lý / chờ nghiệm thu) quá bấy nhiêu ngày thì bị coi là tồn đọng'],
  ['CANH_BAO_GIA_TRI', 5000000, 'Phiếu có tổng giá trị dự kiến từ mức này (đồng) trở lên thì báo ngay cho lãnh đạo Văn phòng (0 = không báo theo giá trị)'],
  ['CANH_BAO_UU_TIEN', 'Khẩn cấp', 'Các mức ưu tiên được báo ngay (cách nhau dấu phẩy), ví dụ: Khẩn cấp'],
  ['CANH_BAO_NGAY', 'TRUE', 'TRUE = báo NGAY khi có phiếu khẩn / giá trị lớn chuyển bước (ngoài bản tổng hợp mỗi sáng)'],
  ['CANH_BAO_HE_THONG', 'TRUE', 'TRUE = gửi quản trị cảnh báo hệ thống (tài khoản bị khóa do nhập sai, khóa API AI bị từ chối)'],
  ['CANH_BAO_EMAIL_THEM', '', 'Danh sách email bổ sung nhận cảnh báo theo nhóm (dạng JSON, do màn hình Quản trị › Cảnh báo email tự ghi; không nên sửa tay)'],
  ['SO_NGAY_SAP_QUA_HAN', 3, 'Phiếu có "Hạn xử lý" trong vòng bấy nhiêu ngày tới (chưa xong) được cảnh báo là sắp quá hạn'],
  ['QUA_HAN_DUNG_NGAY_CAN', 'TRUE', 'Cách tính quá hạn: quá hạn / sắp quá hạn tính theo "Hạn xử lý" do Chánh VP đặt. Phiếu CHƯA có Hạn xử lý (chưa tới Chánh VP, phiếu cũ): TRUE = tạm tính theo "Ngày cần hoàn thành"; FALSE = không tính quá hạn'],
  ['SO_NGAY_LUU_TRU_XOA', 365, 'Thiết bị "Đã xóa" phải lưu ít nhất bấy nhiêu ngày mới được quản trị xóa vĩnh viễn (Sở quy định thời hạn lưu)'],
  ['DANG_NHAP_SAI_TOI_DA', 5, 'Số lần nhập sai mật khẩu liên tiếp trước khi tài khoản bị khóa tạm'],
  ['DANG_NHAP_KHOA_PHUT', 15, 'Số phút khóa tạm sau khi nhập sai quá số lần cho phép (quản trị mở khóa sớm bằng cách đặt lại mật khẩu)'],
  ['PHIEN_GIO', 6, 'Số giờ một lần đăng nhập còn hiệu lực (1 đến 6; Google chỉ cho tối đa 6 giờ). Hết hạn phải đăng nhập lại'],
  ['MAT_KHAU_TOI_THIEU', 8, 'Độ dài tối thiểu của mật khẩu (từ 6). Mật khẩu luôn phải có cả chữ và số'],
  ['CHIA_SE_TEP', 'ANYONE_WITH_LINK', 'Cách chia sẻ tệp đính kèm / PDF / báo cáo trên Drive: ANYONE_WITH_LINK = ai có đường dẫn đều mở được (cần khi dùng tài khoản nội bộ, không đăng nhập Google) | DOMAIN_WITH_LINK = chỉ người trong tổ chức Google Workspace'],
  ['LOGO_URL', '', 'Địa chỉ ảnh logo Sở (https://…, ảnh nền trong). Để trống = hiện chữ thay thế. Xem hướng dẫn trong README']
];
