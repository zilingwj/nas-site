/* 灵云工具箱 · 界面逻辑 */
(function (T) {
  const $ = T.$;
  const store = {
    get(key, def) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
  };

  const state = {
    opts: store.get('ly_opts', {}),
    inputs: store.get('ly_inputs', {}),
    favs: store.get('ly_favs', []),
    output: '',
    cat: '全部',
    favOnly: false,
    keyword: '',
    current: null,
    api: null
  };

  const categories = ['全部', ...new Set(T.tools.map(t => t.cat))];

  /* 用工具名称的第一个字作为图标，并按字符分配一种渐变配色 */
  function iconChar(name) {
    const chars = Array.from(String(name || ''));
    return chars[0] || '◇';
  }
  function iconTint(name) {
    const ch = iconChar(name);
    return ch.codePointAt(0) % 6;
  }

  function saveState() {
    store.set('ly_opts', state.opts);
    store.set('ly_inputs', state.inputs);
    store.set('ly_favs', state.favs);
  }

  function renderCategories() {
    const box = $('#categoryList');
    box.innerHTML = '';
    categories.forEach(cat => {
      const count = cat === '全部' ? T.tools.length : T.tools.filter(t => t.cat === cat).length;
      const btn = T.el('button', 'cat-item' + (state.cat === cat && !state.favOnly ? ' active' : ''));
      btn.innerHTML = '<span>' + T.escapeHtml(cat) + '</span><b>' + count + '</b>';
      btn.addEventListener('click', () => { state.cat = cat; state.favOnly = false; state.keyword = ''; $('#searchInput').value = ''; renderCategories(); renderGrid(); });
      box.appendChild(btn);
    });
  }

  function filteredTools() {
    const kw = state.keyword.trim().toLowerCase();
    return T.tools.filter(t => {
      if (state.favOnly && !state.favs.includes(t.id)) return false;
      if (!state.favOnly && state.cat !== '全部' && t.cat !== state.cat) return false;
      if (kw && !(t.name.toLowerCase().includes(kw) || t.desc.toLowerCase().includes(kw) || t.cat.toLowerCase().includes(kw))) return false;
      return true;
    });
  }

  function renderGrid() {
    const grid = $('#toolGrid');
    const list = filteredTools();
    grid.innerHTML = '';
    list.forEach(tool => {
      const card = T.el('div', 'tool-card');
      const faved = state.favs.includes(tool.id);
      card.innerHTML =
        '<div class="tool-icon tint-' + iconTint(tool.name) + '">' + T.escapeHtml(iconChar(tool.name)) + '</div>' +
        '<div class="tool-name">' + T.escapeHtml(tool.name) + '</div>' +
        '<div class="tool-desc">' + T.escapeHtml(tool.desc || '') + '</div>' +
        '<div class="tool-fav' + (faved ? ' on' : '') + '" title="收藏">' + (faved ? '★' : '☆') + '</div>';
      card.addEventListener('click', e => {
        if (e.target.classList.contains('tool-fav')) { toggleFav(tool.id); e.stopPropagation(); return; }
        openTool(tool);
      });
      grid.appendChild(card);
    });
    $('#emptyState').hidden = list.length > 0;
    $('#toolCount').textContent = T.tools.length;
    $('#metricTools').textContent = T.tools.length;
    $('#metricCats').textContent = categories.length - 1;
    $('#sectionTitle').textContent = state.favOnly ? '我的收藏' : (state.cat === '全部' ? '全部工具' : state.cat);
    $('#sectionHint').textContent = '显示 ' + list.length + ' 个工具 · 点击卡片即可使用';
    $('#favBtn').classList.toggle('active', state.favOnly);
  }

  function toggleFav(id) {
    const i = state.favs.indexOf(id);
    if (i >= 0) state.favs.splice(i, 1);
    else state.favs.push(id);
    saveState();
    renderGrid();
    if (state.current && state.current.id === id) updateFavBtn();
    T.toast(i >= 0 ? '已取消收藏' : '已收藏');
  }

  function updateFavBtn() {
    if (!state.current) return;
    const on = state.favs.includes(state.current.id);
    $('#favCurrent').textContent = on ? '★ 已收藏' : '☆ 收藏';
  }

  function collectOpts(tool) {
    const out = {};
    (tool.options || []).forEach(o => {
      const node = $('[data-opt="' + o.key + '"]', $('#workOptions'));
      if (node) out[o.key] = node.value;
    });
    state.opts[tool.id] = out;
    saveState();
    return out;
  }

  function optionValue(tool, key, def) {
    const saved = state.opts[tool.id] || {};
    return saved[key] !== undefined ? saved[key] : def;
  }

  function openTool(tool) {
    state.current = tool;
    state.output = '';
    $('#workspace').hidden = false;
    $('#workCat').textContent = tool.cat + (tool.custom ? ' · 交互工具' : ' · 本地计算');
    $('#workTitle').textContent = tool.name;
    $('#workIcon').textContent = iconChar(tool.name);
    $('#workIcon').className = 'work-icon tint-' + iconTint(tool.name);
    $('#workDesc').textContent = tool.desc || '';

    const optBox = $('#workOptions');
    optBox.innerHTML = '';
    (tool.options || []).forEach(o => {
      const wrap = T.el('label', 'opt');
      wrap.appendChild(document.createTextNode(o.label));
      let node;
      if (o.type === 'select') {
        node = document.createElement('select');
        (o.choices || []).forEach(([v, label]) => { const op = document.createElement('option'); op.value = v; op.textContent = label; node.appendChild(op); });
      } else {
        node = document.createElement('input');
        node.type = o.type || 'text';
        if (o.type === 'number') { node.min = 1; node.max = 100000; }
      }
      node.dataset.opt = o.key;
      node.value = optionValue(tool, o.key, o.value);
      wrap.appendChild(node);
      optBox.appendChild(wrap);
    });

    const body = $('#workBody');
    body.innerHTML = '';
    $('#runBtn').style.display = tool.custom ? 'none' : '';
    $('#swapBtn').style.display = tool.custom ? 'none' : '';

    if (tool.custom) {
      const area = T.el('div', 'custom-area');
      const pre = document.createElement('pre');
      pre.className = 'code-out';
      pre.textContent = '（生成的 CSS / 结果会显示在这里）';
      const api = {
        state,
        setOutput(text) {
          state.output = String(text == null ? '' : text);
          pre.textContent = state.output;
          if (window.FLOW) FLOW.capture(state.current, state.output);
        },
        getOutput() { return state.output; },
        toast: T.toast,
        downloadUrl(name, url) {
          const a = document.createElement('a');
          a.href = url; a.download = name;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          T.toast('已下载');
        }
      };
      state.api = api;
      body.appendChild(area);
      tool.custom(area, api);
      area.appendChild(pre);
      updateFavBtn();
      if (window.FLOW) FLOW.onOpen(tool);
      return;
    }

    const left = T.el('div', 'field');
    left.innerHTML = '<label>输入</label>';
    const inArea = document.createElement('textarea');
    inArea.id = 'inArea';
    inArea.placeholder = tool.id.indexOf('random') >= 0 || tool.id === 'uuid' ? '（本工具无需输入，点击运行即可）' : '在这里粘贴或输入内容…';
    inArea.value = state.inputs[tool.id] || '';
    inArea.addEventListener('input', () => { state.inputs[tool.id] = inArea.value; saveState(); });
    left.appendChild(inArea);

    const right = T.el('div', 'field');
    right.innerHTML = '<label>输出</label>';
    const outArea = document.createElement('textarea');
    outArea.id = 'outArea';
    outArea.placeholder = '点击「运行」后结果会显示在这里';
    outArea.value = '';
    right.appendChild(outArea);
    body.appendChild(left); body.appendChild(right);
    updateFavBtn();
    if (window.FLOW) FLOW.onOpen(tool);
  }

  async function runCurrent() {
    const tool = state.current;
    if (!tool) return;
    if (tool.custom) { T.toast('该工具会实时更新结果'); return; }
    const inArea = $('#inArea'), outArea = $('#outArea');
    if (!inArea || !outArea) return;
    const opts = collectOpts(tool);
    try {
      const res = await tool.run(inArea.value, { opts });
      const text = typeof res === 'string' ? res : JSON.stringify(res, null, 2);
      outArea.value = text;
      state.output = text;
      T.toast('运行完成');
    } catch (e) {
      const text = '✗ 出错：' + (e && e.message ? e.message : String(e));
      outArea.value = text;
      state.output = text;
      T.toast('运行出错');
    }
    if (window.FLOW) FLOW.capture(tool, state.output);
  }

  function currentOutput() {
    const outArea = $('#outArea');
    if (outArea) return outArea.value;
    return state.output || '';
  }

  function closeWorkspace() {
    $('#workspace').hidden = true;
    state.current = null;
    state.api = null;
    state.output = '';
    if (window.FLOW) FLOW.reset();
    if (location.hash.indexOf('#/tool/') === 0) history.replaceState(null, '', '#/');
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('#themeBtn').textContent = theme === 'dark' ? '◐' : '◑';
    store.set('ly_theme', theme);
  }

  /* 事件绑定 */
  $('#searchInput').addEventListener('input', e => { state.keyword = e.target.value; renderGrid(); });
  $('#themeBtn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  $('#favBtn').addEventListener('click', () => { state.favOnly = !state.favOnly; renderCategories(); renderGrid(); });
  $('#closeWork').addEventListener('click', closeWorkspace);
  $('#workspace').addEventListener('click', e => { if (e.target.id === 'workspace') closeWorkspace(); });
  $('#runBtn').addEventListener('click', runCurrent);
  $('#copyBtn').addEventListener('click', () => { const text = currentOutput(); if (!text) return T.toast('暂无结果'); T.copy(text); });
  $('#downloadBtn').addEventListener('click', () => { const text = currentOutput(); if (!text) return T.toast('暂无结果'); T.download((state.current ? state.current.id : 'result') + '.txt', text); });
  $('#swapBtn').addEventListener('click', () => {
    const a = $('#inArea'), b = $('#outArea');
    if (!a || !b) return;
    const t = a.value; a.value = b.value; b.value = t;
    state.inputs[state.current.id] = a.value;
    state.output = b.value;
    saveState();
  });
  $('#clearBtn').addEventListener('click', () => {
    const a = $('#inArea'), b = $('#outArea');
    if (a) { a.value = ''; state.inputs[state.current.id] = ''; }
    if (b) b.value = '';
    state.output = '';
    saveState();
    T.toast('已清空');
  });
  $('#favCurrent').addEventListener('click', () => { if (state.current) toggleFav(state.current.id); });

  document.querySelectorAll('[data-dock]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.dock;
      if (action === 'home') { state.cat = '全部'; state.favOnly = false; state.keyword = ''; $('#searchInput').value = ''; renderCategories(); renderGrid(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      if (action === 'fav') { state.favOnly = !state.favOnly; renderCategories(); renderGrid(); }
      if (action === 'random') { const t = T.tools[Math.floor(Math.random() * T.tools.length)]; openTool(t); }
      if (action === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#workspace').hidden) closeWorkspace();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('#workspace').hidden) runCurrent();
  });

  /* ---------- 供流程画布调用：脱离工作区自动执行一个工具 ---------- */
  /* 按控件标签名把画布节点参数写回交互工具的内部控件 */
  function applyCustomOpts(host, opts) {
    if (!opts || !Object.keys(opts).length) return 0;
    let count = 0;
    const rows = Array.from(host.querySelectorAll('.preview-row'));
    /* 先设下拉/文本，再设数字，避免联动控件（如锁定比例）把数值改回去 */
    const rank = row => {
      const n = row.querySelector('input:not([type="file"]), select, textarea');
      return n && (n.tagName === 'SELECT' || n.type === 'color' || n.type === 'text') ? 0 : 1;
    };
    rows.sort((a, b) => rank(a) - rank(b));
    rows.forEach(row => {
      const lab = row.querySelector('label');
      const inp = row.querySelector('input:not([type="file"]), select, textarea');
      if (!lab || !inp || inp.disabled || inp.readOnly) return;
      const key = lab.textContent.trim();
      if (!key || !(key in opts)) return;
      if (String(inp.value) === String(opts[key])) return;
      inp.value = opts[key];
      count++;
      /* 各工具监听的事件不统一：有的听 change，有的听 input，两个都发确保重算 */
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return count;
  }

  function sandboxRun(tool, payload, opts) {
    return new Promise(resolve => {
      const host = document.createElement('div');
      host.className = 'custom-area fc-sandbox';
      host.style.cssText = 'position:fixed;left:-10000px;top:0;width:760px;min-height:400px;opacity:0;pointer-events:none;z-index:-1';
      document.body.appendChild(host);

      let output = '', done = false, armed = false, timer = null, observer = null;
      const hasOpts = !!(opts && Object.keys(opts).length);
      let optsApplied = !hasOpts, graceUntil = 0, lastClick = 0, awaitingRecalc = false;
      /* 只有真正生成结果的按钮才自动触发，避免点到计时、下载、连接之类的按钮 */
      const ACTION_RE = /^(生成结果|生成图片|生成二维码|生成条码|打包 ZIP)$/;
      function clickActions() {
        const now = Date.now();
        if (now - lastClick < 300) return 0;
        lastClick = now;
        let n = 0;
        Array.from(host.querySelectorAll('button')).forEach(btn => {
          if (btn.disabled || !ACTION_RE.test((btn.textContent || '').trim())) return;
          try { btn.click(); n++; } catch (e) {}
        });
        if (n) {
          graceUntil = now + 1600;
          if (timer) {
            clearTimeout(timer);
            timer = setTimeout(() => finish(output ? 'output' : 'timeout'), 5000);
          }
        }
        return n;
      }
      /* 文件注入后工具会先算一次，等它出结果时再写回参数，避免被文件加载逻辑覆盖 */
      function applyOnce() {
        if (optsApplied || done || !armed) return false;
        optsApplied = true;
        const keys = Object.keys(opts || {});
        const n = applyCustomOpts(host, opts);
        /* 参数触发的二次计算需要时间，期间忽略旧结果信号 */
        if (n) {
          /* 参数写回触发了控件事件，工具会重算一次，必须等这次新结果 */
          awaitingRecalc = true;
          graceUntil = Date.now() + 2500;
        }
        /* 值和控件默认值相同时不会触发 change，但参数确实已声明，不能因此提前收尾 */
        return keys.length > 0;
      }
      function onResult(reason) {
        if (!armed || done) return;
        if (!optsApplied) {
          /* 没有参数可写时直接收尾，避免白等 */
          if (!applyOnce()) { finish(reason); return; }
        }
        /* 参数刚写回、正等工具用新参数重算：这次多半是旧结果，先吃掉 */
        if (awaitingRecalc) {
          awaitingRecalc = false;
          if (clickActions()) return;
          /* 若重算不靠事件（如只改了 select），主动补一次 input 触发 */
          if (Date.now() < graceUntil) return;
        }
        /* 图片类工具载入后还要点「生成结果」才真正处理，这里代替人工点击 */
        if (/已载入|加载中|已选择/.test(output) || !lastClick) {
          if (clickActions()) return;
        }
        /* 按钮已触发且拿到实质结果，立即收尾，不再等兜底计时器 */
        if (reason === 'output' && output && !/已载入|加载中|已选择/.test(output)) {
          finish(reason);
          return;
        }
        if (Date.now() < graceUntil) return;
        finish(reason);
      }
      function finish(reason) {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        if (observer) observer.disconnect();
        let result;
        try { result = FLOW.collect(tool, output, host); }
        catch (e) { result = { type: 'text', text: output, image: null }; }
        if (!result.text && output) result.text = output;
        if (result.type === 'empty' && output) result.type = 'text';
        result.reason = reason;
        host.remove();
        resolve(result);
      }

      const api = {
        state,
        setOutput(text) { output = String(text == null ? '' : text); onResult('output'); },
        getOutput() { return output; },
        toast() {},
        downloadUrl() {}
      };

      try {
        tool.custom(host, api);
        observer = new MutationObserver(() => {
          if (host.querySelector('img[src^="data:image"]')) onResult('image');
        });
        observer.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
        FLOW.inject(tool, payload, host);
        armed = true;
        /* 部分工具注入文件后不会自动出结果，兜底主动写回参数触发重算 */
        if (hasOpts) setTimeout(() => { applyOnce(); }, 250);
        /* 文本类工具（如文字生成图片）注入后完全不报结果，兜底主动点生成按钮 */
        setTimeout(() => {
          if (done || output) return;
          applyOnce();
          clickActions();
        }, 600);
        /* 有参数时要给二次计算留时间 */
        timer = setTimeout(() => finish(output ? 'output' : 'timeout'), hasOpts ? 3200 : 1800);
      } catch (e) {
        output = '✗ 出错：' + (e && e.message ? e.message : String(e));
        finish('error');
      }
    });
  }

  async function runTool(tool, input, opts) {
    if (!tool) throw new Error('未指定工具');
    const payload = FLOW ? FLOW.makePayload(input) : null;
    if (tool.custom) {
      if (!FLOW) throw new Error('串联模块未加载');
      return sandboxRun(tool, payload, opts);
    }
    /* 画布调用时可能没有显式设置选项，先补齐工具声明的默认值 */
    const merged = {};
    (tool.options || []).forEach(o => { merged[o.key] = o.value; });
    Object.assign(merged, opts || {});
    const res = await tool.run(String(input == null ? '' : input), { opts: merged });
    const text = typeof res === 'string' ? res : JSON.stringify(res, null, 2);
    return FLOW ? FLOW.makePayload(text) : { type: 'text', text, image: null };
  }

  T.APP = { openTool, closeWorkspace, runTool, getState: () => state };

  if (window.FLOW) {
    FLOW.bind({ openTool, getTool: () => state.current, toast: T.toast });
    FLOW.init();
  }
  applyTheme(store.get('ly_theme', 'dark'));
  renderCategories();
  renderGrid();

  const hash = location.hash;
  if (hash.indexOf('#/tool/') === 0) {
    const id = decodeURIComponent(hash.slice(7));
    const tool = T.byId[id];
    if (tool) openTool(tool);
  }
})(window.TB);
