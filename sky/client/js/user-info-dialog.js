/**
 * 用户信息弹窗（查看其他人/自己的资料）
 * 通过右键菜单调用：window.showUserInfoDialog(userId, fallbackName)
 * 复用 sky-dialog.js 注入的 .sky-dialog-overlay/.sky-dialog-box 样式
 */
(function () {
  'use strict';

  // 缓存（10 秒），避免频繁请求
  var _infoCache = {};
  var _cacheTimers = {};

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getVipColor(v) {
    if (window.vipLevelColorMap && window.vipLevelColorMap[v]) {
      return window.vipLevelColorMap[v];
    }
    return '#94a3b8';
  }

  function showUserInfoDialog(userId, fallbackName) {
    if (!userId) return;
    var cacheKey = String(userId);

    // 避免重复打开
    var existing = document.getElementById('userInfoDialogOverlay');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.className = 'sky-dialog-overlay';
    overlay.id = 'userInfoDialogOverlay';
    overlay.style.zIndex = 100000;

    var box = document.createElement('div');
    box.className = 'sky-dialog-box';
    box.style.minWidth = '320px';
    box.style.maxWidth = '420px';

    var titleName = esc(fallbackName || '用户信息');
    box.innerHTML =
      '<div class="sky-dialog-title">👤 ' + titleName + '</div>' +
      '<div id="userInfoBody" style="margin-bottom:18px;">' +
        '<div style="text-align:center;color:rgba(255,255,255,0.5);padding:24px 0;">⏳ 加载中...</div>' +
      '</div>' +
      '<div class="sky-dialog-btns">' +
        '<button class="sky-dialog-btn sky-dialog-btn-cancel" id="userInfoClose">关闭</button>' +
      '</div>';

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('show'); });

    function close() {
      overlay.classList.remove('show');
      setTimeout(function () { if (overlay.parentNode) overlay.remove(); }, 200);
      document.removeEventListener('keydown', escHandler);
    }
    function escHandler(e) { if (e.key === 'Escape') close(); }

    box.querySelector('#userInfoClose').addEventListener('click', close);
    document.addEventListener('keydown', escHandler);

    // 命中缓存直接渲染
    if (_infoCache[cacheKey]) {
      render(_infoCache[cacheKey], fallbackName);
      return;
    }

    fetch('/sky/api/user/public-info?userId=' + encodeURIComponent(userId))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.code === 200 && d.data) {
          _infoCache[cacheKey] = d.data;
          clearTimeout(_cacheTimers[cacheKey]);
          _cacheTimers[cacheKey] = setTimeout(function () {
            delete _infoCache[cacheKey];
          }, 10000);
          render(d.data, fallbackName);
        } else {
          renderError((d && d.message) || '获取用户信息失败');
        }
      })
      .catch(function () { renderError('网络错误，请稍后重试'); });
  }

  function render(info, fallbackName) {
    var body = document.getElementById('userInfoBody');
    if (!body) return;

    var name = info.nickname || fallbackName || '未知用户';
    var vColor = getVipColor(info.vipLevel);

    var avatarHtml;
    if (info.avatar) {
      avatarHtml =
        '<img src="' + esc(info.avatar) + '" alt="" ' +
        'style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,0.2);" ' +
        'onerror="this.style.display=\'none\'">';
    } else {
      avatarHtml =
        '<div style="width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,#6366f1,#ec4899);' +
        'display:flex;align-items:center;justify-content:center;font-size:28px;color:#fff;">' +
        esc(name.charAt(0)) + '</div>';
    }

    body.innerHTML =
      '<div style="display:flex;align-items:center;gap:16px;margin-bottom:14px;">' +
        avatarHtml +
        '<div style="min-width:0;">' +
          '<div style="font-size:18px;font-weight:600;color:#fff;word-break:break-word;">' + esc(name) + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
        '<div style="background:rgba(255,255,255,0.06);border-radius:10px;padding:10px 12px;">' +
          '<div style="font-size:12px;color:rgba(255,255,255,0.5);">等级</div>' +
          '<div style="font-size:16px;color:#ffd700;margin-top:2px;">⭐ Lv.' + esc(info.level) + '</div>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.06);border-radius:10px;padding:10px 12px;">' +
          '<div style="font-size:12px;color:rgba(255,255,255,0.5);">蜡烛</div>' +
          '<div style="font-size:16px;color:#fbbf24;margin-top:2px;">🕯️ ' + esc(info.candles) + '</div>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.06);border-radius:10px;padding:10px 12px;grid-column:1/3;">' +
          '<div style="font-size:12px;color:rgba(255,255,255,0.5);">VIP</div>' +
          '<div style="font-size:16px;margin-top:2px;color:' + vColor + ';">💎 ' + esc(info.vipTitle || '普通用户') + '</div>' +
        '</div>' +
      '</div>';
  }

  function renderError(msg) {
    var body = document.getElementById('userInfoBody');
    if (!body) return;
    body.innerHTML =
      '<div style="text-align:center;color:#ef4444;padding:18px 0;">⚠️ ' + esc(msg) + '</div>';
  }

  window.showUserInfoDialog = showUserInfoDialog;
})();
