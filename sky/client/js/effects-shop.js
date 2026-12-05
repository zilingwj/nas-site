// effects-shop.js - 特效中心面板（租用制）
const EffectsShop = (function () {
  let items = [];
  let packages = [];
  let owned = {};      // { effectKey: { expireAt, expired } }
  let equipped = {};
  let candles = 0;
  let currentTab = 'shop'; // shop | settings
  let typeTab = 'online';  // online | enter_room | send_message
  let buyKey = null; // 当前打开购买弹窗的特效key

  async function loadData() {
    try {
      // 预热头像框注册表（购买/装备头像框时需要渲染）
      if (window.AvatarFrame) {
        try { await AvatarFrame.ensureInit(); } catch (e) {}
      }
      const token = localStorage.getItem('skyToken');
      const res = await fetch('/sky/api/effects/list', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      const result = await res.json();
      if (result.code === 200 && result.data) {
        items = result.data.items || [];
        packages = result.data.packages || [];
        owned = result.data.owned || {};
        equipped = result.data.equipped || {};
        candles = result.data.candles || 0;
      }
      // 如果后端没有套餐，使用默认套餐兜底
      if (!packages || packages.length === 0) {
        packages = [
          { package_key: '10s', name: '10秒测试', duration: 10, duration_unit: 'seconds', price: 1 },
          { package_key: '1min', name: '1分钟', duration: 1, duration_unit: 'minutes', price: 2 },
          { package_key: '10min', name: '10分钟', duration: 10, duration_unit: 'minutes', price: 3 },
          { package_key: '1hour', name: '1小时', duration: 1, duration_unit: 'hours', price: 5 },
          { package_key: '1day', name: '1天', duration: 1, duration_unit: 'days', price: 10 },
          { package_key: '7days', name: '7天', duration: 7, duration_unit: 'days', price: 30 },
          { package_key: '30days', name: '30天', duration: 30, duration_unit: 'days', price: 80 },
          { package_key: 'permanent', name: '永久', duration: 0, duration_unit: 'days', price: 188 }
        ];
      }
    } catch (e) {
      console.error('加载特效数据失败:', e);
    }
  }

  function getTypeLabel(type) {
    return { online: '上线特效', enter_room: '进场特效', send_message: '消息特效' }[type] || type;
  }

  function getColorStyle(colorKey) {
    const map = {
      gold: '#FFD700', purple: '#A855F7', blue: '#3B82F6', green: '#22C55E',
      red: '#EF4444', pink: '#EC4899', cyan: '#06B6D4',
      orange: '#FB923C', white: '#FFFFFF'
    };
    return map[colorKey] || '#FFD700';
  }

  // 生成带动画的 SVG 图标（根据颜色）
  function getEffectSvg(type, colorKey, size) {
    var c = getColorStyle(colorKey);
    var s = size || 32;
    var svgs = {
      online: '<svg viewBox="0 0 32 32" width="' + s + '" height="' + s + '" style="color:' + c + ';display:block;">' +
        '<circle cx="16" cy="16" r="4" fill="currentColor" opacity="0.9">' +
          '<animate attributeName="r" values="3;5;3" dur="1.5s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.5">' +
          '<animate attributeName="r" values="8;13;8" dur="1.5s" repeatCount="indefinite"/>' +
          '<animate attributeName="opacity" values="0.5;0.2;0.5" dur="1.5s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="1" opacity="0.25">' +
          '<animate attributeName="r" values="13;18;13" dur="1.5s" repeatCount="indefinite"/>' +
          '<animate attributeName="opacity" values="0.25;0.08;0.25" dur="1.5s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<path d="M16 4v3M16 25v3M6 16H3M29 16h-3M8.5 8.5l-2-2M25.5 25.5l-2-2M8.5 23.5l-2 2M25.5 6.5l-2 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.4">' +
          '<animate attributeName="opacity" values="0.4;0.1;0.4" dur="3s" repeatCount="indefinite"/>' +
        '</path>' +
      '</svg>',
      enter_room: '<svg viewBox="0 0 32 32" width="' + s + '" height="' + s + '" style="color:' + c + ';display:block;">' +
        '<defs><linearGradient id="portal_' + colorKey + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + c + '" stop-opacity="0.1"/>' +
          '<stop offset="50%" stop-color="' + c + '" stop-opacity="0.5"/><stop offset="100%" stop-color="' + c + '" stop-opacity="0.1"/></linearGradient></defs>' +
        '<ellipse cx="16" cy="16" rx="13" ry="13" fill="url(#portal_' + colorKey + ')" opacity="0.5">' +
          '<animate attributeName="rx" values="13;12;13" dur="3s" repeatCount="indefinite"/>' +
          '<animate attributeName="ry" values="13;12;13" dur="3s" repeatCount="indefinite"/>' +
        '</ellipse>' +
        '<path d="M6 16h14l-4-5M20 16l-4 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="18" y="12" width="3" height="8" rx="1" fill="currentColor" opacity="0.8">' +
          '<animate attributeName="opacity" values="0.8;0.4;0.8" dur="2s" repeatCount="indefinite"/>' +
        '</rect>' +
        '<circle cx="16" cy="16" r="20" fill="none" stroke="currentColor" stroke-width="0.5" opacity="0.2">' +
          '<animate attributeName="r" values="14;20;14" dur="3s" repeatCount="indefinite"/>' +
          '<animate attributeName="opacity" values="0.2;0;0.2" dur="3s" repeatCount="indefinite"/>' +
        '</circle>' +
      '</svg>',
      send_message: '<svg viewBox="0 0 32 32" width="' + s + '" height="' + s + '" style="color:' + c + ';display:block;">' +
        '<path d="M3 5h26v18H8l-5 4V5z" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.6">' +
          '<animate attributeName="opacity" values="0.6;0.8;0.6" dur="2.5s" repeatCount="indefinite"/>' +
        '</path>' +
        '<circle cx="10" cy="14" r="2" fill="currentColor">' +
          '<animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<circle cx="16" cy="14" r="2" fill="currentColor">' +
          '<animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" begin="0.3s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<circle cx="22" cy="14" r="2" fill="currentColor">' +
          '<animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" begin="0.6s" repeatCount="indefinite"/>' +
        '</circle>' +
        '<path d="M8 22l2-3h16" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.3"/>' +
      '</svg>'
    };
    return svgs[type] || svgs.online;
  }

  function getTypeIcon(type, colorKey) {
    return getEffectSvg(type, colorKey || 'gold', 16);
  }

  function getEffectPreviewIcon(type, colorKey) {
    return getEffectSvg(type, colorKey || 'gold', 32);
  }

  // 格式化剩余时间
  function formatExpire(expireAt) {
    if (!expireAt) return '永久';
    const diff = new Date(expireAt) - new Date();
    if (diff <= 0) return '已过期';
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    if (days > 0) return days + '天' + (hours > 0 ? hours + '小时' : '');
    const mins = Math.floor((diff % 3600000) / 60000);
    return (hours > 0 ? hours + '小时' : '') + (mins > 0 ? mins + '分钟' : '');
  }

  // 套餐时长标签（兼容旧版 duration_days）
  function pkgDurationLabel(pkg) {
    var dur = pkg.duration || pkg.duration_days || 0;
    if (dur <= 0) return '永久';
    var units = { seconds:'秒', minutes:'分钟', hours:'小时', days:'天', weeks:'周', months:'月' };
    var u = units[pkg.duration_unit] || '天';
    return dur + u;
  }

  let _inlineContainer = null; // 内联渲染的容器
  let _refreshTimer = null;    // 自动刷新定时器

  function switchTab(tab) {
    currentTab = tab;
    if (_inlineContainer) {
      renderInlineContent(_inlineContainer);
    } else {
      render();
    }
  }

  function switchTypeTab(tab) {
    typeTab = tab;
    if (_inlineContainer) {
      renderInlineContent(_inlineContainer);
    } else {
      render();
    }
  }

  function render() {
    const overlay = document.getElementById('effectsShopOverlay');
    if (!overlay) return;
    const content = overlay.querySelector('.effects-shop-content');
    if (!content) return;

    let html = `
      <div class="effects-shop-header">
        <h3>✨ 特效中心</h3>
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="color:#FFD700;font-size:14px;">🕯️ ${candles}</div>
          <button onclick="EffectsShop.hide()" style="width:32px;height:32px;background:rgba(255,255,255,0.1);border:none;border-radius:50%;color:#fff;cursor:pointer;font-size:18px;">×</button>
        </div>
      </div>
    `;

    html += renderShopTab();
    // 购买弹窗
    html += renderBuyPopup();

    content.innerHTML = html;
  }

  function renderShopTab() {
    const types = ['online', 'enter_room', 'send_message', 'avatar_frame'];
    const typeLabels = { online: '上线特效', enter_room: '进场特效', send_message: '消息特效', avatar_frame: '头像框' };
    const typeIcons = { online: '🌟', enter_room: '🚪', send_message: '💬', avatar_frame: '🖼️' };

    let html = `<div class="effects-shop-body">`;

    // 类型标签页
    html += `<div class="ep-type-tabs" style="display:flex;gap:4px;margin-bottom:16px;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:8px;">`;
    for (const t of types) {
      const active = t === typeTab ? ' active' : '';
      html += `<button class="ep-type-tab${active}" onclick="EffectsShop.switchTypeTab('${t}')" style="flex:1;padding:8px 12px;border:none;border-radius:8px;background:${t === typeTab ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)'};color:${t === typeTab ? '#667eea' : 'rgba(255,255,255,0.6)'};font-size:13px;cursor:pointer;font-weight:${t === typeTab ? '600' : '400'};transition:all 0.2s;">${typeIcons[t]} ${typeLabels[t]}</button>`;
    }
    html += `</div>`;

    // 只渲染当前选中的类型
    const type = typeTab;
    const typeItems = items.filter(i => i.type === type);
    if (typeItems.length > 0) {
      const equippedKey = equipped[type];
      html += `<div class="effects-type-section">`;
      html += `<div class="effects-type-title">${getTypeIcon(type)} ${getTypeLabel(type)}</div>`;
      html += `<div class="effects-grid">`;

      for (const item of typeItems) {
        const ownInfo = owned[item.effect_key];
        const isOwned = ownInfo && !ownInfo.expired;
        const isExpired = ownInfo && ownInfo.expired;
        const isEquipped = equippedKey === item.effect_key;
        const colorHex = getColorStyle(item.color);

        // 计算剩余时间状态
        var expireText = '';
        var expireClass = '';
        var expireWarn = false;
        if (isOwned) {
          var diff = ownInfo.expireAt ? new Date(ownInfo.expireAt) - new Date() : Infinity;
          if (!ownInfo.expireAt) {
            expireText = '永久';
            expireClass = 'expire-permanent';
          } else if (diff <= 0) {
            expireText = '已过期';
            expireClass = 'expired';
            expireWarn = true;
          } else {
            var days = Math.floor(diff / 86400000);
            var hours = Math.floor((diff % 86400000) / 3600000);
            if (days > 0) {
              expireText = days + '天' + (hours > 0 ? hours + '小时' : '');
            } else {
              var mins = Math.floor((diff % 3600000) / 60000);
              expireText = (hours > 0 ? hours + '小时' : '') + (mins > 0 ? mins + '分钟' : '') + '';
            }
            if (days < 3 && ownInfo.expireAt) {
              expireClass = 'expire-warning';
              expireWarn = true;
            }
          }
        } else if (isExpired) {
          expireText = '已过期';
          expireClass = 'expired';
          expireWarn = true;
        }

        html += `
          <div class="effect-card ${isEquipped ? 'equipped' : ''} ${!isOwned && !isExpired ? 'locked' : ''} ${isExpired ? 'expired' : ''}"
               style="--effect-color:${colorHex};">
            <div class="effect-preview" onclick="EffectsShop.preview('${item.effect_key}','${type}')" style="color:${colorHex};">
              ${type === 'avatar_frame' && window.AvatarFrame
                ? AvatarFrame.wrap('<div style="width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#667eea,#764ba2);display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px;">🙂</div>', item.effect_key)
                : getEffectPreviewIcon(type, item.color)}
            </div>
            <div class="effect-info">
              <div class="effect-name">${item.name}</div>
        `;

        // 状态标签（没有购买也占位保持按钮对齐）
        if (isOwned || isExpired) {
          html += `<div class="effect-status ${expireClass}">`;
          if (expireWarn && isOwned) html += `<span class="ep-renew-badge">即将到期</span>`;
          html += expireText;
          html += `</div>`;
        } else {
          html += `<div class="effect-status">&nbsp;</div>`;
        }

        html += `<div class="effect-actions">`;

        // 购买/续期按钮（始终显示）
        if (isOwned && !isExpired) {
          html += `<button class="btn-rent" onclick="EffectsShop.buy('${item.effect_key}')">续期</button>`;
        } else {
          html += `<button class="btn-rent" onclick="EffectsShop.buy('${item.effect_key}')">${isExpired ? '续期' : '购买'}</button>`;
        }

        // 装备/卸下按钮
        if (isEquipped) {
          html += `<button class="btn-unequip" onclick="EffectsShop.unequip('${type}')">卸下</button>`;
        } else if (isOwned && !isExpired) {
          html += `<button class="btn-equip" onclick="EffectsShop.equip('${item.effect_key}','${type}')">装备</button>`;
        }

        html += `</div></div></div>`;
      }

      html += `</div></div>`;
    } else {
      html += `<div style="text-align:center;color:rgba(255,255,255,0.5);padding:40px;">该分类暂无特效</div>`;
    }

    html += `</div>`;

    // 购买弹窗
    html += renderBuyPopup();


    html += `</div>`;
    return html;
  }

  // 购买弹窗：点击购买时显示，直接选套餐立即购买
  function renderBuyPopup() {
    if (!buyKey) return '';
    const item = items.find(i => i.effect_key === buyKey);
    if (!item) { buyKey = null; return ''; }
    const colorHex = getColorStyle(item.color);

    let html = `
      <div class="ep-buy-overlay">
        <div class="ep-buy-popup" style="--effect-color:${colorHex};">
          <div class="ep-buy-header">
            <span>${item.name}</span>
            <button onclick="EffectsShop.closeBuy()" class="ep-buy-close">×</button>
          </div>
          <div class="ep-buy-body">
    `;

    for (const pkg of packages) {
      var pkgLabel = pkgDurationLabel(pkg);
      var canAfford = candles >= parseInt(pkg.price);
      html += `
        <div class="ep-buy-option ${canAfford ? '' : 'unaffordable'}"
             onclick="EffectsShop.buyPackage('${item.effect_key}','${pkg.package_key}')">
          <div class="ep-buy-option-name">${pkg.name}</div>
          <div class="ep-buy-option-dur">${pkgLabel}</div>
          <div class="ep-buy-option-price">🕯️ ${pkg.price}</div>
          ${!canAfford ? '<div class="ep-buy-option-short">蜡烛不足</div>' : ''}
        </div>
      `;
    }

    html += `
          </div>
          <div class="ep-buy-footer">当前蜡烛：🕯️ ${candles}</div>
        </div>
      </div>
    `;
    return html;
  }

  function buy(effectKey) {
    buyKey = effectKey;
    reRender();
  }

  function closeBuy() {
    buyKey = null;
    reRender();
  }

  async function buyPackage(effectKey, packageKey) {
    const pkg = packages.find(p => p.package_key === packageKey);
    if (pkg && candles < parseInt(pkg.price)) {
      if (window.SkyToast) SkyToast.error('蜡烛不足，请先充值');
      return;
    }
    try {
      const token = localStorage.getItem('skyToken');
      const res = await fetch('/sky/api/effects/rent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ effectKey, packageKey })
      });
      const result = await res.json();
      if (result.code === 200) {
        if (window.SkyToast) SkyToast.success('购买成功');
        buyKey = null;
        await loadData();
        reRender();
      } else {
        if (window.SkyToast) SkyToast.error(result.message || '购买失败');
      }
    } catch (e) {
      console.error('购买失败:', e);
      if (window.SkyToast) SkyToast.error('网络错误');
    }
  }

  function reRender() {
    if (_inlineContainer) {
      renderInlineContent(_inlineContainer);
    } else {
      render();
    }
  }

  async function equip(effectKey, type) {
    try {
      const token = localStorage.getItem('skyToken');
      const res = await fetch('/sky/api/effects/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ effectKey })
      });
      const result = await res.json();
      if (result.code === 200) {
        equipped = result.data.equipped;
        if (window.AvatarFrame) { AvatarFrame.setMyEquipped(equipped); window.myEquippedEffects = equipped; }
        window.dispatchEvent(new CustomEvent('avatarframe:update'));
        if (window.SkyToast) SkyToast.success('装备成功');
        reRender();
      } else {
        if (window.SkyToast) SkyToast.error(result.message || '装备失败');
      }
    } catch (e) {
      console.error('装备失败:', e);
    }
  }

  async function unequip(type) {
    try {
      const token = localStorage.getItem('skyToken');
      const res = await fetch('/sky/api/effects/unequip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ type })
      });
      const result = await res.json();
      if (result.code === 200) {
        equipped = result.data.equipped;
        if (window.AvatarFrame) { AvatarFrame.setMyEquipped(equipped); window.myEquippedEffects = equipped; }
        window.dispatchEvent(new CustomEvent('avatarframe:update'));
        if (window.SkyToast) SkyToast.success('卸载成功');
        reRender();
      }
    } catch (e) {
      console.error('卸载失败:', e);
    }
  }

  // 内联渲染特效内容到指定容器
  function renderInlineContent(container) {
    if (!container) return;
    let html = '';
    html += '<div class="effects-shop-content-inline">';
    html += renderShopTab();
    // 购买弹窗
    html += renderBuyPopup();
    html += '</div>';
    container.innerHTML = html;
  }

  function renderSettingsTab() {
    const s = EffectsPlayer.getSettings();
    let html = `<div class="effects-shop-body">`;
    html += `<div class="effects-settings-section">`;
    html += `<div class="effects-settings-title">屏蔽设置</div>`;
    html += `<div class="effects-settings-desc">大量用户同时使用特效可能导致卡顿，可在此屏蔽他人特效。</div>`;

    html += `
      <div class="effects-setting-row">
        <div class="effects-setting-info">
          <div class="effects-setting-name">全局特效开关</div>
          <div class="effects-setting-desc">关闭后将屏蔽所有特效</div>
        </div>
        <label class="ep-toggle">
          <input type="checkbox" ${s.enabled ? 'checked' : ''} onchange="EffectsShop.toggleSetting('enabled', this.checked)">
          <span class="ep-toggle-slider"></span>
        </label>
      </div>
      <div class="effects-settings-divider"></div>
    `;

    const toggles = [
      { key: 'blockOnline', label: '屏蔽上线特效', desc: '不显示其他用户的上线特效' },
      { key: 'blockEnter', label: '屏蔽进场特效', desc: '不显示其他用户的房间进场特效' },
      { key: 'blockMessage', label: '屏蔽消息特效', desc: '不显示其他用户的聊天消息特效' }
    ];

    for (const t of toggles) {
      html += `
        <div class="effects-setting-row">
          <div class="effects-setting-info">
            <div class="effects-setting-name">${t.label}</div>
            <div class="effects-setting-desc">${t.desc}</div>
          </div>
          <label class="ep-toggle">
            <input type="checkbox" ${s[t.key] ? 'checked' : ''} onchange="EffectsShop.toggleSetting('${t.key}', this.checked)">
            <span class="ep-toggle-slider"></span>
          </label>
        </div>
      `;
    }

    html += `</div></div>`;
    return html;
  }

  function toggleSetting(key, value) {
    EffectsPlayer.updateSettings({ [key]: value });
    if (window.SkyToast) {
      const labels = { enabled: '全局特效', blockOnline: '上线特效屏蔽', blockEnter: '进场特效屏蔽', blockMessage: '消息特效屏蔽' };
      SkyToast.success(labels[key] + (value ? '已开启' : '已关闭'));
    }
  }

  function preview(effectKey, type) {
    if (type === 'avatar_frame') return; // 头像框在卡片中已实时预览，无需播放画布特效
    if (type === 'online') {
      EffectsPlayer.playOnlineEffect(effectKey, { nickname: '预览' });
    } else if (type === 'enter_room') {
      EffectsPlayer.playEnterEffect(effectKey, null, { nickname: '预览' });
    } else if (type === 'send_message') {
      EffectsPlayer.playMessageEffect(effectKey, null);
    }
  }

  function show() {
    let overlay = document.getElementById('effectsShopOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'effectsShopOverlay';
      overlay.className = 'effects-shop-overlay';
      overlay.innerHTML = '<div class="effects-shop-content"></div>';
      // 弹窗仅通过右上角 × 按钮关闭，不再支持点击遮罩关闭
      document.body.appendChild(overlay);
      injectStyles();
    }
    overlay.classList.add('active');
    loadData().then(() => render());
    // 每30秒自动刷新剩余时间
    if (_refreshTimer) clearInterval(_refreshTimer);
    _refreshTimer = setInterval(function() {
      loadData().then(function() {
        if (document.getElementById('effectsShopOverlay')?.classList.contains('active')) {
          reRender();
        }
      });
    }, 30000);
  }

  function hide() {
    const overlay = document.getElementById('effectsShopOverlay');
    if (overlay) overlay.classList.remove('active');
    buyKey = null;
    if (_refreshTimer) { clearInterval(_refreshTimer); _refreshTimer = null; }
  }

  function injectStyles() {
    if (document.getElementById('effectsShopStyles')) return;
    const style = document.createElement('style');
    style.id = 'effectsShopStyles';
    style.textContent = `
      .effects-shop-overlay {
        position: fixed; top: 0; left: 0; right: 0; bottom: 0;
        background: transparent; z-index: 100000;
        display: none; align-items: center; justify-content: center;
      }
      .effects-shop-overlay.active { display: flex; }
      .effects-shop-content {
        background: rgba(20,20,35,0.95); border-radius: 16px;
        width: 90%; max-width: 720px; max-height: 80vh; overflow: hidden;
        display: flex; flex-direction: column; position: relative;
        border: 1px solid rgba(255,255,255,0.1);
        box-shadow: 0 20px 60px rgba(0,0,0,0.5);
      }
      .effects-shop-content-inline { display: flex !important; flex-direction: column !important; height:100% !important; min-height:0 !important; overflow:hidden !important; position:relative !important; }
      .effects-shop-header {
        display: flex !important; justify-content: space-between !important; align-items: center !important;
        padding: 16px 20px; border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .effects-shop-header h3 { margin: 0; color: #FFD700; font-size: 18px; }
      .effects-tabs { display: flex !important; flex-direction: row !important; border-bottom: 1px solid rgba(255,255,255,0.1); }
      .effects-tab {
        flex: 1 !important; padding: 12px; text-align: center; cursor: pointer;
        color: rgba(255,255,255,0.5); font-size: 14px; font-weight: 500;
        transition: all 0.2s; border-bottom: 2px solid transparent;
      }
      .effects-tab:hover { color: rgba(255,255,255,0.8); }
      .effects-tab.active { color: #FFD700; border-bottom-color: #FFD700; }
      .effects-shop-body { flex:1 !important; min-height:0 !important; padding: 16px 20px; overflow-y: auto !important; }
      .effects-settings-section { margin-bottom: 20px; }
      .effects-settings-title { font-size: 15px; font-weight: 600; color: var(--text-primary, rgba(255,255,255,0.9)); margin-bottom: 6px; }
      .effects-settings-desc { font-size: 12px; color: var(--text-muted, rgba(255,255,255,0.4)); margin-bottom: 16px; }
      .effects-setting-row { display: flex !important; justify-content: space-between !important; align-items: center !important; padding: 12px 0; }
      .effects-setting-name { font-size: 14px; color: var(--text-tag, rgba(255,255,255,0.8)); }
      .effects-setting-desc { font-size: 12px; color: var(--text-muted, rgba(255,255,255,0.35)); margin-top: 2px; }
      .effects-settings-divider { height: 1px; background: var(--glass-border, rgba(255,255,255,0.08)); opacity: 0.35; margin: 8px 0; }
      .ep-toggle { position: relative; display: inline-block; width: 44px; height: 24px; flex-shrink: 0; }
      .ep-toggle input { opacity: 0; width: 0; height: 0; }
      .ep-toggle-slider {
        position: absolute; cursor: pointer; inset: 0;
        background: rgba(255,255,255,0.15); border-radius: 24px; transition: 0.3s;
      }
      .ep-toggle-slider:before {
        content: ""; position: absolute; height: 18px; width: 18px;
        left: 3px; bottom: 3px; background: #fff; border-radius: 50%; transition: 0.3s;
      }
      .ep-toggle input:checked + .ep-toggle-slider { background: var(--accent-gold, #FFD700); }
      .ep-toggle input:checked + .ep-toggle-slider:before { transform: translateX(20px); }
      .effects-type-section { margin-bottom: 24px; }
      .effects-type-title { color: var(--text-tag, rgba(255,255,255,0.8)); font-size: 14px; font-weight: 600; margin-bottom: 10px; }
      .effects-grid { display: grid !important; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)) !important; gap: 12px !important; }
      .effect-card {
        background: rgba(255,255,255,0.05); border-radius: 10px; padding: 12px;
        border: 1px solid rgba(255,255,255,0.08); transition: all 0.2s; text-align: center;
      }
      .effect-card:hover { border-color: var(--effect-color); transform: translateY(-2px); }
      .effect-card.equipped { border-color: var(--effect-color); box-shadow: 0 0 12px var(--effect-color); }
      .effect-card.locked { opacity: 0.7; }
      .effect-card.expired { opacity: 0.5; }
      .effect-preview {
        width: 50px; height: 50px; margin: 0 auto 8px; cursor: pointer;
        display: flex; align-items: center; justify-content: center; position: relative;
        transition: transform 0.2s;
      }
      .effect-preview:hover { transform: scale(1.2); }
      .effect-name { color: rgba(255,255,255,0.9); font-size: 12px; margin-bottom: 4px; }
      .effect-status { font-size: 11px; color: rgba(255,215,0,0.7); margin-bottom: 2px; min-height:16px; }
      .effect-status.expire-warning { color: #f97316; }
      .effect-status.expire-permanent { color: rgba(100,255,100,0.6); }
      .effect-status .ep-renew-badge {
        display: inline-block; background: #f97316; color: #fff; font-size: 9px;
        padding: 1px 5px; border-radius: 8px; margin-right: 4px; vertical-align: middle;
        animation: ep-blink 1s ease-in-out infinite;
      }
      @keyframes ep-blink {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.4; }
      }
      .effect-actions button {
        flex:1; padding: 5px 0; border: none; border-radius: 6px;
        font-size: 12px; cursor: pointer; font-weight: 500; transition: all 0.2s;
      }
      .effect-actions { display:flex; gap:4px; }
      .btn-equip { background: var(--effect-color); color: #000; }
      .btn-equip:hover { filter: brightness(1.2); }
      .btn-unequip { background: rgba(255,255,255,0.15); color: #fff; }
      .btn-rent { background: rgba(255,215,0,0.2); color: #FFD700; border: 1px solid rgba(255,215,0,0.4) !important; }
      .btn-rent:hover { background: rgba(255,215,0,0.35); }
      .btn-renew { background: rgba(255,100,0,0.2); color: #f97316; border: 1px solid rgba(255,100,0,0.4) !important; }
      .btn-renew:hover { background: rgba(255,100,0,0.35); }
      /* 购买弹窗 */
      .ep-buy-overlay {
        position: absolute; inset: 0; background: rgba(0,0,0,0.5);
        display: flex; align-items: center; justify-content: center; z-index: 10;
      }
      .ep-buy-popup {
        background: rgba(30,30,45,0.98); border-radius: 12px; padding: 0;
        width: 90%; max-width: 350px; border: 1px solid var(--effect-color);
        box-shadow: 0 10px 40px rgba(0,0,0,0.5);
      }
      .ep-buy-header {
        display: flex; justify-content: space-between; align-items: center;
        padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,0.1);
        color: var(--effect-color); font-size: 15px; font-weight: 600;
      }
      .ep-buy-close {
        width: 26px; height: 26px; background: rgba(255,255,255,0.1);
        border: none; border-radius: 50%; color: #fff; cursor: pointer; font-size: 16px;
      }
      .ep-buy-body { padding: 14px 18px; display: flex; flex-direction: column; gap: 8px; }
      .ep-buy-option {
        display: flex; justify-content: space-between; align-items: center;
        padding: 12px 14px; background: rgba(255,255,255,0.05); border-radius: 8px;
        cursor: pointer; transition: all 0.2s; border: 1px solid rgba(255,255,255,0.08);
      }
      .ep-buy-option:hover { background: rgba(255,255,255,0.12); border-color: var(--effect-color); }
      .ep-buy-option.unaffordable { opacity: 0.45; cursor: not-allowed; }
      .ep-buy-option-name { font-size: 13px; color: #fff; font-weight: 500; }
      .ep-buy-option-dur { font-size: 11px; color: rgba(255,255,255,0.4); }
      .ep-buy-option-price { font-size: 13px; color: #FFD700; font-weight: 600; }
      .ep-buy-option-short { font-size: 10px; color: #ef4444; }
      .ep-buy-footer {
        padding: 10px 18px; border-top: 1px solid rgba(255,255,255,0.1);
        font-size: 12px; color: rgba(255,255,255,0.5); text-align: right;
      }
      /* 套餐信息栏 */
      .ep-packages-info {
        margin-top: 16px; padding: 12px 16px;
        background: rgba(255,255,255,0.03); border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.06);
      }
      .ep-packages-title { font-size: 13px; color: rgba(255,255,255,0.6); margin-bottom: 8px; }
      .ep-packages-grid { display: flex; gap: 8px; flex-wrap: wrap; }
      .ep-package-item {
        flex: 1; min-width: 100px; padding: 8px 10px;
        background: rgba(255,255,255,0.05); border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.1); text-align: center;
      }
      .ep-package-name { font-size: 12px; color: rgba(255,255,255,0.8); font-weight: 500; }
      .ep-package-dur { font-size: 11px; color: rgba(255,255,255,0.4); margin: 2px 0; }
      .ep-package-price { font-size: 13px; color: #FFD700; font-weight: 600; }
    `;
    document.head.appendChild(style);
  }

  // 立即注入样式（供内联模式使用）- 必须在 return 之前执行
  if (!document.getElementById('effectsShopStyles')) injectStyles();

  return {
    show: show, hide: hide, loadData: loadData,
    equip: equip, unequip: unequip,
    buy: buy, closeBuy: closeBuy, buyPackage: buyPackage,
    preview: preview, switchTab: switchTab, switchTypeTab: switchTypeTab, toggleSetting: toggleSetting,
    // 内联渲染支持
    renderInline: function(container) {
      _inlineContainer = container;
      renderInlineContent(container);
    },
    loadDataAndRenderInline: async function(container) {
      await loadData();
      _inlineContainer = container;
      // 清除加载状态的 flex 样式，恢复为普通块级布局
      container.style.cssText = 'height:100%;';
      renderInlineContent(container);
    }
  };
})();

window.EffectsShop = EffectsShop;
