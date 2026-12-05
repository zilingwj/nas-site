/* 编码 / 加密工具集 · 纯本地 */
(function (T) {
  T.register({
    id: 'base64', name: 'Base64 编码 / 解码', cat: '编码加密', icon: '64',
    desc: 'UTF-8 安全的 Base64 互转，支持中文',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }],
    run(input, ctx) { return ctx.opts.mode === 'enc' ? T.base64Encode(input) : T.base64Decode(input); }
  });

  T.register({
    id: 'base32', name: 'Base32 编码 / 解码', cat: '编码加密', icon: '32',
    desc: 'A-Z2-7 字母表 Base32 互转',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }],
    run(input, ctx) { return ctx.opts.mode === 'enc' ? T.base32Encode(input) : T.base32Decode(input); }
  });

  T.register({
    id: 'hex-codec', name: '十六进制编码 / 解码', cat: '编码加密', icon: '0x',
    desc: '文本与十六进制字符串互转，自动忽略空格',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '转 Hex'], ['dec', 'Hex 转文本']] }],
    run(input, ctx) { return ctx.opts.mode === 'enc' ? T.hexEncode(input) : T.hexDecode(input); }
  });

  T.register({
    id: 'url-codec', name: 'URL 编码 / 解码', cat: '编码加密', icon: '%',
    desc: 'encodeURIComponent / decodeURIComponent',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '编码'], ['dec', '解码']] }],
    run(input, ctx) {
      try { return ctx.opts.mode === 'enc' ? encodeURIComponent(input) : decodeURIComponent(input); }
      catch (e) { throw new Error('解码失败：' + e.message); }
    }
  });

  T.register({
    id: 'unicode-codec', name: 'Unicode 中文互转', cat: '编码加密', icon: 'u',
    desc: '中文转 \\uXXXX，或把 \\uXXXX 还原成文本',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '中文 → \\u'], ['dec', '\\u → 中文']] }],
    run(input, ctx) { return ctx.opts.mode === 'enc' ? T.unicodeEscape(input) : T.unicodeUnescape(input); }
  });

  T.register({
    id: 'escape-codec', name: 'Escape / Unescape', cat: '编码加密', icon: '%u',
    desc: 'JS escape 风格互转，兼容 %uXXXX',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', 'Escape'], ['dec', 'Unescape']] }],
    run(input, ctx) { return ctx.opts.mode === 'enc' ? escape(input) : unescape(input); }
  });

  const MORSE = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
    K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
    U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', '/': '-..-.', '@': '.--.-.', '-': '-....-', ' ': '/'
  };
  const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
  T.register({
    id: 'morse', name: '摩斯密码加密 / 解密', cat: '编码加密', icon: '·−',
    desc: '字母数字与摩斯码互转，空格用 / 分隔单词',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '加密'], ['dec', '解密']] }],
    run(input, ctx) {
      if (ctx.opts.mode === 'enc') return input.toUpperCase().split('').map(c => MORSE[c] || '').filter(Boolean).join(' ');
      return input.trim().split(/\s+/).map(code => MORSE_REV[code] || '?').join('');
    }
  });

  T.register({
    id: 'url-hex', name: '网址 16 进制加密', cat: '编码加密', icon: '%X',
    desc: '把 URL 每个字符转成 %XX 形式或还原',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'enc', choices: [['enc', '加密'], ['dec', '解密']] }],
    run(input, ctx) {
      if (ctx.opts.mode === 'enc') return Array.from(T.utf8Bytes(input)).map(b => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('');
      return T.bytesUtf8(new Uint8Array(input.split('%').filter(Boolean).map(x => parseInt(x, 16)).filter(n => !Number.isNaN(n))));
    }
  });

  T.register({
    id: 'hash', name: '哈希计算 MD5 / SHA', cat: '编码加密', icon: '#',
    desc: 'MD5、SHA-1/256/384/512，本地计算不上传',
    options: [{ key: 'algo', label: '算法', type: 'select', value: 'md5', choices: [['md5', 'MD5'], ['sha1', 'SHA-1'], ['sha256', 'SHA-256'], ['sha384', 'SHA-384'], ['sha512', 'SHA-512']] }],
    async run(input, ctx) {
      if (ctx.opts.algo === 'md5') return T.md5(input);
      return await T.sha(ctx.opts.algo, input);
    }
  });

  T.register({
    id: 'crc', name: 'CRC-32 / CRC-16 校验', cat: '编码加密', icon: 'CRC',
    desc: '常用文件校验算法，输出大写十六进制',
    options: [{ key: 'algo', label: '算法', type: 'select', value: 'crc32', choices: [['crc32', 'CRC-32'], ['crc16', 'CRC-16']] }],
    run(input, ctx) { return ctx.opts.algo === 'crc32' ? T.crc32(input) : T.crc16(input); }
  });

  T.register({
    id: 'uuid', name: 'UUID / GUID 生成', cat: '编码加密', icon: 'UID',
    desc: '生成 v4 随机 UUID，可一次生成多条',
    options: [{ key: 'count', label: '数量', type: 'number', value: 10 }],
    run(input, ctx) {
      const n = Math.max(1, Math.min(200, Number(ctx.opts.count) || 10));
      return Array.from({ length: n }, () => T.uuid()).join('\n');
    }
  });

  T.register({
    id: 'text-rot13', name: 'ROT13 凯撒加密', cat: '编码加密', icon: '13',
    desc: '字母移位 13 位，解密再运行一次即可',
    run(input) { return input.replace(/[a-zA-Z]/g, c => { const base = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); }); }
  });
})(window.TB);
