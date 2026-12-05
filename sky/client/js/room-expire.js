const RoomExpire = {
  checkInterval: null,
  expireTimer: null,
  roomId: null,
  expireTime: null,
  pricingOptions: [],

  init() {
    // 优先从 URL 查询参数获取 roomId，兼容 /room.html?room=xxx 和 /room/xxx 两种路径
    const urlParams = new URLSearchParams(location.search);
    const queryRoomId = urlParams.get('room');
    const pathMatch = location.pathname.match(/\/room\/(.+)/);
    this.roomId = queryRoomId || (pathMatch ? pathMatch[1] : null);
    if (!this.roomId) {
      return;
    }
    this.startCheck();
  },

  async startCheck() {
    await this.checkExpire();
    this.checkInterval = setInterval(() => {
      this.checkExpire();
    }, 5000);
  },

  async checkExpire() {
    try {
      const response = await fetch(`/sky/api/room/check-expire/${this.roomId}`);
      const result = await response.json();
      if (result.code === 200) {
        const { isExpired, expireTime } = result.data;
        this.expireTime = expireTime;
        
        if (isExpired) {
          this.showExpiredModal();
          return;
        }
        
        if (expireTime) {
          this.updateCountdown(expireTime);
        } else {
          this.hideCountdown();
        }
      } else {
      }
    } catch (e) {
      console.error('[RoomExpire] 检查房间到期失败:', e);
    }
  },

  updateCountdown(expireTime) {
    const targetTime = new Date(expireTime).getTime();
    const now = Date.now();
    const remaining = targetTime - now;
    
    if (remaining <= 0) {
      this.showExpiredModal();
      return;
    }
    
    this.updateCountdownDisplay(remaining);
    
    if (this.expireTimer) clearTimeout(this.expireTimer);
    this.expireTimer = setTimeout(() => {
      this.updateCountdown(expireTime);
    }, 1000);
  },

  async updateCountdownDisplay(remaining) {
    let countdownEl = document.getElementById('roomCountdown');
    if (!countdownEl) {
      countdownEl = document.createElement('div');
      countdownEl.id = 'roomCountdown';
      countdownEl.className = 'room-countdown';
      document.body.appendChild(countdownEl);
    }
    
    countdownEl.style.display = 'flex';
    
    const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((remaining % (1000 * 60)) / 1000);
    
    let text = '';
    if (days > 0) text += `${days}天`;
    if (hours > 0 || days > 0) text += `${hours}小时`;
    if (minutes > 0 || hours > 0 || days > 0) text += `${minutes}分`;
    text += `${seconds}秒`;
    
    let renewBtn = document.getElementById('roomRenewBtn');
    if (!renewBtn) {
      renewBtn = document.createElement('button');
      renewBtn.id = 'roomRenewBtn';
      renewBtn.className = 'room-renew-btn';
      renewBtn.textContent = '🔄 续费';
      renewBtn.onclick = () => this.showRenewDialog();
      countdownEl.appendChild(renewBtn);
    }
    
    const timerText = document.createElement('span');
    timerText.className = 'room-countdown-text';
    timerText.textContent = `⏱️ ${text}`;
    
    while (countdownEl.firstChild) {
      if (countdownEl.firstChild !== renewBtn) {
        countdownEl.removeChild(countdownEl.firstChild);
      } else {
        break;
      }
    }
    countdownEl.insertBefore(timerText, renewBtn);
    
    // 蜡烛余额显示
    let candleEl = document.getElementById('roomCandleBalance');
    if (!candleEl) {
      candleEl = document.createElement('span');
      candleEl.id = 'roomCandleBalance';
      candleEl.className = 'candle-balance-display';
      countdownEl.insertBefore(candleEl, renewBtn);
    }
    if (window.CurrencySystem) {
      const c = CurrencySystem.getCandles();
      candleEl.textContent = `🕯️ ${c}`;
      candleEl.title = `当前拥有 ${c} 根蜡烛`;
      // 兜底：如果还是0，直接查API
      if (c === 0 && !candleEl._fetched) {
        candleEl._fetched = true;
        try {
          const token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken') || '';
          const parts = token.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(atob(parts[1]));
            if (payload.userId) {
              const r = await fetch(`/sky/api/currency/info?userId=${payload.userId}`);
              const d = await r.json();
              if (d.code === 200 && d.data) {
                candleEl.textContent = `🕯️ ${d.data.candles || 0}`;
              }
            }
          }
        } catch (e) {}
      }
    }
    
    
    if (remaining < 60000) {
      countdownEl.classList.add('countdown-warning');
    } else {
      countdownEl.classList.remove('countdown-warning');
    }
  },

  hideCountdown() {
    const countdownEl = document.getElementById('roomCountdown');
    if (countdownEl) {
      countdownEl.style.display = 'none';
    }
  },

  async showRenewDialog() {
    if (this.pricingOptions.length === 0) {
      await this.loadPricing();
    }
    
    const modal = document.createElement('div');
    modal.id = 'renewModal';
    modal.className = 'modal-overlay';
    
    const options = this.pricingOptions.length > 0 ? this.pricingOptions : [
      { value: 3600, label: '1小时', price: 2 },
      { value: 10800, label: '3小时', price: 5 },
      { value: 86400, label: '1天', price: 10 },
      { value: 604800, label: '7天', price: 50 }
    ];
    const defaultPrice = options[0]?.price || 2;
    
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 400px;">
        <div class="modal-header">
          <h3>🔄 房间续费</h3>
        </div>
        <div class="modal-body">
          <div style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-size:13px;color:rgba(255,255,255,0.7);">选择续费时长</label>
            <select id="renewDuration" class="sky-input">
              ${options.map(opt => `<option value="${opt.value}" data-price="${opt.price}">${opt.label} (${opt.price}蜡烛)</option>`).join('')}
            </select>
          </div>
          <div style="text-align:center;margin-bottom:20px;">
            <span style="font-size:18px;font-weight:bold;">💰 <span id="renewPrice">${defaultPrice}</span> 蜡烛</span>
          </div>
        </div>
        <div class="modal-footer">
          <button class="sky-btn secondary" onclick="RoomExpire.closeRenewDialog()">取消</button>
          <button class="sky-btn" onclick="RoomExpire.doRenew()">确认续费</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 10);
    
    document.getElementById('renewDuration').onchange = function() {
      const price = this.options[this.selectedIndex].dataset.price;
      document.getElementById('renewPrice').textContent = price;
    };
  },

  async loadPricing() {
    try {
      const response = await fetch('/sky/api/room/pricing');
      const data = await response.json();
      if (data.code === 200 && data.data && data.data.length > 0) {
        this.pricingOptions = data.data.filter(item => item.isActive).map(item => ({
          value: item.total_seconds || item.duration,
          label: item.name,
          price: item.price
        }));
      }
    } catch (error) {
      console.error('加载定价失败:', error);
    }
  },
  
  closeRenewDialog() {
    const modal = document.getElementById('renewModal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },
  
  async doRenew() {
    const durationSelect = document.getElementById('renewDuration');
    const duration = parseInt(durationSelect.value);
    const price = parseInt(durationSelect.options[durationSelect.selectedIndex].dataset.price);
    
    try {
      let token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken');
      if (!token && typeof getCurrentToken === 'function') {
        token = getCurrentToken();
      }
      
      const response = await fetch('/sky/api/room/renew', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          roomId: this.roomId,
          duration: duration,
          price: price
        })
      });
      
      const result = await response.json();
      if (result.code === 200) {
        SkyToast.success(`续费成功！增加 ${duration} 秒`);
        this.closeRenewDialog();
        this.checkExpire();
      } else {
        SkyToast.error(result.message || '续费失败');
      }
    } catch (e) {
      SkyToast.error('网络错误');
    }
  },

  showExpiredModal() {
    if (this.checkInterval) clearInterval(this.checkInterval);
    if (this.expireTimer) clearTimeout(this.expireTimer);
    
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 400px;">
        <div class="modal-header">
          <h3>⏰ 房间已到期</h3>
        </div>
        <div class="modal-body">
          <p style="text-align:center;margin-bottom:20px;color:rgba(255,255,255,0.7);">您的房间租用时间已结束，请续费后继续使用</p>
        </div>
        <div class="modal-footer">
          <button class="sky-btn" onclick="location.href='/sky/'">返回大厅</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 10);
    
    setTimeout(() => {
      location.href = '/sky/';
    }, 5000);
  },

  destroy() {
    if (this.checkInterval) clearInterval(this.checkInterval);
    if (this.expireTimer) clearTimeout(this.expireTimer);
  }
};

window.RoomExpire = RoomExpire;

window.addEventListener('beforeunload', () => {
  RoomExpire.destroy();
});