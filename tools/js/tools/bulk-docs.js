/* 批量补齐 · 文档速查 60 项（离线可查） */
(function (T) {
  function doc(id, name, desc, icon, content) {
    T.register({
      id: 'doc-' + id, name, cat: '文档速查', desc: desc || '本地速查表，输入关键词可筛选', icon: icon || '▤',
      run(input) {
        const kw = String(input || '').trim().toLowerCase();
        const lines = String(content).split('\n');
        if (!kw) return lines.join('\n');
        const hit = lines.filter(l => l.toLowerCase().includes(kw));
        if (!hit.length) return '未找到与「' + input + '」相关的条目。\n\n' + lines.slice(0, 20).join('\n');
        return '找到 ' + hit.length + ' 条：\n' + hit.join('\n');
      }
    });
  }
  const L = arr => arr.join('\n');

  doc('html-char', 'HTML 特殊字符表', '常用 HTML 字符与实体对照', '&<>', L([
    '字符  实体        说明',
    '<     &lt;       小于号',
    '>     &gt;       大于号',
    '&     &amp;      和号',
    '"     &quot;     双引号',
    "'     &apos;     单引号",
    '      &nbsp;     不换行空格',
    '©     &copy;     版权',
    '®     &reg;      注册商 标',
    '™     &trade;    商标',
    '€     &euro;     欧元',
    '¥     &yen;      日元/人民币',
    '£     &pound;    英镑',
    '§     &sect;     章节',
    '¶     &para;     段落',
    '±     &plusmn;   正负号',
    '×     &times;    乘号',
    '÷     &divide;   除号',
    '°     &deg;      度',
    '← → ↑ ↓  &larr; &rarr; &uarr; &darr;',
    '★ ☆ ♥ ♠ ♣ ♦  &starf; &star; &hearts; &spades; &clubs; &diams;'
  ]));
  doc('keyboard-symbol', '键盘符号中英文名称大全', '键盘符号名称速查', '⌨', L([
    '`  反引号 backtick        ~  波浪号 tilde',
    '!  感叹号 exclamation     @  at 符号',
    '#  井号 hash              $  美元符号 dollar',
    '%  百分号 percent         ^  脱字符 caret',
    '&  和号 ampersand         *  星号 asterisk',
    '(  左括号 parenthesis     )  右括号 parenthesis',
    '-  连字符 hyphen          _  下划线 underscore',
    '=  等号 equals            +  加号 plus',
    '[  左方括号 bracket       ]  右方括号 bracket',
    '{  左花括号 brace         }  右花括号 brace',
    '\\ 反斜杠 backslash        |  竖线 pipe',
    ';  分号 semicolon         :  冒号 colon',
    "' 单引号 apostrophe       \" 双引号 quotation",
    ',  逗号 comma             .  句点 period',
    '/  斜杠 slash             ?  问号 question',
    '<  小于 less than         >  大于 greater than',
    'Tab 制表符  Enter 回车  Shift 上档  Ctrl 控制  Alt 换档  Esc 退出'
  ]));
  doc('http-header', 'HTTP 请求/响应头对照表', '常见 Header 用途速查', 'HD', L([
    '请求头：',
    'Host                 目标主机',
    'User-Agent           客户端标识',
    'Accept               可接受的响应类型',
    'Accept-Encoding      可接受的内容编码 gzip, deflate, br',
    'Accept-Language      可接受的语言',
    'Authorization        认证凭证 Bearer/Basic',
    'Cookie               会话 Cookie',
    'Referer              来源页面',
    'Content-Type         请求体 MIME 类型',
    'Content-Length       请求体字节数',
    'Cache-Control        缓存策略 no-cache / max-age',
    'If-None-Match        条件请求 ETag',
    'If-Modified-Since    条件请求修改时间',
    'Origin               跨域来源',
    'X-Requested-With     AJAX 标识',
    '响应头：',
    'Content-Type         响应体类型',
    'Content-Length       响应体长度',
    'Content-Encoding     响应压缩方式',
    'Set-Cookie           设置 Cookie',
    'Location             重定向目标',
    'ETag                 资源版本标识',
    'Last-Modified        最后修改时间',
    'Cache-Control        缓存控制',
    'Access-Control-Allow-Origin   CORS 允许的源',
    'Strict-Transport-Security     HSTS',
    'X-Frame-Options               防点击劫持',
    'X-Content-Type-Options        nosniff'
  ]));
  doc('http-method', 'HTTP 请求方法对照表', 'GET/POST/PUT 等方法语义', '⇄', L([
    'GET      获取资源，安全且幂等',
    'HEAD     获取响应头，无响应体',
    'POST     提交数据，创建资源，非幂等',
    'PUT      整体更新资源，幂等',
    'PATCH    局部更新资源',
    'DELETE   删除资源，幂等',
    'OPTIONS  查询支持的方法（预检）',
    'TRACE    回显请求，用于诊断',
    'CONNECT  建立隧道，常用于代理',
    '常见搭配：GET 查询 / POST 新增 / PUT 全量更新 / PATCH 部分更新 / DELETE 删除'
  ]));
  doc('eascii', 'EASCII 码对照表', '扩展 ASCII 128-255', 'Æ', (() => { let s = '十进制  十六进制  字符\n'; for (let i = 128; i < 256; i++) s += String(i).padEnd(7) + '0x' + i.toString(16).toUpperCase().padStart(2, '0').padEnd(10) + String.fromCharCode(i) + '\n'; return s; })());
  doc('html-xml-escape', 'HTML/XML 转义字符表', 'XML 与 HTML 通用转义', '<>', L([
    '&     &amp;     和号',
    '<     &lt;      小于',
    '>     &gt;      大于',
    '"     &quot;    双引号',
    "'     &apos;    单引号（XML 必须）",
    '注意：XML 中 &apos; 与 &quot; 均原生支持；HTML 中建议使用 &amp; 等。'
  ]));
  doc('js-escape', 'JavaScript 转义字符表', '字符串中的转义序列', '\\n', L([
    '\\n    换行        \\r    回车',
    '\\t    制表符      \\b    退格',
    '\\f    换页        \\v    垂直制表',
    '\\0    NUL         \\x41 十六进制字符 A',
    '\\u4F60 Unicode 字符 你',
    '\\u{1F600}        Unicode 码点 emoji',
    "\\'     单引号      \\\"    双引号",
    '\\\\    反斜杠      \\/    斜杠（用于 JSON）'
  ]));
  doc('gb2312', 'GB2312 常用汉字编码区', '区位码与编码范围速查', '汉', L([
    'GB2312 将汉字分为 94 区 × 94 位。',
    '一级汉字：16-55 区，按拼音排序，共 3755 字',
    '二级汉字：56-87 区，按部首排序，共 3008 字',
    '符号区：01-09 区（标点、数字、希腊字母、日文假名等）',
    '自定义区：88-94 区',
    '区位码转机内码：区码 + 0xA0，位码 + 0xA0',
    '例如「啊」区位 1601 → 机内码 0xB0A1',
    '常用部首区：56-87 区按笔画与部首排列'
  ]));
  doc('code-priority', '运算符优先级对照表', '主流语言运算符优先级', '>!', L([
    '优先级从高到低（C/Java/JS 类似）：',
    '1  () [] .  ?.  成员/调用',
    '2  ++ -- ! ~ + -  一元',
    '3  * / %',
    '4  + -',
    '5  << >> >>>',
    '6  < <= > >= instanceof in',
    '7  == != === !==',
    '8  &',
    '9  ^',
    '10 |',
    '11 &&',
    '12 ||',
    '13 ??  空值合并',
    '14 ? :  三目',
    '15 = += -= *= /= %=  赋值',
    'Python 差异：not > and > or；** 高于一元负号（右侧 -2**2 = -4）'
  ]));
  doc('special-symbol', '特殊符号大全', '常用符号与 Unicode 码点', '✦', L([
    '※ § ¶ † ‡ • ‣ ‧ ‰ ‱ ′ ″ ‴',
    '℃ ℉ № ℅ ℆ ℓ ℔ Ω μ π ∑ ∏ √ ∞',
    '← ↑ → ↓ ↔ ↕ ↖ ↗ ↘ ↙ ⇄ ⇅',
    '★ ☆ ☆ ✦ ✧ ✩ ✪ ✫ ✬ ✭ ✮ ✯ ✰',
    '♠ ♣ ♥ ♦ ♤ ♧ ♡ ♢',
    '✓ ✔ ✕ ✖ ✗ ✘',
    '→ U+2192   ★ U+2605   ♥ U+2665   © U+00A9   ® U+00AE'
  ]));
  doc('wechat-component', '微信小程序组件说明表', '常用组件与属性速查', '微', L([
    'view         视图容器，类似 div',
    'text         文本，支持 selectable / decode',
    'image        图片，mode 控制缩放裁剪',
    'button       按钮，open-type 支持授权/分享/客服',
    'input        输入框，type/text/password/number',
    'textarea     多行输入',
    'scroll-view  可滚动区域，scroll-x/scroll-y',
    'swiper       轮播，indicator-dots / autoplay',
    'picker       选择器，mode=selector/time/date/region',
    'navigator    页面链接，open-type=navigate/redirect/switchTab',
    'canvas       画布',
    'web-view     承载网页',
    'form         表单，bindsubmit 提交',
    'checkbox / radio / switch  表单控件',
    'rich-text    富文本渲染'
  ]));
  doc('emoji', '常用 Emoji 表情符号', '分类 Emoji 速查', '☺', L([
    '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌',
    '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💞 💓 💗 💖',
    '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👊 ✊ 👐 🙌 👏 🙏',
    '🎉 🎊 🎂 🎁 🎈 🎄 🎆 🎇 ✨ 🔥 💫 ⭐ 🌟',
    '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸',
    '🍎 🍊 🍋 🍉 🍇 🍓 🍑 🥝 🍅 🥑 🌽 🍞 🧀 ☕',
    '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🏸 🚀 ✈️ 🚗 🚕 🚌 🚲'
  ]));
  doc('special-symbol-2019', '常用特殊符号大全', '排版与装饰符号', '❖', L([
    '→ ← ↑ ↓ ↔ ↕ ⇢ ⇠ ⇡ ⇣',
    '─ │ ┌ ┐ └ ┘ ├ ┤ ┬ ┴ ┼',
    '═ ║ ╔ ╗ ╚ ╝ ╠ ╣ ╦ ╩ ╬',
    '★ ☆ ✦ ✧ ✪ ✫ ✬ ✭ ✮ ✯',
    '● ○ ◉ ◎ ◐ ◑ ◒ ◓ ◆ ◇ ■ □ ▲ △ ▼ ▽',
    'Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ Ⅶ Ⅷ Ⅸ Ⅹ',
    '①②③④⑤⑥⑦⑧⑨⑩ ⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽'
  ]));
  doc('js-cdn', 'JS CDN 公共库', '常用前端库 CDN 地址', 'CDN', L([
    'jQuery     https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js',
    'Vue 3      https://cdn.jsdelivr.net/npm/vue@3/dist/vue.global.prod.js',
    'React      https://cdn.jsdelivr.net/npm/react@18/umd/react.production.min.js',
    'ReactDOM   https://cdn.jsdelivr.net/npm/react-dom@18/umd/react-dom.production.min.js',
    'axios      https://cdn.jsdelivr.net/npm/axios/dist/axios.min.js',
    'lodash     https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js',
    'dayjs      https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js',
    'Chart.js   https://cdn.jsdelivr.net/npm/chart.js',
    'Tailwind   https://cdn.tailwindcss.com',
    'Bootstrap  https://cdn.jsdelivr.net/npm/bootstrap@5/dist/css/bootstrap.min.css',
    '提示：本工具箱完全离线，不加载任何 CDN。'
  ]));
  doc('public-dns', '公共 DNS 列表', '常用 DNS 服务器地址', 'DNS', L([
    '114DNS        114.114.114.114 / 114.114.115.115',
    '阿里 DNS      223.5.5.5 / 223.6.6.6',
    '腾讯 DNSPod   119.29.29.29',
    '百度 DNS      180.76.76.76',
    'Google DNS    8.8.8.8 / 8.8.4.4',
    'Cloudflare    1.1.1.1 / 1.0.0.1',
    'OpenDNS       208.67.222.222 / 208.67.220.220',
    'Quad9         9.9.9.9',
    'IPv6 阿里     2400:3200::1',
    'IPv6 Cloudflare 2606:4700:4700::1111'
  ]));
  doc('webui-cdn', '前端 CDN 资源库', 'UI 框架与字体资源', 'UI', L([
    'Bootstrap Icons  https://cdn.jsdelivr.net/npm/bootstrap-icons@1/font/bootstrap-icons.css',
    'Font Awesome     https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
    'Element Plus     https://cdn.jsdelivr.net/npm/element-plus/dist/index.css',
    'Layui            https://cdn.jsdelivr.net/npm/layui@2/dist/css/layui.css',
    'Google Fonts     https://fonts.googleapis.com/css2?family=Noto+Sans+SC',
    'Iconfont         https://at.alicdn.com/t/font_xxx.css',
    'Animate.css      https://cdn.jsdelivr.net/npm/animate.css@4/animate.min.css',
    'Swiper           https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css'
  ]));
  doc('mimetype', 'MIME 类型对照表', '常见文件格式 MIME', 'MIME', L([
    'text/html            HTML',
    'text/css             CSS',
    'text/plain           纯文本',
    'text/javascript      JS',
    'application/json     JSON',
    'application/xml      XML',
    'application/pdf      PDF',
    'application/zip      ZIP',
    'application/gzip     GZIP',
    'application/octet-stream 二进制流',
    'application/wasm     WebAssembly',
    'image/png            PNG',
    'image/jpeg           JPG',
    'image/gif            GIF',
    'image/webp           WebP',
    'image/svg+xml        SVG',
    'image/x-icon         ICO',
    'audio/mpeg           MP3',
    'audio/wav            WAV',
    'video/mp4            MP4',
    'video/webm           WebM',
    'font/woff2           WOFF2'
  ]));
  doc('base64-doc', 'Base64 编码对照表', 'Base64 索引与字符映射', '64', L([
    '索引 0-25   A B C D E F G H I J K L M N O P Q R S T U V W X Y Z',
    '索引 26-51  a b c d e f g h i j k l m n o p q r s t u v w x y z',
    '索引 52-61  0 1 2 3 4 5 6 7 8 9',
    '索引 62     +',
    '索引 63     /',
    '填充       =',
    'URL 安全变体：+ → -，/ → _，省略填充 =',
    '每 3 字节 → 4 字符；末尾不足用 = 补齐。'
  ]));
  doc('html-entity', 'HTML 字符实体大全', '常用命名实体', 'ENT', L([
    '&nbsp;  空格      &amp;   和号       &lt;   小于',
    '&gt;    大于      &quot;  双引号     &apos; 单引号',
    '&copy;  ©         &reg;   ®          &trade; ™',
    '&euro;  €         &pound; £          &yen;  ¥',
    '&cent;  ¢         &sect;  §          &para; ¶',
    '&deg;   °         &plusmn; ±         &times; ×',
    '&divide; ÷        &frac12; ½         &sup2;  ²',
    '&larr;  ←         &rarr;  →          &uarr; ↑',
    '&hearts; ♥        &spades; ♠         &clubs; ♣',
    '&alpha; α         &beta;  β          &pi;   π',
    '&infin; ∞         &ne;    ≠          &le;   ≤'
  ]));
  doc('html-font', '网页常用字体参考', '系统字体栈与中文字体', 'Aa', L([
    '无衬线：system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    '中文黑体："PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    '中文宋体："Songti SC", SimSun, "Noto Serif CJK SC", serif',
    '等宽：ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace',
    '衬线：Georgia, "Times New Roman", "Noto Serif SC", serif',
    '思源黑体：Source Han Sans / Noto Sans CJK',
    '阿里巴巴普惠体：Alibaba PuHuiTi',
    'HarmonyOS Sans / 小米 MiSans / OPPO Sans',
    '提示：优先使用系统字体，避免字体文件体积与许可问题。'
  ]));
  doc('composer-pkg', 'Composer 国内镜像', 'PHP 包管理镜像源', 'PHP', L([
    '阿里云      https://mirrors.aliyun.com/composer/',
    '腾讯云      https://mirrors.cloud.tencent.com/composer/',
    '华为云      https://repo.huaweicloud.com/repository/php/',
    '配置命令：composer config -g repos.packagist composer https://mirrors.aliyun.com/composer/',
    '取消配置：composer config -g --unset repos.packagist'
  ]));
  doc('npm-pkg', 'npm 国内镜像', 'Node 包管理镜像源', 'npm', L([
    '淘宝 npmmirror   https://registry.npmmirror.com',
    '腾讯云           https://mirrors.cloud.tencent.com/npm/',
    '华为云           https://repo.huaweicloud.com/repository/npm/',
    '临时使用：npm install --registry=https://registry.npmmirror.com',
    '永久配置：npm config set registry https://registry.npmmirror.com',
    '查看当前：npm config get registry'
  ]));
  doc('pip-pkg', 'pip 国内镜像', 'Python 包管理镜像源', 'py', L([
    '阿里云      https://mirrors.aliyun.com/pypi/simple/',
    '清华 TUNA   https://pypi.tuna.tsinghua.edu.cn/simple',
    '腾讯云      https://mirrors.cloud.tencent.com/pypi/simple',
    '华为云      https://repo.huaweicloud.com/repository/pypi/simple',
    '临时使用：pip install -i https://pypi.tuna.tsinghua.edu.cn/simple requests',
    '永久配置：pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple'
  ]));
  doc('gem-pkg', 'Gem 国内镜像', 'Ruby 包管理镜像源', 'gem', L([
    'Ruby China   https://gems.ruby-china.com',
    '阿里云       https://mirrors.aliyun.com/rubygems/',
    '腾讯云       https://mirrors.cloud.tencent.com/rubygems/',
    '查看源：gem sources',
    '添加源：gem sources --add https://gems.ruby-china.com',
    '删除源：gem sources --remove https://rubygems.org'
  ]));
  doc('maven-pkg', 'Maven 国内镜像', 'Java 依赖仓库镜像', 'MVN', L([
    '阿里云      https://maven.aliyun.com/repository/public',
    '腾讯云      https://mirrors.cloud.tencent.com/nexus/repository/maven-public/',
    '华为云      https://repo.huaweicloud.com/repository/maven/',
    'settings.xml 配置：',
    '<mirror><id>aliyun</id><mirrorOf>*</mirrorOf><url>https://maven.aliyun.com/repository/public</url></mirror>'
  ]));
  doc('ip6-dns', 'IPv6 公共 DNS', 'IPv6 DNS 服务器地址', 'v6', L([
    '阿里 DNS      2400:3200::1 / 2400:3200:baba::1',
    'CNNIC        2001:dc7:1000::1',
    'Cloudflare   2606:4700:4700::1111 / 2606:4700:4700::1001',
    'Google       2001:4860:4860::8888 / 2001:4860:4860::8844',
    'Quad9        2620:fe::fe',
    'OpenDNS      2620:0:ccc::2 / 2620:0:ccd::2'
  ]));
  doc('layui-icon', 'Layui 图标速查', 'layui 字体图标类名', '▣', L([
    'layui-icon-heart-fill  实心爱心',
    'layui-icon-username    用户',
    'layui-icon-password    密码',
    'layui-icon-email       邮件',
    'layui-icon-search      搜索',
    'layui-icon-home        首页',
    'layui-icon-set         设置',
    'layui-icon-delete      删除',
    'layui-icon-edit        编辑',
    'layui-icon-add-1       增加',
    'layui-icon-download-circle  下载',
    'layui-icon-loading     加载'
  ]));
  doc('bootstrap-icon', 'Bootstrap 图标速查', 'Bootstrap Icons 类名', '◈', L([
    'bi-alarm          闹钟',
    'bi-bag            购物袋',
    'bi-bell           铃铛',
    'bi-bookmark       书签',
    'bi-calendar       日历',
    'bi-camera         相机',
    'bi-check-circle   成功',
    'bi-clock          时钟',
    'bi-download       下载',
    'bi-envelope       信封',
    'bi-gear           设置',
    'bi-heart          爱心',
    'bi-house          首页',
    'bi-info-circle    信息',
    'bi-lightning      闪电',
    'bi-list           列表',
    'bi-lock           锁',
    'bi-moon           月亮',
    'bi-person         用户',
    'bi-play-circle    播放',
    'bi-search         搜索',
    'bi-star           星标',
    'bi-sun            太阳',
    'bi-trash          删除',
    'bi-upload         上传',
    'bi-wifi           WiFi'
  ]));
  doc('magic-bytes', 'Magic Bytes 文件头对照表', '按文件头识别文件类型', '0x', L([
    'FF D8 FF              JPEG',
    '89 50 4E 47            PNG',
    '47 49 46 38            GIF',
    '52 49 46 46 ... 57 45 42 50   WebP',
    '42 4D                  BMP',
    '50 4B 03 04            ZIP / DOCX / XLSX / PPTX',
    '25 50 44 46            PDF',
    '1F 8B                  GZIP',
    '42 5A 68               BZIP2',
    'FD 37 7A 58 5A 00      XZ',
    '7F 45 4C 46            ELF',
    '4D 5A                  PE / EXE / DLL',
    '50 4B 03 04 ... 6F 64 74   ODT/ODS',
    'D0 CF 11 E0 A1 B1 1A E1   老版 Office (DOC/XLS/PPT)',
    '00 00 01 00            ICO',
    '4F 67 67 53            OGG',
    '49 44 33 / 49 44 32    MP3 (ID3)'
  ]));
  doc('php-manual', 'PHP 常用函数速查', '高频 PHP 函数与用法', 'PHP', L([
    '字符串：strlen mb_strlen strpos substr str_replace explode implode trim sprintf',
    '数组：count array_map array_filter array_reduce array_merge array_keys array_values in_array',
    'JSON：json_encode json_decode JSON_UNESCAPED_UNICODE',
    '时间：time date strtotime DateTime format',
    '文件：file_get_contents file_put_contents fopen fwrite fclose scandir is_dir',
    '请求：$_GET $_POST $_SERVER $_FILES $_SESSION $_COOKIE',
    '数据库：PDO mysqli_query mysqli_fetch_assoc prepare execute',
    '加密：md5 sha1 password_hash password_verify hash_hmac openssl_encrypt',
    '正则：preg_match preg_match_all preg_replace',
    '错误：try/catch throw Exception error_log'
  ]));
  doc('yii-rule', 'Yii2 常用验证规则', 'Model rules 速查', 'Yii', L([
    "['name', 'required']          必填",
    "['email', 'email']           邮箱格式",
    "['age', 'integer', 'min' => 1, 'max' => 120]  整数范围",
    "['title', 'string', 'max' => 255]   字符串长度",
    "['password', 'string', 'min' => 6]",
    "['status', 'in', 'range' => [0, 1]]",
    "['username', 'unique', 'targetClass' => User::class]",
    "['username', 'match', 'pattern' => '/^[a-z]\\w+$/i']",
    "['date', 'date', 'format' => 'php:Y-m-d']",
    "['file', 'file', 'extensions' => ['png', 'jpg'], 'maxSize' => 1024*1024]",
    "['created_at', 'safe']        允许批量赋值",
    "['field', 'compare', 'compareAttribute' => 'field2']"
  ]));
  doc('element-periodic', '元素周期表前 36 号元素', '常用化学元素符号与名称', 'He', L([
    '1 H 氢   2 He 氦  3 Li 锂  4 Be 铍  5 B 硼',
    '6 C 碳   7 N 氮   8 O 氧   9 F 氟   10 Ne 氖',
    '11 Na 钠  12 Mg 镁  13 Al 铝  14 Si 硅  15 P 磷',
    '16 S 硫  17 Cl 氯  18 Ar 氩  19 K 钾  20 Ca 钙',
    '21 Sc 钪  22 Ti 钛  23 V 钒  24 Cr 铬  25 Mn 锰',
    '26 Fe 铁  27 Co 钴  28 Ni 镍  29 Cu 铜  30 Zn 锌',
    '31 Ga 镓  32 Ge 锗  33 As 砷  34 Se 硒  35 Br 溴  36 Kr 氪'
  ]));
  doc('js-event', 'JavaScript 事件大全', 'DOM 事件速查', '⚡', L([
    '点击：click dblclick contextmenu mousedown mouseup mousemove mouseover mouseout',
    '键盘：keydown keypress keyup input',
    '表单：submit change focus blur reset invalid',
    '窗口：load DOMContentLoaded resize scroll unload beforeunload',
    '触摸：touchstart touchmove touchend touchcancel',
    '拖放：drag dragstart dragover drop dragend',
    '媒体：play pause ended timeupdate volumechange',
    '动画：animationstart animationend transitionend',
    '剪贴板：copy cut paste',
    '其他：wheel error abort select'
  ]));
  doc('php-function', 'PHP 函数参考表', '按类别列出常用函数', 'ƒ', L([
    '字符串：addslashes htmlspecialchars nl2br number_format parse_str str_pad str_repeat strrev strstr strip_tags',
    '数组：array_chunk array_column array_combine array_diff array_fill array_flip array_intersect array_pop array_push array_shift array_slice array_sort',
    '数学：abs ceil floor max min mt_rand pow round sqrt',
    '日期：checkdate date_default_timezone_get getdate localtime microtime strftime',
    '文件系统：basename chmod copy dirname file file_exists filemtime filesize fopen fread fwrite glob mkdir rename rmdir unlink',
    'JSON：json_encode json_decode json_last_error',
    'URL：base64_encode base64_decode parse_url rawurldecode urldecode urlencode http_build_query',
    '正则：preg_grep preg_quote preg_split',
    '会话：session_start session_destroy session_id'
  ]));
  doc('morse-doc', '摩斯电码对照表', '字母数字与标点', '·−', L([
    'A .-    B -...  C -.-.  D -..   E .     F ..-.',
    'G --.   H ....  I ..    J .---  K -.-   L .-..',
    'M --    N -.    O ---   P .--.  Q --.-  R .-.',
    'S ...   T -     U ..-   V ...-  W .--   X -..-',
    'Y -.--  Z --..',
    '0 ----- 1 .---- 2 ..--- 3 ...-- 4 ....-',
    '5 ..... 6 -.... 7 --... 8 ---.. 9 ----.',
    '. .-.-.-  , --..--  ? ..--..  ! -.-.--  / -..-.',
    '@ .--.-.  & .-...  : ---...  ; -.-.-.  ( -.--.  ) -.--.-'
  ]));
  doc('systemd', 'Systemd 入门速查', 'systemctl 常用命令', 'svc', L([
    'systemctl status nginx          查看服务状态',
    'systemctl start/stop/restart nginx  启动/停止/重启',
    'systemctl enable nginx          开机自启',
    'systemctl disable nginx         取消开机自启',
    'systemctl list-units --type=service  列出运行中服务',
    'systemctl list-unit-files       列出所有单元',
    'journalctl -u nginx -f          查看服务日志',
    'journalctl -u nginx --since today   今日日志',
    'systemctl daemon-reload         重载配置',
    'systemd-analyze blame           启动耗时分析',
    '单元文件位置：/etc/systemd/system/、/lib/systemd/system/'
  ]));
  doc('jquery', 'jQuery 常用 API', '选择器与事件速查', '$', L([
    '$(selector).text() / .html() / .val()   读写内容',
    '.attr() / .prop() / .data()            属性与数据',
    '.addClass() / .removeClass() / .toggleClass()',
    '.css() / .show() / .hide() / .fadeIn() / .slideUp()',
    '.on(event, fn) / .off() / .trigger()',
    '.click() / .change() / .submit()       快捷事件',
    '.each(fn) / .map(fn)',
    '.find() / .parent() / .children() / .siblings() / .closest()',
    '$.ajax({url, type, data, success, error})',
    '$.get() / $.post() / $.getJSON()',
    '$(document).ready(fn) / $(fn)'
  ]));
  doc('bootstrap', 'Bootstrap 5 组件速查', '栅格与组件类名', 'BS', L([
    '容器：container / container-fluid',
    '栅格：row + col-6 col-md-4 col-xl-3',
    '间距：m-3 mt-2 mx-auto p-4 pt-1',
    '颜色：text-primary bg-success text-danger bg-warning',
    '按钮：btn btn-primary btn-outline-danger btn-lg btn-sm',
    '卡片：card card-body card-title card-text',
    '表格：table table-striped table-hover table-bordered',
    '表单：form-control form-select form-check form-label',
    '导航：nav nav-tabs navbar navbar-expand-lg',
    '弹窗：modal fade + data-bs-toggle="modal"',
    '提示：alert alert-warning alert-dismissible',
    '徽章：badge bg-primary；圆角：rounded / rounded-circle',
    '显示：d-none d-md-block d-flex justify-content-center'
  ]));
  doc('vuejs', 'Vue 3 常用 API', '组合式与选项式速查', 'V', L([
    '创建应用：createApp(App).mount("#app")',
    '响应式：ref() reactive() computed() watch() watchEffect()',
    '生命周期：onMounted onUpdated onUnmounted',
    '模板：{{ msg }} v-bind: v-on:@ v-if v-for v-model v-show',
    '组件：defineProps defineEmits defineExpose',
    '内置：component slot keep-alive transition teleport',
    '状态：Pinia defineStore storeToRefs',
    '路由：createRouter createWebHistory useRouter useRoute',
    '选项式：data methods computed watch mounted',
    '工具：nextTick() toRefs() unref() shallowRef() markRaw()'
  ]));
  doc('jsonp', '什么是 JSONP', '跨域请求原理与示例', 'JP', L([
    'JSONP = JSON + Padding，利用 <script> 标签不受同源策略限制的特性。',
    '原理：前端定义回调函数 → 请求带 callback 参数 → 服务端返回 callback(数据) → 浏览器执行函数。',
    '前端示例：',
    'function cb(data){ console.log(data) }',
    'var s = document.createElement("script");',
    's.src = "https://api.example.com/data?callback=cb";',
    'document.body.appendChild(s);',
    '服务端返回：cb({"name":"test"});',
    '缺点：只支持 GET；无错误处理；存在 XSS 风险。',
    '现代替代：CORS、postMessage、WebSocket。'
  ]));
  doc('openqq', 'QQ 开放平台速查', '常用接入地址与术语', 'QQ', L([
    '开放平台：https://connect.qq.com',
    'OAuth2 授权：https://graph.qq.com/oauth2.0/authorize',
    '获取 token：https://graph.qq.com/oauth2.0/token',
    '获取 openid：https://graph.qq.com/oauth2.0/me',
    '获取用户信息：https://graph.qq.com/user/get_user_info',
    '术语：appid / appkey / openid / unionid / access_token / refresh_token',
    '注意：本工具箱不发起任何网络请求，此处仅作资料速查。'
  ]));
  doc('payweixin', '微信支付开发速查', '支付接口与签名要点', 'WX', L([
    '商户平台：https://pay.weixin.qq.com',
    'V3 API：https://api.mch.weixin.qq.com',
    '常用接口：/v3/pay/transactions/native（扫码）、/jsapi（公众号）、/app（App）',
    '签名：Authorization: WECHATPAY2-SHA256-RSA2048',
    '签名串：HTTP方法\nURL\n时间戳\n随机串\n请求体\n',
    '证书：商户 API 证书序列号 + 私钥签名；平台证书验签',
    '回调：需解密 resource（AES-256-GCM），并验签 Wechatpay-Signature',
    '金额单位：分（整数）',
    '注意：本工具箱不发起任何网络请求，仅作资料速查。'
  ]));
  doc('payweixinsl', '微信支付服务商速查', '服务商模式要点', 'WXP', L([
    '服务商平台：https://pay.weixin.qq.com/index.php/core/home/login',
    '接口区别：需传 sp_appid / sp_mchid / sub_appid / sub_mchid',
    '常用：/v3/pay/partner/transactions/native',
    '分账：/v3/profitsharing/orders',
    '退款：/v3/refund/domestic/refunds',
    '发起 Service Provider 模式需绑定子商户号',
    '注意：本工具箱不发起任何网络请求，仅作资料速查。'
  ]));
  doc('weixin-mini', '微信小程序 API 速查', '常用 API 与生命周期', '微', L([
    'wx.request / wx.uploadFile / wx.downloadFile',
    'wx.login / wx.getUserInfo / wx.getUserProfile',
    'wx.getStorageSync / wx.setStorageSync / wx.removeStorageSync',
    'wx.showToast / wx.showModal / wx.showLoading / wx.hideLoading',
    'wx.navigateTo / wx.redirectTo / wx.switchTab / wx.navigateBack',
    'wx.getLocation / wx.chooseImage / wx.previewImage',
    'wx.createCanvasContext / wx.createSelectorQuery',
    'App：onLaunch onShow onHide',
    'Page：onLoad onShow onReady onHide onUnload onPullDownRefresh onReachBottom',
    'Component：properties data observers lifetimes methods'
  ]));
  doc('taobao', '淘宝开放平台速查', 'TOP API 调用要点', 'TB', L([
    '开放平台：https://open.taobao.com',
    '网关：https://eco.taobao.com/router/rest',
    '公共参数：method app_key timestamp format v sign sign_method',
    '签名：MD5(appSecret + 参数拼接 + appSecret).toUpperCase()',
    '会话：session（用户授权 token）',
    '常用 API：taobao.item.get / taobao.items.onsale.get / taobao.trade.fullinfo.get',
    '注意：本工具箱不发起任何网络请求，仅作资料速查。'
  ]));
  doc('alipay', '支付宝开放平台速查', '开放接口与签名要点', 'AL', L([
    '开放平台：https://open.alipay.com',
    '网关：https://openapi.alipay.com/gateway.do',
    '公共参数：app_id method format charset sign_type timestamp sign',
    '签名：RSA2(SHA256withRSA)，私钥签名、支付宝公钥验签',
    '常用接口：alipay.trade.page.pay / alipay.trade.wap.pay / alipay.trade.query / alipay.trade.refund',
    '金额单位：元，字符串保留两位小数',
    '异步通知：notify_url，需验签并返回 success',
    '注意：本工具箱不发起任何网络请求，仅作资料速查。'
  ]));
  doc('alipay-store', '支付宝智慧门店速查', '门店与卡券接口', '店', L([
    '产品：智慧门店、会员卡、卡券、口碑',
    '常用：alipay.offline.market.shop.create / modify / query',
    '卡券：alipay.marketing.card.create / update / activate',
    '会员：alipay.user.member.query',
    '扫码：alipay.offline.market.shop.category.query',
    '注意：接口以官方文档为准，此处仅作关键词速查。'
  ]));
  doc('android-perm', 'Android 权限大全', '常用 Manifest 权限', 'Droid', L([
    'INTERNET             访问网络',
    'ACCESS_NETWORK_STATE 网络状态',
    'READ_EXTERNAL_STORAGE / WRITE_EXTERNAL_STORAGE  外部存储',
    'CAMERA               相机',
    'RECORD_AUDIO         录音',
    'ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION  定位',
    'READ_CONTACTS / WRITE_CONTACTS  通讯录',
    'SEND_SMS / RECEIVE_SMS  短信',
    'READ_PHONE_STATE     电话状态',
    'VIBRATE              振动',
    'WAKE_LOCK            保持唤醒',
    'FOREGROUND_SERVICE   前台服务',
    'POST_NOTIFICATIONS   通知（Android 13+）',
    'QUERY_ALL_PACKAGES   查询应用列表（受限）'
  ]));
  doc('what-is-json', '什么是 JSON', 'JSON 语法与规范要点', '{}', L([
    'JSON = JavaScript Object Notation，轻量级数据交换格式。',
    '数据类型：string number boolean null object array',
    '键必须是双引号包裹的字符串；字符串也必须使用双引号。',
    '不支持注释、尾逗号、单引号、undefined、函数。',
    '示例：{"name":"张三","age":18,"tags":["a","b"],"ok":true}',
    '与 JS 对象转换：JSON.parse() / JSON.stringify()',
    'MIME：application/json',
    'JSON5 / JSONC 是扩展格式，不是标准 JSON。'
  ]));
  doc('json-demo', '举个栗子：JSON 示例集', '各类结构的 JSON 样例', 'ex', L([
    '对象：{"id":1,"name":"张三","active":true}',
    '数组：[1,2,3,4,5]',
    '对象数组：[{"id":1,"name":"A"},{"id":2,"name":"B"}]',
    '嵌套：{"user":{"name":"A","addr":{"city":"深圳"}},"roles":["admin"]}',
    '空值：{"a":null,"b":false,"c":0,"d":""}',
    '转义：{"text":"第一行\\n第二行","quote":"\\"引号\\""}',
    '日期建议：{"createdAt":"2026-12-01T14:00:00Z"}',
    '数字精度：超过 2^53 的整数建议用字符串表示。'
  ]));
  doc('web-interface', 'JSON API 免费接口', '可用于测试的公开接口清单', 'API', L([
    'JSONPlaceholder   https://jsonplaceholder.typicode.com/todos/1',
    'GitHub API        https://api.github.com/users/octocat',
    '天气示例          https://wttr.in/beijing?format=j1',
    '汇率示例          https://open.er-api.com/v6/latest/CNY',
    '随机用户          https://randomuser.me/api/',
    'IP 查询           https://ipapi.co/json/',
    '提示：本工具箱离线运行，不会请求以上地址；此处仅作开发资料速查。'
  ]));
  doc('regex-tutorial', '正则表达式 30 分钟入门', '常用语法速查', '.*', L([
    '字符类：\\d 数字  \\w 单词字符  \\s 空白  . 任意字符',
    '否定：\\D \\W \\S  [^abc]',
    '量词：* 0+  + 1+  ? 0/1  {n} {n,} {n,m}',
    '贪婪与懒惰：*? +? ?? {}?',
    '位置：^ 开头  $ 结尾  \\b 单词边界',
    '分组：(abc)  (?:abc) 非捕获  (?<name>abc) 命名',
    '或：a|b',
    '反向引用：\\1  (?P=name)',
    '标志：i 忽略大小写  g 全局  m 多行  s 点匹配换行  u Unicode',
    '常用：手机号 ^1[3-9]\\d{9}$',
    '邮箱 ^[\\w.-]+@[\\w.-]+\\.[a-zA-Z]{2,}$',
    '日期 ^\\d{4}-\\d{2}-\\d{2}$'
  ]));
  doc('http-state', 'HTTP 状态码查询', '1xx-5xx 完整对照', '200', L([
    '100 Continue 继续    101 Switching Protocols 切换协议',
    '200 OK 成功    201 Created 已创建    202 Accepted 已接受',
    '204 No Content 无内容    206 Partial Content 部分内容',
    '301 Moved Permanently 永久重定向',
    '302 Found 临时重定向    303 See Other',
    '304 Not Modified 未修改（缓存）',
    '307 Temporary Redirect    308 Permanent Redirect',
    '400 Bad Request 请求错误    401 Unauthorized 未认证',
    '403 Forbidden 禁止    404 Not Found 未找到',
    '405 Method Not Allowed    406 Not Acceptable',
    '408 Request Timeout    409 Conflict 冲突',
    '410 Gone 已删除    413 Payload Too Large',
    '415 Unsupported Media Type    422 Unprocessable Entity',
    '429 Too Many Requests 限流',
    '500 Internal Server Error 服务器错误',
    '501 Not Implemented    502 Bad Gateway',
    '503 Service Unavailable    504 Gateway Timeout'
  ]));
  doc('ascii', 'ASCII 码对照表', '0-127 完整字符表', 'ASCII', (() => { let s = '十进制 十六进制 字符  控制/说明\n'; const names = { 0: 'NUL', 1: 'SOH', 2: 'STX', 3: 'ETX', 4: 'EOT', 5: 'ENQ', 6: 'ACK', 7: 'BEL', 8: 'BS', 9: 'TAB', 10: 'LF', 11: 'VT', 12: 'FF', 13: 'CR', 14: 'SO', 15: 'SI', 16: 'DLE', 17: 'DC1', 18: 'DC2', 19: 'DC3', 20: 'DC4', 21: 'NAK', 22: 'SYN', 23: 'ETB', 24: 'CAN', 25: 'EM', 26: 'SUB', 27: 'ESC', 28: 'FS', 29: 'GS', 30: 'RS', 31: 'US', 32: '空格', 127: 'DEL' }; for (let i = 0; i < 128; i++) s += String(i).padEnd(7) + ('0x' + i.toString(16).toUpperCase().padStart(2, '0')).padEnd(10) + (i >= 32 && i < 127 ? String.fromCharCode(i) : ' ').padEnd(6) + (names[i] || '') + '\n'; return s; })());
  doc('http-content', 'HTTP Content-Type 速查', '请求与响应内容类型', 'CT', L([
    'application/json                  JSON',
    'application/x-www-form-urlencoded 表单编码',
    'multipart/form-data              文件上传',
    'text/plain                        纯文本',
    'text/html                         HTML',
    'text/xml / application/xml        XML',
    'application/octet-stream          二进制',
    'image/png image/jpeg image/gif    图片',
    'Content-Type: application/json; charset=utf-8',
    '响应常见：text/html; charset=UTF-8'
  ]));
  doc('port', '常用端口解释', 'TCP/UDP 端口速查', '80', L([
    '20/21  FTP        文件传输',
    '22     SSH        安全登录',
    '23     Telnet     远程登录',
    '25     SMTP       邮件发送',
    '53     DNS        域名解析',
    '80     HTTP       网页',
    '110    POP3       邮件接收',
    '123    NTP        时间同步',
    '143    IMAP       邮件接收',
    '443    HTTPS      安全网页',
    '465/587 SMTPS     安全邮件',
    '3306   MySQL      数据库',
    '3389   RDP        远程桌面',
    '5432   PostgreSQL 数据库',
    '6379   Redis      缓存',
    '8080   HTTP 备用 / Tomcat',
    '8443   HTTPS 备用',
    '27017  MongoDB    数据库'
  ]));
})(window.TB);
