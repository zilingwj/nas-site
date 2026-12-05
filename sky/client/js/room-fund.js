/* ============================================================
 *  房间基金（Room Fund）
 * ------------------------------------------------------------
 *  规则说明：
 *   1. 用户在房间内消费付费功能（点歌 / 屏幕共享 / 摄像头 / 视频共享 / 本地音乐等），
 *      服务端会按配置比例把一部分蜡烛存入「本房间的基金」。
 *   2. 基金里的蜡烛可以被「游客」和「蜡烛不足的用户」用来支付付费功能，
 *      但**赠送礼物一律不能使用基金**（礼物只走个人蜡烛）。
 *   3. 本模块只负责前端支付入口与基金数据缓存，真正的扣减在服务端完成。
 * ============================================================ */
(function () {
  'use strict';

  const API_BASE = window.API_BASE || '/sky/api';
  // 明确排除的功能（礼物）——双保险，服务端也会拒绝
  const GIFT_KEYS = ['gift', 'gifts', 'send_gift', 'gift_send'];

  const RoomFund = {
    _cache: { roomId: '', data: null, ts: 0 },
    _pending: null,
    // 轮询定时器句柄（房间信息面板共用）
    _pollTimer: null,
    _listeners: [],

    /** 获取当前房间 ID（优先用 room.js 暴露的全局变量，其次解析 URL） */
    getRoomId() {
      if (window.currentRoomId) return window.currentRoomId;
      try {
        var p = new URLSearchParams(location.search);
        return p.get('room') || p.get('name') || '';
      } catch (e) {
        return '';
      }
    },

    /** 是否为游客 */
    isGuest() {
      return localStorage.getItem('skyIsGuest') === 'true'
        || sessionStorage.getItem('skyIsGuest') === 'true';
    },

    /** 从 token 里解析用户 ID */
    getUserId() {
      if (window.myUserId) return window.myUserId;
      try {
        var token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken') || '';
        var parts = token.split('.');
        if (parts.length === 3) {
          return JSON.parse(atob(parts[1])).userId || null;
        }
      } catch (e) {}
      return null;
    },

    getToken() {
      return localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken') || '';
    },

    /** 查询我的蜡烛余额（CurrencySystem 为 0 时回落到接口，游客会得到 0） */
    async getMyCandles() {
      let candles = window.CurrencySystem ? (CurrencySystem.getCandles() || 0) : 0;
      if (candles > 0) return candles;
      var uid = this.getUserId();
      if (!uid) return 0;
      try {
        var r = await fetch(API_BASE + '/currency/info?userId=' + encodeURIComponent(uid), {
          headers: { 'Authorization': 'Bearer ' + this.getToken() }
        });
        var d = await r.json();
        if (d && d.code === 200 && d.data) candles = parseInt(d.data.candles) || 0;
      } catch (e) {}
      return candles;
    },

    /** 查询房间基金信息（带 8 秒缓存；失败时回退到上一次的成功数据，避免界面卡在"加载中"） */
    async fetchInfo(force) {
      var roomId = this.getRoomId();
      if (!roomId) return null;
      var now = Date.now();
      if (!force && this._cache.data && this._cache.roomId === roomId && (now - this._cache.ts) < 8000) {
        return this._cache.data;
      }
      // 并发请求合并，避免多次点击产生重复查询
      if (this._pending) return this._pending;

      var self = this;
      this._pending = (async () => {
        var controller = null, timer = null;
        try {
          // 6 秒超时，防止请求挂起后把后续所有轮询一起堵死
          if (typeof AbortController === 'function') {
            controller = new AbortController();
            timer = setTimeout(function () { try { controller.abort(); } catch (e) {} }, 6000);
          }
          var r = await fetch(API_BASE + '/room-fund/info?roomId=' + encodeURIComponent(roomId) + '&_t=' + now,
            controller ? { signal: controller.signal } : undefined);
          var d = await r.json();
          if (d && d.code === 200 && d.data) {
            self._cache = { roomId: roomId, data: d.data, ts: Date.now() };
            self._emit(d.data);
            return d.data;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') {
            console.warn('[房间基金] 查询超时');
          } else {
            console.warn('[房间基金] 查询失败', e);
          }
        } finally {
          if (timer) clearTimeout(timer);
        }
        // 失败兜底：返回上一次成功的数据，保证界面不会退回"加载中"
        return (self._cache && self._cache.data) ? self._cache.data : null;
      })();

      try {
        return await this._pending;
      } finally {
        this._pending = null;
      }
    },

    /** 注册基金变动监听（WebSocket 广播 / 轮询都会触发） */
    onChange(fn) {
      if (typeof fn === 'function') this._listeners.push(fn);
    },

    _emit(data) {
      this._listeners.forEach(function (fn) {
        try { fn(data); } catch (e) {}
      });
      // 同步房间信息面板
      if (window.RoomInfo && typeof window.RoomInfo.onFundChange === 'function') {
        try { window.RoomInfo.onFundChange(data); } catch (e) {}
      }
    },

    /** WebSocket 收到 room_fund 广播时调用 */
    handleBroadcast(fund) {
      if (!fund) return;
      this._cache = { roomId: this.getRoomId(), data: fund, ts: Date.now() };
      this._emit(fund);
    },

    /**
     * 判断当前用户是否可以使用房间基金
     * @param {object} fund   基金信息
     * @param {number} price  本次需要的蜡烛
     * @param {number} candles 我的蜡烛余额
     */
    canUseFund(fund, price, candles) {
      if (!fund || !fund.enabled) return false;
      if (candles >= price) return false;            // 蜡烛够就必须自己付
      if (this.isGuest()) return !!fund.allowGuest;
      return !!fund.allowNoCandle;
    },

    /** 用个人蜡烛支付（原逻辑，额外带上 roomId 让服务端注入基金） */
    async payByCandles(featureKey, featureLabel, price) {
      var candles = await this.getMyCandles();
      return new Promise((resolve) => {
        SkyConfirm.show(
          `使用「${featureLabel}」需要消耗 ${price} 根蜡烛\n当前拥有：${candles} 根`,
          '功能确认'
        ).then((confirmed) => {
          if (!confirmed) return resolve(false);
          fetch(API_BASE + '/feature/use', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + this.getToken()
            },
            body: JSON.stringify({
              featureKey: featureKey,
              featureLabel: featureLabel,
              roomId: this.getRoomId()
            })
          })
            .then(r => r.json())
            .then(data => {
              if (data && data.code === 200) {
                if (window.FeaturePricing && window.FeaturePricing._updateCandleDisplay) {
                  window.FeaturePricing._updateCandleDisplay();
                }
                // 消费后房间基金增加，立即刷新缓存
                if (data.data && data.data.fund && data.data.fund.deposited > 0) {
                  this.fetchInfo(true);
                  if (window.SkyToast) {
                    SkyToast.success(`已为房间基金添砖加瓦 🕯️+${data.data.fund.deposited}`);
                  }
                }
                resolve(true);
              } else {
                if (window.SkyToast) SkyToast.error((data && data.message) || '扣费失败');
                resolve(false);
              }
            })
            .catch(() => { if (window.SkyToast) SkyToast.error('网络错误'); resolve(false); });
        });
      });
    },

    /** 用房间基金支付（游客 / 蜡烛不足用户） */
    async payByFund(featureKey, featureLabel, price, fund) {
      return new Promise((resolve) => {
        var who = this.isGuest() ? '你是游客' : '你的蜡烛不足';
        var html = ''
          + '<div style="line-height:1.7;">'
          + '使用「<b style="color:#00e5ff;">' + this._esc(featureLabel) + '</b>」需要 <b style="color:#fbbf24;">🕯️ ' + price + '</b> 根蜡烛<br>'
          + '<span style="color:rgba(255,255,255,0.6);font-size:13px;">' + who + '，可由房间基金代付</span>'
          + '</div>'
          + '<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(0,229,255,0.08);border:1px solid rgba(0,229,255,0.22);font-size:13px;">'
          + '🏦 房间基金余额：<b style="color:#fbbf24;">🕯️ ' + (fund.balance || 0) + '</b>'
          + '<span style="color:rgba(255,255,255,0.45);">　（累计存入 ' + (fund.totalIn || 0) + ' / 已用 ' + (fund.totalOut || 0) + '）</span>'
          + '</div>'
          + '<div style="margin-top:8px;color:rgba(255,255,255,0.45);font-size:12px;">基金由房间内旅人的消费按比例汇聚而来，礼物不参与</div>';

        SkyConfirm.show(html, '使用房间基金支付', { okText: '用基金支付', html: true }).then((confirmed) => {
          if (!confirmed) return resolve(false);
          fetch(API_BASE + '/room-fund/use', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + this.getToken()
            },
            body: JSON.stringify({
              roomId: this.getRoomId(),
              featureKey: featureKey,
              featureLabel: featureLabel,
              nickname: localStorage.getItem('skyNickname') || ''
            })
          })
            .then(r => r.json())
            .then(data => {
              if (data && data.code === 200) {
                if (data.data && data.data.fund) this.handleBroadcast(data.data.fund);
                else this.fetchInfo(true);
                if (window.SkyToast) SkyToast.success('房间基金已代付 🕯️' + price);
                resolve(true);
              } else {
                if (window.SkyToast) SkyToast.error((data && data.message) || '基金支付失败');
                resolve(false);
              }
            })
            .catch(() => { if (window.SkyToast) SkyToast.error('网络错误'); resolve(false); });
        });
      });
    },

    /**
     * 统一的付费功能入口
     * 蜡烛充足 -> 个人支付（服务端按比例注入基金）
     * 蜡烛不足 / 游客 -> 房间基金代付（礼物除外）
     */
    async requestFeature(featureKey, featureLabel) {
      // 礼物相关功能不允许使用基金，直接走原有个人支付
      if (GIFT_KEYS.indexOf(featureKey) >= 0 || /gift/i.test(featureKey)) {
        return this.payByCandles(featureKey, featureLabel, await this._price(featureKey, featureLabel));
      }

      var price = await this._price(featureKey, featureLabel);
      if (!price || price <= 0) return true;

      var candles = await this.getMyCandles();
      if (candles >= price) {
        return this.payByCandles(featureKey, featureLabel, price);
      }

      // 蜡烛不足：尝试房间基金
      var fund = null;
      try {
        fund = await this.fetchInfo(true);
      } catch (e) {}

      var isGuest = this.isGuest();

      // 基金可用，但余额不够付这一次
      if (fund && fund.enabled && this.canUseFund(fund, price, candles) && (fund.balance || 0) < price) {
        if (window.SkyToast) {
          SkyToast.error('房间基金不足：当前仅剩 ' + (fund.balance || 0) + ' 根，需要 ' + price + ' 根');
        }
        return false;
      }

      if (fund && fund.enabled && (fund.balance || 0) >= price && this.canUseFund(fund, price, candles)) {
        return this.payByFund(featureKey, featureLabel, price, fund);
      }

      // 走到这里说明基金用不了。游客在 users 表里没有记录，
      // 再走个人支付只会被服务端回一句莫名其妙的「用户不存在」，所以直接给出准确原因。
      if (isGuest) {
        if (window.SkyToast) {
          if (!fund) {
            SkyToast.error('暂时无法获取房间基金，请稍后再试');
          } else if (!fund.enabled) {
            SkyToast.error('本房间的基金功能未开启');
          } else if (!fund.allowGuest) {
            SkyToast.error('本房间不允许游客使用基金');
          } else {
            SkyToast.error('游客暂不可使用该功能');
          }
        }
        return false;
      }

      // 注册用户：基金用不了就退回个人支付，由服务端给出「蜡烛不足」等提示
      return this.payByCandles(featureKey, featureLabel, price);
    },

    async _price(featureKey, featureLabel) {
      if (window.FeaturePricing && typeof window.FeaturePricing._fetchPrice === 'function') {
        return await window.FeaturePricing._fetchPrice(featureKey);
      }
      return 0;
    },

    /** 启动基金轮询（房间信息面板打开时也会实时刷新） */
    startPolling(intervalMs) {
      if (this._pollTimer) clearInterval(this._pollTimer);
      var self = this;
      this._pollTimer = setInterval(function () {
        self.fetchInfo(true);
      }, intervalMs || 20000);
      this.fetchInfo(true);
    },

    stopPolling() {
      if (this._pollTimer) { clearInterval(this._pollTimer); this._pollTimer = null; }
    },

    _esc(s) {
      return String(s === undefined || s === null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
  };

  window.RoomFund = RoomFund;
})();
