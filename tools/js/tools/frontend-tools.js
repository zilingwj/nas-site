/* 前端 CSS 生成工具 · 交互预览，全部本地 */
(function (T) {
  function ctrl(label, type, value, extra) {
    const row = T.el('div', 'preview-row');
    row.appendChild(T.el('label', '', T.escapeHtml(label)));
    let input;
    if (type === 'select') {
      input = document.createElement('select');
      (extra.choices || []).forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; input.appendChild(o); });
      input.value = value;
    } else {
      input = document.createElement('input');
      input.type = type;
      input.value = value;
      if (extra && extra.min !== undefined) input.min = extra.min;
      if (extra && extra.max !== undefined) input.max = extra.max;
      if (extra && extra.step !== undefined) input.step = extra.step;
    }
    row.appendChild(input);
    return { row, input };
  }
  function block(title) { return T.el('div', 'hint', title); }

  T.register({
    id: 'glass-css', name: '毛玻璃 CSS 生成器', cat: '前端工具', icon: '▧', custom: true,
    desc: '调参数实时预览液态玻璃效果，一键复制 CSS',
    custom(host, api) {
      host.appendChild(block('调节参数，预览实时更新。生成的 CSS 可直接粘到项目里。'));
      const color = ctrl('底色', 'color', '#141a2a');
      const blur = ctrl('模糊', 'range', 24, { min: 0, max: 60, step: 1 });
      const alpha = ctrl('透明', 'range', 35, { min: 5, max: 90, step: 1 });
      const radius = ctrl('圆角', 'range', 28, { min: 0, max: 60, step: 1 });
      [color, blur, alpha, radius].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const card = T.el('div');
      card.style.cssText = 'width:220px;height:120px;display:grid;place-items:center;border-radius:20px;color:#dceaff;font-size:13px;letter-spacing:2px;';
      preview.appendChild(card); host.appendChild(preview);
      function update() {
        const a = (Number(alpha.input.value) / 100).toFixed(2);
        const css = '.glass {\n  background: ' + color.input.value + ';\n  background: color-mix(in srgb, ' + color.input.value + ' ' + Math.round(a * 100) + '%, transparent);\n  backdrop-filter: blur(' + blur.input.value + 'px) saturate(180%);\n  -webkit-backdrop-filter: blur(' + blur.input.value + 'px) saturate(180%);\n  border: 1px solid rgba(200,220,255,.2);\n  border-radius: ' + radius.input.value + 'px;\n  box-shadow: 0 30px 50px rgba(0,0,0,.55), inset 0 1px 3px rgba(255,255,255,.15);\n}';
        card.style.background = color.input.value + Math.round(a * 255).toString(16).padStart(2, '0');
        card.style.backdropFilter = 'blur(' + blur.input.value + 'px)';
        card.style.borderRadius = radius.input.value + 'px';
        card.style.border = '1px solid rgba(200,220,255,.2)';
        card.textContent = 'GLASS PREVIEW';
        api.setOutput(css);
      }
      [color.input, blur.input, alpha.input, radius.input].forEach(i => i.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'neon-css', name: '霓虹灯文字 CSS', cat: '前端工具', icon: '✦', custom: true,
    desc: '发光文字参数可视化调节，输出完整 CSS',
    custom(host, api) {
      host.appendChild(block('适合标题、按钮与科技风界面。'));
      const text = ctrl('文字', 'text', 'NEON');
      const color = ctrl('光色', 'color', '#7fb0ff');
      const blur = ctrl('光晕', 'range', 18, { min: 0, max: 60, step: 1 });
      const size = ctrl('字号', 'range', 40, { min: 12, max: 90, step: 1 });
      [text, color, blur, size].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const span = T.el('div');
      span.style.fontWeight = '600';
      preview.appendChild(span); host.appendChild(preview);
      function update() {
        const c = color.input.value, b = blur.input.value;
        const css = '.neon {\n  color: ' + c + ';\n  font-size: ' + size.input.value + 'px;\n  font-weight: 600;\n  text-shadow: 0 0 ' + b + 'px ' + c + ',\n               0 0 ' + (b * 2) + 'px ' + c + ',\n               0 0 ' + (b * 4) + 'px ' + c + ';\n}';
        span.textContent = text.input.value;
        span.style.color = c;
        span.style.fontSize = size.input.value + 'px';
        span.style.textShadow = '0 0 ' + b + 'px ' + c + ', 0 0 ' + (b * 2) + 'px ' + c;
        api.setOutput(css);
      }
      [text.input, color.input, blur.input, size.input].forEach(i => i.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'radius-css', name: '圆角 border-radius', cat: '前端工具', icon: '◜', custom: true,
    desc: '四角独立调节，实时预览并输出代码',
    custom(host, api) {
      const keys = ['左上', '右上', '右下', '左下'];
      const ctrls = keys.map(k => ctrl(k, 'range', 24, { min: 0, max: 80, step: 1 }));
      ctrls.forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const box = T.el('div');
      box.style.cssText = 'width:180px;height:100px;background:linear-gradient(145deg,#4a6fd0,#8b5cf6);border:1px solid rgba(200,220,255,.4);';
      preview.appendChild(box); host.appendChild(preview);
      function update() {
        const v = ctrls.map(c => c.input.value + 'px');
        box.style.borderRadius = v.join(' ');
        api.setOutput('border-radius: ' + v.join(' ' ) + ';');
      }
      ctrls.forEach(c => c.input.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'gradient-css', name: 'CSS 渐变生成器', cat: '前端工具', icon: '◒', custom: true,
    desc: '双色线性渐变，角度与色标实时可调',
    custom(host, api) {
      const c1 = ctrl('起始色', 'color', '#4a6fd0');
      const c2 = ctrl('结束色', 'color', '#8b5cf6');
      const angle = ctrl('角度', 'range', 135, { min: 0, max: 360, step: 1 });
      [c1, c2, angle].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const box = T.el('div');
      box.style.cssText = 'width:100%;height:110px;border-radius:18px;border:1px solid rgba(200,220,255,.25)';
      preview.appendChild(box); host.appendChild(preview);
      function update() {
        const grad = 'linear-gradient(' + angle.input.value + 'deg, ' + c1.input.value + ' 0%, ' + c2.input.value + ' 100%)';
        box.style.background = grad;
        api.setOutput('background: ' + grad + ';');
      }
      [c1.input, c2.input, angle.input].forEach(i => i.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'flex-playground', name: 'CSS Flex 布局预览', cat: '前端工具', icon: '▦', custom: true,
    desc: '可视化调整 justify / align / direction，输出 CSS',
    custom(host, api) {
      const justify = ctrl('主轴', 'select', 'center', { choices: [['flex-start', 'flex-start'], ['center', 'center'], ['flex-end', 'flex-end'], ['space-between', 'space-between'], ['space-around', 'space-around']] });
      const align = ctrl('交叉轴', 'select', 'center', { choices: [['stretch', 'stretch'], ['flex-start', 'flex-start'], ['center', 'center'], ['flex-end', 'flex-end']] });
      const dir = ctrl('方向', 'select', 'row', { choices: [['row', 'row'], ['row-reverse', 'row-reverse'], ['column', 'column'], ['column-reverse', 'column-reverse']] });
      const wrap = ctrl('换行', 'select', 'nowrap', { choices: [['nowrap', 'nowrap'], ['wrap', 'wrap']] });
      const count = ctrl('元素数', 'range', 4, { min: 1, max: 8, step: 1 });
      [justify, align, dir, wrap, count].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const box = T.el('div');
      box.style.cssText = 'width:100%;min-height:140px;gap:8px;padding:12px;border:1px dashed rgba(160,190,255,.3);border-radius:16px;';
      preview.appendChild(box); host.appendChild(preview);
      function update() {
        box.style.display = 'flex';
        box.style.justifyContent = justify.input.value;
        box.style.alignItems = align.input.value;
        box.style.flexDirection = dir.input.value;
        box.style.flexWrap = wrap.input.value;
        box.innerHTML = '';
        for (let i = 0; i < Number(count.input.value); i++) {
          const item = T.el('div', '', String(i + 1));
          item.style.cssText = 'min-width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:rgba(100,150,255,.25);border:1px solid rgba(160,200,255,.4);color:#dceaff;font-size:12px';
          box.appendChild(item);
        }
        api.setOutput('.container {\n  display: flex;\n  justify-content: ' + justify.input.value + ';\n  align-items: ' + align.input.value + ';\n  flex-direction: ' + dir.input.value + ';\n  flex-wrap: ' + wrap.input.value + ';\n  gap: 8px;\n}');
      }
      [justify, align, dir, wrap, count].forEach(c => c.input.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'neumorphism-css', name: '新拟态 CSS 生成器', cat: '前端工具', icon: '◎', custom: true,
    desc: '调节背景、距离与强度，生成 New Umorphism 样式',
    custom(host, api) {
      const bg = ctrl('背景色', 'color', '#1c2233');
      const dist = ctrl('距离', 'range', 8, { min: 1, max: 24, step: 1 });
      const blur = ctrl('模糊', 'range', 16, { min: 2, max: 50, step: 1 });
      const radius = ctrl('圆角', 'range', 24, { min: 0, max: 60, step: 1 });
      [bg, dist, blur, radius].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const box = T.el('div');
      box.style.cssText = 'width:160px;height:110px;display:grid;place-items:center;color:#9fb4d8;font-size:12px';
      preview.appendChild(box); host.appendChild(preview);
      function update() {
        const c = bg.input.value, d = Number(dist.input.value), b = Number(blur.input.value);
        const light = 'rgba(255,255,255,.12)', dark = 'rgba(0,0,0,.55)';
        box.style.background = c;
        box.style.borderRadius = radius.input.value + 'px';
        box.style.boxShadow = d + 'px ' + d + 'px ' + b + 'px ' + dark + ', -' + d + 'px -' + d + 'px ' + b + 'px ' + light;
        box.textContent = 'NEUMORPHISM';
        api.setOutput('.neo {\n  background: ' + c + ';\n  border-radius: ' + radius.input.value + 'px;\n  box-shadow: ' + d + 'px ' + d + 'px ' + b + 'px ' + dark + ',\n              -' + d + 'px -' + d + 'px ' + b + 'px ' + light + ';\n}');
      }
      [bg, dist, blur, radius].forEach(c => c.input.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'shadow-css', name: 'Box-shadow 生成器', cat: '前端工具', icon: '▣', custom: true,
    desc: '可视化调节阴影偏移、模糊与颜色',
    custom(host, api) {
      const x = ctrl('X 偏移', 'range', 12, { min: -40, max: 40, step: 1 });
      const y = ctrl('Y 偏移', 'range', 20, { min: -40, max: 40, step: 1 });
      const blur = ctrl('模糊', 'range', 30, { min: 0, max: 80, step: 1 });
      const spread = ctrl('扩散', 'range', 0, { min: -20, max: 40, step: 1 });
      const color = ctrl('颜色', 'color', '#000000');
      const alpha = ctrl('透明', 'range', 45, { min: 5, max: 100, step: 1 });
      [x, y, blur, spread, color, alpha].forEach(c => host.appendChild(c.row));
      const preview = T.el('div', 'preview-box');
      const box = T.el('div');
      box.style.cssText = 'width:160px;height:100px;border-radius:20px;background:rgba(100,150,255,.25);border:1px solid rgba(200,220,255,.3)';
      preview.appendChild(box); host.appendChild(preview);
      function update() {
        const a = (Number(alpha.input.value) / 100).toFixed(2);
        const rgba = color.input.value + Math.round(a * 255).toString(16).padStart(2, '0');
        const sh = x.input.value + 'px ' + y.input.value + 'px ' + blur.input.value + 'px ' + spread.input.value + 'px ' + rgba;
        box.style.boxShadow = sh;
        api.setOutput('box-shadow: ' + sh + ';');
      }
      [x, y, blur, spread, color, alpha].forEach(c => c.input.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'palette-gen', name: '配色方案生成', cat: '前端工具', icon: '◈', custom: true,
    desc: '基于主色生成明暗梯度色板',
    custom(host, api) {
      const base = ctrl('主色', 'color', '#4a6fd0');
      host.appendChild(base.row);
      const preview = T.el('div', 'preview-box');
      const palette = T.el('div');
      palette.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center';
      preview.appendChild(palette); host.appendChild(preview);
      function update() {
        const h = base.input.value;
        const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
        const hsl = T.__rgbToHsl ? T.__rgbToHsl(r, g, b) : null;
        const shades = [0.15, 0.3, 0.5, 0.7, 0.85, 1].map(k => '#' + [r, g, b].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('').toUpperCase());
        palette.innerHTML = '';
        shades.forEach(c => {
          const sw = T.el('div');
          sw.style.cssText = 'width:70px;height:70px;border-radius:16px;display:grid;place-items:end center;padding-bottom:6px;font-size:9px;color:#fff;border:1px solid rgba(255,255,255,.2)';
          sw.style.background = c;
          sw.textContent = c;
          palette.appendChild(sw);
        });
        api.setOutput(shades.join('\n'));
      }
      base.input.addEventListener('input', update);
      update();
    }
  });

  T.register({
    id: 'css-minify', name: 'CSS / JS / HTML 压缩', cat: '前端工具', icon: '⛭',
    desc: '去掉注释与多余空白（保留字符串内容）',
    options: [{ key: 'mode', label: '类型', type: 'select', value: 'css', choices: [['css', 'CSS'], ['js', 'JS'], ['html', 'HTML']] }],
    run(input, ctx) {
      let out = '', i = 0, quote = null;
      const n = input.length;
      const lineComment = ctx.opts.mode !== 'html';
      while (i < n) {
        const c = input[i], next = input[i + 1];
        if (quote) {
          out += c;
          if (c === '\\' && i + 1 < n) { out += next; i += 2; continue; }
          if (c === quote) quote = null;
          i++; continue;
        }
        if (c === '"' || c === "'" || (ctx.opts.mode === 'html' && c === '`')) { quote = c; out += c; i++; continue; }
        if (lineComment && c === '/' && next === '*') { i += 2; while (i + 1 < n && !(input[i] === '*' && input[i + 1] === '/')) i++; i += 2; continue; }
        if (lineComment && c === '/' && next === '/') { while (i < n && input[i] !== '\n') i++; continue; }
        if (/\s/.test(c)) {
          if (!/\s/.test(out.slice(-1))) out += ' ';
          i++; continue;
        }
        out += c; i++;
      }
      return out.replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;\}/g, '}').trim();
    }
  });
})(window.TB);
