const RoomShop = {
  rentalOptions: [
    {
      id: '1h',
      name: '1小时',
      duration: 3600,
      price: 2,
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      description: '临时聊天'
    },
    {
      id: '3h',
      name: '3小时',
      duration: 10800,
      price: 5,
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      description: '小型聚会'
    },
    {
      id: '1d',
      name: '1天',
      duration: 86400,
      price: 10,
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      description: '全天可用'
    },
    {
      id: '7d',
      name: '7天',
      duration: 604800,
      price: 50,
      icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      description: '周卡，最划算'
    }
  ],

  async init() {
    await this.loadPricing();
    this.setupEventListeners();
  },

  currentRoomType: 'full',

  async loadPricing(roomType) {
    try {
      const type = roomType || this.currentRoomType || 'full';
      const response = await fetch('/sky/api/room/pricing?roomType=' + encodeURIComponent(type) + '&_=' + Date.now());
      const data = await response.json();
      if (data.code === 200 && data.data) {
        this.rentalOptions = data.data.filter(item => item.isActive).map(item => ({
          id: item.id.toString(),
          name: item.name,
          duration: item.total_seconds || item.duration,
          price: item.price,
          icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
          description: item.description
        }));
      }
    } catch (error) {
      console.error('加载定价失败:', error);
    }
  },

  // 按房间类型切换套餐
  async loadPricingForType(roomType) {
    this.currentRoomType = roomType || 'full';
    await this.loadPricing(this.currentRoomType);
    this.renderRentalDurationOptions();
  },

  renderRentalDurationOptions() {
    const sel = document.getElementById('rentalDuration');
    if (!sel) return;
    if (!this.rentalOptions || this.rentalOptions.length === 0) {
      sel.innerHTML = '<option value="">该房间类型暂未配置租用套餐</option>';
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    sel.innerHTML = this.rentalOptions.map(o =>
      '<option value="' + o.duration + '" data-price="' + o.price + '">' + o.name + ' (' + o.price + '蜡烛)</option>'
    ).join('');
  },

  setupEventListeners() {
  },

  async showModal() {
    await this.loadPricing();
    const modal = this.createModal();
    document.body.appendChild(modal);
    
    setTimeout(() => {
      modal.classList.add('active');
    }, 10);
  },

  closeModal() {
    const modal = document.getElementById('roomShopModal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => {
        modal.remove();
      }, 300);
    }
  },

  createModal() {
    const modal = document.createElement('div');
    modal.id = 'roomShopModal';
    modal.className = 'modal-overlay';
    
    const candles = window.CurrencySystem ? window.CurrencySystem.getCandles() : 0;
    
    modal.innerHTML = `
      <div class="modal-content glass-card custom-modal" style="max-width: 420px;">
        <div class="custom-modal-header">
          <h3><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg> 租用房间</h3>
          <button class="custom-modal-close" onclick="RoomShop.closeModal()">&times;</button>
        </div>
        
        <div class="custom-modal-body">
          <div class="candle-display" style="margin-bottom:16px;text-align:center;">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFD700" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
            <span class="candle-count">${candles}</span>
          </div>
          
          <form autocomplete="off">
          <div class="form-group" style="margin-bottom:12px;">
            <label>房间名称</label>
            <input type="text" id="roomNameInput" class="sky-input" placeholder="请输入房间名称" maxlength="20" autocomplete="off" name="rn_${Date.now()}">
          </div>
          
          <div class="form-group" style="margin-bottom:12px;">
            <label>房间介绍</label>
            <textarea id="roomDescInput" class="sky-input" placeholder="请输入房间介绍" maxlength="100" rows="2" style="resize:none;" autocomplete="off" name="rd_${Date.now()}"></textarea>
          </div>
          
          <div class="form-group" style="margin-bottom:12px;">
            <label>房间密码（可选）</label>
            <input type="password" id="roomSecretInput" class="sky-input" placeholder="设置房间密码，为空则不设置密码" maxlength="20" autocomplete="new-password" name="rs_${Date.now()}">
          </div>
          
          <div class="form-group" style="margin-bottom:12px;">
            <label>房间类型</label>
            <select id="roomTypeSelect" class="sky-input" onchange="RoomShop.loadPricingForType(this.value)">
              <option value="full" selected>星耀厅（语音 + 视频，功能最全）</option>
              <option value="voiceHall">语音厅（纯语音，简洁清爽）</option>
              <option value="live">直播厅（房主开播，观众围观）</option>
              <option value="cinema">放映厅（房主放映，弹幕围观）</option>
            </select>
          </div>
          
          <div class="form-group">
            <label style="margin-bottom:8px;">租用时长</label>
            <select id="rentalDuration" class="sky-input">
              ${this.rentalOptions.map(option => `
                <option value="${option.duration}" data-price="${option.price}" ${option.id === '1h' ? 'selected' : ''}>
                  ${option.name} (${option.price}蜡烛)
                </option>
              `).join('')}
            </select>
          </div>
          </form>
        </div>
        
        <div class="custom-modal-footer">
          <button class="sky-btn secondary" onclick="RoomShop.closeModal()">取消</button>
          <button class="sky-btn" onclick="RoomShop.purchaseRoom()">租用房间</button>
        </div>
      </div>
    `;
    
    // 强制清除自动填充
    setTimeout(() => {
      const n = document.getElementById('roomNameInput');
      const p = document.getElementById('roomSecretInput');
      if (n) n.value = '';
      if (p) p.value = '';
    }, 50);
    
    return modal;
  },

  selectRentalOption(card) {
    const cards = document.querySelectorAll('.room-type-card');
    cards.forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
  },

  purchaseRoom() {
    const roomName = document.getElementById('roomNameInput').value.trim();
    const roomDesc = document.getElementById('roomDescInput').value.trim();
    const roomPassword = document.getElementById('roomSecretInput').value.trim();
    const durationSelect = document.getElementById('rentalDuration');
    const selectedOption = durationSelect ? durationSelect.options[durationSelect.selectedIndex] : null;
    if (!selectedOption || !selectedOption.getAttribute('data-price')) {
      this.showError('该房间类型暂未配置租用套餐，请联系管理员');
      return;
    }
    
    if (!roomName) {
      this.showError('请输入房间名称');
      return;
    }
    
    const duration = parseInt(selectedOption.value);
    const price = parseInt(selectedOption.dataset.price);
    const roomTypeSel = document.getElementById('roomTypeSelect');
    const roomType = roomTypeSel ? roomTypeSel.value : 'full';
    
    const candles = window.CurrencySystem ? window.CurrencySystem.getCandles() : 0;
    
    if (candles < price) {
      this.showError(`蜡烛不足，需要 ${price} 根蜡烛`);
      return;
    }
    
    // 不需要提前调用 spendCandles，createRoom 会在服务端统一扣蜡烛
    this.createRoom(roomName, roomDesc, duration, price, roomPassword, roomType);
  },

  createRoom(roomName, roomDesc, duration, price, password, roomType) {
    const userId = localStorage.getItem('skyUserId');
    const payload = {
      userId,
      roomName,
      description: roomDesc,
      duration,
      price,
      roomType: roomType || 'full',
      isPersonal: true,
      category: '个人房间',
      password
    };
    
    fetch('/sky/api/room/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (typeof getCurrentToken === 'function' ? getCurrentToken() : '')
      },
      body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(data => {
      if (data.code === 200) {
        this.showSuccess('房间租用成功！');
        this.closeModal();

        // 租用成功后立即刷新房间列表（renderRooms 会重新拉取 /rooms 并重渲染左侧栏/分类），
        // 无需手动刷新页面
        if (window.renderRooms) {
          window.renderRooms();
        } else if (window.loadRooms) {
          window.loadRooms();
        }
        // 服务端已扣蜡烛，同步刷新余额显示
        if (window.CurrencySystem && window.CurrencySystem.refresh) {
          window.CurrencySystem.refresh();
        }
      } else {
        this.showError(data.message || '创建房间失败');
      }
    })
    .catch(err => {
      console.error('[房间租用] ⚠️ 异常分支:', err);
      this.showError('网络错误，创建失败');
    });
  },

  showError(message) {
    const toast = document.createElement('div');
    toast.className = 'sky-toast error';
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => toast.remove(), 3000);
  },

  showSuccess(message) {
    const toast = document.createElement('div');
    toast.className = 'sky-toast success';
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => toast.remove(), 3000);
  }
};

window.RoomShop = RoomShop;