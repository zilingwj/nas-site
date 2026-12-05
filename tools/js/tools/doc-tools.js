/* 文档速查工具 · 本地静态数据 */
(function (T) {
  const table = (title, rows) => title + '\n' + '='.repeat(title.length) + '\n' + rows.map(r => r.join('  |  ')).join('\n');

  T.register({
    id: 'doc-ascii', name: 'ASCII 码对照表', cat: '文档速查', icon: 'A!',
    desc: '0-127 常用 ASCII 字符、十进制、十六进制对照',
    run() {
      const rows = [['字符', 'Dec', 'Hex', '说明']];
      const names = { 0: 'NUL', 9: 'TAB', 10: 'LF', 13: 'CR', 27: 'ESC', 32: 'Space', 127: 'DEL' };
      for (let i = 0; i < 128; i++) {
        const c = i >= 32 && i < 127 ? String.fromCharCode(i) : '';
        rows.push([c || (names[i] || ''), String(i), '0x' + i.toString(16).toUpperCase().padStart(2, '0'), names[i] || '']);
      }
      return table('ASCII 码对照表', rows);
    }
  });

  T.register({
    id: 'doc-http-status', name: 'HTTP 状态码速查', cat: '文档速查', icon: '200',
    desc: '常见 1xx 到 5xx 状态码含义',
    run() {
      return table('HTTP 状态码', [
        ['状态码', '含义', '说明'],
        ['100', 'Continue', '继续，客户端应继续请求'],
        ['101', 'Switching Protocols', '切换协议'],
        ['200', 'OK', '请求成功'],
        ['201', 'Created', '已创建'],
        ['204', 'No Content', '无返回内容'],
        ['206', 'Partial Content', '部分内容，断点续传'],
        ['301', 'Moved Permanently', '永久重定向'],
        ['302', 'Found', '临时重定向'],
        ['304', 'Not Modified', '缓存未修改'],
        ['307', 'Temporary Redirect', '临时重定向，保留方法'],
        ['308', 'Permanent Redirect', '永久重定向，保留方法'],
        ['400', 'Bad Request', '请求语法错误'],
        ['401', 'Unauthorized', '需要认证'],
        ['403', 'Forbidden', '禁止访问'],
        ['404', 'Not Found', '资源不存在'],
        ['405', 'Method Not Allowed', '方法不允许'],
        ['408', 'Request Timeout', '请求超时'],
        ['409', 'Conflict', '资源冲突'],
        ['413', 'Payload Too Large', '请求体过大'],
        ['418', "I'm a teapot", '彩蛋状态码'],
        ['429', 'Too Many Requests', '请求过于频繁'],
        ['500', 'Internal Server Error', '服务端内部错误'],
        ['501', 'Not Implemented', '未实现'],
        ['502', 'Bad Gateway', '网关错误'],
        ['503', 'Service Unavailable', '服务不可用'],
        ['504', 'Gateway Timeout', '网关超时']
      ]);
    }
  });

  T.register({
    id: 'doc-mime', name: 'MIME 类型对照表', cat: '文档速查', icon: 'MIME',
    desc: '常见文件扩展名与 Content-Type',
    run() {
      return table('常用 MIME 类型', [
        ['扩展名', 'MIME'],
        ['.html', 'text/html'], ['.htm', 'text/html'], ['.css', 'text/css'], ['.js', 'application/javascript'],
        ['.json', 'application/json'], ['.xml', 'application/xml'], ['.txt', 'text/plain'], ['.md', 'text/markdown'],
        ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.gif', 'image/gif'], ['.webp', 'image/webp'], ['.svg', 'image/svg+xml'], ['.ico', 'image/x-icon'],
        ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'], ['.mp4', 'video/mp4'], ['.webm', 'video/webm'],
        ['.pdf', 'application/pdf'], ['.zip', 'application/zip'], ['.gz', 'application/gzip'], ['.7z', 'application/x-7z-compressed'],
        ['.doc', 'application/msword'], ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        ['.xls', 'application/vnd.ms-excel'], ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        ['.ppt', 'application/vnd.ms-powerpoint'], ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
        ['.woff', 'font/woff'], ['.woff2', 'font/woff2'], ['.ttf', 'font/ttf']
      ]);
    }
  });

  T.register({
    id: 'doc-entity', name: 'HTML 字符实体大全', cat: '文档速查', icon: '&amp;',
    desc: '常用 HTML 实体、字符与编码',
    run() {
      return table('HTML 字符实体', [
        ['显示', '实体', '编码'],
        ['空格', '&nbsp;', '&#160;'], ['<', '&lt;', '&#60;'], ['>', '&gt;', '&#62;'], ['&', '&amp;', '&#38;'], ['"', '&quot;', '&#34;'], ["'", '&apos;', '&#39;'],
        ['©', '&copy;', '&#169;'], ['®', '&reg;', '&#174;'], ['™', '&trade;', '&#8482;'], ['€', '&euro;', '&#8364;'], ['£', '&pound;', '&#163;'], ['¥', '&yen;', '&#165;'],
        ['±', '&plusmn;', '&#177;'], ['×', '&times;', '&#215;'], ['÷', '&divide;', '&#247;'], ['°', '&deg;', '&#176;'], ['·', '&middot;', '&#183;'], ['—', '&mdash;', '&#8212;'], ['…', '&hellip;', '&#8230;'],
        ['←', '&larr;', '&#8592;'], ['→', '&rarr;', '&#8594;'], ['↑', '&uarr;', '&#8593;'], ['↓', '&darr;', '&#8595;'], ['↔', '&harr;', '&#8596;']
      ]);
    }
  });

  T.register({
    id: 'doc-ports', name: '常用端口速查', cat: '文档速查', icon: ':80',
    desc: '常见服务端口与协议说明',
    run() {
      return table('常用端口', [
        ['端口', '服务', '说明'],
        ['20/21', 'FTP', '文件传输（数据/控制）'],
        ['22', 'SSH', '安全远程登录'],
        ['23', 'Telnet', '远程登录（明文）'],
        ['25', 'SMTP', '邮件发送'],
        ['53', 'DNS', '域名解析'],
        ['67/68', 'DHCP', '动态地址分配'],
        ['80', 'HTTP', '网页'],
        ['110', 'POP3', '邮件接收'],
        ['123', 'NTP', '时间同步'],
        ['143', 'IMAP', '邮件收取'],
        ['443', 'HTTPS', '加密网页'],
        ['465', 'SMTPS', '加密邮件发送'],
        ['514', 'Syslog', '系统日志'],
        ['587', 'SMTP', '邮件提交'],
        ['6379', 'Redis', '缓存数据库'],
        ['3306', 'MySQL', '数据库'],
        ['5432', 'PostgreSQL', '数据库'],
        ['27017', 'MongoDB', '数据库'],
        ['3389', 'RDP', '远程桌面'],
        ['8080', 'HTTP 备用', '常用代理/开发端口'],
        ['8443', 'HTTPS 备用', '常用代理/开发端口']
      ]);
    }
  });

  T.register({
    id: 'doc-headers', name: 'HTTP 请求头速查', cat: '文档速查', icon: 'H',
    desc: '常见请求头与响应头字段说明',
    run() {
      return table('HTTP 头字段', [
        ['字段', '方向', '说明'],
        ['Host', '请求', '目标主机与端口'],
        ['User-Agent', '请求', '客户端标识'],
        ['Accept', '请求', '可接受的响应类型'],
        ['Accept-Encoding', '请求', '可用压缩算法'],
        ['Accept-Language', '请求', '偏好语言'],
        ['Authorization', '请求', '认证凭据'],
        ['Cookie', '请求', '会话 Cookie'],
        ['Referer', '请求', '来源页面'],
        ['Content-Type', '双向', '请求体/响应体 MIME'],
        ['Content-Length', '双向', ' body 字节数'],
        ['Cache-Control', '双向', '缓存策略'],
        ['Connection', '双向', '连接管理'],
        ['Origin', '请求', '跨域来源'],
        ['Set-Cookie', '响应', '服务端写入 Cookie'],
        ['Location', '响应', '重定向目标'],
        ['Server', '响应', '服务端标识'],
        ['Content-Encoding', '响应', '响应压缩方式'],
        ['Access-Control-Allow-Origin', '响应', '跨域允许来源']
      ]);
    }
  });

  T.register({
    id: 'doc-colors', name: 'Web 安全色与命名色', cat: '文档速查', icon: '◉',
    desc: 'CSS 常用命名色与 HEX 值',
    run() {
      const colors = {
        black: '#000000', white: '#FFFFFF', red: '#FF0000', lime: '#00FF00', blue: '#0000FF', yellow: '#FFFF00', cyan: '#00FFFF', magenta: '#FF00FF',
        gray: '#808080', silver: '#C0C0C0', maroon: '#800000', olive: '#808000', green: '#008000', purple: '#800080', teal: '#008080', navy: '#000080',
        orange: '#FFA500', pink: '#FFC0CB', gold: '#FFD700', violet: '#EE82EE', indigo: '#4B0082', brown: '#A52A2A', coral: '#FF7F50', tomato: '#FF6347',
        dodgerblue: '#1E90FF', royalblue: '#4169E1', skyblue: '#87CEEB', turquoise: '#40E0D0', orchid: '#DA70D6', crimson: '#DC143C', slateblue: '#6A5ACD'
      };
      return table('CSS 命名色', [['名称', 'HEX']].concat(Object.entries(colors).map(([k, v]) => [k, v])));
    }
  });

  T.register({
    id: 'doc-morse-map', name: '摩斯电码对照表', cat: '文档速查', icon: '·−',
    desc: '字母、数字与标点的摩斯码',
    run() {
      return table('摩斯电码', [
        ['A .-', 'B -...', 'C -.-.', 'D -..'], ['E .', 'F ..-.', 'G --.', 'H ....'],
        ['I ..', 'J .---', 'K -.-', 'L .-..'], ['M --', 'N -.', 'O ---', 'P .--.'],
        ['Q --.-', 'R .-.', 'S ...', 'T -'], ['U ..-', 'V ...-', 'W .--', 'X -..-'], ['Y -.--', 'Z --..'],
        ['0 -----', '1 .----', '2 ..---', '3 ...--'], ['4 ....-', '5 .....', '6 -....', '7 --...'], ['8 ---..', '9 ----.'],
        ['. .-.-.-', ', --..--', '? ..--..', '! -.-.--'], ['/ -..-.', '@ .--.-.', '- -....-']
      ]);
    }
  });
})(window.TB);
