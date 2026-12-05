/* ============================================================
 *  房间信息面板（Room Info）
 * ------------------------------------------------------------
 *  房间左上角的「房间信息」按钮入口，展示：
 *    · 基本信息：房间名称 / 房间ID / 在线人数 / 到期时间
 *    · 连接方式：P2P 直连 或 TURN 中继（逐链路统计）
 *    · 流量统计：本次会话上下行累计流量、实时速率、延迟、丢包
 *    · 房间基金：余额 / 存入比例 / 今日与累计流水 / 贡献人数
 *    · 主题切换：原「更换主题」按钮的功能迁移到此处
 * ============================================================ */
(function () {
  'use strict';

  const API_BASE = window.API_BASE || '/sky/api';

  const THEME_LABELS = {
    game: '🎨 默认',
    sky: '🎨 光遇',
    skyDawn: '🏝️ 晨岛',
    skyPrairie: '🌿 云野',
    skyForest: '🌧️ 雨林',
    skyValley: '🌅 霞谷',
    skyWasteland: '💀 暮土',
    skyVault: '🌌 禁阁'
  };

  const RoomInfo = {
    _open: false,
    _overlay: null,
    _timer: null,
    _fundTimer: null,
    // 流量累计：key -> {sent, recv}，PC 关闭后并入 _closed 永久累计
    _seen: new Map(),
    _closed: { sent: 0, recv: 0 },
    _lastSample: { sent: 0, recv: 0, ts: 0 },
    _rate: { up: 0, down: 0 },
    _fund: null,

    init() {
      if (this._inited) return;
      this._inited = true;
      this._bindButton();
      this._injectStyle();
      // 每 3 秒采样一次流量（面板关闭时也采样，保证打开即看到累计值）
      if (this._timer) clearInterval(this._timer);
      this._timer = setInterval(() => { this._sampleTraffic(); }, 3000);
      if (window.RoomFund && typeof window.RoomFund.onChange === 'function') {
        window.RoomFund.onChange((data) => {
          this._fund = data;
          if (this._open) this._renderFund();
        });
      }
      this._loadFund();
    },

    /** 绑定（或创建）左上角的房间信息按钮 */
    _bindButton() {
      var btn = document.getElementById('roomInfoBtn');
      if (!btn) {
        // 兼容旧版本：把原来的「更换主题」按钮改造成「房间信息」按钮
        btn = document.getElementById('themeToggleBtn');
        if (btn) {
          btn.id = 'roomInfoBtn';
          btn.title = '房间信息';
          btn.textContent = 'ℹ️';
          btn.removeAttribute('onclick');
        }
      }
      if (btn) {
        btn.classList.add('room-info-btn');
        btn.onclick = function (e) { if (e) e.preventDefault(); RoomInfo.open(); };
        return;
      }
      // 兜底：页面结构变化时动态插入
      var header = document.querySelector('.room-info-header');
      if (!header) return;
      var created = document.createElement('button');
      created.id = 'roomInfoBtn';
      created.className = 'room-info-btn';
      created.title = '房间信息';
      created.textContent = 'ℹ️';
      created.onclick = function () { RoomInfo.open(); };
      header.insertBefore(created, header.firstChild);
    },

    _injectStyle() {
      if (document.getElementById('roomInfoStyle')) return;
      var css = `
        .room-info-btn {
          background: rgba(0,229,255,0.08);
          border: 1px solid rgba(0,229,255,0.22);
          border-radius: 8px; cursor: pointer; padding: 4px 9px;
          font-size: 14px; line-height: 1; color: rgba(255,255,255,0.75);
          transition: all 0.2s; flex-shrink: 0;
        }
        .room-info-btn:hover {
          background: rgba(0,229,255,0.2); color: #00e5ff;
          box-shadow: 0 0 12px rgba(0,229,255,0.35);
        }
        .ri-overlay {
          position: fixed; inset: 0; z-index: 99998;
          background: rgba(0,0,0,0.55); backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center;
          opacity: 0; transition: opacity 0.2s ease;
        }
        .ri-overlay.show { opacity: 1; }
        .ri-panel {
          width: min(520px, calc(100vw - 32px));
          max-height: calc(100vh - 60px); overflow-y: auto;
          background: rgba(20, 24, 48, 0.92);
          border: 1px solid rgba(255,255,255,0.12);
          border-radius: 18px; padding: 0 0 16px;
          box-shadow: 0 18px 50px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,229,255,0.06);
          transform: scale(0.94) translateY(12px);
          transition: transform 0.25s cubic-bezier(0.34,1.56,0.64,1);
          color: rgba(255,255,255,0.85); font-size: 13px;
        }
        .ri-overlay.show .ri-panel { transform: scale(1) translateY(0); }
        .ri-header {
          position: sticky; top: 0; z-index: 2;
          display: flex; align-items: center; justify-content: space-between;
          padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,0.08);
          background: linear-gradient(135deg, rgba(0,229,255,0.10), rgba(124,77,255,0.10));
          border-radius: 18px 18px 0 0;
        }
        .ri-title { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
        .ri-close {
          background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
          color: rgba(255,255,255,0.6); border-radius: 8px;
          width: 26px; height: 26px; cursor: pointer; font-size: 15px; line-height: 1;
        }
        .ri-close:hover { background: rgba(244,63,94,0.2); color: #f87171; }
        .ri-body { padding: 6px 18px 0; }
        .ri-section-title {
          margin: 16px 0 8px; font-size: 12px; letter-spacing: 1px;
          color: rgba(0,229,255,0.85); text-transform: none;
          display: flex; align-items: center; gap: 6px;
        }
        .ri-section-title::after {
          content: ''; flex: 1; height: 1px;
          background: linear-gradient(90deg, rgba(0,229,255,0.25), transparent);
        }
        .ri-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .ri-item {
          background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07);
          border-radius: 10px; padding: 8px 10px;
        }
        .ri-item.full { grid-column: 1 / -1; }
        .ri-label { font-size: 11px; color: rgba(255,255,255,0.45); margin-bottom: 3px; }
        .ri-value { font-size: 13px; font-weight: 600; color: rgba(255,255,255,0.9); word-break: break-all; }
        .ri-value.big { font-size: 22px; color: #fbbf24; }
        .ri-badge {
          display: inline-block; padding: 2px 9px; border-radius: 10px;
          font-size: 11px; font-weight: 600;
        }
        .ri-badge.p2p { background: rgba(34,197,94,0.18); color: #4ade80; border: 1px solid rgba(34,197,94,0.4); }
        .ri-badge.turn { background: rgba(59,130,246,0.18); color: #60a5fa; border: 1px solid rgba(59,130,246,0.4); }
        .ri-badge.off { background: rgba(107,114,128,0.18); color: #9ca3af; border: 1px solid rgba(107,114,128,0.35); }
        .ri-bar {
          height: 6px; border-radius: 3px; background: rgba(255,255,255,0.08);
          overflow: hidden; display: flex; margin-top: 6px;
        }
        .ri-bar > i { display: block; height: 100%; }
        .ri-bar > i.p2p { background: linear-gradient(90deg, #22c55e, #4ade80); }
        .ri-bar > i.turn { background: linear-gradient(90deg, #3b82f6, #60a5fa); }
        .ri-hint {
          margin-top: 8px; font-size: 11px; line-height: 1.6; color: rgba(255,255,255,0.42);
        }
        .ri-theme-row {
          display: flex; align-items: center; justify-content: space-between;
          background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07);
          border-radius: 10px; padding: 8px 10px;
        }
        .ri-theme-btn {
          background: linear-gradient(135deg, rgba(0,229,255,0.22), rgba(124,77,255,0.22));
          border: 1px solid rgba(0,229,255,0.3); color: #fff;
          border-radius: 8px; padding: 4px 12px; font-size: 12px; cursor: pointer;
        }
        .ri-theme-btn:hover { filter: brightness(1.2); }
      `;
      var style = document.createElement('style');
      style.id = 'roomInfoStyle';
      style.textContent = css;
      document.head.appendChild(style);
    },

    // ============================================================
    //  数据收集
    // ============================================================

    /** 收集页面内所有 RTCPeerConnection（语音 / 屏幕 / 摄像头 / 视频 / 音乐） */
    _allPeerConnections() {
      var list = [];
      var add = function (map, label) {
        try {
          if (!map || typeof map.forEach !== 'function') return;
          map.forEach(function (pc, key) {
            if (pc && typeof pc.getStats === 'function') list.push({ pc: pc, label: label, key: String(key) });
          });
        } catch (e) {}
      };
      // 这些变量由 room.js / camera-share.js / local-*-share.js 在脚本顶层声明
      try { add(typeof pcs !== 'undefined' ? pcs : null, 'audio'); } catch (e) {}
      try { add(typeof screenPCs !== 'undefined' ? screenPCs : null, 'screen'); } catch (e) {}
      try { add(typeof cameraPCs !== 'undefined' ? cameraPCs : null, 'camera'); } catch (e) {}
      try { add(typeof localVideoPCs !== 'undefined' ? localVideoPCs : null, 'video'); } catch (e) {}
      try { add(typeof localMusicPCs !== 'undefined' ? localMusicPCs : null, 'music'); } catch (e) {}
      return list;
    },

    /**
     * 采样流量与连接类型。
     * getStats 返回的是「建连以来累计值」，PC 关闭后数据会消失，
     * 因此这里为每个链路保留最近一次读数，链路消失时把读数并入 _closed。
     */
    async _sampleTraffic() {
      var list = this._allPeerConnections();
      var alive = new Map();
      var links = [];

      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        var pcKey = item.label + ':' + item.key;
        var sent = 0, recv = 0, rtt = 0, lost = 0, relay = false, ok = false;
        try {
          var stats = await item.pc.getStats();
          var reports = [];
          if (typeof stats.forEach === 'function') {
            stats.forEach(function (s) { reports.push(s); });
          } else if (stats && stats.result) {
            reports = stats.result();
          }
          var candidates = {};
          var selectedPair = null;
          reports.forEach(function (s) {
            if (s.type === 'outbound-rtp') sent += (s.bytesSent || 0);
            else if (s.type === 'inbound-rtp') {
              recv += (s.bytesReceived || 0);
              lost += (s.packetsLost || 0);
            } else if (s.type === 'remote-inbound-rtp') {
              lost += (s.packetsLost || 0);
            } else if (s.type === 'local-candidate' || s.type === 'remote-candidate') {
              candidates[s.id] = s.candidateType;
            } else if (s.type === 'candidate-pair' && (s.selected || s.state === 'succeeded')) {
              if (!selectedPair || s.selected) selectedPair = s;
            }
          });
          if (selectedPair) {
            rtt = (selectedPair.currentRoundTripTime || 0) * 1000;
            ok = true;
            var lt = candidates[selectedPair.localCandidateId];
            var rt = candidates[selectedPair.remoteCandidateId];
            relay = (lt === 'relay' || rt === 'relay');
          }
        } catch (e) {
          continue;
        }
        alive.set(pcKey, { sent: sent, recv: recv });
        links.push({ key: pcKey, label: item.label, relay: relay, rtt: rtt, ok: ok, lost: lost });
      }

      // 已关闭的链路：把最后一次读数并入永久累计
      this._seen.forEach(function (v, k) {
        if (!alive.has(k)) {
          this._closed.sent += v.sent;
          this._closed.recv += v.recv;
        }
      }, this);
      this._seen = alive;

      var totalSent = this._closed.sent, totalRecv = this._closed.recv;
      alive.forEach(function (v) { totalSent += v.sent; totalRecv += v.recv; });

      // 实时速率（KB/s）
      var now = Date.now();
      if (this._lastSample.ts) {
        var dt = (now - this._lastSample.ts) / 1000;
        if (dt > 0.5) {
          this._rate.up = Math.max(0, (totalSent - this._lastSample.sent) / dt);
          this._rate.down = Math.max(0, (totalRecv - this._lastSample.recv) / dt);
        }
      }
      this._lastSample = { sent: totalSent, recv: totalRecv, ts: now };

      var p2p = 0, turn = 0, rttSum = 0, rttCount = 0, lostTotal = 0;
      links.forEach(function (l) {
        if (l.relay) turn++; else p2p++;
        if (l.rtt > 0) { rttSum += l.rtt; rttCount++; }
        lostTotal += l.lost;
      });

      this._traffic = {
        sent: totalSent,
        recv: totalRecv,
        total: totalSent + totalRecv,
        rateUp: this._rate.up,
        rateDown: this._rate.down,
        links: links,
        p2p: p2p,
        turn: turn,
        rtt: rttCount ? Math.round(rttSum / rttCount) : 0,
        lost: lostTotal
      };

      if (this._open) this._renderTraffic();
      return this._traffic;
    },

    async _loadFund() {
      if (!window.RoomFund) return;
      var data = await window.RoomFund.fetchInfo(true);
      if (data) {
        this._fund = data;
        if (this._open) this._renderFund();
      }
    },

    onFundChange(data) {
      this._fund = data;
      if (this._open) this._renderFund();
    },

    // ============================================================
    //  渲染
    // ============================================================

    _fmtBytes(bytes) {
      if (!bytes || bytes < 0) return '0 B';
      var units = ['B', 'KB', 'MB', 'GB', 'TB'];
      var i = 0, v = bytes;
      while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
      return (i === 0 ? v : v.toFixed(v < 10 ? 2 : 1)) + ' ' + units[i];
    },

    _fmtRate(bytesPerSec) {
      if (!bytesPerSec || bytesPerSec <= 0) return '0 KB/s';
      return this._fmtBytes(bytesPerSec) + '/s';
    },

    _getRoomName() {
      if (window.currentRoomName) return window.currentRoomName;
      var el = document.getElementById('roomTitle');
      if (el && el.textContent) return el.textContent.trim();
      try {
        return decodeURIComponent(new URLSearchParams(location.search).get('name') || '星空房间');
      } catch (e) { return '星空房间'; }
    },

    _getExpireText() {
      try {
        if (window.RoomExpire && window.RoomExpire.expireTime) {
          var t = new Date(window.RoomExpire.expireTime).getTime();
          var left = t - Date.now();
          if (left <= 0) return '已到期';
          var d = Math.floor(left / 86400000);
          var h = Math.floor((left % 86400000) / 3600000);
          var m = Math.floor((left % 3600000) / 60000);
          if (d > 0) return d + ' 天 ' + h + ' 小时';
          if (h > 0) return h + ' 小时 ' + m + ' 分';
          return m + ' 分钟';
        }
      } catch (e) {}
      return '长期有效';
    },

    _renderTraffic() {
      var box = document.getElementById('riTrafficBox');
      if (!box || !this._traffic) return;
      var t = this._traffic;
      var totalLinks = t.p2p + t.turn;

      // 未连接时不显示一堆 0 的统计，避免像假数据
      if (totalLinks === 0) {
        box.innerHTML = ''
          + '<div class="ri-item full">'
          + '  <div class="ri-label">当前连接方式</div>'
          + '  <div class="ri-value"><span class="ri-badge off">未连接</span></div>'
          + '  <div class="ri-hint">尚未建立 WebRTC 连接，连接建立后将自动显示 P2P/TURN 链路、流量与延迟。</div>'
          + '</div>';
        return;
      }

      var mainRelay = t.turn > 0 && t.turn >= t.p2p;
      var mainBadge = mainRelay
        ? '<span class="ri-badge turn">TURN 中继</span>'
        : '<span class="ri-badge p2p">P2P 直连</span>';
      var p2pPct = totalLinks ? (t.p2p / totalLinks * 100) : 0;
      var turnPct = totalLinks ? (t.turn / totalLinks * 100) : 0;

      box.innerHTML = ''
        + '<div class="ri-item full">'
        + '  <div class="ri-label">当前连接方式</div>'
        + '  <div class="ri-value">' + mainBadge
        + '    <span style="margin-left:8px;font-size:12px;font-weight:400;color:rgba(255,255,255,0.55);">'
        + '      共 ' + totalLinks + ' 条链路：P2P ' + t.p2p + ' · 中继 ' + t.turn + '</span>'
        + '  </div>'
        + '  <div class="ri-bar"><i class="p2p" style="width:' + p2pPct + '%"></i><i class="turn" style="width:' + turnPct + '%"></i></div>'
        + '</div>'
        + '<div class="ri-item"><div class="ri-label">本次会话累计流量</div><div class="ri-value">' + this._fmtBytes(t.total) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">实时速率</div><div class="ri-value">↑ ' + this._fmtRate(t.rateUp) + ' · ↓ ' + this._fmtRate(t.rateDown) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">上行（发送）</div><div class="ri-value">' + this._fmtBytes(t.sent) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">下行（接收）</div><div class="ri-value">' + this._fmtBytes(t.recv) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">平均延迟 RTT</div><div class="ri-value">' + (t.rtt ? t.rtt + ' ms' : '—') + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">累计丢包</div><div class="ri-value">' + (t.lost || 0) + ' 包</div></div>';
    },

    _renderFund() {
      var box = document.getElementById('riFundBox');
      if (!box) return;
      var f = this._fund;
      if (!f) {
        box.innerHTML = '<div class="ri-item full"><div class="ri-value" style="font-weight:400;color:rgba(255,255,255,0.5);">正在获取基金数据…</div></div>';
        // 数据还没到（或上一次请求失败）时主动再拉一次，而不是干等下一个定时器；
        // 节流 2 秒，避免面板反复渲染造成请求风暴。
        var now = Date.now();
        if (!this._lastFundRetry || (now - this._lastFundRetry) > 2000) {
          this._lastFundRetry = now;
          this._loadFund();
        }
        return;
      }
      if (!f.enabled) {
        box.innerHTML = '<div class="ri-item full"><div class="ri-value" style="font-weight:400;color:rgba(255,255,255,0.5);">房间基金功能未开启</div></div>';
        return;
      }
      box.innerHTML = ''
        + '<div class="ri-item full" style="background:linear-gradient(135deg, rgba(251,191,36,0.10), rgba(124,77,255,0.06));border-color:rgba(251,191,36,0.22);">'
        + '  <div class="ri-label">基金余额</div>'
        + '  <div class="ri-value big">🕯️ ' + (f.balance || 0) + '</div>'
        + '  <div class="ri-hint">房间内每笔功能消费会按 <b style="color:#fbbf24;">' + (f.rate || 0) + '%</b> 注入基金；'
        + '游客与蜡烛不足的旅人可用基金支付付费功能（<b>礼物除外</b>）</div>'
        + '</div>'
        + '<div class="ri-item"><div class="ri-label">今日存入</div><div class="ri-value" style="color:#4ade80;">+' + (f.todayIn || 0) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">今日使用</div><div class="ri-value" style="color:#f87171;">-' + (f.todayOut || 0) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">累计存入</div><div class="ri-value">' + (f.totalIn || 0) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">累计支出</div><div class="ri-value">' + (f.totalOut || 0) + '</div></div>'
        + '<div class="ri-item full"><div class="ri-label">贡献旅人</div><div class="ri-value">' + (f.contributors || 0) + ' 位</div></div>';
    },

    _themeLabel() {
      var t = 'game';
      try { t = localStorage.getItem('skyroom_theme') || 'game'; } catch (e) {}
      return THEME_LABELS[t] || THEME_LABELS.game;
    },

    switchTheme() {
      if (typeof window.toggleTheme === 'function') window.toggleTheme();
      var el = document.getElementById('riThemeLabel');
      if (el) el.textContent = this._themeLabel();
    },

    // ============================================================
    //  打开 / 关闭
    // ============================================================

    open() {
      if (this._open) return;
      this._open = true;
      var self = this;

      var overlay = document.createElement('div');
      overlay.className = 'ri-overlay';
      overlay.innerHTML = ''
        + '<div class="ri-panel">'
        + '  <div class="ri-header">'
        + '    <div class="ri-title">ℹ️ 房间信息</div>'
        + '    <button class="ri-close" id="riCloseBtn">×</button>'
        + '  </div>'
        + '  <div class="ri-body">'
        + '    <div class="ri-section-title">🏠 基本信息</div>'
        + '    <div class="ri-grid" id="riBaseBox"></div>'
        + '    <div class="ri-section-title">🔗 连接方式与流量</div>'
        + '    <div class="ri-grid" id="riTrafficBox"></div>'
        + '    <div class="ri-hint">流量为本次进入房间以来的累计值，每 3 秒刷新一次。</div>'
        + '    <div class="ri-section-title">🏦 房间基金</div>'
        + '    <div class="ri-grid" id="riFundBox"></div>'
        + '    <div class="ri-section-title">🎨 外观</div>'
        + '    <div class="ri-theme-row">'
        + '      <span>当前主题：<b id="riThemeLabel" style="color:#00e5ff;">' + this._themeLabel() + '</b></span>'
        + '      <button class="ri-theme-btn" id="riThemeBtn">切换主题</button>'
        + '    </div>'
        + '  </div>'
        + '</div>';

      document.body.appendChild(overlay);
      this._overlay = overlay;
      requestAnimationFrame(function () { overlay.classList.add('show'); });

      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) self.close();
      });
      document.getElementById('riCloseBtn').onclick = function () { self.close(); };
      document.getElementById('riThemeBtn').onclick = function () { self.switchTheme(); };

      this._renderBase();
      this._renderFund();
      this._renderTraffic();
      this._sampleTraffic();
      // 打开时立刻拉一次，否则要等到下面的定时器才刷新，看起来像"数据不更新"
      this._loadFund();

      // 打开期间持续刷新
      this._fundTimer = setInterval(function () { self._loadFund(); self._renderBase(); }, 3000);
      document.addEventListener('keydown', this._escHandler = function (e) {
        if (e.key === 'Escape') self.close();
      });
    },

    _renderBase() {
      var box = document.getElementById('riBaseBox');
      if (!box) return;
      var online = '—';
      var peerEl = document.getElementById('peerCount');
      var maxEl = document.getElementById('maxPeerCount');
      if (peerEl) online = peerEl.textContent + ' / ' + (maxEl ? maxEl.textContent : '—');

      var turnTxt = '—';
      var turnEl = document.getElementById('turnServerStatus');
      if (turnEl) turnTxt = (turnEl.textContent || '').trim();

      box.innerHTML = ''
        + '<div class="ri-item full"><div class="ri-label">房间名称</div><div class="ri-value">' + this._esc(this._getRoomName()) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">房间 ID</div><div class="ri-value">' + this._esc(window.currentRoomId || '—') + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">在线人数</div><div class="ri-value">' + online + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">剩余时长</div><div class="ri-value">' + this._esc(this._getExpireText()) + '</div></div>'
        + '<div class="ri-item"><div class="ri-label">中继服务器</div><div class="ri-value">' + this._esc(turnTxt) + '</div></div>';
    },

    close() {
      if (!this._open) return;
      this._open = false;
      if (this._fundTimer) { clearInterval(this._fundTimer); this._fundTimer = null; }
      if (this._escHandler) { document.removeEventListener('keydown', this._escHandler); this._escHandler = null; }
      var ov = this._overlay;
      if (ov) {
        ov.classList.remove('show');
        setTimeout(function () { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }, 200);
      }
      this._overlay = null;
    },

    _esc(s) {
      return String(s === undefined || s === null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
  };

  window.RoomInfo = RoomInfo;

  // 自举初始化：room.js 启动时会再次调用 init()，此处保证脚本单独引入时也能工作
  function boot() {
    try { RoomInfo.init(); } catch (e) { console.warn('[房间信息] 初始化失败', e); }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
