/* 灵云工具箱 · 工具串联（通用数据流，零依赖） */
(function (T) {
  const $ = T.$;
  const state = {
    steps: [],
    index: -1,
    pending: null,
    last: null,
    handlers: {}
  };

  function bind(handlers) { state.handlers = handlers || {}; }

  /* ---------- 载荷识别 ---------- */
  function detect(text, image) {
    if (image) return 'image';
    const t = String(text == null ? '' : text).trim();
    if (!t) return 'empty';
    if (/^data:image\//i.test(t)) return 'image';
    if (/^data:[^;,\s]+;base64,/i.test(t)) return 'file';
    try { JSON.parse(t); return 'json'; } catch (e) {}
    return 'text';
  }

  function mimeOf(dataUrl) {
    const m = /^data:([^;,]+)/i.exec(String(dataUrl || ''));
    return m ? m[1] : '';
  }

  /* 由文本（或 Data URL）构造标准载荷，供流程画布在无工作区时使用 */
  function makePayload(text, image) {
    const str = text == null ? '' : String(text);
    const img = image || (/^data:image\//i.test(str.trim()) ? str.trim() : null);
    return {
      type: detect(str, img),
      text: str,
      image: img,
      mime: mimeOf(img || str),
      source: '',
      time: Date.now()
    };
  }

  /* 未绘制的默认画布（透明）不能当结果，否则下游会拿到 300×150 空白图 */
  function blankCanvas(canvas) {
    try {
      const s = document.createElement('canvas');
      s.width = 6; s.height = 6;
      const c = s.getContext('2d', { willReadFrequently: true });
      c.drawImage(canvas, 0, 0, 6, 6);
      const d = c.getImageData(0, 0, 6, 6).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return false;
      return true;
    } catch (e) { return false; }
  }

  /* 从指定容器重新采集最终输出（默认当前工作区），避免只拿到一句描述文字 */
  function collect(tool, fallback, rootNode) {
    const body = rootNode || $('#workBody');
    let text = fallback == null ? '' : String(fallback);
    const outArea = body ? body.querySelector('#outArea') : $('#outArea');
    if (outArea && outArea.value) text = outArea.value;
    if (body) {
      const pre = body.querySelector('pre.code-out');
      if (pre && pre.textContent && pre.textContent.indexOf('（') !== 0) text = pre.textContent;
    }
    let image = null;
    if (body) {
      const canvases = Array.from(body.querySelectorAll('canvas'));
      for (const canvas of canvases) {
        if (!canvas.width || !canvas.height || blankCanvas(canvas)) continue;
        try { image = canvas.toDataURL('image/png'); if (image) break; } catch (e) {}
      }
      const imgs = body.querySelectorAll('img[src^="data:image"]');
      if (!image && imgs.length) image = imgs[imgs.length - 1].src;
      const tas = body.querySelectorAll('textarea');
      for (const ta of tas) {
        const v = (ta.value || '').trim();
        if (/^data:image\//i.test(v)) { image = v; break; }
      }
      if (!image && /^data:image\//i.test(text.trim())) image = text.trim();
    }
    const payload = {
      type: detect(text, image),
      text: text,
      image: image,
      mime: mimeOf(image || text),
      source: tool ? tool.name : '',
      time: Date.now()
    };
    state.last = payload;
    if (state.index >= 0 && state.steps[state.index]) state.steps[state.index].payload = payload;
    return payload;
  }

  function capture(tool, text) {
    const payload = collect(tool, text);
    renderBar();
    return payload;
  }

  /* ---------- 载荷注入 ---------- */
  function dataUrlToFile(dataUrl, name) {
    const str = String(dataUrl || '');
    const m = /^data:([^;,]+)(;base64)?,([\s\S]*)$/i.exec(str);
    if (!m) throw new Error('不是有效的 Data URL');
    const mime = m[1] || 'application/octet-stream';
    let bytes;
    if (m[2]) {
      const bin = atob(m[3]);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = T.utf8Bytes(decodeURIComponent(m[3]));
    }
    const ext = (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin';
    return new File([bytes], name || ('flow-input.' + ext), { type: mime });
  }

  function findFileInput(body) {
    return body ? body.querySelector('input[type="file"]') : null;
  }

  function inputPriority(node) {
    const s = ((node.id || '') + ' ' + (node.className || '') + ' ' + (node.placeholder || '') + ' ' + (node.name || '')).toLowerCase();
    if (/out|result|code|preview|download/.test(s)) return -10;
    if (/in|input|src|content|source|text|url|payload/.test(s)) return 10;
    return 0;
  }

  function inject(tool, payload, rootNode) {
    if (!payload || payload.type === 'empty') return false;
    const body = rootNode || $('#workBody');
    const text = payload.text || '';

    if (!tool.custom) {
      const ta = $('#inArea');
      if (!ta) return false;
      ta.value = text;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    if (!body) return false;

    if (payload.type === 'image' || payload.image) {
      const fileInput = findFileInput(body);
      if (fileInput) {
        try {
          const file = dataUrlToFile(payload.image || text);
          const dt = new DataTransfer();
          dt.items.add(file);
          fileInput.files = dt.files;
          fileInput.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        } catch (e) { /* 继续尝试文本注入 */ }
      }
    }

    const nodes = Array.from(body.querySelectorAll('textarea, input[type="text"], input:not([type])'))
      .filter(n => !n.readOnly && !n.disabled && !n.hidden && n.style.display !== 'none');
    if (!nodes.length) return false;
    nodes.sort((a, b) => inputPriority(b) - inputPriority(a));
    const target = nodes[0];
    if (inputPriority(target) < 0 && nodes.length > 1) return false;
    target.value = text;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  /* ---------- 工具推荐 ---------- */
  function score(tool, payload) {
    const cat = tool.cat || '';
    const name = tool.name || '';
    let s = 0;
    if (payload.type === 'image') {
      if (cat.indexOf('图片') >= 0) s += 12;
      if (/图片|图像|画布|二维码|条码|水印|缩略/.test(name)) s += 6;
      if (/文本|哈希|编码|JSON/.test(name)) s -= 5;
    } else if (payload.type === 'json') {
      if (cat.indexOf('JSON') >= 0) s += 12;
      if (/JSON|格式化|校验|视图|互转|生成/.test(name)) s += 6;
      if (cat.indexOf('图片') >= 0) s -= 6;
    } else if (payload.type === 'file') {
      if (cat === '转换' || cat.indexOf('解压缩') >= 0) s += 10;
      if (/解压|ZIP|Excel|文件/.test(name)) s += 5;
    } else if (payload.type === 'text') {
      if (/文字处理|编码加密|格式化|转换计算|文档速查/.test(cat)) s += 8;
      if (/文本|编码|哈希|加密|转换|生成|提取|统计/.test(name)) s += 4;
      if (cat.indexOf('图片') >= 0) s -= 3;
    }
    if (tool.custom) s += 1;
    return s;
  }

  function recommend(payload, keyword) {
    const kw = String(keyword || '').trim().toLowerCase();
    const current = state.handlers.getTool ? state.handlers.getTool() : null;
    const exclude = [current && current.id, (state.steps[state.index] || {}).id].filter(Boolean);
    return T.tools
      .filter(t => exclude.indexOf(t.id) < 0)
      .filter(t => !kw || (t.name.toLowerCase().indexOf(kw) >= 0 || t.desc.toLowerCase().indexOf(kw) >= 0 || t.cat.toLowerCase().indexOf(kw) >= 0))
      .map(t => ({ tool: t, score: score(t, payload) + (kw && t.name.toLowerCase().indexOf(kw) >= 0 ? 3 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 60)
      .map(x => x.tool);
  }

  /* ---------- 界面 ---------- */
  function iconChar(name) { return Array.from(String(name || ''))[0] || '◇'; }
  function iconTint(name) { return iconChar(name).codePointAt(0) % 6; }

  function renderBar() {
    const bar = $('#flowBar');
    if (!bar) return;
    bar.hidden = !state.last && state.steps.length === 0;
    const box = $('#flowSteps');
    if (!box) return;
    box.innerHTML = '';
    state.steps.forEach((step, i) => {
      if (i > 0) {
        const arrow = T.el('span', 'flow-arrow', '›');
        box.appendChild(arrow);
      }
      const chip = T.el('button', 'flow-chip' + (i === state.index ? ' active' : ''));
      chip.innerHTML = '<b>' + (i + 1) + '</b><span>' + T.escapeHtml(step.name) + '</span>';
      chip.title = '回到这一步';
      chip.addEventListener('click', () => jumpTo(i));
      box.appendChild(chip);
    });
  }

  function renderList(keyword) {
    const list = $('#flowList');
    if (!list) return;
    const payload = state.last || { type: 'text', text: '' };
    const items = recommend(payload, keyword);
    const info = $('#flowPayloadInfo');
    if (info) {
      const typeName = { text: '文本', json: 'JSON', image: '图片', file: '文件', empty: '空' }[payload.type] || payload.type;
      const preview = String(payload.text || '').replace(/\s+/g, ' ').slice(0, 90);
      info.textContent = '当前输出：' + typeName + (payload.source ? ' · 来自 ' + payload.source : '') + (preview ? ' · ' + preview : '');
    }
    list.innerHTML = '';
    if (!items.length) {
      list.appendChild(T.el('div', 'flow-empty', '没有匹配的工具'));
      return;
    }
    items.forEach(tool => {
      const row = T.el('button', 'flow-item');
      row.innerHTML =
        '<span class="tool-icon tint-' + iconTint(tool.name) + '">' + T.escapeHtml(iconChar(tool.name)) + '</span>' +
        '<span class="flow-item-main"><b>' + T.escapeHtml(tool.name) + '</b><small>' + T.escapeHtml(tool.cat) + ' · ' + T.escapeHtml(tool.desc || '') + '</small></span>' +
        '<span class="flow-item-go">→</span>';
      row.addEventListener('click', () => sendTo(tool));
      list.appendChild(row);
    });
  }

  function openPicker() {
    const tool = state.handlers.getTool ? state.handlers.getTool() : null;
    const payload = collect(tool, null);
    if (payload.type === 'empty') {
      T.toast('当前工具还没有结果，请先运行或生成');
      return;
    }
    const picker = $('#flowPicker');
    if (!picker) return;
    picker.hidden = false;
    const search = $('#flowSearch');
    if (search) { search.value = ''; renderList(''); setTimeout(() => search.focus(), 30); }
  }

  function closePicker() {
    const picker = $('#flowPicker');
    if (picker) picker.hidden = true;
  }

  function sendTo(tool) {
    const payload = state.last;
    if (!payload) return T.toast('暂无可传递的结果');
    closePicker();
    state.pending = payload;
    const current = state.handlers.getTool ? state.handlers.getTool() : null;
    if (current && (state.index < 0 || !state.steps[state.index] || state.steps[state.index].id !== current.id)) {
      if (state.index < state.steps.length - 1) state.steps.length = state.index + 1;
      state.steps.push({ id: current.id, name: current.name, cat: current.cat, payload: state.last });
      state.index = state.steps.length - 1;
    }
    const step = { id: tool.id, name: tool.name, cat: tool.cat, payload: null };
    if (state.index < state.steps.length - 1) state.steps.length = state.index + 1;
    state.steps.push(step);
    state.index = state.steps.length - 1;
    renderBar();
    if (state.handlers.openTool) state.handlers.openTool(tool);
    T.toast('已送入「' + tool.name + '」');
  }

  function jumpTo(i) {
    if (i < 0 || i >= state.steps.length) return;
    state.steps.length = i + 1;
    state.index = i;
    state.pending = null;
    renderBar();
    const tool = T.byId[state.steps[i].id];
    if (tool && state.handlers.openTool) state.handlers.openTool(tool);
  }

  function reset() {
    state.steps = [];
    state.index = -1;
    state.pending = null;
    state.last = null;
    renderBar();
    closePicker();
  }

  /* 由 app.js 在打开工具后调用 */
  function onOpen(tool) {
    renderBar();
    if (!state.pending) return;
    const payload = state.pending;
    state.pending = null;
    const ok = inject(tool, payload);
    T.toast(ok ? '上一步结果已填入' : '已打开，请手动粘贴上一步结果');
  }

  function init() {
    const send = $('#flowSend');
    if (send) send.addEventListener('click', openPicker);
    const clear = $('#flowClear');
    if (clear) clear.addEventListener('click', () => { reset(); T.toast('流程已清空'); });
    const close = $('#flowPickerClose');
    if (close) close.addEventListener('click', closePicker);
    const picker = $('#flowPicker');
    if (picker) picker.addEventListener('click', e => { if (e.target === picker) closePicker(); });
    const search = $('#flowSearch');
    if (search) search.addEventListener('input', e => renderList(e.target.value));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && picker && !picker.hidden) closePicker();
    });
    renderBar();
  }

  window.FLOW = T.FLOW = { bind, capture, collect, inject, makePayload, onOpen, reset, openPicker, state, init };
})(window.TB);
