/* 批量补齐 · 网络类（浏览器直连目标地址，不经过任何中转站） */
(function (T) {
  function add(id, name, desc, icon, run, options) { T.register({ id, name, cat: '网络', desc, icon, run, options }); }
  function custom(id, name, desc, icon, fn) { T.register({ id, name, cat: '网络', desc, icon, custom: fn }); }
  const L = a => a.join('\n');
  const btn = (host, text) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = text; host.appendChild(b); return b; };
  const taStyle = 'width:100%;min-height:180px;margin-top:10px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-family:monospace;font-size:11px';

  add('n-url-parse', 'URL 地址解析', '拆解协议、主机、端口、路径与查询参数', '⌘', input => {
    try {
      const u = new URL(String(input).trim());
      return L([
        '完整地址：' + u.href,
        '协议：' + u.protocol,
        '主机名：' + u.hostname,
        '端口：' + (u.port || '(默认)'),
        '路径：' + u.pathname,
        '查询串：' + u.search,
        '片段：' + u.hash || '(无)',
        '用户名：' + u.username || '(无)',
        '密码：' + u.password || '(无)',
        '',
        '查询参数：',
        ...Array.from(u.searchParams.entries()).map(([k, v]) => '  ' + k + ' = ' + v)
      ]);
    } catch (e) { throw new Error('URL 不合法：' + e.message); }
  });
  custom('n-client-info', '获取浏览器信息', '只读本机 navigator 信息，不上传', '◉', (host, api) => {
    const n = navigator, rows = [
      'User-Agent: ' + n.userAgent,
      '语言: ' + n.language + ' / ' + (n.languages || []).join(','),
      '平台: ' + (n.platform || '未知'),
      '硬件并发: ' + (n.hardwareConcurrency || '未知'),
      '设备内存: ' + (n.deviceMemory || '未知') + ' GB',
      '屏幕: ' + screen.width + '×' + screen.height + '，可用 ' + screen.availWidth + '×' + screen.availHeight,
      '视口: ' + window.innerWidth + '×' + window.innerHeight,
      '像素比: ' + window.devicePixelRatio,
      '时区: ' + Intl.DateTimeFormat().resolvedOptions().timeZone,
      'Cookie 启用: ' + n.cookieEnabled,
      '触控点: ' + (n.maxTouchPoints || 0),
      '安全上下文: ' + window.isSecureContext,
      '在线状态: ' + (n.onLine ? '在线' : '离线')
    ];
    host.appendChild(T.el('pre', 'code-out', rows.join('\n'))); api.setOutput(rows.join('\n'));
  });
  add('n-http-request', '模拟 HTTP 请求', '由你的浏览器直接请求目标 URL，显示状态与响应头', '↗', async (input, ctx) => {
    const u = String(input).trim(); if (!/^https?:\/\//i.test(u)) throw new Error('请输入 http:// 或 https:// 地址');
    const r = await fetch(u, { method: ctx.opts.method || 'GET', mode: 'cors' });
    const text = await r.text();
    return '状态：' + r.status + ' ' + r.statusText + '\nURL：' + r.url + '\n\n响应头：\n' + Array.from(r.headers.entries()).map(([k, v]) => k + ': ' + v).join('\n') + '\n\n响应体（前 4000 字符）：\n' + text.slice(0, 4000);
  }, [{ key: 'method', label: '方法', type: 'select', value: 'GET', choices: [['GET','GET'],['HEAD','HEAD'],['POST','POST']] }]);
  add('n-site-header', '网站头信息查看', '对指定地址发起 HEAD 请求并列出响应头', 'HD', async input => {
    const u = String(input).trim(); if (!/^https?:\/\//i.test(u)) throw new Error('请输入完整 URL');
    const r = await fetch(u, { method: 'HEAD', mode: 'cors' });
    return '状态：' + r.status + '\n' + Array.from(r.headers.entries()).map(([k, v]) => k.padEnd(28) + v).join('\n');
  });
  add('n-site-links', '网站内外链接查询', '抓取目标页面并提取所有链接，按域名归类', '⇄', async input => {
    const u = new URL(String(input).trim());
    const r = await fetch(u.href, { mode: 'cors' }); const html = await r.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const all = Array.from(doc.querySelectorAll('a[href]')).map(a => a.href).filter(Boolean);
    const inner = all.filter(x => { try { return new URL(x).hostname === u.hostname; } catch (e) { return false; } });
    const outer = all.filter(x => !inner.includes(x));
    return '页面：' + u.href + '\n链接总数：' + all.length + '\n\n站内链接（' + inner.length + '）：\n' + Array.from(new Set(inner)).slice(0, 100).join('\n') + '\n\n站外链接（' + outer.length + '）：\n' + Array.from(new Set(outer)).slice(0, 100).join('\n');
  });
  add('n-webcheck', 'WebCheck 网络检查', '批量检查多个 URL 的可达性与耗时', '✓', async input => {
    const urls = T.splitLines(input).map(x => x.trim()).filter(x => /^https?:\/\//i.test(x));
    if (!urls.length) throw new Error('请逐行输入 http(s) 地址');
    const out = [];
    for (const u of urls) {
      const t = performance.now();
      try { const r = await fetch(u, { method: 'HEAD', mode: 'cors' }); out.push(r.status + '  ' + Math.round(performance.now() - t) + 'ms  ' + u); }
      catch (e) { out.push('ERR ' + Math.round(performance.now() - t) + 'ms  ' + u + '  (' + e.message + ')'); }
    }
    return out.join('\n');
  });
  custom('n-websocket', 'WebSocket 请求测试', '连接你自己的 WebSocket 服务并收发消息', '⇅', (host, api) => {
    host.appendChild(T.el('div', 'hint', '仅连接你填写的地址，不经过本站服务器。'));
    const row = T.el('div', 'preview-row'); row.appendChild(T.el('label', '', '地址'));
    const url = document.createElement('input'); url.type = 'text'; url.placeholder = 'ws://localhost:8080'; row.appendChild(url); host.appendChild(row);
    const msgRow = T.el('div', 'preview-row'); msgRow.appendChild(T.el('label', '', '消息'));
    const msg = document.createElement('input'); msg.type = 'text'; msg.value = 'hello'; msgRow.appendChild(msg); host.appendChild(msgRow);
    const conn = btn(host, '连接'); const send = btn(host, '发送'); const close = btn(host, '断开');
    const log = document.createElement('pre'); log.className = 'code-out'; host.appendChild(log);
    let ws = null;
    const add = s => { log.textContent += s + '\n'; api.setOutput(log.textContent); };
    conn.addEventListener('click', () => {
      try { ws = new WebSocket(url.value); } catch (e) { return add('创建失败：' + e.message); }
      ws.onopen = () => add('✓ 已连接 ' + url.value);
      ws.onmessage = e => add('← ' + e.data);
      ws.onerror = () => add('✗ 连接错误（检查地址、协议与跨域）');
      ws.onclose = () => add('连接已关闭');
    });
    send.addEventListener('click', () => { if (ws && ws.readyState === 1) { ws.send(msg.value); add('→ ' + msg.value); } else add('尚未连接'); });
    close.addEventListener('click', () => { if (ws) ws.close(); });
  });
  custom('n-autorefresh', '网站自动刷新工具', '本地计时器提醒（不自动跳转外部页面）', '↻', (host, api) => {
    host.appendChild(T.el('div', 'hint', '为避免误操作，这里只做倒计时提醒，不自动导航。'));
    ctrlInput(host, '间隔秒数', 'number', 60);
    const start = btn(host, '开始计时'); const stop = btn(host, '停止');
    const info = T.el('div', 'hint', '未开始'); host.appendChild(info);
    let timer = null;
    start.addEventListener('click', () => {
      const s = Number(host.querySelector('input').value) || 60; let left = s;
      info.textContent = '倒计时：' + left + ' 秒';
      clearInterval(timer);
      timer = setInterval(() => { left--; if (left <= 0) { info.textContent = '时间到！'; api.toast('刷新时间到'); clearInterval(timer); } else info.textContent = '倒计时：' + left + ' 秒'; }, 1000);
    });
    stop.addEventListener('click', () => { clearInterval(timer); info.textContent = '已停止'; });
  });
  function ctrlInput(host, label, type, value) { const row = T.el('div', 'preview-row'); row.appendChild(T.el('label', '', label)); const i = document.createElement('input'); i.type = type; i.value = value; row.appendChild(i); host.appendChild(row); return i; }
  add('n-topology', '网络拓扑图生成', '用文本描述生成 SVG 拓扑图', '◇', input => {
    const arr = T.splitLines(input).filter(Boolean).map(l => l.split(/[-→>]+/).map(x => x.trim())).filter(x => x.length >= 2);
    if (!arr.length) throw new Error('每行格式：A -> B 或 A - B');
    const nodes = Array.from(new Set(arr.flat())); const W = 720, H = Math.max(260, nodes.length * 60);
    const pos = {}; nodes.forEach((n, i) => pos[n] = { x: 120 + (i % 2) * 460, y: 50 + i * 55 });
    const lines = arr.map(([a, b]) => { const p = pos[a], q = pos[b]; return '  <line x1="' + p.x + '" y1="' + p.y + '" x2="' + q.x + '" y2="' + q.y + '" stroke="#64FFDA" stroke-width="2"/>'; });
    const boxes = nodes.map(n => '  <g><rect x="' + (pos[n].x - 50) + '" y="' + (pos[n].y - 16) + '" width="100" height="32" rx="10" fill="#1B2440" stroke="#64FFDA"/><text x="' + pos[n].x + '" y="' + (pos[n].y + 5) + '" text-anchor="middle" fill="#E7ECFF" font-size="13">' + T.escapeHtml(n) + '</text></g>');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">\n' + lines.concat(boxes).join('\n') + '\n</svg>';
  });
  add('n-cookie-note', '网站 Cookies 查询说明', '在开发者工具中查看当前站点 Cookie 的方法', 'CK', () => L([
    '浏览器按域名隔离 Cookie，离线页面无法读取其他网站的 Cookie。',
    '查看方法：',
    '1. 打开目标网站 → F12 开发者工具',
    '2. Application / 存储 → Cookies → 选择域名',
    '3. 查看 Name / Value / Domain / Path / Expires / HttpOnly / Secure',
    '控制台快速查看：document.cookie（无法读取 HttpOnly）',
    '本工具箱不会读取或上传任何 Cookie。'
  ]));
  add('n-dns-note', '域名 DNS 解析说明', '本机可用的 DNS 查询命令', 'DNS', () => L([
    'Windows：nslookup example.com',
    'Windows 指定服务器：nslookup example.com 223.5.5.5',
    'Linux/macOS：dig example.com A',
    '查询所有记录：dig example.com ANY',
    '查询 MX：nslookup -type=mx example.com',
    '查询 CNAME：nslookup -type=cname www.example.com',
    '注意：DNS 查询需要联网，浏览器页面无法直接发起 UDP 53 请求，请在终端执行。'
  ]));
  add('n-ssl-note', '网站证书查询说明', '本机查看 HTTPS 证书的方法', '🔒', () => L([
    '浏览器：点击地址栏锁图标 → 连接安全 → 证书',
    'Windows：openssl s_client -connect example.com:443 -servername example.com',
    '查看有效期：echo | openssl s_client -connect example.com:443 2>/dev/null | openssl x509 -noout -dates',
    '查看颁发者：openssl x509 -noout -issuer -subject',
    '证书透明度查询需要联网到 ctlogs，本站不提供代理。'
  ]));
  add('n-route-note', '路由追踪说明', '本机 traceroute 命令速查', '↝', () => L([
    'Windows：tracert example.com',
    'Linux/macOS：traceroute example.com',
    '指定最大跳数：tracert -h 20 example.com',
    '禁用反向 DNS（Linux）：traceroute -n example.com',
    '路径结果受运营商与防火墙影响，可能出现 * 超时。'
  ]));
  add('n-seo-note', '网站 SEO 查询说明', '离线可做的页面 SEO 自检清单', 'SEO', input => {
    const u = String(input || 'https://example.com').trim();
    return L([
      '目标：' + u,
      '',
      '离线自检清单：',
      '1. <title> 是否唯一且含核心关键词（30-60 字符）',
      '2. <meta name="description"> 是否填写（80-160 字符）',
      '3. 是否设置 <link rel="canonical">',
      '4. 图片是否都有 alt 属性',
      '5. 标题层级 h1 → h2 → h3 是否合理，h1 是否唯一',
      '6. 是否有 robots.txt 与 sitemap.xml',
      '7. 内链是否使用描述性锚文本',
      '8. 页面是否适配移动端与 HTTPS',
      '',
      '可用本站「网站内外链接查询」抓取页面后人工核对。'
    ]);
  });
  add('n-screenshot-note', '在线网页截图说明', '本机截图方案速查', '▣', () => L([
    '浏览器自带：F12 → Ctrl+Shift+P → 输入 "Capture screenshot"',
    'Chrome 命令行：chrome --headless --screenshot=out.png --window-size=1440,900 https://example.com',
    'Playwright：await page.screenshot({ path: "out.png", fullPage: true })',
    'Puppeteer：await page.screenshot({ path: "out.png" })',
    '注意：网页截图需要加载目标页面，必然联网；本站不代理截图。'
  ]));
  add('n-ws-note', '常用 WebSocket 测试地址', '本地回环测试服务推荐', 'ws', () => L([
    '本地测试可使用 Node.js + ws 库搭建：',
    '  npm install ws',
    '  node -e "require(\'ws\').Server({port:8080})"',
    '测试地址：ws://localhost:8080',
    '公共回显服务（需联网）：wss://echo.websocket.events',
    '注意：本站工具只连接你填写的地址，不中转数据。'
  ]));
  add('n-port-note', '常用端口检测说明', '本机检测端口连通性的方法', '⇄', () => L([
    'Windows PowerShell：Test-NetConnection 192.168.1.1 -Port 80',
    'Linux/macOS：nc -zv 192.168.1.1 80',
    '或：timeout 2 bash -c "</dev/tcp/192.168.1.1/80" && echo open',
    '浏览器只能检测 HTTP(S) 服务，无法直接探测任意 TCP 端口。',
    '常见端口：22 SSH / 80 HTTP / 443 HTTPS / 3306 MySQL / 3389 RDP / 6379 Redis'
  ]));
})(window.TB);
