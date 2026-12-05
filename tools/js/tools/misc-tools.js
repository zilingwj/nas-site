/* 其他小工具 · 纯本地 */
(function (T) {
  function ctrl(label, type, value, extra) {
    const row = T.el('div', 'preview-row');
    row.appendChild(T.el('label', '', label));
    const input = document.createElement(type === 'select' ? 'select' : 'input');
    if (type === 'select') (extra.choices || []).forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; input.appendChild(o); });
    else { input.type = type; if (extra && extra.min !== undefined) input.min = extra.min; if (extra && extra.max !== undefined) input.max = extra.max; }
    input.value = value;
    row.appendChild(input);
    return { row, input };
  }

  T.register({
    id: 'regex-test', name: '正则表达式测试', cat: '其他工具', icon: '/.*/', custom: true,
    desc: '实时匹配、高亮列出结果，支持常用 flags',
    custom(host, api) {
      host.appendChild(T.el('div', 'hint', '输入正则与测试文本，匹配结果实时显示。'));
      const pat = ctrl('正则', 'text', '\\d{4}-\\d{2}-\\d{2}');
      const flags = ctrl('标志', 'text', 'g');
      [pat.row, flags.row].forEach(r => host.appendChild(r));
      const ta = document.createElement('textarea');
      ta.style.cssText = 'width:100%;min-height:120px;padding:14px;border-radius:16px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:12px;outline:none';
      ta.value = '会议日期 2026-12-01，截止 2026-12-31。电话 13800138000。';
      host.appendChild(ta);
      const result = T.el('div', 'match-list');
      host.appendChild(result);
      function update() {
        try {
          const re = new RegExp(pat.input.value, flags.input.value);
          const matches = [];
          let m, guard = 0;
          while ((m = re.exec(ta.value)) !== null && guard++ < 500) {
            matches.push('[' + m.index + '] ' + m[0] + (m.length > 1 ? '  捕获：' + m.slice(1).join(' | ') : ''));
            if (!flags.input.value.includes('g')) break;
          }
          result.innerHTML = '<div style="color:var(--ok)">匹配 ' + matches.length + ' 处</div>' + matches.map(x => '<div>' + T.escapeHtml(x) + '</div>').join('');
          api.setOutput(matches.join('\n'));
        } catch (e) {
          result.innerHTML = '<div style="color:var(--err)">正则错误：' + T.escapeHtml(e.message) + '</div>';
          api.setOutput('正则错误：' + e.message);
        }
      }
      [pat.input, flags.input, ta].forEach(i => i.addEventListener('input', update));
      update();
    }
  });

  T.register({
    id: 'cron-explain', name: 'Cron 表达式解释', cat: '其他工具', icon: '* * *',
    desc: '把 5 段 cron 表达式翻译为中文说明',
    run(input) {
      const s = String(input).trim().split(/\s+/);
      if (s.length !== 5) throw new Error('请输入 5 段 cron：分 时 日 月 周');
      const [mi, h, d, mo, w] = s;
      const desc = v => {
        if (v === '*') return '每';
        if (v.startsWith('*/')) return '每 ' + v.slice(2) + ' ';
        return v;
      };
      return '分（' + mi + '）：' + desc(mi) + '\n时（' + h + '）：' + desc(h) + '\n日（' + d + '）：' + desc(d) +
        '\n月（' + mo + '）：' + desc(mo) + '\n周（' + w + '）：' + desc(w) +
        '\n\n完整表达式：' + s.join(' ') + '\n常用示例：\n  0 9 * * 1-5   工作日 9 点\n  */5 * * * *   每 5 分钟\n  0 0 1 * *     每月 1 日零点';
    }
  });

  T.register({
    id: 'maze', name: '随机迷宫生成器', cat: '其他工具', icon: '▚', custom: true,
    desc: 'DFS 算法生成迷宫，可自定义尺寸并下载',
    custom(host, api) {
      const size = ctrl('尺寸', 'range', 21, { min: 9, max: 51, step: 2 });
      const cell = ctrl('格子', 'range', 16, { min: 8, max: 30, step: 1 });
      [size.row, cell.row].forEach(r => host.appendChild(r));
      const btn = T.el('button', 'btn primary', '重新生成');
      host.appendChild(btn);
      const preview = T.el('div', 'preview-box');
      const c = document.createElement('canvas');
      preview.appendChild(c); host.appendChild(preview);
      let lastUrl = '';
      const save = T.el('button', 'btn', '下载 PNG');
      save.style.marginTop = '12px'; host.appendChild(save);
      function gen() {
        const n = Number(size.input.value), cs = Number(cell.input.value);
        c.width = n * cs; c.height = n * cs;
        const x = c.getContext('2d');
        x.fillStyle = '#0d1220'; x.fillRect(0, 0, c.width, c.height);
        const visited = Array.from({ length: n }, () => Array(n).fill(false));
        const stack = [[0, 0]];
        visited[0][0] = true;
        while (stack.length) {
          const [cx, cy] = stack[stack.length - 1];
          const dirs = [[0, -2], [2, 0], [0, 2], [-2, 0]].filter(([dx, dy]) => {
            const nx = cx + dx, ny = cy + dy;
            return nx >= 0 && ny >= 0 && nx < n && ny < n && !visited[ny][nx];
          });
          if (!dirs.length) { stack.pop(); continue; }
          const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
          visited[cy + dy / 2][cx + dx / 2] = true;
          visited[cy + dy][cx + dx] = true;
          x.fillStyle = '#9fc4ff';
          x.fillRect(Math.min(cx, cx + dx) * cs + 2, Math.min(cy, cy + dy) * cs + 2, (dx ? 2 : 1) * cs - 4, (dy ? 2 : 1) * cs - 4);
          stack.push([cx + dx, cy + dy]);
        }
        x.fillStyle = '#5ce0b0'; x.fillRect(2, 2, cs - 4, cs - 4);
        x.fillStyle = '#ff8a8a'; x.fillRect(c.width - cs + 2, c.height - cs + 2, cs - 4, cs - 4);
        lastUrl = c.toDataURL('image/png');
        api.setOutput('迷宫尺寸：' + n + ' × ' + n + '\n画布像素：' + c.width + ' × ' + c.height);
      }
      btn.addEventListener('click', gen);
      size.input.addEventListener('change', gen);
      cell.input.addEventListener('change', gen);
      save.addEventListener('click', () => lastUrl ? api.downloadUrl('maze.png', lastUrl) : api.toast('请先生成迷宫'));
      gen();
    }
  });

  T.register({
    id: 'random-pick', name: '随机点名 / 抽奖', cat: '其他工具', icon: '✎', custom: true,
    desc: '每行一个名字，随机抽取并支持不重复模式',
    custom(host, api) {
      host.appendChild(T.el('div', 'hint', '每行输入一个候选，点击开始抽取。'));
      const ta = document.createElement('textarea');
      ta.style.cssText = 'width:100%;min-height:150px;padding:14px;border-radius:16px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-size:12px;outline:none';
      ta.value = '张三\n李四\n王五\n赵六\n钱七\n孙八';
      host.appendChild(ta);
      const row = ctrl('模式', 'select', 'repeat', { choices: [['repeat', '可重复'], ['unique', '不重复']] });
      host.appendChild(row.row);
      const btn = T.el('button', 'btn primary', '开始抽取');
      btn.style.marginTop = '12px'; host.appendChild(btn);
      const result = T.el('div', 'preview-box');
      result.style.cssText += 'font-size:28px;font-weight:600;color:var(--accent);letter-spacing:3px';
      result.textContent = '等待抽取';
      host.appendChild(result);
      let pool = [];
      btn.addEventListener('click', () => {
        const list = T.splitLines(ta.value).map(s => s.trim()).filter(Boolean);
        if (!list.length) return api.toast('请至少输入一个候选');
        if (row.input.value === 'unique' || pool.length !== list.length) pool = list.slice();
        const idx = Math.floor(Math.random() * pool.length);
        const picked = pool.splice(idx, 1)[0];
        result.textContent = picked;
        api.setOutput('本次抽中：' + picked + '\n剩余候选：' + pool.length);
      });
    }
  });

  T.register({
    id: 'stopwatch', name: '在线秒表计时器', cat: '其他工具', icon: '◷', custom: true,
    desc: '本地秒表，支持计次、暂停与重置',
    custom(host, api) {
      const display = T.el('div', 'preview-box');
      display.style.cssText += 'font-size:42px;font-family:ui-monospace,monospace;color:var(--accent)';
      display.textContent = '00:00.000';
      host.appendChild(display);
      const bar = T.el('div', 'work-actions');
      bar.style.borderTop = 'none';
      const start = T.el('button', 'btn primary', '开始');
      const lap = T.el('button', 'btn', '计次');
      const reset = T.el('button', 'btn', '重置');
      bar.appendChild(start); bar.appendChild(lap); bar.appendChild(reset);
      host.appendChild(bar);
      const list = T.el('div', 'match-list');
      host.appendChild(list);
      let running = false, elapsed = 0, last = 0, laps = [];
      function fmt(ms) {
        const m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000), msPart = Math.floor(ms % 1000);
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(msPart).padStart(3, '0');
      }
      function tick() {
        if (!running) return;
        elapsed += performance.now() - last; last = performance.now();
        display.textContent = fmt(elapsed);
        requestAnimationFrame(tick);
      }
      start.addEventListener('click', () => {
        running = !running;
        if (running) { last = performance.now(); start.textContent = '暂停'; requestAnimationFrame(tick); }
        else { start.textContent = '继续'; api.setOutput(fmt(elapsed)); }
      });
      lap.addEventListener('click', () => {
        laps.push(elapsed);
        list.innerHTML += '<div>计次 ' + laps.length + '：' + fmt(elapsed) + '</div>';
        api.setOutput(laps.map((v, i) => '计次 ' + (i + 1) + '：' + fmt(v)).join('\n'));
      });
      reset.addEventListener('click', () => {
        running = false; elapsed = 0; laps = [];
        display.textContent = fmt(0); start.textContent = '开始'; list.innerHTML = '';
        api.setOutput('已重置');
      });
    }
  });

  T.register({
    id: 'zodiac', name: '十二生肖查询', cat: '其他工具', icon: '年',
    desc: '输入年份查询生肖与天干地支',
    run(input) {
      const animals = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
      const stems = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
      const branches = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
      return T.splitLines(input).map(s => s.trim()).filter(Boolean).map(s => {
        const y = Number(s);
        if (!Number.isInteger(y)) return s + ' → 年份无效';
        return y + ' → 生肖：' + animals[((y - 4) % 12 + 12) % 12] + ' | 干支：' + stems[((y - 4) % 10 + 10) % 10] + branches[((y - 4) % 12 + 12) % 12];
      }).join('\n');
    }
  });

  T.register({
    id: 'blood-type', name: '血型遗传计算', cat: '其他工具', icon: 'AB',
    desc: '按父母 ABO 血型推算子女可能血型',
    options: [
      { key: 'father', label: '父亲', type: 'select', value: 'A', choices: [['A', 'A'], ['B', 'B'], ['AB', 'AB'], ['O', 'O']] },
      { key: 'mother', label: '母亲', type: 'select', value: 'A', choices: [['A', 'A'], ['B', 'B'], ['AB', 'AB'], ['O', 'O']] }
    ],
    run(input, ctx) {
      const gene = { A: ['AA', 'AO'], B: ['BB', 'BO'], AB: ['AB'], O: ['OO'] };
      const possible = new Set();
      for (const f of gene[ctx.opts.father]) for (const m of gene[ctx.opts.mother]) {
        for (const a of f) for (const b of m) {
          if (a === 'A' && b === 'A') possible.add('A');
          else if (a === 'B' && b === 'B') possible.add('B');
          else if (a === 'A' && b === 'B') possible.add('AB');
          else if (a === 'B' && b === 'A') possible.add('AB');
          else if (a === 'A' || b === 'A') possible.add('A');
          else if (a === 'B' || b === 'B') possible.add('B');
          else possible.add('O');
        }
      }
      const order = ['A', 'B', 'AB', 'O'];
      return ctx.opts.father + ' 型 + ' + ctx.opts.mother + ' 型\n子女可能血型：' + order.filter(t => possible.has(t)).join('、') + '\n不可能血型：' + order.filter(t => !possible.has(t)).join('、');
    }
  });

  T.register({
    id: 'password-gen', name: '随机密码生成器', cat: '其他工具', icon: '⚿',
    desc: '本地生成高强度随机密码，可选字符集合',
    options: [
      { key: 'len', label: '长度', type: 'number', value: 20 },
      { key: 'lower', label: '小写', type: 'select', value: 'yes', choices: [['yes', '是'], ['no', '否']] },
      { key: 'upper', label: '大写', type: 'select', value: 'yes', choices: [['yes', '是'], ['no', '否']] },
      { key: 'digit', label: '数字', type: 'select', value: 'yes', choices: [['yes', '是'], ['no', '否']] },
      { key: 'symbol', label: '符号', type: 'select', value: 'yes', choices: [['yes', '是'], ['no', '否']] },
      { key: 'count', label: '数量', type: 'number', value: 5 }
    ],
    run(input, ctx) {
      let chars = '';
      if (ctx.opts.lower === 'yes') chars += 'abcdefghijkmnopqrstuvwxyz';
      if (ctx.opts.upper === 'yes') chars += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
      if (ctx.opts.digit === 'yes') chars += '23456789';
      if (ctx.opts.symbol === 'yes') chars += '!@#$%^&*_-+=?';
      if (!chars) throw new Error('至少选择一种字符集合');
      const len = Math.max(4, Math.min(128, Number(ctx.opts.len) || 20));
      const count = Math.max(1, Math.min(100, Number(ctx.opts.count) || 5));
      return Array.from({ length: count }, () => {
        const buf = new Uint32Array(len);
        crypto.getRandomValues(buf);
        return Array.from(buf).map(v => chars[v % chars.length]).join('');
      }).join('\n');
    }
  });
})(window.TB);
