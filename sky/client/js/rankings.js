/**
 * 星空排行榜（主页排行榜弹窗）
 * ---------------------------------------------------------------
 * 三个 Tab：
 *   - spending      消费排行（按总消费蜡烛数）
 *   - room-fund     房间基金排行（按房间基金余额）
 *   - experience    用户等级排行（按经验值）
 *
 * 数据来源：/sky/api/rankings/{spending|room-fund|experience}?limit=10
 * 打开弹窗后自动加载当前 Tab；切换 Tab 不会重复请求已缓存数据；
 * 5 分钟后缓存自动失效；手动「刷新」按钮强制重拉。
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  // 兼容 lobby.js 的全局 API_BASE；缺失时兜底
  var API_BASE = (typeof window.API_BASE !== 'undefined' && window.API_BASE) || '/sky/api';

  // 缓存：{ type: { data, ts } }；超过 5 分钟视为过期
  var CACHE_TTL = 5 * 60 * 1000;
  var cache = {};

  // 当前激活的 Tab
  var currentType = 'spending';

  // 自动刷新定时器（仅在弹窗打开时运行）
  var autoTimer = null;

  // 头像 URL：参数为头像 ID（users.avatar 字段，不是用户 ID）
  // 优先用全局 getAvatarUrl（拼 /sky/server/face/<level>/<avatarId>.bmp），
  // 否则回退到 /sky/face/<avatarId>.bmp
  function avatarUrl(avatarId) {
    if (!avatarId) return '';
    if (typeof window.getAvatarUrl === 'function') {
      try { return window.getAvatarUrl(avatarId) || ''; } catch (e) { return ''; }
    }
    return '/sky/face/' + avatarId + '.bmp';
  }

  // 头像占位 SVG（无头像 / 加载失败时用）
  var AVATAR_PLACEHOLDER = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';

  // img onerror 兜底：破损时替换为占位 SVG（挂全局供内联事件调用）
  window.__rankAvatarError = function (img) {
    if (img && img.parentNode) img.parentNode.innerHTML = AVATAR_PLACEHOLDER;
  };

  function $(id) { return document.getElementById(id); }

  // ========== 数据加载 ==========
  async function fetchRanking(type) {
    var url = API_BASE + '/rankings/' + type + '?limit=10';
    var resp;
    try {
      resp = await fetch(url, { headers: { 'Content-Type': 'application/json' } });
    } catch (e) {
      throw new Error('网络错误');
    }
    if (!resp || !resp.ok) throw new Error('请求失败');
    var result;
    try { result = await resp.json(); } catch (e) { throw new Error('返回解析失败'); }
    if (result.code !== 200) throw new Error(result.message || '查询失败');
    return Array.isArray(result.data) ? result.data : [];
  }

  function getCached(type) {
    var c = cache[type];
    if (!c) return null;
    if (Date.now() - c.ts > CACHE_TTL) return null;
    return c.data;
  }

  function setCached(type, data) {
    cache[type] = { data: data, ts: Date.now() };
  }

  function invalidate() { cache = {}; }

  // ========== 渲染 ==========
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // 前三名不同样式（金银铜）
  function medalClass(rank) {
    if (rank === 1) return 'rank-medal rank-gold';
    if (rank === 2) return 'rank-medal rank-silver';
    if (rank === 3) return 'rank-medal rank-bronze';
    return 'rank-medal';
  }

  function renderEmpty(msg) {
    return '<div class="rankings-empty">' + escapeHtml(msg) + '</div>';
  }

  function renderLoading() {
    return '<div class="rankings-empty">加载中…</div>' +
      '<div class="rankings-skeleton">' +
        Array(6).fill('<div class="rankings-skeleton-row"></div>').join('') +
      '</div>';
  }

  function renderError(msg) {
    return '<div class="rankings-empty rankings-error">⚠️ ' + escapeHtml(msg) + '</div>';
  }

  function avatarHtml(item) {
    var url = avatarUrl(item.avatar);
    var img = url
      ? '<img src="' + escapeHtml(url) + '" alt="" onerror="__rankAvatarError(this)">'
      : AVATAR_PLACEHOLDER;
    return '<div class="rank-avatar">' + img + '</div>';
  }

  // 消费 / 用户等级榜共用渲染
  function renderUserRow(item, valueLabel, valueText) {
    return ''
      + '<div class="rank-row">'
      +   '<div class="' + medalClass(item.rank) + '">' + item.rank + '</div>'
      +   avatarHtml(item)
      +   '<div class="rank-user-info">'
      +     '<div class="rank-user-name">' + escapeHtml(item.nickname) + '</div>'
      +     '<div class="rank-user-tag">'
      +       '<span class="rank-vip" style="color:' + escapeHtml(item.vipColor || '#94a3b8') + '">' + escapeHtml(item.vipName || '普通用户') + '</span>'
      +       (item.onlineStatus === 'online' ? '<span class="rank-online">● 在线</span>' : '')
      +     '</div>'
      +   '</div>'
      +   '<div class="rank-value">'
      +     '<div class="rank-value-num">' + escapeHtml(valueText) + '</div>'
      +     '<div class="rank-value-label">' + escapeHtml(valueLabel) + '</div>'
      +   '</div>'
      + '</div>';
  }

  function renderSpending(data) {
    if (!data.length) return renderEmpty('还没有消费记录');
    return data.map(function (i) {
      return renderUserRow(i, '蜡烛', String(i.totalSpent));
    }).join('');
  }

  function renderExperience(data) {
    if (!data.length) return renderEmpty('还没有经验数据');
    return data.map(function (i) {
      return renderUserRow(i, 'EXP', String(i.experience));
    }).join('');
  }

  function renderRoomFund(data) {
    if (!data.length) return renderEmpty('还没有房间基金');
    return data.map(function (i) {
      return ''
        + '<div class="rank-row">'
        +   '<div class="' + medalClass(i.rank) + '">' + i.rank + '</div>'
        +   '<div class="rank-room-icon">🏛️</div>'
        +   '<div class="rank-room-info">'
        +     '<div class="rank-room-name">' + escapeHtml(i.roomName) + '</div>'
        +     '<div class="rank-room-owner">房主：' + escapeHtml(i.ownerName) + '</div>'
        +   '</div>'
        +   '<div class="rank-value">'
        +     '<div class="rank-value-num">' + escapeHtml(String(i.balance)) + '</div>'
        +     '<div class="rank-value-label">基金余额</div>'
        +   '</div>'
        +   '<div class="rank-fund-extra">'
        +     '<div class="rank-fund-stat"><span class="num">' + escapeHtml(String(i.contributors)) + '</span><span class="lbl">贡献者</span></div>'
        +     '<div class="rank-fund-stat"><span class="num">' + escapeHtml(String(i.totalIn)) + '</span><span class="lbl">累计注入</span></div>'
        +   '</div>'
        + '</div>';
    }).join('');
  }

  function renderList(type, data) {
    if (type === 'spending') return renderSpending(data);
    if (type === 'experience') return renderExperience(data);
    if (type === 'room-fund') return renderRoomFund(data);
    return renderEmpty('未知榜单');
  }

  function updateRefreshTime() {
    var el = $('rankingsUpdateTime');
    if (!el) return;
    var c = cache[currentType];
    if (c && c.ts) {
      var d = new Date(c.ts);
      var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
      el.textContent = '更新于 ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    } else {
      el.textContent = '';
    }
  }

  async function loadType(type, force) {
    currentType = type;
    var body = $('rankingsBody');
    if (!body) return;

    // 切换 Tab 高亮
    var tabs = $('rankingsTabs');
    if (tabs) {
      tabs.querySelectorAll('.rank-tab').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-type') === type);
      });
    }

    var cached = force ? null : getCached(type);
    if (cached) {
      body.innerHTML = renderList(type, cached);
      updateRefreshTime();
      return;
    }

    body.innerHTML = renderLoading();
    try {
      var data = await fetchRanking(type);
      setCached(type, data);
      body.innerHTML = renderList(type, data);
      updateRefreshTime();
    } catch (e) {
      body.innerHTML = renderError(e.message || '加载失败');
      updateRefreshTime();
    }
  }

  // ========== 弹窗控制 ==========
  function isOpen() {
    var modal = $('rankingsModal');
    return !!(modal && modal.classList.contains('active'));
  }

  function open() {
    var modal = $('rankingsModal');
    if (!modal) return;
    modal.classList.add('active');
    // 首次打开加载当前 tab（若有缓存则不重拉）
    loadType(currentType, false);
    // 启动自动刷新：每 60 秒刷新当前 tab（缓存内 5 分钟会自失效）
    if (autoTimer) clearInterval(autoTimer);
    autoTimer = setInterval(function () {
      if (isOpen()) loadType(currentType, false);
    }, 60 * 1000);
  }

  function close() {
    var modal = $('rankingsModal');
    if (!modal) return;
    modal.classList.remove('active');
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  }

  function switchTab(type) {
    loadType(type, false);
  }

  function refresh() {
    // 强制重新拉取当前 tab
    loadType(currentType, true);
  }

  // 暴露到全局（HTML onclick 调用）
  window.openRankingsModal = open;
  window.closeRankingsModal = close;
  window.switchRankTab = switchTab;
  window.refreshRankings = refresh;

  // ESC 关闭弹窗
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) close();
  });

  // 点击遮罩外区域关闭（DOMContentLoaded 后绑定）
  document.addEventListener('DOMContentLoaded', function () {
    var modal = $('rankingsModal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) close();
      });
    }
  });
})();
