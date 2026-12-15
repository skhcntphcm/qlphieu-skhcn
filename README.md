# Quản lý đề nghị sửa chữa, thay thế, trang bị thiết bị – Sở KH&CN (bản chạy trên GitHub Pages)

Bản này có **giao diện, bố cục và quy trình nghiệp vụ giống hệt** ứng dụng `qlphieu-skhcn` (Google Sheets + Apps Script), nhưng chạy **hoàn toàn trong trình duyệt**, nên đưa lên GitHub Pages là dùng được, không cần máy chủ, không cần tài khoản Google.

## Cách hoạt động
- Giao diện (`Css`, `Js*.html`) và toàn bộ mã nghiệp vụ (`*.gs`: luồng duyệt, phân quyền, thống kê, báo cáo, thiết bị…) được **giữ nguyên** trong thư mục `src/`.
- `gas-shim.js` giả lập các dịch vụ của Google (Google Sheet, Drive, Docs, bộ nhớ phiên…) và lưu dữ liệu vào **localStorage** của trình duyệt.
- `build.mjs` ghép `src/` thành `backend.js` + `index.html`.

## Dùng thử
Mở trang → bấm nút **🔑 Tài khoản dùng thử** (góc dưới bên phải) → chọn tài khoản. Mật khẩu mọi tài khoản mẫu: `Demo@2026`
(`admin`, `canbo.mau`, `truongphong.mau`, `vanphong.mau`, `chanhvp.mau`, `giamdoc.mau`, `cntt.mau`, `hanhchinh.mau`, `thuchien.mau`…).
Lần mở đầu tự tạo 40 phiếu mẫu và ~220 thiết bị mẫu. Muốn xóa làm lại: nút **Xóa và nạp lại dữ liệu mẫu**, hoặc mở `…/?reset=1`.

## Đưa lên GitHub Pages
1. Tạo repository mới trên github.com (vd `qlphieu-skhcn`), tải **toàn bộ nội dung thư mục này** lên (Add file › Upload files), hoặc dùng `git push`.
2. Vào **Settings › Pages** → *Build and deployment* → Source: **Deploy from a branch** → Branch: `main`, thư mục `/ (root)` → Save.
3. Sau 1–2 phút, trang chạy tại `https://<tên-tài-khoản>.github.io/<tên-repo>/`.

Chạy thử trên máy: `node serve.mjs` rồi mở http://localhost:8765 (mở trực tiếp tệp `index.html` bằng đường dẫn `file://` có thể bị trình duyệt chặn lưu dữ liệu).

## Sửa chương trình
Sửa tệp trong `src/` (cách sửa xem `HUONG-DAN-SUA-CODE.md`), rồi chạy `node build.mjs` để tạo lại `index.html`, `backend.js`; kiểm tra nhanh bằng `node test-smoke.mjs`.
Thay danh sách thiết bị mẫu: `node make-demo-data.mjs <tệp-csv>` (tự thay họ tên người dùng bằng "Cán bộ 01…").

## Khác với bản Google Apps Script
| Nội dung | Bản này |
|---|---|
| Nơi lưu dữ liệu | **Chỉ trong trình duyệt đang dùng** (không đồng bộ giữa các máy / người). Xóa dữ liệu trình duyệt là mất. Phù hợp để **demo, đào tạo, thử quy trình**; dùng thật nhiều người vẫn cần bản Apps Script |
| Tệp đính kèm | Lưu trong trình duyệt, mỗi tệp tối đa ~1,5 MB; mở qua `file.html` |
| Xuất PDF phiếu / xuất báo cáo | Mở trang xem trong trình duyệt: bấm **In / Lưu thành PDF** (PDF); báo cáo tải được CSV |
| Email thông báo / cảnh báo, lịch chạy hằng ngày | **Không có** (cần máy chủ) |
| Trợ lý AI (Gemini) | Có, nếu quản trị dán khóa API ở Quản trị › Trợ lý AI. Khóa lưu trong trình duyệt đó; **đừng dùng khóa quan trọng trên máy dùng chung** |
| Dữ liệu thật | **Không đưa dữ liệu cán bộ thật lên GitHub công khai.** Bản này chỉ chứa dữ liệu giả |
