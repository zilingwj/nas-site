// ========== 屏幕共享模块 ==========
// 屏幕共享排队系统
let screenQueue = [];
let myQueuePosition = -1;

// 共享类型：'screen' | 'camera-user' | 'camera-environment'
let pendingShareType = 'screen';

// ========== 本地视频点播（与点歌共用队列与播放器，P2P 推流给他人） ==========
// 流程：选择本地文件 → 用 URL.createObjectURL 生成本机地址 → 本机播放，
// 不调用上传接口、不向服务器发送 video_order，因此视频文件不会离开你的设备。
// 同时用 #mvVideoPlayer.captureStream() 捕获正在播放的画面/声音，通过 WebRTC（mediaType:'localVideo'）
// 实时推给房间内其他人，他人在中间「视频播放」窗口观看（仅观看，不可控）。
// 操作逻辑与点歌一致：弹窗中点「播放本地视频」→ 选文件 → 进入同一「已点歌曲」队列 → 在中间视频窗口播放（同一套播放/暂停/音量/进度控件，仅本人可控制）。
// 互斥：点歌队列有歌曲时不可选本地视频；有本地视频时不可点歌。

// 打开文件选择器（与点歌同受「禁止点歌」控制，且与歌曲点播互斥）
function shareLocalVideo() {
  const dropdown = document.getElementById('shareMenuDropdown');
  if (dropdown) dropdown.classList.remove('show');

  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌（含视频点播）', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止点歌');
    return;
  }

  // 互斥规则：点歌队列有歌曲 / 已有本地音乐时，不允许选择本地视频
  if (typeof musicQueue !== 'undefined' && musicQueue.length > 0) {
    showWarning('点歌队列有歌曲', '当前有点歌歌曲正在播放/排队，无法选择本地视频', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('点歌队列有歌曲时不能选本地视频');
    return;
  }
  if (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0) {
    showWarning('已有本地音乐', '当前正在播放/排队本地音乐，无法选择本地视频', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('本地音乐播放时不能选本地视频');
    return;
  }

  let input = document.getElementById('localVideoInput');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.id = 'localVideoInput';
    input.accept = 'video/*';
    input.multiple = true; // 支持一次选择多个本地视频
    input.style.display = 'none';
    input.onchange = onLocalVideoSelected;
    document.body.appendChild(input);
  }
  input.click();
}

async function onLocalVideoSelected(e) {
  const files = e.target.files ? Array.from(e.target.files) : [];
  e.target.value = ''; // 清空，允许再次选择同一文件
  if (files.length === 0) return;

  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌（含视频点播）', 3000, 'warning');
    return;
  }

  // 互斥规则：点歌队列里有歌曲 / 已有本地音乐时，不允许加入本地视频（防止与点歌/本地音乐冲突）
  if (typeof musicQueue !== 'undefined' && musicQueue.length > 0) {
    showWarning('点歌队列有歌曲', '当前有点歌歌曲正在播放/排队，无法选择本地视频', 3000, 'warning');
    return;
  }
  if (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0) {
    showWarning('已有本地音乐', '当前正在播放/排队本地音乐，无法选择本地视频', 3000, 'warning');
    return;
  }

  // 房间级互斥锁：申请占用（其他人在放点歌/本地视频/本地音乐时会被拒绝）
  if (typeof ecAcquireMediaLock === 'function') {
    const acquired = await ecAcquireMediaLock('localVideo');
    if (!acquired) return;
  }

  // 计费（参照点歌，仍按视频点播计费）
  const ok = await FeaturePricing.requestFeature('video_share', '本地视频点播');
  if (!ok) {
    if (typeof ecReleaseMediaLockIfMine === 'function') ecReleaseMediaLockIfMine();
    return;
  }

  const added = [];
  for (const file of files) {
    // 读取视频时长（失败不阻塞）
    let duration = 0;
    try {
      duration = await new Promise((resolve) => {
        const tmpUrl = URL.createObjectURL(file);
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => { const d = v.duration || 0; URL.revokeObjectURL(tmpUrl); resolve(d); };
        v.onerror = () => { URL.revokeObjectURL(tmpUrl); resolve(0); };
        v.src = tmpUrl;
      });
    } catch (err) { duration = 0; }

    // 关键：不上传，直接用浏览器本地对象地址播放（文件不会离开本机）
    const objectUrl = URL.createObjectURL(file);
    const item = {
      type: 'video',
      local: true,
      videoUrl: objectUrl,
      fileName: file.name,
      fileSize: file.size,
      duration: duration,
      requesterId: myId,
      requesterName: nickname,
      hash: 'local_' + Date.now() + '_' + Math.floor(Math.random() * 1000)
    };
    localVideoQueue.push(item);
    added.push(item);
  }

  // 与点歌行为一致：关闭弹窗并刷新队列
  if (isMusicModalOpen) toggleMusicOrderModal();
  renderMusicQueue();

  showWarning('已加入本地播放', `已添加 ${added.length} 个本地视频（仅本机播放、不上传，并通过 P2P 推流给他人观看）`, 3000, 'success');

  // 若当前视频窗口空闲，自动播放第一个本地视频
  if (!window.isMusicPlaying && !isLocalVideoMode && !isLocalMusicMode && localVideoQueue.length > 0) {
    playLocalVideo(localVideoQueue[0]);
  }
}

// ========== 本地音乐点播（与点歌共用队列和播放器，仅本机播放 + 扣费，不 P2P 推流） ==========
// 流程：选择本地音频文件 → URL.createObjectURL 生成本机地址 → 本机播放，
// 不调用上传接口、不向服务器发送 video_order / music 同步，因此音乐文件不会离开你的设备，仅本人可听。
// 操作逻辑与本地视频、点歌一致：弹窗中点「播放本地音乐」→ 选文件 → 进入同一「已点歌曲」队列 → 在中间视频窗口播放（同一套播放/暂停/音量/进度控件，仅本人可控制）。
// 互斥：点歌队列有歌曲 / 已有本地视频时，不允许选择本地音乐；有本地音乐时不可点歌。
function shareLocalMusic() {
  const dropdown = document.getElementById('shareMenuDropdown');
  if (dropdown) dropdown.classList.remove('show');

  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌（含本地音乐）', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止点歌');
    return;
  }

  // 互斥规则：点歌队列有歌曲 / 已有本地视频时，不允许选择本地音乐
  if (typeof musicQueue !== 'undefined' && musicQueue.length > 0) {
    showWarning('点歌队列有歌曲', '当前有点歌歌曲正在播放/排队，无法选择本地音乐', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('点歌队列有歌曲时不能选本地音乐');
    return;
  }
  if (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0) {
    showWarning('已有本地视频', '当前正在播放/排队本地视频，无法选择本地音乐', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('本地视频播放时不能选本地音乐');
    return;
  }

  let input = document.getElementById('localMusicInput');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.id = 'localMusicInput';
    input.accept = 'audio/*';
    input.multiple = true; // 支持一次选择多个本地音乐
    input.style.display = 'none';
    input.onchange = onLocalMusicSelected;
    document.body.appendChild(input);
  }
  input.click();
}

async function onLocalMusicSelected(e) {
  const files = e.target.files ? Array.from(e.target.files) : [];
  e.target.value = ''; // 清空，允许再次选择同一文件
  if (files.length === 0) return;

  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌（含本地音乐）', 3000, 'warning');
    return;
  }

  // 互斥规则：点歌队列有歌曲 / 已有本地视频时，不允许加入本地音乐
  if (typeof musicQueue !== 'undefined' && musicQueue.length > 0) {
    showWarning('点歌队列有歌曲', '当前有点歌歌曲正在播放/排队，无法选择本地音乐', 3000, 'warning');
    return;
  }
  if (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0) {
    showWarning('已有本地视频', '当前正在播放/排队本地视频，无法选择本地音乐', 3000, 'warning');
    return;
  }

  // 房间级互斥锁：申请占用
  if (typeof ecAcquireMediaLock === 'function') {
    const acquired = await ecAcquireMediaLock('localMusic');
    if (!acquired) return;
  }

  // 计费（本地音乐点播，单独计费项）
  const ok = await FeaturePricing.requestFeature('local_music', '本地音乐点播');
  if (!ok) {
    if (typeof ecReleaseMediaLockIfMine === 'function') ecReleaseMediaLockIfMine();
    return;
  }

  const added = [];
  for (const file of files) {
    // 读取音频时长（失败不阻塞）
    let duration = 0;
    try {
      duration = await new Promise((resolve) => {
        const tmpUrl = URL.createObjectURL(file);
        const a = document.createElement('audio');
        a.preload = 'metadata';
        a.onloadedmetadata = () => { const d = a.duration || 0; URL.revokeObjectURL(tmpUrl); resolve(d); };
        a.onerror = () => { URL.revokeObjectURL(tmpUrl); resolve(0); };
        a.src = tmpUrl;
      });
    } catch (err) { duration = 0; }

    // 关键：不上传，直接用浏览器本地对象地址播放（文件不会离开本机）
    const objectUrl = URL.createObjectURL(file);
    const item = {
      type: 'music',
      local: true,
      videoUrl: objectUrl,
      fileName: file.name,
      fileSize: file.size,
      duration: duration,
      requesterId: myId,
      requesterName: nickname,
      hash: 'localmusic_' + Date.now() + '_' + Math.floor(Math.random() * 1000)
    };
    localMusicQueue.push(item);
    added.push(item);
  }

  // 与点歌行为一致：关闭弹窗并刷新队列
  if (isMusicModalOpen) toggleMusicOrderModal();
  renderMusicQueue();

  showWarning('已加入本地播放', `已添加 ${added.length} 个本地音乐（文件不上传，通过 P2P 推流给房间内其他人收听）`, 3000, 'success');

  // 若当前视频窗口空闲，自动播放第一个本地音乐
  if (!window.isMusicPlaying && !isLocalVideoMode && !isLocalMusicMode && localMusicQueue.length > 0) {
    playLocalMusic(localMusicQueue[0]);
  }
}

// ========== 功能扣费系统 ==========
window.FeaturePricing = {
  _fallback: { music_order: 1, camera_share: 3, screen_share: 5, video_share: 5, local_music: 5, accompaniment_search: 2 },

  async _fetchAllPrices() {
    try {
      const r = await fetch('/sky/api/feature/pricing');
      const d = await r.json();
      if (d.code === 200 && d.data) {
        const map = {};
        d.data.forEach(item => { map[item.feature_key] = item.price; });
        return map;
      }
      return { ...this._fallback };
    } catch (e) {
      return { ...this._fallback };
    }
  },

  async _fetchPrice(featureKey) {
    const all = await this._fetchAllPrices();
    return all[featureKey] !== undefined ? all[featureKey] : (this._fallback[featureKey] || 0);
  },

  // 付费功能统一入口：
  //   - 蜡烛充足 -> 个人蜡烛支付（服务端按配置比例把一部分注入房间基金）
  //   - 蜡烛不足 / 游客 -> 由房间基金代付（礼物除外）
  async requestFeature(featureKey, featureLabel) {
    if (window.RoomFund && typeof window.RoomFund.requestFeature === 'function') {
      return await window.RoomFund.requestFeature(featureKey, featureLabel);
    }
    // 兜底：基金模块未加载时走原逻辑
    const price = await this._fetchPrice(featureKey);
    if (price === 0) return true;

    let candles = window.CurrencySystem ? CurrencySystem.getCandles() : 0;
    if (candles === 0) {
      try {
        const token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken') || '';
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          const uid = payload.userId;
          if (uid) {
            const r = await fetch(`/sky/api/currency/info?userId=${uid}`);
            const d = await r.json();
            if (d.code === 200 && d.data) candles = d.data.candles || 0;
          }
        }
      } catch (e) {}
    }

    return new Promise((resolve) => {
      SkyConfirm.show(
        `使用「${featureLabel}」需要消耗 ${price} 根蜡烛\n当前拥有：${candles} 根`,
        '功能确认'
      ).then((confirmed) => {
        if (!confirmed) return resolve(false);

        const token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken');
        fetch('/sky/api/feature/use', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token || ''}`
          },
          body: JSON.stringify({ featureKey })
        }).then(r => r.json()).then(data => {
          if (data.code === 200) {
            if (window.FeaturePricing && window.FeaturePricing._updateCandleDisplay) {
              window.FeaturePricing._updateCandleDisplay();
            }
            resolve(true);
          } else {
            SkyToast.error(data.message || '扣费失败');
            resolve(false);
          }
        }).catch(() => { SkyToast.error('网络错误'); resolve(false); });
      });
    });
  },

  async updatePriceTags() {
    const allPrices = await this._fetchAllPrices();
    const tags = document.querySelectorAll('.feature-price-tag');
    if (tags.length === 0) {
      setTimeout(() => this.updatePriceTags(), 1000);
      return;
    }
    tags.forEach(el => {
      const fk = el.dataset.feature;
      const price = allPrices[fk] !== undefined ? allPrices[fk] : this._fallback[fk];
      if (price !== undefined) {
        el.textContent = `🕯️${price}`;
        el.title = `${price} 蜡烛/次`;
      }
    });
    this._updateCandleDisplay();
  },

  async _updateCandleDisplay() {
    let candles = window.CurrencySystem ? CurrencySystem.getCandles() : -1;
    if (candles <= 0) {
      try {
        const token = localStorage.getItem('skyToken') || sessionStorage.getItem('skyToken') || '';
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          const uid = payload.userId;
          if (uid) {
            const r = await fetch(`/sky/api/currency/info?userId=${uid}`);
            const d = await r.json();
            if (d.code === 200 && d.data) candles = d.data.candles || 0;
          }
        }
      } catch (e) {}
    }
    document.querySelectorAll('.candle-balance-display').forEach(el => {
      el.textContent = `🕯️${candles >= 0 ? candles : '?'}`;
    });
  },

  startCandleRefresh(intervalMs) {
    if (this._candleTimer) clearInterval(this._candleTimer);
    this._candleTimer = setInterval(() => this._updateCandleDisplay(), intervalMs || 15000);
    this._updateCandleDisplay();
  }
};

// ========== 排队状态显示 ==========
function showQueueStatus() {
  const old = document.getElementById('queue-status');
  if (old) old.remove();
  
  if (myQueuePosition === -1) return;
  
  const div = document.createElement('div');
  div.id = 'queue-status';
  div.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;">
      <span style="font-size:18px;">⏳</span>
      <div>
        <div style="font-weight:600;">屏幕共享排队中</div>
        <div style="font-size:12px;opacity:0.9;">当前位置：第 ${myQueuePosition} 位</div>
      </div>
    </div>
  `;
  div.style.cssText = `
    position: fixed;
    top: 80px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(59, 130, 246, 0.95);
    color: #fff;
    padding: 10px 18px;
    border-radius: 10px;
    font-size: 13px;
    z-index: 2147483646;
    box-shadow: 0 4px 16px rgba(59,130,246,0.3);
  `;
  
  document.body.appendChild(div);
}

function hideQueueStatus() {
  const el = document.getElementById('queue-status');
  if (el) el.remove();
}

// ========== 屏幕共享状态查询 ==========
function isAnyoneSharingScreen() {
  if (isSharingScreen) return true;
  for (const data of peersData.values()) {
    if (data.hasScreen) return true;
  }
  return false;
}

function getScreenSharerId() {
  if (isSharingScreen) return myId;
  for (const [peerId, data] of peersData.entries()) {
    if (data.hasScreen) return peerId;
  }
  return null;
}

function getScreenSharerInfo() {
  if (isSharingScreen) return { id: myId, nickname: nickname + ' (我)' };
  for (const [peerId, data] of peersData.entries()) {
    if (data.hasScreen) return { id: peerId, nickname: data.nickname };
  }
  return null;
}

function amIInQueue() {
  return screenQueue.includes(myId);
}

function getMyQueuePosition() {
  const idx = screenQueue.indexOf(myId);
  return idx === -1 ? -1 : idx + 1;
}

function updateMyQueuePosition() {
  const oldPos = myQueuePosition;
  myQueuePosition = getMyQueuePosition();
  if (myQueuePosition !== -1) {
    showQueueStatus();
  } else {
    hideQueueStatus();
  }
  if (oldPos !== myQueuePosition) {
    updateControlsBar();
  }
}

// ========== 屏幕聚焦 ==========
function focusOnPeerScreen(peerId) {
  const stream = remoteScreenStreams.get(peerId);
  const data = peersData.get(peerId);
  if (stream && data) {
    showMainScreen(peerId, stream, data.nickname);
    switchTab('screen');
  }
}

// ========== 队列管理与广播 ==========
function broadcastQueueUpdate() {
  send({
    type: 'screen_queue_update',
    queue: screenQueue
  });
  updateMyQueuePosition();
}

function processQueue() {
  if (isAnyoneSharingScreen()) return;
  
  screenQueue = screenQueue.filter(id => id === myId || peersData.has(id));
  
  if (screenQueue.length > 0) {
    const nextPeerId = screenQueue[0];
    screenQueue.shift();
    
    broadcastQueueUpdate();
    
    if (nextPeerId === myId) {
      hideQueueStatus();
      showWarning('轮到你了！', '现在可以开始共享了', 3000);
      setTimeout(() => {
        if (!isAnyoneSharingScreen()) {
          startShareByTypeNow(pendingShareType);
        }
      }, 1000);
    } else {
      send({
        type: 'screen_queue_your_turn',
        to: nextPeerId
      });
    }
  }
}

function startShareByType(shareType) {
  const dropdown = document.getElementById('shareMenuDropdown');
  if (dropdown) {
    dropdown.classList.remove('show');
  }

  // 被禁止屏幕共享时直接拦截，不进入队列
  if (window.roomInfo && window.roomInfo.noScreen) {
    showWarning('屏幕共享已禁用', '你已被禁止使用屏幕共享', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止使用屏幕共享');
    return;
  }

  pendingShareType = shareType;
  

  const anyoneSharing = isAnyoneSharingScreen();
  
  if (!anyoneSharing) {
    startShareByTypeNow(shareType);
    return;
  }
  
  const idx = screenQueue.indexOf(myId);
  if (idx === -1) {
    screenQueue.push(myId);
    broadcastQueueUpdate();
    const pos = getMyQueuePosition();
    showWarning('已加入队列', `当前排在第 ${pos} 位，请等待`, 3000, 'success');
    renderSeats();
  }
}

async function startShareByTypeNow(shareType) {
  if (shareType === 'screen') {
    const ok = await FeaturePricing.requestFeature('screen_share', '屏幕共享');
    if (!ok) return;
    startScreenShare();
  } else if (shareType === 'camera-user') {
    const ok = await FeaturePricing.requestFeature('camera_share', '开启摄像头');
    if (!ok) return;
    currentCameraFacingMode = 'user';
    selectedCameraDeviceId = '';
    startCameraShare();
  } else if (shareType === 'camera-environment') {
    const ok = await FeaturePricing.requestFeature('camera_share', '开启摄像头');
    if (!ok) return;
    currentCameraFacingMode = 'environment';
    selectedCameraDeviceId = '';
    startCameraShare();
  }
}

function toggleScreenQueue() {
  const idx = screenQueue.indexOf(myId);
  
  if (idx !== -1) {
    screenQueue.splice(idx, 1);
    broadcastQueueUpdate();
    showWarning('已取消排队', '你退出了共享队列', 3000, 'info');
    renderSeats();
  } else {
    if (!isAnyoneSharingScreen()) {
      startShareByTypeNow(pendingShareType);
      return;
    }
    
    screenQueue.push(myId);
    broadcastQueueUpdate();
    const pos = getMyQueuePosition();
    showWarning('已加入队列', `当前排在第 ${pos} 位，请等待`, 3000, 'success');
    renderSeats();
  }
}

// ========== 屏幕共享 WebRTC ==========
function createScreenSendPC(targetId) {
  const key = `send_${targetId}`;
  
  const oldPc = screenPCs.get(key);
  if (oldPc) {
    oldPc.close();
    screenPCs.delete(key);
  }
  
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  monitorICEConnection(pc, `screen-send-${targetId}`);

  if (screenStream) {
    screenStream.getTracks().forEach(track => {
      pc.addTrack(track, screenStream);
    });
  }
  
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({
        type: 'ice_candidate',
        to: targetId,
        candidate: e.candidate,
        mediaType: 'screen'
      });
    }
  };
  
  screenPCs.set(key, pc);
  return pc;
}

function createScreenRecvPC(fromId) {
  const key = `recv_${fromId}`;
  
  const oldPc = screenPCs.get(key);
  if (oldPc) {
    oldPc.close();
    screenPCs.delete(key);
  }
  
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  monitorICEConnection(pc, `screen-recv-${fromId}`);
  
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({
        type: 'ice_candidate',
        to: fromId,
        candidate: e.candidate,
        mediaType: 'screen'
      });
    }
  };
  
  pc.ontrack = (e) => {
    const stream = e.streams[0];
    remoteScreenStreams.set(fromId, stream);
    displayRemoteScreen(fromId, stream);
  };
  
  screenPCs.set(key, pc);
  return pc;
}

async function createScreenOffer(targetId) {
  if (!screenStream) {
    console.error('没有屏幕流，无法创建 screen offer');
    return;
  }
  
  const pc = createScreenSendPC(targetId);
  
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send({
      type: 'offer',
      to: targetId,
      sdp: offer.sdp,
      mediaType: 'screen'
    });
  } catch (err) {
    console.error('创建 screen offer 失败:', err);
  }
}

async function handleScreenOffer(msg) {
  const pc = createScreenRecvPC(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    send({
      type: 'answer',
      to: msg.from,
      sdp: answer.sdp,
      mediaType: 'screen'
    });
  } catch (err) {
    console.error('处理 screen offer 失败:', err);
  }
}

async function handleScreenAnswer(msg) {
  const key = `send_${msg.from}`;
  const pc = screenPCs.get(key);
  if (pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
    } catch (err) {
      console.error('设置 screen answer 失败:', err);
    }
  }
}

async function handleScreenIceCandidate(msg) {
  let key = `send_${msg.from}`;
  let pc = screenPCs.get(key);
  
  if (!pc) {
    key = `recv_${msg.from}`;
    pc = screenPCs.get(key);
  }
  
  if (pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    } catch (err) {
      console.error('添加 screen ICE candidate 失败:', err);
    }
  }
}

// ========== 屏幕共享开关 ==========
function toggleScreenShare() {
  if (isSharingScreen) {
    stopScreenShare();
  } else if (amIInQueue()) {
    toggleScreenQueue();
  } else if (isAnyoneSharingScreen()) {
    toggleScreenQueue();
  } else {
    startScreenShare();
  }
}

async function startScreenShare() {
  // 被禁止屏幕共享时直接拦截（服务端也会拒绝广播与协商，这里防止本地启动与泄漏）
  if (window.roomInfo && window.roomInfo.noScreen) {
    showWarning('屏幕共享已禁用', '你已被禁止使用屏幕共享', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止使用屏幕共享');
    return;
  }

  if (!isAnyoneSharingScreen() && !isSharingScreen) {
    if (screenQueue.length > 0 && screenQueue[0] !== myId) {
      toggleScreenQueue();
      return;
    }
  }
  
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 15 } },
      audio: false
    });
    
    isSharingScreen = true;
    
    showMainScreen(myId, screenStream, nickname + ' (我)');
    switchTab('screen');
    
    updateControlsBar();
    send({ type: 'screen_share', enabled: true });
    
    const queueIdx = screenQueue.indexOf(myId);
    if (queueIdx !== -1) {
      screenQueue.splice(queueIdx, 1);
      broadcastQueueUpdate();
    }
    
    peersData.forEach((_, peerId) => {
      createScreenOffer(peerId);
    });
    
    screenStream.getVideoTracks()[0].onended = () => {
      stopScreenShare();
    };
    
    renderSeats();
    
  } catch (err) {
    console.error('屏幕共享失败:', err);
    isSharingScreen = false;
  }
}

function cleanupScreenResources() {
  // 清理屏幕共享资源，但不发送消息（用于管理员强制停止时）
  if (screenStream) {
    screenStream.getTracks().forEach(function(t) { t.stop(); });
    screenStream = null;
  }
  
  for (var key in screenPCs) {
    if (key.startsWith('send_')) {
      screenPCs[key].close();
      delete screenPCs[key];
    }
  }
  
  if (activeScreenPeerId === myId) {
    hideMainScreen();
  }
  
  renderSeats();
}

function stopScreenShare() {
  isSharingScreen = false;
  
  if (screenStream) {
    screenStream.getTracks().forEach(t => t.stop());
    screenStream = null;
  }
  
  for (const [key, pc] of screenPCs.entries()) {
    if (key.startsWith('send_')) {
      pc.close();
      screenPCs.delete(key);
    }
  }
  
  if (activeScreenPeerId === myId) {
    const otherSharer = Array.from(remoteScreenStreams.entries())[0];
    if (otherSharer) {
      const [peerId, stream] = otherSharer;
      const data = peersData.get(peerId);
      showMainScreen(peerId, stream, data ? data.nickname : '');
    } else {
      hideMainScreen();
    }
  }
  
  send({ type: 'screen_share', enabled: false });
  updateControlsBar();
  
  setTimeout(() => {
    processQueue();
  }, 300);
  
  renderSeats();
}

function displayRemoteScreen(peerId, stream) {
  const data = peersData.get(peerId);
  if (!isSharingScreen) {
    showMainScreen(peerId, stream, data ? data.nickname : '');
    if (currentTab !== 'screen') {
      switchTab('screen');
    }
  } else {
    remoteScreenStreams.set(peerId, stream);
  }
}

function cleanupScreenRecv(fromId) {
  const key = `recv_${fromId}`;
  const pc = screenPCs.get(key);
  if (pc) { 
    pc.close(); 
    screenPCs.delete(key); 
  }
  remoteScreenStreams.delete(fromId);
  
  if (activeScreenPeerId === fromId) {
    const otherSharer = getScreenSharerInfo();
    if (otherSharer && otherSharer.id !== myId) {
      const stream = remoteScreenStreams.get(otherSharer.id);
      if (stream) {
        showMainScreen(otherSharer.id, stream, otherSharer.nickname);
      } else {
        hideMainScreen();
      }
    } else if (isSharingScreen && screenStream) {
      showMainScreen(myId, screenStream, nickname + ' (我)');
    } else {
      hideMainScreen();
    }
  }
}

// ========== WebSocket 消息分发 ==========
async function handleScreenMessage(msg) {
  switch (msg.type) {
    case 'screen_queue_update':
      screenQueue = msg.queue || [];
      updateMyQueuePosition();
      renderSeats();
      break;
      
    case 'screen_queue_your_turn':
      hideQueueStatus();
      showWarning('轮到你了！', '现在可以开始共享了', 3000);
      setTimeout(() => {
        if (!isAnyoneSharingScreen()) {
          startShareByTypeNow(pendingShareType);
        }
      }, 1000);
      break;
      
    case 'peer_screen':
      if (msg.peerId === myId) {
        // 如果是管理员强制停止，不需要播放TTS和再次调用stopScreenShare
        // 因为客户端可能正在处理停止请求
        if (!msg.enabled) {
          if (isSharingScreen) {
            // 同步状态但不重复调用stopScreenShare
            isSharingScreen = false;
            hasScreenShare = false;
            cleanupScreenResources();
          }
        } else {
          hasScreenShare = msg.enabled;
          if (window.TTS && window.TTS.enabled !== false) {
            TTS.play('开始共享屏幕');
          }
        }
        renderControlsBar();
      } else {
        const screenData = peersData.get(msg.peerId);
        const wasSharing = screenData?.hasScreen || false;
        if (screenData) {
          screenData.hasScreen = msg.enabled;
        }
        if (window.TTS && window.TTS.enabled !== false) {
          const otherSharerName = screenData?.nickname || '有人';
          TTS.play(msg.enabled ? otherSharerName + '开始共享屏幕' : otherSharerName + '停止共享屏幕');
        }
        if (wasSharing && !msg.enabled) {
          cleanupScreenRecv(msg.peerId);
          setTimeout(function() { processQueue(); }, 500);
          // 停止共享时也发送聊天提示
          appendChat('', '🖥️ ' + (screenData?.nickname || '有人') + ' 已停止共享屏幕', false, true);
        }
        if (msg.enabled && peersData.has(msg.peerId)) {
          appendChat('', '🖥️ ' + (screenData?.nickname || '有人') + ' 开始共享屏幕', false, true);
        }
        renderSeats();
      }
      break;
  }
}
