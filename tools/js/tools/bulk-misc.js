/* 批量补齐 · 生活与工程计算 / 随机生成（纯本地） */
(function (T) {
  function add(id, name, desc, icon, run, options) { T.register({ id, name, cat: '其他工具', desc, icon, run, options }); }
  const L = a => a.join('\n');
  function nums(s) { return String(s).match(/-?\d+(\.\d+)?/g)?.map(Number) || []; }
  function need(a, n, hint) { if (a.length < n) throw new Error('请输入至少 ' + n + ' 个数字' + (hint ? '：' + hint : '')); }
  function fmt(v, unit) { return (Math.round(v * 10000) / 10000).toLocaleString('zh-CN') + (unit || ''); }

  /* 数字转各国货币大写（14 种） */
  const CN = ['零','壹','贰','叁','肆','伍','陆','柒','捌','玖'];
  const SMALL = ['','拾','佰','仟'];
  function upperInt(n) {
    if (n === 0) return '零';
    const s = String(Math.floor(n)); let out = '';
    for (let i = 0; i < s.length; i++) {
      const d = Number(s[i]), pos = s.length - i - 1;
      if (d === 0) { if (out && !out.endsWith('零')) out += '零'; continue; }
      out += CN[d] + SMALL[pos % 4];
      if (pos % 4 === 0 && pos > 0) out += '万';
    }
    return out.replace(/零+$/, '') || '零';
  }
  const currencies = [
    ['usd','美元','美元','美分'],['eur','欧元','欧元','欧分'],['jpy','日元','日元','钱'],['gbp','英镑','英镑','便士'],
    ['chf','瑞士法郎','瑞士法郎','生丁'],['cad','加元','加元','分'],['aud','澳大利亚元','澳大利亚元','分'],
    ['inr','印度卢比','卢比','派沙'],['krw','韩元','韩元','钱'],['thb','泰铢','泰铢','萨当'],
    ['vnd','越南盾','越南盾',''] ,['rub','俄罗斯卢布','卢布','戈比'],['brl','巴西雷亚尔','雷亚尔','分'],
    ['pkr','巴基斯坦卢比','卢比','派沙'],['try','土耳其里拉','里拉','库鲁']
  ];
  currencies.forEach(([code, name, main, sub]) => {
    add('m-currency-' + code, '数字转' + name + '大写', '把金额转成' + name + '大写格式', '¥', input => {
      const n = Number(String(input).replace(/[^\d.-]/g, '')); if (isNaN(n)) throw new Error('请输入金额');
      const int = Math.floor(Math.abs(n)), frac = Math.round((Math.abs(n) - int) * 100);
      return (n < 0 ? '负' : '') + upperInt(int) + (main ? ' ' + main : '') + (sub ? ' ' + upperInt(frac) + ' ' + sub + '整' : '整');
    });
  });

  /* 生活与工程计算器 */
  add('m-bmr', '基础代谢率 BMR 计算', 'Mifflin-St Jeor 公式计算基础代谢与每日热量', '♥', (input, ctx) => {
    const a = nums(input); need(a, 4, '体重kg 身高cm 年龄 性别(1男/0女)');
    const [w, h, age, sex] = a; const bmr = 10 * w + 6.25 * h - 5 * age + (sex >= 1 ? 5 : -161);
    return 'BMR = ' + fmt(bmr, ' kcal/天') + '\n\n活动系数：\n久坐 ×1.2 = ' + fmt(bmr * 1.2) + '\n轻度 ×1.375 = ' + fmt(bmr * 1.375) + '\n中度 ×1.55 = ' + fmt(bmr * 1.55) + '\n高强度 ×1.725 = ' + fmt(bmr * 1.725);
  });
  add('m-babyweight', '胎儿体重估算', '按双顶径、腹围、股骨长估算体重', '婴', input => {
    const a = nums(input); need(a, 3, '双顶径BPD(cm) 腹围AC(cm) 股骨长FL(cm)');
    const [bpd, ac, fl] = a; const w = 1.07 * bpd * bpd * bpd + 0.3 * ac * ac * fl - 3.595;
    return '估算体重：' + fmt(w, ' g') + ' ≈ ' + fmt(w / 500, ' 斤') + '\n公式：1.07×BPD³ + 0.3×AC²×FL - 3.595\n仅供参考，实际以医院检查为准。';
  });
  add('m-caroil', '汽车油耗计算器', '按加油金额与里程计算百公里油耗与每公里成本', '车', input => {
    const a = nums(input); need(a, 3, '加油金额 油价(元/L) 行驶里程(km)');
    const [money, price, km] = a; const l = money / price;
    return '加油量：' + fmt(l, ' L') + '\n百公里油耗：' + fmt(l / km * 100, ' L/100km') + '\n每公里成本：' + fmt(money / km, ' 元');
  });
  add('m-carele', '电动车充电费用计算', '按电池容量、电价与续航算成本', '⚡', input => {
    const a = nums(input); need(a, 3, '电池容量(kWh) 电价(元/kWh) 满电续航(km)');
    const [cap, price, range] = a; const cost = cap * price * 1.1;
    return '单次充电费用（含10%损耗）：' + fmt(cost, ' 元') + '\n每公里成本：' + fmt(cost / range, ' 元') + '\n百公里成本：' + fmt(cost / range * 100, ' 元');
  });
  add('m-cheque', '支票日期大写转换', '把日期转成中文大写出票日期', '日', input => {
    const a = nums(input); need(a, 3, '年 月 日');
    const D = ['零','壹','贰','叁','肆','伍','陆','柒','捌','玖','拾'];
    const year = String(Math.floor(a[0])).split('').map(x => CN[Number(x)]).join('');
    const m = Math.floor(a[1]), d = Math.floor(a[2]);
    const md = n => n <= 10 ? D[n] : n < 20 ? '拾' + D[n - 10] : D[Math.floor(n / 10)] + '拾' + (n % 10 ? D[n % 10] : '');
    return '大写日期：' + year + '年' + md(m) + '月' + md(d) + '日';
  });
  add('m-diskp', '硬盘整数分区计算器', '按厂家容量计算整数分区应输入的 MB 值', 'GB', input => {
    const a = nums(input); need(a, 1, '标称容量 GB');
    return a.map(g => {
      const mb = Math.round(g * 1024 * 0.9537);
      return g + ' GB  →  分区时输入约 ' + mb + ' MB（实际格式化后约 ' + fmt(mb / 1024 / 0.9537, ' GB') + '）';
    }).join('\n');
  });
  add('m-netband', '带宽计算器', '带宽与理论下载速度换算', '⇅', input => {
    const a = nums(input); need(a, 1, '带宽 Mbps');
    return a.map(mbps => {
      const MBps = mbps / 8;
      return mbps + ' Mbps\n理论下载：' + fmt(MBps, ' MB/s') + '\n1GB 文件约需：' + fmt(1024 / MBps, ' 秒') + '\n1TB 文件约需：' + fmt(1024 * 1024 / MBps / 3600, ' 小时');
    }).join('\n\n');
  });
  add('m-yuerbutie', '育儿补贴计算器', '按当地标准计算年度或一次性补贴', '娃', input => {
    const a = nums(input); need(a, 3, '每月补贴(元) 月数 子女数量');
    const [per, months, kids] = a;
    return '单人合计：' + fmt(per * months, ' 元') + '\n' + kids + ' 个子女合计：' + fmt(per * months * kids, ' 元') + '\n月均：' + fmt(per * kids, ' 元');
  });
  add('m-tile', '地砖 / 墙砖用量计算', '按面积与砖规格计算用砖量与损耗', '▦', input => {
    const a = nums(input); need(a, 4, '面积㎡ 砖长cm 砖宽cm 损耗率%');
    const [area, l, w, loss] = a; const per = l * w / 10000;
    const count = area / per * (1 + loss / 100);
    return '单块面积：' + fmt(per, ' ㎡') + '\n理论块数：' + fmt(area / per, ' 块') + '\n含损耗用量：' + Math.ceil(count) + ' 块\n建议采购：' + Math.ceil(count * 1.05) + ' 块（再留 5% 余量）';
  });
  add('m-earthwork', '基坑回填土方计算', '按长宽深与压实系数计算回填量', '▤', input => {
    const a = nums(input); need(a, 4, '长m 宽m 深m 压实系数(如1.15)');
    const [l, w, d, k] = a; const v = l * w * d;
    return '基坑体积：' + fmt(v, ' m³') + '\n需回填虚方：' + fmt(v * k, ' m³') + '\n按 20m³/车：' + Math.ceil(v * k / 20) + ' 车';
  });
  add('m-curtain', '窗帘布料用量计算', '按窗宽、高度、褶皱倍数计算布料', '布', input => {
    const a = nums(input); need(a, 4, '窗宽m 窗高m 褶皱倍数(2-3) 布宽m');
    const [w, h, fold, clothW] = a; const panels = Math.ceil(w * fold / clothW);
    return '所需幅数：' + panels + ' 幅\n每幅长度：' + fmt(h + 0.3, ' m（含上下折边）') + '\n总布料：' + fmt(panels * (h + 0.3), ' m');
  });
  add('m-floor', '地板用量及费用计算', '按房间面积、地板规格与单价计算', '▥', input => {
    const a = nums(input); need(a, 5, '面积㎡ 板长cm 板宽cm 单价元/㎡ 损耗%');
    const [area, l, w, price, loss] = a; const per = l * w / 10000; const needArea = area * (1 + loss / 100);
    return '单块面积：' + fmt(per, ' ㎡') + '\n含损耗面积：' + fmt(needArea, ' ㎡') + '\n需要块数：' + Math.ceil(needArea / per) + '\n材料费用：' + fmt(needArea * price, ' 元');
  });
  add('m-wallpaper', '壁纸用量及费用计算', '按墙面周长、高度与壁纸规格计算', '◫', input => {
    const a = nums(input); need(a, 5, '周长m 高度m 壁纸宽m 每卷长m 单价元/卷');
    const [c, h, w, len, price] = a; const strips = Math.ceil(c / w); const perRoll = Math.floor(len / (h + 0.1));
    const rolls = Math.ceil(strips / perRoll);
    return '每幅条数：' + strips + '\n每卷可裁：' + perRoll + ' 条\n需要卷数：' + rolls + '\n材料费用：' + fmt(rolls * price, ' 元');
  });
  add('m-paint', '涂料用量及费用计算', '按墙面面积与涂布率计算桶数', '桶', input => {
    const a = nums(input); need(a, 4, '墙面面积㎡ 涂布率㎡/L 桶容量L 单价元/桶 遍数');
    const [area, rate, cap, price, coats] = a; const liters = area * (coats || 2) / rate;
    return '需涂料：' + fmt(liters, ' L') + '\n需要桶数：' + Math.ceil(liters / cap) + '\n材料费用：' + fmt(Math.ceil(liters / cap) * price, ' 元');
  });
  add('m-rebar', '梁板柱配筋估算', '按截面与荷载粗略估算受力钢筋面积', '⊥', input => {
    const a = nums(input); need(a, 4, '梁宽mm 梁高mm 弯矩kN·m 混凝土强度C值');
    const [b, h, M, c] = a; const fy = 360, fc = c * 0.8; const h0 = h - 35;
    const as = M * 1e6 / (0.9 * fy * h0);
    return '所需受拉钢筋面积 As ≈ ' + fmt(as, ' mm²') + '\n参考配筋：' + (as <= 402 ? '3Φ14 (As=462)' : as <= 628 ? '3Φ16 (As=603)' : as <= 942 ? '4Φ16 (As=804)' : '4Φ18 (As=1018)') + '\n注：仅为粗略估算，实际以结构设计为准。';
  });
  add('m-bearing', '基础承载力估算', '按地基承载力特征值与基础面积估算', '▣', input => {
    const a = nums(input); need(a, 3, '基础长m 宽m 地基承载力kPa');
    const [l, w, f] = a; const A = l * w;
    return '基础面积：' + fmt(A, ' ㎡') + '\n可承受竖向力：' + fmt(A * f, ' kN') + ' ≈ ' + fmt(A * f / 9.8, ' 吨');
  });
  add('m-crack', '裂缝宽度验算', '按规范简化公式估算裂缝宽度', '‖', input => {
    const a = nums(input); need(a, 5, '钢筋应力MPa 裂缝间距mm 保护层mm 钢筋直径mm 混凝土强度MPa');
    const [sigma, l, c, d, fc] = a;
    const wmax = 1.9 * (c - d / 2) * sigma / (2e5) * (1.9 * l / (c - d / 2)) * 0.7;
    return '估算裂缝宽度 ωmax ≈ ' + fmt(wmax, ' mm') + '\n常见限值：0.2mm（严格）/ 0.3mm（一般）\n注：简化计算，实际按 GB 50010 规范。';
  });
  add('m-cheque-limit', '支票日期大写校验', '给出大写日期规范写法要点', '✎', () => L([
    '1. 月为 1-9 前加「零」，如 1 月 → 零壹月',
    '2. 日为 1-9 前加「零」，如 5 日 → 零伍日',
    '3. 日为 10-19 前加「壹」，如 12 日 → 壹拾贰日',
    '4. 日为整十前加「零」，如 20 日 → 零贰拾日',
    '5. 年逐个数字大写，如 2026 → 贰零贰陆',
    '示例：2026年1月5日 → 贰零贰陆年零壹月零伍日'
  ]));

  /* 随机 / 生活小工具 */
  function randIP() { return [0,1,2,3].map(() => Math.floor(Math.random() * 254) + 1).join('.'); }
  add('m-ip-rand', '随机 IP 地址生成', '批量生成随机 IPv4 地址', 'IP', (input, ctx) => { const n = Math.min(500, Number(ctx.opts.count) || 10); return Array.from({ length: n }, randIP).join('\n'); }, [{ key: 'count', label: '数量', type: 'number', value: 10 }]);
  add('m-mac-gen', 'MAC 地址生成器', '生成随机 MAC 地址，可选厂商前缀', 'MAC', (input, ctx) => {
    const prefix = String(ctx.opts.prefix || '').replace(/[^0-9A-Fa-f:]/g, '');
    const n = Math.min(500, Number(ctx.opts.count) || 10); const out = [];
    for (let i = 0; i < n; i++) {
      const bytes = Array.from({ length: 6 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase());
      if (prefix) prefix.split(':').forEach((p, j) => { if (/^[0-9A-Fa-f]{2}$/.test(p)) bytes[j] = p.toUpperCase(); });
      out.push(bytes.join(':'));
    }
    return out.join('\n');
  }, [{ key: 'prefix', label: '前缀（如 00:11:22）', type: 'text', value: '' }, { key: 'count', label: '数量', type: 'number', value: 10 }]);
  const UAS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edg/126.0.0.0'
  ];
  add('m-ua-rand', '随机 User-Agent 生成', '从内置 UA 库随机抽取', 'UA', (input, ctx) => { const n = Math.min(50, Number(ctx.opts.count) || 5); return Array.from({ length: n }, () => UAS[Math.floor(Math.random() * UAS.length)]).join('\n'); }, [{ key: 'count', label: '数量', type: 'number', value: 5 }]);
  add('m-ua-doc', '常用 User-Agent 列表', '查看内置 UA 清单', 'UA', () => UAS.map((u, i) => (i + 1) + '. ' + u).join('\n'));
  add('m-ua-parse', 'UserAgent 在线分析', '解析 UA 字符串中的浏览器与系统信息', '⌕', input => {
    const u = String(input || UAS[0]);
    const os = /Windows NT 10\.0/.test(u) ? 'Windows 10/11' : /Windows NT 6\.3/.test(u) ? 'Windows 8.1' : /Mac OS X/.test(u) ? 'macOS' : /Android ([\d.]+)/.test(u) ? 'Android ' + RegExp.$1 : /iPhone OS ([\d_]+)/.test(u) ? 'iOS ' + RegExp.$1.replace(/_/g, '.') : /Linux/.test(u) ? 'Linux' : '未知';
    const br = /Edg\/([\d.]+)/.test(u) ? 'Edge ' + RegExp.$1 : /Firefox\/([\d.]+)/.test(u) ? 'Firefox ' + RegExp.$1 : /Chrome\/([\d.]+)/.test(u) ? 'Chrome ' + RegExp.$1 : /Version\/([\d.]+).*Safari/.test(u) ? 'Safari ' + RegExp.$1 : /MSIE ([\d.]+)/.test(u) ? 'IE ' + RegExp.$1 : '未知';
    return '操作系统：' + os + '\n浏览器：' + br + '\n设备类型：' + (/Mobile|iPhone|Android/.test(u) ? '移动设备' : '桌面设备') + '\n原始 UA：' + u;
  });
  add('m-shield-badge', 'Shield Badge 生成器', '生成 shields.io 风格徽章 Markdown 代码', '◈', (input, ctx) => {
    const label = ctx.opts.label || 'build', message = String(input || 'passing'), color = ctx.opts.color || 'brightgreen';
    const url = 'https://img.shields.io/badge/' + encodeURIComponent(label) + '-' + encodeURIComponent(message) + '-' + color;
    return 'Markdown：\n[![' + label + '](' + url + ')](' + url + ')\n\nHTML：\n<img src="' + url + '" alt="' + label + ': ' + message + '">\n\n注意：徽章需要联网加载图片，本工具只生成本地代码。';
  }, [{ key: 'label', label: '左侧标签', type: 'text', value: 'build' }, { key: 'color', label: '颜色', type: 'text', value: 'brightgreen' }]);
  add('m-robots', 'robots.txt 生成器', '按选项生成 robots.txt 文本', 'bot', (input, ctx) => {
    const site = String(input || 'https://example.com').trim();
    return '# robots.txt for ' + site + '\nUser-agent: *\n' + (ctx.opts.disallow === '1' ? 'Disallow: /\n' : 'Disallow: /admin/\nDisallow: /private/\n') + 'Allow: /\n\nSitemap: ' + site.replace(/\/$/, '') + '/sitemap.xml\n';
  }, [{ key: 'disallow', label: '全部禁止(1/0)', type: 'text', value: '0' }]);
  add('m-react-speed', '反应速度测试说明', '本地反应速度测试方法与记录表', '⏱', () => L([
    '测试方法：看到「开始」后立即点击，记录 5 次取平均值。',
    '参考范围：',
    '150ms 以下  极快（职业电竞水平）',
    '150-250ms  很快',
    '250-400ms  正常',
    '400ms 以上  偏慢',
    '影响因数：设备延迟、显示器刷新率、疲劳程度、注意力。',
    '本工具箱另有「在线秒表计时器」可配合测试。'
  ]));
  add('m-colorblind', '色盲色弱测试说明', '常见色觉检查图说明与自测记录', '◉', () => L([
    '石原氏色觉检查图：在色块中辨认数字或图形。',
    '红色盲（protanopia）：难以区分红与绿、红与黑。',
    '绿色盲（deuteranopia）：红绿混淆，亮度辨别正常。',
    '蓝黄色盲（tritanopia）：难以区分蓝与黄。',
    '全色盲：仅能分辨明暗。',
    '自测记录表：',
    '第1图  数字 12  正常/异常：___',
    '第2图  数字 8   正常/异常：___',
    '第3图  数字 29  正常/异常：___',
    '如有异常请到正规医院眼科检查，本工具不用于医学诊断。'
  ]));
  add('m-health', '健康指数计算', 'BMI 与基础代谢参考', '♡', input => {
    const a = nums(input); need(a, 2, '身高cm 体重kg');
    const bmi = a[1] / Math.pow(a[0] / 100, 2);
    const status = bmi < 18.5 ? '偏瘦' : bmi < 24 ? '正常' : bmi < 28 ? '超重' : '肥胖';
    return 'BMI = ' + bmi.toFixed(2) + '（' + status + '）\n中国成人标准：<18.5 偏瘦 / 18.5-23.9 正常 / 24-27.9 超重 / ≥28 肥胖';
  });
  add('m-shichen', '十二时辰换算', '把时间换算成传统时辰', '时', input => {
    const a = nums(input); need(a, 1, '小时（0-23）');
    const names = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
    const h = Math.floor(a[0]) % 24;
    return h + ' 点 → ' + names[Math.floor((h + 1) / 2) % 12] + '时\n\n时辰对照：\n子 23-01  丑 01-03  寅 03-05  卯 05-07\n辰 07-09  巳 09-11  午 11-13  未 13-15\n申 15-17  酉 17-19  戌 19-21  亥 21-23';
  });
  add('m-anniversary', '成长纪念日计算', '由出生日期计算天数与里程碑', '日', input => {
    const m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(input));
    if (!m) throw new Error('请输入日期，如 2026-01-01');
    const born = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); const now = new Date();
    const days = Math.floor((now - born) / 86400000);
    return '已出生：' + days + ' 天 ≈ ' + (days / 30.44).toFixed(1) + ' 个月\n' + [30,100,180,365,730,1000,3650].map(d => '第 ' + d + ' 天：' + new Date(born.getTime() + d * 86400000).toLocaleDateString('zh-CN') + (days >= d ? '（已过）' : '')).join('\n');
  });
  add('m-hundred', '百日纪念日计算', '由出生日期计算百日与周岁日期', '百', input => {
    const m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(input)); if (!m) throw new Error('请输入出生日期');
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return '出生：' + d.toLocaleDateString('zh-CN') + '\n百日：' + new Date(d.getTime() + 99 * 86400000).toLocaleDateString('zh-CN') + '\n周岁：' + new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()).toLocaleDateString('zh-CN') + '\n百天倒计时到今天：' + Math.floor((new Date() - d) / 86400000) + ' 天';
  });
  add('m-blood-baby', '孩子血型推算', '根据父母血型推算孩子可能的血型', 'ABO', input => {
    const s = String(input).toUpperCase().replace(/[^ABO]/g, '').split(''); const a = s[0], b = s[1];
    if (!a || !b) throw new Error('请输入两个血型，如 AO 或 ABO');
    const g = x => x === 'A' ? ['A','O'] : x === 'B' ? ['B','O'] : x === 'AB' ? ['A','B'] : ['O'];
    const set = new Set(); g(a).forEach(x => g(b).forEach(y => set.add([x, y].sort().join(''))));
    const pheno = new Set(); set.forEach(x => { const p = x.includes('AB') ? 'AB' : x.includes('A') ? 'A' : x.includes('B') ? 'B' : 'O'; pheno.add(p); });
    return '父母基因型输入：' + a + ' × ' + b + '\n孩子可能血型：' + Array.from(pheno).join(' / ') + '\n\n常见组合：\nO×O → O\nA×A → A 或 O\nA×B → A/B/AB/O\nAB×O → A 或 B\nAB×AB → A/B/AB';
  });
  add('m-blood-parent', '父母血型反推', '根据孩子血型列出父母可能组合', 'ABO', input => {
    const c = String(input).trim().toUpperCase();
    const map = { A: ['A+A','A+O','A+B','A+AB','O+AB','AB+AB'], B: ['B+B','B+O','A+B','B+AB','O+AB','AB+AB'], AB: ['A+B','A+AB','B+AB','AB+AB'], O: ['O+O','A+O','B+O','A+A','B+B'] };
    return '孩子血型 ' + c + '，父母可能组合：\n' + (map[c] || '未知血型').join('\n') + '\n\n注：仅按 ABO 血型遗传规律，不能用于亲子关系认定。';
  });
  add('m-fileformat', '文件格式识别', '按文件头魔数识别文件类型', '0x', input => {
    const h = String(input).trim().replace(/^0x/i, '').replace(/[\s,]/g, '').toUpperCase();
    const M = { 'FFD8FF':'JPEG 图片','89504E47':'PNG 图片','47494638':'GIF 图片','424D':'BMP 图片','504B0304':'ZIP / DOCX / XLSX / PPTX','25504446':'PDF 文档','1F8B':'GZIP 压缩','425A68':'BZIP2 压缩','FD377A585A00':'XZ 压缩','7F454C46':'ELF 可执行文件','4D5A':'PE / EXE','00000100':'ICO 图标','52494646':'RIFF (WebP/AVI/WAV)','4F676753':'OGG 音频','494433':'MP3 音频' };
    const hit = Object.keys(M).find(k => h.startsWith(k));
    return hit ? '识别结果：' + M[hit] + '\n匹配文件头：' + hit : '未识别。输入示例：89504E47（PNG）';
  });
  add('m-name-baby', '宝宝起名参考', '按姓氏生成寓意组合参考名', '名', input => {
    const surname = String(input || '李').trim().slice(0, 2);
    const M = ['安','宁','泽','宇','辰','轩','然','清','和','悦','宁','博','远','明','涵','予','亦','舟','星','澜'];
    const F = ['欣','怡','蕾','瑶','嘉','宁','悦','晴','涵','若','彤','雨','萱','菁','芸','菲','莹','洁','琳','颖'];
    const out = []; for (let i = 0; i < 30; i++) { const boy = M[i % M.length] + M[(i * 7 + 3) % M.length], girl = F[i % F.length] + F[(i * 7 + 5) % F.length]; out.push(surname + ' ' + boy + '（男）  |  ' + surname + ' ' + girl + '（女）'); }
    return out.join('\n') + '\n\n仅为用字组合参考，不含五行八字分析。';
  });
  add('m-schoolclock', '钟表学习助手说明', '教孩子认时钟的要点与练习', '◷', () => L([
    '时针：短而粗，指小时；分针：长而细，指分钟。',
    '分针走一圈 = 60 分钟 = 1 小时；时针走一大格 = 1 小时。',
    '整点：分针指 12，时针指数字。',
    '半点：分针指 6，时针在两个数字中间。',
    '读时间：先看时针确定小时，再看分针确定分钟（每大格 5 分钟）。',
    '练习：3:15 / 7:30 / 9:45 / 12:05 / 6:50'
  ]));
  add('m-geometry', '几何图形绘制说明', '常用几何作图公式与坐标变换', '△', input => {
    const a = nums(input);
    if (a.length >= 3) {
      const [x1, y1, x2, y2] = a;
      if (a.length >= 4) {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const mid = [(x1 + x2) / 2, (y1 + y2) / 2];
        return '两点 (' + x1 + ',' + y1 + ') 与 (' + x2 + ',' + y2 + ')\n距离：' + fmt(dist) + '\n中点：(' + mid.map(x => fmt(x)).join(', ') + ')\n斜率：' + (x2 === x1 ? '无穷（垂直）' : fmt((y2 - y1) / (x2 - x1)));
      }
    }
    return L([
      '常用公式：',
      '两点距离 = √((x2-x1)² + (y2-y1)²)',
      '中点 = ((x1+x2)/2, (y1+y2)/2)',
      '三角形面积 = |x1(y2-y3)+x2(y3-y1)+x3(y1-y2)|/2',
      '圆面积 = πr²  周长 = 2πr',
      '输入 4 个数字 x1 y1 x2 y2 可计算两点距离与中点。'
    ]);
  });
  add('m-random-json', '随机 JSON 生成器', '按字段数生成模拟 JSON 数据', '{}', (input, ctx) => {
    const n = Math.max(1, Math.min(100, Number(ctx.opts.count) || 5)); const names = ['name','age','email','city','price','status','createdAt','score','tags','active'];
    const cities = ['深圳','北京','上海','广州','杭州','成都']; const arr = [];
    for (let i = 0; i < n; i++) { const o = { id: i + 1 }; names.slice(0, Math.min(names.length, Math.max(2, Number(ctx.opts.fields) || 6))).forEach(k => {
      if (k === 'name') o[k] = '用户' + (i + 1);
      else if (k === 'age') o[k] = 18 + Math.floor(Math.random() * 40);
      else if (k === 'email') o[k] = 'user' + (i + 1) + '@example.com';
      else if (k === 'city') o[k] = cities[Math.floor(Math.random() * cities.length)];
      else if (k === 'price') o[k] = Number((Math.random() * 1000).toFixed(2));
      else if (k === 'status') o[k] = ['active','pending','closed'][Math.floor(Math.random() * 3)];
      else if (k === 'createdAt') o[k] = new Date(Date.now() - Math.floor(Math.random() * 1e10)).toISOString();
      else if (k === 'score') o[k] = Math.floor(Math.random() * 100);
      else if (k === 'tags') o[k] = ['a','b','c'].slice(0, 1 + Math.floor(Math.random() * 3));
      else if (k === 'active') o[k] = Math.random() > 0.5;
    }); arr.push(o); }
    return JSON.stringify(arr, null, 2);
  }, [{ key: 'count', label: '条数', type: 'number', value: 5 }, { key: 'fields', label: '字段数', type: 'number', value: 6 }]);
  add('m-random-csv', '随机 CSV 生成器', '生成带表头的 CSV 测试数据', 'CSV', (input, ctx) => {
    const n = Math.max(1, Math.min(200, Number(ctx.opts.count) || 10));
    const out = ['id,name,age,city,score'];
    for (let i = 1; i <= n; i++) out.push([i, '用户' + i, 18 + Math.floor(Math.random() * 40), ['深圳','北京','上海'][Math.floor(Math.random() * 3)], Math.floor(Math.random() * 100)].join(','));
    return out.join('\n');
  }, [{ key: 'count', label: '行数', type: 'number', value: 10 }]);
  add('m-random-tsv', '随机 TSV 生成器', '生成制表符分隔的测试数据', 'TSV', (input, ctx) => T.byId['m-random-csv'].run(input, ctx).replace(/,/g, '\t'));
  add('m-random-yaml', '随机 YAML 生成器', '生成 YAML 格式测试配置', 'YML', (input, ctx) => {
    const n = Math.max(1, Math.min(50, Number(ctx.opts.count) || 3)); const out = ['users:'];
    for (let i = 1; i <= n; i++) out.push('  - id: ' + i, '    name: 用户' + i, '    age: ' + (18 + Math.floor(Math.random() * 40)), '    active: ' + (Math.random() > 0.5));
    return out.join('\n');
  }, [{ key: 'count', label: '条数', type: 'number', value: 3 }]);
  add('m-random-toml', '随机 TOML 生成器', '生成 TOML 格式测试配置', 'TOML', (input, ctx) => {
    const n = Math.max(1, Math.min(20, Number(ctx.opts.count) || 3)); const out = ['title = "测试配置"', 'enabled = true', ''];
    for (let i = 1; i <= n; i++) out.push('[user' + i + ']', 'name = "用户' + i + '"', 'age = ' + (18 + Math.floor(Math.random() * 40)), 'score = ' + Math.floor(Math.random() * 100), '');
    return out.join('\n');
  }, [{ key: 'count', label: '条数', type: 'number', value: 3 }]);
  add('m-random-xml', '随机 XML 生成器', '生成 XML 格式测试数据', '<>', (input, ctx) => {
    const n = Math.max(1, Math.min(50, Number(ctx.opts.count) || 3));
    return '<?xml version="1.0" encoding="UTF-8"?>\n<users>\n' + Array.from({ length: n }, (_, i) => '  <user id="' + (i + 1) + '">\n    <name>用户' + (i + 1) + '</name>\n    <age>' + (18 + Math.floor(Math.random() * 40)) + '</age>\n  </user>').join('\n') + '\n</users>';
  }, [{ key: 'count', label: '条数', type: 'number', value: 3 }]);
})(window.TB);
