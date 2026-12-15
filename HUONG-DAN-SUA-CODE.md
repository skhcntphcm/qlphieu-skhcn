# Hướng dẫn sửa chương trình cho người không biết lập trình

## 1. Cách đọc một tệp mã
- Dòng bắt đầu bằng `//`, hoặc đoạn nằm giữa `/*` và `*/` là **ghi chú**: máy bỏ qua, chỉ để người đọc hiểu.
- Đầu mỗi tệp có khung ghi chú nói tệp **làm gì** và **muốn sửa gì thì sửa ở đâu**. Dòng có ký hiệu ✏️ là chỗ **được phép sửa**.
- Chữ nằm giữa dấu nháy `'…'` là chữ hiển thị cho người dùng: sửa được thoải mái (giữ nguyên dấu nháy).
- Tên không dấu như `trangThai`, `CHO_TP` là **mã nội bộ**: đừng đổi, chỉ đổi chữ hiển thị đi kèm.
- Không cần biết lập trình để: đổi chữ, đổi màu, đổi cỡ chữ, đổi tên cột/tiêu đề, thêm bớt mục danh sách.

## 2. Sửa xong làm gì để người dùng thấy?
- Sửa **sheet** (`CauHinh`, `DanhMuc`, `NguoiDung`) hoặc dùng màn hình **Quản trị**: có hiệu lực ngay.
- Sửa **tệp mã** trong Apps Script: bấm **Lưu**, rồi **Triển khai › Quản lý triển khai › Sửa (biểu tượng bút) › Phiên bản: Mới › Triển khai**. Đường dẫn ứng dụng giữ nguyên.
- Nên **sao chép** Google Sheet làm bản thử trước khi sửa mã trên bản đang dùng.

## 3. Muốn làm X → sửa ở đâu
| Muốn làm | Mở tệp | Chỗ sửa |
|---|---|---|
| Đổi **màu** (xanh, cam, đỏ…) | `Css.html` | Các dòng `--pri`, `--sky`, `--green`, `--org`, `--red` ở đầu tệp |
| Đổi **cỡ chữ** | `Css.html` | Dòng `--fs: 15px` (không nên nhỏ hơn 14px) |
| Đổi **logo** | Sheet `CauHinh` (hoặc thay chuỗi trong `LogoData.html`) | Dòng `LOGO_URL` = đường dẫn ảnh bắt đầu bằng `https://`; để trống thì dùng logo Sở nhúng sẵn |
| Đổi tên ứng dụng trên thanh trên | `JsLoi.html` | Hàm `renderShell`, dòng có “Quản lý đề nghị…” |
| Thêm/bớt/đổi tên **mục menu trái** | `JsLoi.html` | Hàm `menuItems` |
| Đổi **tên trạng thái** (vd “Chờ bộ phận xử lý” → “Chờ xử lý”) hoặc màu nhãn | `Config.gs` | Bảng `STATUS` (sửa `label` và `tone`) |
| Đổi **ngưỡng 5 triệu**, bật/tắt email, thời hạn lưu | Sheet `CauHinh` hoặc Quản trị › Cấu hình | Dòng `NGUONG_LANH_DAO`, `GUI_EMAIL`, `SO_NGAY_LUU_TRU_XOA`… |
| Thêm **phòng ban / nhóm tài sản / bộ phận / loại thiết bị** | Quản trị › Danh mục (hoặc sheet `DanhMuc`) | Chọn danh mục, thêm dòng. Nhóm tài sản đi cặp với `BoPhanMacDinh` cùng thứ tự dòng |
| Thêm **bộ phận xử lý** mới (vd “Kỹ thuật”) | Quản trị › Danh mục `BoPhan`, rồi Quản trị › Người dùng | Gán vai trò “Bộ phận xử lý” và bộ phận cho người phụ trách |
| Thêm/khóa **người dùng**, đặt/đặt lại **mật khẩu**, mở khóa, đổi vai trò, phạm vi xem | Quản trị › Người dùng | Nút Thêm / Sửa (đừng sửa cột J–M của sheet `NguoiDung` bằng tay) |
| Đổi số lần sai tối đa, số phút khóa, giờ hết phiên, độ dài mật khẩu | Quản trị › Cấu hình | `DANG_NHAP_SAI_TOI_DA`, `DANG_NHAP_KHOA_PHUT`, `PHIEN_GIO`, `MAT_KHAU_TOI_THIEU` |
| Đổi tên tài khoản quản trị đầu tiên | `Auth.gs` | Dòng `TAI_KHOAN_QUAN_TRI_DAU` |
| Đổi chữ / bố cục **màn hình đăng nhập** | `JsLoi.html` | Hàm `showLogin` và `showChangePw` |
| **Quên mật khẩu quản trị** | Apps Script | Chọn hàm `datLaiMatKhauQuanTri` rồi Chạy; mật khẩu tạm hiện ở Nhật ký thực thi |
| Đổi **tiêu đề & mã biểu mẫu in** | Sheet `CauHinh` | `TIEU_DE_*`, `MA_BM_*` |
| Đổi **bố cục phiếu in** | `JsBaoCao.html` (in) và `Pdf.gs` (PDF) | Hàm `printHtml` và `buildPdfDoc_` |
| Đổi **cột bảng danh sách phiếu** | `JsPhieu.html` | Hàm `tableHtml` |
| Đổi **cột của "Dạng ô"** (Kanban) | `JsPhieu.html` | Mảng `KANBAN_COLS` |
| Đổi **chữ trên nút** thao tác ở chi tiết phiếu | `JsPhieu.html` | Bảng `BTN` trong `showDetail` |
| Thêm **ô nhập** vào form lập phiếu | `Config.gs` (thêm cột vào **cuối** `PHIEU_FIELDS` / `ITEM_FIELDS`) rồi `JsPhieu.html` (hàm `viewCreate` hoặc `itemCard`) | Chạy lại *Khởi tạo hệ thống* để sheet có cột mới. Muốn lưu được còn phải sửa `cleanHeader_` / `cleanItems_` trong `Workflow.gs` |
| Đổi **ai được bấm nút nào** | `Workflow.gs` | Hàm `actions_` (mỗi dòng `if` là một quy tắc) |
| Đổi **quy tắc ngưỡng duyệt** | `Workflow.gs` | Hàm `mustLeader_`, `mayLeader_`, `warnLeader_` |
| Thêm/bớt **biểu đồ** trên Thống kê | `JsThongKe.html` | Mảng `CHARTS` (và `Stats.gs` nếu cần số liệu mới) |
| Đổi **ô số liệu** trên Thống kê | `JsThongKe.html` | Mảng `TILES` |
| Đổi **bảng màu biểu đồ** | `JsThongKe.html` | `PALETTE`, `TONE_COLOR` |
| Đổi số ngày coi là **“sắp quá hạn”** | Sheet `CauHinh` | `SO_NGAY_SAP_QUA_HAN` |
| Thêm **cột / chiều** cho báo cáo | `Config.gs` (cột) hoặc `Reports.gs` (`DIMS`) | Màn hình báo cáo tự hiện |
| Đổi **kết quả kiểm kê** cho chọn | `Config.gs` | `KIEM_KE_RESULTS` |
| Đổi **nội dung trang Quy trình** | `JsBaoCao.html` | Hàm `viewHelp` (chỉ là chữ) |
| Đổi **nội dung email** thông báo | `Workflow.gs` | Hàm `notify_` |
| Đổi **đuôi tệp / dung lượng** đính kèm | `Api.gs` (`UPLOAD_EXT`, 5 MB) và `JsPhieu.html` (`onFiles`) | |

## 4. Bản đồ các tệp
**Máy chủ (`.gs`)** – nơi lưu dữ liệu và kiểm tra quyền (an toàn, người dùng không sửa được):
`Config` (cấu hình, trạng thái, danh mục mặc định) · `Data` (đọc/ghi sheet) · `Auth` (đăng nhập, mật khẩu, phiên) · `Workflow` (quy tắc duyệt, quyền) · `Inventory` (thiết bị, nhập file, sao lưu) · `Reports` (báo cáo) · `Stats` (số liệu thống kê) · `Pdf` (xuất PDF) · `Admin` (quản trị) · `Gemini` (Trợ lý AI) · `Alerts` (email cảnh báo) · `Api` (cửa giao tiếp với màn hình) · `Setup` (khởi tạo, dữ liệu mẫu).

**Màn hình (`.html`)** – chạy trong trình duyệt:
`Index` (khung) · `Css` (giao diện) · `LogoData` (logo nhúng sẵn) · `JsLoi` (khung trang, đăng nhập, menu, hộp thoại) · `JsPhieu` (danh sách, chi tiết, form phiếu) · `JsThongKe` · `JsThietBi` · `JsBaoCao` (báo cáo, in, hướng dẫn) · `JsAi` (Trợ lý AI) · `JsAlerts` (cảnh báo email) · `JsQuanTri`.

## 5. Quy tắc an toàn khi sửa
1. Luôn thử trên **bản sao** của Google Sheet trước.
2. Đừng xóa các dòng có `esc(…)`, `safeText_(…)`, `withLock_(…)`: đó là lớp bảo vệ (chống mã độc, chống công thức độc, chống ghi đè đồng thời).
3. Đừng đổi thứ tự cột đã có; chỉ **thêm cột vào cuối**.
4. Sửa xong mà màn hình trắng hoặc báo lỗi: mở lại tệp vừa sửa, tìm xem có thiếu/dư dấu nháy `'`, ngoặc `(` `)` `{` `}` hoặc dấu phẩy; hoặc dán lại nội dung tệp gốc.
5. Khi cần hỗ trợ, gửi kèm **tên tệp**, **tên hàm** và **thông báo lỗi** (Apps Script › Thực thi).

## Trợ lý AI
- Lời dặn AI: hằng `AI_SYS_BASE` và nội dung `prompt` từng chức năng trong `Gemini.gs` (hàm `aiSoanPhieu_`, `aiGoiYDuyet_`, `aiHoiDap_`, `aiMapCot_`, `aiBaoCao_`).
- Thêm chức năng AI mới: viết hàm `aiXxx_(user, …)` gọi `aiCall_(user, 'ten-chuc-nang', '', prompt, { json: true })`, nhớ **lọc dữ liệu theo `sees_`** và **kiểm tra lại kết quả** trước khi trả về; thêm `api_aiXxx` trong `Api.gs` và nút ở `JsAi.html`.
- Đổi model / giới hạn: Cấu hình `AI_MODEL`, `AI_GIOI_HAN_NGAY`; bật/tắt: `AI_BAT`.
- Kiểm thử: `node tests/ai.test.js` (Gemini được giả lập, không gọi mạng).

## Email cảnh báo (Alerts.gs)
- Đổi **nội dung / tiêu đề thư**: hàm `alertPlan_` (bản tổng hợp), `alertEvent_` (báo ngay), `alertSystem_` (hệ thống) trong `Alerts.gs`; khung thư ở `alertWrap_`, bảng phiếu ở `alertTableHtml_`.
- Đổi **điều kiện cảnh báo**: `alertCollect_` (quá hạn / sắp hạn / tồn đọng). Các bước được coi là "chờ xử lý" nằm ở hằng `ALERT_STUCK_STATUS`.
- Đổi **ai nhận**: `alertRecipients_` (Chánh VP = vai trò CHANHVP; bộ phận = vai trò BOPHAN cùng bộ phận; hệ thống = ADMIN).
- Đổi **giờ / ngưỡng mặc định**: các khóa `CANH_BAO_*` trong `Config.gs` (CONFIG_DEFAULTS); kiểm tra giá trị ở `checkConfig_` (`Admin.gs`).
- Thêm một **cảnh báo hệ thống** mới: gọi `alertSystem_('khoa-duy-nhat', 'Tiêu đề', 'Nội dung')` ở chỗ xảy ra sự việc (xem ví dụ khóa tài khoản trong `Auth.gs`).
- Thêm một mục ở màn hình quản trị: `JsAlerts.html` và các `api_adminAlert*` trong `Api.gs`.
- Mã chạy theo lịch là hàm `canhBaoHangNgay`; lịch được cài / gỡ bằng `alertSchedule_`.
