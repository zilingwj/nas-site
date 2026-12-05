/* 灵云工具箱 · 核心引擎（零依赖、纯本地） */
window.TB = (function () {
  const tools = [];
  const byId = Object.create(null);

  /* 已整合到「知识文档中心」的固定说明类伪工具，不再单独注册 */
  const RETIRED = new Set(["doc-ascii", "doc-http-status", "doc-mime", "doc-entity", "doc-ports", "doc-headers", "doc-colors", "doc-morse-map", "cg-gif2frame", "m-cheque-limit", "m-ua-doc", "m-react-speed", "m-colorblind", "m-schoolclock", "m-geometry", "f-shortcut", "f-webcolor", "f-crayons", "f-fontawesome", "f-safecolor", "f-chinacolor", "f-japancolor", "f-phonesize", "f-js-lib", "f-lottie", "f-img-base64", "img-spec", "img-exif", "img-gif-frame", "img-data23d", "n-cookie-note", "n-dns-note", "n-ssl-note", "n-route-note", "n-screenshot-note", "n-ws-note", "n-port-note", "x-keycodes", "x-css-breakpoint", "x-mac-vendor"]);

  function register(tool) {
    if (!tool || !tool.id || byId[tool.id] || RETIRED.has(tool.id)) return;
    byId[tool.id] = tool;
    tools.push(tool);
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer = null;
  function toast(msg) {
    const box = $('#toast');
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 2200);
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast('已复制')).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('已复制'); } catch (e) { toast('复制失败，请手动选择'); }
    document.body.removeChild(ta);
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name || 'result.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已下载');
  }

  /* ---------- 编码基础 ---------- */
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', { fatal: false });
  const utf8Bytes = s => enc.encode(String(s));
  const bytesUtf8 = b => dec.decode(b);

  function base64Encode(s) {
    let bin = '';
    const b = utf8Bytes(s);
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function base64Decode(s) {
    const bin = atob(String(s).replace(/\s/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return bytesUtf8(out);
  }

  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function base32Encode(s) {
    const bytes = utf8Bytes(s);
    let bits = 0, value = 0, out = '';
    for (const b of bytes) {
      value = (value << 8) | b; bits += 8;
      while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
  }
  function base32Decode(s) {
    const str = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, value = 0; const out = [];
    for (const ch of str) {
      const idx = B32.indexOf(ch);
      if (idx < 0) continue;
      value = (value << 5) | idx; bits += 5;
      if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
    }
    return bytesUtf8(new Uint8Array(out));
  }

  const hexEncode = s => Array.from(utf8Bytes(s)).map(b => b.toString(16).padStart(2, '0')).join('');
  function hexDecode(s) {
    const str = String(s).replace(/[\s,]/g, '').replace(/^0x/i, '');
    if (str.length % 2) throw new Error('十六进制长度必须为偶数');
    const out = new Uint8Array(str.length / 2);
    for (let i = 0; i < out.length; i++) {
      const v = parseInt(str.substr(i * 2, 2), 16);
      if (Number.isNaN(v)) throw new Error('包含非法十六进制字符');
      out[i] = v;
    }
    return bytesUtf8(out);
  }

  function unicodeEscape(s) {
    return Array.from(String(s)).map(c => {
      const cp = c.codePointAt(0);
      return cp < 128 ? c : (cp > 0xffff ? '\\u' + cp.toString(16).padStart(4, '0') + '\\u' + (cp - 0x10000).toString(16).padStart(4, '0') : '\\u' + cp.toString(16).padStart(4, '0'));
    }).join('');
  }
  function unicodeUnescape(s) {
    return String(s).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  /* ---------- MD5（纯 JS 实现） ---------- */
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
  const rotl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
  function md5(input) {
    const bytes = utf8Bytes(input);
    const bitLen = bytes.length * 8;
    const paddedLen = ((bytes.length + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(paddedLen);
    msg.set(bytes);
    msg[bytes.length] = 0x80;
    const dv = new DataView(msg.buffer);
    dv.setUint32(paddedLen - 8, bitLen >>> 0, true);
    dv.setUint32(paddedLen - 4, Math.floor(bitLen / 4294967296) >>> 0, true);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let off = 0; off < paddedLen; off += 64) {
      const M = [];
      for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) >>> 0;
        const shift = S[(Math.floor(i / 16) * 4) + (i % 4)];
        const tmp = D; D = C; C = B;
        B = (B + rotl(F, shift)) >>> 0;
        A = tmp;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    return [a0, b0, c0, d0].map(v => {
      const t = new Uint8Array(4); new DataView(t.buffer).setUint32(0, v, true);
      return Array.from(t).map(b => b.toString(16).padStart(2, '0')).join('');
    }).join('');
  }

  async function sha(algo, input) {
    if (!crypto || !crypto.subtle) throw new Error('当前环境不支持 Web Crypto，请用 localhost 打开');
    const names = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };
    const buf = await crypto.subtle.digest(names[algo] || algo, utf8Bytes(input));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  let CRC32_TABLE = null;
  function crc32Table() {
    if (CRC32_TABLE) return CRC32_TABLE;
    CRC32_TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      CRC32_TABLE[i] = c >>> 0;
    }
    return CRC32_TABLE;
  }
  function crc32(input) {
    const t = crc32Table(); let c = 0xffffffff;
    for (const b of utf8Bytes(input)) c = t[(c ^ b) & 0xff] ^ (c >>> 8);
    return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0').toUpperCase();
  }
  function crc16(input) {
    let crc = 0xffff;
    for (const b of utf8Bytes(input)) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = (crc & 1) ? ((crc >>> 1) ^ 0xa001) : (crc >>> 1);
    }
    return (crc & 0xffff).toString(16).padStart(4, '0').toUpperCase();
  }

  function uuid() {
    const b = new Uint8Array(16);
    if (crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b).map(x => x.toString(16).padStart(2, '0'));
    return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
  }

  /* ---------- 文本/JSON 辅助 ---------- */
  function splitLines(s) { return String(s).replace(/\r\n/g, '\n').split('\n'); }
  function parseJSON(s) {
    try { return { ok: true, value: JSON.parse(s) }; }
    catch (e) {
      const m = /position (\d+)/.exec(e.message);
      let msg = e.message;
      if (m) {
        const p = Number(m[1]);
        msg += '\n出错位置附近：' + JSON.stringify(String(s).slice(Math.max(0, p - 24), p + 24));
      }
      return { ok: false, error: msg };
    }
  }
  function sortKeysDeep(v) {
    if (Array.isArray(v)) return v.map(sortKeysDeep);
    if (v && typeof v === 'object') {
      const out = {};
      Object.keys(v).sort((a, b) => a.localeCompare(b, 'zh-CN')).forEach(k => { out[k] = sortKeysDeep(v[k]); });
      return out;
    }
    return v;
  }
  function deepMerge(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const out = Object.assign({}, a);
      Object.keys(b).forEach(k => { out[k] = (k in out) ? deepMerge(out[k], b[k]) : b[k]; });
      return out;
    }
    return b === undefined ? a : b;
  }

  return {
    tools, byId, register, $, $$, el, escapeHtml, toast, copy, download,
    utf8Bytes, bytesUtf8, base64Encode, base64Decode, base32Encode, base32Decode,
    hexEncode, hexDecode, unicodeEscape, unicodeUnescape,
    md5, sha, crc32, crc16, uuid,
    splitLines, parseJSON, sortKeysDeep, deepMerge
  };
})();
