// make-demo-data.mjs – tạo demo-data.js (danh sách thiết bị mẫu) từ một tệp CSV thiết bị.
// Họ tên người sử dụng được THAY bằng "Cán bộ 01, 02…" để không đưa dữ liệu cá nhân lên GitHub.
// Chạy:  node make-demo-data.mjs ../thiet-bi-hien-co.csv
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('Dùng: node make-demo-data.mjs <thiet-bi-hien-co.csv>'); process.exit(1); }
const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');

function parseCsv(s) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const rows = parseCsv(text);
const head = rows.shift();
const col = (n) => head.indexOf(n);
const idx = { phong: col('Phòng'), nhom: col('Nhóm'), nguoiSuDung: col('Người sử dụng'), loaiThietBi: col('Loại thiết bị'), tenThietBi: col('Tên thiết bị'),
  cauHinh: col('Cấu hình'), soLuong: col('Số lượng'), tinhTrang: col('Tình trạng'), ghiChu: col('Ghi chú') };
const people = new Map();
const anon = (name) => {
  const k = String(name || '').trim();
  if (!k) return '';
  if (!people.has(k)) people.set(k, 'Cán bộ ' + String(people.size + 1).padStart(2, '0'));
  return people.get(k);
};
const out = rows.filter((r) => r.length > 3 && r[idx.tenThietBi]).map((r) => {
  const o = {};
  for (const k of Object.keys(idx)) o[k] = (r[idx[k]] || '').trim();
  o.nguoiSuDung = anon(o.nguoiSuDung);
  o.ghiChu = o.ghiChu.replace(/[A-ZÀ-Ỹ][a-zà-ỹ]+(?: [A-ZÀ-Ỹ][a-zà-ỹ]+){1,3}/g, (m) => (people.has(m) ? people.get(m) : m));   // tên người nằm trong ghi chú
  o.soLuong = Number(o.soLuong) || 1;
  return o;
});
fs.writeFileSync(new URL('./demo-data.js', import.meta.url),
  '/* demo-data.js – danh sách thiết bị mẫu (đã ẩn danh họ tên). Tạo bằng make-demo-data.mjs */\nwindow.DEMO_INVENTORY = ' + JSON.stringify(out) + ';\n');
console.log('Đã ghi demo-data.js: ' + out.length + ' thiết bị, ' + people.size + ' người đã ẩn danh.');
