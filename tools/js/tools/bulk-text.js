/* 批量补齐 · 文字处理剩余项（纯本地） */
(function (T) {
  function add(id, name, desc, icon, run, options) { T.register({ id, name, cat: '文字处理', desc, icon, run, options }); }
  const lines = s => T.splitLines(s);
  const nums = s => lines(s).map(x => x.trim()).filter(x => x !== '').map(Number).filter(x => !isNaN(x));

  add('t-idcard-birthday', '身份证批量提取生日', '从多行身份证号中提取出生日期与性别', 'ID', input => {
    const out = lines(input).map(x => x.trim()).filter(Boolean).map(id => {
      const m = /^(\d{6})(\d{4})(\d{2})(\d{2})\d{2}(\d)([\dXx])$/.exec(id);
      if (!m) return id + '  -> 格式不正确';
      return id + '  ->  ' + m[2] + '-' + m[3] + '-' + m[4] + '  ' + (Number(m[5]) % 2 ? '男' : '女') + '  ' + m[1] + ' 户籍地码';
    });
    return out.join('\n') || '未识别到身份证号';
  });
  add('t-idcard-check-batch', '身份证批量校验', '校验多位身份证的校验码与格式', '✓', input => {
    const W = [7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2], C = '10X98765432';
    return lines(input).map(x => x.trim()).filter(Boolean).map(id => {
      if (!/^\d{17}[\dXx]$/.test(id)) return id + '  ✗ 格式错误';
      let sum = 0; for (let i = 0; i < 17; i++) sum += Number(id[i]) * W[i];
      return id + '  ' + (C[sum % 11] === id[17].toUpperCase() ? '✓ 校验通过' : '✗ 校验码应为 ' + C[sum % 11]);
    }).join('\n') || '未识别到身份证号';
  });
  add('t-text-clear', '中英文数字清除', '按类型批量清除中文、英文、数字或符号', '⌫', (input, ctx) => {
    let s = String(input); const m = ctx.opts.mode;
    if (m === 'cn') s = s.replace(/[\u4e00-\u9fa5]/g, '');
    if (m === 'en') s = s.replace(/[A-Za-z]/g, '');
    if (m === 'num') s = s.replace(/\d/g, '');
    if (m === 'symbol') s = s.replace(/[^\u4e00-\u9fa5A-Za-z0-9\s]/g, '');
    return s;
  }, [{ key: 'mode', label: '清除对象', type: 'select', value: 'cn', choices: [['cn', '清除中文'], ['en', '清除英文'], ['num', '清除数字'], ['symbol', '清除符号']] }]);
  add('t-text-ul', '文本序号添加 / 移除', '给每行加序号，或去掉行首序号', '1.', (input, ctx) => {
    const arr = lines(input).filter((x, i, a) => !(i === a.length - 1 && x === ''));
    if (ctx.opts.mode === 'remove') return arr.map(x => x.replace(/^\s*[\d一二三四五六七八九十]+[.、)）:：]\s*/, '')).join('\n');
    return arr.map((x, i) => (i + 1) + '. ' + x).join('\n');
  }, [{ key: 'mode', label: '操作', type: 'select', value: 'add', choices: [['add', '添加序号'], ['remove', '移除序号']] }]);
  add('t-text-substr', '文本按列截取', '按起止列号截取每一行', '││', (input, ctx) => {
    const start = Math.max(1, Number(ctx.opts.start) || 1), end = Number(ctx.opts.end) || 9999;
    return lines(input).map(l => l.slice(start - 1, end)).join('\n');
  }, [{ key: 'start', label: '起始列', type: 'number', value: 1 }, { key: 'end', label: '结束列', type: 'number', value: 20 }]);
  add('t-text-len-filter', '文本长度过滤', '只保留长度在指定区间内的行', '↔', (input, ctx) => {
    const min = Number(ctx.opts.min) || 0, max = Number(ctx.opts.max) || 9999;
    const arr = lines(input).filter(l => l.length >= min && l.length <= max);
    return arr.join('\n') + '\n\n保留 ' + arr.length + ' 行';
  }, [{ key: 'min', label: '最小长度', type: 'number', value: 1 }, { key: 'max', label: '最大长度', type: 'number', value: 50 }]);
  add('t-str-count', '字符串出现次数统计', '统计指定子串在文本中出现的次数与位置', '#', (input, ctx) => {
    const key = ctx.opts.word || ''; if (!key) throw new Error('请在选项里填写要统计的字符串');
    const s = String(input), pos = []; let i = 0;
    while ((i = s.indexOf(key, i)) >= 0) { pos.push(i); i += key.length; }
    return '关键词：' + key + '\n出现次数：' + pos.length + '\n位置：' + (pos.slice(0, 100).join(', ') || '无');
  }, [{ key: 'word', label: '要统计的字符串', type: 'text', value: '的' }]);
  add('t-text-sum', '数值列表求和', '逐行数字求和、平均、最大最小', 'Σ', input => {
    const a = nums(input); if (!a.length) throw new Error('未找到数字');
    const sum = a.reduce((x, y) => x + y, 0);
    return '数量：' + a.length + '\n求和：' + sum + '\n平均：' + (sum / a.length).toFixed(4) + '\n最大：' + Math.max(...a) + '\n最小：' + Math.min(...a);
  });
  add('t-ascii-art', 'ASCII 艺术字', '用字符拼出横幅风格标题', 'Aa', (input, ctx) => {
    const CH = {
      'A':[' .###. ','##   ##','#######','##   ##','##   ##'],'B':['######.','##   ##','######.','##   ##','######.'],'C':[' .#####','##     ','##     ','##     ',' .#####'],
      'D':['######.','##   ##','##   ##','##   ##','######.'],'E':['#######','##     ','#####  ','##     ','#######'],'F':['#######','##     ','#####  ','##     ','##     '],
      'G':[' .#####','##     ','##  ###','##   ##',' .#####'],'H':['##   ##','##   ##','#######','##   ##','##   ##'],'I':['#######','  ###  ','  ###  ','  ###  ','#######'],
      'J':['  #####','    ###','    ###','##  ###',' .####.'],'K':['##   ##','##  ## ','#####  ','##  ## ','##   ##'],'L':['##     ','##     ','##     ','##     ','#######'],
      'M':['##   ##','### ###','## # ##','##   ##','##   ##'],'N':['##   ##','###  ##','## # ##','##  ###','##   ##'],'O':[' .###. ','##   ##','##   ##','##   ##',' .###. '],
      'P':['######.','##   ##','######.','##     ','##     '],'Q':[' .###. ','##   ##','##   ##','## # ##',' .###.#'],'R':['######.','##   ##','######.','##  ## ','##   ##'],
      'S':[' .#####','##     ',' .####.','     ##','#####. '],'T':['#######','  ###  ','  ###  ','  ###  ','  ###  '],'U':['##   ##','##   ##','##   ##','##   ##',' .###. '],
      'V':['##   ##','##   ##','##   ##',' ## ## ','  ###  '],'W':['##   ##','##   ##','## # ##','### ###','##   ##'],'X':['##   ##',' ## ## ','  ###  ',' ## ## ','##   ##'],
      'Y':['##   ##',' ## ## ','  ###  ','  ###  ','  ###  '],'Z':['#######','    ## ','   ##  ','  ##   ','#######'],'0':[' .###. ','##   ##','##   ##','##   ##',' .###. '],
      '1':['  ###  ',' ####  ','  ###  ','  ###  ','#######'],'2':[' .###. ','##   ##','   ##  ','  ##   ','#######'],'3':['#####. ','     ##','  ###  ','     ##','#####. '],
      '4':['   ##  ','  ###  ',' ## ## ','#######','   ##  '],'5':['#######','##     ','#####. ','     ##','#####. '],'6':[' .#### ','##     ','#####. ','##   ##',' .###. '],
      '7':['#######','     ##','    ## ','   ##  ','  ##   '],'8':[' .###. ','##   ##',' .###. ','##   ##',' .###. '],'9':[' .###. ','##   ##',' .#### ','     ##','####.  '],
      ' ':['       ','       ','       ','       ','       '],'-':['       ','       ','#######','       ','       '],'.':['       ','       ','       ','       ','  ##   '],
      '!':['  ##   ','  ##   ','  ##   ','       ','  ##   '],'?':[' ####. ','##   ##','   ##  ','       ','  ##   ']
    };
    const text = String(input || 'HELLO').toUpperCase().slice(0, 24);
    const rows = [];
    for (let r = 0; r < 5; r++) rows.push(Array.from(text).map(c => (CH[c] || CH['?'])[r]).join(ctx.opts.gap || '  '));
    return rows.join('\n');
  }, [{ key: 'gap', label: '字符间距', type: 'text', value: '  ' }]);
  add('t-colorful-text', '彩色文字特效生成', '生成带渐变动画的 HTML/CSS 文字代码', '🌈', (input, ctx) => {
    const t = String(input || '你好，世界');
    return '<style>\n.rainbow-text { background: linear-gradient(90deg,#ff4d4f,#ffc53d,#52c41a,#13c2c2,#1677ff,#eb2f96,#ff4d4f); background-size: 300% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: rainbow 4s linear infinite; }\n@keyframes rainbow { to { background-position: 300% 0; } }\n</style>\n<span class="rainbow-text">' + T.escapeHtml(t) + '</span>';
  });
  add('t-rand-chinese', '随机汉字字符串', '按数量生成随机汉字', '汉', (input, ctx) => {
    const n = Math.max(1, Math.min(1000, Number(ctx.opts.count) || 20)); let out = '';
    for (let i = 0; i < n; i++) out += String.fromCharCode(0x4e00 + Math.floor(Math.random() * 0x9fa5));
    return out;
  }, [{ key: 'count', label: '生成数量', type: 'number', value: 20 }]);
  add('t-spacing', '内容文字间隔生成', '在字符之间插入分隔符', 'a b c', (input, ctx) => Array.from(String(input)).join(ctx.opts.sep || ' '), [{ key: 'sep', label: '间隔符', type: 'text', value: ' ' }]);
  add('t-guwen', '文字竖向排版', '古文竖排：从右到左逐列输出', '豎', input => {
    const s = String(input).replace(/\n/g, ''), cols = [];
    for (let i = 0; i < s.length; i += 20) cols.push(Array.from(s.slice(i, i + 20)).reverse().join('\n'));
    return cols.reverse().join('\n\n');
  });
  add('t-serial', '序列号生成器', '按前缀、起始值与步长批量生成编号', '#', (input, ctx) => {
    const n = Math.max(1, Math.min(1000, Number(ctx.opts.count) || 20));
    const start = Number(ctx.opts.start) || 1, step = Number(ctx.opts.step) || 1, width = Number(ctx.opts.width) || 4;
    const out = []; for (let i = 0; i < n; i++) out.push((ctx.opts.prefix || '') + String(start + i * step).padStart(width, '0') + (ctx.opts.suffix || ''));
    return out.join('\n');
  }, [{ key: 'prefix', label: '前缀', type: 'text', value: '' }, { key: 'start', label: '起始值', type: 'number', value: 1 }, { key: 'step', label: '步长', type: 'number', value: 1 }, { key: 'width', label: '补零位数', type: 'number', value: 4 }, { key: 'suffix', label: '后缀', type: 'text', value: '' }, { key: 'count', label: '数量', type: 'number', value: 20 }]);
  add('t-compare-numstr', '字符串 / 数字对比', '逐项对比两列数据，找出差异', '⇄', input => {
    const arr = lines(input).map(x => x.trim()).filter(Boolean);
    if (!arr.length) throw new Error('请输入内容，第一行作为 A，第二行作为 B；或用 | 分隔');
    const parts = arr.map(x => x.includes('|') ? x.split('|').map(s => s.trim()) : null);
    let a = [], b = [];
    if (parts.every(p => p && p.length === 2)) { a = parts.map(p => p[0]); b = parts.map(p => p[1]); }
    else {
      const mid = Math.ceil(arr.length / 2); a = arr.slice(0, mid); b = arr.slice(mid);
    }
    const onlyA = a.filter(x => !b.includes(x)), onlyB = b.filter(x => !a.includes(x));
    return 'A 数量：' + a.length + '，B 数量：' + b.length + '\n\n仅 A 有：\n' + (onlyA.join('\n') || '无') + '\n\n仅 B 有：\n' + (onlyB.join('\n') || '无');
  });
  add('t-regex-create', '正则表达式代码生成', '根据匹配需求生成常用正则与示例代码', '/./', (input, ctx) => {
    const map = {
      phone: { re: '^1[3-9]\\d{9}$', name: '手机号' },
      email: { re: '^[\\w.-]+@[\\w.-]+\\.[A-Za-z]{2,}$', name: '邮箱' },
      idcard: { re: '^\\d{17}[\\dXx]$', name: '身份证' },
      date: { re: '^\\d{4}-\\d{2}-\\d{2}$', name: '日期' },
      ip: { re: '^(25[0-5]|2[0-4]\\d|1?\\d?\\d)(\\.(25[0-5]|2[0-4]\\d|1?\\d?\\d)){3}$', name: 'IPv4' },
      url: { re: '^https?://[^\\s]+$', name: 'URL' },
      hex: { re: '^#?[0-9a-fA-F]{6}$', name: '颜色十六进制' },
      chinese: { re: '^[\\u4e00-\\u9fa5]+$', name: '纯中文' }
    };
    const item = map[ctx.opts.type] || map.phone;
    return '用途：' + item.name + '\n正则：' + item.re + '\n\nJavaScript：\nconst re = /' + item.re + '/;\nre.test(' + JSON.stringify(input || '测试') + ');\n\nPython：\nimport re\nre.match(r"' + item.re + '", ' + JSON.stringify(input || '测试') + ')';
  }, [{ key: 'type', label: '匹配类型', type: 'select', value: 'phone', choices: [['phone','手机号'],['email','邮箱'],['idcard','身份证'],['date','日期'],['ip','IPv4'],['url','URL'],['hex','颜色值'],['chinese','纯中文']] }]);
  add('t-word-first', '按首字母排序', '按中文拼音首字母或英文字母排序', 'A→Z', input => {
    const pinyinInitial = c => { const code = c.codePointAt(0); if (code >= 'A'.charCodeAt(0) && code <= 'Z'.charCodeAt(0)) return c; if (code >= 'a'.charCodeAt(0) && code <= 'z'.charCodeAt(0)) return c.toUpperCase(); const bounds = [0x4E02,0x4E68,0x4E84,0x4EBF,0x4F36,0x4FD9,0x505A,0x52A8,0x533A,0x548C,0x562E,0x59D8,0x5B50,0x5E08,0x623F,0x65B9,0x66F4,0x696E,0x705C,0x71BB,0x7247,0x7545,0x7891,0x7AEF,0x7EB2,0x80AF,0x8363,0x84EC,0x8C22,0x8D27,0x90B8,0x91D1,0x9632,0x9A97,0x9CE5,0x9F50]; const letters = 'ABCDEFGHJKLMNOPQRSTWXYZ'; for (let i = bounds.length - 1; i >= 0; i--) if (code >= bounds[i]) return letters[i]; return 'Z'; };
    return lines(input).filter(Boolean).sort((a, b) => pinyinInitial(a[0]).localeCompare(pinyinInitial(b[0])) || a.localeCompare(b, 'zh-CN')).join('\n');
  });
  add('t-stroke-rule', '汉字笔顺规则速查', '笔顺规则与常见字笔画数', '丨', input => {
    const strokes = { '一':1,'乙':1,'二':2,'十':2,'人':2,'八':2,'入':2,'儿':2,'几':2,'力':2,'三':3,'上':3,'下':3,'大':3,'小':3,'山':3,'川':3,'工':3,'土':3,'士':3,'子':3,'女':3,'飞':3,'马':3,'四':5,'五':4,'六':4,'文':4,'火':4,'水':4,'木':4,'日':4,'月':4,'王':4,'中':4,'天':4,'心':4,'手':4,'长':4,'书':4,'北':5,'北':5,'京':8,'你':7,'好':6,'中':4,'国':8,'人':2,'民':5,'灵':7,'云':4,'工':3,'具':8,'箱':15,'管':14,'理':11,'系':7,'统':9 };
    const ch = Array.from(String(input || '灵云工具箱'))[0];
    return '汉字：' + ch + '\n笔画数（常用字表）：' + (strokes[ch] || '暂无，请参考字典') + '\n\n笔顺规则：\n先横后竖：十、干\n先撇后捺：人、八\n从上到下：三、言\n从左到右：川、明\n先外后内：月、问\n先中间后两边：小、水\n先里头后封口：日、回';
  });
  add('t-stroke-count', '汉字笔画统计', '对常用汉字统计总笔画数', '数', input => {
    const S = { '一':1,'乙':1,'二':2,'十':2,'人':2,'八':2,'入':2,'儿':2,'几':2,'力':2,'乃':2,'三':3,'上':3,'下':3,'大':3,'小':3,'山':3,'川':3,'工':3,'土':3,'士':3,'子':3,'女':3,'飞':3,'马':3,'门':3,'也':3,'四':5,'五':4,'六':4,'文':4,'火':4,'水':4,'木':4,'日':4,'月':4,'王':4,'中':4,'天':4,'心':4,'手':4,'长':4,'书':4,'丰':4,'井':4,'开':4,'夫':4,'元':4,'无':4,'云':4,'专':4,'太':4,'犬':4,'尺':4,'屯':4,'比':4,'切':4,'牙':4,'瓦':4,'止':4,'少':4,'贝':4,'见':4,'午':4,'牛':4,'毛':4,'气':4,'升':4,'片':4,'斤':4,'父':4,'分':4,'公':4,'仓':4,'月':4,'氏':4,'欠':4,'风':4,'丹':4,'匀':4,'乌':4,'凤':4,'办':4,'以':4,'引':4,'孔':4,'巴':4,'予':4,'发':5,'击':5,'功':5,'艾':5,'节':5,'平':5,'灭':5,'北':5,'申':5,'电':5,'白':5,'头':5,'禾':5,'矢':5,'石':5,'立':5,'业':5,'台':5,'民':5,'母':5,'幼':5,'召':5,'加':5,'卡':5,'占':5,'只':5,'史':5,'央':5,'兄':5,'叼':5,'叩':5,'叽':5,'叫':5,'叮':5,'可':5,'叵':5,'右':5,'叶':5,'号':5,'叹':5,'生':5,'失':5,'代':5,'仙':5,'们':5,'仪':5,'他':5,'仔':5,'精':14,'灵':7,'工':3,'具':8,'箱':15,'管':14,'理':11,'你':7,'好':6,'国':8,'字':6,'数':13,'处':5,'查':9,'工':3 };
    const arr = Array.from(String(input)); let total = 0; const out = arr.map(c => { const n = S[c] || 0; total += n; return c + '(' + (n || '?') + ')'; });
    return out.join(' ') + '\n总笔画：' + total + (arr.some(c => !S[c]) ? '（? 为字表未收录）' : '');
  });
  add('t-pinyin', '汉字转拼音（常用字）', '内置常用汉字拼音映射，离线转换', 'P', input => {
    const P = { '你':'ni','好':'hao','中':'zhong','国':'guo','人':'ren','民':'min','灵':'ling','云':'yun','工':'gong','具':'ju','箱':'xiang','管':'guan','理':'li','系':'xi','统':'tong','天':'tian','地':'di','日':'ri','月':'yue','星':'xing','水':'shui','火':'huo','木':'mu','金':'jin','土':'tu','风':'feng','雨':'yu','雪':'xue','山':'shan','川':'chuan','大':'da','小':'xiao','上':'shang','下':'xia','左':'zuo','右':'you','前':'qian','后':'hou','一':'yi','二':'er','三':'san','四':'si','五':'wu','六':'liu','七':'qi','八':'ba','九':'jiu','十':'shi','我':'wo','爱':'ai','的':'de','是':'shi','在':'zai','有':'you','和':'he','不':'bu','了':'le','这':'zhe','个':'ge','们':'men','来':'lai','到':'dao','说':'shuo','也':'ye','时':'shi','年':'nian','字':'zi','数':'shu','处':'chu','查':'cha',' Todo':'todo' };
    return Array.from(String(input)).map(c => P[c] ? P[c] : /[\u4e00-\u9fa5]/.test(c) ? '?' : c).join(' ');
  });
  add('t-simple-trad', '简繁体互转（常用字）', '内置常用字映射，离线简繁转换', '繁', (input, ctx) => {
    const S2T = { '们':'們','个':'個','这':'這','来':'來','时':'時','说':'說','国':'國','学':'學','电':'電','书':'書','长':'長','门':'門','问':'問','间':'間','关':'關','发':'發','见':'見','觉':'覺','后':'後','里':'裡','几':'幾','只':'隻','干':'幹','为':'為','与':'與','从':'從','对':'對','开':'開','关':'關','灵':'靈','云':'雲','具':'具','箱':'箱','管':'管','理':'理','系':'繫','统':'統','数':'數','据':'據','处':'處','查':'查','优':'優','华':'華','语':'語','环':'環','极':'極', '应':'應' };
    const T2S = Object.fromEntries(Object.entries(S2T).map(([k, v]) => [v, k]));
    const map = ctx.opts.mode === 's2t' ? S2T : T2S;
    return Array.from(String(input)).map(c => map[c] || c).join('');
  }, [{ key: 'mode', label: '方向', type: 'select', value: 's2t', choices: [['s2t', '简 → 繁'], ['t2s', '繁 → 简']] }]);
  add('t-huoxing', '火星文转换', '生成常见火星文风格文本', '♂', input => {
    const M = { '我':'莪','爱':'嬡','你':'伱','好':'恏','的':'の','是':'媞','不':'吥','了':'孒','在':'洅','有':'湳','谢谢':'謝謝','非常':'縪常','开心':'開惢','悲伤':'悲傷','眼泪':'眼淚','永远':'遠遠' };
    let s = String(input); Object.keys(M).forEach(k => { s = s.split(k).join(M[k]); });
    return s.replace(/[a-zA-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 7439)).replace(/\s/g, ' ');
  });
  add('t-markdown', 'Markdown 简易预览', '把 Markdown 转成 HTML 源码预览（本地）', 'M↓', input => {
    const md = String(input || '# 标题\n\n**粗体** 与 *斜体*\n\n- 列表项');
    let html = md.split('\n').map(l => {
      if (/^### /.test(l)) return '<h3>' + l.slice(4) + '</h3>';
      if (/^## /.test(l)) return '<h2>' + l.slice(3) + '</h2>';
      if (/^# /.test(l)) return '<h1>' + l.slice(2) + '</h1>';
      if (/^- /.test(l)) return '<li>' + l.slice(2) + '</li>';
      if (/^> /.test(l)) return '<blockquote>' + l.slice(2) + '</blockquote>';
      if (/^```/.test(l)) return '<pre><code>';
      return '<p>' + l.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/`(.+?)`/g, '<code>$1</code>') + '</p>';
    }).join('\n');
    return 'HTML 源码：\n\n' + html;
  });
  add('t-xml-content', 'XML 内容提取', '从 XML 中按标签名提取文本，无需网络', '<>', (input, ctx) => {
    const tag = ctx.opts.tag || 'title';
    const re = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'gi');
    const out = []; let m; while ((m = re.exec(String(input)))) out.push(m[1].trim());
    return out.length ? out.join('\n') : '未找到 <' + tag + '> 标签';
  }, [{ key: 'tag', label: '标签名', type: 'text', value: 'title' }]);
  add('t-find-element', 'HTML 元素查找', '按关键词在 HTML 中定位包含文本的元素', '⌕', (input, ctx) => {
    const kw = ctx.opts.keyword || ''; if (!kw) throw new Error('请填写关键词');
    const re = new RegExp('<(\\w+)([^>]*)>([^<]*' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^<]*)</\\1>', 'gi');
    const out = []; let m, guard = 0; while ((m = re.exec(String(input))) && guard++ < 200) out.push('<' + m[1] + m[2] + '> ' + m[3].trim());
    return out.join('\n\n') || '未找到包含「' + kw + '」的元素';
  }, [{ key: 'keyword', label: '查找关键词', type: 'text', value: '标题' }]);
  add('t-diff-text', '文字对比找不同', '逐行对比两段文本的差异', '≠', input => {
    const arr = lines(input); const mid = arr.findIndex((x, i) => i > 0 && /^(===|---|###)$/.test(x.trim()));
    let a, b;
    if (mid > 0) { a = arr.slice(0, mid); b = arr.slice(mid + 1); }
    else { const h = Math.ceil(arr.length / 2); a = arr.slice(0, h); b = arr.slice(h); }
    const out = [];
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const x = a[i] === undefined ? '' : a[i], y = b[i] === undefined ? '' : b[i];
      if (x !== y) out.push('第 ' + (i + 1) + ' 行\n  A: ' + x + '\n  B: ' + y);
    }
    return out.length ? '发现 ' + out.length + ' 处差异：\n\n' + out.join('\n\n') : '两段文本完全相同';
  });
  add('t-json-yaml-mini', '迷你 YAML 解析', '把简单 YAML 转成 JSON（支持缩进与数组）', 'Y', input => {
    const out = {}; const stack = [{ indent: -1, obj: out }];
    lines(input).forEach(raw => {
      if (!raw.trim() || /^\s*#/.test(raw)) return;
      const indent = raw.match(/^\s*/)[0].length; const line = raw.trim();
      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop();
      const parent = stack[stack.length - 1].obj;
      const m = /^-\s+(.*)$/.exec(line);
      if (m) { if (!Array.isArray(parent.__arr)) parent.__arr = []; parent.__arr.push(parseVal(m[1])); return; }
      const i = line.indexOf(':'); if (i < 0) return;
      const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
      if (!v) { const child = {}; parent[k] = child; stack.push({ indent, obj: child }); }
      else parent[k] = parseVal(v);
    });
    function parseVal(v) { if (/^(true|false)$/i.test(v)) return /^true$/i.test(v); if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v); if (/^\[.*\]$/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v.replace(/^["']|["']$/g, ''); }
    function clean(o) { if (o && typeof o === 'object' && !Array.isArray(o)) { if (o.__arr) { const a = o.__arr; delete o.__arr; return a.concat(Object.keys(o).length ? [clean(o)] : []); } Object.keys(o).forEach(k => o[k] = clean(o[k])); } return o; }
    return JSON.stringify(clean(out), null, 2);
  });
  add('t-text-byte', '文本字节数统计', '统计字符数、UTF-8 字节数与占用空间', 'B', input => {
    const s = String(input);
    return '字符数（码点）：' + Array.from(s).length + '\nUTF-16 长度：' + s.length + '\nUTF-8 字节数：' + T.utf8Bytes(s).length + '\n行数：' + lines(s).length + '\n折合 KB：' + (T.utf8Bytes(s).length / 1024).toFixed(3);
  });
})(window.TB);
