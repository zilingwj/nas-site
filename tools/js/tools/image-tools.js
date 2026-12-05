/* 图片处理工具 · Canvas 本地处理，不上传 */
(function (T) {
  function fileRow(label) {
    const row = T.el('div', 'preview-row');
    row.appendChild(T.el('label', '', label));
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.cssText = 'font-size:11px;color:var(--muted)';
    row.appendChild(input);
    return { row, input };
  }
  function ctrl(label, type, value, extra) {
    const row = T.el('div', 'preview-row');
    row.appendChild(T.el('label', '', label));
    const input = document.createElement(type === 'select' ? 'select' : 'input');
    if (type === 'select') (extra.choices || []).forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; input.appendChild(o); });
    else { input.type = type; if (extra && extra.step) input.step = extra.step; if (extra && extra.min !== undefined) input.min = extra.min; if (extra && extra.max !== undefined) input.max = extra.max; }
    input.value = value;
    row.appendChild(input);
    return { row, input };
  }
  function load(file, cb) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => cb(img, fr.result);
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  T.register({
    id: 'img-format', name: '图片格式转换', cat: '图片处理', icon: '⇄', custom: true,
    desc: 'PNG / JPEG / WebP 互转，全部在本机 Canvas 完成',
    custom(host, api) {
      const f = fileRow('图片');
      const fmt = ctrl('目标格式', 'select', 'image/png', { choices: [['image/png', 'PNG'], ['image/jpeg', 'JPEG'], ['image/webp', 'WebP']] });
      const q = ctrl('质量', 'range', 0.92, { min: 0.1, max: 1, step: 0.02 });
      [f.row, fmt.row, q.row].forEach(r => host.appendChild(r));
      const preview = T.el('div', 'preview-box');
      const img = document.createElement('img');
      img.style.cssText = 'max-width:100%;max-height:220px;border-radius:12px';
      preview.appendChild(img); host.appendChild(preview);
      const save = T.el('button', 'btn primary', '下载转换后的图片');
      save.style.marginTop = '12px'; host.appendChild(save);
      let lastUrl = '';
      function convert() {
        load(f.input.files[0], (source, dataUrl) => {
          const c = canvas(source.width, source.height);
          const x = c.getContext('2d');
          if (fmt.input.value === 'image/jpeg') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
          x.drawImage(source, 0, 0);
          lastUrl = c.toDataURL(fmt.input.value, Number(q.input.value));
          img.src = lastUrl;
          api.setOutput('dataURL 长度：' + lastUrl.length + '\n可直接复制到代码中使用。\n' + lastUrl.slice(0, 180) + '…');
        });
      }
      f.input.addEventListener('change', convert);
      fmt.input.addEventListener('change', convert);
      q.input.addEventListener('input', convert);
      save.addEventListener('click', () => {
        if (!lastUrl) return api.toast('请先选择图片');
        const ext = fmt.input.value.split('/')[1];
        api.downloadUrl('converted.' + ext, lastUrl);
      });
    }
  });

  T.register({
    id: 'img-resize', name: '图片缩放工具', cat: '图片处理', icon: '⤢', custom: true,
    desc: '按指定宽高缩放图片，可锁定比例',
    custom(host, api) {
      const f = fileRow('图片');
      const w = ctrl('宽度', 'number', 800);
      const h = ctrl('高度', 'number', 600);
      const keep = ctrl('锁定比例', 'select', 'yes', { choices: [['yes', '是'], ['no', '否']] });
      [f.row, w.row, h.row, keep.row].forEach(r => host.appendChild(r));
      const preview = T.el('div', 'preview-box');
      const img = document.createElement('img');
      img.style.cssText = 'max-width:100%;max-height:220px;border-radius:12px';
      preview.appendChild(img); host.appendChild(preview);
      const save = T.el('button', 'btn primary', '下载缩放图片');
      save.style.marginTop = '12px'; host.appendChild(save);
      let lastUrl = '', ratio = 1;
      f.input.addEventListener('change', () => load(f.input.files[0], source => {
        ratio = source.width / source.height;
        w.input.value = source.width; h.input.value = source.height;
      }));
      w.input.addEventListener('input', () => { if (keep.input.value === 'yes' && ratio) h.input.value = Math.round(Number(w.input.value) / ratio); });
      h.input.addEventListener('input', () => { if (keep.input.value === 'yes' && ratio) w.input.value = Math.round(Number(h.input.value) * ratio); });
      function run() {
        load(f.input.files[0], source => {
          const c = canvas(Number(w.input.value) || source.width, Number(h.input.value) || source.height);
          c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
          lastUrl = c.toDataURL('image/png');
          img.src = lastUrl;
          api.setOutput('原图：' + source.width + ' × ' + source.height + '\n新图：' + c.width + ' × ' + c.height);
        });
      }
      [w.input, h.input, keep.input].forEach(i => i.addEventListener('change', run));
      save.addEventListener('click', () => lastUrl ? api.downloadUrl('resized.png', lastUrl) : api.toast('请先选择图片'));
    }
  });

  T.register({
    id: 'img-filter', name: '图片灰度 / 黑白 / 反色', cat: '图片处理', icon: '◑', custom: true,
    desc: '本地 Canvas 滤镜处理，支持亮度与对比度',
    custom(host, api) {
      const f = fileRow('图片');
      const mode = ctrl('效果', 'select', 'gray', { choices: [['gray', '灰度'], ['bw', '黑白'], ['invert', '反色'], ['warm', '暖色'], ['cool', '冷色']] });
      const bright = ctrl('亮度', 'range', 100, { min: 0, max: 200, step: 1 });
      const contrast = ctrl('对比度', 'range', 100, { min: 0, max: 200, step: 1 });
      [f.row, mode.row, bright.row, contrast.row].forEach(r => host.appendChild(r));
      const preview = T.el('div', 'preview-box');
      const img = document.createElement('img');
      img.style.cssText = 'max-width:100%;max-height:220px;border-radius:12px';
      preview.appendChild(img); host.appendChild(preview);
      const save = T.el('button', 'btn primary', '下载处理后图片');
      save.style.marginTop = '12px'; host.appendChild(save);
      let lastUrl = '';
      function run() {
        load(f.input.files[0], source => {
          const c = canvas(source.width, source.height), x = c.getContext('2d');
          x.drawImage(source, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
          for (let i = 0; i < p.length; i += 4) {
            let r = p[i], g = p[i + 1], b = p[i + 2];
            if (mode.input.value === 'gray') { const v = 0.299 * r + 0.587 * g + 0.114 * b; r = g = b = v; }
            else if (mode.input.value === 'bw') { const v = (0.299 * r + 0.587 * g + 0.114 * b) > 128 ? 255 : 0; r = g = b = v; }
            else if (mode.input.value === 'invert') { r = 255 - r; g = 255 - g; b = 255 - b; }
            else if (mode.input.value === 'warm') { r = Math.min(255, r * 1.12); g = Math.min(255, g * 1.02); b *= 0.88; }
            else if (mode.input.value === 'cool') { r *= 0.88; g = Math.min(255, g * 1.02); b = Math.min(255, b * 1.12); }
            const brightV = Number(bright.input.value) / 100, contrastV = Number(contrast.input.value) / 100;
            r = Math.max(0, Math.min(255, (r - 128) * contrastV + 128)) * brightV;
            g = Math.max(0, Math.min(255, (g - 128) * contrastV + 128)) * brightV;
            b = Math.max(0, Math.min(255, (b - 128) * contrastV + 128)) * brightV;
            p[i] = r; p[i + 1] = g; p[i + 2] = b;
          }
          x.putImageData(d, 0, 0);
          lastUrl = c.toDataURL('image/png');
          img.src = lastUrl;
          api.setOutput('已处理：' + c.width + ' × ' + c.height + '，效果：' + mode.input.options[mode.input.selectedIndex].text);
        });
      }
      f.input.addEventListener('change', run);
      [mode.input, bright.input, contrast.input].forEach(i => i.addEventListener('input', run));
      save.addEventListener('click', () => lastUrl ? api.downloadUrl('filtered.png', lastUrl) : api.toast('请先选择图片'));
    }
  });

  T.register({
    id: 'img-watermark', name: '图片添加水印', cat: '图片处理', icon: '▤', custom: true,
    desc: '自定义文字水印、位置与透明度',
    custom(host, api) {
      const f = fileRow('图片');
      const text = ctrl('水印文字', 'text', '灵云工具箱');
      const pos = ctrl('位置', 'select', 'bottom-right', { choices: [['top-left', '左上'], ['top-right', '右上'], ['bottom-left', '左下'], ['bottom-right', '右下'], ['center', '居中']] });
      const size = ctrl('字号', 'range', 28, { min: 10, max: 90, step: 1 });
      const alpha = ctrl('透明', 'range', 45, { min: 5, max: 100, step: 1 });
      [f.row, text.row, pos.row, size.row, alpha.row].forEach(r => host.appendChild(r));
      const preview = T.el('div', 'preview-box');
      const img = document.createElement('img');
      img.style.cssText = 'max-width:100%;max-height:220px;border-radius:12px';
      preview.appendChild(img); host.appendChild(preview);
      const save = T.el('button', 'btn primary', '下载带水印图片');
      save.style.marginTop = '12px'; host.appendChild(save);
      let lastUrl = '';
      function run() {
        load(f.input.files[0], source => {
          const c = canvas(source.width, source.height), x = c.getContext('2d');
          x.drawImage(source, 0, 0);
          x.font = '600 ' + size.input.value + 'px sans-serif';
          x.fillStyle = 'rgba(255,255,255,' + (Number(alpha.input.value) / 100) + ')';
          x.strokeStyle = 'rgba(0,0,0,.35)';
          x.lineWidth = 2;
          const tw = x.measureText(text.input.value).width, m = 20;
          let px = m, py = Number(size.input.value) + m;
          if (pos.input.value === 'top-right') px = c.width - tw - m;
          if (pos.input.value === 'bottom-left') py = c.height - m;
          if (pos.input.value === 'bottom-right') { px = c.width - tw - m; py = c.height - m; }
          if (pos.input.value === 'center') { px = (c.width - tw) / 2; py = c.height / 2; }
          x.strokeText(text.input.value, px, py);
          x.fillText(text.input.value, px, py);
          lastUrl = c.toDataURL('image/png');
          img.src = lastUrl;
          api.setOutput('水印已添加：' + text.input.value);
        });
      }
      f.input.addEventListener('change', run);
      [text.input, pos.input, size.input, alpha.input].forEach(i => i.addEventListener('input', run));
      save.addEventListener('click', () => lastUrl ? api.downloadUrl('watermarked.png', lastUrl) : api.toast('请先选择图片'));
    }
  });

  T.register({
    id: 'img-picker', name: '图片取色器', cat: '图片处理', icon: '⌖', custom: true,
    desc: '点击图片任意位置获取 HEX / RGB 色值',
    custom(host, api) {
      const f = fileRow('图片');
      host.appendChild(f.row);
      const preview = T.el('div', 'preview-box');
      const c = document.createElement('canvas');
      c.style.cssText = 'max-width:100%;max-height:300px;cursor:crosshair;border-radius:12px';
      preview.appendChild(c); host.appendChild(preview);
      const swatch = T.el('div', 'preview-row');
      const box = T.el('div');
      box.style.cssText = 'width:60px;height:60px;border-radius:14px;border:1px solid var(--border)';
      const label = T.el('div', 'hint', '点击图片取色');
      swatch.appendChild(box); swatch.appendChild(label); host.appendChild(swatch);
      c.addEventListener('click', e => {
        const rect = c.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) * c.width / rect.width);
        const y = Math.floor((e.clientY - rect.top) * c.height / rect.height);
        const d = c.getContext('2d').getImageData(x, y, 1, 1).data;
        const hex = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
        box.style.background = hex;
        const text = 'HEX：' + hex + '\nRGB：rgb(' + d[0] + ', ' + d[1] + ', ' + d[2] + ')';
        label.textContent = text;
        label.style.whiteSpace = 'pre-line';
        api.setOutput(text);
      });
      f.input.addEventListener('change', () => load(f.input.files[0], source => {
        c.width = source.width; c.height = source.height;
        c.getContext('2d').drawImage(source, 0, 0);
      }));
    }
  });

  T.register({
    id: 'file-base64', name: '任意文件转 Base64', cat: '图片处理', icon: 'B64', custom: true,
    desc: '本地读取文件并输出 data URL，不上传服务器',
    custom(host, api) {
      const f = fileRow('选择文件');
      host.appendChild(f.row);
      f.input.addEventListener('change', () => {
        const file = f.input.files[0];
        if (!file) return;
        const fr = new FileReader();
        fr.onload = () => {
          const data = 'data:' + (file.type || 'application/octet-stream') + ';base64,' + fr.result.split(',')[1];
          api.setOutput(data);
          api.toast('已转换为 data URL，长度 ' + data.length);
        };
        fr.readAsDataURL(file);
      });
    }
  });

  T.register({
    id: 'base64-file', name: 'Base64 还原成文件', cat: '图片处理', icon: '↧', custom: true,
    desc: '粘贴 data URL 或纯 Base64，直接下载还原文件',
    custom(host, api) {
      host.appendChild(T.el('div', 'hint', '粘贴 data URL（推荐）或纯 Base64 字符串。'));
      const ta = document.createElement('textarea');
      ta.style.cssText = 'width:100%;min-height:160px;padding:14px;border-radius:16px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:11px;outline:none';
      ta.placeholder = 'data:image/png;base64,iVBORw0KGgo...';
      host.appendChild(ta);
      const btn = T.el('button', 'btn primary', '下载文件');
      btn.style.marginTop = '12px'; host.appendChild(btn);
      btn.addEventListener('click', () => {
        const s = ta.value.trim();
        if (!s) return api.toast('请先粘贴内容');
        const mime = /^data:([^;]+);base64,/.exec(s);
        const mimeType = mime ? mime[1] : 'application/octet-stream';
        const b64 = mime ? s.split(',')[1] : s;
        const bin = atob(b64.replace(/\s/g, ''));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
        const ext = (mimeType.split('/')[1] || 'bin').replace('jpeg', 'jpg');
        api.downloadUrl('restored.' + ext, url);
        setTimeout(() => URL.revokeObjectURL(url), 3000);
      });
    }
  });
})(window.TB);
