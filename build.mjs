// build.mjs – tạo backend.js và index.html từ thư mục src/ (mã Apps Script gốc).
// Chạy:  node build.mjs      (sửa mã trong src/ xong thì chạy lại, rồi commit)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(dir, 'src', f), 'utf8');

/* 1. backend.js: nối các tệp .gs (cùng thứ tự với bộ kiểm thử gốc) trong một hàm riêng,
      để tên hàm / biến của máy chủ không đụng tên với mã giao diện. */
const ORDER = ['Config', 'Data', 'Auth', 'Inventory', 'Workflow', 'Reports', 'Stats', 'Pdf', 'Admin', 'Gemini', 'Alerts', 'Api', 'Setup'];
const SERVICES = ['Utilities', 'SpreadsheetApp', 'PropertiesService', 'LockService', 'MailApp', 'ScriptApp', 'DriveApp', 'CacheService', 'DocumentApp', 'UrlFetchApp', 'Session', 'HtmlService'];
let code = '';
const names = new Set();
for (const f of ORDER) {
  const t = src(f + '.gs');
  code += `\n/* ===== ${f}.gs ===== */\n` + t + '\n';
  for (const m of t.matchAll(/^function\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1]);
}
const exportsList = [...names].map((n) => `${JSON.stringify(n)}: ${n}`).join(',\n    ');
const backend =
`/* backend.js – TẠO TỰ ĐỘNG bởi build.mjs từ src/*.gs. KHÔNG sửa tay: sửa trong src/ rồi chạy "node build.mjs". */
(function (root) {
root.createBackend = function (${SERVICES.join(', ')}) {
${code}
  return {
    ${exportsList}
  };
};
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(dir, 'backend.js'), backend);

/* 2. index.html: ghép Index.html + Css + Js… (thay các dòng include của Apps Script) */
let html = src('Index.html');
const appName = (src('Config.gs').match(/NAME:\s*'([^']+)'/) || [])[1] || 'Quản lý đề nghị thiết bị';
html = html.replace(/<\?= appName \?>/g, appName + ' (bản demo)');
const shimScripts = ['gas-shim.js', 'backend.js', 'demo-data.js', 'demo-boot.js'].map((s) => `<script src="${s}"></script>`).join('\n  ');
html = html.replace(/<\?!= include\('(\w+)'\); \?>/g, (all, name) => src(name + '.html'));
// Các dòng giả lập phải chạy TRƯỚC lệnh init();
html = html.replace('<script>init();', shimScripts + '\n  <script>init();');
html = html.replace('<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n  <meta name="theme-color" content="#0369D9">');
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('OK: backend.js (' + names.size + ' hàm), index.html (' + html.length + ' ký tự)');
