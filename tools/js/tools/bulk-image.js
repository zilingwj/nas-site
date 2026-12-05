/* 批量补齐 · 图片处理（Canvas 本地处理，零上传） */
(function (T) {
  const L = a => a.join('\n');
  function add(id, name, desc, icon, run) { T.register({ id, name, cat: '图片处理', desc, icon, run }); }
  function custom(id, name, desc, icon, fn) { T.register({ id, name, cat: '图片处理', desc, icon, custom: fn }); }
  function ctrl(host, o) {
    const row = T.el('div', 'preview-row'); row.appendChild(T.el('label', '', o.label));
    let n;
    if (o.type === 'select') { n = document.createElement('select'); (o.choices || []).forEach(([v, t]) => { const op = document.createElement('option'); op.value = v; op.textContent = t; n.appendChild(op); }); }
    else { n = document.createElement('input'); n.type = o.type || 'text'; }
    n.value = o.value; n.dataset.opt = o.key; row.appendChild(n); host.appendChild(row);
    return n;
  }
  const btn = (host, text) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = text; host.appendChild(b); return b; };
  const styleTa = 'width:100%;min-height:70px;margin-top:10px;padding:10px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-family:monospace;font-size:11px';

  /* 通用图片处理骨架 */
  function imageTool(id, name, desc, icon, apply, controls, actionLabel) {
    custom(id, name, desc, icon, (host, api) => {
      host.appendChild(T.el('div', 'hint', '图片只在你的浏览器里处理，不会上传。'));
      const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.style.cssText = 'color:var(--text)'; host.appendChild(file);
      (controls || []).forEach(o => ctrl(host, o));
      const run = btn(host, actionLabel || '生成结果');
      const canvas = document.createElement('canvas'); canvas.style.cssText = 'max-width:100%;margin-top:12px;border-radius:14px;border:1px solid var(--border);background:#0b1020'; host.appendChild(canvas);
      const out = document.createElement('textarea'); out.readOnly = true; out.placeholder = '生成后显示 Data URL'; out.style.cssText = styleTa; host.appendChild(out);
      let img = null;
      file.addEventListener('change', () => {
        const f = file.files[0]; if (!f) return;
        const r = new FileReader(); r.onload = () => { img = new Image(); img.onload = () => { canvas.width = img.width; canvas.height = img.height; canvas.getContext('2d').drawImage(img, 0, 0); api.setOutput('已载入 ' + img.width + '×' + img.height); }; img.src = r.result; }; r.readAsDataURL(f);
      });
      run.addEventListener('click', () => {
        if (!img) return api.toast('请先选择图片');
        const opts = {}; (controls || []).forEach(o => { const n = host.querySelector('[data-opt="' + o.key + '"]'); if (n) opts[o.key] = n.value; });
        try {
          const res = apply(canvas.getContext('2d'), img, canvas, opts);
          if (res && res.width) { canvas.width = res.width; canvas.height = res.height; apply(canvas.getContext('2d'), img, canvas, opts); }
          const url = canvas.toDataURL(opts.mime || 'image/png', Number(opts.quality) / 100 || 0.92);
          out.value = url; api.setOutput(url);
          api.toast('已生成，可复制 Data URL');
        } catch (e) { api.toast('处理失败：' + e.message); api.setOutput('处理失败：' + e.message); }
      });
    });
  }
  const O = {
    mime: { key: 'mime', label: '输出格式', type: 'select', value: 'image/png', choices: [['image/png','PNG'],['image/jpeg','JPEG'],['image/webp','WebP']] },
    quality: { key: 'quality', label: '质量(1-100)', type: 'number', value: 92 },
    scale: { key: 'scale', label: '缩放倍数', type: 'number', value: 0.5 }
  };

  imageTool('img-crop', '图片裁剪', '按像素坐标裁剪图片', '✂', (c, img, canvas, o) => {
    const x = Number(o.x) || 0, y = Number(o.y) || 0, w = Number(o.w) || canvas.width, h = Number(o.h) || canvas.height;
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
    c.clearRect(0, 0, canvas.width, canvas.height); canvas.width = w; canvas.height = h; c.drawImage(tmp, 0, 0);
  }, [{ key: 'x', label: 'X', type: 'number', value: 0 }, { key: 'y', label: 'Y', type: 'number', value: 0 }, { key: 'w', label: '宽度', type: 'number', value: 300 }, { key: 'h', label: '高度', type: 'number', value: 200 }, O.mime]);
  imageTool('img-nine', '九宫格切图', '切成 3×3 九张图（预览第一张）', '⊞', (c, img, canvas) => {
    const size = Math.min(canvas.width, canvas.height); const s = Math.floor(size / 3);
    canvas.width = s; canvas.height = s; c.drawImage(img, 0, 0, s * 3, s * 3, 0, 0, s, s);
  });
  imageTool('img-zoom', '在线缩放照片', '按比例缩放图片', '⇲', (c, img, canvas, o) => {
    const s = Number(o.scale) || 0.5; const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    canvas.width = w; canvas.height = h; c.drawImage(img, 0, 0, w, h);
  }, [O.scale, O.mime, O.quality]);
  imageTool('img-format', '在线修改图片格式', 'PNG / JPEG / WebP 互转', '⇄', () => {}, [O.mime, O.quality]);
  imageTool('img-watermark', '图片加水印', '在右下角叠加文字水印', '◱', (c, img, canvas, o) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    c.font = (Number(o.size) || 28) + 'px sans-serif'; c.fillStyle = o.color || 'rgba(255,255,255,.7)';
    c.textAlign = 'right'; c.fillText(o.text || '灵云工具箱', canvas.width - 16, canvas.height - 16);
  }, [{ key: 'text', label: '水印文字', type: 'text', value: '灵云工具箱' }, { key: 'size', label: '字号', type: 'number', value: 28 }, { key: 'color', label: '颜色', type: 'text', value: 'rgba(255,255,255,.7)' }, O.mime]);
  imageTool('img-bgcolor', '修改图片背景颜色', '把接近白色的背景替换为指定颜色', '▧', (c, img, canvas, o) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = c.getImageData(0, 0, canvas.width, canvas.height); const a = d.data;
    const col = parseColor(o.color || '#ffffff'); const tol = Number(o.tol) || 40;
    for (let i = 0; i < a.length; i += 4) if (a[i] > 255 - tol && a[i+1] > 255 - tol && a[i+2] > 255 - tol) { a[i] = col[0]; a[i+1] = col[1]; a[i+2] = col[2]; }
    c.putImageData(d, 0, 0);
  }, [{ key: 'color', label: '新背景色', type: 'text', value: '#667EEA' }, { key: 'tol', label: '容差', type: 'number', value: 40 }, O.mime]);
  imageTool('img-rotate', '图片旋转工具', '按角度旋转 90/180/270', '↻', (c, img, canvas, o) => {
    const deg = Number(o.deg) || 90; const rad = deg * Math.PI / 180;
    const w = Math.abs(canvas.width * Math.cos(rad)) + Math.abs(canvas.height * Math.sin(rad));
    const h = Math.abs(canvas.width * Math.sin(rad)) + Math.abs(canvas.height * Math.cos(rad));
    canvas.width = Math.round(w); canvas.height = Math.round(h);
    c.translate(canvas.width / 2, canvas.height / 2); c.rotate(rad); c.drawImage(img, -img.width / 2, -img.height / 2);
  }, [{ key: 'deg', label: '角度(90/180/270)', type: 'number', value: 90 }, O.mime]);
  imageTool('img-flip', '图片翻转工具', '水平或垂直镜像', '⇋', (c, img, canvas, o) => {
    c.translate(canvas.width / 2, canvas.height / 2);
    if (o.dir === 'v') c.scale(1, -1); else c.scale(-1, 1);
    c.drawImage(img, -canvas.width / 2, -canvas.height / 2);
  }, [{ key: 'dir', label: '方向', type: 'select', value: 'h', choices: [['h','水平'],['v','垂直']] }, O.mime]);
  function parseColor(s) { const h = String(s).replace('#', ''); if (/^[0-9a-f]{6}$/i.test(h)) return [0,2,4].map(i => parseInt(h.slice(i, i+2), 16)); return [255,255,255]; }
  imageTool('img-gray', '灰度图制作', '把图片转为灰度', '◐', (c, img, canvas) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = c.getImageData(0,0,canvas.width,canvas.height), a = d.data;
    for (let i=0;i<a.length;i+=4) { const g = a[i]*.299 + a[i+1]*.587 + a[i+2]*.114; a[i]=a[i+1]=a[i+2]=g; }
    c.putImageData(d,0,0);
  }, [O.mime]);
  imageTool('img-bw', '黑白图制作', '阈值二值化', '◑', (c, img, canvas, o) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = c.getImageData(0,0,canvas.width,canvas.height), a = d.data, t = Number(o.th) || 128;
    for (let i=0;i<a.length;i+=4) { const g = a[i]*.299 + a[i+1]*.587 + a[i+2]*.114; const v = g > t ? 255 : 0; a[i]=a[i+1]=a[i+2]=v; }
    c.putImageData(d,0,0);
  }, [{ key: 'th', label: '阈值', type: 'number', value: 128 }, O.mime]);
  imageTool('img-signature', '手写签名提取', '把签名图片转成透明背景黑白图', '✎', (c, img, canvas, o) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = c.getImageData(0,0,canvas.width,canvas.height), a = d.data, t = Number(o.th) || 180;
    for (let i=0;i<a.length;i+=4) { const g = (a[i]+a[i+1]+a[i+2])/3; if (g > t) { a[i]=a[i+1]=a[i+2]=255; a[i+3]=0; } else { a[i]=a[i+1]=a[i+2]=0; a[i+3]=255; } }
    c.putImageData(d,0,0);
  }, [{ key: 'th', label: '阈值', type: 'number', value: 180 }, O.mime]);
  imageTool('img-compress', '图片压缩工具', '按质量压缩为 JPEG/WebP', '⇣', () => {}, [O.mime, O.quality]);
  imageTool('img-radius', '图片切圆角', '把图片裁成圆角形状', '◜', (c, img, canvas, o) => {
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const r = Number(o.r) || 24;
    c.globalCompositeOperation = 'destination-in';
    c.beginPath(); c.roundRect(0, 0, canvas.width, canvas.height, r); c.fill(); c.globalCompositeOperation = 'source-over';
  }, [{ key: 'r', label: '圆角半径', type: 'number', value: 24 }, O.mime]);

  const formats = [
    ['png2jpg','PNG 转 JPG','image/jpeg'],['jpg2png','JPG 转 PNG','image/png'],['png2webp','PNG 转 WebP','image/webp'],
    ['webp2png','WebP 转 PNG','image/png'],['jpg2webp','JPG 转 WebP','image/webp'],['avif2png','AVIF 转 PNG','image/png'],
    ['avif2jpg','AVIF 转 JPG','image/jpeg'],['tiff2png','TIFF 转 PNG','image/png'],['tiff2jpg','TIFF 转 JPG','image/jpeg'],
    ['jfif2jpg','JFIF 转 JPG','image/jpeg'],['gif2png','GIF 转 PNG','image/png'],['bmp2png','BMP 转 PNG','image/png']
  ];
  formats.forEach(([id, name, mime]) => imageTool('img-' + id, name, '浏览器本地转换，选择图片后点生成', '⇄', () => {}, [{ key: 'mime', label: '输出格式', type: 'select', value: mime, choices: [[mime, mime.split('/')[1].toUpperCase()]] }, O.quality]));

  custom('img-text2img', '文字生成图片', '把文字绘制成图片并下载 Data URL', 'T', (host, api) => {
    const ta = document.createElement('textarea'); ta.value = '灵云工具箱\n离线可用'; ta.style.cssText = 'width:100%;min-height:80px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)'; host.appendChild(ta);
    const c1 = ctrl(host, { key: 'bg', label: '背景色', type: 'text', value: '#0B1020' });
    const c2 = ctrl(host, { key: 'fg', label: '文字色', type: 'text', value: '#64FFDA' });
    ctrl(host, { key: 'size', label: '字号', type: 'number', value: 48 });
    const run = btn(host, '生成图片'); const canvas = document.createElement('canvas'); canvas.style.cssText = 'max-width:100%;margin-top:12px'; host.appendChild(canvas);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = styleTa; host.appendChild(out);
    run.addEventListener('click', () => {
      const arr = ta.value.split('\n'); const size = Number(host.querySelector('[data-opt="size"]').value) || 48;
      canvas.width = Math.max(200, ...arr.map(l => l.length * size)); canvas.height = arr.length * size * 1.4 + 20;
      const c = canvas.getContext('2d'); c.fillStyle = c1.value; c.fillRect(0,0,canvas.width,canvas.height);
      c.fillStyle = c2.value; c.font = 'bold ' + size + 'px sans-serif'; c.textBaseline = 'top';
      arr.forEach((l, i) => c.fillText(l, 10, 10 + i * size * 1.4));
      out.value = canvas.toDataURL('image/png'); api.setOutput(out.value);
    });
  });
  custom('img-picker', '图片取色器', '点击图片任意位置读取颜色', '◉', (host, api) => {
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.style.cssText = 'color:var(--text)'; host.appendChild(file);
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'max-width:100%;margin-top:12px;cursor:crosshair;border-radius:12px'; host.appendChild(canvas);
    const info = T.el('div', 'hint', '选择图片后点击取色'); host.appendChild(info);
    file.addEventListener('change', () => { const f = file.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { canvas.width = im.width; canvas.height = im.height; canvas.getContext('2d').drawImage(im,0,0); }; im.src = r.result; }; r.readAsDataURL(f); });
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) * canvas.width / r.width), y = Math.floor((e.clientY - r.top) * canvas.height / r.height);
      const d = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
      const h = '#' + [d[0],d[1],d[2]].map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
      info.textContent = '坐标 (' + x + ',' + y + ')  颜色 ' + h + '  rgba(' + d[0] + ',' + d[1] + ',' + d[2] + ',' + d[3] + ')';
      api.setOutput(h);
    });
  });
  custom('img-doodle', '涂鸦绘画板', '本地画布涂鸦并导出 PNG', '✎', (host, api) => {
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 360; canvas.style.cssText = 'max-width:100%;background:#fff;border-radius:12px;cursor:crosshair'; host.appendChild(canvas);
    const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0,0,600,360);
    ctrl(host, { key: 'color', label: '画笔颜色', type: 'text', value: '#e11d48' });
    ctrl(host, { key: 'w', label: '画笔粗细', type: 'number', value: 4 });
    const clear = btn(host, '清空画布'); const save = btn(host, '导出图片');
    let down = false;
    const pos = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }; };
    canvas.addEventListener('pointerdown', e => { down = true; const p = pos(e); c.beginPath(); c.moveTo(p.x, p.y); });
    canvas.addEventListener('pointermove', e => { if (!down) return; const p = pos(e); c.strokeStyle = host.querySelector('[data-opt="color"]').value; c.lineWidth = Number(host.querySelector('[data-opt="w"]').value) || 4; c.lineCap = 'round'; c.lineTo(p.x, p.y); c.stroke(); });
    window.addEventListener('pointerup', () => { down = false; });
    clear.addEventListener('click', () => { c.fillStyle = '#fff'; c.fillRect(0,0,600,360); });
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = styleTa; host.appendChild(out);
    save.addEventListener('click', () => { out.value = canvas.toDataURL('image/png'); api.setOutput(out.value); api.toast('已生成'); });
  });
  add('img-spec', '证件照尺寸标准', '常见证件照像素与尺寸对照', '▣', () => L([
    '一寸照     25×35mm    295×413px（300dpi）',
    '小一寸     22×32mm    260×378px',
    '大一寸     33×48mm    390×567px',
    '二寸照     35×49mm    413×579px',
    '小二寸     35×45mm    413×531px',
    '大二寸     35×53mm    413×626px',
    '护照照片   33×48mm    390×567px，白底',
    '签证照片   51×51mm    600×600px，白底',
    '美国签证   51×51mm    600×600px，白底',
    '社保卡     26×32mm    300×380px',
    '驾驶证     22×32mm    260×378px，白底'
  ]));
  add('img-exif', '照片 Exif 信息查看', '本地读取 JPEG 的基础 Exif 字段说明', 'i', () => L([
    '本工具提供离线读取方法：',
    '1. 用「任意文件转 Base64」读取图片',
    '2. 查找 JPEG 中的 APP1 段（FF E1），其中 "Exif\\0\\0" 之后为 TIFF 结构',
    '3. 常见标签：',
    '   0x010F Make 厂商',
    '   0x0110 Model 型号',
    '   0x0112 Orientation 方向',
    '   0x0132 DateTime 拍摄时间',
    '   0x829A ExposureTime 曝光时间',
    '   0x829D FNumber 光圈',
    '   0x8827 ISOSpeedRatings ISO',
    '   0x9003 DateTimeOriginal 原始拍摄时间',
    '   0xA002 / 0xA003 图像宽高',
    '注意：浏览器 Canvas 会丢失 Exif，读取原始文件字节才能获取。'
  ]));
  add('img-avatar', '头像生成器', '按文字生成渐变头像 SVG', '☺', (input, ctx) => {
    const t = String(input || '灵').slice(0, 2);
    const color = ['#667EEA','#764BA2','#F093FB','#4FACFE','#43E97B','#FF9A9E'][Math.abs([...t].reduce((a,c)=>a+c.codePointAt(0),0)) % 6];
    const n = Number(ctx.opts.size) || 160;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + n + '" height="' + n + '" viewBox="0 0 160 160">\n  <defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + color + '"/><stop offset="1" stop-color="#111827"/></linearGradient></defs>\n  <rect width="160" height="160" rx="80" fill="url(#a)"/>\n  <text x="80" y="88" text-anchor="middle" dominant-baseline="middle" font-size="64" fill="#fff" font-family="sans-serif">' + T.escapeHtml(t) + '</text>\n</svg>';
  }, [{ key: 'size', label: '尺寸', type: 'number', value: 160 }]);
  add('img-placeholder', '占位图片生成', '生成 SVG 占位图代码', '▨', (input, ctx) => {
    const [w, h] = String(input || '600 300').split(/[\sx×,]+/).map(Number);
    const W = w || 600, H = h || 300, text = ctx.opts.text || W + ' × ' + H;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '">\n  <rect width="100%" height="100%" fill="#e5e7eb"/>\n  <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="#9ca3af" font-size="28" font-family="sans-serif">' + T.escapeHtml(text) + '</text>\n</svg>';
  }, [{ key: 'text', label: '占位文字', type: 'text', value: '' }]);
  add('img-to-svg', '图片嵌入 SVG', '把 Data URL 包进 SVG 外壳', '</>', input => {
    const d = String(input).trim();
    if (!d.startsWith('data:image/')) throw new Error('请输入 data:image/...;base64,...');
    const m = /^data:image\/(\w+);base64,/.exec(d); const w = 400, h = 300;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">\n  <image href="' + d + '" width="' + w + '" height="' + h + '" preserveAspectRatio="xMidYMid slice"/>\n</svg>\n\n<!-- 原格式：' + m[1] + ' -->';
  });
  add('img-gif-frame', 'GIF 转帧说明', '本地拆帧方法与浏览器支持说明', 'GIF', () => L([
    '浏览器可用 createImageBitmap(file, { resizeWidth }) 逐帧解码动图。',
    '流程：',
    '1. 读取本地 GIF 为 Blob',
    '2. 循环 createImageBitmap(blob, { frameIndex: i })',
    '3. 每帧绘制到 canvas，导出 PNG',
    '4. 捕获 InvalidStateError 表示帧已结束',
    'Chrome / Edge / Firefox 支持；Safari 支持有限。',
    '如需合成 GIF，可在项目本地引入 gif.js 等开源库，保持离线。'
  ]));
  add('img-data23d', '三维数据可视化说明', '本地 3D 可视化的离线方案', '◈', () => L([
    '离线方案：',
    '1. 在项目本地放置 three.js（不要再引用 CDN）',
    '2. 用 Canvas/WebGL 渲染点云或柱状图',
    '3. 数据从本地 JSON/CSV 读取',
    '本工具箱不加载任何外部库，因此不在站内提供 3D 渲染；建议单独建本地页面。',
    '常用库：three.js / babylon.js / echarts-gl，均可下载到本地使用。'
  ]));
})(window.TB);
