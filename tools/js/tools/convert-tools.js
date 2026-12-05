/* 转换 / 计算工具集 · 纯本地 */
(function (T) {

  T.register({
    id: 'unix-time', name: 'Unix 时间戳互转', cat: '转换计算', icon: '⏱',
    desc: '秒/毫秒时间戳与本地时间、UTC 时间互转',
    run(input) {
      const s = String(input).trim();
      if (!s) throw new Error('请输入时间戳或时间字符串');
      if (/^\d+$/.test(s)) {
        let ms = Number(s);
        if (s.length <= 10) ms *= 1000;
        const d = new Date(ms);
        if (Number.isNaN(d.getTime())) throw new Error('时间戳超出范围');
        return '毫秒：' + ms + '\n秒：' + Math.floor(ms / 1000) + '\n本地：' + d.toLocaleString('zh-CN') + '\nUTC：' + d.toISOString();
      }
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) throw new Error('无法识别的时间格式');
      return '毫秒：' + d.getTime() + '\n秒：' + Math.floor(d.getTime() / 1000) + '\n本地：' + d.toLocaleString('zh-CN') + '\nUTC：' + d.toISOString();
    }
  });

  function toDec(str, base) {
    const map = '0123456789abcdefghijklmnopqrstuvwxyz';
    const s = String(str).trim().toLowerCase().replace(/^0[xob]/, '');
    let n = 0n;
    for (const c of s) {
      const d = map.indexOf(c);
      if (d < 0 || d >= base) throw new Error('字符 ' + c + ' 不是合法的 ' + base + ' 进制数字');
      n = n * BigInt(base) + BigInt(d);
    }
    return n;
  }
  function fromDec(n, base) {
    const map = '0123456789abcdefghijklmnopqrstuvwxyz';
    if (n === 0n) return '0';
    let out = '';
    const b = BigInt(base);
    while (n > 0n) { out = map[Number(n % b)] + out; n /= b; }
    return out;
  }
  T.register({
    id: 'radix', name: '任意进制转换', cat: '转换计算', icon: '2→16',
    desc: '2 到 36 进制互转，支持大整数',
    options: [
      { key: 'from', label: '源进制', type: 'number', value: 10 },
      { key: 'to', label: '目标进制', type: 'number', value: 16 }
    ],
    run(input, ctx) {
      const from = Number(ctx.opts.from) || 10, to = Number(ctx.opts.to) || 16;
      if (from < 2 || from > 36 || to < 2 || to > 36) throw new Error('进制必须在 2 到 36 之间');
      const n = toDec(input, from);
      return fromDec(n, to);
    }
  });

  function words(s) {
    return String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9\u4e00-\u9fa5]+/).filter(Boolean);
  }
  function joinCase(ws, style) {
    if (style === 'camel') return ws.map((w, i) => i ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join('');
    if (style === 'pascal') return ws.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    if (style === 'snake') return ws.map(w => w.toLowerCase()).join('_');
    if (style === 'kebab') return ws.map(w => w.toLowerCase()).join('-');
    if (style === 'upper_snake') return ws.map(w => w.toUpperCase()).join('_');
    if (style === 'title') return ws.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    if (style === 'upper') return String(ws.join(' ')).toUpperCase();
    return String(ws.join(' ')).toLowerCase();
  }
  T.register({
    id: 'case-convert', name: '变量命名转换', cat: '转换计算', icon: 'cAm',
    desc: '驼峰、帕斯卡、下划线、短横线、常量、标题互转',
    options: [{ key: 'style', label: '目标格式', type: 'select', value: 'snake', choices: [['camel', '小驼峰'], ['pascal', '大驼峰'], ['snake', '下划线'], ['kebab', '短横线'], ['upper_snake', '常量'], ['title', '标题'], ['upper', '全大写'], ['lower', '全小写']] }],
    run(input, ctx) { return joinCase(words(input), ctx.opts.style); }
  });

  T.register({
    id: 'width-convert', name: '全角 / 半角互转', cat: '转换计算', icon: 'Ａa',
    desc: '全角 ASCII 与半角 ASCII 互转，含全角空格',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'toHalf', choices: [['toHalf', '全角 → 半角'], ['toFull', '半角 → 全角']] }],
    run(input, ctx) {
      return Array.from(input).map(c => {
        const code = c.codePointAt(0);
        if (ctx.opts.mode === 'toHalf') {
          if (code === 0x3000) return ' ';
          return code >= 0xff01 && code <= 0xff5e ? String.fromCharCode(code - 0xfee0) : c;
        }
        if (code === 0x20) return '\u3000';
        return code >= 0x21 && code <= 0x7e ? String.fromCharCode(code + 0xfee0) : c;
      }).join('');
    }
  });

  const CN_UP = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const CN_LOW = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function numToCN(num, upper) {
    const digits = upper ? CN_UP : CN_LOW;
    const [intPart, decPart] = String(num).split('.');
    let n = BigInt(intPart || '0');
    if (n < 0n) return '负' + numToCN(String(-n), upper);
    const units = upper ? ['', '拾', '佰', '仟'] : ['', '十', '百', '千'];
    const bigUnits = upper ? ['', '万', '亿', '兆'] : ['', '万', '亿', '兆'];
    let out = '', group = 0;
    while (n > 0n) {
      const g = Number(n % 10000n);
      let gs = '', zero = false;
      for (let i = 3; i >= 0; i--) {
        const d = Math.floor(g / Math.pow(10, i)) % 10;
        if (d === 0) { if (gs) zero = true; }
        else { if (zero) { gs += digits[0]; zero = false; } gs += digits[d] + units[i]; }
      }
      if (gs) out = gs + bigUnits[group] + out;
      n /= 10000n; group++;
    }
    out = out || digits[0];
    if (decPart !== undefined && /[1-9]/.test(decPart)) out += '点' + Array.from(decPart).map(d => digits[Number(d)]).join('');
    return out;
  }
  T.register({
    id: 'num-cn', name: '数字转中文大写', cat: '转换计算', icon: '壹',
    desc: '支持整数、小数与负数，可选大写金额用字',
    options: [{ key: 'upper', label: '字式', type: 'select', value: 'upper', choices: [['upper', '大写（壹贰）'], ['lower', '小写（一二）']] }],
    run(input, ctx) {
      const s = String(input).trim();
      if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error('请输入合法数字');
      return numToCN(s, ctx.opts.upper === 'upper');
    }
  });

  T.register({
    id: 'ip-int', name: 'IP 与整数互转', cat: '转换计算', icon: 'IP',
    desc: 'IPv4 点分十进制与 32 位整数互转',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'toInt', choices: [['toInt', 'IP → 整数'], ['toIp', '整数 → IP']] }],
    run(input, ctx) {
      const s = String(input).trim();
      if (ctx.opts.mode === 'toInt') {
        const parts = s.split('.');
        if (parts.length !== 4 || parts.some(p => !/^\d{1,3}$/.test(p) || Number(p) > 255)) throw new Error('请输入合法 IPv4 地址');
        return String(parts.reduce((acc, p) => (acc * 256 + Number(p)) >>> 0, 0));
      }
      const n = Number(s);
      if (!Number.isInteger(n) || n < 0 || n > 4294967295) throw new Error('整数范围 0 到 4294967295');
      return [24, 16, 8, 0].map(shift => ((n >>> shift) & 255)).join('.');
    }
  });

  function convertUnit(value, from, to) {
    return value * from / to;
  }
  const unitSets = {
    length: { name: '长度', units: [['m', '米', 1], ['km', '千米', 1000], ['cm', '厘米', 0.01], ['mm', '毫米', 0.001], ['in', '英寸', 0.0254], ['ft', '英尺', 0.3048], ['mi', '英里', 1609.344], ['nmi', '海里', 1852]] },
    weight: { name: '重量', units: [['kg', '千克', 1], ['g', '克', 0.001], ['t', '吨', 1000], ['lb', '磅', 0.45359237], ['oz', '盎司', 0.028349523]] },
    area: { name: '面积', units: [['m2', '平方米', 1], ['km2', '平方千米', 1e6], ['cm2', '平方厘米', 1e-4], ['mu', '亩', 666.6666667], ['ha', '公顷', 10000], ['ft2', '平方英尺', 0.09290304]] },
    volume: { name: '体积', units: [['l', '升', 1], ['ml', '毫升', 0.001], ['m3', '立方米', 1000], ['cm3', '立方厘米', 0.001], ['gal', '加仑(美)', 3.785411784]] },
    time: { name: '时间', units: [['s', '秒', 1], ['min', '分钟', 60], ['h', '小时', 3600], ['d', '天', 86400], ['w', '周', 604800], ['y', '年', 31536000]] },
    data: { name: '数据量', units: [['b', '字节', 1], ['kb', 'KB', 1024], ['mb', 'MB', 1048576], ['gb', 'GB', 1073741824], ['tb', 'TB', 1099511627776]] }
  };
  Object.keys(unitSets).forEach(key => {
    const set = unitSets[key];
    const choices = set.units.map(u => [u[0], u[1]]);
    T.register({
      id: 'unit-' + key, name: set.name + '单位换算', cat: '转换计算', icon: key === 'data' ? 'KB' : key === 'time' ? 'T' : '↔',
      desc: set.name + '常用单位互转，输入数字即可',
      options: [
        { key: 'from', label: '从', type: 'select', value: set.units[0][0], choices },
        { key: 'to', label: '到', type: 'select', value: set.units[1][0], choices }
      ],
      run(input, ctx) {
        const v = Number(input);
        if (Number.isNaN(v)) throw new Error('请输入数字');
        const f = set.units.find(u => u[0] === ctx.opts.from) || set.units[0];
        const t = set.units.find(u => u[0] === ctx.opts.to) || set.units[1];
        const result = convertUnit(v, f[2], t[2]);
        return result.toPrecision(12).replace(/\.?0+$/, '') + ' ' + t[1];
      }
    });
  });

  T.register({
    id: 'temperature', name: '温度单位换算', cat: '转换计算', icon: '°C',
    desc: '摄氏、华氏、开尔文互转',
    options: [{ key: 'from', label: '从', type: 'select', value: 'c', choices: [['c', '摄氏度'], ['f', '华氏度'], ['k', '开尔文']] }, { key: 'to', label: '到', type: 'select', value: 'f', choices: [['c', '摄氏度'], ['f', '华氏度'], ['k', '开尔文']] }],
    run(input, ctx) {
      const v = Number(input);
      if (Number.isNaN(v)) throw new Error('请输入数字');
      let c;
      if (ctx.opts.from === 'c') c = v;
      else if (ctx.opts.from === 'f') c = (v - 32) * 5 / 9;
      else c = v - 273.15;
      let out;
      if (ctx.opts.to === 'c') out = c;
      else if (ctx.opts.to === 'f') out = c * 9 / 5 + 32;
      else out = c + 273.15;
      return out.toFixed(4).replace(/\.?0+$/, '');
    }
  });

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0, s = 0, l = (max + min) / 2;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }
  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g] = [c, x]; else if (h < 120) [r, g] = [x, c]; else if (h < 180) [g, b] = [c, x];
    else if (h < 240) [g, b] = [x, c]; else if (h < 300) [r, b] = [x, c]; else [r, b] = [c, x];
    return [r, g, b].map(v => Math.round((v + m) * 255));
  }
  T.register({
    id: 'color-convert', name: 'HEX / RGB / HSL 互转', cat: '转换计算', icon: '◐',
    desc: '输入 #RRGGBB、rgb(...) 或 hsl(...)，输出三种格式',
    run(input) {
      const s = String(input).trim();
      let r, g, b;
      if (s.startsWith('#')) {
        let h = s.slice(1);
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error('HEX 格式应为 #RGB 或 #RRGGBB');
        [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
      } else {
        const nums = (s.match(/[\d.]+/g) || []).map(Number);
        if (/^hsl/i.test(s)) {
          if (nums.length < 3) throw new Error('HSL 需要三个数值');
          [r, g, b] = hslToRgb(((nums[0] % 360) + 360) % 360, nums[1], nums[2]);
        } else {
          if (nums.length < 3) throw new Error('RGB 需要三个数值');
          [r, g, b] = nums.slice(0, 3).map(n => Math.max(0, Math.min(255, Math.round(n))));
        }
      }
      const hsl = rgbToHsl(r, g, b);
      const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
      return 'HEX：' + hex + '\nRGB：rgb(' + r + ', ' + g + ', ' + b + ')\nHSL：hsl(' + hsl[0] + ', ' + hsl[1] + '%, ' + hsl[2] + '%)\n亮度感知：' + ((0.299 * r + 0.587 * g + 0.114 * b) / 255 * 100).toFixed(1) + '%';
    }
  });

  T.register({
    id: 'dms', name: '经纬度度分秒换算', cat: '转换计算', icon: '°′″',
    desc: '十进制度与度分秒互转',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'toDms', choices: [['toDms', '度 → 度分秒'], ['toDec', '度分秒 → 度']] }],
    run(input, ctx) {
      const s = String(input).trim();
      if (ctx.opts.mode === 'toDms') {
        const v = Number(s);
        if (Number.isNaN(v)) throw new Error('请输入十进制度数');
        const sign = v < 0 ? '-' : '';
        const a = Math.abs(v), d = Math.floor(a), mFloat = (a - d) * 60, m = Math.floor(mFloat), sec = ((mFloat - m) * 60).toFixed(3);
        return sign + d + '° ' + m + '′ ' + sec + '″';
      }
      const m = /^(-?)(\d+)°\s*(\d+)′\s*([\d.]+)″?$/.exec(s.replace(/['"]/g, m => m === "'" ? '′' : '″'));
      if (!m) throw new Error('格式示例：-118° 15′ 26.5″');
      const v = Number(m[2]) + Number(m[3]) / 60 + Number(m[4]) / 3600;
      return (m[1] ? -v : v).toFixed(6);
    }
  });

  T.register({
    id: 'px-rem', name: 'px / rem / em 换算', cat: '转换计算', icon: 'px',
    desc: '按基准字号换算前端尺寸单位',
    options: [
      { key: 'base', label: '基准 px', type: 'number', value: 16 },
      { key: 'from', label: '从', type: 'select', value: 'px', choices: [['px', 'px'], ['rem', 'rem'], ['em', 'em']] },
      { key: 'to', label: '到', type: 'select', value: 'rem', choices: [['px', 'px'], ['rem', 'rem'], ['em', 'em']] }
    ],
    run(input, ctx) {
      const v = Number(input), base = Number(ctx.opts.base) || 16;
      if (Number.isNaN(v)) throw new Error('请输入数字');
      const toPx = ctx.opts.from === 'px' ? v : v * base;
      const out = ctx.opts.to === 'px' ? toPx : toPx / base;
      return out.toFixed(4).replace(/\.?0+$/, '') + ctx.opts.to;
    }
  });
})(window.TB);
