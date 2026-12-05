/* JSON 工具集 · 纯本地 */
(function (T) {
  const parse = s => {
    const r = T.parseJSON(s);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };

  T.register({
    id: 'json-format', name: 'JSON 格式化 / 校验', cat: 'JSON工具', icon: '{}',
    desc: '美化、压缩、校验三段一体，错误时定位到字符附近',
    options: [{ key: 'mode', label: '模式', type: 'select', value: 'pretty', choices: [['pretty', '格式化'], ['minify', '压缩'], ['check', '仅校验']] }],
    run(input, ctx) {
      const v = parse(input);
      if (ctx.opts.mode === 'check') return '✓ JSON 合法\n类型：' + (Array.isArray(v) ? 'Array' : v === null ? 'null' : typeof v);
      return JSON.stringify(v, null, ctx.opts.mode === 'minify' ? 0 : 2);
    }
  });

  T.register({
    id: 'json-view', name: 'JSON 树形视图', cat: 'JSON工具', icon: '⌘',
    desc: '把 JSON 渲染成带层级的文本树，便于查看结构',
    run(input) {
      const v = parse(input);
      const lines = [];
      function walk(node, prefix, last) {
        if (Array.isArray(node)) {
          lines.push(prefix + (last ? '└─ ' : '├─ ') + 'Array(' + node.length + ')');
          const p = prefix + (last ? '   ' : '│  ');
          node.forEach((x, i) => walk(x, p, i === node.length - 1));
        } else if (node && typeof node === 'object') {
          const keys = Object.keys(node);
          lines.push(prefix + (last ? '└─ ' : '├─ ') + 'Object{' + keys.length + '}');
          const p = prefix + (last ? '   ' : '│  ');
          keys.forEach((k, i) => {
            const val = node[k];
            if (val && typeof val === 'object') { lines.push(p + (i === keys.length - 1 ? '└─ ' : '├─ ') + k + ':'); walk(val, p + (i === keys.length - 1 ? '   ' : '│  '), true); }
            else lines.push(p + (i === keys.length - 1 ? '└─ ' : '├─ ') + k + ' = ' + JSON.stringify(val));
          });
        } else lines.push(prefix + (last ? '└─ ' : '├─ ') + JSON.stringify(node));
      }
      walk(v, '', true);
      return lines.join('\n');
    }
  });

  T.register({
    id: 'json-escape', name: 'JSON 压缩转义', cat: 'JSON工具', icon: '\\"',
    desc: '把 JSON 压成一行并转义为可嵌入代码的字符串',
    run(input) {
      const v = parse(input);
      return JSON.stringify(JSON.stringify(v));
    }
  });

  T.register({
    id: 'json-sort', name: 'JSON 键排序', cat: 'JSON工具', icon: '↕',
    desc: '递归按 key 排序，方便对比两份 JSON',
    run(input) { return JSON.stringify(T.sortKeysDeep(parse(input)), null, 2); }
  });

  T.register({
    id: 'json-merge', name: 'JSON 合并', cat: 'JSON工具', icon: '⊕',
    desc: '输入 [obj1, obj2, ...] 做深度合并，同名 key 后者覆盖',
    run(input) {
      const v = parse(input);
      if (!Array.isArray(v) || v.length < 2) throw new Error('请输入数组，例如 [{"a":1},{"b":2}]');
      return JSON.stringify(v.reduce((acc, x) => T.deepMerge(acc, x), {}), null, 2);
    }
  });

  function flatten(obj, prefix, out) {
    Object.keys(obj).forEach(k => {
      const key = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
      else out[key] = Array.isArray(v) ? v.join(',') : String(v);
    });
    return out;
  }
  T.register({
    id: 'json-query', name: 'JSON ↔ 查询字符串', cat: 'JSON工具', icon: '?&',
    desc: '对象转 URL 查询串，或把查询串还原成 JSON',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'to', choices: [['to', 'JSON → Query'], ['from', 'Query → JSON']] }],
    run(input, ctx) {
      if (ctx.opts.mode === 'to') {
        const v = parse(input);
        const flat = flatten(v, '', {});
        return Object.keys(flat).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(flat[k])).join('&');
      }
      const params = new URLSearchParams(input.trim().replace(/^\?/, ''));
      const out = {};
      params.forEach((v, k) => {
        if (k in out) { if (!Array.isArray(out[k])) out[k] = [out[k]]; out[k].push(v); }
        else out[k] = v;
      });
      return JSON.stringify(out, null, 2);
    }
  });

  function yamlScalar(v) {
    if (v === null) return 'null';
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    const s = String(v);
    return /[:#{}\[\],\n]|^$|^\s|\s$/.test(s) ? JSON.stringify(s) : s;
  }
  function toYaml(v, indent) {
    const pad = ' '.repeat(indent);
    if (Array.isArray(v)) {
      if (!v.length) return pad + '[]';
      return v.map(x => {
        if (x && typeof x === 'object') {
          const body = toYaml(x, indent + 2).trimStart();
          return pad + '- ' + body;
        }
        return pad + '- ' + yamlScalar(x);
      }).join('\n');
    }
    if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      if (!keys.length) return pad + '{}';
      return keys.map(k => {
        const val = v[k];
        if (val && typeof val === 'object') return pad + k + ':\n' + toYaml(val, indent + 2);
        return pad + k + ': ' + yamlScalar(val);
      }).join('\n');
    }
    return pad + yamlScalar(v);
  }
  function fromYaml(text) {
    const lines = T.splitLines(text).filter(l => l.trim() && !/^\s*#/.test(l));
    let i = 0;
    function parseBlock(indent) {
      const isArr = /^\s*-\s/.test(lines[i] || '');
      const out = isArr ? [] : {};
      while (i < lines.length) {
        const line = lines[i];
        const cur = line.search(/\S/);
        if (cur < indent) break;
        if (cur > indent) { i++; continue; }
        if (isArr) {
          const m = /^-\s+(.*)$/.exec(line.slice(indent));
          if (!m) break;
          i++;
          const rest = m[1];
          if (!rest || rest === '{}' || rest === '[]') out.push(rest === '[]' ? [] : rest === '{}' ? {} : null);
          else if (/^[^:]+:\s*$/.test(rest)) {
            out.push(Object.assign({}, parseBlock(indent + 2)));
          } else if (/^[^:]+:/.test(rest)) {
            const obj = {};
            const firstKey = rest.slice(0, rest.indexOf(':')).trim();
            const firstVal = rest.slice(rest.indexOf(':') + 1).trim();
            obj[firstKey] = firstVal ? parseScalar(firstVal) : parseBlock(indent + 4);
            while (i < lines.length && lines[i].search(/\S/) >= indent + 2) Object.assign(obj, parseBlock(indent + 2));
            out.push(obj);
          } else out.push(parseScalar(rest));
        } else {
          const idx = line.indexOf(':', indent);
          if (idx < 0) { i++; continue; }
          const k = line.slice(indent, idx).trim().replace(/^['"]|['"]$/g, '');
          const rest = line.slice(idx + 1).trim();
          i++;
          if (rest === '') out[k] = (i < lines.length && lines[i].search(/\S/) > indent) ? parseBlock(lines[i].search(/\S/)) : null;
          else out[k] = parseScalar(rest);
        }
      }
      return out;
    }
    function parseScalar(s) {
      if (s === 'null' || s === '~') return null;
      if (s === 'true') return true;
      if (s === 'false') return false;
      if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
      return s.replace(/^['"]|['"]$/g, '');
    }
    return parseBlock(lines.length ? lines[0].search(/\S/) : 0);
  }
  T.register({
    id: 'json-yaml', name: 'JSON ↔ YAML', cat: 'JSON工具', icon: '⇄',
    desc: '常用 JSON 与 YAML 结构互转（支持对象、数组、标量）',
    options: [{ key: 'mode', label: '方向', type: 'select', value: 'to', choices: [['to', 'JSON → YAML'], ['from', 'YAML → JSON']] }],
    run(input, ctx) { return ctx.opts.mode === 'to' ? toYaml(parse(input), 0) : JSON.stringify(fromYaml(input), null, 2); }
  });

  function toCSV(v) {
    const arr = Array.isArray(v) ? v : [v];
    const keys = [];
    arr.forEach(o => { if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (!keys.includes(k)) keys.push(k); }); });
    const cell = x => {
      const s = x === null || x === undefined ? '' : (typeof x === 'object' ? JSON.stringify(x) : String(x));
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return [keys.map(cell).join(',')].concat(arr.map(o => keys.map(k => cell(o && o[k])).join(','))).join('\n');
  }
  T.register({
    id: 'json-csv', name: 'JSON 转 CSV', cat: 'JSON工具', icon: '▤',
    desc: '对象数组转 CSV 表格文本，可直接粘进 Excel',
    run(input) { return toCSV(parse(input)); }
  });

  function typeOf(v) {
    if (Array.isArray(v)) return v.length ? typeOf(v[0]) + '[]' : 'any[]';
    if (v === null) return 'any';
    if (typeof v === 'number') return Number.isInteger(v) ? 'number' : 'number';
    return typeof v;
  }
  function codegen(name, obj, lang) {
    const keys = Object.keys(obj || {});
    const pascal = s => s.replace(/(^|[_\-])\w/g, m => m.replace(/[_\-]/, '').toUpperCase());
    const cls = pascal(name || 'Root');
    if (lang === 'ts') return 'export interface ' + cls + ' {\n' + keys.map(k => '  ' + k + ': ' + typeOf(obj[k]) + ';').join('\n') + '\n}';
    if (lang === 'py') return '@dataclass\nclass ' + cls + ':\n' + (keys.length ? keys.map(k => '    ' + k + ': ' + (typeOf(obj[k]).includes('[]') ? 'list' : typeOf(obj[k]))).join('\n') : '    pass');
    if (lang === 'go') return 'type ' + cls + ' struct {\n' + keys.map(k => '    ' + pascal(k) + ' ' + typeOf(obj[k]).replace(/^string$/, 'string').replace(/^number$/, 'float64').replace(/^boolean$/, 'bool') + ' `json:"' + k + '"`').join('\n') + '\n}';
    if (lang === 'java') return 'public class ' + cls + ' {\n' + keys.map(k => '    private ' + typeOf(obj[k]).replace(/^string$/, 'String').replace(/^number$/, 'Number').replace(/^boolean$/, 'Boolean') + ' ' + k + ';').join('\n') + '\n}';
    return 'public class ' + cls + '\n{\n' + keys.map(k => '    public ' + typeOf(obj[k]).replace(/^string$/, 'string').replace(/^number$/, 'double').replace(/^boolean$/, 'bool') + ' ' + k + ' { get; set; }').join('\n') + '\n}';
  }
  T.register({
    id: 'json-codegen', name: 'JSON 生成实体类', cat: 'JSON工具', icon: '</>',
    desc: '按类型推断生成 TS / Python / Go / Java / C# 类定义',
    options: [
      { key: 'lang', label: '语言', type: 'select', value: 'ts', choices: [['ts', 'TypeScript'], ['py', 'Python'], ['go', 'Go'], ['java', 'Java'], ['cs', 'C#']] },
      { key: 'name', label: '类名', type: 'text', value: 'Root' }
    ],
    run(input, ctx) {
      const v = parse(input);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('请输入 JSON 对象');
      return codegen(ctx.opts.name, v, ctx.opts.lang);
    }
  });

  function randomValue(depth, i) {
    const pool = ['string', 'number', 'boolean', 'null'];
    if (depth > 0) pool.push('array', 'object');
    const t = pool[Math.floor(Math.random() * pool.length)];
    if (t === 'string') return '文本' + Math.floor(Math.random() * 1000);
    if (t === 'number') return Math.floor(Math.random() * 10000) / 100;
    if (t === 'boolean') return Math.random() > 0.5;
    if (t === 'null') return null;
    if (t === 'array') return Array.from({ length: 2 + Math.floor(Math.random() * 3) }, (_, j) => randomValue(depth - 1, j));
    const o = {};
    for (let j = 0; j < 2 + Math.floor(Math.random() * 3); j++) o['field' + (j + 1)] = randomValue(depth - 1, j);
    return o;
  }
  T.register({
    id: 'json-random', name: 'JSON 随机生成', cat: 'JSON工具', icon: '✦',
    desc: '按字段数与深度随机造一份测试数据',
    options: [
      { key: 'count', label: '顶层字段数', type: 'number', value: 5 },
      { key: 'depth', label: '嵌套深度', type: 'number', value: 2 }
    ],
    run(input, ctx) {
      const obj = {};
      const n = Math.max(1, Math.min(20, Number(ctx.opts.count) || 5));
      const d = Math.max(0, Math.min(4, Number(ctx.opts.depth) || 2));
      for (let i = 0; i < n; i++) obj['key' + (i + 1)] = randomValue(d, i);
      return JSON.stringify(obj, null, 2);
    }
  });
})(window.TB);
