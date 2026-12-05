/**
 * 烛火雨（Candle Rain）前端
 * ---------------------------------------------------------------
 * 职责：
 *  1. 房主点「烛火雨」卡片 → 弹出发起面板 → 调 /candle-rain/create
 *  2. 收到 candle_rain_start 广播 → 全屏飘落烛火动画
 *  3. 点击烛火 → 调 /candle-rain/grab → 抢到蜡烛
 *  4. 收到 candle_rain_grab 广播 → 飘屏显示「谁抢了多少」
 *  5. 进房时查一次 active，补看正在进行的烛火雨
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  var API_BASE = (window.API_BASE || '/sky/api');
  // 当前进行中的批次
  var current = null;
  // 飘落层 DOM
  var layer = null;
  // 倒计时句柄
  var countdownTimer = null;
  // 自动清理句柄
  var expireTimer = null;
  // 已点击过的批次（防本地连点，每人每批一次）
  var grabbedRainIds = {};

  // ========== 工具 ==========

  function getToken() {
    return localStorage.getItem('skyToken') || '';
  }
  function isGuest() {
    return localStorage.getItem('skyIsGuest') === 'true';
  }
  function getRoomId() {
    return window.currentRoomId
      || (new URLSearchParams(location.search)).get('room')
      || '';
  }
  function authHeaders() {
    var t = getToken();
    return t ? { 'Authorization': 'Bearer ' + t } : {};
  }

  // ========== 发起面板 ==========

  /** 打开发起弹窗（仅注册用户可发起） */
  function openCreate() {
    if (!getToken()) {
      if (window.SkyToast) SkyToast.show('请先登录', 'warning');
      return;
    }
    if (isGuest()) {
      if (window.SkyToast) SkyToast.show('游客无法发起烛火雨，请登录后再试', 'warning');
      return;
    }
    var overlay = document.getElementById('crCreateOverlay');
    if (overlay) overlay.classList.add('active');
    // 重置表单
    var totalInput = document.getElementById('crTotal');
    var countInput = document.getElementById('crCount');
    if (totalInput) totalInput.value = '50';
    if (countInput) countInput.value = '10';
    updatePreview();
  }

  function closeCreate() {
    var overlay = document.getElementById('crCreateOverlay');
    if (overlay) overlay.classList.remove('active');
  }

  /** 实时预览每个烛火含多少蜡烛（普通模式） */
  function updatePreview() {
    var total = parseInt(document.getElementById('crTotal') && document.getElementById('crTotal').value) || 0;
    var count = parseInt(document.getElementById('crCount') && document.getElementById('crCount').value) || 0;
    var type = document.querySelector('input[name="crType"]:checked');
    type = type ? type.value : 'normal';
    var preview = document.getElementById('crPreview');
    if (!preview) return;
    if (total < count || total < 1 || count < 1) {
      preview.textContent = '⚠️ 总额需 ≥ 个数';
      preview.style.color = '#ff6b6b';
      return;
    }
    if (type === 'lucky') {
      preview.textContent = '🎁 拼手气：每个烛火随机分配（1 ~ ' + Math.ceil(total * 0.6) + '）';
    } else {
      preview.textContent = '🕯️ 每个烛火约 ' + Math.floor(total / count) + ' 根';
    }
    preview.style.color = 'rgba(255,215,0,0.9)';
  }

  /** 确认发起 */
  async function confirmCreate() {
    var total = parseInt(document.getElementById('crTotal').value) || 0;
    var count = parseInt(document.getElementById('crCount').value) || 0;
    var typeEl = document.querySelector('input[name="crType"]:checked');
    var type = typeEl ? typeEl.value : 'normal';

    if (total < count || total < 1 || count < 1) {
      if (window.SkyToast) SkyToast.show('总额需不小于个数', 'warning');
      return;
    }

    var btn = document.getElementById('crConfirmBtn');
    if (btn) { btn.disabled = true; btn.textContent = '发起中…'; }

    try {
      var r = await fetch(API_BASE + '/candle-rain/create', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
        body: JSON.stringify({ roomId: getRoomId(), totalAmount: total, grabCount: count, rainType: type })
      });
      var d = await r.json();
      if (d.code === 200) {
        // 更新本地蜡烛显示
        if (window.FeaturePricing && typeof FeaturePricing._updateCandleDisplay === 'function') {
          FeaturePricing._updateCandleDisplay(d.data.candles);
        }
        closeCreate();
        if (window.SkyToast) SkyToast.success('烛火雨已发起，快叫大家来抢！');
      } else {
        if (window.SkyToast) SkyToast.show(d.message || '发起失败', 'warning');
      }
    } catch (e) {
      if (window.SkyToast) SkyToast.error('网络错误，发起失败');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔥 发起烛火雨'; }
    }
  }

  // ========== 飘落动画 ==========

  /**
   * 收到「烛火雨开始」广播，启动飘落动画
   * @param {object} rain { id, hostNickname, totalAmount, grabCount, rainType, perGrab, expiresAt }
   */
  function handleStart(rain) {
    if (!rain || !rain.id) return;
    // 已有进行中：先清理
    if (current && current.id !== rain.id) clearLayer();
    current = rain;
    renderLayer(rain);
  }

  /** 创建全屏飘落层 + 烛火元素 */
  function renderLayer(rain) {
    clearLayer();
    layer = document.createElement('div');
    layer.id = 'candleRainLayer';
    layer.className = 'candle-rain-layer';

    // 顶部信息条（含兜底领取按钮：没点到蜡烛的可以从这里领）
    var info = document.createElement('div');
    info.className = 'cr-info-bar';
    info.innerHTML = '<span class="cr-info-flame">🔥</span>'
      + '<span class="cr-info-text"><b>' + escapeHtml(rain.hostNickname || '房主') + '</b> 撒了 '
      + rain.totalAmount + ' 根蜡烛 · ' + rain.grabCount + ' 个烛火'
      + (rain.rainType === 'lucky' ? ' · 🎁拼手气' : '')
      + '</span>'
      + '<span class="cr-info-timer" id="crTimer">⏱</span>'
      + '<button class="cr-grab-btn" id="crGrabBtn" type="button">🕯️ 领取</button>';
    layer.appendChild(info);

    // 兜底领取按钮
    var grabBtn = info.querySelector('#crGrabBtn');
    if (grabBtn) {
      grabBtn.addEventListener('click', function () { onGrabClick(grabBtn, rain.id); });
    }

    // 烛火元素
    var count = Math.min(rain.grabCount, 40); // 上限保护，避免过多 DOM
    var W = window.innerWidth;
    for (var i = 0; i < count; i++) {
      var flame = document.createElement('div');
      flame.className = 'cr-flame';
      flame.dataset.rainId = rain.id;
      var left = 8 + Math.random() * (W - 96);
      var delay = Math.random() * 2.5;
      var dur = 5 + Math.random() * 4;
      var scale = 0.8 + Math.random() * 0.6;
      flame.style.left = left + 'px';
      flame.style.animationDelay = delay + 's';
      flame.style.animationDuration = dur + 's';
      flame.style.transform = 'scale(' + scale + ')';
      flame.innerHTML = '<span class="cr-flame-glow"></span><span class="cr-flame-icon">🕯️</span>';
      (function (el, rid) {
        el.addEventListener('click', function () { onGrabClick(el, rid); });
      })(flame, rain.id);
      layer.appendChild(flame);
    }

    document.body.appendChild(layer);
    startCountdown(rain.expiresAt);

    // 过期自动清理
    var remain = new Date(rain.expiresAt).getTime() - Date.now();
    if (remain > 0) {
      expireTimer = setTimeout(function () {
        endRain(rain.id, '烛火雨结束了');
      }, remain + 500);
    }
  }

  /** 倒计时 */
  function startCountdown(expiresAt) {
    if (countdownTimer) clearInterval(countdownTimer);
    var end = new Date(expiresAt).getTime();
    var el = document.getElementById('crTimer');
    function tick() {
      var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (el) el.textContent = '⏱ ' + left + 's';
      if (left <= 0) clearInterval(countdownTimer);
    }
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  /** 点击烛火或信息条领取按钮 → 领取（两种入口共用，每人每批一次） */
  async function onGrabClick(el, rainId) {
    // 本地防连点：每人每批一次
    if (grabbedRainIds[rainId]) {
      if (window.SkyToast) SkyToast.show('你已经领过这波了', 'warning');
      return;
    }
    grabbedRainIds[rainId] = true;

    // 按钮与蜡烛的锁定/恢复表现不同
    var isBtn = el.classList.contains('cr-grab-btn');
    function lockEl() {
      if (isBtn) { el.disabled = true; el.classList.add('cr-grab-btn-pending'); el.textContent = '领取中…'; }
      else { el.classList.add('cr-flame-grabbed'); el.style.pointerEvents = 'none'; }
    }
    function unlockEl() {
      if (isBtn) { el.disabled = false; el.classList.remove('cr-grab-btn-pending'); el.textContent = '🕯️ 领取'; }
      else { el.classList.remove('cr-flame-grabbed'); el.style.pointerEvents = ''; }
    }
    function markDone(amount) {
      if (isBtn) { el.classList.remove('cr-grab-btn-pending'); el.classList.add('cr-grab-btn-done'); el.textContent = '已领 +' + amount; }
    }

    lockEl();

    try {
      var r = await fetch(API_BASE + '/candle-rain/grab', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
        body: JSON.stringify({ rainId: rainId })
      });
      var d = await r.json();
      if (d.code === 200) {
        // 飞出数字提示
        flyNumber(el, '+' + d.data.amount);
        if (window.FeaturePricing && typeof FeaturePricing._updateCandleDisplay === 'function' && d.data.candles != null) {
          FeaturePricing._updateCandleDisplay(d.data.candles);
        }
        if (window.SkyToast) SkyToast.success(d.message);
        markDone(d.data.amount);
        if (d.data.ended) endRain(rainId, '烛火被抢光啦');
      } else {
        // 领取失败：允许重试（除已领过/已结束）
        grabbedRainIds[rainId] = false;
        unlockEl();
        if (window.SkyToast) SkyToast.show(d.message || '领取失败', 'warning');
        if (d.code === 410) endRain(rainId, '烛火雨结束了');
      }
    } catch (e) {
      grabbedRainIds[rainId] = false;
      unlockEl();
      if (window.SkyToast) SkyToast.error('网络错误');
    }
  }

  /** 飘出 +N 数字 */
  function flyNumber(el, text) {
    var rect = el.getBoundingClientRect();
    var n = document.createElement('div');
    n.className = 'cr-fly-number';
    n.textContent = text;
    n.style.left = (rect.left + rect.width / 2) + 'px';
    n.style.top = (rect.top) + 'px';
    document.body.appendChild(n);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1500);
  }

  /** 收到他人领取广播 → 飘屏 */
  function handleGrab(grab) {
    if (!grab) return;
    var barrage = document.getElementById('crBarrage');
    if (!barrage) {
      barrage = document.createElement('div');
      barrage.id = 'crBarrage';
      barrage.className = 'cr-barrage';
      document.body.appendChild(barrage);
    }
    var item = document.createElement('div');
    item.className = 'cr-barrage-item';
    item.innerHTML = '<span class="cr-barrage-name">' + escapeHtml(grab.nickname || '玩家') + '</span>'
      + (grab.isGuest ? ' <span class="cr-barrage-tag">游客</span>' : '')
      + ' 抢到 <span class="cr-barrage-amt">' + grab.amount + '</span> 🕯️';
    barrage.appendChild(item);
    setTimeout(function () { if (item.parentNode) item.parentNode.removeChild(item); }, 4000);
    if (grab.ended && current && grab.rainId === current.id) {
      endRain(current.id, '烛火被抢光啦');
    }
  }

  /** 结束烛火雨，清理层 */
  function endRain(rainId, msg) {
    if (current && current.id !== rainId) return;
    if (msg && window.SkyToast) SkyToast.show(msg, 'info');
    setTimeout(clearLayer, 800);
  }

  function clearLayer() {
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    layer = null;
    current = null;
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (expireTimer) { clearTimeout(expireTimer); expireTimer = null; }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ========== 进房补看 ==========

  /** 进入房间时查询是否有进行中的烛火雨 */
  async function checkActive() {
    var roomId = getRoomId();
    if (!roomId) return;
    try {
      var r = await fetch(API_BASE + '/candle-rain/active?roomId=' + encodeURIComponent(roomId));
      var d = await r.json();
      if (d.code === 200 && d.data) handleStart(d.data);
    } catch (e) { /* 忽略 */ }
  }

  // ========== 对外接口 ==========
  window.CandleRain = {
    openCreate: openCreate,
    closeCreate: closeCreate,
    updatePreview: updatePreview,
    confirmCreate: confirmCreate,
    handleStart: handleStart,
    handleGrab: handleGrab,
    checkActive: checkActive
  };

  // 进房 2 秒后补看一次
  setTimeout(checkActive, 2000);
})();
