// ========== 房间背景音乐 (Room BGM) · 模式B：房主控制 + P2P 推流 + 听众各自本地闪避 ==========
//
// 设计要点：
// 1. 房主在 <audio id="bgmSource"> 循环播放选定的 BGM，经 Web Audio 图分流：
//      src → monitorGain(房主自己的监听音量+闪避) → ctx.destination   （房主自己听到）
//      src → MediaStreamAudioDestinationNode → captureStream → WebRTC P2P （推给全员，满 fidelity）
//    这样房主调自己的监听音量 / 自己说话闪避，都不会影响推给听众的流；听众各自本地调音量+闪避。
// 2. 听众收到 P2P 流后在 <audio id="bgmListener"> 播放（不进麦克风，避免串音），本地音量+本地闪避。
// 3. 自动闪避（每听众各自本地）：说话时把自己的 BGM 播放音量压低，停止说话恢复。
//    - 「别人在说话」：复用 room.js 的 audioDetectorManager（已为每个远端 peer 跑 AnalyserNode）。
//    - 「自己在说话」：自建一个 AnalyserNode 监测本地麦克风 localStream。
// 4. 信令复用服务器已有的 offer/answer/ice_candidate 透传通道（mediaType: 'roomBgm'），无需改 P2P 协商逻辑；
//    另用 type:'room_bgm_status' 广播曲目名/播放/停止状态（server 仅做 broadcast 中转，不解析内容）。
// 5. 房主必须戴耳机，否则 BGM 会被麦克风收入广播给他人造成回声。开播前弹一次提醒。

// ---- 曲目清单（自动扫描 /sky/bgm/ 目录，无需手动登记）----
// 后端 GET /sky/api/bgm/list 会扫描 /sky/bgm/ 下所有音频文件（mp3/ogg/m4a/wav/flac）并返回
//   { tracks: [{ name, file }] }（按文件名排序，name 由文件名自动美化）。
// 前端在 init 与打开面板时自动拉取，填充运行时数组 bgmTracks 并渲染。
// 如想为某个文件指定更好看的显示名，可在 BGM_TRACKS_MANUAL 里覆盖（file 必须真实存在）。
// 推荐免版权来源：Pixabay Music、Free Music Archive、YouTube 音频库、incompetech(Kevin MacLeod)。
const BGM_TRACKS_MANUAL = [
  // 手工覆盖示例（可选，文件必须真实存在于 /sky/bgm/）：
  // { name: '轻柔 Lo-Fi', file: 'lofi-soft.mp3' }
];

const BGM_BASE = '/sky/bgm/';
const BGM_STORAGE = 'sky_room_bgm';
const DUCK_TARGET = 0.18;   // 闪避时音量倍数
const DUCK_HOLD = 1500;     // 说话停止后多少 ms 恢复
const REMOTE_SPEAK_THRESH = 12;   // 远端 peer 频域均值阈值（与 audioDetectorManager 的 >10 一致略高）
const SELF_SPEAK_THRESH = 0.02;   // 本地麦克风 RMS 阈值

// ---- 运行时状态 ----
let bgmAudioCtx = null;       // 房主侧 Web Audio 上下文
let bgmSrcNode = null;        // createMediaElementSource(bgmSourceEl)
let bgmMonitorGain = null;   // 房主监听音量（含闪避倍数）
let bgmStreamDest = null;     // MediaStreamAudioDestinationNode → 推流
let bgmStream = null;         // 推流用的 MediaStream

let bgmSourceEl = null;       // 房主播放源 <audio>（loop）
let bgmListenerEl = null;     // 听众收听 <audio>

let isBgmBroadcasting = false;
let bgmPCs = new Map();       // send_<peerId> / recv_<peerId>
let bgmCurrentIndex = -1;     // 当前曲目在 bgmActiveTracks() 返回列表中的下标
let bgmSourceVolume = 0.5;    // 房主监听音量（0~1，不含闪避）

let isBgmListening = false;   // 听众是否收听
let bgmListenerVolume = 0.6;   // 听众本地音量（0~1，不含闪避）
let bgmRemoteHostId = null;   // 当前正在广播的房主 peerId
let bgmRemoteHostName = '';
let bgmRemoteTrackName = '';

// 运行时曲目清单（来自扫描 API，优先于手工覆盖）
let bgmTracks = [];
let bgmTracksLoading = false;

// ---- 闪避 ----
let bgmDuckTimer = null;
let bgmDuckActive = false;
let bgmDuckSince = 0;
let bgmMicAnalyser = null;
let bgmMicData = null;

// ============== 持久化 ==============
function bgmLoad() {
  try { return JSON.parse(localStorage.getItem(BGM_STORAGE) || '{}'); } catch (e) { return {}; }
}
function bgmSave(o) {
  try { localStorage.setItem(BGM_STORAGE, JSON.stringify(o)); } catch (e) {}
}
function bgmPersist() {
  bgmSave({
    sourceVolume: bgmSourceVolume,
    listenerVolume: bgmListenerVolume,
    listening: isBgmListening,
    lastIndex: bgmCurrentIndex
  });
}

// ============== 角色 ==============
function bgmIsHost() {
  return !!(window.roomInfo && window.roomInfo.isOwner);
}

// ============== 注入隐藏元素与面板 ==============
function injectBgmElements() {
  if (!document.getElementById('bgmSource')) {
    const a1 = document.createElement('audio');
    a1.id = 'bgmSource';
    a1.preload = 'auto';
    a1.loop = true;
    a1.style.display = 'none';
    document.body.appendChild(a1);
    bgmSourceEl = a1;
  } else {
    bgmSourceEl = document.getElementById('bgmSource');
  }
  if (!document.getElementById('bgmListener')) {
    const a2 = document.createElement('audio');
    a2.id = 'bgmListener';
    a2.loop = true;
    a2.style.display = 'none';
    document.body.appendChild(a2);
    bgmListenerEl = a2;
  } else {
    bgmListenerEl = document.getElementById('bgmListener');
  }
  if (!document.getElementById('bgmModal')) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'bgmModal';
    // 点击遮罩（弹窗以外区域）自动关闭
    overlay.addEventListener('click', function (e) {
      if (!e.target.closest('.modal-content')) closeBgmPanel();
    });
    overlay.innerHTML =
      '<div class="modal-content glass-card bgm-modal">' +
        '<div class="modal-header">' +
          '<h3>🎵 背景音乐</h3>' +
          '<button class="modal-close" onclick="closeBgmPanel()">×</button>' +
        '</div>' +
        '<div class="bgm-body" id="bgmBody"></div>' +
      '</div>';
    document.body.appendChild(overlay);
  }
}

// ============== 房主侧 Web Audio 图 ==============
function ensureBgmHostGraph() {
  if (bgmAudioCtx && bgmSrcNode) return true;
  if (!bgmSourceEl) return false;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { console.warn('[BGM] 浏览器不支持 Web Audio API'); return false; }
    bgmAudioCtx = new AC();
    bgmSrcNode = bgmAudioCtx.createMediaElementSource(bgmSourceEl);
    bgmMonitorGain = bgmAudioCtx.createGain();
    bgmMonitorGain.gain.value = bgmSourceVolume;
    bgmStreamDest = bgmAudioCtx.createMediaStreamDestination();
    // 监听路径（房主自己听到，受音量+闪避影响）
    bgmSrcNode.connect(bgmMonitorGain);
    bgmMonitorGain.connect(bgmAudioCtx.destination);
    // 推流路径（满 fidelity 给听众，不受音量/闪避影响）
    bgmSrcNode.connect(bgmStreamDest);
    return true;
  } catch (e) {
    console.error('[BGM] 建立 Web Audio 图失败:', e);
    return false;
  }
}

function bgmResumeCtx() {
  if (bgmAudioCtx && bgmAudioCtx.state === 'suspended') {
    bgmAudioCtx.resume().catch(function () {});
  }
}

// ============== 房主：开播 / 停播 / 换曲 / 音量 ==============
function bgmStartBroadcast(index) {
  if (!bgmIsHost()) { console.warn('[BGM] 仅房主可开播'); return; }
  const tracks = bgmActiveTracks();
  if (index < 0 || index >= tracks.length) return;
  const track = tracks[index];
  bgmCurrentIndex = index;

  // 首次开播提醒戴耳机
  const pref = bgmLoad();
  if (!pref.headphoneAck) {
    bgmShowHeadphoneReminder();
    bgmSave(Object.assign({}, pref, { headphoneAck: true }));
  }

  if (!ensureBgmHostGraph()) {
    bgmToast('当前浏览器不支持背景音乐推流');
    return;
  }
  bgmResumeCtx();

  bgmSourceEl.src = BGM_BASE + encodeURIComponent(track.file);
  bgmSourceEl.volume = 1;
  bgmSourceEl.muted = false;
  bgmSourceEl.loop = true;
  bgmSourceEl.play().catch(function (err) {
    console.warn('[BGM] 源播放失败:', err);
    bgmToast('曲目播放失败，请确认 /sky/bgm/ 下存在该文件');
  });

  bgmStream = bgmStreamDest.stream;
  isBgmBroadcasting = true;

  // 给当前所有在线的人发 offer
  if (typeof peersData !== 'undefined') {
    peersData.forEach(function (_, peerId) {
      if (peerId !== myId) bgmOfferToPeer(peerId);
    });
  }

  bgmStartDuckMonitor();
  bgmSendStatus('start', track.name);
  bgmApplyDuck();
  bgmPersist();
  renderBgmPanel();
  if (typeof appendChat === 'function') appendChat('', '🎵 房主开启了背景音乐：' + track.name, false, true);
  refreshControlsBar();
}

function bgmStopBroadcast() {
  if (!isBgmBroadcasting) return;
  isBgmBroadcasting = false;
  bgmCurrentIndex = -1;
  try { if (bgmSourceEl) { bgmSourceEl.pause(); bgmSourceEl.removeAttribute('src'); bgmSourceEl.load && bgmSourceEl.load(); } } catch (e) {}

  for (const [key, pc] of bgmPCs.entries()) {
    if (key.indexOf('send_') === 0) { try { pc.close(); } catch (e) {} bgmPCs.delete(key); }
  }
  bgmStream = null;
  bgmSendStatus('stop', '');
  bgmPersist();
  renderBgmPanel();
  if (typeof appendChat === 'function') appendChat('', '🎵 房主关闭了背景音乐', false, true);
  refreshControlsBar();
  if (!isBgmListening) bgmStopDuckMonitor();
}

function bgmChangeTrack(index) {
  if (!isBgmBroadcasting) { bgmStartBroadcast(index); return; }
  const tracks = bgmActiveTracks();
  if (index < 0 || index >= tracks.length) return;
  const track = tracks[index];
  bgmCurrentIndex = index;
  bgmSourceEl.src = BGM_BASE + encodeURIComponent(track.file);
  bgmSourceEl.play().catch(function () {});
  bgmSendStatus('change', track.name);
  bgmPersist();
  renderBgmPanel();
  if (typeof appendChat === 'function') appendChat('', '🎵 房主切换背景音乐：' + track.name, false, true);
}

function bgmSetSourceVolume(v) {
  bgmSourceVolume = Math.max(0, Math.min(1, v));
  bgmApplyDuck();
  bgmPersist();
  const el = document.getElementById('bgmSrcVolVal');
  if (el) el.textContent = Math.round(bgmSourceVolume * 100) + '%';
}

// ============== 房主侧 P2P（mediaType: 'roomBgm'）==============
function bgmOfferToPeer(targetId) {
  if (!isBgmBroadcasting || !bgmStream) return;
  const pc = bgmCreateSendPC(targetId);
  try {
    pc.createOffer().then(function (offer) {
      return pc.setLocalDescription(offer);
    }).then(function () {
      send({ type: 'offer', to: targetId, sdp: pc.localDescription.sdp, mediaType: 'roomBgm' });
    }).catch(function (err) { console.error('[BGM] 创建 offer 失败:', err); });
  } catch (e) { console.error('[BGM] offer 异常:', e); }
}

function bgmCreateSendPC(targetId) {
  const key = 'send_' + targetId;
  const old = bgmPCs.get(key);
  if (old) { try { old.close(); } catch (e) {} bgmPCs.delete(key); }
  const pc = new RTCPeerConnection({ iceServers: (typeof ICE_SERVERS !== 'undefined' ? ICE_SERVERS : []) });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, 'bgm-send-' + targetId);
  if (bgmStream) bgmStream.getTracks().forEach(function (t) { pc.addTrack(t, bgmStream); });
  pc.onicecandidate = function (e) {
    if (e.candidate) send({ type: 'ice_candidate', to: targetId, candidate: e.candidate, mediaType: 'roomBgm' });
  };
  bgmPCs.set(key, pc);
  return pc;
}

function bgmCreateRecvPC(fromId) {
  const key = 'recv_' + fromId;
  const old = bgmPCs.get(key);
  if (old) { try { old.close(); } catch (e) {} bgmPCs.delete(key); }
  const pc = new RTCPeerConnection({ iceServers: (typeof ICE_SERVERS !== 'undefined' ? ICE_SERVERS : []) });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, 'bgm-recv-' + fromId);
  pc.onicecandidate = function (e) {
    if (e.candidate) send({ type: 'ice_candidate', to: fromId, candidate: e.candidate, mediaType: 'roomBgm' });
  };
  pc.ontrack = function (e) {
    const stream = e.streams[0];
    if (stream) bgmShowListener(stream, fromId);
  };
  pc.onconnectionstatechange = function () {
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      if (bgmRemoteHostId === fromId) bgmStopListener();
    }
  };
  bgmPCs.set(key, pc);
  return pc;
}

// 房主侧：收到听众的 answer
async function handleBgmAnswer(msg) {
  const pc = bgmPCs.get('send_' + msg.from);
  if (pc) {
    try { await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp })); }
    catch (err) { console.error('[BGM] 设置 answer 失败:', err); }
  }
}

// 听众侧：收到房主 offer
async function handleBgmOffer(msg) {
  const pc = bgmCreateRecvPC(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    send({ type: 'answer', to: msg.from, sdp: answer.sdp, mediaType: 'roomBgm' });
  } catch (err) { console.error('[BGM] 处理 offer 失败:', err); }
}

async function handleBgmIceCandidate(msg) {
  let pc = bgmPCs.get('send_' + msg.from) || bgmPCs.get('recv_' + msg.from);
  if (pc) {
    try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); }
    catch (err) { console.error('[BGM] 添加 ICE 失败:', err); }
  }
}

// ============== 听众侧 ==============
function bgmShowListener(stream, hostId) {
  bgmRemoteHostId = hostId;
  if (!isBgmListening) {
    // 默认自动收听（可被用户关闭）
    isBgmListening = bgmLoad().listening !== false;
  }
  if (!bgmListenerEl) return;
  try { bgmListenerEl.srcObject = null; } catch (e) {}
  bgmListenerEl.srcObject = stream;
  bgmListenerEl.loop = true;
  if (isBgmListening) {
    bgmListenerEl.volume = Math.min(1, bgmListenerVolume * (bgmDuckActive ? DUCK_TARGET : 1));
    bgmListenerEl.play().catch(function () {
      // 自动播放策略拦截：先静音播放，等用户手势
      bgmListenerEl.muted = true;
      bgmListenerEl.play().catch(function () {});
    });
    bgmStartDuckMonitor();
  }
  renderBgmPanel();
  refreshControlsBar();
}

function bgmStopListener() {
  isBgmListening = false;
  bgmRemoteHostId = null;
  if (bgmListenerEl) {
    try { bgmListenerEl.pause(); bgmListenerEl.srcObject = null; } catch (e) {}
  }
  for (const [key, pc] of bgmPCs.entries()) {
    if (key.indexOf('recv_') === 0) { try { pc.close(); } catch (e) {} bgmPCs.delete(key); }
  }
  renderBgmPanel();
  refreshControlsBar();
  if (!isBgmBroadcasting) bgmStopDuckMonitor();
}

function bgmToggleListen() {
  if (!bgmRemoteHostId) { bgmToast('房主未开启背景音乐'); return; }
  isBgmListening = !isBgmListening;
  bgmPersist();
  if (isBgmListening && bgmListenerEl && bgmListenerEl.srcObject) {
    bgmListenerEl.muted = false;
    bgmListenerEl.volume = Math.min(1, bgmListenerVolume * (bgmDuckActive ? DUCK_TARGET : 1));
    bgmListenerEl.play().catch(function () {});
    bgmStartDuckMonitor();
  } else if (bgmListenerEl) {
    bgmListenerEl.pause();
    if (!isBgmBroadcasting) bgmStopDuckMonitor();
  }
  renderBgmPanel();
  refreshControlsBar();
}

function bgmSetListenerVolume(v) {
  bgmListenerVolume = Math.max(0, Math.min(1, v));
  bgmApplyDuck();
  bgmPersist();
  const el = document.getElementById('bgmLisVolVal');
  if (el) el.textContent = Math.round(bgmListenerVolume * 100) + '%';
}

// ============== 状态信令 ==============
function bgmSendStatus(action, trackName) {
  if (typeof send !== 'function' || typeof myId === 'undefined') return;
  send({
    type: 'room_bgm_status',
    action: action,
    track: trackName || '',
    hostPeerId: myId,
    hostName: (typeof nickname !== 'undefined' ? nickname : '房主')
  });
}

function handleBgmStatus(msg) {
  // 来自房主的状态广播
  if (msg.action === 'start' || msg.action === 'change') {
    bgmRemoteHostId = msg.hostPeerId;
    bgmRemoteHostName = msg.hostName || '';
    bgmRemoteTrackName = msg.track || '';
    renderBgmPanel();
    if (msg.action === 'start' && typeof appendChat === 'function')
      appendChat('', '🎵 ' + (msg.hostName || '房主') + ' 开启了背景音乐' + (msg.track ? '：' + msg.track : ''), false, true);
  } else if (msg.action === 'stop') {
    if (bgmRemoteHostId === msg.hostPeerId || bgmRemoteHostId === null) {
      bgmRemoteTrackName = '';
      bgmRemoteHostName = '';
      bgmStopListener();
    }
  }
}

// ============== 自动闪避（每听众各自本地）==============
function bgmStartDuckMonitor() {
  if (bgmDuckTimer) return;
  // 接入本地麦克风做电平检测
  try {
    if (typeof localStream !== 'undefined' && localStream && !bgmMicAnalyser) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ctx = (bgmAudioCtx && bgmAudioCtx.state !== 'closed') ? bgmAudioCtx : new AC();
        bgmMicAnalyser = ctx.createAnalyser();
        bgmMicAnalyser.fftSize = 256;
        const src = ctx.createMediaStreamSource(localStream);
        src.connect(bgmMicAnalyser);
        bgmMicData = new Uint8Array(bgmMicAnalyser.frequencyBinCount);
      }
    }
  } catch (e) { /* 麦克风未就绪，仅靠远端检测 */ }
  bgmDuckTimer = setInterval(bgmDuckTick, 100);
}

function bgmStopDuckMonitor() {
  if (bgmDuckTimer) { clearInterval(bgmDuckTimer); bgmDuckTimer = null; }
  bgmDuckActive = false;
  bgmApplyDuck();
}

function bgmOwnMicSpeaking() {
  if (!bgmMicAnalyser || !bgmMicData) return false;
  try {
    bgmMicAnalyser.getByteTimeDomainData(bgmMicData);
    let sum = 0;
    for (let i = 0; i < bgmMicData.length; i++) { const v = (bgmMicData[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / bgmMicData.length);
    return rms > SELF_SPEAK_THRESH;
  } catch (e) { return false; }
}

function bgmAnyRemoteSpeaking() {
  if (!window.audioDetectorManager || !audioDetectorManager.detectors || audioDetectorManager.detectors.size === 0) return false;
  try {
    for (const [, d] of audioDetectorManager.detectors) {
      if (!d.analyser) continue;
      const arr = new Uint8Array(d.analyser.frequencyBinCount);
      d.analyser.getByteFrequencyData(arr);
      let sum = 0;
      for (let i = 0; i < arr.length; i++) sum += arr[i];
      if (sum / arr.length > REMOTE_SPEAK_THRESH) return true;
    }
  } catch (e) {}
  return false;
}

function bgmDuckTick() {
  const speaking = bgmOwnMicSpeaking() || bgmAnyRemoteSpeaking();
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (speaking) { bgmDuckSince = now; if (!bgmDuckActive) bgmDuckActive = true; }
  else { if (bgmDuckActive && now - bgmDuckSince > DUCK_HOLD) bgmDuckActive = false; }
  bgmApplyDuck();
}

function bgmApplyDuck() {
  const factor = bgmDuckActive ? DUCK_TARGET : 1;
  if (isBgmBroadcasting && bgmMonitorGain) {
    try { bgmMonitorGain.gain.value = bgmSourceVolume * factor; } catch (e) {}
  }
  if (isBgmListening && bgmListenerEl && bgmListenerEl.srcObject) {
    bgmListenerEl.volume = Math.min(1, bgmListenerVolume * factor);
  }
}

// ============== 生命周期：peer 加入/离开 ==============
function bgmOnPeerJoined(peerId) {
  if (isBgmBroadcasting && peerId !== myId) bgmOfferToPeer(peerId);
}
function bgmOnPeerLeft(peerId) {
  const a = bgmPCs.get('send_' + peerId); if (a) { try { a.close(); } catch (e) {} bgmPCs.delete('send_' + peerId); }
  const b = bgmPCs.get('recv_' + peerId); if (b) { try { b.close(); } catch (e) {} bgmPCs.delete('recv_' + peerId); }
  if (bgmRemoteHostId === peerId) bgmStopListener();
}
function bgmOnLeave() {
  if (isBgmBroadcasting) bgmStopBroadcast();
  bgmStopListener();
  bgmStopDuckMonitor();
}

// ============== 动态加载曲目（扫描 API）==============
function bgmActiveTracks() {
  // 扫描 API 的清单优先；若 API 暂无数据且手工覆盖了清单，则回退到手工清单
  return (bgmTracks && bgmTracks.length) ? bgmTracks : BGM_TRACKS_MANUAL;
}

function bgmLoadTracks(callback) {
  if (bgmTracksLoading) { if (typeof renderBgmPanel === 'function') renderBgmPanel(); if (callback) callback(); return; }
  bgmTracksLoading = true;
  fetch('/sky/api/bgm/list', { cache: 'no-store' })
    .then(function (r) { return r && r.ok ? r.json() : { tracks: [] }; })
    .then(function (data) {
      const list = (data && Array.isArray(data.tracks)) ? data.tracks : [];
      bgmTracks = list;
    })
    .catch(function () { bgmTracks = []; })
    .finally(function () {
      bgmTracksLoading = false;
      if (typeof renderBgmPanel === 'function') renderBgmPanel();
      if (callback) callback();
    });
}

// ============== UI ==============
function refreshControlsBar() {
  if (typeof renderControlsBar === 'function') { try { renderControlsBar(); } catch (e) {} }
}
function bgmIsControlActive() {
  return isBgmBroadcasting || (isBgmListening && bgmRemoteHostId);
}

function openBgmPanel() { const m = document.getElementById('bgmModal'); if (m) { m.classList.add('active'); bgmLoadTracks(); } }
function closeBgmPanel() { const m = document.getElementById('bgmModal'); if (m) m.classList.remove('active'); }
function toggleBgmPanel() { const m = document.getElementById('bgmModal'); if (!m) return; if (m.classList.contains('active')) closeBgmPanel(); else openBgmPanel(); }

function renderBgmPanel() {
  const body = document.getElementById('bgmBody');
  if (!body) return;
  const host = bgmIsHost();
  let html = '';

  if (host) {
    html += '<div class="bgm-section">';
    html += '<div class="bgm-section-title">房主控制</div>';
    html += '<div class="bgm-hint">⚠️ 请佩戴耳机开播，否则背景音乐会被麦克风收入造成回声。</div>';
    html += '<div class="bgm-tracklist">';
    bgmActiveTracks().forEach(function (t, i) {
      const playing = isBgmBroadcasting && bgmCurrentIndex === i;
      html += '<div class="bgm-track' + (playing ? ' is-active' : '') + '" onclick="bgmChangeTrack(' + i + ')">' +
        '<span class="bgm-track-name">' + (playing ? '▶ ' : '') + escapeBgm(t.name) + '</span>' +
        '<span class="bgm-track-state">' + (playing ? '播放中' : '点击播放') + '</span>' +
      '</div>';
    });
    html += '</div>';
    if (bgmActiveTracks().length === 0) {
      html += '<div class="bgm-empty">暂无曲目。把免版权音频文件（mp3/ogg/m4a/wav/flac）直接放进 /sky/bgm/ 目录即可，系统会自动扫描，无需手动登记。</div>';
    }
    html += '<div class="bgm-row"><span>监听音量</span><input type="range" min="0" max="1" step="0.01" value="' + bgmSourceVolume + '" oninput="bgmSetSourceVolume(parseFloat(this.value))"><span class="bgm-vol-val" id="bgmSrcVolVal">' + Math.round(bgmSourceVolume * 100) + '%</span></div>';
    if (isBgmBroadcasting) {
      html += '<button class="bgm-btn bgm-btn-stop" onclick="bgmStopBroadcast()">停止广播</button>';
    }
    html += '<div class="bgm-note">推流给全员，听众各自调节本地音量。说话时你自己的监听会自动闪避。</div>';
    html += '</div>';
  } else {
    html += '<div class="bgm-section">';
    html += '<div class="bgm-section-title">收听</div>';
    if (bgmRemoteHostId && bgmRemoteTrackName) {
      html += '<div class="bgm-now">🎵 ' + escapeBgm(bgmRemoteHostName || '房主') + ' 正在播放：<b>' + escapeBgm(bgmRemoteTrackName) + '</b></div>';
      html += '<div class="bgm-row"><label><input type="checkbox" ' + (isBgmListening ? 'checked' : '') + ' onchange="bgmToggleListen()"> 收听背景音乐</label></div>';
      html += '<div class="bgm-row"><span>本地音量</span><input type="range" min="0" max="1" step="0.01" value="' + bgmListenerVolume + '" oninput="bgmSetListenerVolume(parseFloat(this.value))"><span class="bgm-vol-val" id="bgmLisVolVal">' + Math.round(bgmListenerVolume * 100) + '%</span></div>';
      html += '<div class="bgm-note">有人说话时本地音量会自动降低（闪避）。</div>';
    } else if (bgmRemoteHostId) {
      html += '<div class="bgm-now">🎵 房主正在播放背景音乐</div>';
      html += '<div class="bgm-row"><label><input type="checkbox" ' + (isBgmListening ? 'checked' : '') + ' onchange="bgmToggleListen()"> 收听背景音乐</label></div>';
      html += '<div class="bgm-row"><span>本地音量</span><input type="range" min="0" max="1" step="0.01" value="' + bgmListenerVolume + '" oninput="bgmSetListenerVolume(parseFloat(this.value))"><span class="bgm-vol-val" id="bgmLisVolVal">' + Math.round(bgmListenerVolume * 100) + '%</span></div>';
    } else {
      html += '<div class="bgm-empty">房主尚未开启背景音乐。</div>';
    }
    html += '</div>';
  }
  body.innerHTML = html;
}

function escapeBgm(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function bgmToast(text) {
  if (typeof appendChat === 'function') appendChat('', '🎵 ' + text, false, true);
  else console.log('[BGM]', text);
}

function bgmShowHeadphoneReminder() {
  if (window.SkyAlert && typeof SkyAlert.show === 'function') {
    try { SkyAlert.show('你即将向全房广播背景音乐。为避免背景音乐被麦克风收录造成回声，请务必佩戴耳机。', '佩戴耳机提醒'); return; } catch (e) {}
  }
  bgmToast('请佩戴耳机后再开播，避免背景音乐串入麦克风');
}

// ============== 初始化 ==============
function initRoomBgm() {
  injectBgmElements();
  const pref = bgmLoad();
  if (typeof pref.sourceVolume === 'number') bgmSourceVolume = pref.sourceVolume;
  if (typeof pref.listenerVolume === 'number') bgmListenerVolume = pref.listenerVolume;
  // listening 默认 true，首次进入自动收听
  isBgmListening = pref.listening !== false;
  refreshControlsBar();
  // 拉取一次目录扫描结果（渲染在回调中完成）
  bgmLoadTracks();
}

window.RoomBgm = {
  init: initRoomBgm,
  isControlActive: bgmIsControlActive,
  togglePanel: toggleBgmPanel,
  openPanel: openBgmPanel,
  closePanel: closeBgmPanel,
  isBroadcasting: function () { return isBgmBroadcasting; },
  offerToPeer: bgmOfferToPeer,
  onPeerJoined: bgmOnPeerJoined,
  onPeerLeft: bgmOnPeerLeft,
  onLeave: bgmOnLeave,
  handleOffer: handleBgmOffer,
  handleAnswer: handleBgmAnswer,
  handleIceCandidate: handleBgmIceCandidate,
  handleStatus: handleBgmStatus
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRoomBgm);
} else {
  initRoomBgm();
}
