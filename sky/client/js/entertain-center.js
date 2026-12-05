// ===================== 娱乐中心 (Entertainment Center) =====================
// 将「屏幕共享 / 摄像头共享 / 视频点歌 / 播放本地视频 / 播放本地音乐 / 伴奏搜索」以及
// 视频与音乐的统一控制按钮，整合到同一个面板中。
// 真正的播放/暂停/音量/进度逻辑仍复用 mv-player.js 中的函数（toggleMvPlay / updateMvVolume 等），
// 本模块只负责「面板展示 + 入口按钮 + 实时同步状态」。

let ecRAF = null;
let ecOpen = false;
let ecLastQueueSig = '';

// ===================== 房间级媒体互斥锁（全房共享） =====================
// 点歌 / 本地视频 / 本地音乐 三者在「整个房间」内互斥：任一用户占用其一，
// 房间里所有人的另外两个入口都会被禁用。
//   - 点歌：服务器本来就用 musicQueue / currentMusic 全房同步，直接读全局 musicQueue 即可；
//   - 本地视频 / 本地音乐：文件不上传（隐私），因此额外用服务器的 mediaLock 只同步「谁在占用哪一种」。
// 消息：客户端 media_lock_acquire / media_lock_release；服务器广播 media_lock、单发 media_lock_denied。
window.roomMediaLock = window.roomMediaLock || null;   // { media:'localVideo'|'localMusic', peerId, name, at }
let _ecLockWaiter = null;                               // 申请锁时的 pending Promise 回调

// 处理服务器下发的锁状态
function ecHandleMediaLockMessage(msg) {
  if (msg.type === 'media_lock') {
    window.roomMediaLock = msg.lock || null;
    if (_ecLockWaiter) {
      const w = _ecLockWaiter;
      // 只有锁最终落在自己身上，才算申请成功
      const ok = !!(msg.lock && msg.lock.peerId === myId && msg.lock.media === w.media);
      if (ok) { _ecLockWaiter = null; clearTimeout(w.timer); w.resolve(true); }
    }
    ecRefreshEntryButtons();
    if (typeof renderMusicQueue === 'function') renderMusicQueue();
  } else if (msg.type === 'media_lock_denied') {
    window.roomMediaLock = msg.lock || window.roomMediaLock;
    if (_ecLockWaiter) {
      const w = _ecLockWaiter;
      _ecLockWaiter = null;
      clearTimeout(w.timer);
      w.resolve(false);
    }
    showWarning('房间媒体占用中', msg.message || '房间内已有其他人在使用该功能', 3500, 'warning');
    ecRefreshEntryButtons();
  }
}

// 申请占用（返回 Promise<boolean>）；超时 3s 视为失败，避免卡死
function ecAcquireMediaLock(media) {
  return new Promise((resolve) => {
    if (typeof send !== 'function') { resolve(true); return; } // 离线/降级场景不阻塞
    // 本地先快速判断
    if (window.roomMediaLock && window.roomMediaLock.peerId !== myId) {
      showWarning('房间媒体占用中',
        `${window.roomMediaLock.name || '其他用户'} 正在播放${window.roomMediaLock.media === 'localVideo' ? '本地视频' : '本地音乐'}`,
        3500, 'warning');
      resolve(false);
      return;
    }
    if (_ecLockWaiter) { clearTimeout(_ecLockWaiter.timer); _ecLockWaiter.resolve(false); }
    const timer = setTimeout(() => {
      if (_ecLockWaiter && _ecLockWaiter.timer === timer) { _ecLockWaiter = null; resolve(false); }
    }, 3000);
    _ecLockWaiter = { media, resolve, timer };
    send({ type: 'media_lock_acquire', media });
  });
}

// 释放锁（只有自己持有时才发；用于播放结束/停止/清空队列）
function ecReleaseMediaLockIfMine() {
  if (!window.roomMediaLock || window.roomMediaLock.peerId !== myId) return;
  if (typeof send === 'function') send({ type: 'media_lock_release' });
  window.roomMediaLock = null;
  ecRefreshEntryButtons();
}

// ---------- 打开 / 关闭 ----------
// 注意：toggleMusicOrderModal() 在 mv-player.js 中已被改为调用本函数，作为旧入口的兼容别名。
function toggleEntertainCenter() {
  const modal = document.getElementById('entertainCenterModal');
  if (!modal) return;

  ecOpen = !ecOpen;
  isMusicModalOpen = ecOpen; // 兼容旧逻辑（选完本地文件后关闭弹窗）

  if (ecOpen) {
    modal.classList.add('active');
    if (typeof FeaturePricing !== 'undefined' && FeaturePricing.updatePriceTags) {
      FeaturePricing.updatePriceTags();
    }
    // 绑定进度条点击跳转（仅绑定一次）
    const prog = document.getElementById('ecProgress');
    if (prog && !prog._ecBound) {
      prog._ecBound = true;
      prog.addEventListener('click', ecSeek);
    }
    if (typeof renderMusicQueue === 'function') renderMusicQueue();
    updateEntertainCenter();
    if (!ecRAF) ecLoop();
  } else {
    modal.classList.remove('active');
    if (ecRAF) { cancelAnimationFrame(ecRAF); ecRAF = null; }
  }
}

// 兼容旧入口：mv-player.js 中的 toggleMusicOrderModal() 已改为调用本函数。

function ecLoop() {
  updateEntertainCenter();
  ecRAF = requestAnimationFrame(ecLoop);
}

// ---------- 实时同步面板状态（仅在面板打开时通过 RAF 调用） ----------
function updateEntertainCenter() {
  if (!ecOpen) return;
  const video = document.getElementById('mvVideoPlayer');

  // 播放/暂停按钮图标
  const playBtn = document.getElementById('ecPlayBtn');
  const isActiveMedia = !!video && !video.paused && (window.isMusicPlaying || isLocalVideoMode || isLocalMusicMode);
  if (playBtn) playBtn.textContent = (video && !video.paused) ? '⏸' : '▶';

  // 进度条 + 时间
  const bar = document.getElementById('ecProgressBar');
  const time = document.getElementById('ecProgressTime');
  if (video && video.duration) {
    const pct = (video.currentTime / video.duration) * 100;
    if (bar) bar.style.width = pct + '%';
    if (time) time.textContent = `${fmtTime(video.currentTime)} / ${fmtTime(video.duration)}`;
  } else if (bar) {
    bar.style.width = '0%';
    if (time) time.textContent = '0:00 / 0:00';
  }

  // 音量
  const vol = document.getElementById('ecVolume');
  if (vol && typeof mvVolume !== 'undefined') vol.value = mvVolume;
  const muteBtn = document.getElementById('ecMuteBtn');
  if (muteBtn) muteBtn.textContent = (typeof mvVolume !== 'undefined' && mvVolume === 0) ? '🔇' : '🔊';

  // 顶部状态文案
  const status = document.getElementById('ecNpStatus');
  const np = document.getElementById('ecNowPlaying');
  if (status) {
    let txt = '暂无播放', dot = '';
    if (typeof isSharingScreen !== 'undefined' && isSharingScreen) { dot = 'live'; txt = '🖥️ 正在共享屏幕'; }
    else if (typeof isSharingCamera !== 'undefined' && isSharingCamera) { dot = 'live'; txt = '📹 正在共享摄像头'; }
    else if (isLocalVideoMode) { dot = 'live'; txt = '🎬 正在播放本地视频（P2P 推流给他人）'; }
    else if (isLocalMusicMode) { dot = 'live'; txt = '🎵 正在播放本地音乐'; }
    else if (window.isMusicPlaying) { dot = 'live'; txt = '🎵 正在播放点歌'; }
    status.innerHTML = (dot ? '<span class="ec-live-dot"></span>' : '') + txt;
  }
  if (np) np.classList.toggle('ec-nowplaying--empty', !(status && status.textContent !== '暂无播放'));

  // 入口按钮状态
  ecRefreshEntryButtons();

  // 队列变化时重渲染（队列列表与房间共用 #musicQueueList）
  const sig = (typeof musicQueue !== 'undefined' ? musicQueue.length : 0) + '|' +
              (typeof localVideoQueue !== 'undefined' ? localVideoQueue.length : 0) + '|' +
              (typeof localMusicQueue !== 'undefined' ? localMusicQueue.length : 0) + '|' +
              (typeof currentMvHash !== 'undefined' ? currentMvHash : '') + '|' +
              (isLocalVideoMode ? 1 : 0) + '|' + (isLocalMusicMode ? 1 : 0) + '|' +
              (typeof isSharingScreen !== 'undefined' && isSharingScreen ? 1 : 0) + '|' +
              (typeof isSharingCamera !== 'undefined' && isSharingCamera ? 1 : 0);
  if (sig !== ecLastQueueSig) {
    ecLastQueueSig = sig;
    if (typeof renderMusicQueue === 'function') renderMusicQueue();
  }
}

function fmtTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ---------- 入口按钮：智能文案 + 互斥锁定 ----------
function ecRefreshEntryButtons() {
  // 三种媒体互斥状态：任一「进行中 / 排队中」，其余两个禁用
  // 本地队列检查
  const mvActive = (typeof isMusicPlaying !== 'undefined' && isMusicPlaying) ||
                   (typeof musicQueue !== 'undefined' && musicQueue.length > 0);
  const lvActive = isLocalVideoMode ||
                   (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0);
  const lmActive = isLocalMusicMode ||
                   (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0);

  // 房间级共享互斥：别人持锁时，三个按钮全禁
  const mLock = window.roomMediaLock;
  const lockHeldByOther = mLock && mLock.peerId !== myId;

  const setLocked = (btn, locked) => {
    if (!btn) return;
    btn.classList.toggle('ec-card--locked', locked);
    btn.disabled = !!locked;          // 真正禁用点击
    btn.setAttribute('aria-disabled', locked ? 'true' : 'false');
  };

  // 屏幕共享：共享中 / 排队中 / 未共享（与媒体互不冲突，可并行）
  const screenBtn = document.getElementById('ecScreenBtn');
  const screenTitle = document.getElementById('ecScreenTitle');
  if (screenBtn && screenTitle) {
    let label = '屏幕共享';
    if (typeof isSharingScreen !== 'undefined' && isSharingScreen) { label = '停止屏幕共享'; screenBtn.classList.add('ec-card--active'); }
    else { screenBtn.classList.remove('ec-card--active'); if (typeof amIInQueue === 'function' && amIInQueue()) label = '取消屏幕排队'; }
    screenTitle.textContent = label;
  }

  // 摄像头共享
  const camBtn = document.getElementById('ecCameraBtn');
  const camTitle = document.getElementById('ecCameraTitle');
  if (camBtn && camTitle) {
    let label = '摄像头共享';
    if (typeof isSharingCamera !== 'undefined' && isSharingCamera) { label = '停止摄像头共享'; camBtn.classList.add('ec-card--active'); }
    else { camBtn.classList.remove('ec-card--active'); if (typeof amIInCameraQueue === 'function' && amIInCameraQueue()) label = '取消摄像头排队'; }
    camTitle.textContent = label;
  }

  const orderBtn = document.getElementById('ecOrderBtn');
  const videoBtn = document.getElementById('ecVideoBtn');
  const musicBtn = document.getElementById('ecMusicBtn');

  let orderLocked, videoLocked, musicLocked;
  if (lockHeldByOther) {
    // 房间内其他人正在使用媒体功能 → 全部禁用
    orderLocked = videoLocked = musicLocked = true;
  } else {
    // 正常的互斥逻辑（没锁 / 或锁在我自己手上）
    orderLocked = lvActive || lmActive;
    videoLocked = mvActive || lmActive;
    musicLocked = mvActive || lvActive;
  }
  setLocked(orderBtn, orderLocked);
  setLocked(videoBtn, videoLocked);
  setLocked(musicBtn, musicLocked);

  // 歌曲搜索区与「点歌」入口同步禁用（互斥/他人占用时不能搜歌点歌）
  const searchSection = document.getElementById('ecSearchSection');
  if (searchSection) searchSection.classList.toggle('ec-search--locked', orderLocked);
  const searchInput = document.getElementById('mvSearchInput');
  if (searchInput) {
    searchInput.disabled = !!orderLocked;
    if (orderLocked) searchInput.placeholder = '当前有媒体正在播放，暂时无法点歌';
    else if (searchInput.placeholder !== '输入歌曲名搜索...') searchInput.placeholder = '输入歌曲名搜索...';
  }
  const searchBtn = document.getElementById('ecSearchBtn');
  if (searchBtn) searchBtn.disabled = !!orderLocked;
}

// ---------- 入口动作 ----------
function ecScreenAction() {
  if (typeof isSharingScreen !== 'undefined' && isSharingScreen) { stopScreenShare(); return; }
  if (typeof amIInQueue === 'function' && amIInQueue()) { toggleScreenQueue(); return; }
  startShareByType('screen');
}

function ecCameraAction() {
  console.log('[EC] ecCameraAction called', { isSharingCamera, amIInCameraQueue: typeof amIInCameraQueue === 'function' ? amIInCameraQueue() : 'fn missing' });
  if (typeof isSharingCamera !== 'undefined' && isSharingCamera) { console.log('[EC] already sharing camera -> stopCameraShare'); stopCameraShare(); return; }
  if (typeof amIInCameraQueue === 'function' && amIInCameraQueue()) { console.log('[EC] in camera queue -> toggleCameraQueue'); toggleCameraQueue(); return; }
  console.log('[EC] start camera queue');
  toggleCameraQueue('environment');
}

function ecFocusOrder() {
  const hasLocalVideo = (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0);
  const hasLocalMusic = (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0);
  if (hasLocalVideo || hasLocalMusic) {
    showWarning('互斥限制', '本地视频/音乐正在播放，无法点歌', 3000, 'warning');
    return;
  }
  const inp = document.getElementById('mvSearchInput');
  if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}

function ecSetVolume(v) {
  if (typeof mvVolume === 'undefined') return;
  mvVolume = parseFloat(v);
  updateMvVolume(mvVolume);
  updateMvPlayIcon && updateMvPlayIcon(!(document.getElementById('mvVideoPlayer') || {}).paused);
}

function ecSeek(e) {
  const video = document.getElementById('mvVideoPlayer');
  const bar = document.getElementById('ecProgress');
  if (!video || !video.duration) return;

  // 非本人点歌且非本地模式时，禁止拖动进度
  if (!isLocalVideoMode && !isLocalMusicMode && currentMvRequesterId && currentMvRequesterId !== myId) {
    showWarning('无权限', '只有点歌者才能拖动进度', 3000, 'warning');
    return;
  }
  const rect = bar.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  video.currentTime = frac * video.duration;
  if (typeof updateMvProgress === 'function') updateMvProgress();
}

// ===================== 伴奏搜索（5sing 音乐 API） =====================
// 与「视频点歌」互补：伴奏搜索在本地搜索 5sing 的伴奏 / 翻唱 / 原创。
//  - 「试听」：仅本人本地播放（用站内 stream 地址，不广播）；
//  - 「点歌」：复用房间 music_order 广播，把伴奏的站内 stream 地址发到全房，
//    所有人通过 mvVideoPlayer（<video> 元素可播 mp3）一起收听，等价于「音频版视频点歌」。
// 付费按「每首曲目本次会话首次使用」扣蜡烛（试听 / 点歌 都算一次）。
let ecAccompanyType = '伴奏';
let ecAccompanyList = [];
const ecAccompanyPaid = new Set(); // 本次会话内已付费的曲目，避免重复扣费

/** 点网格卡片 → 滚动并聚焦搜索框 */
function ecFocusAccompany() {
  const sec = document.getElementById('ecAccompanySection');
  const inp = document.getElementById('acSearchInput');
  if (sec && typeof sec.scrollIntoView === 'function') sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (inp) setTimeout(() => { try { inp.focus(); } catch (e) {} }, 300);
}

/** 切换类型 tab（伴奏 / 翻唱 / 原创 / 全部） */
function ecSetAccompanyType(type, el) {
  ecAccompanyType = type;
  document.querySelectorAll('.ac-tab').forEach((t) => t.classList.remove('sel'));
  if (el && el.classList) el.classList.add('sel');
}

function ecEscapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** 首次使用某曲目才扣费，之后本会话免费 */
async function ecAccompanyCharge(item) {
  const key = item.songType + ':' + item.songId;
  if (ecAccompanyPaid.has(key)) return true;
  const ok = await FeaturePricing.requestFeature('accompaniment_search', '伴奏搜索');
  if (ok) ecAccompanyPaid.add(key);
  return ok;
}

/** 调用音乐 API 搜索（类型 + 歌名两参数） */
async function ecAccompanySearch() {
  const inp = document.getElementById('acSearchInput');
  const kw = (inp && inp.value ? inp.value : '').trim();
  if (!kw) {
    showWarning('请输入歌名', '伴奏 / 翻唱 / 原创 / 网易云 都能搜', 2500, 'warning');
    if (inp) inp.focus();
    return;
  }
  const loading = document.getElementById('acSearchLoading');
  const results = document.getElementById('acSearchResults');
  if (loading) loading.style.display = 'flex';
  if (results) results.innerHTML = '';
  try {
    const api = (window.API_BASE || '/sky/api') + '/music';
    const url = api + '/search?type=' + encodeURIComponent(ecAccompanyType) +
      '&kw=' + encodeURIComponent(kw) + '&withUrl=1&limit=10';
    const r = await fetch(url);
    const d = await r.json();
    if (loading) loading.style.display = 'none';
    if (!d.ok) {
      showWarning('搜索失败', (d.msg || '请稍后重试'), 3000, 'warning');
      return;
    }
    if (!d.list || d.list.length === 0) {
      if (results) results.innerHTML = '<div class="queue-empty">' + ecEscapeHtml(d.msg || '没有搜到结果') + '</div>';
      return;
    }
    ecAccompanyList = d.list;
    ecRenderAccompany(d.list);
  } catch (e) {
    if (loading) loading.style.display = 'none';
    showWarning('搜索出错', (e && e.message ? e.message : String(e)), 3000, 'warning');
  }
}

function ecRenderAccompany(list) {
  const results = document.getElementById('acSearchResults');
  if (!results) return;
  results.innerHTML = '';
  list.forEach((item) => {
    const noUrl = (!item.url && !item.directUrl);
    const div = document.createElement('div');
    div.className = 'ac-item' + (noUrl ? ' ac-item--nourl' : '');
    div.innerHTML =
      '<div class="ac-item-main">' +
        '<div class="ac-item-title">' + ecEscapeHtml(item.name) + '</div>' +
        '<div class="ac-item-sub">' + ecEscapeHtml(item.singer) + ' · ' + ecEscapeHtml(item.typeText) +
          ' · ' + ecEscapeHtml(item.quality || '-') + ' · ' + ecEscapeHtml(item.sizeText || '') + '</div>' +
      '</div>' +
      '<div class="ac-item-actions">' +
        '<button class="ac-btn ac-play" ' + (noUrl ? 'disabled' : '') +
          ' onclick="ecAccompanyPlay(\'' + item.songType + '\',' + item.songId + ',this)">▶ 试听</button>' +
        '<button class="ac-btn ac-order" ' + (noUrl ? 'disabled' : '') +
          ' onclick="ecAccompanyOrder(\'' + item.songType + '\',' + item.songId + ',this)">🎤 点歌</button>' +
      '</div>';
    results.appendChild(div);
  });
}

/** 试听：先扣费（本会话首用），再用本站 stream 地址本地播放 */
async function ecAccompanyPlay(songType, songId, btn) {
  const item = ecAccompanyList.find((i) => i.songType === songType && i.songId === songId);
  if (!item) return;
  if (!item.url && !item.directUrl) {
    showWarning('暂无可播放地址', (item.err || '该曲目暂无直链'), 3000, 'warning');
    return;
  }
  const ok = await ecAccompanyCharge(item);
  if (!ok) return;
  const audio = document.getElementById('acAudioPlayer');
  if (!audio) return;
  audio.src = item.url || item.directUrl;
  audio.style.display = 'block';
  audio.play().catch(() => {});
  showWarning('正在试听', ecEscapeHtml(item.name) + ' - ' + ecEscapeHtml(item.singer), 2500, 'info');
  document.querySelectorAll('.ac-item--playing').forEach((e) => e.classList.remove('ac-item--playing'));
  if (btn && btn.closest) { const box = btn.closest('.ac-item'); if (box) box.classList.add('ac-item--playing'); }
}

/** 点歌（广播给全房）：复用房间 music_order 协议，把伴奏的站内 stream 地址发到全房。
 *  全房用户收到后由 mvVideoPlayer（<video> 元素）播放，相当于「音频版视频点歌」。
 *  与本地「试听」互不冲突：试听只本人听；点歌全房一起听。 */
async function ecAccompanyOrder(songType, songId, btn) {
  const item = ecAccompanyList.find((i) => i.songType === songType && i.songId === songId);
  if (!item) return;
  if (!item.url && !item.directUrl) {
    showWarning('暂无可播放地址', (item.err || '该曲目暂无直链'), 3000, 'warning');
    return;
  }

  // 房间级禁用检查（与视频点歌一致）
  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止点歌');
    return;
  }

  // 互斥：本地视频 / 本地音乐 占用时禁止点歌（与视频点歌一致）
  if (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0) {
    showWarning('已有本地视频', '当前正在播放本地视频，请先停止后再点歌', 3000, 'warning');
    return;
  }
  if (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0) {
    showWarning('已有本地音乐', '当前正在播放本地音乐，请先停止后再点歌', 3000, 'warning');
    return;
  }

  // 去重：用 acc_ 前缀的 hash 标识，避免和视频点歌 / 其他伴奏混淆
  const accHash = 'acc_' + songType + '_' + songId;
  if (typeof musicQueue !== 'undefined' && musicQueue.find((m) => m.hash === accHash)) {
    showWarning('已在队列中', '这首歌已经在点歌队列里了', 3000, 'warning');
    return;
  }

  // 扣费（本会话首用），失败则中止
  const ok = await ecAccompanyCharge(item);
  if (!ok) return;

  // 站内 stream 地址（相对路径，全房同源可播；服务端代理支持 Range，可拖动进度）
  const streamUrl = (window.API_BASE || '/sky/api') + '/music/stream?songId=' +
    encodeURIComponent(songId) + '&type=' + encodeURIComponent(songType);

  appendChat('', `🎤 伴奏点歌: ${item.name} - ${item.singer}`, false, true);

  send({
    type: 'music_order',
    hash: accHash,
    song: item.name,
    singer: item.singer,
    videoUrl: streamUrl,
    source: 'accompaniment',   // 标记来源，便于后续区分伴奏与视频
    accordType: item.songType
  });

  showWarning('伴奏点歌成功', ecEscapeHtml(item.name) + ' - ' + ecEscapeHtml(item.singer) + '\n全房都能听到', 3200, 'success');
}

// ===================== 频谱可视化（点歌 / MV 播放时显示） =====================
// 实现要点：
//  - 监听房间主播放器 mvVideoPlayer 的 play/pause/ended 事件：播放时显示频谱，暂停时隐藏。
//  - 伴奏是同源地址（/sky/api/music/stream），可用 Web Audio 做「真实 FFT」频谱；
//    MV 是跨域 kugou CDN，做真实 FFT 会因 CORS 让视频变静音，所以 MV 走「装饰动画」频谱。
//  - 为拿到真实音频数据而不影响房间实际声音、也不破坏 MV 路由：用独立隐藏 <audio> 作为采集源
//    （createMediaElementSource 后只连到 AnalyserNode、不连 destination，因此隐藏音频不会从
//    扬声器播出，仅用于分析），房间声音仍由 mvVideoPlayer 正常播出。
let ecSpecCanvas = null, ecSpecCtx = null, ecSpecRAF = 0;
let ecSpecAudioCtx = null, ecSpecAnalyser = null, ecSpecSrcNode = null, ecSpecHidden = null;
let ecSpecMode = 'decor';     // 'real'（同源伴奏，真实 FFT）| 'decor'（跨域 MV / 兜底动画）
let ecSpecPlaying = false;
let ecSpecLevels = [];        // 平滑后的每根柱高度 0~1

function ecInitSpectrum() {
  ecSpecCanvas = document.getElementById('mvSpectrum');
  if (!ecSpecCanvas) return;
  ecSpecCtx = ecSpecCanvas.getContext('2d');
  const video = document.getElementById('mvVideoPlayer');
  if (video) {
    video.addEventListener('playing', ecOnMediaPlaying);
    video.addEventListener('play', ecOnMediaPlaying);
    video.addEventListener('pause', ecOnMediaPaused);
    video.addEventListener('ended', ecOnMediaPaused);
    video.addEventListener('emptied', ecOnMediaPaused);
  }
  // 任意用户交互时尝试解锁 / 恢复 AudioContext（绕过浏览器自动播放策略）
  window.addEventListener('pointerdown', ecPrimeAudio);
  window.addEventListener('resize', ecResizeSpectrum);
  ecResizeSpectrum();
  ecSpecRAF = requestAnimationFrame(ecRenderSpectrum);
}

function ecIsSameOrigin(url) {
  if (!url) return false;
  try {
    if (/^[./]/.test(url)) return true;                  // 相对路径 = 同源
    const u = new URL(url, location.href);
    return u.host === location.host;
  } catch (e) { return false; }
}

function ecOnMediaPlaying() {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return;
  ecSpecPlaying = true;
  const src = video.currentSrc || video.src || '';
  if (ecIsSameOrigin(src)) {
    ecSpecMode = 'real';
    ecEnsureRealTap(src);
    // 伴奏是纯音频（画面是黑底），频谱铺满更出彩
    if (ecSpecCanvas) {
      ecSpecCanvas.style.top = '0';
      ecSpecCanvas.style.bottom = 'auto';
      ecSpecCanvas.style.height = 'calc(100% - 52px)';
    }
  } else {
    ecSpecMode = 'decor';
    ecStopRealTap();
    // MV 是视频，频谱收成底部一条带，避免遮挡画面
    if (ecSpecCanvas) {
      ecSpecCanvas.style.top = 'auto';
      ecSpecCanvas.style.bottom = '52px';
      ecSpecCanvas.style.height = '34%';
    }
  }
  if (ecSpecCanvas) {
    ecSpecCanvas.style.display = 'block';
    ecResizeSpectrum();   // 显示后重新测量尺寸（display:none 时 clientWidth 为 0）
  }
}

function ecOnMediaPaused() {
  ecSpecPlaying = false;
  if (ecSpecCanvas) ecSpecCanvas.style.display = 'none';
  ecStopRealTap();
}

function ecPrimeAudio() {
  if (ecSpecAudioCtx) {
    if (ecSpecAudioCtx.state === 'suspended') ecSpecAudioCtx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ecSpecAudioCtx = new AC();
    ecSpecAnalyser = ecSpecAudioCtx.createAnalyser();
    ecSpecAnalyser.fftSize = 512;
    ecSpecAnalyser.smoothingTimeConstant = 0.82;
    // 注意：AnalyserNode 不连到 destination，采集源静音不播出，只用于分析
  } catch (e) { ecSpecAudioCtx = null; ecSpecAnalyser = null; }
}

// 同源伴奏：用隐藏 audio 采集真实频谱（只连 AnalyserNode，不连 destination → 不会双重出声）
function ecEnsureRealTap(url) {
  ecPrimeAudio();
  if (!ecSpecAudioCtx || !ecSpecAnalyser) return;
  try {
    if (!ecSpecHidden) {
      ecSpecHidden = new Audio();
      ecSpecHidden.crossOrigin = 'anonymous';
      ecSpecHidden.preload = 'auto';
      ecSpecHidden.style.display = 'none';
      document.body.appendChild(ecSpecHidden);
      ecSpecSrcNode = ecSpecAudioCtx.createMediaElementSource(ecSpecHidden);
      ecSpecSrcNode.connect(ecSpecAnalyser);
    }
    if (ecSpecHidden.src !== url) {
      ecSpecHidden.src = url;
      ecSpecHidden.load();
    }
    ecSpecAudioCtx.resume().catch(() => {});
    ecSpecHidden.play().catch(() => {});
  } catch (e) { /* 采集失败则退回装饰动画 */ }
}

function ecStopRealTap() {
  if (ecSpecHidden) { try { ecSpecHidden.pause(); } catch (e) {} }
}

function ecResizeSpectrum() {
  if (!ecSpecCanvas || !ecSpecCtx) return;
  const r = ecSpecCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.floor(r.width * dpr));
  const h = Math.max(1, Math.floor(r.height * dpr));
  if (ecSpecCanvas.width !== w || ecSpecCanvas.height !== h) {
    ecSpecCanvas.width = w;
    ecSpecCanvas.height = h;
  }
  ecSpecCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function ecRenderSpectrum(ts) {
  ecSpecRAF = requestAnimationFrame(ecRenderSpectrum);
  if (!ecSpecCanvas || !ecSpecCtx) return;
  const ctx = ecSpecCtx;
  const W = ecSpecCanvas.clientWidth || ecSpecCanvas.getBoundingClientRect().width;
  const H = ecSpecCanvas.clientHeight || ecSpecCanvas.getBoundingClientRect().height;
  if (!W || !H) return;
  ctx.clearRect(0, 0, W, H);

  const BARS = 56;
  if (ecSpecLevels.length !== BARS) ecSpecLevels = new Array(BARS).fill(0);

  if (!ecSpecPlaying) {
    // 平滑衰减到 0（视觉淡出）
    let alive = false;
    for (let i = 0; i < BARS; i++) {
      ecSpecLevels[i] *= 0.9;
      if (ecSpecLevels[i] > 0.01) alive = true;
    }
    if (alive) ecDrawBars(ctx, W, H, ecSpecLevels);
    return;
  }

  const targets = new Array(BARS);
  const t = (ts || performance.now()) / 1000;
  if (ecSpecMode === 'real' && ecSpecAnalyser) {
    const bins = ecSpecAnalyser.frequencyBinCount;
    const data = new Uint8Array(bins);
    ecSpecAnalyser.getByteFrequencyData(data);
    const useBins = Math.floor(bins * 0.7);   // 音乐能量集中在中低频，舍去极高频
    for (let i = 0; i < BARS; i++) {
      const idx = Math.min(bins - 1, Math.floor(Math.pow(i / BARS, 1.35) * useBins));
      let v = data[idx] / 255;
      // 即便自动播放策略导致采集为 0，也保留轻微动画，不让频谱“死”掉
      const x = i / (BARS - 1);
      const env = 1 - Math.pow(Math.abs(x - 0.5) * 2, 1.6) * 0.7;
      const floor = Math.max(0, (0.5 + 0.5 * Math.sin(t * 3.2 + i * 0.55)) *
        (0.55 + 0.45 * Math.sin(t * 1.7 + i * 0.21)) * env) * 0.22;
      targets[i] = Math.max(v, floor);
    }
  } else {
    // 装饰动画：多正弦叠加 + 中间高两侧低的包络，随播放活跃
    for (let i = 0; i < BARS; i++) {
      const x = i / (BARS - 1);
      const env = 1 - Math.pow(Math.abs(x - 0.5) * 2, 1.6) * 0.7;
      let v = 0.5 + 0.5 * Math.sin(t * 3.2 + i * 0.55);
      v *= 0.55 + 0.45 * Math.sin(t * 1.7 + i * 0.21);
      v = Math.max(0, v) * env;
      targets[i] = v;
    }
  }

  for (let i = 0; i < BARS; i++) {
    ecSpecLevels[i] += (targets[i] - ecSpecLevels[i]) * 0.35;  // 平滑跟随
  }
  ecDrawBars(ctx, W, H, ecSpecLevels);
}

function ecDrawBars(ctx, W, H, levels) {
  const n = levels.length;
  const gap = 3;
  const bw = (W - gap * (n - 1)) / n;
  const base = H;
  for (let i = 0; i < n; i++) {
    const v = levels[i];
    if (v < 0.012) continue;
    const h = Math.max(2, v * (H * 0.92));
    const x = i * (bw + gap);
    const y = base - h;
    const grad = ctx.createLinearGradient(0, base, 0, y);
    grad.addColorStop(0, 'rgba(54, 209, 220, 0.95)');
    grad.addColorStop(0.5, 'rgba(139, 123, 255, 0.95)');
    grad.addColorStop(1, 'rgba(214, 140, 255, 0.95)');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(139, 123, 255, 0.5)';
    ctx.shadowBlur = 10;
    ecRoundRect(ctx, x, y, bw, h, Math.min(bw / 2, 3));
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}

function ecRoundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 频谱模块自启动（房间加载即生效，与娱乐中心弹窗是否打开无关）
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', ecInitSpectrum);
} else {
  ecInitSpectrum();
}
