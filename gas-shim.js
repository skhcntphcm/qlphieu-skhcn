/**
 * gas-shim.js – GIẢ LẬP GOOGLE APPS SCRIPT CHẠY NGAY TRONG TRÌNH DUYỆT
 * ---------------------------------------------------------------------------
 * Mã máy chủ gốc (Config.gs, Workflow.gs…) dùng các dịch vụ của Google: SpreadsheetApp, CacheService, DriveApp…
 * GitHub Pages chỉ phục vụ tệp tĩnh, không có máy chủ. Nên tệp này cung cấp bản giả lập của các dịch vụ đó,
 * lưu dữ liệu vào localStorage của trình duyệt. Mã nghiệp vụ (backend.js) được giữ NGUYÊN như bản Apps Script.
 *
 *  - "Google Sheet"      -> bảng dữ liệu lưu trong localStorage (khóa qlp1.db)
 *  - "Drive" (tệp, PDF) -> lưu trong localStorage (khóa qlp1.files), xem bằng file.html
 *  - CacheService        -> phiên đăng nhập (tự hết hạn)
 *  - google.script.run   -> gọi thẳng hàm api_… trong backend.js
 * Dữ liệu CHỈ nằm trong trình duyệt đang dùng (không chia sẻ giữa các máy).
 */
(function (root) {
  'use strict';

  var KEY_DB = 'qlp1.db', KEY_FILES = 'qlp1.files';
  var mem = {};   // dự phòng khi không có localStorage (vd chạy thử bằng Node)
  var ls = (function () {
    try { if (root.localStorage) { root.localStorage.setItem('qlp1.t', '1'); root.localStorage.removeItem('qlp1.t'); return root.localStorage; } } catch (e) { /* bị chặn */ }
    return { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  })();

  /* ---------- Lưu / đọc (giữ được kiểu Date) ---------- */
  function ser(o) {
    return JSON.stringify(o, function (k, v) { var raw = this[k]; return raw instanceof Date ? { __d: raw.getTime() } : v; });
  }
  function deser(s) {
    return JSON.parse(s, function (k, v) { return v && typeof v === 'object' && v.__d !== undefined && Object.keys(v).length === 1 ? new Date(v.__d) : v; });
  }

  var db = { sheets: {}, props: {}, cache: {}, triggers: [] };   // sheets: { tên: { data: [[…]], hidden } }
  var files = {};                                                  // id -> { kind, name, mime, b64 | blocks | sheets }
  var filesDirty = false;

  function load() {
    try { var s = ls.getItem(KEY_DB); if (s) db = deser(s); } catch (e) { console.error('Đọc dữ liệu lỗi', e); }
    try { var f = ls.getItem(KEY_FILES); if (f) files = JSON.parse(f); } catch (e) { files = {}; }
    var now = Date.now();
    Object.keys(db.cache).forEach(function (k) { if (db.cache[k].exp <= now) delete db.cache[k]; });
  }
  function persist() {
    try {
      ls.setItem(KEY_DB, ser(db));
      if (filesDirty) { ls.setItem(KEY_FILES, JSON.stringify(files)); filesDirty = false; }
    } catch (e) {
      var err = new Error('Bộ nhớ trình duyệt đã đầy (có thể do tệp đính kèm quá lớn). Hãy xóa bớt tệp hoặc dữ liệu rồi thử lại.');
      err.cause = e; throw err;
    }
  }
  function hasData() { return !!db.sheets.NguoiDung; }
  function resetAll() { ls.removeItem(KEY_DB); ls.removeItem(KEY_FILES); db = { sheets: {}, props: {}, cache: {}, triggers: [] }; files = {}; mainBook = null; }

  /* ---------- Tiện ích ---------- */
  function pad(n, l) { return String(n).padStart(l || 2, '0'); }
  function chain(obj) { var p = new Proxy(obj, { get: function (t, k) { if (k in t) return t[k]; if (typeof k === 'symbol' || k === 'then' || k === 'toJSON') return undefined; return function () { return p; }; } }); return p; }
  function uuid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    var h = ''; for (var i = 0; i < 32; i++) h += Math.floor(Math.random() * 16).toString(16);
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20);
  }
  function utf8(str) {
    var out = [], b = new TextEncoder().encode(String(str));
    for (var i = 0; i < b.length; i++) out.push(b[i] > 127 ? b[i] - 256 : b[i]);
    return out;
  }
  function toBytes(x) { return typeof x === 'string' ? utf8(x) : x; }
  function b64enc(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.slice(i, i + CH).map(function (x) { return x & 255; }));
    return btoa(s);
  }
  function b64dec(str) {
    var bin = atob(String(str).replace(/\s/g, '')), out = new Array(bin.length);
    for (var i = 0; i < bin.length; i++) { var c = bin.charCodeAt(i); out[i] = c > 127 ? c - 256 : c; }
    return out;
  }

  /* ---------- SHA-256 chạy đồng bộ (Web Crypto là bất đồng bộ nên không dùng được cho mã gốc) ---------- */
  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(bytes) {
    var n = bytes.length, total = ((n + 9 + 63) >> 6) << 6, buf = new Uint8Array(total);
    for (var i = 0; i < n; i++) buf[i] = bytes[i] & 255;
    buf[n] = 0x80;
    var bits = n * 8, dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(bits / 4294967296)); dv.setUint32(total - 4, bits >>> 0);
    var H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
    for (var off = 0; off < total; off += 64) {
      for (var t = 0; t < 16; t++) w[t] = dv.getUint32(off + t * 4);
      for (t = 16; t < 64; t++) {
        var a15 = w[t - 15], a2 = w[t - 2];
        var s0 = ((a15 >>> 7) | (a15 << 25)) ^ ((a15 >>> 18) | (a15 << 14)) ^ (a15 >>> 3);
        var s1 = ((a2 >>> 17) | (a2 << 15)) ^ ((a2 >>> 19) | (a2 << 13)) ^ (a2 >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    var out = [];
    for (var j = 0; j < 8; j++) for (var s = 24; s >= 0; s -= 8) { var v = (H[j] >>> s) & 255; out.push(v > 127 ? v - 256 : v); }
    return out;
  }

  /* ---------- Utilities ---------- */
  function newBlob(data, mime, name) {
    var blob = {
      _data: data, _mime: mime || '', _name: name || '',
      getBytes: function () { return toBytes(blob._data); },
      getContentType: function () { return blob._mime; },
      getName: function () { return blob._name; },
      setName: function (n) { blob._name = n; return blob; },
      setContentType: function (m) { blob._mime = m; return blob; }
    };
    return blob;
  }
  var Utilities = {
    formatDate: function (d, tz, f) {
      return String(f).replace(/yyyy|MM|dd|HH|mm|ss/g, function (t) {
        return { yyyy: d.getFullYear(), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()), HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()) }[t];
      });
    },
    base64Decode: b64dec, base64Encode: function (b) { return b64enc(toBytes(b)); },
    newBlob: newBlob, getUuid: uuid, sleep: function () { },
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest: function (alg, b) { return sha256(toBytes(b)); }
  };

  /* ---------- Bảng tính ---------- */
  function sheetData(name) { return db.sheets[name].data; }
  function makeSheet(name, owner) {
    var rec = owner.sheets[name];
    var sh = {
      getName: function () { return name; },
      setName: function (n) { owner.sheets[n] = rec; delete owner.sheets[name]; name = n; return sh; },
      getLastRow: function () { var d = rec.data; for (var r = d.length - 1; r >= 0; r--) if ((d[r] || []).some(function (v) { return v !== '' && v !== undefined && v !== null; })) return r + 1; return 0; },
      getMaxRows: function () { return 1000; },
      getLastColumn: function () { return rec.data.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 0); },
      getRange: function (r, c, nr, nc) {
        if (typeof r !== 'number') return chain({ setValue: function () { return this; }, getValue: function () { return ''; } });   // kiểu "R1": chỉ là ghi chú, bỏ qua
        nr = nr || 1; nc = nc || 1; var data = rec.data;
        var rg = {
          getValues: function () { var o = []; for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) { var v = (data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined || v === null ? '' : v); } o.push(row); } return o; },
          getValue: function () { var v = (data[r - 1] || [])[c - 1]; return v === undefined || v === null ? '' : v; },
          setValues: function (vals) { for (var i = 0; i < vals.length; i++) { data[r - 1 + i] = data[r - 1 + i] || []; for (var j = 0; j < vals[i].length; j++) data[r - 1 + i][c - 1 + j] = vals[i][j]; } return prox; },
          setValue: function (v) { data[r - 1] = data[r - 1] || []; data[r - 1][c - 1] = v; return prox; },
          clearContent: function () { for (var i = 0; i < nr; i++) for (var j = 0; j < nc; j++) if (data[r - 1 + i]) data[r - 1 + i][c - 1 + j] = ''; return prox; }
        };
        var prox = chain(rg); return prox;
      },
      getDataRange: function () { return sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), Math.max(sh.getLastColumn(), 1)); },
      hideSheet: function () { rec.hidden = true; return sh; },
      getFilter: function () { return null; }
    };
    return chain(sh);
  }
  function makeBook(owner, id, title, url) {
    var book = {
      getId: function () { return id; }, getName: function () { return title; }, getUrl: function () { return url; },
      getSheetByName: function (n) { return owner.sheets[n] ? makeSheet(n, owner) : null; },
      insertSheet: function (n) { owner.sheets[n] = { data: [] }; return makeSheet(n, owner); },
      getSheets: function () { return Object.keys(owner.sheets).map(function (n) { return makeSheet(n, owner); }); },
      getActiveSheet: function () { var n = Object.keys(owner.sheets)[0]; return makeSheet(n, owner); },
      deleteSheet: function (s) { delete owner.sheets[s.getName()]; }
    };
    return book;
  }
  var mainBook = null;
  function getMainBook() {
    if (!mainBook) {
      if (!db.sheets.Sheet1 && !Object.keys(db.sheets).length) db.sheets.Sheet1 = { data: [] };
      mainBook = makeBook(db, 'main', 'Dữ liệu', 'file.html#book:main');
      // mainBook đọc db.sheets mỗi lần gọi nên vẫn đúng sau khi nạp lại dữ liệu
    }
    return mainBook;
  }
  var SpreadsheetApp = {
    getActiveSpreadsheet: getMainBook, openById: getMainBook,
    getUi: function () { throw new Error('Không có giao diện Google Sheets'); },
    create: function (title) {
      var id = 'bk_' + uuid().slice(0, 8), rec = { kind: 'book', name: title, sheets: { Sheet1: { data: [] } } };
      files[id] = rec; filesDirty = true;
      return makeBook(rec, id, title, 'file.html#' + id);
    }
  };

  /* ---------- Thuộc tính, bộ nhớ đệm, khóa ---------- */
  var PropertiesService = { getScriptProperties: function () {
    return { getProperty: function (k) { return k in db.props ? db.props[k] : null; }, setProperty: function (k, v) { db.props[k] = String(v); }, deleteProperty: function (k) { delete db.props[k]; } };
  } };
  var CacheService = { getScriptCache: function () {
    return {
      put: function (k, v, ttl) { db.cache[k] = { v: v, exp: Date.now() + (ttl || 600) * 1000 }; },
      get: function (k) { var e = db.cache[k]; if (!e) return null; if (e.exp <= Date.now()) { delete db.cache[k]; return null; } return e.v; },
      remove: function (k) { delete db.cache[k]; }
    };
  } };
  var LockService = { getScriptLock: function () { return { waitLock: function () { }, releaseLock: function () { } }; } };
  var Session = {
    getActiveUser: function () { return { getEmail: function () { return ''; } }; },
    getEffectiveUser: function () { return { getEmail: function () { return ''; } }; },
    getScriptTimeZone: function () { return 'Asia/Ho_Chi_Minh'; }
  };
  var HtmlService = {};

  /* ---------- Email, lịch chạy: không có máy chủ nên không gửi / chạy nền được ---------- */
  var MailApp = {
    getRemainingDailyQuota: function () { return 0; },
    sendEmail: function () { throw new Error('Bản chạy trên trình duyệt không gửi được email.'); }
  };
  var ScriptApp = {
    getService: function () { return { getUrl: function () { return root.location ? root.location.href.split('#')[0].split('?')[0] : ''; } }; },
    getProjectTriggers: function () { return db.triggers.map(function (t) { return { getHandlerFunction: function () { return t.fn; }, _t: t }; }); },
    deleteTrigger: function (tr) { db.triggers = db.triggers.filter(function (t) { return t !== tr._t && t.fn !== tr.getHandlerFunction(); }); },
    newTrigger: function (fn) {
      var t = { fn: fn }, b = {
        timeBased: function () { return b; }, everyDays: function () { return b; }, atHour: function (h) { t.hour = h; return b; }, inTimezone: function () { return b; },
        create: function () { db.triggers.push(t); return t; }
      };
      return b;
    }
  };

  /* ---------- Drive, Docs: tệp lưu trong trình duyệt ---------- */
  var MAX_FILE_BYTES = 1.5 * 1024 * 1024;
  function fileObj(id) {
    var rec = files[id];
    return {
      getId: function () { return id; }, getName: function () { return rec.name; }, getUrl: function () { return 'file.html#' + id; },
      setSharing: function () { }, addViewer: function () { }, setTrashed: function (t) { if (t) { delete files[id]; filesDirty = true; } },
      getAs: function (mime) { return newBlob(rec, mime, rec.name); }
    };
  }
  function createFile(blob) {
    var id = 'f_' + uuid().replace(/-/g, '').slice(0, 12), d = blob._data, rec;
    if (d && typeof d === 'object' && !Array.isArray(d) && d.kind === 'doc') {
      rec = { kind: 'doc', name: blob._name || d.name, blocks: d.blocks };
    } else {
      var bytes = toBytes(d);
      if (bytes.length > MAX_FILE_BYTES) throw new Error('Bản chạy trên trình duyệt chỉ lưu tệp tối đa khoảng 1,5 MB (tệp này ' + (bytes.length / 1048576).toFixed(1) + ' MB).');
      rec = { kind: 'file', name: blob._name, mime: blob._mime, b64: b64enc(bytes) };
    }
    files[id] = rec; filesDirty = true;
    return fileObj(id);
  }
  var DriveApp = {
    getFileById: function (id) { if (!files[id]) throw new Error('Không tìm thấy tệp.'); return fileObj(id); },
    createFolder: function () { return { getId: function () { return 'folder'; }, createFile: createFile }; },
    getFolderById: function () { return { createFile: createFile }; },
    Access: { DOMAIN_WITH_LINK: 1, ANYONE_WITH_LINK: 2 }, Permission: { VIEW: 1 }
  };
  var DocumentApp = { create: function (title) {
    var id = 'd_' + uuid().replace(/-/g, '').slice(0, 12), rec = { kind: 'docsrc', name: title, blocks: [] };
    files[id] = rec; filesDirty = true;
    return {
      getId: function () { return id; },
      saveAndClose: function () { },
      getBody: function () { return { appendParagraph: function (s) { rec.blocks.push({ p: String(s) }); return {}; }, appendTable: function (rows) { rec.blocks.push({ t: rows }); return {}; } }; }
    };
  } };
  // Tệp nháp từ DocumentApp khi "getAs" sẽ thành tài liệu có thể in / lưu PDF
  var _fileObj = fileObj;
  fileObj = function (id) {
    var o = _fileObj(id), rec = files[id];
    if (rec.kind === 'docsrc') o.getAs = function () { return newBlob({ kind: 'doc', name: rec.name, blocks: rec.blocks }, 'application/pdf', rec.name); };
    return o;
  };

  /* ---------- Gọi dịch vụ ngoài (Gemini): XMLHttpRequest đồng bộ ---------- */
  var UrlFetchApp = { fetch: function (url, o) {
    o = o || {};
    var x = new XMLHttpRequest();
    x.open(String(o.method || 'get').toUpperCase(), url, false);
    Object.keys(o.headers || {}).forEach(function (k) { x.setRequestHeader(k, o.headers[k]); });
    if (o.contentType) x.setRequestHeader('Content-Type', o.contentType);
    try { x.send(o.payload || null); } catch (e) { throw new Error('Không kết nối được tới dịch vụ ngoài: ' + (e && e.message || e)); }
    if (x.status === 0) throw new Error('Không kết nối được tới dịch vụ ngoài (bị chặn hoặc mất mạng).');
    return { getResponseCode: function () { return x.status; }, getContentText: function () { return x.responseText; } };
  } };

  var services = { Utilities: Utilities, SpreadsheetApp: SpreadsheetApp, PropertiesService: PropertiesService, LockService: LockService, MailApp: MailApp,
    ScriptApp: ScriptApp, DriveApp: DriveApp, CacheService: CacheService, DocumentApp: DocumentApp, UrlFetchApp: UrlFetchApp, Session: Session, HtmlService: HtmlService };

  /* ---------- google.script.run ---------- */
  var BACKEND = null;
  function runner(ok, fail) {
    return new Proxy({}, { get: function (t, k) {
      if (k === 'withSuccessHandler') return function (f) { return runner(f, fail); };
      if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
      if (k === 'withUserObject') return function () { return runner(ok, fail); };
      return function () {
        var args = JSON.parse(JSON.stringify([].slice.call(arguments), function (kk, v) { return v === undefined ? null : v; }));
        setTimeout(function () {
          var res;
          try {
            if (!BACKEND || !/^api_/.test(String(k)) || typeof BACKEND[k] !== 'function') throw new Error('Không có hàm: ' + String(k));
            var r = BACKEND[k].apply(null, args);
            persist();
            res = r === undefined ? null : JSON.parse(JSON.stringify(r));
          } catch (e) { if (fail) fail({ message: e && e.message ? e.message : String(e) }); else console.error(e); return; }
          if (ok) ok(res);
        }, 15);
      };
    } });
  }
  root.google = { script: { run: runner(null, null) } };

  root.GAS = {
    services: services, setBackend: function (b) { BACKEND = b; }, getBackend: function () { return BACKEND; },
    load: load, persist: persist, hasData: hasData, resetAll: resetAll, db: function () { return db; }, files: function () { return files; },
    markFilesDirty: function () { filesDirty = true; }, sha256: sha256, b64enc: b64enc
  };
  load();
})(typeof window !== 'undefined' ? window : globalThis);
