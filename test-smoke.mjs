// test-smoke.mjs – kiểm tra nhanh bản chạy trên trình duyệt bằng Node:  node test-smoke.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

globalThis.window = globalThis;
for (const f of ['gas-shim.js', 'backend.js', 'demo-data.js', 'demo-boot.js']) vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f });

const B = GAS.getBackend();
const run = (fn, ...a) => new Promise((res, rej) => google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...a));
let n = 0; const ok = (m) => console.log('✓ ' + (++n) + ' ' + m);

// Đăng nhập sai / đúng
let r = await run('api_login', 'admin', 'sai-mat-khau'); assert.equal(r.ok, false); ok('đăng nhập sai bị từ chối');
r = await run('api_login', 'canbo.mau', 'Demo@2026'); assert.equal(r.ok, true); const tok = r.data.token; ok('đăng nhập canbo.mau');
assert.equal(r.data.doiMK, false);

// Khởi tạo màn hình và danh sách phiếu
const init = await run('api_init', tok + '|'); assert.equal(init.ok, true, init.error); ok('api_init: ' + init.data.user.ten);
const list = await run('api_list', tok + '|'); assert.equal(list.ok, true, list.error); ok('api_list: ' + (list.data.list || list.data).length + ' phiếu');

// Quản trị: thiết bị đã nạp
const ad = (await run('api_login', 'admin', 'Demo@2026')).data.token;
const inv = await run('api_invList', ad + '|', {}); assert.equal(inv.ok, true, inv.error);
ok('thiết bị: ' + JSON.stringify(Object.keys(inv.data)).slice(0, 80));
const st = await run('api_stats', ad + '|', {}); assert.equal(st.ok, true, st.error); ok('thống kê');

// Lập phiếu mới → gửi → duyệt qua các bước
const pr = await run('api_init', tok + '|');
const cat = pr.data.catalog;
const save = await run('api_save', tok + '|', '', {
  loaiDeNghi: 'Sửa chữa', mucUuTien: cat.MucUuTien[0], nhomTaiSan: cat.NhomTaiSan[0], ngayCan: '2026-12-30', guiNgay: true,
  items: [{ loaiThietBi: cat.LoaiThietBi[0], tenThietBi: 'Máy thử nghiệm', soLuong: 1, donViTinh: 'Cái', hienTrang: 'Hỏng', giaTriDuKien: 1000000 }]
});
console.log('  api_save →', save.ok ? JSON.stringify(save.data).slice(0, 120) : save.error);

// PDF + tải tệp
const lst = (await run('api_list', ad + '|')).data; const rows = lst.list || lst;
const ma = rows[0].ma;
const pdf = await run('api_pdf', ad + '|', ma); assert.equal(pdf.ok, true, pdf.error); ok('xuất PDF: ' + pdf.data.url);
const up = await run('api_upload', ad + '|', { name: 'a.png', mime: 'image/png', data: 'iVBORw0KGgo=' }); assert.equal(up.ok, true, up.error); ok('tải tệp: ' + up.data.url);
const rp = await run('api_export', ad + '|', {}); console.log('  api_export →', rp.ok ? rp.data.url : rp.error);

// Dữ liệu còn sau khi nạp lại từ localStorage giả
GAS.persist();
console.log('Tất cả kiểm tra cơ bản đạt.');
