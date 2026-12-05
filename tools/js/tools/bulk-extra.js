/* 批量补齐 · 图表 / 单位 / CSS / 开发工具（离线） */
(function (T) {
  function add(id, name, desc, icon, cat, run, options) { T.register({ id, name, cat, desc, icon, run, options }); }
  function custom(id, name, desc, icon, cat, fn) { T.register({ id, name, cat, desc, icon, custom: fn }); }
  const L = a => a.join('\n');
  function data(s) { return String(s).split(/[\n,，;；\s]+/).map(Number).filter(x => !isNaN(x)); }
  const PALETTE = ['#667EEA','#764BA2','#F093FB','#4FACFE','#43E97B','#FF9A9E','#FEE140','#00E5FF','#FF6B6B','#A8EDEA'];

  /* 五种 SVG 图表 */
  add('x-chart-pie', '饼图生成工具', '输入数值生成 SVG 饼图', '◔', '其他工具', input => {
    const a = data(input); if (!a.length) throw new Error('请输入数字，逗号或换行分隔');
    const sum = a.reduce((x, y) => x + y, 0), R = 100, cx = 140, cy = 140; let ang = -Math.PI / 2;
    const paths = a.map((v, i) => {
      const next = ang + v / sum * Math.PI * 2;
      const x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang), x2 = cx + R * Math.cos(next), y2 = cy + R * Math.sin(next);
      const large = next - ang > Math.PI ? 1 : 0; ang = next;
      return '<path d="M' + cx + ',' + cy + ' L' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' + x2.toFixed(1) + ',' + y2.toFixed(1) + ' Z" fill="' + PALETTE[i % PALETTE.length] + '"/>';
    });
    const legend = a.map((v, i) => '<rect x="300" y="' + (40 + i * 24) + '" width="14" height="14" fill="' + PALETTE[i % PALETTE.length] + '"/><text x="322" y="' + (53 + i * 24) + '" fill="#E7ECFF" font-size="13">' + v + ' (' + (v / sum * 100).toFixed(1) + '%)</text>');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="280">' + paths.concat(legend).join('\n') + '</svg>';
  });
  add('x-chart-bar', '柱状图生成工具', '输入数值生成 SVG 柱状图', '▥', '其他工具', input => {
    const a = data(input); if (!a.length) throw new Error('请输入数字');
    const max = Math.max(...a), W = 640, H = 300, bw = Math.min(60, (W - 80) / a.length);
    const bars = a.map((v, i) => { const h = (v / max) * 200; return '<rect x="' + (60 + i * (bw + 8)) + '" y="' + (240 - h) + '" width="' + bw + '" height="' + h + '" rx="4" fill="' + PALETTE[i % PALETTE.length] + '"/><text x="' + (60 + i * (bw + 8) + bw / 2) + '" y="' + (258 - h) + '" text-anchor="middle" fill="#E7ECFF" font-size="12">' + v + '</text>'; });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><line x1="50" y1="240" x2="' + (W - 20) + '" y2="240" stroke="#4c5f7d"/>' + bars.join('\n') + '</svg>';
  });
  add('x-chart-line', '折线图生成工具', '输入数值生成 SVG 折线图', '〽', '其他工具', input => {
    const a = data(input); if (a.length < 2) throw new Error('至少输入两个数字');
    const max = Math.max(...a), W = 640, H = 300, step = (W - 100) / (a.length - 1);
    const pts = a.map((v, i) => [50 + i * step, 240 - v / max * 200]);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><line x1="50" y1="240" x2="' + (W - 20) + '" y2="240" stroke="#4c5f7d"/><polyline points="' + pts.map(p => p.join(',')).join(' ') + '" fill="none" stroke="#64FFDA" stroke-width="3"/>' + pts.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="#fff"/>').join('') + '</svg>';
  });
  add('x-chart-scatter', '散点图生成工具', '输入 x,y 坐标对生成散点图', '∴', '其他工具', input => {
    const a = data(input); if (a.length < 2 || a.length % 2) throw new Error('请输入偶数个数字，成对的 x,y');
    const pts = []; for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i+1]]);
    const maxX = Math.max(...pts.map(p => p[0])), maxY = Math.max(...pts.map(p => p[1]));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="300"><line x1="50" y1="250" x2="620" y2="250" stroke="#4c5f7d"/><line x1="50" y1="20" x2="50" y2="250" stroke="#4c5f7d"/>' + pts.map(p => '<circle cx="' + (50 + p[0] / maxX * 550) + '" cy="' + (250 - p[1] / maxY * 220) + '" r="5" fill="#F093FB"/>').join('') + '</svg>';
  });
  add('x-chart-radar', '雷达图生成工具', '输入多维度数值生成雷达图', '✳', '其他工具', input => {
    const a = data(input); if (a.length < 3) throw new Error('至少输入 3 个维度');
    const cx = 200, cy = 180, R = 130, n = a.length, max = Math.max(...a, 1);
    const pt = (i, r) => { const ang = -Math.PI / 2 + i * Math.PI * 2 / n; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; };
    const grid = Array.from({ length: 4 }, (_, k) => '<polygon points="' + Array.from({ length: n }, (_, i) => pt(i, R * (k + 1) / 4).map(x => x.toFixed(1)).join(',')).join(' ') + '" fill="none" stroke="#334155"/>').join('');
    const poly = '<polygon points="' + a.map((v, i) => pt(i, R * v / max).map(x => x.toFixed(1)).join(',')).join(' ') + '" fill="rgba(100,255,218,.25)" stroke="#64FFDA" stroke-width="2"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="360">' + grid + poly + a.map((v, i) => { const p = pt(i, R + 18); return '<text x="' + p[0] + '" y="' + p[1] + '" text-anchor="middle" fill="#E7ECFF" font-size="12">' + v + '</text>'; }).join('') + '</svg>';
  });
  add('x-grid', '格子纸制作工具', '生成可打印的方格坐标纸 SVG', '▦', '其他工具', (input, ctx) => {
    const n = Number(ctx.opts.n) || 20, s = Number(ctx.opts.size) || 25, W = n * s + 40;
    let g = ''; for (let i = 0; i <= n; i++) { g += '<line x1="' + (20 + i * s) + '" y1="20" x2="' + (20 + i * s) + '" y2="' + (20 + n * s) + '" stroke="' + (i % 5 === 0 ? '#94a3b8' : '#334155') + '"/>'; g += '<line x1="20" y1="' + (20 + i * s) + '" x2="' + (20 + n * s) + '" y2="' + (20 + i * s) + '" stroke="' + (i % 5 === 0 ? '#94a3b8' : '#334155') + '"/>'; }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + W + '"><rect width="100%" height="100%" fill="#fff"/>' + g + '</svg>';
  }, [{ key: 'n', label: '格数', type: 'number', value: 20 }, { key: 'size', label: '每格 px', type: 'number', value: 25 }]);
  add('x-mindmap', '在线思维导图', '用缩进文本生成 SVG 思维导图', '⌘', '其他工具', input => {
    const rows = T.splitLines(input).filter(Boolean).map(l => ({ level: (l.match(/^\s*/)[0].length), text: l.trim() }));
    if (!rows.length) throw new Error('用缩进表示层级，例如：\n主题\n  分支\n    子项');
    const H = rows.length * 34 + 20;
    const nodes = rows.map((r, i) => { const x = 20 + r.level * 180, y = 20 + i * 34; return '<rect x="' + x + '" y="' + y + '" width="150" height="26" rx="8" fill="' + (r.level === 0 ? '#667EEA' : '#1B2440') + '" stroke="#64FFDA"/><text x="' + (x + 10) + '" y="' + (y + 18) + '" fill="#E7ECFF" font-size="12">' + T.escapeHtml(r.text) + '</text>'; });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="' + H + '">' + nodes.join('\n') + '</svg>';
  });
  add('x-er', '在线数据库设计', '从 CREATE TABLE 生成简易 ER 关系图', '▤', '其他工具', input => {
    const tables = [...String(input).matchAll(/CREATE\s+TABLE\s+`?(\w+)`?\s*\(([\s\S]*?)\)/gi)];
    if (!tables.length) throw new Error('请输入 CREATE TABLE 语句');
    const boxes = tables.map((m, i) => {
      const x = 30 + (i % 3) * 240, y = 30 + Math.floor(i / 3) * 220;
      const fields = m[2].split(',').map(x => x.trim().split(/\s+/)[0]).filter(Boolean).slice(0, 12);
      return '<rect x="' + x + '" y="' + y + '" width="200" height="' + (30 + fields.length * 20) + '" rx="10" fill="#151B33" stroke="#64FFDA"/><text x="' + (x + 12) + '" y="' + (y + 22) + '" fill="#64FFDA" font-size="14" font-weight="bold">' + m[1] + '</text>' + fields.map((f, j) => '<text x="' + (x + 16) + '" y="' + (y + 44 + j * 20) + '" fill="#E7ECFF" font-size="12">' + T.escapeHtml(f) + '</text>').join('');
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="' + (Math.ceil(tables.length / 3) * 220 + 40) + '">' + boxes.join('\n') + '</svg>';
  });
  custom('x-jsrun', 'JavaScript 在线运行', '在隔离 iframe 中运行本地 JS，不联网', '▶', '其他工具', (host, api) => {
    const ta = document.createElement('textarea'); ta.value = 'console.log("你好，灵云工具箱");\nconsole.log(1 + 2);'; ta.style.cssText = 'width:100%;min-height:120px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-family:monospace'; host.appendChild(ta);
    const run = document.createElement('button'); run.className = 'btn primary'; run.textContent = '运行'; host.appendChild(run);
    const frame = document.createElement('iframe'); frame.sandbox = 'allow-scripts'; frame.style.cssText = 'width:100%;height:180px;margin-top:10px;border:1px solid var(--border);border-radius:12px;background:#0b1020'; frame.srcdoc = '<body style="font:12px monospace;color:#64FFDA;background:#0b1020;padding:10px"><div id="log"></div><script>window.onerror=function(m){document.getElementById("log").textContent+="✗ "+m+"\\n"};<\/script></body>'; host.appendChild(frame);
    run.addEventListener('click', () => {
      const d = frame.contentDocument; const box = d.getElementById('log'); box.textContent = '';
      const script = d.createElement('script');
      script.textContent = '(function(){const old=console.log;console.log=function(){box.textContent += Array.from(arguments).join(" ")+"\\n";old.apply(console,arguments)};try{' + ta.value + '\n}catch(e){box.textContent+="✗ "+e.message+"\\n"}console.log=old})();';
      d.body.appendChild(script); api.setOutput(box.textContent);
    });
  });
  custom('x-xpath', 'XPath 测试', '在本机解析 HTML/XML 并测试 XPath', '/', '其他工具', (host, api) => {
    const ta = document.createElement('textarea'); ta.value = '<html><body><div class="item">苹果</div><div class="item">香蕉</div></body></html>'; ta.style.cssText = 'width:100%;min-height:100px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)'; host.appendChild(ta);
    const row = T.el('div', 'preview-row'); row.appendChild(T.el('label', '', 'XPath')); const xp = document.createElement('input'); xp.type = 'text'; xp.value = '//div[@class="item"]'; row.appendChild(xp); host.appendChild(row);
    const run = document.createElement('button'); run.className = 'btn'; run.textContent = '测试'; host.appendChild(run);
    const pre = T.el('pre', 'code-out', ''); host.appendChild(pre);
    run.addEventListener('click', () => {
      try { const doc = new DOMParser().parseFromString(ta.value, 'text/html'); const r = doc.evaluate(xp.value, doc, null, 0, null); const out = []; let n; while ((n = r.iterateNext()) && out.length < 200) out.push(n.textContent || n.nodeName); pre.textContent = out.join('\n') || '(无匹配)'; api.setOutput(pre.textContent); }
      catch (e) { pre.textContent = 'XPath 错误：' + e.message; api.setOutput(pre.textContent); }
    });
  });
  add('x-diff', '代码对比 / 合并工具', '逐行 diff，标出新增与删除', '≠', '其他工具', input => {
    const arr = T.splitLines(input); const sep = arr.findIndex((x, i) => i > 0 && /^(===|---)$/.test(x.trim()));
    let a, b; if (sep > 0) { a = arr.slice(0, sep); b = arr.slice(sep + 1); } else { const h = Math.ceil(arr.length / 2); a = arr.slice(0, h); b = arr.slice(h); }
    const out = []; let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (a[i] === b[j]) { out.push('  ' + a[i]); i++; j++; }
      else if (j >= b.length || (i < a.length && a.indexOf(b[j], i) < 0)) { out.push('- ' + a[i++]); }
      else { out.push('+ ' + b[j++]); }
    }
    return out.join('\n');
  });
  custom('x-filehash', '文件哈希计算工具', '上传本地文件计算 MD5/SHA-1/SHA-256', '#', '其他工具', (host, api) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.style.cssText = 'color:var(--text)'; host.appendChild(inp);
    const pre = T.el('pre', 'code-out', '选择文件后自动计算…'); host.appendChild(pre);
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      const buf = await f.arrayBuffer();
      const rs = await Promise.all([crypto.subtle.digest('SHA-1', buf), crypto.subtle.digest('SHA-256', buf)]);
      const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
      const t = '文件名：' + f.name + '\n大小：' + f.size + ' 字节\nSHA-1：' + hex(rs[0]) + '\nSHA-256：' + hex(rs[1]) + '\n\nMD5（纯 JS，仅前 1MB）：' + T.md5(String.fromCharCode.apply(null, new Uint8Array(buf.slice(0, Math.min(buf.byteLength, 1e6)))));
      pre.textContent = t; api.setOutput(t);
    });
  });
  add('x-yaml-validate', 'YAML 编辑校验', '用简易解析器检查缩进与键值合法性', 'Y', '格式化', input => {
    const bad = []; let prev = -1;
    T.splitLines(input).forEach((l, i) => {
      if (!l.trim() || /^\s*#/.test(l)) return;
      const ind = l.match(/^\s*/)[0].length;
      if (ind % 2 !== 0) bad.push('第 ' + (i + 1) + ' 行：缩进为 ' + ind + '，建议 2 的倍数');
      if (ind > prev + 2) bad.push('第 ' + (i + 1) + ' 行：缩进跳跃过大');
      prev = ind;
      if (!/^\s*(-\s+)?[^:]+:/.test(l) && !/^\s*-\s+/.test(l)) bad.push('第 ' + (i + 1) + ' 行：缺少冒号或列表标记');
    });
    return bad.length ? '发现 ' + bad.length + ' 个问题：\n' + bad.join('\n') : '✓ 基础格式检查通过（共 ' + T.splitLines(input).filter(Boolean).length + ' 行）';
  });
  add('x-toml-validate', 'TOML 编辑校验', '检查 table 头与键值格式', 'T', '格式化', input => {
    const bad = []; let table = '';
    T.splitLines(input).forEach((l, i) => {
      const s = l.trim(); if (!s || s.startsWith('#')) return;
      const m = /^\[([^\]]+)\]$/.exec(s);
      if (m) { table = m[1]; return; }
      if (!/^[\w.-]+\s*=/.test(s)) bad.push('第 ' + (i + 1) + ' 行：应为 key = value');
    });
    return bad.length ? '发现 ' + bad.length + ' 个问题：\n' + bad.join('\n') : '✓ TOML 基础格式通过\n表：' + table;
  });
  add('x-keycodes', '键盘 KeyCode 查询', '常见按键的 key / code / keyCode 对照', '⌨', '文档速查', () => L([
    '按键         key       code          keyCode',
    '回车         Enter     Enter         13',
    '空格         " "       Space         32',
    'Tab          Tab       Tab           9',
    'Esc          Escape    Escape        27',
    '退格         Backspace Backspace     8',
    'Shift        Shift     ShiftLeft     16',
    'Ctrl         Control   ControlLeft   17',
    'Alt          Alt       AltLeft       18',
    'A            a         KeyA          65',
    '0            0         Digit0        48',
    'F1           F1        F1            112',
    '左箭头       ArrowLeft ArrowLeft     37',
    '上箭头       ArrowUp   ArrowUp       38',
    '右箭头       ArrowRight ArrowRight   39',
    '下箭头       ArrowDown ArrowDown     40'
  ]));
  add('x-eval', 'JavaScript Eval 打包', '把多行脚本打包成 eval 可执行字符串', 'JS', '编码加密', input => {
    const esc = String(input).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    return 'eval("' + esc + '");\n\n注意：eval 会执行任意代码，仅用于本地调试，勿用于不可信输入。';
  });
  add('x-duration', '时间跨度转换', '秒数与天时分秒互转', '⏱', '转换计算', input => {
    const n = Number(String(input).match(/-?\d+(\.\d+)?/)?.[0]); if (isNaN(n)) throw new Error('请输入秒数');
    const d = Math.floor(n / 86400), h = Math.floor(n % 86400 / 3600), m = Math.floor(n % 3600 / 60), s = n % 60;
    return n + ' 秒 = ' + d + ' 天 ' + h + ' 小时 ' + m + ' 分 ' + s + ' 秒\n合计：' + (n / 3600).toFixed(3) + ' 小时 / ' + (n / 86400).toFixed(3) + ' 天';
  });
  const unitGroups = {
    speed: ['速度单位换算', 'm/s ↔ km/h ↔ mph ↔ knot', [[1,'m/s'],[3.6,'km/h'],[2.23694,'mph'],[1.94384,'节']]],
    angle: ['角度单位换算', '度 ↔ 弧度 ↔ 梯度', [[1,'度'],[Math.PI/180,'弧度'],[1.11111,'梯度']]],
    pressure: ['压力单位换算', 'Pa ↔ kPa ↔ bar ↔ atm ↔ mmHg', [[1,'Pa'],[0.001,'kPa'],[1e-5,'bar'],[9.86923e-6,'atm'],[0.00750062,'mmHg']]],
    power: ['功率单位换算', 'W ↔ kW ↔ 马力 ↔ BTU/h', [[1,'W'],[0.001,'kW'],[0.00134102,'马力'],[3.41214,'BTU/h']]],
    vibration: ['振动速度换算', 'mm/s ↔ cm/s ↔ m/s ↔ in/s', [[1,'mm/s'],[0.1,'cm/s'],[0.001,'m/s'],[0.0393701,'in/s']]]
  };
  Object.keys(unitGroups).forEach(k => {
    const [name, desc, units] = unitGroups[k];
    add('x-unit-' + k, name, desc, '⇄', '转换计算', input => {
      const n = Number(String(input).match(/-?\d+(\.\d+)?/)?.[0]); if (isNaN(n)) throw new Error('请输入数值');
      return units.map(([f, u]) => (n * f).toLocaleString('zh-CN', { maximumFractionDigits: 8 }) + ' ' + u).join('\n');
    });
  });
  add('x-matrix', '矩阵与 JSON 互转', '二维数组转置、求和与 JSON 输出', '[][]', '转换计算', (input, ctx) => {
    let m;
    try { m = JSON.parse(String(input)); } catch (e) { m = T.splitLines(input).filter(Boolean).map(l => l.split(/[\s,]+/).map(Number)); }
    if (!Array.isArray(m) || !Array.isArray(m[0])) throw new Error('请输入二维数组');
    const t = m[0].map((_, j) => m.map(r => r[j]));
    const flat = m.flat().filter(x => !isNaN(x));
    if (ctx.opts.mode === 'trans') return JSON.stringify(t);
    return '原矩阵：' + JSON.stringify(m) + '\n转置：' + JSON.stringify(t) + '\n元素和：' + flat.reduce((a, b) => a + b, 0) + '\n行数：' + m.length + '  列数：' + m[0].length;
  }, [{ key: 'mode', label: '模式', type: 'select', value: 'info', choices: [['info','完整信息'],['trans','仅转置']] }]);
  add('x-css-shadow', 'CSS 阴影生成器', '生成 box-shadow / text-shadow 代码', '▩', '前端工具', (input, ctx) => {
    const a = String(input).split(/[\s,]+/).map(Number); const [x, y, b, s] = [a[0] ?? 0, a[1] ?? 8, a[2] ?? 24, a[3] ?? 0];
    const c = ctx.opts.color || 'rgba(0,0,0,.35)';
    return 'box-shadow: ' + x + 'px ' + y + 'px ' + b + 'px ' + s + 'px ' + c + ';\ntext-shadow: ' + x + 'px ' + y + 'px ' + b + 'px ' + c + ';\n\n多层示例：\nbox-shadow: 0 2px 8px rgba(0,0,0,.2), 0 12px 32px ' + c + ';';
  }, [{ key: 'color', label: '阴影颜色', type: 'text', value: 'rgba(0,0,0,.35)' }]);
  add('x-css-border', 'CSS 渐变边框生成器', '用 border-image 或伪元素生成渐变边框', '▢', '前端工具', (input, ctx) => {
    const c1 = ctx.opts.c1 || '#667EEA', c2 = ctx.opts.c2 || '#F093FB', w = ctx.opts.w || 2;
    return '.gradient-border {\n  border: ' + w + 'px solid transparent;\n  border-radius: ' + (ctx.opts.r || 16) + 'px;\n  background: linear-gradient(#0b1020, #0b1020) padding-box,\n              linear-gradient(135deg, ' + c1 + ', ' + c2 + ') border-box;\n}\n\n/* 备选 */\n.border-img { border: ' + w + 'px solid; border-image: linear-gradient(135deg,' + c1 + ',' + c2 + ') 1; }';
  }, [{ key: 'c1', label: '起始色', type: 'text', value: '#667EEA' }, { key: 'c2', label: '结束色', type: 'text', value: '#F093FB' }, { key: 'w', label: '边框宽度', type: 'number', value: 2 }, { key: 'r', label: '圆角', type: 'number', value: 16 }]);
  add('x-css-triangle', 'CSS 三角形生成器', '用 border 技巧生成三角形', '▲', '前端工具', (input, ctx) => {
    const s = Number(ctx.opts.size) || 20, c = ctx.opts.color || '#667EEA';
    const dir = ctx.opts.dir || 'up';
    const css = {
      up: 'border-left: ' + s + 'px solid transparent;\n  border-right: ' + s + 'px solid transparent;\n  border-bottom: ' + s + 'px solid ' + c + ';',
      down: 'border-left: ' + s + 'px solid transparent;\n  border-right: ' + s + 'px solid transparent;\n  border-top: ' + s + 'px solid ' + c + ';',
      left: 'border-top: ' + s + 'px solid transparent;\n  border-bottom: ' + s + 'px solid transparent;\n  border-right: ' + s + 'px solid ' + c + ';',
      right: 'border-top: ' + s + 'px solid transparent;\n  border-bottom: ' + s + 'px solid transparent;\n  border-left: ' + s + 'px solid ' + c + ';'
    };
    return '.triangle {\n  width: 0; height: 0;\n  ' + css[dir] + '\n}';
  }, [{ key: 'dir', label: '方向', type: 'select', value: 'up', choices: [['up','上'],['down','下'],['left','左'],['right','右']] }, { key: 'size', label: '尺寸', type: 'number', value: 20 }, { key: 'color', label: '颜色', type: 'text', value: '#667EEA' }]);
  add('x-css-loader', 'CSS 加载动画生成', '生成旋转 / 脉冲 / 跳点加载动画', '↻', '前端工具', (input, ctx) => {
    const c = ctx.opts.color || '#64FFDA', s = Number(ctx.opts.size) || 40;
    const tpl = {
      spin: '.loader { width:' + s + 'px;height:' + s + 'px;border:4px solid rgba(255,255,255,.15);border-top-color:' + c + ';border-radius:50%;animation:spin 1s linear infinite }\n@keyframes spin { to { transform:rotate(360deg) } }',
      pulse: '.loader { width:' + s + 'px;height:' + s + 'px;border-radius:50%;background:' + c + ';animation:pulse 1s ease-in-out infinite }\n@keyframes pulse { 50% { transform:scale(.5);opacity:.4 } }',
      dots: '.loader { display:flex;gap:6px }.loader i { width:8px;height:8px;border-radius:50%;background:' + c + ';animation:dots 1s ease-in-out infinite }.loader i:nth-child(2){animation-delay:.15s}.loader i:nth-child(3){animation-delay:.3s}\n@keyframes dots { 50% { transform:translateY(-8px);opacity:.4 } }'
    };
    return (tpl[ctx.opts.type] || tpl.spin) + '\n\nHTML: <div class="loader"></div>';
  }, [{ key: 'type', label: '类型', type: 'select', value: 'spin', choices: [['spin','旋转'],['pulse','脉冲'],['dots','跳点']] }, { key: 'color', label: '颜色', type: 'text', value: '#64FFDA' }, { key: 'size', label: '尺寸', type: 'number', value: 40 }]);
  add('x-css-btn', 'CSS 按钮样式生成', '生成科技感按钮样式', '⬛', '前端工具', (input, ctx) => {
    const c1 = ctx.opts.c1 || '#667EEA', c2 = ctx.opts.c2 || '#764BA2';
    return '.btn-tech {\n  display:inline-block;\n  padding: 10px 24px;\n  border: 0;\n  border-radius: ' + (ctx.opts.r || 12) + 'px;\n  color: #fff;\n  background: linear-gradient(135deg, ' + c1 + ', ' + c2 + ');\n  box-shadow: 0 4px 16px ' + c1 + '55;\n  cursor: pointer;\n  transition: transform .2s, box-shadow .2s;\n}\n.btn-tech:hover { transform: translateY(-2px); box-shadow: 0 8px 24px ' + c2 + '88; }\n\nHTML: <button class="btn-tech">' + T.escapeHtml(String(input || '按钮')) + '</button>';
  }, [{ key: 'c1', label: '起始色', type: 'text', value: '#667EEA' }, { key: 'c2', label: '结束色', type: 'text', value: '#764BA2' }, { key: 'r', label: '圆角', type: 'number', value: 12 }]);
  add('x-css-pattern', 'CSS 背景图案生成', '生成网格 / 点阵 / 斜纹背景', '▦', '前端工具', (input, ctx) => {
    const c = ctx.opts.color || '#64FFDA', bg = ctx.opts.bg || '#0b1020', s = Number(ctx.opts.size) || 24;
    const t = {
      grid: 'background-color: ' + bg + ';\nbackground-image: linear-gradient(' + c + '22 1px, transparent 1px), linear-gradient(90deg, ' + c + '22 1px, transparent 1px);\nbackground-size: ' + s + 'px ' + s + 'px;',
      dots: 'background-color: ' + bg + ';\nbackground-image: radial-gradient(' + c + '55 1px, transparent 1px);\nbackground-size: ' + s + 'px ' + s + 'px;',
      stripes: 'background-color: ' + bg + ';\nbackground-image: repeating-linear-gradient(45deg, ' + c + '22 0, ' + c + '22 2px, transparent 2px, transparent ' + s + 'px);'
    };
    return t[ctx.opts.type] || t.grid;
  }, [{ key: 'type', label: '图案', type: 'select', value: 'grid', choices: [['grid','网格'],['dots','点阵'],['stripes','斜纹']] }, { key: 'color', label: '线条色', type: 'text', value: '#64FFDA' }, { key: 'bg', label: '背景色', type: 'text', value: '#0b1020' }, { key: 'size', label: '间距', type: 'number', value: 24 }]);
  add('x-css-breakpoint', '响应式断点速查', '常用媒体查询模板', '⇔', '前端工具', () => L([
    '/* 移动优先 */',
    '@media (min-width: 576px) { /* sm */ }',
    '@media (min-width: 768px) { /* md */ }',
    '@media (min-width: 992px) { /* lg */ }',
    '@media (min-width: 1200px) { /* xl */ }',
    '@media (min-width: 1400px) { /* xxl */ }',
    '',
    '/* 桌面优先 */',
    '@media (max-width: 1024px) { /* 平板 */ }',
    '@media (max-width: 767px) { /* 手机 */ }',
    '',
    '/* 其他 */',
    '@media (prefers-color-scheme: dark) { }',
    '@media (prefers-reduced-motion: reduce) { }',
    '@media print { }'
  ]));
  add('x-numbers-word', '数字英文大写', '把金额转成英文大写（美元风格）', '$', '转换计算', input => {
    const n = Number(String(input).replace(/[^\d.-]/g, '')); if (isNaN(n)) throw new Error('请输入金额');
    const ones = ['ZERO','ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE','THIRTEEN','FOURTEEN','FIFTEEN','SIXTEEN','SEVENTEEN','EIGHTEEN','NINETEEN'];
    const tens = ['','','TWENTY','THIRTY','FORTY','FIFTY','SIXTY','SEVENTY','EIGHTY','NINETY'];
    function three(v) { const out = []; if (v >= 100) { out.push(ones[Math.floor(v / 100)] + ' HUNDRED'); v %= 100; } if (v >= 20) { out.push(tens[Math.floor(v / 10)] + (v % 10 ? '-' + ones[v % 10] : '')); } else if (v > 0) out.push(ones[v]); return out.join(' '); }
    const int = Math.floor(n), frac = Math.round((n - int) * 100);
    return three(int) + ' DOLLARS AND ' + String(frac).padStart(2, '0') + '/100 CENTS';
  });
  add('x-roman', '罗马数字转换', '阿拉伯数字与罗马数字互转', 'Ⅳ', '转换计算', input => {
    const s = String(input).trim();
    if (/^[IVXLCDM]+$/i.test(s)) { const M = { I:1,V:5,X:10,L:50,C:100,D:500,M:1000 }; let t = 0; for (let i = 0; i < s.length; i++) { const v = M[s[i].toUpperCase()], nx = M[s[i+1]?.toUpperCase()] || 0; t += v < nx ? -v : v; } return s.toUpperCase() + ' = ' + t; }
    const n = Number(s); if (isNaN(n) || n < 1 || n > 3999) throw new Error('请输入 1-3999 的数字');
    const table = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    let v = Math.floor(n), out = ''; table.forEach(([num, sym]) => { while (v >= num) { out += sym; v -= num; } });
    return n + ' = ' + out;
  });
  add('x-percent', '百分比计算器', '增幅、折扣、占比批量计算', '%', '转换计算', input => {
    const a = data(input); if (a.length < 2) throw new Error('请输入两个数：原值 新值');
    return a.slice(0, 2).reduce((acc, cur) => { acc.push(cur); return acc; }, []).length && (() => {
      const [oldV, newV] = a; const diff = newV - oldV;
      return '原值：' + oldV + '\n新值：' + newV + '\n差额：' + diff + '\n增幅：' + (diff / oldV * 100).toFixed(2) + '%\n新值是原值的 ' + (newV / oldV * 100).toFixed(2) + '%';
    })();
  });
  add('x-gcd', '最大公约数与最小公倍数', '多数字 GCD / LCM 计算', '÷', '转换计算', input => {
    const a = data(input).filter(x => Number.isInteger(x)).map(Math.abs); if (a.length < 2) throw new Error('至少输入两个整数');
    const gcd = (x, y) => y ? gcd(y, x % y) : x;
    const g = a.reduce((x, y) => gcd(x, y));
    return '数字：' + a.join(', ') + '\n最大公约数 GCD：' + g + '\n最小公倍数 LCM：' + a.reduce((x, y) => x * y / gcd(x, y));
  });
  add('x-prime', '质数判断与分解', '判断质数并做质因数分解', 'ℙ', '转换计算', input => {
    const n = Math.floor(Number(String(input).match(/\d+/)?.[0])); if (!n || n < 2) throw new Error('请输入大于 1 的整数');
    let v = n, factors = []; for (let i = 2; i * i <= v; i++) while (v % i === 0) { factors.push(i); v /= i; } if (v > 1) factors.push(v);
    const prime = factors.length === 1 && factors[0] === n;
    return n + (prime ? ' 是质数' : ' 不是质数') + '\n质因数分解：' + (factors.length ? factors.join(' × ') : '1') + '\n所有因数：' + Array.from({ length: n }, (_, i) => i + 1).filter(i => n % i === 0).join(', ');
  });
  add('x-base-convert', '任意进制转换（2-36）', '支持自定义源进制与目标进制', '2→36', '转换计算', (input, ctx) => {
    const n = parseInt(String(input).trim(), Number(ctx.opts.from) || 10); if (isNaN(n)) throw new Error('数字含有源进制不支持的字符');
    const to = Number(ctx.opts.to) || 16;
    const alpha = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let v = n, out = '';
    if (v === 0) out = '0'; while (v > 0) { out = alpha[v % to] + out; v = Math.floor(v / to); }
    return '数字：' + String(input).trim() + '（' + ctx.opts.from + '进制）\n' + ctx.opts.to + '进制：' + out + '\n十进制：' + n + '\n十六进制：0x' + n.toString(16).toUpperCase();
  }, [{ key: 'from', label: '源进制', type: 'number', value: 10 }, { key: 'to', label: '目标进制', type: 'number', value: 16 }]);
  add('x-ip-subnet', '子网地址计算', '由 IP 与 CIDR 算网络地址、广播地址与范围', 'IP', '网络', input => {
    const m = /(\d+\.\d+\.\d+\.\d+)\/(\d+)/.exec(String(input).trim()); if (!m) throw new Error('格式：192.168.1.10/24');
    const ip = m[1].split('.').map(Number), bits = Number(m[2]);
    const toInt = a => ((a[0]<<24)|(a[1]<<16)|(a[2]<<8)|a[3])>>>0;
    const toIp = v => [(v>>>24)&255,(v>>>16)&255,(v>>>8)&255,v&255].join('.');
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    const net = toInt(ip) & mask, bcast = (net | (~mask >>> 0)) >>> 0;
    return 'IP：' + m[1] + '\n掩码：' + toIp(mask) + ' (/' + bits + ')\n网络地址：' + toIp(net) + '\n广播地址：' + toIp(bcast) + '\n可用主机：' + toIp((net + 1) >>> 0) + ' ~ ' + toIp((bcast - 1) >>> 0) + '\n数量：' + (bits === 32 ? 1 : Math.pow(2, 32 - bits) - 2);
  });
  add('x-mac-vendor', 'MAC 厂商前缀速查', '常见 OUI 前缀与厂商', 'MAC', '网络', () => L([
    '00:1A:2B  VMware',
    '00:1B:21  Intel',
    '00:1D:7D  Cisco',
    '00:21:6A  Dell',
    '00:23:AE  Apple',
    '00:25:00  Apple',
    '00:50:56  VMware',
    '00:0C:29  VMware',
    '00:15:5D  Microsoft Hyper-V',
    '00:1A:4B  Huawei',
    '3C:22:FB  Xiaomi',
    'AC:BC:32  Apple',
    'F0:9F:C2  Ubiquiti',
    '注意：OUI 可查询数据库更新，此处仅列常见项。'
  ]));
})(window.TB);
