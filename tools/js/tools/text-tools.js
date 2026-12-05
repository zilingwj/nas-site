/* 文字处理工具集 · 纯本地 */
(function (T) {
  const lines = T.splitLines;

  T.register({
    id: 'text-reverse', name: '文本逆序翻转', cat: '文字处理', icon: '↶',
    desc: '按字符或按行翻转文本',
    options: [{ key: 'mode', label: '方式', type: 'select', value: 'chars', choices: [['chars', '字符逆序'], ['lines', '行序颠倒']] }],
    run(input, ctx) { return ctx.opts.mode === 'lines' ? lines(input).reverse().join('\n') : Array.from(input).reverse().join(''); }
  });

  T.register({
    id: 'text-no-empty', name: '去除空行', cat: '文字处理', icon: '⤓',
    desc: '删除所有空行与纯空白行',
    run(input) { return lines(input).filter(l => l.trim() !== '').join('\n'); }
  });

  T.register({
    id: 'text-no-newline', name: '删除所有换行', cat: '文字处理', icon: '≡',
    desc: '把多行合并为一行，可自定义分隔符',
    options: [{ key: 'sep', label: '分隔符', type: 'text', value: '' }],
    run(input, ctx) { return lines(input).filter(l => l.trim() !== '').join(ctx.opts.sep || ''); }
  });

  T.register({
    id: 'text-dedupe', name: '文本去重工具', cat: '文字处理', icon: '≠',
    desc: '按行去重，保留首次出现顺序',
    options: [{ key: 'case', label: '区分大小写', type: 'select', value: 'yes', choices: [['yes', '是'], ['no', '否']] }],
    run(input, ctx) {
      const seen = new Set();
      return lines(input).filter(l => {
        const k = ctx.opts.case === 'no' ? l.toLowerCase() : l;
        if (seen.has(k)) return false;
        seen.add(k); return true;
      }).join('\n');
    }
  });

  T.register({
    id: 'text-sort', name: '文本列表排序', cat: '文字处理', icon: '↑↓',
    desc: '按行升序/降序排序，支持中文拼音序',
    options: [
      { key: 'order', label: '顺序', type: 'select', value: 'asc', choices: [['asc', '升序'], ['desc', '降序']] },
      { key: 'mode', label: '规则', type: 'select', value: 'zh', choices: [['zh', '中文习惯'], ['raw', '原始码点']] }
    ],
    run(input, ctx) {
      const arr = lines(input).filter(l => l.trim() !== '');
      arr.sort((a, b) => ctx.opts.mode === 'zh' ? a.localeCompare(b, 'zh-CN') : (a < b ? -1 : a > b ? 1 : 0));
      if (ctx.opts.order === 'desc') arr.reverse();
      return arr.join('\n');
    }
  });

  T.register({
    id: 'text-stats', name: '文本字数统计', cat: '文字处理', icon: 'Σ',
    desc: '统计字符、字节、行数、词数与汉字数',
    run(input) {
      const han = (input.match(/[\u4e00-\u9fa5]/g) || []).length;
      const en = (input.match(/[A-Za-z]+/g) || []).length;
      const num = (input.match(/\d+/g) || []).length;
      return '字符数（含空格）：' + input.length + '\n字符数（不含空格）：' + input.replace(/\s/g, '').length +
        '\n字节数（UTF-8）：' + T.utf8Bytes(input).length + '\n行数：' + lines(input).length +
        '\n非空行数：' + lines(input).filter(l => l.trim()).length +
        '\n汉字数：' + han + '\n英文词数：' + en + '\n数字串数：' + num;
    }
  });

  T.register({
    id: 'text-char-count', name: '字符出现次数统计', cat: '文字处理', icon: '#',
    desc: '统计每个字符出现频次，按次数降序',
    run(input) {
      const m = new Map();
      for (const c of Array.from(input.replace(/\s/g, ''))) m.set(c, (m.get(c) || 0) + 1);
      return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).map(([c, n]) => JSON.stringify(c) + '  ' + n).join('\n') || '（无字符）';
    }
  });

  T.register({
    id: 'text-shuffle', name: '文本随机打乱', cat: '文字处理', icon: '⤨',
    desc: '按行随机打乱顺序，适合抽奖与点名',
    run(input) {
      const arr = lines(input).filter(l => l.trim() !== '');
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      return arr.join('\n');
    }
  });

  T.register({
    id: 'text-vertical', name: '文字竖排工具', cat: '文字处理', icon: '⋮',
    desc: '把文字逐字竖排，支持标点翻转',
    run(input) {
      return Array.from(input).map(c => /[，。！？；：、,.!?;:]/.test(c) ? ({ '，': '，', '。': '。', '！': '！', '？': '？', '；': '；', '：': '：', '、': '、', ',': '，', '.': '。', '!': '！', '?': '？', ';': '；', ':': '：' }[c]) : c).join('\n');
    }
  });

  T.register({
    id: 'text-line-number', name: '文本序号添加 / 移除', cat: '文字处理', icon: '1.',
    desc: '给每行加序号，或去掉行首序号',
    options: [
      { key: 'mode', label: '操作', type: 'select', value: 'add', choices: [['add', '添加序号'], ['remove', '移除序号']] },
      { key: 'sep', label: '分隔符', type: 'text', value: '. ' }
    ],
    run(input, ctx) {
      const arr = lines(input);
      if (ctx.opts.mode === 'add') return arr.map((l, i) => (i + 1) + (ctx.opts.sep || '. ') + l).join('\n');
      return arr.map(l => l.replace(/^\s*\d+\s*[.、:：)\-]\s*/, '')).join('\n');
    }
  });

  T.register({
    id: 'text-extract', name: '文本信息提取', cat: '文字处理', icon: '⌕',
    desc: '批量提取手机号、邮箱、网址、IP 或数字',
    options: [{ key: 'type', label: '类型', type: 'select', value: 'email', choices: [['email', '邮箱'], ['phone', '手机号'], ['url', '网址'], ['ip', 'IP 地址'], ['number', '数字']] }],
    run(input, ctx) {
      const patterns = {
        email: /[\w.+-]+@[\w-]+\.[\w.-]+/g,
        phone: /1[3-9]\d{9}/g,
        url: /https?:\/\/[^\s<>"']+/g,
        ip: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
        number: /-?\d+(?:\.\d+)?/g
      };
      return Array.from(new Set(input.match(patterns[ctx.opts.type]) || [])).join('\n') || '（未找到匹配项）';
    }
  });

  T.register({
    id: 'text-interval', name: '文字间隔生成', cat: '文字处理', icon: 'A A',
    desc: '在字符之间插入分隔符',
    options: [{ key: 'sep', label: '间隔符', type: 'text', value: ' ' }],
    run(input, ctx) { return Array.from(input).join(ctx.opts.sep === '' ? ' ' : ctx.opts.sep); }
  });

  const WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const CHECK = '10X98765432';
  T.register({
    id: 'idcard', name: '身份证校验与信息提取', cat: '文字处理', icon: 'ID',
    desc: '校验 18 位身份证，提取生日、性别与地区码',
    run(input) {
      const arr = lines(input).map(s => s.trim()).filter(Boolean);
      if (!arr.length) throw new Error('请输入身份证号，每行一个');
      return arr.map(id => {
        if (!/^\d{17}[\dXx]$/.test(id)) return id + ' → 格式错误';
        let sum = 0;
        for (let i = 0; i < 17; i++) sum += Number(id[i]) * WEIGHTS[i];
        const ok = CHECK[sum % 11] === id[17].toUpperCase();
        const birthday = id.slice(6, 10) + '-' + id.slice(10, 12) + '-' + id.slice(12, 14);
        const gender = Number(id[16]) % 2 ? '男' : '女';
        return id + ' → ' + (ok ? '✓ 有效' : '✗ 校验位错误') + ' | 生日 ' + birthday + ' | ' + gender + ' | 地区码 ' + id.slice(0, 6);
      }).join('\n');
    }
  });
})(window.TB);
