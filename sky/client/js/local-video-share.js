// ========== 本地视频 P2P 共享（不上传服务器，WebRTC 实时推流给他人） ==========
// 设计要点：
// 1. 本地视频文件始终只在本机（URL.createObjectURL），不离开浏览器、不上传服务器。
// 2. 通过 #mvVideoPlayer.captureStream() 捕获正在播放的画面/声音，用 WebRTC 推给房间内其他人。
// 3. 对端在中间「视频播放」窗口观看（仅观看，不可控），连接断开自动清理。
// 4. 与点歌完全独立（不进入服务器 musicQueue），因此「点歌 ↔ 本地视频」互斥规则可干净地按用户侧实现。
//
// 复用服务器已有的 offer/answer/ice_candidate 转发通道（mediaType: 'localVideo'），
// 服务端仅做按 to/from 的中转，不解析内容、不存储文件。

let localVideoStream = null;            // 当前捕获的本地视频流（来自 #mvVideoPlayer.captureStream()）
let isLocalVideoSharing = false;        // 我是否正在把本地视频推给别人
let localVideoPCs = new Map();          // send_<peerId> / recv_<peerId>

let isViewingRemoteLocalVideo = false;  // 我是否正在观看别人的本地视频
let remoteLocalVideoPeerId = null;      // 当前正在观看的共享者 peerId

// 等待视频元素真正加载出可抓取的内容（readyState>=2），最多等 timeoutMs 毫秒
// ★ 关键：必须在内容加载完成后再 captureStream()。过早调用（readyState=0）在较新的
//   Chrome 版本上会得到「永远不产出画面」的视频轨道——他人将完全看不到画面。
function waitForVideoCapturable(video, timeoutMs) {
  return new Promise((resolve) => {
    if (video.readyState >= 2) return resolve(true);
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener('loadeddata', onOk);
      video.removeEventListener('canplay', onOk);
      video.removeEventListener('playing', onOk);
      video.removeEventListener('error', onErr);
      resolve(ok);
    };
    const onOk = () => finish(true);
    const onErr = () => finish(false);
    const timer = setTimeout(() => finish(video.readyState >= 2), timeoutMs || 5000);
    video.addEventListener('loadeddata', onOk);
    video.addEventListener('canplay', onOk);
    video.addEventListener('playing', onOk);
    video.addEventListener('error', onErr);
  });
}

// 捕获本地视频元素当前的画面+声音流
async function captureLocalVideoStream() {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return null;
  const ready = await waitForVideoCapturable(video, 5000);
  if (!ready) {
    console.warn('[本地视频P2P] 视频数据尚未加载完成，无法捕获画面流');
    return null;
  }
  try {
    let stream = null;
    if (typeof video.captureStream === 'function') {
      stream = video.captureStream(30);            // 30fps
    } else if (typeof video.mozCaptureStream === 'function') {
      stream = video.mozCaptureStream(30);
    } else {
      console.warn('[本地视频P2P] 当前浏览器不支持 captureStream');
      if (typeof showWarning === 'function') {
        showWarning('无法共享', '当前浏览器不支持画面捕获，其他人将看不到本次播放', 5000, 'warning');
      }
      return null;
    }
    // 异常防御：抓到的流一条轨道都没有时视为失败（部分浏览器/版本会返回空流）
    if (stream && stream.getTracks().length === 0) {
      console.warn('[本地视频P2P] captureStream 返回了空流（0 轨道）');
      return null;
    }
    return stream;
  } catch (e) {
    console.error('[本地视频P2P] 捕获视频流失败:', e);
    return null;
  }
}

// 开始把本地视频推流给其他人（在点播者本机播放本地视频后调用，幂等）
async function startLocalVideoSharing() {
  if (isLocalVideoSharing && localVideoStream) return; // 已推流，避免重复建立连接

  const stream = await captureLocalVideoStream();
  if (!stream) {
    console.warn('[本地视频P2P] 无法捕获本地视频流，仅本机播放（他人不可见）');
    if (typeof showWarning === 'function') {
      showWarning('无法共享画面', '未能捕获视频画面，其他人将看不到本次播放（可停止后重新播放试试）', 5000, 'warning');
    }
    return;
  }
  // 诊断：若源流没有音轨，远端将无声音（源视频本身无音轨、或源 <video> 被静音/音量为 0）
  if (stream.getAudioTracks().length === 0) {
    console.warn('[本地视频P2P] 捕获的流没有音轨，远端将听不到声音（源视频可能无音轨或元素被静音/音量为0）');
  }
  localVideoStream = stream;
  isLocalVideoSharing = true;

  // 确保源 <video> 处于「有声」状态，captureStream 才能抓到音频：
  // 源元素若 muted 或 volume=0，捕获出来的就是静音轨道。共享给他人时强制保证有声音。
  const srcVideo = document.getElementById('mvVideoPlayer');
  if (srcVideo) {
    srcVideo.muted = false;
    if (typeof srcVideo.volume === 'number' && srcVideo.volume < 0.3) {
      srcVideo.volume = (typeof mvVolume !== 'undefined' && mvVolume > 0) ? mvVolume : 0.8;
    }
  }

  // 给当前所有在线的人发 offer
  if (typeof peersData !== 'undefined') {
    peersData.forEach((_, peerId) => {
      if (peerId !== myId) createLocalVideoOffer(peerId);
    });
  }
  appendChat('', '🎬 你正在向房间共享本地视频（P2P 实时推流，文件不上传）', false, true);
}

// 停止推流（本地视频停止播放时调用）
function stopLocalVideoSharing() {
  if (!isLocalVideoSharing && !localVideoStream) return;
  isLocalVideoSharing = false;
  localVideoStream = null;

  // 关闭所有本地视频相关 PC；对端会检测到连接断开并自动清理远端观看
  for (const [key, pc] of localVideoPCs.entries()) {
    try { pc.close(); } catch (e) {}
    localVideoPCs.delete(key);
  }
}

// ---- WebRTC 传输（mediaType: 'localVideo'）----
function createLocalVideoSendPC(targetId) {
  const key = `send_${targetId}`;
  const oldPc = localVideoPCs.get(key);
  if (oldPc) { try { oldPc.close(); } catch (e) {} localVideoPCs.delete(key); }

  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, `localvideo-send-${targetId}`);

  if (localVideoStream) {
    localVideoStream.getTracks().forEach(track => pc.addTrack(track, localVideoStream));
  }

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({ type: 'ice_candidate', to: targetId, candidate: e.candidate, mediaType: 'localVideo' });
    }
  };

  localVideoPCs.set(key, pc);
  return pc;
}

function createLocalVideoRecvPC(fromId) {
  const key = `recv_${fromId}`;
  const oldPc = localVideoPCs.get(key);
  if (oldPc) { try { oldPc.close(); } catch (e) {} localVideoPCs.delete(key); }

  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, `localvideo-recv-${fromId}`);

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({ type: 'ice_candidate', to: fromId, candidate: e.candidate, mediaType: 'localVideo' });
    }
  };

  pc.ontrack = (e) => {
    const stream = e.streams[0];
    if (stream) showRemoteLocalVideo(fromId, stream);
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      if (remoteLocalVideoPeerId === fromId) hideRemoteLocalVideo();
    }
  };

  localVideoPCs.set(key, pc);
  return pc;
}

async function createLocalVideoOffer(targetId) {
  if (!localVideoStream) return;
  const pc = createLocalVideoSendPC(targetId);
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send({ type: 'offer', to: targetId, sdp: offer.sdp, mediaType: 'localVideo' });
  } catch (err) {
    console.error('[本地视频P2P] 创建 offer 失败:', err);
  }
}

async function handleLocalVideoOffer(msg) {
  const pc = createLocalVideoRecvPC(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    send({ type: 'answer', to: msg.from, sdp: answer.sdp, mediaType: 'localVideo' });
  } catch (err) {
    console.error('[本地视频P2P] 处理 offer 失败:', err);
  }
}

async function handleLocalVideoAnswer(msg) {
  const key = `send_${msg.from}`;
  const pc = localVideoPCs.get(key);
  if (pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
    } catch (err) {
      console.error('[本地视频P2P] 设置 answer 失败:', err);
    }
  }
}

async function handleLocalVideoIceCandidate(msg) {
  let key = `send_${msg.from}`;
  let pc = localVideoPCs.get(key);
  if (!pc) {
    key = `recv_${msg.from}`;
    pc = localVideoPCs.get(key);
  }
  if (pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    } catch (err) {
      console.error('[本地视频P2P] 添加 ICE 失败:', err);
    }
  }
}

// ---- 观看端渲染（中间「视频播放」窗口）----
function showRemoteLocalVideo(peerId, stream) {
  const video = document.getElementById('mvVideoPlayer');
  const emptyState = document.getElementById('videoEmptyState');
  const controls = document.getElementById('mvControls');
  const progressWrap = document.getElementById('videoProgressWrap');
  const label = document.getElementById('remoteLocalVideoLabel');
  if (!video) return;

  // 若本机正在播放自己的内容（点歌或本地视频），不抢占窗口，直接忽略远端流
  // （兼容判断：isLocalVideoMode / currentMvHash 为星耀厅 room.js 的变量，
  //   放映厅 cinema-room 没有；vrMediaState 为语音厅/放映厅点歌模块 VrMedia 的状态）
  const _roomHasLocalVideoMode = (typeof isLocalVideoMode !== 'undefined' && isLocalVideoMode) ||
    (typeof currentMvHash !== 'undefined' && currentMvHash) ||
    !!(window.vrMediaState && window.vrMediaState.mode && window.vrMediaState.mode !== 'none');
  if (_roomHasLocalVideoMode) {
    return;
  }

  isViewingRemoteLocalVideo = true;
  remoteLocalVideoPeerId = peerId;

  if (emptyState) emptyState.style.display = 'none';
  // 远端为「观看」模式，不暴露播放/暂停/进度控件
  if (controls) controls.style.display = 'none';
  if (progressWrap) progressWrap.style.display = 'none';

  // 清除可能的本机 src（与 srcObject 互斥）
  try { video.removeAttribute('src'); video.srcObject = null; } catch (e) {}
  video.srcObject = stream;
  video.style.display = 'block';
  video.controls = false;
  video.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
  // 远端观看：强制有声（覆盖本机点歌的音量/静音设置，否则会继承 mvVolume=0 而无声）
  video.muted = false;
  video.volume = 1;
  showRemoteLocalVideoUnmute(false);

  const tryPlay = video.play();
  if (tryPlay && typeof tryPlay.catch === 'function') {
    tryPlay.catch(() => {
      // 浏览器自动播放策略拦截了「带声音」播放：先静音播放保证画面，提示用户点击开启声音
      video.muted = true;
      video.play().catch(() => {});
      showRemoteLocalVideoUnmute(true);
    });
  }

  const data = (typeof peersData !== 'undefined') ? peersData.get(peerId) : null;
  const name = data ? data.nickname : '有人';
  if (label) {
    label.textContent = '🎬 正在观看 ' + name + ' 的本地视频';
    label.style.display = 'block';
  }
  appendChat('', '🎬 开始观看 ' + name + ' 的本地视频', false, true);
}

// 自动播放被拦截时显示「点击开启声音」按钮（点击后取消静音并继续播放）
function showRemoteLocalVideoUnmute(show) {
  const btn = document.getElementById('remoteLocalVideoUnmute');
  if (!btn) return;
  if (show) {
    btn.style.display = 'block';
    btn.onclick = () => {
      const v = document.getElementById('mvVideoPlayer');
      if (v) {
        v.muted = false;
        v.volume = 1;
        v.play().catch(() => {});
      }
      btn.style.display = 'none';
    };
  } else {
    btn.style.display = 'none';
    btn.onclick = null;
  }
}

function hideRemoteLocalVideo() {
  if (!isViewingRemoteLocalVideo) return;
  isViewingRemoteLocalVideo = false;
  remoteLocalVideoPeerId = null;

  const video = document.getElementById('mvVideoPlayer');
  const emptyState = document.getElementById('videoEmptyState');
  const label = document.getElementById('remoteLocalVideoLabel');
  if (video) {
    video.pause();
    try { video.srcObject = null; } catch (e) {}
    video.style.display = 'none';
  }
  if (emptyState) emptyState.style.display = 'flex';
  if (label) label.style.display = 'none';
  showRemoteLocalVideoUnmute(false);

  // 关闭接收端 PC
  for (const [key, pc] of localVideoPCs.entries()) {
    if (key.startsWith('recv_')) {
      try { pc.close(); } catch (e) {}
      localVideoPCs.delete(key);
    }
  }
}
