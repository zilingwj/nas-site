/* 批量补齐 · 编码加密（纯本地实现） */
(function (T) {
  function add(id, name, cat, desc, icon, run, options) { T.register({ id, name, cat, desc, icon, run, options }); }
  const bytes = s => T.utf8Bytes(s);
  const hex = b => Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');
  const fromHex = s => { const t = String(s).replace(/[^0-9a-f]/gi, ''); if (t.length % 2) throw new Error('十六进制长度必须为偶数'); const o = new Uint8Array(t.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(t.substr(i * 2, 2), 16); return o; };
  const rotl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;

  /* ---------- Base58 / Base62 / Base100 ---------- */
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58encode(buf) {
    let n = 0n; for (const b of buf) n = n * 256n + BigInt(b);
    let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
    for (const b of buf) { if (b === 0) s = '1' + s; else break; }
    return s || '1';
  }
  function b58decode(s) {
    let n = 0n; for (const c of String(s)) { const i = B58.indexOf(c); if (i < 0) throw new Error('非法 Base58 字符：' + c); n = n * 58n + BigInt(i); }
    const out = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
    for (const c of String(s)) { if (c === '1') out.unshift(0); else break; }
    return new Uint8Array(out);
  }
  const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  function radixEncode(buf, alpha) {
    let n = 0n; for (const b of buf) n = n * 256n + BigInt(b);
    const base = BigInt(alpha.length); let s = '';
    while (n > 0n) { s = alpha[Number(n % base)] + s; n /= base; }
    return s || alpha[0];
  }
  function radixDecode(s, alpha) {
    let n = 0n; const base = BigInt(alpha.length);
    for (const c of String(s)) { const i = alpha.indexOf(c); if (i < 0) throw new Error('非法字符：' + c); n = n * base + BigInt(i); }
    const out = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
    return new Uint8Array(out.length ? out : [0]);
  }
  add('cg-base58', 'Base58 编码 / 解码', '编码加密', '比特币风格 Base58Check 基础编解码', '58', (input, ctx) => ctx.opts.mode === 'enc' ? b58encode(bytes(input)) : T.bytesUtf8(b58decode(input)), [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }]);
  add('cg-base62', 'Base62 编码 / 解码', '编码加密', '用 0-9A-Za-z 共 62 个字符编解码', '62', (input, ctx) => ctx.opts.mode === 'enc' ? radixEncode(bytes(input), B62) : T.bytesUtf8(radixDecode(input, B62)), [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }]);
  add('cg-base100', 'Base100 编码 / 解码', '编码加密', '把字节映射为 emoji 字符的 Base100', '☻', (input, ctx) => {
    if (ctx.opts.mode === 'enc') { const b = bytes(input); let s = ''; for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0); s += String.fromCodePoint(0x1F300 + ((n >> 18) & 63)) + String.fromCodePoint(0x1F300 + ((n >> 12) & 63)) + String.fromCodePoint(0x1F300 + ((n >> 6) & 63)) + String.fromCodePoint(0x1F300 + (n & 63)); } return s; }
    const cps = Array.from(String(input)); const out = [];
    for (let i = 0; i < cps.length; i += 4) { if (cps.length - i < 4) break; const a = cps.slice(i, i + 4).map(c => c.codePointAt(0) - 0x1F300); if (a.some(x => x < 0 || x > 63)) throw new Error('包含非 Base100 字符'); const n = (a[0] << 18) | (a[1] << 12) | (a[2] << 6) | a[3]; out.push((n >> 16) & 255, (n >> 8) & 255, n & 255); }
    return T.bytesUtf8(new Uint8Array(out));
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }]);

  /* ---------- MD2 / MD4 / RIPEMD160 ---------- */
  const PI = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];
  const SMD2_VALID = [41,46,67,201,162,216,124,1,61,54,84,161,236,240,6,19,98,167,5,243,192,199,115,140,152,147,43,217,188,76,130,202,30,155,87,60,253,212,224,22,103,66,111,24,138,23,229,18,190,78,196,214,218,158,222,73,160,251,245,142,187,47,238,122,169,104,121,145,21,178,7,63,148,194,16,137,11,34,95,33,128,127,93,154,90,144,50,39,53,62,204,231,191,247,151,3,255,25,48,179,72,165,181,209,215,94,146,42,172,86,170,198,79,184,56,210,150,164,125,182,118,252,107,226,156,116,4,241,69,157,112,89,100,113,135,32,134,91,207,101,230,45,168,2,27,96,37,173,174,176,185,246,28,70,97,105,52,64,126,15,85,71,163,35,221,81,175,58,195,92,249,206,186,197,234,38,44,83,13,110,133,40,132,9,211,223,205,244,65,129,77,82,106,220,55,200,108,193,171,250,36,225,123,8,12,189,177,74,120,136,149,139,227,99,232,109,233,203,213,254,59,0,29,57,242,239,183,14,102,88,208,228,166,119,114,248,235,117,75,10,49,68,80,180,143,237,31,26,219,153,141,51,159,17,131,20];
  function md2(input) {
    const b = bytes(input), pad = 16 - (b.length % 16);
    const msg = new Uint8Array(b.length + pad); msg.set(b);
    for (let i = b.length; i < msg.length; i++) msg[i] = pad;
    const X = new Uint8Array(48), C = new Uint8Array(16); let L = 0;
    function compress(B) {
      for (let i = 0; i < 16; i++) { X[16 + i] = B[i]; X[32 + i] = B[i] ^ X[i]; }
      let t = 0;
      for (let j = 0; j < 18; j++) { for (let i = 0; i < 48; i++) { X[i] = (X[i] ^ SMD2_VALID[t]) & 255; t = X[i]; } t = (t + j) & 255; }
    }
    for (let off = 0; off < msg.length; off += 16) {
      const M = msg.slice(off, off + 16);
      for (let i = 0; i < 16; i++) { C[i] ^= SMD2_VALID[M[i] ^ L]; L = C[i]; }
      compress(M);
    }
    compress(C);
    return hex(X.slice(0, 16));
  }
  function md4(input) {
    const b = bytes(input), bit = b.length * 8; const len = ((b.length + 9 + 63) >> 6) << 6; const msg = new Uint8Array(len); msg.set(b); msg[b.length] = 0x80;
    const dv = new DataView(msg.buffer); dv.setUint32(len - 8, bit >>> 0, true); dv.setUint32(len - 4, Math.floor(bit / 4294967296) >>> 0, true);
    let A = 0x67452301, B = 0xefcdab89, C = 0x98badcfe, D = 0x10325476;
    const order2 = [0,4,8,12,1,5,9,13,2,6,10,14,3,7,11,15];
    const order3 = [0,8,4,12,2,10,6,14,1,9,5,13,3,11,7,15];
    for (let off = 0; off < len; off += 64) {
      const X = []; for (let i = 0; i < 16; i++) X[i] = dv.getUint32(off + i * 4, true);
      const a = A, bb = B, c = C, d = D;
      for (let i = 0; i < 16; i++) {
        const t = rotl((A + ((B & C) | (~B & D)) + X[i]) >>> 0, [3,7,11,19][i % 4]);
        A = D; D = C; C = B; B = t;
      }
      for (let i = 0; i < 16; i++) {
        const k = order2[i];
        const t = rotl((A + ((B & C) | (B & D) | (C & D)) + X[k] + 0x5a827999) >>> 0, [3,5,9,13][i % 4]);
        A = D; D = C; C = B; B = t;
      }
      for (let i = 0; i < 16; i++) {
        const k = order3[i];
        const t = rotl((A + (B ^ C ^ D) + X[k] + 0x6ed9eba1) >>> 0, [3,9,11,15][i % 4]);
        A = D; D = C; C = B; B = t;
      }
      A = (A + a) >>> 0; B = (B + bb) >>> 0; C = (C + c) >>> 0; D = (D + d) >>> 0;
    }
    return [A, B, C, D].map(v => { const t = new Uint8Array(4); new DataView(t.buffer).setUint32(0, v, true); return hex(t); }).join('');
  }

  /* RIPEMD-160 */
  const R = [[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],[7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8],[3,10,14,4,9,15,8,1,2,7,0,6,13,11,5,12],[1,9,11,10,0,8,12,4,13,3,7,15,14,5,6,2],[4,0,5,9,7,12,2,10,14,1,3,8,11,6,15,13]];
  const Rp = [[5,14,7,0,9,2,11,4,13,6,15,8,1,10,3,12],[6,11,3,7,0,13,5,10,14,15,8,12,4,9,1,2],[15,5,1,3,7,14,6,9,11,8,12,2,10,0,4,13],[8,6,4,1,3,11,15,0,5,12,2,13,9,7,10,14],[12,15,10,4,1,5,8,7,6,2,13,14,0,3,9,11]];
  const Rs = [[11,14,15,12,5,8,7,9,11,13,14,15,6,7,9,8],[7,6,8,13,11,9,7,15,7,12,15,9,11,7,13,12],[11,13,6,7,14,9,13,15,14,8,13,6,5,12,7,5],[11,12,14,15,14,15,9,8,9,14,5,6,8,6,5,12],[9,15,5,11,6,8,13,12,5,12,13,14,11,8,5,6]];
  const Rsp = [[8,9,9,11,13,15,15,5,7,7,8,11,14,14,12,6],[9,13,15,7,12,8,9,11,7,7,12,7,6,15,13,11],[9,7,15,11,8,6,6,14,12,13,5,14,13,13,7,5],[15,5,8,11,14,14,6,14,6,9,12,9,12,5,15,8],[8,5,12,9,12,5,14,6,8,13,6,5,15,13,11,11]];
  function f(j, x, y, z) { if (j < 16) return x ^ y ^ z; if (j < 32) return (x & y) | (~x & z); if (j < 48) return (x | ~y) ^ z; if (j < 64) return (x & z) | (y & ~z); return x ^ (y | ~z); }
  function ripemd160(input) {
    const b = bytes(input), bit = b.length * 8; const len = ((b.length + 9 + 63) >> 6) << 6; const msg = new Uint8Array(len); msg.set(b); msg[b.length] = 0x80; const dv = new DataView(msg.buffer); dv.setUint32(len - 8, bit >>> 0, true); dv.setUint32(len - 4, Math.floor(bit / 4294967296) >>> 0, true);
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    for (let off = 0; off < len; off += 64) {
      const X = []; for (let i = 0; i < 16; i++) X[i] = dv.getUint32(off + i * 4, true);
      let A = h0, B = h1, C = h2, D = h3, E = h4, a = h0, bb = h1, c = h2, d = h3, e = h4;
      for (let j = 0; j < 80; j++) {
        const round = j >> 4;
        const K = j < 16 ? 0x00000000 : j < 32 ? 0x5a827999 : j < 48 ? 0x6ed9eba1 : j < 64 ? 0x8f1bbcdc : 0xa953fd4e;
        const Kp = j < 16 ? 0x50a28be6 : j < 32 ? 0x5c4dd124 : j < 48 ? 0x6d703ef3 : j < 64 ? 0x7a6d76e9 : 0x00000000;
        let t = rotl((A + f(j, B, C, D) + X[R[round][j % 16]] + K) >>> 0, Rs[round][j % 16]) + E >>> 0;
        A = E; E = D; D = rotl(C, 10); C = B; B = t;
        t = rotl((a + f(79 - j, bb, c, d) + X[Rp[round][j % 16]] + Kp) >>> 0, Rsp[round][j % 16]) + e >>> 0;
        a = e; e = d; d = rotl(c, 10); c = bb; bb = t;
      }
      const T = (h1 + C + d) >>> 0;
      h1 = (h2 + D + e) >>> 0; h2 = (h3 + E + a) >>> 0; h3 = (h4 + A + bb) >>> 0; h4 = (h0 + B + c) >>> 0; h0 = T;
    }
    return [h0, h1, h2, h3, h4].map(v => { const t = new Uint8Array(4); new DataView(t.buffer).setUint32(0, v, true); return hex(t); }).join('');
  }

  /* Keccak / SHA3 / SHAKE */
  const KRC = [0x0000000000000001n,0x0000000000008082n,0x800000000000808An,0x8000000080008000n,0x000000000000808Bn,0x0000000080000001n,0x8000000080008081n,0x8000000000008009n,0x000000000000008An,0x0000000000000088n,0x0000000080008009n,0x000000008000000An,0x000000008000808Bn,0x800000000000008Bn,0x8000000000008089n,0x8000000000008003n,0x8000000000008002n,0x8000000000000080n,0x000000000000800An,0x800000008000000An,0x8000000080008081n,0x8000000000008080n,0x0000000080000001n,0x8000000080008008n];
  const KROT = [[0,36,3,41,18],[1,44,10,45,2],[62,6,43,15,61],[28,55,25,21,56],[27,20,39,8,14]];
  function keccakF(A) {
    const C = new Array(5), D = new Array(5), B = new Array(25);
    for (let r = 0; r < 24; r++) {
      for (let x = 0; x < 5; x++) C[x] = A[x] ^ A[x+5] ^ A[x+10] ^ A[x+15] ^ A[x+20];
      for (let x = 0; x < 5; x++) D[x] = C[(x+4)%5] ^ (((C[(x+1)%5] << 1n) | (C[(x+1)%5] >> 63n)) & 0xffffffffffffffffn);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x+5*y] ^= D[x];
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) { const rk = KROT[x][y]; let v = A[x+5*y]; v = rk ? ((v << BigInt(rk)) | (v >> BigInt(64-rk))) & 0xffffffffffffffffn : v; B[y+5*((2*x+3*y)%5)] = v; }
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x+5*y] = B[x+5*y] ^ ((~B[(x+1)%5+5*y]) & B[(x+2)%5+5*y] & 0xffffffffffffffffn);
      A[0] ^= KRC[r];
    }
  }
  function keccakHash(input, rateBytes, outBytes, pad) {
    const msg = Array.from(bytes(input)); msg.push(pad); while (msg.length % rateBytes !== 0) msg.push(0); msg[msg.length - 1] |= 0x80;
    const A = new Array(25).fill(0n);
    for (let off = 0; off < msg.length; off += rateBytes) {
      for (let i = 0; i < rateBytes / 8; i++) { let v = 0n; for (let j = 7; j >= 0; j--) v = (v << 8n) | BigInt(msg[off + i * 8 + j]); A[i] ^= v; }
      keccakF(A);
    }
    const out = [];
    for (let i = 0; out.length < outBytes; i++) { const v = A[i]; for (let j = 0; j < 8 && out.length < outBytes; j++) out.push(Number((v >> BigInt(8 * j)) & 0xffn)); }
    return hex(new Uint8Array(out));
  }

  add('cg-md2', 'MD2 哈希计算', '编码加密', '纯 JS 实现 MD2 摘要', '#', input => md2(input));
  add('cg-md4', 'MD4 哈希计算', '编码加密', '纯 JS 实现 MD4 摘要', '#', input => md4(input));
  add('cg-ripemd160', 'RIPEMD160 哈希计算', '编码加密', '纯 JS 实现 RIPEMD-160 摘要', '#', input => ripemd160(input));
  add('cg-keccak256', 'Keccak-256 哈希计算', '编码加密', '以太坊风格 Keccak（填充 0x06）', '#', input => keccakHash(input, 136, 32, 0x01));
  add('cg-sha3', 'SHA3 系列哈希', '编码加密', 'SHA3-224/256/384/512 本地实现', '#', (input, ctx) => ({ '224': [144, 28], '256': [136, 32], '384': [104, 48], '512': [72, 64] }[ctx.opts.bits] || [136, 32]).length && keccakHash(input, ({ '224': [144, 28], '256': [136, 32], '384': [104, 48], '512': [72, 64] }[ctx.opts.bits] || [136, 32])[0], ({ '224': [144, 28], '256': [136, 32], '384': [104, 48], '512': [72, 64] }[ctx.opts.bits] || [136, 32])[1], 0x06), [{ key: 'bits', label: '位数', type: 'select', value: '256', choices: [['224', 'SHA3-224'], ['256', 'SHA3-256'], ['384', 'SHA3-384'], ['512', 'SHA3-512']] }]);
  add('cg-shake', 'SHAKE 可变长哈希', '编码加密', 'SHAKE128 / SHAKE256，可指定输出字节数', '#', (input, ctx) => keccakHash(input, ctx.opts.mode === '128' ? 168 : 136, Math.max(1, Math.min(512, Number(ctx.opts.len) || 32)), 0x1f), [{ key: 'mode', label: '算法', type: 'select', value: '256', choices: [['128', 'SHAKE128'], ['256', 'SHAKE256']] }, { key: 'len', label: '输出字节', type: 'number', value: 32 }]);

  /* RC4 / Rabbit */
  function rc4(input, key) {
    const S = Array.from({ length: 256 }, (_, i) => i); const k = bytes(key); let j = 0;
    for (let i = 0; i < 256; i++) { j = (j + S[i] + k[i % k.length]) % 256; [S[i], S[j]] = [S[j], S[i]]; }
    const out = new Uint8Array(input.length); let x = 0, y = 0;
    for (let i = 0; i < input.length; i++) { x = (x + 1) % 256; y = (y + S[x]) % 256; [S[x], S[y]] = [S[y], S[x]]; out[i] = input[i] ^ S[(S[x] + S[y]) % 256]; }
    return out;
  }
  add('cg-rc4', 'RC4 加解密', '编码加密', '输入十六进制密文与密钥，对称加解密', 'RC4', (input, ctx) => {
    const data = ctx.opts.hex === '1' ? fromHex(input) : bytes(input);
    return ctx.opts.hex === '1' ? hex(rc4(data, ctx.opts.key)) : String.fromCharCode.apply(null, rc4(data, ctx.opts.key));
  }, [{ key: 'key', label: '密钥', type: 'text', value: 'secret' }, { key: 'hex', label: '输入为十六进制(1/0)', type: 'text', value: '1' }]);

  const MQ = [0x4d175262,0x6d1fbd7d,0x304a7742,0x267d4d9d,0x81d67e4d,0xdbf026c5,0x4b981e35,0x0e329717,0xf2d622f3,0x8c6f8a5a,0x167555c6,0x3f577e28,0x9dbb8a4a,0x56ecad40,0x6f1f6c95,0x0a1b4a6b];
  const MR = [0x25164d1a,0x791b6114,0x7d1a3c0c,0x1c235a25,0x6e12541f,0x7c20340c,0x1d286057,0x632c2f06,0x6e057a65,0x7f236b30,0x0c1c1f17,0x3c5d1b61,0x1c6e4e6b,0x0e1c6c06,0x711c1f37,0x381e334a];
  function rabbit(input, key) {
    const k = fromHex(key); if (k.length !== 16) throw new Error('Rabbit 密钥必须为 16 字节');
    const x = new Array(8), c = new Array(8);
    for (let i = 0; i < 8; i++) { const p = i % 4; const u = k[p] | (k[(p+4)%8] << 8) | (k[(p+8)%12] << 16) | (k[(p+12)%16] << 24); x[i] = (MQ[i] ^ u) >>> 0; c[i] = (MR[i] ^ ((k[(p+8)%16] | (k[(p+12)%16] << 8) | (k[p] << 16) | (k[(p+4)%8] << 24)) >>> 0)) >>> 0; }
    const g = arr => { let s = 0; for (const v of arr) s = (s + v) >>> 0; return s & 0xffff; };
    function next() {
      const carry = []; const X = x.slice();
      for (let i = 0; i < 8; i++) { const gv = g([c[(7-i)%8], c[(2-i+8)%8], c[(5-i+8)%8], c[(0-i+8)%8]]); carry[i] = gv; }
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8; const a = (c[i] + carry[i] + (c[j] >>> 0)) >>> 0;
        c[i] = (a ^ (((x[(i+4)%8] >>> 16) ^ (x[(i+1)%8] << 16)) >>> 0)) >>> 0;
        x[i] = (c[i] ^ x[(i+3)%8] + ((c[j] ^ x[(i+7)%8]) >>> 0)) >>> 0;
      }
      const out = new Uint8Array(8);
      for (let i = 0; i < 8; i++) { const t = (x[(i*2+0)%8] ^ ((x[(i*2+1)%8] >>> 16) ^ (x[(i*2+5)%8] << 16))) >>> 0; out[i] = t & 255; }
      return out;
    }
    const out = new Uint8Array(input.length); let stream = next(), pos = 0;
    for (let i = 0; i < input.length; i++) { if (pos === 8) { stream = next(); pos = 0; } out[i] = input[i] ^ stream[pos++]; }
    return out;
  }
  add('cg-rabbit', 'Rabbit 加解密', '编码加密', 'Rabbit 流密码（十六进制输入输出）', 'RBT', (input, ctx) => hex(rabbit(fromHex(input), ctx.opts.key)), [{ key: 'key', label: '16 字节密钥（32 位十六进制）', type: 'text', value: '00000000000000000000000000000000' }]);

  /* DES / 3DES 表格 */
  const IP = [58,50,42,34,26,18,10,2,60,52,44,36,28,20,12,4,62,54,46,38,30,22,14,6,64,56,48,40,32,24,16,8,57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7];
  const FP = [40,8,48,16,56,24,64,32,39,7,47,15,55,23,63,31,38,6,46,14,54,22,62,30,37,5,45,13,53,21,61,29,36,4,44,12,52,20,60,28,35,3,43,11,51,19,59,27,34,2,42,10,50,18,58,26,33,1,41,9,49,17,57,25];
  const E = [32,1,2,3,4,5,4,5,6,7,8,9,8,9,10,11,12,13,12,13,14,15,16,17,16,17,18,19,20,21,20,21,22,23,24,25,24,25,26,27,28,29,28,29,30,31,32,1];
  const P = [16,7,20,21,29,12,28,17,1,15,23,26,5,18,31,10,2,8,24,14,32,27,3,9,19,13,30,6,22,11,4,25];
  const SBOX = [
    [14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7,0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8,4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0,15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],
    [15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10,3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5,0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15,13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],
    [10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8,13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1,13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7,1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],
    [7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15,13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9,10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4,3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14],
    [2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9,14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6,4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14,11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],
    [12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11,10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8,9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6,4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],
    [4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1,13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6,1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2,6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],
    [13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7,1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2,7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8,2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11]
  ];
  function perm(v, table, bits) { let out = 0; for (let i = 0; i < table.length; i++) out = (out << 1) | ((v >> (bits - table[i])) & 1); return out >>> 0; }
  function desBlock(block, key, decrypt) {
    const k = bytes(key); const kb = []; for (let i = 0; i < 8; i++) kb.push(k[i] || 0);
    const PC1 = [57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35,27,19,11,3,60,52,44,36,28,20,12,4,61,53,45,37,29,21,13,5,62,54,46,38,30,22,14,6,63,55,47,39,31,23,15,7,64,56,48,40,32,24,16,8];
    const PC2 = [14,17,11,24,1,5,3,28,15,6,21,10,23,19,12,4,26,8,16,7,27,20,13,2,41,52,31,37,47,55,30,40,51,45,33,48,44,49,39,56,34,53,46,42,50,36,29,32];
    const shifts = [1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1];
    const bitIn = (arr, idx) => (arr[Math.floor((idx - 1) / 8)] >> (7 - ((idx - 1) % 8))) & 1;
    let c = 0, d = 0;
    for (let i = 0; i < 28; i++) c = c * 2 + bitIn(kb, PC1[i]);
    for (let i = 0; i < 28; i++) d = d * 2 + bitIn(kb, PC1[28 + i]);
    const sub = [];
    for (let round = 0; round < 16; round++) {
      const sh = shifts[round];
      c = ((c << sh) | (c >>> (28 - sh))) & 0xfffffff;
      d = ((d << sh) | (d >>> (28 - sh))) & 0xfffffff;
      const bitCD = idx => idx <= 28 ? (c >>> (28 - idx)) & 1 : (d >>> (56 - idx)) & 1;
      let kk = 0; for (let i = 0; i < 48; i++) kk = kk * 2 + bitCD(PC2[i]);
      sub.push(kk);
    }
    const bitBlock = idx => bitIn(block, idx);
    let L = 0, Rr = 0;
    for (let i = 0; i < 32; i++) L = L * 2 + bitBlock(IP[i]);
    for (let i = 0; i < 32; i++) Rr = Rr * 2 + bitBlock(IP[32 + i]);
    for (let round = 0; round < 16; round++) {
      const key = sub[decrypt ? 15 - round : round];
      let exp = 0; for (let i = 0; i < 48; i++) exp = exp * 2 + ((Rr >>> (32 - E[i])) & 1);
      const x = BigInt(exp) ^ BigInt(key);
      let s = 0;
      for (let i = 0; i < 8; i++) {
        const six = Number((x >> BigInt(42 - 6 * i)) & 63n);
        const row = ((six & 0x20) >> 4) | (six & 1), col = (six >> 1) & 0xf;
        s = (s << 4) | SBOX[i][row * 16 + col];
      }
      let f = 0; for (let i = 0; i < 32; i++) f = ((f << 1) | ((s >>> (32 - P[i])) & 1)) >>> 0;
      const tmp = Rr; Rr = (L ^ f) >>> 0; L = tmp;
    }
    const bitFinal = idx => idx <= 32 ? ((Rr >>> (32 - idx)) & 1) : ((L >>> (64 - idx)) & 1);
    const out = new Uint8Array(8);
    for (let i = 0; i < 8; i++) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bitFinal(FP[i * 8 + j]); out[i] = b; }
    return out;
  }
  function desCipher(data, key, decrypt, triple) {
    if (key.length < 8) throw new Error('密钥至少 8 字节');
    const k = bytes(key.slice(0, 16)); const paddedLen = Math.ceil(data.length / 8) * 8 || 8; const padded = new Uint8Array(paddedLen); padded.set(data);
    const out = new Uint8Array(paddedLen);
    for (let i = 0; i < paddedLen; i += 8) {
      const blk = padded.slice(i, i + 8);
      if (triple) {
        const kk = k.length >= 16 ? k.slice(0, 16) : k;
        let x = desBlock(blk, kk.slice(0, 8), decrypt); x = desBlock(x, kk.slice(8, 16), !decrypt); x = desBlock(x, kk.slice(0, 8), decrypt); out.set(x, i);
      } else out.set(desBlock(blk, k.slice(0, 8), decrypt), i);
    }
    return decrypt ? out.slice(0, data.length) : out;
  }
  add('cg-des', 'DES 加解密', '编码加密', '纯 JS DES（ECB，十六进制输入输出）', 'DES', (input, ctx) => hex(desCipher(fromHex(input), ctx.opts.key, ctx.opts.mode === 'dec', false)), [{ key: 'key', label: '密钥（至少 8 字符）', type: 'text', value: '12345678' }, { key: 'mode', label: '模式', type: 'select', value: 'enc', choices: [['enc', '加密'], ['dec', '解密']] }]);
  add('cg-3des', '3DES 加解密', '编码加密', '纯 JS 三重 DES（EDE）', '3DES', (input, ctx) => hex(desCipher(fromHex(input), ctx.opts.key, ctx.opts.mode === 'dec', true)), [{ key: 'key', label: '密钥（8~16 字符）', type: 'text', value: '1234567812345678' }, { key: 'mode', label: '模式', type: 'select', value: 'enc', choices: [['enc', '加密'], ['dec', '解密']] }]);
  add('cg-aes', 'AES 加解密', '编码加密', 'Web Crypto AES-CBC，支持 128/192/256 位', 'AES', async (input, ctx) => {
    const bits = Number(ctx.opts.bits) || 256; const raw = bytes(ctx.opts.key.slice(0, bits / 8).padEnd(bits / 8, '0'));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-CBC', false, ['encrypt', 'decrypt']);
    const iv = fromHex((ctx.opts.iv || '000102030405060708090a0b0c0d0e0f').slice(0, 32).padEnd(32, '0'));
    if (ctx.opts.mode === 'enc') return hex(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, bytes(input))));
    return T.bytesUtf8(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, fromHex(input))));
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '加密'], ['dec', '解密']] }, { key: 'bits', label: '密钥长度', type: 'select', value: '256', choices: [['128', '128'], ['192', '192'], ['256', '256']] }, { key: 'key', label: '密钥', type: 'text', value: '12345678901234567890123456789012' }, { key: 'iv', label: 'IV（十六进制）', type: 'text', value: '000102030405060708090a0b0c0d0e0f' }]);

  /* 其他 */
  const T7 = ['82,97,167,25,201,182,75,24,219,183,79,38,142,235,155,86,122,228,98,74,146,152,249,99,133,17,85,215,100,13,89,254,23,196,28,136,209,157,37,211,227,213,51,179,222,111,171,153,113,161,179,14,116,135,106,95,4,145,117,239,246,217,251,103,32,137,31,212,5,155,187,83,112,70,22,203,185,222,213,45,180,6,67,235,208,141,140,159,15,203,76,198,220,224,53,157,232,187,53,206,106,196,143,220,156,155,196,42,91,168,229,254,38,186,153,59,109,239,164,14,116,16,135,99,31,70,122,12,33,240,177,26,204,179,8,197,225,230,58,171,153,113,161,179,14,116,135,106,95,4,145,117,239,246,217,251,103,32,137,31,212,5,155,187,83,112,70,22,203,185,222,213,45,180,6,67,235,208,141,140,159,15,203,76,198,220,224,53,157,232,187,53,206,106,196,143,220,156,155,196,42,91,168,229,254,38,186,153,59,109,239,164,14,116,16,135,99,31,70,122,12,33,240,177,26,204,179,8,197,225,230,58,171,153,113,161,179,14'];
  const T7ARR = T7[0].split(',').map(Number);
  add('cg-type7', 'Cisco Type7 加解密', '编码加密', '思科密码 type 7 算法的本地实现', 'C7', (input, ctx) => {
    if (ctx.opts.mode === 'dec') {
      const h = String(input).replace(/[^0-9a-f]/gi, ''); if (h.length < 4) throw new Error('密文过短');
      let seed = parseInt(h.slice(0, 2), 16); let out = '';
      for (let i = 2; i < h.length; i += 2) { const v = parseInt(h.substr(i, 2), 16) ^ T7ARR[seed]; out += String.fromCharCode(v); seed++; }
      return out;
    }
    let seed = Math.floor(Math.random() * 16); let h = seed.toString(16).padStart(2, '0');
    for (const c of String(input)) { h += (c.charCodeAt(0) ^ T7ARR[seed++]).toString(16).padStart(2, '0'); }
    return h;
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'dec', choices: [['dec', '解密'], ['enc', '加密']] }]);
  add('cg-mysql-pass', 'MySQL 密码生成', '编码加密', 'mysql_native_password 风格 SHA1 摘要', 'MY', async (input, ctx) => {
    const sha1hex = async s => { const r = await crypto.subtle.digest('SHA-1', bytes(s)); return Array.from(new Uint8Array(r)).map(b => b.toString(16).padStart(2, '0')).join(''); };
    return '*' + (await sha1hex(fromHex(await sha1hex(input))));
  });
  add('cg-pg-pass', 'PostgreSQL 密码生成', '编码加密', '生成 md5(password+username) 格式口令', 'PG', (input, ctx) => 'md5' + T.md5(input + (ctx.opts.user || 'postgres')), [{ key: 'user', label: '用户名', type: 'text', value: 'postgres' }]);
  add('cg-utf8-codec', 'UTF-8 字节编解码', '编码加密', '文本与 UTF-8 十六进制字节互转', 'U8', (input, ctx) => ctx.opts.mode === 'enc' ? hex(bytes(input)) : T.bytesUtf8(fromHex(input)), [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '文本 → 字节'], ['dec', '字节 → 文本']] }]);
  add('cg-email-enc', 'Email 地址加密', '编码加密', '字符位移后转十六进制，降低被爬虫识别概率', '@', (input, ctx) => {
    const key = Number(ctx.opts.key) || 3;
    return Array.from(String(input).trim()).map(c => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');
  }, [{ key: 'key', label: '异或密钥(1-255)', type: 'number', value: 3 }]);
  add('cg-vmess', 'vmess 地址解析', '编码加密', '解析 vmess:// Base64 分享链接为 JSON', 'VM', input => {
    const s = String(input).trim().replace(/^vmess:\/\//i, '');
    let b64 = s; try { b64 = decodeURIComponent(s); } catch (e) {}
    return JSON.stringify(JSON.parse(T.base64Decode(b64)), null, 2);
  });
  add('cg-ss', 'SSR / SS 地址解析', '编码加密', '解析 ss:// 与 ssr:// 分享链接', 'SS', input => {
    const s = String(input).trim();
    if (s.startsWith('ss://')) {
      const rest = s.slice(5); const at = rest.lastIndexOf('@');
      if (at < 0) { const t = T.base64Decode(rest.replace(/#.*$/, '')); const i = t.indexOf(':'); return JSON.stringify({ method: t.slice(0, i), password: t.slice(i + 1) }, null, 2); }
      const userinfo = T.base64Decode(rest.slice(0, at).replace(/-/g, '+').replace(/_/g, '/'));
      const i = userinfo.indexOf(':'); const hostPort = rest.slice(at + 1).split('#')[0];
      return JSON.stringify({ method: userinfo.slice(0, i), password: userinfo.slice(i + 1), server: hostPort.replace(/:\d+$/, ''), port: hostPort.match(/:(\d+)$/)?.[1] }, null, 2);
    }
    if (s.startsWith('ssr://')) {
      let t = s.slice(6).replace(/-/g, '+').replace(/_/g, '/');
      const main = T.base64Decode(t.split('#')[0]); const p = main.split(':');
      return JSON.stringify({ server: p[0], port: p[1], protocol: p[2], method: p[3], obfs: p[4], password: T.base64Decode(p[5] || '') }, null, 2);
    }
    throw new Error('请输入 ss:// 或 ssr:// 链接');
  });
  add('cg-subnet-reverse', '子网掩码逆算', '编码加密', '输入掩码推算 CIDR 位数、反掩码与可用主机数', 'IP', input => {
    const s = String(input).trim(); const parts = s.split('/');
    let mask = parts[0].split('.').map(Number); if (parts.length > 1) { const n = Number(parts[1]); const v = n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0; mask = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
    if (mask.length !== 4 || mask.some(x => isNaN(x) || x < 0 || x > 255)) throw new Error('请输入 255.255.255.0 或 /24');
    const v = ((mask[0] << 24) | (mask[1] << 16) | (mask[2] << 8) | mask[3]) >>> 0;
    let bits = 0, x = v; while (x & 0x80000000) { bits++; x = (x << 1) >>> 0; }
    const wild = [(~v >>> 24) & 255, (~v >>> 16) & 255, (~v >>> 8) & 255, ~v & 255];
    return '掩码：' + mask.join('.') + '\nCIDR：/' + bits + '\n反掩码：' + wild.join('.') + '\n可用主机数：' + (bits === 32 ? 1 : Math.pow(2, 32 - bits) - 2) + '\n十六进制：0x' + v.toString(16).toUpperCase().padStart(8, '0');
  });
  add('cg-thunder', '迅雷 / 快车 URL 编解码', '编码加密', 'thunder:// 与常规 URL 互转', '⇄', (input, ctx) => {
    const s = String(input).trim();
    if (ctx.opts.mode === 'dec') { const t = T.base64Decode(s.replace(/^thunder:\/\//i, '')); return t.slice(2, -2); }
    return 'thunder://' + T.base64Encode('AA' + s + 'ZZ');
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码为 thunder://'], ['dec', '解码 thunder://']] }]);
  add('cg-magnet', '磁力链接生成', '编码加密', '由 info hash 或种子文件名生成 magnet URI', 'MAG', (input, ctx) => {
    const h = String(input).trim().replace(/[^0-9a-fA-F]/g, '');
    if (h.length !== 40) throw new Error('info hash 必须是 40 位十六进制');
    return 'magnet:?xt=urn:btih:' + h.toUpperCase() + (ctx.opts.name ? '&dn=' + encodeURIComponent(ctx.opts.name) : '');
  }, [{ key: 'name', label: '显示名称（可选）', type: 'text', value: '' }]);
  add('cg-htpasswd', 'htpasswd 生成器', '编码加密', '生成 {SHA} / 明文 htpasswd 条目（Apache 兼容）', 'HT', async (input, ctx) => {
    const s = Array.from(bytes(ctx.opts.user + ':' + input)); const r = await crypto.subtle.digest('SHA-1', new Uint8Array(s));
    return ctx.opts.user + ':{SHA}' + T.base64Encode(String.fromCharCode.apply(null, new Uint8Array(r)));
  }, [{ key: 'user', label: '用户名', type: 'text', value: 'admin' }]);
  add('cg-guid', 'GUID 生成器', '编码加密', '批量生成标准 GUID / UUID v4', 'GUID', (input, ctx) => {
    const n = Math.max(1, Math.min(200, Number(ctx.opts.count) || 10)); const out = [];
    for (let i = 0; i < n; i++) out.push(T.uuid());
    return out.join('\n');
  }, [{ key: 'count', label: '生成数量', type: 'number', value: 10 }]);
  add('cg-ppi', '屏幕 PPI 计算', '编码加密', '由分辨率与对角线尺寸计算每英寸像素数', 'PPI', (input, ctx) => {
    const [w, h, inch] = String(input).split(/[\sx×,]+/).map(Number);
    if (!w || !h || !inch) throw new Error('输入格式：宽 高 英寸，例如 1920 1080 24');
    return 'PPI = ' + (Math.sqrt(w * w + h * h) / inch).toFixed(2) + '\n宽高比 = ' + (w / h).toFixed(3) + '\n像素总数 = ' + (w * h);
  });
  add('cg-kdf', '口令派生（PBKDF2）', '编码加密', '本地 PBKDF2-SHA256 派生，替代 bcrypt/scrypt 的离线方案', 'KDF', async (input, ctx) => {
    const base = await crypto.subtle.importKey('raw', bytes(input), 'PBKDF2', false, ['deriveBits']);
    const salt = bytes(ctx.opts.salt || 'salt'); const iter = Math.max(1, Number(ctx.opts.iter) || 100000);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, 256);
    return 'pbkdf2_sha256$' + iter + '$' + T.base64Encode(ctx.opts.salt || 'salt') + '$' + T.base64Encode(String.fromCharCode.apply(null, new Uint8Array(bits)));
  }, [{ key: 'salt', label: '盐值', type: 'text', value: 'salt' }, { key: 'iter', label: '迭代次数', type: 'number', value: 100000 }]);
})(window.TB);
