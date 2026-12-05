/* 批量补齐 · 前端工具（CSS 生成 / 颜色 / 规范 / SVG） */
(function (T) {
  function add(id, name, desc, icon, run, options) { T.register({ id, name, cat: '前端工具', desc, icon, run, options }); }
  function custom(id, name, desc, icon, fn) { T.register({ id, name, cat: '前端工具', desc, icon, custom: fn }); }
  function L(a) { return a.join('\n'); }
  const color = (label, value) => '  ' + label + ': ' + value + ';';

  add('f-shortcut', '前端开发快捷键', '常用编辑器与浏览器快捷键速查', '⌨', () => L([
    'VS Code：',
    'Ctrl+P 快速打开   Ctrl+Shift+P 命令面板',
    'Ctrl+D 选中相同词   Alt+Shift+↓ 复制行',
    'Ctrl+/ 注释   Ctrl+Shift+F 全局搜索',
    'F12 开发者工具   Ctrl+Shift+I 检查',
    '浏览器：',
    'F12 开发者工具   Ctrl+Shift+C 选取元素',
    'Ctrl+U 查看源码   Ctrl+Shift+J 控制台',
    'Ctrl+F5 强制刷新   Ctrl+Shift+Delete 清除缓存',
    'Chrome 控制台：',
    '$0 当前选中元素   $$("sel") querySelectorAll',
    'copy(obj) 复制对象   clear() 清空控制台'
  ]));
  add('f-webcolor', '网页设计常用色彩搭配', '经典配色方案速查', '🎨', () => L([
    '科技蓝：#0A192F / #112240 / #233554 / #64FFDA',
    '深色玻璃：#0B1020 / #161B33 / rgba(255,255,255,.08)',
    '暖色：#FF6B6B / #FFA94D / #FFD43B / #FFE3A3',
    '自然：#2D6A4F / #40916C / #74C69D / #D8F3DC',
    '莫兰迪：#A8A29E / #B8B3A8 / #C9C5B8 / #D6D2C4',
    '紫粉渐变：#667EEA / #764BA2 / #F093FB / #F5576C',
    '对比色：蓝 #2196F3 / 橙 #FF9800；绿 #4CAF50 / 红 #F44336',
    '中性灰阶：#212529 / #495057 / #ADB5BD / #F8F9FA'
  ]));
  add('f-crayons', '48 色蜡笔颜色表', '经典蜡笔色名与十六进制', '🖍', () => L([
    'red #ED0A3F   orange #FF8833   yellow #FBE870',
    'green #01A368   blue #0066FF   purple #7C1C84',
    'pink #FF78BA   brown #B35A1F   black #000000',
    'apricot #FDD5B1   aquamarine #7ECEF4   bittersweet #C15C2D',
    'blue gray #91A3B0   blue violet #6A5D1B   carnation pink #FFA6C9',
    'cerulean #02A4D3   cornflower #6B8BA4   dandelion #F0E68C',
    'fern #7DDA7A   gold #E6BE8A   gray #C0C0C0',
    'green yellow #C5E17A   hot magenta #F10C49   indigo #380282',
    'jungle green #01A368   lavender #B57EDC   lemon yellow #FFFACD',
    'mahogany #CD4A26   mango tango #FF9977   maroon #C32148',
    'melon #FDBCB4   midnight blue #1A4876   moss green #697E23',
    'mulberry #920A4E   navy blue #1974D2   olive green #BAB86C',
    'orange red #FF4F00   orchid #CC79A7   outer space #2F4F4F',
    'peach #FFD1DC   periwinkle #CCCCFF   pine green #01796F',
    'plum #8E4585   purple heart #69385C   raw sienna #D68A59',
    'raw umber #8A6D3B   razzle dazzle rose #FF0FA3   razzmatazz #E0218A',
    'red orange #FF5349   red violet #C71585   royal purple #7851A9',
    'salmon #FA8072   sea green #2E8B57   sepia #704214',
    'shadow #8A795D   shamrock #33CC99   shocking pink #FC0FC0',
    'sky blue #76BED0   spring green #A8E4A0   sunglow #FFCC33',
    'tan #D2B48C   teal blue #367588   thistle #D8BFD8',
    'timberwolf #DBD7D2   turquoise blue #06AEA6   violet #8F00FF',
    'violet red #C71585   white #FFFFFF   wild strawberry #FF4F5E',
    'wild watermelon #FD5B78   wisteria #C9A0DC   yellow green #9ACD32',
    'yellow orange #FFAE42'
  ]));
  add('f-gradient', '180 款渐变色速查', '常用渐变组合与 CSS 代码', '🌈', (input, ctx) => {
    const G = [
      ['#667EEA','#764BA2'],['#F093FB','#F5576C'],['#4FACFE','#00F2FE'],['#43E97B','#38F9D7'],
      ['#FA709A','#FEE140'],['#30CFD0','#330867'],['#A8EDEA','#FED6E3'],['#5EE7DF','#B490CA'],
      ['#FF9A9E','#FECFEF'],['#A18CD1','#FBC2EB'],['#FFECD2','#FCB69F'],['#84FAB0','#8FD3F4'],
      ['#0BA5EC','#0055A5'],['#00C6FF','#0072FF'],['#11998E','#38EF7D'],['#FC466B','#3F5EFB'],
      ['#F7971E','#FFD200'],['#8E2DE2','#4A00E0'],['#EE0979','#FF6A00'],['#00B4DB','#0083B0']
    ];
    const kw = String(input || '').trim().toLowerCase();
    const list = kw ? G.filter(p => p.join(' ').toLowerCase().includes(kw)) : G;
    return list.map(([a, b]) => 'linear-gradient(135deg, ' + a + ', ' + b + ')').join('\n') + '\n\n共 ' + list.length + ' 组（内置精选）';
  });
  add('f-colorbook', '配色大全', '按主色生成配套色板', '◐', (input, ctx) => {
    const c = String(input || '#667EEA').trim(); const h = c.replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error('请输入 6 位十六进制颜色，如 #667EEA');
    const r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);
    const mix = (v, t) => Math.round(v + (255 - v) * t);
    const dark = v => Math.round(v * 0.7);
    const hex = (x,y,z) => '#' + [x,y,z].map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
    return '主色：' + c.toUpperCase() + '\n浅色1：' + hex(mix(r,.2),mix(g,.2),mix(b,.2)) + '\n浅色2：' + hex(mix(r,.4),mix(g,.4),mix(b,.4)) + '\n深色：' + hex(dark(r),dark(g),dark(b)) + '\n互补色：' + hex(255-r,255-g,255-b) + '\n\nCSS 变量：\n--color-primary: ' + c + ';\n--color-light: ' + hex(mix(r,.4),mix(g,.4),mix(b,.4)) + ';\n--color-dark: ' + hex(dark(r),dark(g),dark(b)) + ';';
  });
  custom('f-font', '在线字体查看器', '输入字体名，本机实时预览（只用系统字体）', 'Aa', (host, api) => {
    host.appendChild(T.el('div', 'hint', '只使用你电脑已安装的字体，不联网加载。'));
    const row = T.el('div', 'preview-row'); row.appendChild(T.el('label', '', '字体'));
    const inp = document.createElement('input'); inp.type = 'text'; inp.value = 'Microsoft YaHei'; row.appendChild(inp); host.appendChild(row);
    const sizeRow = T.el('div', 'preview-row'); sizeRow.appendChild(T.el('label', '', '字号'));
    const size = document.createElement('input'); size.type = 'number'; size.value = 42; size.min = 8; size.max = 200; sizeRow.appendChild(size); host.appendChild(sizeRow);
    const pre = document.createElement('div'); pre.style.cssText = 'padding:24px;border:1px solid var(--border);border-radius:16px;background:var(--input-bg);margin-top:12px;word-break:break-all'; host.appendChild(pre);
    const txt = document.createElement('textarea'); txt.value = '灵云工具箱 离线可用 ABCabc123 中文排版测试'; txt.style.cssText = 'width:100%;min-height:60px;margin-top:12px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)'; host.appendChild(txt);
    function up() { pre.style.fontFamily = '"' + inp.value + '", sans-serif'; pre.style.fontSize = size.value + 'px'; pre.textContent = txt.value; api.setOutput('font-family: "' + inp.value + '", sans-serif;\nfont-size: ' + size.value + 'px;\n\n' + txt.value); }
    [inp, size, txt].forEach(x => x.addEventListener('input', up)); up();
  });
  custom('f-file2base64', '任意文件转 Base64', '在本地把文件读成 Data URL', '⇧', (host, api) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.style.cssText = 'color:var(--text)'; host.appendChild(inp);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = 'width:100%;min-height:180px;margin-top:12px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)'; host.appendChild(out);
    inp.addEventListener('change', () => {
      const f = inp.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => { out.value = r.result; api.setOutput(r.result); }; r.readAsDataURL(f);
    });
  });
  add('f-base64-revert', 'Base64 还原文件', '把 Data URL 转回可下载文件说明', '⇩', (input, ctx) => {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(input).trim());
    if (!m) throw new Error('请输入 data:...;base64,... 格式');
    const mime = m[1] || 'application/octet-stream'; const b = m[3];
    const bytes = m[2] ? atob(b).length : decodeURIComponent(b).length;
    return 'MIME：' + mime + '\nBase64 长度：' + b.length + '\n解码字节数：' + bytes + '\n\n如需保存文件，可将 Data URL 粘贴到浏览器地址栏并另存，或使用图片处理分类中的工具。';
  });
  add('f-svg-min', 'SVG 压缩工具', '移除注释与多余空白，压缩 SVG 源码', '</>', input => {
    return String(input).replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').replace(/\s*=\s*/g, '=').trim();
  });
  add('f-fontawesome', 'Font Awesome 图标速查', '常用图标类名与 Unicode', '◆', () => L([
    'fa-solid fa-house       首页      fa-solid fa-user       用户',
    'fa-solid fa-gear        设置      fa-solid fa-search     搜索',
    'fa-solid fa-bell        通知      fa-solid fa-envelope   邮件',
    'fa-solid fa-heart       爱心      fa-solid fa-star       星标',
    'fa-solid fa-download    下载      fa-solid fa-upload     上传',
    'fa-solid fa-trash       删除      fa-solid fa-pen        编辑',
    'fa-solid fa-circle-check 成功     fa-solid fa-circle-xmark 失败',
    'fa-solid fa-arrow-right 右箭头    fa-solid fa-chevron-down 下拉',
    'fa-brands fa-github     GitHub    fa-brands fa-weixin    微信',
    'fa-brands fa-chrome     Chrome    fa-brands fa-windows   Windows',
    '提示：图标需要引入 Font Awesome 字体，本工具只提供类名速查。'
  ]));
  add('f-player', '音乐播放器 HTML 生成器', '生成自带控件的本地音频播放代码', '♫', (input, ctx) => {
    const src = String(input || 'music.mp3').trim();
    return '<audio controls preload="metadata" style="width:100%;max-width:480px">\n  <source src="' + T.escapeHtml(src) + '" type="audio/mpeg">\n  你的浏览器不支持 audio 标签。\n</audio>\n\n<!-- 自定义样式可加：background:#0b1020; border-radius:16px; -->';
  });
  add('f-radius', '圆角样式生成器', '一次生成四角独立圆角 CSS', '◜', (input, ctx) => {
    const a = String(input).split(/[\s,]+/).map(Number).filter(x => !isNaN(x));
    const v = (i, d) => a[i] === undefined ? d : a[i];
    const [tl, tr, br, bl] = [v(0, 0), v(1, v(0, 0)), v(2, v(0, 0)), v(3, v(1, v(0, 0)))];
    return 'border-radius: ' + [tl,tr,br,bl].map(x => x + 'px').join(' ') + ';\n\n/* 分别设置 */\nborder-top-left-radius: ' + tl + 'px;\nborder-top-right-radius: ' + tr + 'px;\nborder-bottom-right-radius: ' + br + 'px;\nborder-bottom-left-radius: ' + bl + 'px;';
  });
  add('f-logo', 'Logo 生成器', '用文字与渐变生成 SVG Logo', '✦', (input, ctx) => {
    const text = String(input || 'LY').trim().slice(0, 8);
    const w = Number(ctx.opts.w) || 240, h = Number(ctx.opts.h) || 80;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">\n  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + (ctx.opts.c1 || '#667EEA') + '"/><stop offset="1" stop-color="' + (ctx.opts.c2 || '#764BA2') + '"/></linearGradient></defs>\n  <rect width="' + w + '" height="' + h + '" rx="16" fill="url(#g)"/>\n  <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="' + Math.round(h * 0.42) + '" fill="#fff" font-weight="bold">' + T.escapeHtml(text) + '</text>\n</svg>';
  }, [{ key: 'w', label: '宽度', type: 'number', value: 240 }, { key: 'h', label: '高度', type: 'number', value: 80 }, { key: 'c1', label: '渐变起始色', type: 'text', value: '#667EEA' }, { key: 'c2', label: '渐变结束色', type: 'text', value: '#764BA2' }]);
  add('f-safecolor', 'WEB 安全色', '216 色 Web 安全调色板', '▦', () => {
    const out = []; for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) out.push('#' + [r,g,b].map(x => (x * 51).toString(16).padStart(2, '0')).join(''));
    return out.join(' ') + '\n\n共 ' + out.length + ' 色（#000000 ~ #FFFFFF，每通道 00/33/66/99/CC/FF）';
  });
  add('f-palette', '在线调色板', '基于基色生成 5 级明暗色阶', '◑', input => {
    const h = String(input || '#667EEA').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error('请输入 6 位十六进制色值');
    const rgb = [0,2,4].map(i => parseInt(h.slice(i, i+2), 16));
    const out = [0.2,0.4,0.6,0.8,1].map(t => { const v = rgb.map(x => Math.round(x * t)); return '#' + v.map(x => x.toString(16).padStart(2,'0')).join('').toUpperCase(); });
    return '色阶（暗 → 亮）：\n' + out.join('\n') + '\n\nCSS：\n:root {\n  --c-100: ' + out[4] + ';\n  --c-300: ' + out[2] + ';\n  --c-500: ' + out[0] + ';\n}';
  });
  add('f-chinacolor', '中国传统色彩', '传统色名与色值速查', '中', () => L([
    '朱红 #FF461F   胭脂 #9D2933   绛紫 #8C4356',
    '明黄 #FFF143   缃色 #F0C239   秋香 #D9B611',
    '竹青 #789262   松花 #BCE672   苍翠 #3A5F4C',
    '天青 #7BA05B   月白 #D6ECF0   靛蓝 #177CB0',
    '黛蓝 #4A4266   玄色 #622A1D   乌黑 #3D3B4F',
    '妃色 #ED5736   藕荷 #E7B6C2   芙蓉 #F3B73C',
    '牙色 #E6D7B9   米色 #EDE6C3   霜色 #F2F2F2',
    '赭石 #955539   檀色 #B36D61   琥珀 #CA6924'
  ]));
  add('f-japancolor', '日本传统色彩', '和色名与色值速查', '日', () => L([
    '紅 #CB1B45   桜色 #FEF4F4   桃色 #F09199',
    '山吹 #FFB11B   黄色 #FFE200   枯草 #C5B58C',
    '若竹 #5C8A62   深緑 #365B45   松葉 #728C69',
    '浅葱 #00A3AF   縹色 #4196C6   藍色 #165E83',
    '藤色 #8E8CDF   菫色 #A59ACA   紫 #715685',
    '墨 #333333   炭 #4C4C4C   白 #FFFFFF',
    '茶 #8B5B29   栗 #8C5A36   焦茶 #6B4A2F'
  ]));
  custom('f-html5test', 'HTML5 兼容性检测', '检测本机浏览器支持的 Web API', '✓', (host, api) => {
    const tests = {
      'Canvas': !!document.createElement('canvas').getContext,
      'Web Audio': !!(window.AudioContext || window.webkitAudioContext),
      'Web Crypto': !!(window.crypto && crypto.subtle),
      'WebRTC': !!(window.RTCPeerConnection),
      'WebSocket': !!window.WebSocket,
      'Worker': !!window.Worker,
      'IndexedDB': !!window.indexedDB,
      'localStorage': !!window.localStorage,
      'Geolocation': !!navigator.geolocation,
      'MediaRecorder': !!window.MediaRecorder,
      'Clipboard API': !!navigator.clipboard,
      'Fullscreen': !!document.documentElement.requestFullscreen,
      'IntersectionObserver': !!window.IntersectionObserver,
      'ResizeObserver': !!window.ResizeObserver,
      'CSS Grid': CSS.supports('display', 'grid'),
      'CSS backdrop-filter': CSS.supports('backdrop-filter', 'blur(4px)') || CSS.supports('-webkit-backdrop-filter', 'blur(4px)'),
      'WebGL': (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch (e) { return false; } })()
    };
    const rows = Object.keys(tests).map(k => k.padEnd(24) + (tests[k] ? '✓ 支持' : '✗ 不支持'));
    host.appendChild(T.el('pre', 'code-out', rows.join('\n')));
    api.setOutput(rows.join('\n'));
  });
  add('f-bezier', 'CSS3 贝塞尔曲线生成', '生成 cubic-bezier 过渡曲线代码', '⌁', (input, ctx) => {
    const a = String(input).split(/[\s,]+/).map(Number).filter(x => !isNaN(x));
    const [x1,y1,x2,y2] = [a[0] ?? .25, a[1] ?? .1, a[2] ?? .25, a[3] ?? 1];
    const v = 'cubic-bezier(' + [x1,y1,x2,y2].join(', ') + ')';
    return v + '\n\ntransition: all .3s ' + v + ';\nanimation-timing-function: ' + v + ';\n\n常用预设：\nease        cubic-bezier(.25,.1,.25,1)\nease-in     cubic-bezier(.42,0,1,1)\nease-out    cubic-bezier(0,0,.58,1)\nease-in-out cubic-bezier(.42,0,.58,1)\n弹性        cubic-bezier(.68,-.55,.27,1.55)';
  });
  add('f-keyframes', 'CSS3 关键帧动画模板', '生成常用动画关键帧代码', '↻', (input, ctx) => {
    const name = input || 'myAnim';
    const tpl = {
      fade: '@keyframes ' + name + ' { from { opacity: 0 } to { opacity: 1 } }',
      slide: '@keyframes ' + name + ' { from { transform: translateX(-30px); opacity: 0 } to { transform: translateX(0); opacity: 1 } }',
      bounce: '@keyframes ' + name + ' { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-16px) } }',
      rotate: '@keyframes ' + name + ' { from { transform: rotate(0) } to { transform: rotate(360deg) } }',
      pulse: '@keyframes ' + name + ' { 0%,100% { transform: scale(1) } 50% { transform: scale(1.08) } }'
    };
    return (tpl[ctx.opts.type] || tpl.fade) + '\n\n用法：\n.element { animation: ' + name + ' 1s ease infinite; }';
  }, [{ key: 'type', label: '动画类型', type: 'select', value: 'fade', choices: [['fade','淡入'],['slide','滑入'],['bounce','弹跳'],['rotate','旋转'],['pulse','脉冲']] }]);
  add('f-transition', 'CSS3 过渡动画模板', '生成常用属性过渡代码', '⇢', (input, ctx) => {
    const p = ctx.opts.prop || 'all', d = ctx.opts.dur || '0.3s', e = ctx.opts.ease || 'ease';
    return '.box {\n  transition: ' + p + ' ' + d + ' ' + e + ';\n}\n\n/* 常用组合 */\ntransition: transform .3s ease, opacity .3s ease;\ntransition: all .25s cubic-bezier(.25,.1,.25,1);';
  }, [{ key: 'prop', label: '属性', type: 'text', value: 'all' }, { key: 'dur', label: '时长', type: 'text', value: '0.3s' }, { key: 'ease', label: '缓动', type: 'text', value: 'ease' }]);
  add('f-phonesize', '移动端 UI 尺寸规范', 'iPhone / Android 设计尺寸速查', '▯', () => L([
    'iPhone SE       375×667  @2x  750×1334',
    'iPhone 12/13/14 390×844  @3x  1170×2532',
    'iPhone 15 Pro   393×852  @3x  1179×2556',
    'iPhone 14 Pro Max 430×932 @3x 1290×2796',
    'iPad 10.9"      820×1180 @2x  1640×2360',
    'Android 常见    360×800  @2x/3x',
    'Android 常见    412×915  @2.6x',
    '常用安全区：顶部 44pt，底部 34pt（刘海机）',
    '最小点击区域：44×44pt（iOS）/ 48×48dp（Android）',
    '常用间距：8 / 12 / 16 / 24 / 32'
  ]));
  custom('f-svg-editor', 'SVG 代码编辑预览', '粘贴 SVG 源码在本机预览', '<svg>', (host, api) => {
    const ta = document.createElement('textarea'); ta.value = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" rx="16" fill="#667EEA"/><text x="100" y="66" text-anchor="middle" fill="#fff" font-size="24">SVG</text></svg>';
    ta.style.cssText = 'width:100%;min-height:140px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-family:monospace'; host.appendChild(ta);
    const view = document.createElement('div'); view.style.cssText = 'margin-top:12px;padding:16px;border:1px solid var(--border);border-radius:16px;background:#fff;min-height:140px'; host.appendChild(view);
    function up() { view.innerHTML = ta.value; api.setOutput(ta.value); }
    ta.addEventListener('input', () => { try { up(); } catch (e) { view.textContent = 'SVG 解析失败：' + e.message; } }); up();
  });
  add('f-openweb', '弹出窗口生成器', '生成 window.open 代码与安全参数', '⊞', (input, ctx) => {
    const u = String(input || 'https://example.com');
    const feat = 'width=' + (ctx.opts.w || 800) + ',height=' + (ctx.opts.h || 600) + ',left=100,top=100,resizable=yes,scrollbars=yes';
    return 'const win = window.open(' + JSON.stringify(u) + ', ' + JSON.stringify(ctx.opts.name || '_blank') + ', ' + JSON.stringify(feat) + ');\nif (!win) alert("弹窗被浏览器拦截，请允许本站弹窗");\n\n// 安全：建议加 noopener,noreferrer\nwindow.open(' + JSON.stringify(u) + ', "_blank", "noopener,noreferrer");';
  }, [{ key: 'w', label: '宽度', type: 'number', value: 800 }, { key: 'h', label: '高度', type: 'number', value: 600 }, { key: 'name', label: '窗口名', type: 'text', value: '_blank' }]);
  add('f-js-lib', '常用 JS 库速查', '前端常用库与用途', 'JS', () => L([
    'DOM / 工具：jQuery、lodash、dayjs、underscore',
    '框架：Vue、React、Angular、Svelte、Solid',
    '请求：axios、fetch、ky',
    '图表：Chart.js、ECharts、D3.js',
    '动画：GSAP、Anime.js、motion one',
    '样式：Tailwind CSS、Sass、Less、styled-components',
    '编辑器：Monaco、CodeMirror、Quill',
    '工具链：Vite、Webpack、Rollup、esbuild',
    '校验：Zod、ajv',
    '日期：dayjs、date-fns、moment（维护模式）'
  ]));
  add('f-textformat', '在线自动排版', '把文本按标点自动分段与缩进', '¶', (input, ctx) => {
    const s = String(input).replace(/\r/g, '');
    const paras = s.split(/\n{2,}|(?<=[。！？!?])\s*/).filter(Boolean);
    return paras.map(p => (ctx.opts.indent === '1' ? '　　' : '') + p.trim()).join('\n\n');
  }, [{ key: 'indent', label: '首行缩进(1/0)', type: 'text', value: '1' }]);
  add('f-sprite', 'CSS Sprites 生成器', '由图标坐标生成 background-position 代码', '▦', (input, ctx) => {
    const arr = String(input).split('\n').filter(Boolean).map(l => { const p = l.split(/[\s,]+/); return { name: p[0], x: Number(p[1]) || 0, y: Number(p[2]) || 0 }; });
    if (!arr.length) throw new Error('每行格式：类名 x坐标 y坐标');
    return '.sprite { background-image: url("' + (ctx.opts.url || 'sprite.png') + '"); display:inline-block; }\n\n' + arr.map(o => '.sprite.' + o.name + ' { background-position: -' + o.x + 'px -' + o.y + 'px; }').join('\n');
  }, [{ key: 'url', label: '雪碧图路径', type: 'text', value: 'sprite.png' }]);
  add('f-lottie', 'Lottie 动画预览说明', '本地预览 Lottie 的可用方式', '▶', () => L([
    'Lottie 是 Adobe After Effects 动画经 Bodymovin 导出的 JSON 格式。',
    '本地预览方案：',
    '1. 下载 lottie-web 到项目目录（本工具箱离线不联网加载）',
    '2. 引入 <script src="js/lib/lottie.min.js"></script>',
    '3. lottie.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, path: "data.json" })',
    '注意：本工具箱不内置播放器库，避免引入外部依赖；请在自己的项目本地放置库文件。'
  ]));
  add('f-unit', '网页尺寸单位换算', 'px / rem / em / vw / pt 互算', 'px', (input, ctx) => {
    const px = Number(String(input).match(/[\d.]+/)?.[0] || 16); const root = Number(ctx.opts.root) || 16;
    return px + ' px = ' + (px / root).toFixed(4) + ' rem\n' + px + ' px = ' + (px * 0.75).toFixed(2) + ' pt\n' + px + ' px = ' + (px / root).toFixed(4) + ' em（父级=16px 时）\n' + px + ' px = ' + (px / (window.innerWidth || 1440) * 100).toFixed(3) + ' vw（当前视口 ' + (window.innerWidth || 1440) + 'px）';
  }, [{ key: 'root', label: '根字号 px', type: 'number', value: 16 }]);
  add('f-crx', 'CRX 下载地址解析', '把 Chrome 扩展 ID 解析成下载 URL', 'CRX', input => {
    const id = String(input).trim().replace(/^https?:\/\//, '').split('/')[0];
    if (!/^[a-p]{32}$/.test(id)) throw new Error('请输入 32 位小写 a-p 的扩展 ID');
    return 'https://clients2.google.com/service/update2/crx?response=redirect&prodversion=120.0.0.0&acceptformat=crx2,crx3&x=id%3D' + id + '%26uc\n\n注意：需要联网下载，本工具只生成链接。';
  });
  add('f-css3d', '3D 卡片翻转 CSS', '生成可复制的 3D 翻转卡片代码', '◇', (input, ctx) => {
    return '.card-3d { perspective: 1000px; width: ' + (ctx.opts.w || 240) + 'px; height: ' + (ctx.opts.h || 160) + 'px; }\n.card-3d-inner { position: relative; width:100%; height:100%; transform-style: preserve-3d; transition: transform .6s; }\n.card-3d:hover .card-3d-inner { transform: rotateY(180deg); }\n.card-3d-face { position:absolute; inset:0; backface-visibility:hidden; border-radius:16px; display:grid; place-items:center; background: linear-gradient(135deg,' + (ctx.opts.c1 || '#667EEA') + ',' + (ctx.opts.c2 || '#764BA2') + '); color:#fff; }\n.card-3d-back { transform: rotateY(180deg); }\n\nHTML:\n<div class="card-3d"><div class="card-3d-inner"><div class="card-3d-face">正面</div><div class="card-3d-face card-3d-back">背面</div></div></div>';
  }, [{ key: 'w', label: '宽度', type: 'number', value: 240 }, { key: 'h', label: '高度', type: 'number', value: 160 }, { key: 'c1', label: '起始色', type: 'text', value: '#667EEA' }, { key: 'c2', label: '结束色', type: 'text', value: '#764BA2' }]);
  add('f-glass', '毛玻璃效果 CSS', '生成 glassmorphism 卡片样式', '◫', (input, ctx) => {
    return '.glass {\n  background: rgba(255,255,255,' + (ctx.opts.alpha || '0.08') + ');\n  backdrop-filter: blur(' + (ctx.opts.blur || 16) + 'px);\n  -webkit-backdrop-filter: blur(' + (ctx.opts.blur || 16) + 'px);\n  border: 1px solid rgba(255,255,255,0.18);\n  border-radius: ' + (ctx.opts.radius || 20) + 'px;\n  box-shadow: 0 8px 32px rgba(0,0,0,0.25);\n}';
  }, [{ key: 'alpha', label: '透明度', type: 'text', value: '0.08' }, { key: 'blur', label: '模糊 px', type: 'number', value: 16 }, { key: 'radius', label: '圆角 px', type: 'number', value: 20 }]);
  add('f-neon', '霓虹灯文字 CSS', '生成发光文字样式', '✦', (input, ctx) => {
    const c = ctx.opts.color || '#00E5FF';
    return '.neon {\n  color: #fff;\n  text-shadow: 0 0 4px #fff, 0 0 10px ' + c + ', 0 0 20px ' + c + ', 0 0 40px ' + c + ';\n  font-size: ' + (ctx.opts.size || 48) + 'px;\n  font-weight: bold;\n}\n\nHTML: <div class="neon">' + T.escapeHtml(String(input || 'NEON')) + '</div>';
  }, [{ key: 'color', label: '发光色', type: 'text', value: '#00E5FF' }, { key: 'size', label: '字号 px', type: 'number', value: 48 }]);
  add('f-img-base64', '图片转 Base64 代码', '生成 <img> 内嵌 Data URL 模板', 'IMG', () => L([
    '步骤：',
    '1. 用「前端工具 → 任意文件转 Base64」选择本地图片',
    '2. 复制生成的 data:image/...;base64,... 字符串',
    '3. 粘贴到下面的模板：',
    '',
    '<img src="data:image/png;base64,这里是你的Base64" alt="描述">',
    '',
    'CSS 背景写法：',
    '.bg { background-image: url("data:image/png;base64,这里是你的Base64"); }',
    '',
    '注意：Base64 会使图片体积增大约 33%，适合小图标，不适合大图。'
  ]));
})(window.TB);
