// serve.mjs – máy chủ tĩnh nhỏ để chạy thử trên máy:  node serve.mjs   rồi mở http://localhost:8765
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/plain' };
http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  const fp = path.join(process.cwd(), path.normalize(u).replace(/^(\.\.[\\/])+/, ''));
  fs.readFile(fp, (e, d) => {
    if (e) { r.writeHead(404); r.end('404'); return; }
    r.writeHead(200, { 'Content-Type': (types[path.extname(fp)] || 'application/octet-stream') + '; charset=utf-8' });
    r.end(d);
  });
}).listen(8765, () => console.log('http://localhost:8765'));
