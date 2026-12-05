/* 灵云工具箱 · 可视化流程画布（v2：节点内参数 + 输入/输出节点，零依赖、纯本地） */
(function (T) {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FLOWS_KEY = 'ly_flows';
  const DRAFT_KEY = 'ly_flow_draft';
  const INPUT_ID = '__input__';
  const OUTPUT_ID = '__output__';

  const store = {
    get(key, def) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
  };

  const graph = { name: '我的流程', input: '', nodes: [], edges: [] };
  let selected = null;
  let running = false;
  let stopFlag = false;
  let lastResult = null;

  function uid() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nodeById(id) { return graph.nodes.find(n => n.uid === id) || null; }
  function toolOf(node) { return node && node.toolId !== INPUT_ID && node.toolId !== OUTPUT_ID ? T.byId[node.toolId] : null; }
  function nodeName(node) {
    if (!node) return '';
    if (node.toolId === INPUT_ID) return '起始输入';
    if (node.toolId === OUTPUT_ID) return '结果输出';
    return (toolOf(node) || {}).name || '未知工具';
  }
  function iconChar(name) { return Array.from(String(name || ''))[0] || '◇'; }
  function iconTint(name) { return iconChar(name).codePointAt(0) % 6; }

  /* 交互工具的控件没有对外声明，这里从工具界面里自动识别可调参数 */
  const controlCache = Object.create(null);
  function customControls(tool) {
    if (controlCache[tool.id]) return controlCache[tool.id];
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:700px;opacity:0;pointer-events:none';
    document.body.appendChild(host);
    let out = '';
    const api = {
      state: { opts: {}, inputs: {}, favs: [], output: '' },
      setOutput(t) { out = String(t == null ? '' : t); },
      getOutput() { return out; },
      toast() {},
      downloadUrl() {}
    };
    try { tool.custom(host, api); } catch (e) {}
    const list = [];
    Array.from(host.querySelectorAll('.preview-row')).forEach(row => {
      const lab = row.querySelector('label');
      const inp = row.querySelector('input, select, textarea');
      if (!lab || !inp || inp.type === 'file' || inp.disabled || inp.readOnly) return;
      const key = lab.textContent.trim();
      if (!key) return;
      const item = { key, label: key, type: inp.tagName === 'SELECT' ? 'select' : (inp.type || 'text'), value: String(inp.value || '') };
      if (inp.tagName === 'SELECT') item.choices = Array.from(inp.options).map(op => [op.value, op.text]);
      if (inp.type === 'range') { item.min = inp.min; item.max = inp.max; item.step = inp.step; }
      list.push(item);
    });
    host.remove();
    controlCache[tool.id] = list;
    return list;
  }

  function paramsOf(tool) {
    if (!tool) return [];
    const params = (tool.options || []).map(o => Object.assign({}, o));
    if (tool.custom) {
      const seen = new Set(params.map(o => o.key));
      customControls(tool).forEach(o => { if (!seen.has(o.key)) params.push(o); });
    }
    return params;
  }

  function status(text, type) {
    const el = $('#fcStatus');
    if (!el) return;
    el.textContent = text;
    el.className = 'fc-status' + (type ? ' ' + type : '');
  }

  /* ---------- 序列化 / 草稿 / 流程库 ---------- */
  function serialize() {
    return {
      name: graph.name,
      input: graph.input,
      nodes: graph.nodes.map(n => ({ uid: n.uid, toolId: n.toolId, x: n.x, y: n.y, opts: n.opts || {}, state: n.state || 'idle', out: n.out || '' })),
      edges: graph.edges.map(e => ({ from: e.from, to: e.to }))
    };
  }
  function saveDraft() { store.set(DRAFT_KEY, serialize()); }
  function loadData(data) {
    if (!data || !Array.isArray(data.nodes)) return false;
    graph.nodes = data.nodes.filter(n => n && n.uid && (n.toolId === INPUT_ID || n.toolId === OUTPUT_ID || T.byId[n.toolId]))
      /* 老流程没存参数时自动补默认值，保证导入后仍能直接运行 */
      .map(n => ({ uid: n.uid, toolId: n.toolId, x: Number(n.x) || 0, y: Number(n.y) || 0, opts: Object.assign(defaultOpts(n.toolId), n.opts || {}), state: 'idle', out: '' }));
    const ids = new Set(graph.nodes.map(n => n.uid));
    graph.edges = (data.edges || []).filter(e => e && ids.has(e.from) && ids.has(e.to));
    graph.input = String(data.input || '');
    graph.name = String(data.name || '我的流程');
    ensureEndpoints();
    if ($('#fcFlowName')) $('#fcFlowName').value = graph.name;
    selected = null;
    lastResult = null;
    renderAll();
    return true;
  }
  function allFlows() { return store.get(FLOWS_KEY, {}); }
  function renderPresets(active) {
    const sel = $('#fcPresets');
    if (!sel) return;
    const flows = allFlows();
    sel.innerHTML = '<option value="">已保存流程…</option>';
    Object.keys(flows).sort((a, b) => a.localeCompare(b, 'zh-CN')).forEach(name => {
      const op = document.createElement('option');
      op.value = name; op.textContent = name;
      sel.appendChild(op);
    });
    if (active) sel.value = active;
  }

  /* ---------- 节点与连线 ---------- */
  function defaultOpts(toolId) {
    const opts = {};
    const tool = toolOf({ toolId });
    if (!tool) return opts;
    (tool.options || []).forEach(o => { if (o.key !== undefined && o.value !== undefined) opts[o.key] = o.value; });
    if (tool.custom) customControls(tool).forEach(o => { if (o.value !== undefined) opts[o.key] = o.value; });
    return opts;
  }

  /* 保证画布始终有输入/输出节点；老流程导入后自动补齐 */
  function ensureEndpoints() {
    if (!graph.nodes.some(n => n.toolId === INPUT_ID)) {
      graph.nodes.unshift({ uid: uid(), toolId: INPUT_ID, x: 40, y: 60, opts: {}, state: 'idle', out: '' });
    }
    if (!graph.nodes.some(n => n.toolId === OUTPUT_ID)) {
      const maxX = graph.nodes.reduce((m, n) => Math.max(m, n.x || 0), 40);
      graph.nodes.push({ uid: uid(), toolId: OUTPUT_ID, x: Math.max(1000, maxX + 320), y: 60, opts: {}, state: 'idle', out: '' });
    }
  }

  function addNode(toolId, x, y) {
    if (toolId !== INPUT_ID && toolId !== OUTPUT_ID && !T.byId[toolId]) return null;
    if ((toolId === INPUT_ID || toolId === OUTPUT_ID) && graph.nodes.some(n => n.toolId === toolId)) {
      status(toolId === INPUT_ID ? '已有输入节点' : '已有输出节点');
      return null;
    }
    const count = graph.nodes.length;
    const node = {
      uid: uid(),
      toolId,
      x: Number.isFinite(x) ? x : 60 + (count % 4) * 300,
      y: Number.isFinite(y) ? y : 50 + Math.floor(count / 4) * 220,
      opts: defaultOpts(toolId), state: 'idle', out: ''
    };
    graph.nodes.push(node);
    selected = node.uid;
    renderAll();
    saveDraft();
    return node;
  }

  function removeNode(id) {
    const n = nodeById(id);
    if (n && (n.toolId === INPUT_ID || n.toolId === OUTPUT_ID)) return status('输入/输出节点不能删除');
    graph.nodes = graph.nodes.filter(n => n.uid !== id);
    graph.edges = graph.edges.filter(e => e.from !== id && e.to !== id);
    if (selected === id) selected = null;
    renderAll();
    saveDraft();
  }

  function addEdge(from, to) {
    if (!from || !to || from === to) return;
    const a = nodeById(from), b = nodeById(to);
    if (!a || !b || a.toolId === OUTPUT_ID || b.toolId === INPUT_ID) return;
    if (graph.edges.some(e => e.from === from && e.to === to)) return;
    /* 每个输入端口只接一条线，避免歧义 */
    graph.edges = graph.edges.filter(e => e.to !== to);
    graph.edges.push({ from, to });
    renderEdges();
    saveDraft();
  }

  function pathD(a, b) {
    const dx = Math.max(45, Math.abs(b.x - a.x) / 2);
    return 'M ' + a.x + ',' + a.y + ' C ' + (a.x + dx) + ',' + a.y + ' ' + (b.x - dx) + ',' + b.y + ' ' + b.x + ',' + b.y;
  }
  function svgPath(cls, d) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', d);
    return p;
  }
  function portPos(id, side) {
    const canvas = $('#fcCanvas');
    const port = $('[data-uid="' + id + '"] .fc-port.' + side, $('#fcNodes'));
    if (!canvas || !port) return { x: 0, y: 0 };
    const c = canvas.getBoundingClientRect(), r = port.getBoundingClientRect();
    return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top };
  }

  function renderEdges() {
    const svg = $('#fcEdges');
    if (!svg) return;
    Array.from(svg.querySelectorAll('.fc-edge-group')).forEach(g => g.remove());
    graph.edges.forEach((e, i) => {
      const d = pathD(portPos(e.from, 'out'), portPos(e.to, 'in'));
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('class', 'fc-edge-group');
      const hit = svgPath('fc-edge-hit', d);
      hit.addEventListener('click', () => {
        graph.edges.splice(i, 1);
        renderEdges(); saveDraft(); status('已删除连线');
      });
      g.appendChild(hit);
      g.appendChild(svgPath('fc-edge-line', d));
      svg.appendChild(g);
    });
  }

  function summaryText(node) {
    if (node.toolId === INPUT_ID || node.toolId === OUTPUT_ID) return '';
    return Object.keys(node.opts || {}).map(k => k + '=' + String(node.opts[k]).slice(0, 12)).join(' · ');
  }
  function renderNodeSummary(node) {
    const host = $('[data-uid="' + node.uid + '"]', $('#fcNodes'));
    if (!host) return;
    let el = $('.fc-node-opts', host);
    const text = summaryText(node);
    if (!text) { if (el) el.remove(); return; }
    if (!el) {
      el = T.el('div', 'fc-node-opts');
      const body = $('.fc-node-body', host);
      if (body) body.appendChild(el); else host.appendChild(el);
    }
    el.textContent = text;
  }

  /* ---------- 节点内部 UI ---------- */
  function setInputValue(value, skipText) {
    graph.input = String(value == null ? '' : value);
    graph.nodes.filter(n => n.toolId === INPUT_ID).forEach(n => {
      const host = $('[data-uid="' + n.uid + '"]', $('#fcNodes'));
      if (!host) return;
      const ta = $('.fc-io-text', host);
      if (ta && !skipText) ta.value = graph.input;
      const img = $('.fc-io-preview img', host);
      const wrap = $('.fc-io-preview', host);
      const isImg = /^data:image\//i.test(graph.input.trim());
      if (img && wrap) {
        if (isImg) { img.src = graph.input; wrap.hidden = false; }
        else { img.removeAttribute('src'); wrap.hidden = true; }
      }
    });
    saveDraft();
  }

  function loadInputFile(file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) return status('请拖入图片文件', 'err');
    const fr = new FileReader();
    fr.onload = () => {
      const url = String(fr.result || '');
      if (!/^data:image\//i.test(url)) return status('图片读取失败', 'err');
      setInputValue(url);
      status('已载入图片：' + (file.name || '图片') + '（' + Math.round(file.size / 1024) + ' KB）', 'ok');
    };
    fr.onerror = () => status('图片读取失败', 'err');
    fr.readAsDataURL(file);
  }

  function buildInputBody(node, el) {
    const body = T.el('div', 'fc-node-body');
    const ta = document.createElement('textarea');
    ta.className = 'fc-io-text';
    ta.placeholder = '输入文本 / JSON，或粘贴、拖入图片…';
    ta.value = graph.input;
    ta.addEventListener('input', () => setInputValue(ta.value, true));
    ta.addEventListener('paste', e => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.kind === 'file' && /^image\//i.test(it.type || '')) {
          e.preventDefault(); loadInputFile(it.getAsFile()); return;
        }
      }
    });
    ['dragenter', 'dragover'].forEach(t => ta.addEventListener(t, e => { e.preventDefault(); ta.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach(t => ta.addEventListener(t, e => { e.preventDefault(); ta.classList.remove('drag-over'); }));
    ta.addEventListener('drop', e => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) loadInputFile(files[0]);
    });
    body.appendChild(ta);

    const actions = T.el('div', 'fc-io-actions');
    const pick = T.el('button', 'fc-btn', '🖼 选择图片');
    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    pick.addEventListener('click', e => { e.stopPropagation(); file.click(); });
    file.addEventListener('change', e => { loadInputFile(e.target.files && e.target.files[0]); e.target.value = ''; });
    const clear = T.el('button', 'fc-btn', '清空');
    clear.addEventListener('click', e => { e.stopPropagation(); setInputValue(''); });
    actions.appendChild(pick); actions.appendChild(clear); actions.appendChild(file);
    body.appendChild(actions);

    const preview = T.el('div', 'fc-io-preview');
    preview.hidden = true;
    preview.appendChild(document.createElement('img'));
    body.appendChild(preview);
    el.appendChild(body);
  }

  function buildToolBody(node, el, tool) {
    const body = T.el('div', 'fc-node-body');
    paramsOf(tool).forEach(o => {
      const row = T.el('label', 'fc-param');
      row.appendChild(T.el('span', '', o.label));
      let input;
      if (o.type === 'select') {
        input = document.createElement('select');
        (o.choices || []).forEach(([v, text]) => {
          const op = document.createElement('option'); op.value = v; op.textContent = text; input.appendChild(op);
        });
      } else {
        input = document.createElement('input');
        input.type = ['number', 'color', 'range'].indexOf(o.type) >= 0 ? o.type : 'text';
        if (o.type === 'range') {
          if (o.min !== undefined && o.min !== '') input.min = o.min;
          if (o.max !== undefined && o.max !== '') input.max = o.max;
          if (o.step !== undefined && o.step !== '') input.step = o.step;
        }
      }
      const saved = node.opts[o.key];
      input.value = saved !== undefined ? saved : (o.value !== undefined ? o.value : '');
      const apply = () => { node.opts[o.key] = input.value; saveDraft(); renderNodeSummary(node); };
      input.addEventListener('change', apply);
      if (o.type === 'range' || o.type === 'text') input.addEventListener('input', apply);
      row.appendChild(input);
      body.appendChild(row);
    });
    if (!paramsOf(tool).length) body.appendChild(T.el('div', 'fc-ins-note', '该工具没有可调参数。'));
    const summary = T.el('div', 'fc-node-opts');
    summary.textContent = summaryText(node);
    if (!summary.textContent) summary.hidden = true;
    body.appendChild(summary);
    el.appendChild(body);
  }

  function buildOutputBody(node, el) {
    const body = T.el('div', 'fc-node-body');
    const view = T.el('div', 'fc-out-view', lastResult ? '已生成结果' : '尚未运行');
    body.appendChild(view);
    const actions = T.el('div', 'fc-node-actions');
    const copy = T.el('button', 'fc-btn', '复制');
    copy.addEventListener('click', e => { e.stopPropagation(); copyResult(); });
    const dl = T.el('button', 'fc-btn', '下载');
    dl.addEventListener('click', e => { e.stopPropagation(); downloadResult(); });
    actions.appendChild(copy); actions.appendChild(dl);
    body.appendChild(actions);
    el.appendChild(body);
    renderOutputView();
  }

  function renderOutputView() {
    graph.nodes.filter(n => n.toolId === OUTPUT_ID).forEach(n => {
      const host = $('[data-uid="' + n.uid + '"]', $('#fcNodes'));
      if (!host) return;
      const view = $('.fc-out-view', host);
      if (!view) return;
      const s = lastResult ? String(lastResult) : '';
      if (!s) { view.textContent = '尚未运行'; return; }
      if (/^data:image\//i.test(s.trim())) {
        view.innerHTML = '';
        const img = document.createElement('img');
        img.src = s; img.alt = '输出结果';
        view.appendChild(img);
      } else {
        view.textContent = s.length > 240 ? s.slice(0, 240) + '…' : s;
      }
    });
  }

  function refreshNodeState(node) {
    const host = $('[data-uid="' + node.uid + '"]', $('#fcNodes'));
    if (!host) return;
    host.classList.toggle('st-run', node.state === 'run');
    host.classList.toggle('st-ok', node.state === 'ok');
    host.classList.toggle('st-err', node.state === 'err');
    const badge = $('.fc-node-state', host);
    if (badge) badge.textContent = node.state === 'ok' ? '✓' : node.state === 'run' ? '◌' : node.state === 'err' ? '✗' : '·';
    if (node.toolId === INPUT_ID || node.toolId === OUTPUT_ID) return;
    let out = $('.fc-node-out', host);
    if (node.out && node.state !== 'run') {
      if (!out) { out = T.el('div', 'fc-node-out'); const body = $('.fc-node-body', host); if (body) body.insertBefore(out, body.firstChild); }
      out.textContent = node.out.slice(0, 120);
    } else if (out) out.remove();
  }

  function renderNodes() {
    const box = $('#fcNodes');
    if (!box) return;
    box.innerHTML = '';
    graph.nodes.forEach((node, i) => {
      const tool = toolOf(node);
      const name = nodeName(node);
      const el = T.el('div', 'fc-node' + (selected === node.uid ? ' selected' : '') +
        (node.toolId === INPUT_ID ? ' input-node' : node.toolId === OUTPUT_ID ? ' output-node' : '') +
        (node.state && node.state !== 'idle' ? ' st-' + node.state : ''));
      el.dataset.uid = node.uid;
      el.style.left = node.x + 'px';
      el.style.top = node.y + 'px';
      el.innerHTML =
        '<div class="fc-node-head">' +
          '<span class="fc-node-icon tint-' + iconTint(name) + '">' + T.escapeHtml(iconChar(name)) + '</span>' +
          '<span class="fc-node-title"><b>' + T.escapeHtml(name) + '</b><small>' +
            (node.toolId === INPUT_ID ? '文本 / 图片起点' : node.toolId === OUTPUT_ID ? '文本 / 图片结果' : T.escapeHtml((tool && tool.cat) || '')) +
          '</small></span>' +
          '<span class="fc-node-state">' + (node.state === 'ok' ? '✓' : node.state === 'run' ? '◌' : node.state === 'err' ? '✗' : (i + 1)) + '</span>' +
          (node.toolId === INPUT_ID || node.toolId === OUTPUT_ID ? '' :
            '<button class="fc-node-del" type="button" title="删除此节点">×</button>') +
        '</div>';

      if (node.toolId === INPUT_ID) buildInputBody(node, el);
      else if (node.toolId === OUTPUT_ID) buildOutputBody(node, el);
      else if (tool) {
        buildToolBody(node, el, tool);
        if (node.out && node.state !== 'run') {
          const out = T.el('div', 'fc-node-out', node.out.slice(0, 120));
          const body = $('.fc-node-body', el);
          if (body) body.insertBefore(out, body.firstChild);
        }
      }

      if (node.toolId !== OUTPUT_ID) {
        const out = T.el('span', 'fc-port out');
        out.dataset.uid = node.uid;
        out.title = '从这里拖到下一个节点';
        el.appendChild(out);
      }
      if (node.toolId !== INPUT_ID) {
        const inn = T.el('span', 'fc-port in');
        inn.dataset.uid = node.uid;
        inn.title = '连线的输入端口';
        el.appendChild(inn);
      }

      const delBtn = $('.fc-node-del', el);
      if (delBtn) delBtn.addEventListener('click', e => { e.stopPropagation(); removeNode(node.uid); });
      el.addEventListener('pointerdown', e => startDrag(e, node, el));
      box.appendChild(el);
      /* 节点挂载后再同步图片预览，保证 data URL 能显示出来 */
      if (node.toolId === INPUT_ID) setInputValue(graph.input, true);
    });
    const hint = $('#fcCanvasHint');
    if (hint) hint.hidden = graph.nodes.length > 2;
  }

  function startDrag(e, node, el) {
    if (e.target.classList.contains('fc-port')) return;
    if (e.target.closest('.fc-node-del')) return; /* 删除按钮不触发拖拽 */
    if (e.target.closest('.fc-node-body')) return; /* 节点内控件不触发拖拽 */
    if (e.button !== 0) return;
    e.preventDefault();
    selectNode(node.uid);
    const sx = e.clientX, sy = e.clientY, ox = node.x, oy = node.y;
    const move = ev => {
      node.x = Math.max(0, Math.min(2100, ox + ev.clientX - sx));
      node.y = Math.max(0, Math.min(1500, oy + ev.clientY - sy));
      el.style.left = node.x + 'px';
      el.style.top = node.y + 'px';
      renderEdges();
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      saveDraft();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  function startLink(e, fromUid) {
    e.stopPropagation();
    e.preventDefault();
    const canvas = $('#fcCanvas');
    const svg = $('#fcEdges');
    if (!canvas || !svg) return;
    const start = portPos(fromUid, 'out');
    const temp = svgPath('fc-temp-edge', pathD(start, start));
    svg.appendChild(temp);
    const move = ev => {
      const c = canvas.getBoundingClientRect();
      temp.setAttribute('d', pathD(start, { x: ev.clientX - c.left, y: ev.clientY - c.top }));
    };
    const up = ev => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      temp.remove();
      const target = document.elementFromPoint(ev.clientX, ev.clientY);
      const port = target && target.closest ? target.closest('.fc-port.in') : null;
      if (port && port.dataset.uid) { addEdge(fromUid, port.dataset.uid); status('已连接节点'); }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  document.addEventListener('pointerdown', e => {
    if (e.target.classList && e.target.classList.contains('fc-port') && e.target.classList.contains('out')) {
      startLink(e, e.target.dataset.uid);
    }
  }, true);

  function selectNode(id) {
    selected = id;
    Array.from($('#fcNodes').children).forEach(el => el.classList.toggle('selected', el.dataset.uid === id));
  }

  /* ---------- 结果操作 ---------- */
  function resultExt(str) {
    const m = /^data:image\/([^;,]+)/i.exec(String(str || ''));
    if (!m) return 'txt';
    const t = m[1].toLowerCase();
    if (t.indexOf('jpeg') >= 0) return 'jpg';
    if (t.indexOf('svg') >= 0) return 'svg';
    if (t.indexOf('webp') >= 0) return 'webp';
    if (t.indexOf('gif') >= 0) return 'gif';
    return 'png';
  }
  function copyResult() {
    if (!lastResult) return T.toast('暂无结果');
    T.copy(lastResult);
  }
  function downloadResult() {
    if (!lastResult) return T.toast('暂无结果');
    const s = String(lastResult);
    const m = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(s);
    if (!m) return T.download('flow-result.' + resultExt(s), s);
    try {
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: m[1] }));
      const a = document.createElement('a');
      a.href = url; a.download = 'flow-result.' + resultExt(s);
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      T.toast('已下载');
    } catch (e) { T.download('flow-result.txt', s); }
  }

  function renderAll() {
    renderNodes();
    renderEdges();
  }

  /* ---------- 工具库 ---------- */
  let libCat = '全部';
  function renderLibrary() {
    const cats = $('#fcLibCats'), list = $('#fcLibList');
    if (!cats || !list) return;
    const all = ['全部', ...new Set(T.tools.map(t => t.cat))];
    cats.innerHTML = '';
    all.forEach(cat => {
      const btn = T.el('button', 'fc-cat' + (libCat === cat ? ' active' : ''), T.escapeHtml(cat));
      btn.addEventListener('click', () => { libCat = cat; renderLibrary(); });
      cats.appendChild(btn);
    });
    const kw = ($('#fcLibSearch') || {}).value || '';
    const k = kw.trim().toLowerCase();
    const items = T.tools.filter(t => (libCat === '全部' || t.cat === libCat) &&
      (!k || t.name.toLowerCase().includes(k) || t.desc.toLowerCase().includes(k) || t.cat.toLowerCase().includes(k))).slice(0, 300);
    list.innerHTML = '';
    if (!items.length) { list.appendChild(T.el('div', 'fc-lib-empty', '没有匹配的工具')); return; }
    items.forEach(tool => {
      const row = T.el('button', 'fc-lib-item');
      row.draggable = true;
      row.innerHTML = '<span class="tool-icon tint-' + iconTint(tool.name) + '">' + T.escapeHtml(iconChar(tool.name)) + '</span><span>' + T.escapeHtml(tool.name) + '</span>';
      row.title = tool.cat + ' · ' + (tool.desc || '');
      row.addEventListener('click', () => { addNode(tool.id); status('已添加「' + tool.name + '」'); });
      row.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/flow-tool', tool.id);
        e.dataTransfer.effectAllowed = 'copy';
      });
      list.appendChild(row);
    });
  }

  /* ---------- 运行 ---------- */
  function buildOrder() {
    const byUid = new Map(graph.nodes.map(n => [n.uid, n]));
    const indeg = new Map(graph.nodes.map(n => [n.uid, 0]));
    const feeder = new Map();
    graph.edges.forEach(e => {
      if (!byUid.has(e.to)) return;
      indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
      if (!feeder.has(e.to)) feeder.set(e.to, e.from);
    });
    const queue = graph.nodes.filter(n => !indeg.get(n.uid));
    const order = [];
    while (queue.length) {
      const n = queue.shift();
      order.push(n);
      graph.edges.filter(e => e.from === n.uid).forEach(e => {
        if (!byUid.has(e.to)) return;
        indeg.set(e.to, indeg.get(e.to) - 1);
        if (!feeder.has(e.to)) feeder.set(e.to, n.uid);
        if (indeg.get(e.to) === 0) queue.push(byUid.get(e.to));
      });
    }
    if (order.length !== graph.nodes.length) throw new Error('流程中存在循环连线，请检查');
    /* 只执行从输入节点沿连线可达的节点，孤立节点不参与运行 */
    const reachable = new Set();
    const stack = graph.nodes.filter(n => n.toolId === INPUT_ID).map(n => n.uid);
    while (stack.length) {
      const id = stack.pop();
      if (reachable.has(id)) continue;
      reachable.add(id);
      graph.edges.filter(e => e.from === id).forEach(e => { if (byUid.has(e.to)) stack.push(e.to); });
    }
    return { order, feeder, reachable };
  }

  function summarize(payload) {
    if (!payload) return '';
    if (payload.image && !/^data:image\//i.test(payload.text || '')) return '图片：' + String(payload.image).slice(0, 60) + '…';
    const s = String(payload.text || '').replace(/\s+/g, ' ');
    return s.length > 180 ? s.slice(0, 180) + '…' : s;
  }

  async function runFlow() {
    if (running) return;
    if (!T.APP || !window.FLOW) return status('执行模块未加载', 'err');
    let order, feeder, reachable;
    try {
      const built = buildOrder();
      order = built.order; feeder = built.feeder; reachable = built.reachable;
    } catch (e) { return status(e.message, 'err'); }
    if (!order.length) return status('请先添加节点', 'err');

    /* 必须存在一条从输入节点连到输出节点的完整链路，否则不算可运行流程 */
    const wiredOutput = graph.nodes.some(n => n.toolId === OUTPUT_ID && reachable.has(n.uid));
    if (!wiredOutput) {
      graph.nodes.forEach(n => {
        if (n.toolId !== INPUT_ID && !reachable.has(n.uid)) {
          n.state = 'idle'; n.out = '未连线，已跳过'; refreshNodeState(n);
        }
      });
      lastResult = null;
      renderOutputView();
      return status(graph.edges.length
        ? '流程还没有连到「结果输出」，请把最后一个工具连到输出节点'
        : '请先连线：起始输入 → 工具节点 → 结果输出', 'err');
    }

    running = true; stopFlag = false;
    lastResult = null;
    $('#fcRun').hidden = true; $('#fcStop').hidden = false;
    const initial = window.FLOW.makePayload(graph.input);
    const outputs = new Map();
    let done = 0, failed = false;

    for (const node of order) {
      if (stopFlag) break;
      if (!reachable.has(node.uid)) {
        node.state = 'idle'; node.out = '未连线，已跳过';
        refreshNodeState(node);
        continue;
      }
      if (node.toolId === INPUT_ID) {
        node.state = 'ok'; node.out = summarize(initial) || '（空输入）';
        outputs.set(node.uid, initial);
        done++; refreshNodeState(node);
        continue;
      }
      if (node.toolId === OUTPUT_ID) {
        const from = feeder.get(node.uid);
        const prev = from ? outputs.get(from) : null;
        if (!prev) {
          node.state = 'idle'; node.out = '上游没有结果';
          refreshNodeState(node);
          continue;
        }
        lastResult = prev.image || prev.text;
        node.state = 'ok'; node.out = summarize(prev) || '（无输入）';
        outputs.set(node.uid, prev);
        done++; refreshNodeState(node); renderOutputView();
        continue;
      }
      const tool = toolOf(node);
      if (!tool) { node.state = 'err'; node.out = '工具已不存在'; failed = true; break; }
      const from = feeder.get(node.uid);
      const prev = from ? outputs.get(from) : null;
      if (!prev) {
        node.state = 'idle'; node.out = '上游没有结果';
        refreshNodeState(node);
        continue;
      }
      node.state = 'run'; node.out = '执行中…';
      refreshNodeState(node);
      status('正在运行 ' + nodeName(node) + '（' + done + '/' + reachable.size + '）');
      try {
        /* 图片工具的 text 只是说明文字，真正的图片在 image 字段；必须把图片本体传给下游 */
        const prevInput = prev && (prev.image || prev.text);
        const result = await T.APP.runTool(tool, prevInput || '', node.opts || {});
        outputs.set(node.uid, result);
        /* 结果只由输出节点产生，工具节点本身不直接给最终结果 */
        node.state = 'ok';
        node.out = summarize(result);
      } catch (e) {
        node.state = 'err';
        node.out = '✗ ' + (e && e.message ? e.message : String(e));
        failed = true;
        status('失败：' + nodeName(node), 'err');
        refreshNodeState(node);
        break;
      }
      done++;
      refreshNodeState(node);
      saveDraft();
      await new Promise(r => setTimeout(r, 20));
    }

    running = false;
    $('#fcRun').hidden = false; $('#fcStop').hidden = true;
    if (stopFlag) status('已停止（完成 ' + done + '/' + reachable.size + '）');
    else if (!failed) status('流程完成 · ' + reachable.size + ' 个节点' + (lastResult ? ' · 已生成结果' : ''), 'ok');
    renderOutputView();
    saveDraft();
  }

  /* ---------- 开关与事件 ---------- */
  function open(fromSteps) {
    const modal = $('#flowCanvas');
    if (!modal) return;
    modal.hidden = false;
    renderPresets();
    renderLibrary();
    if (fromSteps && fromSteps.length) {
      const steps = fromSteps.filter(s => s && s.id && T.byId[s.id]);
      if (steps.length) {
        graph.nodes = [];
        graph.edges = [];
        const first = window.FLOW && window.FLOW.state.last;
        graph.input = first && first.text ? first.text : '';
        graph.nodes.push({ uid: uid(), toolId: INPUT_ID, x: 40, y: 60, opts: {}, state: 'idle', out: '' });
        steps.forEach((s, i) => graph.nodes.push({ uid: 's' + i + '_' + Math.random().toString(36).slice(2, 6), toolId: s.id, x: 360 + i * 300, y: 60, opts: defaultOpts(s.id), state: 'idle', out: '' }));
        /* 先补齐输出节点，再把整条链（含输出）连起来，避免导入后无法运行 */
        ensureEndpoints();
        graph.nodes.forEach((n, i) => { if (i > 0) graph.edges.push({ from: graph.nodes[i - 1].uid, to: n.uid }); });
        graph.name = '串联流程';
        if ($('#fcFlowName')) $('#fcFlowName').value = graph.name;
        selected = null; lastResult = null;
        renderAll();
        status('已从工作区导入 ' + steps.length + ' 个步骤');
        saveDraft();
        return;
      }
    }
    const draft = store.get(DRAFT_KEY, null);
    if (draft && loadData(draft)) status('已恢复上次的流程草稿');
    else {
      graph.nodes = []; graph.edges = []; graph.input = '';
      ensureEndpoints();
      renderAll();
      status('就绪 · 输入节点填内容，输出节点看结果');
    }
  }

  function close() {
    const modal = $('#flowCanvas');
    if (!modal) return;
    saveDraft();
    modal.hidden = true;
    if (running) stopFlag = true;
  }

  function clearAll() {
    if (graph.nodes.length > 2 && !confirm('确定清空当前画布？已保存的流程不会受影响。')) return;
    graph.nodes = []; graph.edges = []; selected = null; lastResult = null; graph.input = '';
    ensureEndpoints();
    renderAll(); saveDraft(); status('画布已清空');
  }

  function init() {
    if (!$('#flowCanvas')) return;
    $('#flowCanvasBtn').addEventListener('click', () => open());
    document.querySelector('[data-dock="flow"]').addEventListener('click', () => open());
    $('#flowToCanvas').addEventListener('click', () => open(window.FLOW ? window.FLOW.state.steps : []));
    $('#fcClose').addEventListener('click', close);
    $('#flowCanvas').addEventListener('click', e => { if (e.target.id === 'flowCanvas') close(); });

    $('#fcToggleLib').addEventListener('click', () => $('.fc-main').classList.toggle('lib-off'));
    $('#fcAddInput').addEventListener('click', () => { addNode(INPUT_ID, 40, 60); status('已添加输入节点'); });
    $('#fcAddOutput').addEventListener('click', () => { addNode(OUTPUT_ID, 780, 60); status('已添加输出节点'); });
    $('#fcLibSearch').addEventListener('input', renderLibrary);

    const canvasWrap = $('.fc-canvas-wrap');
    canvasWrap.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    canvasWrap.addEventListener('drop', e => {
      e.preventDefault();
      const toolId = e.dataTransfer.getData('text/flow-tool');
      if (!toolId) return;
      const c = $('#fcCanvas').getBoundingClientRect();
      addNode(toolId, Math.max(0, e.clientX - c.left - 90), Math.max(0, e.clientY - c.top - 30));
      status('已添加「' + nodeName(graph.nodes[graph.nodes.length - 1]) + '」');
    });

    $('#fcRun').addEventListener('click', runFlow);
    $('#fcStop').addEventListener('click', () => { stopFlag = true; status('正在停止…'); });
    $('#fcClear').addEventListener('click', clearAll);

    $('#fcNew').addEventListener('click', () => {
      if (graph.nodes.length > 2 && !confirm('新建会清空当前画布，继续？')) return;
      graph.nodes = []; graph.edges = []; selected = null; lastResult = null; graph.input = '';
      ensureEndpoints();
      graph.name = '我的流程';
      $('#fcFlowName').value = graph.name;
      $('#fcPresets').value = '';
      renderAll(); saveDraft(); status('已新建空白流程');
    });
    $('#fcSave').addEventListener('click', () => {
      const name = ($('#fcFlowName').value || '').trim() || '我的流程';
      graph.name = name;
      const flows = allFlows();
      flows[name] = serialize();
      store.set(FLOWS_KEY, flows);
      renderPresets(name);
      status('已保存「' + name + '」', 'ok');
    });
    $('#fcPresets').addEventListener('change', e => {
      const name = e.target.value;
      if (!name) return;
      const data = allFlows()[name];
      if (data && loadData(data)) status('已加载「' + name + '」');
    });
    $('#fcExport').addEventListener('click', () => {
      const data = serialize();
      T.download((data.name || 'flow').replace(/[\\/:*?"<>|]/g, '_') + '.flow.json', JSON.stringify(data, null, 2));
    });
    $('#fcImportBtn').addEventListener('click', () => $('#fcImport').click());
    $('#fcImport').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          const data = JSON.parse(fr.result);
          if (loadData(data)) { saveDraft(); status('已导入「' + (data.name || '流程') + '」', 'ok'); }
          else throw new Error('文件格式不正确');
        } catch (err) { status('导入失败：' + err.message, 'err'); }
      };
      fr.readAsText(file);
      e.target.value = '';
    });

    document.addEventListener('keydown', e => {
      if ($('#flowCanvas').hidden) return;
      /* 删除节点请用节点右上角的 × 按钮，不再支持 Delete / Backspace */
      if (e.key === 'Escape') { close(); return; }
    });
    /* 画布范围内屏蔽浏览器原生右键菜单（连线/节点操作都走界面按钮） */
    $('#flowCanvas').addEventListener('contextmenu', e => e.preventDefault());
    renderAll();
  }

  window.FLOW_CANVAS = T.FLOW_CANVAS = { open, close, graph, addNode, runFlow };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.TB);
