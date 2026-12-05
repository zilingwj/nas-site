const RoomUpgrade = {
  features: [],

  async init() {
    await this.loadFeatures();
  },

  async loadFeatures() {
    const roomId = new URLSearchParams(location.search).get('room');
    if (!roomId) return;
    try {
      const response = await fetch(`/sky/api/room/features/${roomId}`);
      const data = await response.json();
      if (data.code === 200) {
        this.features = data.data;
      }
    } catch (e) {}
  },

  async checkFeature(featureName) {
    if (this.features.length === 0) {
      await this.loadFeatures();
    }
    const feature = this.features.find(f => f.feature_name === featureName);
    return feature ? feature.isEnabled : false;
  },

  async tryUseFeature(featureName) {
    const isEnabled = await this.checkFeature(featureName);
    if (isEnabled) return true;
    
    const feature = this.features.find(f => f.feature_name === featureName);
    if (!feature) return false;
    
    this.showUpgradeModal(feature);
    return false;
  },

  showUpgradeModal(feature) {
    const modal = document.createElement('div');
    modal.id = 'upgradeModal';
    modal.className = 'modal-overlay';
    
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 420px;">
        <div class="modal-header">
          <h3><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg> 开通${feature.feature_label}</h3>
          <button class="modal-close" onclick="RoomUpgrade.closeModal()">×</button>
        </div>
        
        <div class="modal-body">
          <div style="text-align:center;margin-bottom:20px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#FFD700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
          </div>
          
          <h4 style="text-align:center;margin:0 0 8px 0;">${feature.feature_label}</h4>
          <p style="text-align:center;color:rgba(255,255,255,0.6);font-size:14px;margin:0 0 20px 0;">${feature.description}</p>
          
          <div class="candle-display" style="justify-content:center;margin-bottom:16px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFD700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
            <span class="candle-count" style="font-size:24px;">${feature.currentPrice}</span>
          </div>
          
          <div style="color:rgba(255,255,255,0.5);font-size:12px;text-align:center;">
            当前拥有: <span style="color:#FFD700;">${window.CurrencySystem ? CurrencySystem.getCandles() : 0}</span> 根蜡烛
          </div>
        </div>
        
        <div class="modal-footer">
          <button class="sky-btn secondary" onclick="RoomUpgrade.closeModal()">取消</button>
          <button class="sky-btn" onclick="RoomUpgrade.purchaseFeature('${feature.feature_name}')">确认开通</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 10);
  },

  closeModal() {
    const modal = document.getElementById('upgradeModal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },

  async purchaseFeature(featureName) {
    const roomId = new URLSearchParams(location.search).get('room');
    if (!roomId) return;
    
    const feature = this.features.find(f => f.feature_name === featureName);
    if (!feature) return;
    
    // 服务端 upgrade API 会统一扣费，客户端仅检查余额
    if ((window.CurrencySystem ? CurrencySystem.getCandles() : 0) < feature.currentPrice) {
      this.showToast('蜡烛不足', 'error');
      return;
    }
    
    try {
      const response = await fetch('/sky/api/room/upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId, roomId, featureName })
      });
      const data = await response.json();
      
      if (data.code === 200) {
        this.showToast('开通成功！', 'success');
        this.closeModal();
        await this.loadFeatures();
        // 刷新本地蜡烛余额
        if (window.CurrencySystem && typeof CurrencySystem.loadFromDB === 'function') {
          CurrencySystem.loadFromDB();
        }
        if (window.onFeatureUpgraded) {
          window.onFeatureUpgraded(featureName);
        }
      } else {
        this.showToast(data.message || '开通失败', 'error');
      }
    } catch (e) {
      this.showToast('网络错误', 'error');
    }
  },

  showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = `sky-toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }
};

window.RoomUpgrade = RoomUpgrade;