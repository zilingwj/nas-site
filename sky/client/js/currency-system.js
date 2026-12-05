// currency-system.js - 货币系统模块（简化版）

const CurrencySystem = {
  candles: 0,
  userId: null,

  init(userId) {
    if (userId) {
      this.userId = userId;
    } else {
      this.userId = this.getUserIdFromAnywhere();
    }
    if (this.userId) {
      this.loadFromDB();
      this.startSyncTimer();
    } else {
    }
  },
  
  getUserIdFromAnywhere() {
    const localUserId = localStorage.getItem('skyUserId') || sessionStorage.getItem('skyUserId');
    if (localUserId) return localUserId;
    
    const token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken');
    if (!token) return null;
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(atob(parts[1]));
        return payload.userId;
      }
    } catch (e) {}
    return null;
  },
  
  ensureInit() {
    if (!this.userId) {
      this.userId = this.getUserIdFromAnywhere();
      if (this.userId) {
        this.loadFromDB();
        this.startSyncTimer();
      }
    }
  },

  async loadFromDB() {
    try {
      const response = await fetch(`/sky/api/currency/info?userId=${this.userId}`);
      const data = await response.json();
      if (data.code === 200 && data.data) {
        this.candles = data.data.candles || 0;
        this.render();
      }
    } catch (e) {
      console.error('加载蜡烛失败:', e);
    }
  },

  startSyncTimer() {
    if (this.syncTimer) clearInterval(this.syncTimer);
    this.syncTimer = setInterval(() => {
      this.syncFromDB();
    }, 5000);
  },

  async syncFromDB() {
    if (!this.userId) return;
    try {
      const response = await fetch(`/sky/api/currency/info?userId=${this.userId}`);
      const data = await response.json();
      if (data.code === 200 && data.data) {
        const serverCandles = data.data.candles || 0;
        if (serverCandles !== this.candles) {
          this.candles = serverCandles;
          this.render();
        }
      }
    } catch (e) {}
  },

  async addCandles(amount) {
    this.candles += amount;
    this.render();
    try {
      await fetch('/sky/api/currency/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: this.userId, amount, reason: '在线奖励' })
      });
    } catch (e) {}
  },

  async spendCandles(amount) {
    if (this.candles >= amount) {
      this.candles -= amount;
      this.render();
      try {
        const response = await fetch('/sky/api/currency/spend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: this.userId, amount, reason: '购买消费' })
        });
        const data = await response.json();
        if (data.code !== 200) {
          this.candles += amount;
          this.render();
          return false;
        }
      } catch (e) {
        this.candles += amount;
        this.render();
        return false;
      }
      return true;
    }
    return false;
  },

  getCandles() {
    return this.candles;
  },

  render() {
    const candleEl = document.getElementById('userCandles');
    if (candleEl) {
      candleEl.textContent = this.candles;
    }
    const headerCandleEl = document.getElementById('headerCandles');
    if (headerCandleEl) {
      headerCandleEl.textContent = this.candles;
    }
  },

  destroy() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }
};

window.CurrencySystem = CurrencySystem;

window.addEventListener('beforeunload', () => {
  CurrencySystem.destroy();
});

window.addEventListener('storage', (e) => {
  if (e.key === 'skyUserId' || e.key === 'skyToken') {
    CurrencySystem.ensureInit();
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    CurrencySystem.ensureInit();
  }
});