/* ============================================================
   Sky 房间统一加载动画
   在 <body> 起始处同步引入，第一时间铺满全屏遮住房间初始化过程。
   通过脚本标签上的 data-* 配置房间类型：
     <script src="/sky/js/sky-loading.js" data-kind="voice"
             data-title="语音厅" data-status="正在进入语音厅"
             data-glyph="🎙" data-sub="Sky Voice · 语音厅"></script>

   对外 API（window.SkyLoading）：
     done(key)      标记某个就绪项（需配合 window load），全部就绪后淡出
     hide(immediate) 请求淡出；默认尊重最短展示时间，immediate=true 立即淡出
     setStatus(text) 更新状态文案
     setTitle(text)  更新标题
     fail(text)      切换为错误态并保持显示（用于引擎加载失败等）
   ============================================================ */
(function () {
  'use strict';
  if (window.SkyLoading && window.SkyLoading.__skyShared) return;

  var script = document.currentScript;
  function attr(name, fallback) {
    var v = script && script.getAttribute(name);
    return (v === null || v === '') ? fallback : v;
  }

  var cfg = {
    kind: attr('data-kind', 'room'),
    title: attr('data-title', '星空房间'),
    status: attr('data-status', '正在进入房间'),
    glyph: attr('data-glyph', '✦'),
    sub: attr('data-sub', 'Sky Voice · 星空聊天室'),
    // 快速模式：仅 data-fast="1" 的页面启用（大厅 / 普通房间），其它页面保持原时序
    fast: /^(1|true)$/i.test(attr('data-fast', ''))
  };

  var MIN_SHOW = cfg.fast ? 650 : 1900;  // 最短展示时间：确保动画完整播放并盖住初始化
  var MAX_WAIT = cfg.fast ? 4000 : 10000; // 兜底：异常情况下最长展示时间
  var FADE = cfg.fast ? 260 : 700;       // 淡出时长，与 CSS --loading-fade 对齐

  var startAt = Date.now();
  var hideTimer = null;
  var hardTimer = null;
  var removed = false;
  var pageLoaded = false;
  // 就绪项：页面必须显式调用 done(key) 或 hide() 才淡出，
  // 从而保证加载动画完整盖住房间初始化过程（不会因 window load 提前消失）
  var readyKeys = {};

  var root = document.createElement('div');
  root.id = 'skyLoading';
  root.className = 'sky-loading';
  if (cfg.fast) {
    // 快速模式样式只挂在当前遮罩上：不改共享 CSS，也不影响其它房间页面
    root.classList.add('sky-ld-fast');
    var fastStyle = document.createElement('style');
    fastStyle.textContent =
      '.sky-loading.sky-ld-fast{--loading-fade:.26s}' +
      '.sky-ld-fast .sky-ld-title{animation-duration:.3s;animation-delay:.05s}' +
      '.sky-ld-fast .sky-ld-status{animation-duration:.3s;animation-delay:.1s}' +
      '.sky-ld-fast .sky-ld-bar{animation-duration:.3s;animation-delay:.15s}' +
      '.sky-ld-fast .sky-ld-sub{animation-duration:.3s;animation-delay:.2s}' +
      '.sky-ld-fast .sky-ld-bar span{animation-duration:.75s}' +
      '.sky-ld-fast .sky-ld-ring{animation-duration:1.2s}' +
      '.sky-ld-fast .sky-ld-halo{animation-duration:1.6s}' +
      '.sky-ld-fast .sky-ld-core{animation-duration:1.7s}' +
      '.sky-ld-fast .sky-ld-glyph{animation-duration:1.3s}' +
      '.sky-ld-fast .sky-ld-dots i{animation-duration:.55s}' +
      '.sky-ld-fast .sky-ld-orbit{animation-duration:3.2s}' +
      '.sky-ld-fast .sky-ld-sweep{animation-duration:3s}' +
      '.sky-ld-fast .sky-ld-dial{animation-duration:14s}';
    root.appendChild(fastStyle);
  }
  root.setAttribute('data-kind', cfg.kind);
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.innerHTML =
    '<div class="sky-ld-bg">' +
      '<div class="sky-ld-aurora sky-ld-aurora--1"></div>' +
      '<div class="sky-ld-aurora sky-ld-aurora--2"></div>' +
      '<div class="sky-ld-aurora sky-ld-aurora--3"></div>' +
      '<div class="sky-ld-stars"></div>' +
      '<div class="sky-ld-dust"></div>' +
      '<div class="sky-ld-shooting"></div>' +
      '<div class="sky-ld-vignette"></div>' +
    '</div>' +
    '<div class="sky-ld-stage">' +
      '<div class="sky-ld-sweep"></div>' +
      '<div class="sky-ld-halo"></div>' +
      '<div class="sky-ld-dial"></div>' +
      '<div class="sky-ld-rings">' +
        '<span class="sky-ld-ring sky-ld-ring--1"></span>' +
        '<span class="sky-ld-ring sky-ld-ring--2"></span>' +
        '<span class="sky-ld-ring sky-ld-ring--3"></span>' +
      '</div>' +
      '<div class="sky-ld-orbit"><i></i><i></i></div>' +
      '<div class="sky-ld-core"><span class="sky-ld-glyph"></span></div>' +
    '</div>' +
    '<div class="sky-ld-info">' +
      '<div class="sky-ld-title"></div>' +
      '<div class="sky-ld-status"><span class="sky-ld-status-text"></span><span class="sky-ld-dots"><i></i><i></i><i></i></span></div>' +
      '<div class="sky-ld-bar"><span></span></div>' +
      '<div class="sky-ld-sub"></div>' +
    '</div>';

  var glyphEl = root.querySelector('.sky-ld-glyph');
  var titleEl = root.querySelector('.sky-ld-title');
  var statusEl = root.querySelector('.sky-ld-status-text');
  var subEl = root.querySelector('.sky-ld-sub');

  glyphEl.textContent = cfg.glyph;
  titleEl.textContent = cfg.title;
  statusEl.textContent = cfg.status;
  subEl.textContent = cfg.sub;

  function mount() {
    var host = document.body || document.documentElement;
    if (host && !root.parentNode) host.appendChild(root);
  }

  /* 生成星点与流星 */
  function decorate() {
    var stars = root.querySelector('.sky-ld-stars');
    var count = window.innerWidth < 520 ? 64 : 118;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var s = document.createElement('i');
      s.className = 'sky-ld-star';
      var size = (Math.random() * 1.8 + 0.8).toFixed(2);
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 100).toFixed(2) + '%';
      s.style.opacity = (0.25 + Math.random() * 0.6).toFixed(2);
      s.style.animationDelay = (Math.random() * 3).toFixed(2) + 's';
      s.style.animationDuration = (1.8 + Math.random() * 2.6).toFixed(2) + 's';
      frag.appendChild(s);
    }
    stars.appendChild(frag);

    var dust = root.querySelector('.sky-ld-dust');
    var dustCount = window.innerWidth < 520 ? 12 : 20;
    var dustFrag = document.createDocumentFragment();
    for (var j = 0; j < dustCount; j++) {
      var p = document.createElement('i');
      var dSize = (1.5 + Math.random() * 2).toFixed(2);
      p.style.width = dSize + 'px';
      p.style.height = dSize + 'px';
      p.style.left = (Math.random() * 100).toFixed(2) + '%';
      p.style.animationDelay = (Math.random() * 12).toFixed(2) + 's';
      p.style.animationDuration = (9 + Math.random() * 8).toFixed(2) + 's';
      dustFrag.appendChild(p);
    }
    dust.appendChild(dustFrag);

    var shooting = root.querySelector('.sky-ld-shooting');
    var shots = [
      { top: '10%', left: '70%', delay: '1.2s' },
      { top: '32%', left: '90%', delay: '3.4s' },
      { top: '5%', left: '44%', delay: '5.8s' }
    ];
    shots.forEach(function (p) {
      var d = document.createElement('i');
      d.className = 'sky-ld-shoot';
      d.style.top = p.top;
      d.style.left = p.left;
      d.style.animationDelay = p.delay;
      shooting.appendChild(d);
    });
  }

  function clearTimers() {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (hardTimer) { clearTimeout(hardTimer); hardTimer = null; }
  }

  function fadeOut() {
    if (removed) return;
    removed = true;
    clearTimers();
    root.classList.add('sky-ld-out');
    setTimeout(function () {
      if (root.parentNode) root.parentNode.removeChild(root);
    }, FADE + 80);
  }

  function requestHide(immediate) {
    if (removed) return;
    if (hideTimer) return;
    var wait = immediate ? 0 : Math.max(0, MIN_SHOW - (Date.now() - startAt));
    hideTimer = setTimeout(fadeOut, wait);
  }

  function allReady() {
    if (!pageLoaded) return false;
    for (var k in readyKeys) { if (!readyKeys[k]) return false; }
    return true;
  }

  function hasKeys() {
    for (var k in readyKeys) { return true; }
    return false;
  }

  window.SkyLoading = {
    __skyShared: true,
    done: function (key) {
      if (key) readyKeys[key] = true;
      if (allReady()) requestHide();
    },
    hide: function (immediate) { requestHide(immediate === true); },
    setStatus: function (text) { if (text) statusEl.textContent = text; },
    setTitle: function (text) { if (text) titleEl.textContent = text; },
    fail: function (text) {
      clearTimers();
      root.classList.add('sky-ld-error');
      if (text) statusEl.textContent = text;
    }
  };

  decorate();
  mount();

  window.addEventListener('load', function () {
    pageLoaded = true;
    // 仅当业务方登记过就绪项时才由 load 触发淡出；
    // 未登记就绪项的页面（语音厅/直播厅/放映厅/3D）由业务的 hide() 显式关闭
    if (hasKeys() && allReady()) requestHide();
  });

  // 兜底：任何情况下都不会永久遮住页面
  hardTimer = setTimeout(function () { requestHide(true); }, MAX_WAIT);
})();
