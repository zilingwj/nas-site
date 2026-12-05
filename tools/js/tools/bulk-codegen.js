/* 批量补齐 · 代码生成 / 格式化 / 转换（纯本地） */
(function (T) {
  function add(id, name, cat, desc, icon, run, options) {
    T.register({ id, name, cat, desc, icon, run, options });
  }
  function parseObj(s) {
    const r = T.parseJSON(s);
    if (!r.ok) throw new Error(r.error);
    if (!r.value || typeof r.value !== 'object' || Array.isArray(r.value)) throw new Error('请输入 JSON 对象');
    return r.value;
  }
  function pascal(s) { return String(s).replace(/[^A-Za-z0-9]+/g, ' ').replace(/(^| )([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ /g, ''); }
  function camel(s) { const p = pascal(s); return p ? p[0].toLowerCase() + p.slice(1) : p; }
  function snake(s) { return String(s).replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase().replace(/^_|_$/g, ''); }
  function jtype(v) {
    if (Array.isArray(v)) return 'array';
    if (v === null) return 'null';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
    if (typeof v === 'boolean') return 'bool';
    return 'string';
  }
  function sample(v) {
    if (Array.isArray(v)) return v.length ? v[0] : null;
    return v;
  }
  const langMap = {
    java: { label: 'Java', ext: 'java', gen(obj, root) { const lines = ['public class ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const v = obj[k], t = jtype(v); lines.push('    private ' + ({ string: 'String', int: 'Integer', float: 'Double', bool: 'Boolean', array: 'List<?>', null: 'Object' }[t]) + ' ' + camel(k) + ';'); }); lines.push('}', '', '// getter / setter 可按需生成'); return lines.join('\n'); } },
    csharp: { label: 'C#', ext: 'cs', gen(obj, root) { const lines = ['public class ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const v = obj[k], t = jtype(v); lines.push('    public ' + ({ string: 'string', int: 'int', float: 'double', bool: 'bool', array: 'object[]', null: 'object' }[t]) + ' ' + pascal(k) + ' { get; set; }'); }); return lines.join('\n}'); } },
    python: { label: 'Python', ext: 'py', gen(obj, root) { const lines = ['class ' + pascal(root) + ':', '    def __init__(self):']; Object.keys(obj).forEach(k => { lines.push('        self.' + snake(k) + ' = ' + JSON.stringify(sample(obj[k]))); }); return lines.join('\n'); } },
    go: { label: 'Go', ext: 'go', gen(obj, root) { const lines = ['type ' + pascal(root) + ' struct {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('    ' + pascal(k) + ' ' + ({ string: 'string', int: 'int', float: 'float64', bool: 'bool', array: '[]interface{}', null: 'interface{}' }[t]) + ' `json:"' + k + '"`'); }); return lines.join('\n}'); } },
    rust: { label: 'Rust', ext: 'rs', gen(obj, root) { const lines = ['#[derive(Debug, Serialize, Deserialize)]', 'pub struct ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('    pub ' + snake(k) + ': ' + ({ string: 'String', int: 'i64', float: 'f64', bool: 'bool', array: 'Vec<serde_json::Value>', null: 'Option<()>' }[t]) + ','); }); return lines.join('\n}'); } },
    swift: { label: 'Swift', ext: 'swift', gen(obj, root) { const lines = ['struct ' + pascal(root) + ': Codable {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('    let ' + camel(k) + ': ' + ({ string: 'String', int: 'Int', float: 'Double', bool: 'Bool', array: '[Any]', null: 'Any?' }[t])); }); return lines.join('\n}'); } },
    kotlin: { label: 'Kotlin', ext: 'kt', gen(obj, root) { const lines = ['data class ' + pascal(root) + ' (']; Object.keys(obj).forEach((k, i, a) => { const t = jtype(obj[k]); lines.push('    val ' + camel(k) + ': ' + ({ string: 'String', int: 'Int', float: 'Double', bool: 'Boolean', array: 'List<Any>', null: 'Any?' }[t]) + (i < a.length - 1 ? ',' : '')); }); return lines.join('\n)'); } },
    dart: { label: 'Dart', ext: 'dart', gen(obj, root) { const lines = ['class ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('  ' + ({ string: 'String', int: 'int', float: 'double', bool: 'bool', array: 'List', null: 'dynamic' }[t]) + '? ' + camel(k) + ';'); }); lines.push('}', '', pascal(root) + '.fromJson(Map<String, dynamic> json) {', '  final x = ' + pascal(root) + '();'); Object.keys(obj).forEach(k => { lines.push('  x.' + camel(k) + ' = json["' + k + '"];'); }); lines.push('  return x;', '}'); return lines.join('\n'); } },
    cpp: { label: 'C++', ext: 'h', gen(obj, root) { const lines = ['struct ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('    ' + ({ string: 'std::string', int: 'int64_t', float: 'double', bool: 'bool', array: 'std::vector<nlohmann::json>', null: 'std::nullptr_t' }[t]) + ' ' + snake(k) + ';'); }); return lines.join('\n};'); } },
    typescript: { label: 'TypeScript', ext: 'ts', gen(obj, root) { const lines = ['export interface ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('  ' + k + ': ' + ({ string: 'string', int: 'number', float: 'number', bool: 'boolean', array: 'unknown[]', null: 'null' }[t]) + ';'); }); return lines.join('\n}'); } },
    flow: { label: 'Flow', ext: 'js', gen(obj, root) { const lines = ['export type ' + pascal(root) + ' = {']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('  ' + k + ': ' + ({ string: 'string', int: 'number', float: 'number', bool: 'boolean', array: 'Array<any>', null: 'null' }[t]) + ','); }); return lines.join('\n};'); } },
    proptypes: { label: 'PropTypes', ext: 'js', gen(obj, root) { const lines = [pascal(root) + '.propTypes = {']; Object.keys(obj).forEach(k => { lines.push('  ' + k + ': PropTypes.' + ({ string: 'string', int: 'number', float: 'number', bool: 'bool', array: 'array', null: 'any' }[jtype(obj[k])]) + ','); }); return lines.join('\n};'); } },
    ruby: { label: 'Ruby', ext: 'rb', gen(obj, root) { const lines = ['class ' + pascal(root)]; Object.keys(obj).forEach(k => { lines.push('  attr_accessor :' + snake(k)); }); lines.push('', '  def initialize(data = {})'); Object.keys(obj).forEach(k => { lines.push('    @' + snake(k) + ' = data["' + k + '"]'); }); return lines.join('\n  end\nend'); } },
    pike: { label: 'Pike', ext: 'pike', gen(obj, root) { const lines = ['class ' + pascal(root) + ' {']; Object.keys(obj).forEach(k => { lines.push('  ' + ({ string: 'string', int: 'int', float: 'float', bool: 'int', array: 'array', null: 'mixed' }[jtype(obj[k])]) + ' ' + snake(k) + ';'); }); return lines.join('\n}'); } },
    haskell: { label: 'Haskell', ext: 'hs', gen(obj, root) { const lines = ['data ' + pascal(root) + ' = ' + pascal(root)]; Object.keys(obj).forEach(k => { lines.push('  { ' + camel(k) + ' :: ' + ({ string: 'String', int: 'Int', float: 'Double', bool: 'Bool', array: '[Value]', null: '()' }[jtype(obj[k])])); }); return lines.join('\n  } deriving (Show, Eq)'); } },
    elm: { label: 'Elm', ext: 'elm', gen(obj, root) { const lines = ['type alias ' + pascal(root) + ' =']; Object.keys(obj).forEach((k, i, a) => { lines.push('    { ' + camel(k) + ' : ' + ({ string: 'String', int: 'Int', float: 'Float', bool: 'Bool', array: 'List Value', null: '()' }[jtype(obj[k])]) + (i < a.length - 1 ? ',' : '')); }); return lines.join('\n    }'); } },
    objc: { label: 'Objective-C', ext: 'h', gen(obj, root) { const lines = ['@interface ' + pascal(root) + ' : NSObject']; Object.keys(obj).forEach(k => { const t = jtype(obj[k]); lines.push('@property (nonatomic, strong) ' + ({ string: 'NSString *', int: 'NSNumber *', float: 'NSNumber *', bool: 'NSNumber *', array: 'NSArray *', null: 'id' }[t]) + camel(k) + ';'); }); return lines.join('\n@end'); } },
    crystal: { label: 'Crystal', ext: 'cr', gen(obj, root) { const lines = ['class ' + pascal(root)]; Object.keys(obj).forEach(k => { lines.push('  property ' + snake(k) + ' : ' + ({ string: 'String', int: 'Int32', float: 'Float64', bool: 'Bool', array: 'Array(JSON::Any)', null: 'Nil' }[jtype(obj[k])])); }); return lines.join('\nend'); } },
    php: { label: 'PHP 数组', ext: 'php', gen(obj) { return '<?php\nreturn ' + phpArray(obj, 0) + ';\n'; } }
  };
  function phpArray(v, indent) {
    const pad = '  '.repeat(indent);
    if (Array.isArray(v)) return '[' + (v.length ? '\n' + v.map(x => pad + '  ' + phpArray(x, indent + 1)).join(',\n') + '\n' + pad : '') + ']';
    if (v && typeof v === 'object') return '[\n' + Object.keys(v).map(k => pad + '  "' + k + '" => ' + phpArray(v[k], indent + 1)).join(',\n') + '\n' + pad + ']';
    return JSON.stringify(v);
  }
  Object.keys(langMap).forEach(key => {
    const L = langMap[key];
    add('cg-json2-' + key, 'JSON 转 ' + L.label, 'JSON工具', '把 JSON 对象生成为 ' + L.label + ' 数据类 / 结构体源码', '{ }', input => L.gen(parseObj(input), 'Root'));
  });

  add('cg-json-schema', 'JSON 转 JSON Schema', 'JSON工具', '根据样例推导字段类型，生成 draft-07 Schema', 'SCH', input => {
    const v = parseObj(input);
    function schema(x) {
      if (Array.isArray(x)) return { type: 'array', items: x.length ? schema(x[0]) : {} };
      if (x && typeof x === 'object') return { type: 'object', properties: Object.keys(x).reduce((a, k) => (a[k] = schema(x[k]), a), {}) };
      return { type: x === null ? 'null' : jtype(x) };
    }
    return JSON.stringify(Object.assign({ $schema: 'http://json-schema.org/draft-07/schema#', title: 'Generated' }, schema(v)), null, 2);
  });
  add('cg-json-toon', 'JSON TOON 转换', 'JSON工具', '把对象数组压成紧凑的 TOON 表格文本', 'TOON', input => {
    const v = T.parseJSON(input); if (!v.ok) throw new Error(v.error);
    if (!Array.isArray(v.value) || !v.value.length || typeof v.value[0] !== 'object') throw new Error('请输入对象数组');
    const keys = Object.keys(v.value[0]);
    return keys.join('\n  ').replace(/^/, keys[0] + '[' + v.value.length + ']{' + keys.join(',') + '}:\n') + '\n' + v.value.map(o => keys.map(k => o[k] === undefined ? '' : String(o[k])).join(',')).join('\n');
  });
  add('cg-json-get', 'JSON ↔ GET 参数互转', 'JSON工具', 'JSON 对象与 a=1&b=2 查询串互相转换', '?&', (input, ctx) => {
    const mode = ctx.opts.mode;
    if (mode === 'to get') { const v = parseObj(input); return Object.keys(v).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(typeof v[k] === 'object' ? JSON.stringify(v[k]) : v[k])).join('&'); }
    const out = {}; String(input).replace(/^\?/, '').split('&').filter(Boolean).forEach(p => { const i = p.indexOf('='); const k = decodeURIComponent(i < 0 ? p : p.slice(0, i)); const val = i < 0 ? '' : decodeURIComponent(p.slice(i + 1)); out[k] = val; });
    return JSON.stringify(out, null, 2);
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'to get', choices: [['to get', 'JSON → GET'], ['to json', 'GET → JSON']] }]);
  add('cg-json-clear', 'JSON 清理工具', 'JSON工具', '去掉注释、尾逗号、单引号键等常见问题后再格式化', 'CLR', input => {
    let s = String(input).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1').replace(/,\s*([}\]])/g, '$1').replace(/([{,]\s*)'([^']+)'\s*:/g, '$1"$2":');
    const r = T.parseJSON(s); if (!r.ok) throw new Error(r.error);
    return JSON.stringify(r.value, null, 2);
  });
  add('cg-json-sql', 'JSON 转 SQL', 'JSON工具', '按对象字段推断类型并生成建表与 INSERT 语句', 'SQL', input => {
    const v = parseObj(input), table = 'table_name';
    const cols = Object.keys(v).map(k => { const t = jtype(v[k]); return '  `' + k + '` ' + ({ string: 'VARCHAR(255)', int: 'BIGINT', float: 'DECIMAL(18,4)', bool: 'TINYINT(1)', array: 'TEXT', null: 'VARCHAR(255)' }[t]); });
    const ins = 'INSERT INTO `' + table + '` (' + Object.keys(v).map(k => '`' + k + '`').join(', ') + ') VALUES (' + Object.keys(v).map(k => v[k] === null ? 'NULL' : typeof v[k] === 'number' ? v[k] : "'" + String(v[k]).replace(/'/g, "''") + "'").join(', ') + ');';
    return 'CREATE TABLE `' + table + '` (\n' + cols.join(',\n') + '\n);\n\n' + ins;
  });

  /* curl 解析 */
  function parseCurl(s) {
    const txt = String(s).replace(/\\\n/g, ' ').trim();
    if (!/^curl\b/i.test(txt)) throw new Error('请输入 curl 命令');
    const out = { method: 'GET', url: '', headers: {}, body: '' };
    const re = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\S+)/g; let m; const args = [];
    while ((m = re.exec(txt))) args.push(m[1].replace(/^["']|["']$/g, ''));
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === '-X' || a === '--request') out.method = (args[++i] || 'GET').toUpperCase();
      else if (a === '-H' || a === '--header') { const h = args[++i] || ''; const p = h.indexOf(':'); if (p > 0) out.headers[h.slice(0, p).trim()] = h.slice(p + 1).trim(); }
      else if (a === '-d' || a === '--data' || a === '--data-raw') { out.body = args[++i] || ''; if (out.method === 'GET') out.method = 'POST'; }
      else if (a === '-u' || a === '--user') out.headers.Authorization = 'Basic ' + T.base64Encode(args[++i] || '');
      else if (/^https?:\/\//i.test(a)) out.url = a;
    }
    if (!out.url) throw new Error('未找到 URL');
    return out;
  }
  const curlLangs = {
    python(r) { return 'import requests\n\nheaders = ' + pyObj(r.headers) + '\nr = requests.' + r.method.toLowerCase() + '(' + JSON.stringify(r.url) + ', headers=headers' + (r.body ? ', data=' + JSON.stringify(r.body) : '') + ')\nprint(r.status_code, r.text)'; },
    php(r) { return '<?php\n$ch = curl_init(' + JSON.stringify(r.url) + ');\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ' + JSON.stringify(r.method) + ');\ncurl_setopt($ch, CURLOPT_HTTPHEADER, ' + phpArray(Object.keys(r.headers).map(k => k + ': ' + r.headers[k]), 0) + ');\n' + (r.body ? 'curl_setopt($ch, CURLOPT_POSTFIELDS, ' + JSON.stringify(r.body) + ');\n' : '') + 'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\necho curl_exec($ch);'; },
    java(r) { return 'HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(' + JSON.stringify(r.url) + '))\n    .method(' + JSON.stringify(r.method) + ', BodyPublishers.ofString(' + JSON.stringify(r.body) + '));\n' + Object.keys(r.headers).map(k => 'b.header(' + JSON.stringify(k) + ', ' + JSON.stringify(r.headers[k]) + ');').join('\n') + '\nHttpClient.newHttpClient().send(b.build(), BodyHandlers.ofString());'; },
    nodejs(r) { return 'await fetch(' + JSON.stringify(r.url) + ', {\n  method: ' + JSON.stringify(r.method) + ',\n  headers: ' + JSON.stringify(r.headers, null, 2).replace(/\n/g, '\n  ') + (r.body ? ',\n  body: ' + JSON.stringify(r.body) : '') + '\n});'; },
    javascript(r) { return 'fetch(' + JSON.stringify(r.url) + ', {\n  method: ' + JSON.stringify(r.method) + ',\n  headers: ' + JSON.stringify(r.headers, null, 2) + (r.body ? ',\n  body: ' + JSON.stringify(r.body) : '') + '\n}).then(r => r.text()).then(console.log);'; },
    golang(r) { return 'req, _ := http.NewRequest(' + JSON.stringify(r.method) + ', ' + JSON.stringify(r.url) + ', strings.NewReader(' + JSON.stringify(r.body) + '))\n' + Object.keys(r.headers).map(k => 'req.Header.Set(' + JSON.stringify(k) + ', ' + JSON.stringify(r.headers[k]) + ')').join('\n') + '\nresp, _ := http.DefaultClient.Do(req)'; },
    feapder(r) { return 'import feapder\n\nrequest = feapder.Request(' + JSON.stringify(r.url) + ', method=' + JSON.stringify(r.method.toLowerCase()) + ', headers=' + pyObj(r.headers) + (r.body ? ', data=' + JSON.stringify(r.body) : '') + ')\nprint(request)'; }
  };
  Object.keys(curlLangs).forEach(k => {
    add('cg-curl2-' + k, 'curl 转 ' + ({ python: 'Python', php: 'PHP', java: 'Java', nodejs: 'Node.js', javascript: 'JavaScript', golang: 'Go', feapder: 'Feapder' }[k]), '转换', '把 curl 命令解析并生成对应语言的请求代码', '↪', input => curlLangs[k](parseCurl(input)));
  });
  add('cg-curl2all', 'curl 转多语言代码', '转换', '一次生成 Python / JS / PHP / Go 四种请求写法', '↪', input => { const r = parseCurl(input); return Object.keys(curlLangs).map(k => '/* ===== ' + k + ' ===== */\n' + curlLangs[k](r)).join('\n\n'); });
  add('cg-curl-parse', 'curl 命令解析', '转换', '拆出 method / url / headers / body 结构化信息', '⌕', input => JSON.stringify(parseCurl(input), null, 2));

  /* 跳转代码生成 */
  const redirectLangs = {
    apache: (u, code) => 'Redirect ' + code + ' ' + u + '\n\n# 或 RewriteRule\nRewriteEngine On\nRewriteRule ^old-path$ ' + u + ' [R=' + code + ',L]',
    php: (u) => '<?php\nheader("Location: ' + u + '", true, 302);\nexit;\n',
    java: (u) => 'response.setStatus(302);\nresponse.setHeader("Location", "' + u + '");',
    javascript: (u) => 'window.location.href = "' + u + '";\n// 或\nlocation.replace("' + u + '");',
    aspx: (u) => 'Response.Redirect("' + u + '", false);',
    perl: (u) => 'print "Location: ' + u + '\\n\\n";',
    asp: (u) => 'Response.Redirect("' + u + '")',
    python: (u) => 'from flask import redirect\nreturn redirect("' + u + '", code=302)',
    nginx: (u) => 'return 302 ' + u + ';',
    html: (u) => '<meta http-equiv="refresh" content="0;url=' + u + '">'
  };
  Object.keys(redirectLangs).forEach(k => {
    add('cg-redirect-' + k, ({ apache: 'Apache', php: 'PHP', java: 'Java', javascript: 'JavaScript', aspx: 'ASPX', perl: 'Perl', asp: 'ASP', python: 'Python', nginx: 'Nginx', html: 'HTML' }[k]) + ' 跳转代码生成', '转换', '输入目标 URL，生成 ' + k + ' 的 302 跳转代码', '↗', (input, ctx) => redirectLangs[k](String(input).trim() || 'https://example.com', ctx.opts.code || '302'), [{ key: 'code', label: '状态码', type: 'select', value: '302', choices: [['301', '301 永久'], ['302', '302 临时'], ['307', '307 临时保留方法']] }]);
  });

  /* HTML 转语言 */
  const htmlLangs = {
    asp: s => '<%\nResponse.Write("' + s.replace(/"/g, '""') + '")\n%>',
    perl: s => 'print q{' + s + '};',
    vbnet: s => 'Response.Write("' + s.replace(/"/g, '""') + '")',
    jsp: s => '<%\nout.println("' + s.replace(/"/g, '\\"') + '");\n%>',
    js: s => 'document.write(' + JSON.stringify(s) + ');'
  };
  Object.keys(htmlLangs).forEach(k => add('cg-html2-' + k, 'HTML 转 ' + k.toUpperCase(), '转换', '把 HTML 片段包成对应语言的输出语句', '<>', input => htmlLangs[k](String(input))));

  /* 代码压缩 / 格式化 */
  function protectStrings(s, fn) {
    const parts = []; let out = '', i = 0;
    while (i < s.length) {
      const q = s[i];
      if (q === '"' || q === "'" || q === '`') {
        let j = i + 1;
        while (j < s.length) { if (s[j] === '\\') { j += 2; continue; } if (s[j] === q) { j++; break; } j++; }
        out += '\u0000' + parts.length + '\u0000'; parts.push(s.slice(i, j)); i = j;
      } else { out += s[i]; i++; }
    }
    return fn(out).replace(/\u0000(\d+)\u0000/g, (_, n) => parts[Number(n)]);
  }
  function beautifyCode(s, opts) {
    const step = opts.indent === 'tab' ? '\t' : '  ';
    let out = protectStrings(s, t => t.replace(/\s*([{};])\s*/g, '$1\n').replace(/\n+/g, '\n'));
    let level = 0; const lines = [];
    out.split('\n').forEach(l => {
      l = l.trim(); if (!l) return;
      if (/^[}\])]/.test(l)) level = Math.max(0, level - 1);
      lines.push(step.repeat(level) + l);
      if (/[{\[(]$/.test(l)) level++;
    });
    return lines.join('\n');
  }
  function minifyCode(s, opts) {
    return protectStrings(s, t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1').replace(/\s+/g, opts.nl === '1' ? '\n' : ' ').replace(/\s*([{};:,=<>+\-*\/])\s*/g, '$1')).trim();
  }
  const fmtTargets = {
    jshtml: 'JS / HTML', css: 'CSS', xml: 'XML', sql: 'SQL', python: 'Python', vbs: 'VBScript', ruby: 'Ruby', perl: 'Perl', csharp: 'C#', java: 'Java', php: 'PHP', c: 'C'
  };
  Object.keys(fmtTargets).forEach(k => {
    add('cg-fmt-' + k, fmtTargets[k] + ' 压缩 / 格式化', '格式化', '本地对 ' + fmtTargets[k] + ' 做缩进美化或去空白压缩', '≡', (input, ctx) => ctx.opts.mode === 'min' ? minifyCode(input, ctx.opts) : beautifyCode(input, ctx.opts), [
      { key: 'mode', label: '模式', type: 'select', value: 'pretty', choices: [['pretty', '格式化'], ['min', '压缩']] },
      { key: 'indent', label: '缩进', type: 'select', value: '2空格', choices: [['2空格', '2 空格'], ['tab', 'Tab']] }
    ]);
  });
  function pyObj(o) {
    if (Array.isArray(o)) return '[' + o.map(pyObj).join(', ') + ']';
    if (o && typeof o === 'object') return '{' + Object.keys(o).map(k => JSON.stringify(k) + ': ' + pyObj(o[k])).join(', ') + '}';
    return JSON.stringify(o);
  }
  add('cg-cookie-format', 'Cookie 格式化', '格式化', '把浏览器 Cookie 串拆成逐行键值对并生成代码', 'CK', input => {
    const out = {}; String(input).split(';').filter(Boolean).forEach(p => { const i = p.indexOf('='); const k = p.slice(0, i < 0 ? p.length : i).trim(); out[k] = i < 0 ? '' : p.slice(i + 1).trim(); });
    return Object.keys(out).map(k => k + ' = ' + out[k]).join('\n') + '\n\nJS 对象：\n' + JSON.stringify(out, null, 2);
  });
  add('cg-header-format', 'Header 格式化', '格式化', '把请求头文本整理成表格与字典', 'HD', input => {
    const out = {}; T.splitLines(input).forEach(l => { const i = l.indexOf(':'); if (i > 0) out[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
    return Object.keys(out).map(k => k.padEnd(24) + out[k]).join('\n');
  });
  add('cg-urlget-format', 'URL GET 参数格式化', '格式化', '解析查询串，逐行列出解码后的参数', '?=', input => {
    const u = String(input).trim(); const q = u.indexOf('?') >= 0 ? u.slice(u.indexOf('?') + 1) : u;
    return q.split('&').filter(Boolean).map(p => { const i = p.indexOf('='); return decodeURIComponent(i < 0 ? p : p.slice(0, i)) + ' = ' + (i < 0 ? '' : decodeURIComponent(p.slice(i + 1))); }).join('\n');
  });
  add('cg-varname', '变量命名转换', '格式化', '在驼峰 / 下划线 / 短横线 / 常量 / 帕斯卡之间互转', 'n⚙n', (input, ctx) => {
    const words = String(input).trim().split(/[\s_\-]+|(?<=[a-z0-9])(?=[A-Z])/).filter(Boolean);
    const mode = ctx.opts.mode;
    if (mode === 'camel') return words.map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join('');
    if (mode === 'pascal') return words.map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
    if (mode === 'const') return words.map(w => w.toUpperCase()).join('_');
    if (mode === 'kebab') return words.map(w => w.toLowerCase()).join('-');
    return words.map(w => w.toLowerCase()).join('_');
  }, [{ key: 'mode', label: '目标风格', type: 'select', value: 'camel', choices: [['camel', '小驼峰'], ['pascal', '大驼峰'], ['snake', '下划线'], ['kebab', '短横线'], ['const', '全大写常量']] }]);
  add('cg-string-join', '字符串拼接（多语言）', '转换', '把多行文本拼成各语言的字符串连接表达式', '+', (input, ctx) => {
    const arr = T.splitLines(input).filter(Boolean);
    if (ctx.opts.lang === 'js') return arr.map(x => JSON.stringify(x)).join(' + ');
    if (ctx.opts.lang === 'py') return "'".concat(arr.map(x => x.replace(/'/g, "\\'")).join("' + '"), "'");
    if (ctx.opts.lang === 'java') return arr.map(x => JSON.stringify(x)).join(' + ');
    return arr.map(x => JSON.stringify(x)).join(' & ');
  }, [{ key: 'lang', label: '语言', type: 'select', value: 'js', choices: [['js', 'JavaScript'], ['py', 'Python'], ['java', 'Java'], ['vb', 'VB']] }]);

  /* SQL 相关 */
  function sqlFields(s) {
    const m = /CREATE\s+TABLE[^（(][(]([\s\S]*?)[)]/i.exec(s);
    const body = m ? m[1] : s;
    return T.splitLines(body).map(l => l.replace(/^\s*[`\["]?(\w+)[`\]"]?\s+([\w()]+).*$/, '$1|$2')).filter(x => x.includes('|')).map(x => { const p = x.split('|'); return { name: p[0], type: p[1] }; });
  }
  add('cg-sql2json', 'SQL 转 JSON', '转换', '从建表语句提取字段并生成样例 JSON', 'SQL', input => {
    const f = sqlFields(input); if (!f.length) throw new Error('未识别到字段');
    const o = {}; f.forEach(x => { o[x.name] = /int|float|decimal|double|number/i.test(x.type) ? 0 : /bool|bit/i.test(x.type) ? false : ''; });
    return JSON.stringify(o, null, 2);
  });
  add('cg-sql2form', 'SQL 转表单', '转换', '根据建表字段生成 HTML 表单', 'SQL', input => {
    const f = sqlFields(input);
    return '<form>\n' + f.map(x => '  <label>' + x.name + '</label>\n  <input name="' + x.name + '" type="' + (/int|float|decimal|double|number/i.test(x.type) ? 'number' : /date|time/i.test(x.type) ? 'date' : 'text') + '">').join('\n') + '\n</form>';
  });
  add('cg-sql2yii', 'SQL 转 Yii Model', '转换', '生成 Yii2 rules 片段', 'SQL', input => {
    const f = sqlFields(input);
    return 'public function rules() {\n    return [\n' + f.map(x => "        ['" + x.name + "', 'safe'],").join('\n') + '\n    ];\n}';
  });
  add('cg-sql2pojo', 'SQL 转 Java 实体类', '转换', '由建表字段生成 Java POJO', 'SQL', input => {
    const f = sqlFields(input);
    return 'public class Entity {\n' + f.map(x => '    private ' + (/int|bigint/i.test(x.type) ? 'Long' : /float|double|decimal/i.test(x.type) ? 'BigDecimal' : /date|time/i.test(x.type) ? 'Date' : 'String') + ' ' + camel(x.name) + ';').join('\n') + '\n}';
  });
  add('cg-sqlview', 'SQL 字段视图', '转换', '把 INSERT 语句的字段与值拆成对照表', 'SQL', input => {
    const m = /INSERT\s+INTO\s+(\w+)\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/i.exec(String(input));
    if (!m) throw new Error('请输入 INSERT 语句');
    const keys = m[2].split(',').map(x => x.trim()), vals = m[3].split(',').map(x => x.trim());
    return '表：' + m[1] + '\n\n' + keys.map((k, i) => k.padEnd(24) + (vals[i] || '')).join('\n');
  });
  add('cg-sql-quotes', 'SQL 引号追加 / 去除', '转换', '给字段列表批量加或去掉双引号', '" "', (input, ctx) => {
    const arr = T.splitLines(input).filter(Boolean).map(x => x.trim().replace(/^["']|["']$/g, ''));
    return arr.map(x => ctx.opts.mode === 'add' ? '"' + x + '"' : x).join(ctx.opts.sep || ',\n');
  }, [{ key: 'mode', label: '操作', type: 'select', value: 'add', choices: [['add', '加引号'], ['remove', '去引号']] }, { key: 'sep', label: '分隔符', type: 'select', value: ',\n', choices: [[',\n', '逗号换行'], [',', '逗号'], ['\n', '换行']] }]);

  /* 其他结构转换 */
  add('cg-properties2yaml', 'Properties 转 YAML', '转换', '把 key=value 配置转成 YAML', 'P→Y', input => T.splitLines(input).filter(l => l.trim() && !l.trim().startsWith('#')).map(l => { const i = l.indexOf('=') >= 0 ? l.indexOf('=') : l.indexOf(':'); if (i < 0) return '# ' + l; return l.slice(0, i).trim().replace(/\./g, ':') + ': ' + l.slice(i + 1).trim(); }).join('\n'));
  add('cg-html2md', 'HTML 转 Markdown', '转换', '把常见 HTML 标签转成 Markdown 语法', 'H→M', input => String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n').replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n').replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**').replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*').replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"[^>]*>/gi, '![$2]($1)').replace(/<img[^>]+src="([^"]+)"[^>]*>/gi, '![]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim());
  add('cg-ubb2html', 'UBB ↔ HTML 互转', '转换', '常见 UBB 标签与 HTML 标签双向转换', 'UBB', (input, ctx) => {
    if (ctx.opts.mode === 'to html') return String(input).replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>').replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>').replace(/\[url\]([\s\S]*?)\[\/url\]/gi, '<a href="$1">$1</a>').replace(/\[img\]([\s\S]*?)\[\/img\]/gi, '<img src="$1">');
    return String(input).replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '[b]$1[/b]').replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '[i]$1[/i]').replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[url=$1]$2[/url]').replace(/<img[^>]+src="([^"]+)"[^>]*>/gi, '[img]$1[/img]');
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'to html', choices: [['to html', 'UBB → HTML'], ['to ubb', 'HTML → UBB']] }]);
  add('cg-email2ascii', 'Email 地址转 ASCII 码', '转换', '把邮箱逐字符转成实体编码，降低被抓取的概率', '@', input => Array.from(String(input).trim()).map(c => '&#' + c.codePointAt(0) + ';').join(''));
  add('cg-cookies2js', 'Cookie 串转 JavaScript', '转换', '生成可直接粘贴的 document.cookie 设置语句', 'CK', input => String(input).split(';').filter(Boolean).map(p => 'document.cookie = ' + JSON.stringify(p.trim()) + ';').join('\n'));
  add('cg-json2matrix', 'JSON ↔ 矩阵互转', '转换', '二维数组与 JSON 数组互相转换', '[][]', input => {
    const s = String(input).trim();
    if (s.startsWith('[')) return JSON.stringify(JSON.parse(s));
    return '[\n' + T.splitLines(s).filter(Boolean).map(l => '  [' + l.split(/[\s,]+/).map(x => isNaN(Number(x)) ? JSON.stringify(x) : x).join(', ') + ']').join(',\n') + '\n]';
  });
  add('cg-json2postman', 'JSON 转 Postman 集合', '转换', '把 JSON 请求描述转成 Postman Collection v2.1', 'PM', input => {
    const r = parseObj(input);
    return JSON.stringify({ info: { name: r.name || 'Imported', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [{ name: r.name || 'Request', request: { method: r.method || 'GET', header: Object.keys(r.headers || {}).map(k => ({ key: k, value: r.headers[k] })), url: r.url || '' } }] }, null, 2);
  });
  add('cg-url2postman', 'URL 转 Postman', '转换', '由 URL 生成单请求 Postman 集合', 'PM', input => {
    const u = String(input).trim();
    return JSON.stringify({ info: { name: 'URL Import', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [{ name: u, request: { method: 'GET', url: u } }] }, null, 2);
  });
  add('cg-sql2postman', 'SQL 转 Postman', '转换', '从 INSERT 语句生成 Postman 请求样例', 'PM', input => {
    const m = /INSERT\s+INTO\s+(\w+)/i.exec(String(input));
    return JSON.stringify({ info: { name: 'SQL Import', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: [{ name: m ? 'POST /' + m[1] : 'SQL Request', request: { method: 'POST', url: 'https://api.example.com/' + (m ? m[1] : 'table'), body: { mode: 'raw', raw: String(input) } } }] }, null, 2);
  });
  add('cg-phpserialize', 'PHP 序列化 / 反序列化', '转换', '纯本地实现 PHP serialize 与 unserialize 的常见类型', 'PHP', (input, ctx) => {
    if (ctx.opts.mode === 'ser') {
      const v = parseObj(input);
      function ser(x) {
        if (Array.isArray(x)) return 'a:' + x.length + ':{' + x.map((e, i) => 'i:' + i + ';' + ser(e)).join('') + '}';
        if (x && typeof x === 'object') return 'O:8:"stdClass":' + Object.keys(x).length + ':{' + Object.keys(x).map(k => 's:' + T.utf8Bytes(k).length + ':"' + k + '";' + ser(x[k])).join('') + '}';
        if (typeof x === 'number') return Number.isInteger(x) ? 'i:' + x + ';' : 'd:' + x + ';';
        if (typeof x === 'boolean') return 'b:' + (x ? 1 : 0) + ';';
        if (x === null) return 'N;';
        return 's:' + T.utf8Bytes(String(x)).length + ':"' + x + '";';
      }
      return ser(v);
    }
    let pos = 0; const s = String(input).trim();
    function un() {
      const t = s[pos];
      if (t === 'N') { pos += 2; return null; }
      if (t === 'i') { const m = /^i:(-?\d+);/.exec(s.slice(pos)); pos += m[0].length; return parseInt(m[1]); }
      if (t === 'd') { const m = /^d:([^;]+);/.exec(s.slice(pos)); pos += m[0].length; return parseFloat(m[1]); }
      if (t === 'b') { const m = /^b:(\d);/.exec(s.slice(pos)); pos += m[0].length; return m[1] === '1'; }
      if (t === 's') { const m = /^s:(\d+):"/.exec(s.slice(pos)); pos += m[0].length; const len = parseInt(m[1]); const v = s.slice(pos, pos + len); pos += len + 2; return v; }
      if (t === 'a') { const m = /^a:(\d+):\{/.exec(s.slice(pos)); pos += m[0].length; const out = []; for (let i = 0; i < parseInt(m[1]); i++) { un(); out.push(un()); } pos++; return out; }
      if (t === 'O') { pos = s.indexOf(':{', pos) + 2; const out = {}; const n = parseInt(/:(\d+):\{$/.exec(s.slice(0, pos))[1]); for (let i = 0; i < n; i++) { const k = un(); out[k] = un(); } pos++; return out; }
      throw new Error('不支持的类型：' + t);
    }
    return JSON.stringify(un(), null, 2);
  }, [{ key: 'mode', label: '方向', type: 'select', value: 'ser', choices: [['ser', 'JSON → 序列化'], ['unser', '序列化 → JSON']] }]);
  add('cg-phpsession', 'PHP Session 数据解析', '转换', '把 session 文件内容解析为 JSON', 'SES', input => {
    const out = {}; String(input).split(/(?=[\w|]+\|)/).forEach(part => { const i = part.indexOf('|'); if (i < 0) return; const key = part.slice(0, i); const rest = part.slice(i + 1); const m = /^[aObdis]:\d+:"?/.exec(rest); out[key] = m ? rest.slice(m[0].length).replace(/";?$/, '') : rest; });
    return JSON.stringify(out, null, 2);
  });
  add('cg-ueditor2md', 'UEditor 内容转 Markdown', '转换', '清理富文本样式并转成简洁 Markdown', 'MD', input => T.byId['cg-html2md'].run(input));
  add('cg-str2img', '字符串生成线条字', '转换', '用 SVG 路径风格把文字转成矢量源码', 'Aa', (input, ctx) => {
    const text = String(input || 'HELLO').slice(0, 40);
    const size = Number(ctx.opts.size) || 64;
    const lines = [];
    Array.from(text).forEach((c, i) => {
      const x = 10 + i * (size * 0.7);
      lines.push('<text x="' + x + '" y="' + (size + 4) + '" font-family="monospace" font-size="' + size + '" fill="none" stroke="currentColor" stroke-width="1">' + T.escapeHtml(c) + '</text>');
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + (10 + text.length * size * 0.7) + '" height="' + (size + 16) + '">\n' + lines.join('\n') + '\n</svg>';
  }, [{ key: 'size', label: '字号', type: 'number', value: 64 }]);
  add('cg-gif2frame', 'GIF 拆帧说明', '转换', '给出本地拆帧方法与浏览器实现方式说明', 'GIF', () => '在浏览器里可用 createImageBitmap + OffscreenCanvas 逐帧绘制。\n\n本离线站提供「GIF 转 PNG 序列」交互工具；如果动图来自本地文件，可直接上传后在图片处理分类中拆分。\n\n提示：GIF 解码依赖浏览器能力，Chrome / Edge / Firefox 均支持。');
})(window.TB);
