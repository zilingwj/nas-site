// ========== 本地音乐 P2P 推流（不上传服务器，WebRTC 实时推流给他人听） ==========
// 设计要点：
// 1. 本地音乐文件始终只在本机（URL.createObjectURL），不离开浏览器、不上传服务器。
// 2. 通过 #mvVideoPlayer.captureStream() 捕获正在播放的音频流，用 WebRTC 推给房间内其他人。
// 3. 对端在中间「视频播放」窗口收听（仅收听，不可控），连接断开自动清理。
// 4. 与本地视频 P2P 平行实现（两者互斥，同一时刻只有一个在推流）。
//
// 复用服务器已有的 offer/answer/ice_candidate 转发通道（mediaType: 'localMusic'），
// 服务端仅做按 to/from 的中转，不解析内容、不存储文件。

let localMusicStream = null;            // 当前捕获的本地音乐音频流（来自 #mvVideoPlayer.captureStream()）
let isLocalMusicSharing = false;        // 我是否正在把本地音乐推给别人
let localMusicPCs = new Map();          // send_<peerId> / recv_<peerId>

let isViewingRemoteLocalMusic = false;  // 我是否正在收听别人的本地音乐
let remoteLocalMusicPeerId = null;      // 当前正在收听的共享者 peerId

// 捕获本地音乐元素当前的音频流（等待内容加载完成后再抓，过早抓流会得到空轨道）
async function captureLocalMusicStream() {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return null;
  // 等待 readyState>=2（与 local-video-share.js 的 waitForVideoCapturable 同理）
  if (video.readyState < 2) {
    const ok = await new Promise((resolve) => {
      let done = false;
      const finish = (r) => { if (done) return; done = true; clearTimeout(t); video.removeEventListener('loadeddata', onOk); video.removeEventListener('playing', onOk); video.removeEventListener('error', onErr); resolve(r); };
      const onOk = () => finish(true);
      const onErr = () => finish(false);
      const t = setTimeout(() => finish(video.readyState >= 2), 5000);
      video.addEventListener('loadeddata', onOk);
      video.addEventListener('playing', onOk);
      video.addEventListener('error', onErr);
    });
    if (!ok) {
      console.warn('[本地音乐P2P] 音频数据尚未加载完成，无法捕获音频流');
      return null;
    }
  }
  try {
    let stream = null;
    if (typeof video.captureStream === 'function') {
      stream = video.captureStream(30);            // 30fps（音频轨道为主，可能附黑场视频轨）
    } else if (typeof video.mozCaptureStream === 'function') {
      stream = video.mozCaptureStream(30);
    } else {
      console.warn('[本地音乐P2P] 当前浏览器不支持 captureStream');
      if (typeof showWarning === 'function') {
        showWarning('无法共享', '当前浏览器不支持音频捕获，其他人将听不到本次播放', 5000, 'warning');
      }
      return null;
    }
    if (stream && stream.getTracks().length === 0) {
      console.warn('[本地音乐P2P] captureStream 返回了空流（0 轨道）');
      return null;
    }
    return stream;
  } catch (e) {
    console.error('[本地音乐P2P] 捕获音频流失败:', e);
    return null;
  }
}

// 开始把本地音乐推流给其他人（在点播者本机播放本地音乐后调用，幂等）
async function startLocalMusicSharing() {
  if (isLocalMusicSharing && localMusicStream) return; // 已推流，避免重复建立连接

  const stream = await captureLocalMusicStream();
  if (!stream) {
    console.warn('[本地音乐P2P] 无法捕获本地音频流，仅本机播放（他人不可听）');
    if (typeof showWarning === 'function') {
      showWarning('无法共享声音', '未能捕获音频流，其他人将听不到本次播放（可停止后重新播放试试）', 5000, 'warning');
    }
    return;
  }
  // 诊断：若源流没有音轨，远端将听不到声音（源文件无音轨、或源 <video> 被静音/音量为 0）
  if (stream.getAudioTracks().length === 0) {
    console.warn('[本地音乐P2P] 捕获的流没有音轨，远端将听不到声音（源文件可能无音轨或元素被静音/音量为0）');
  }
  localMusicStream = stream;
  isLocalMusicSharing = true;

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
      if (peerId !== myId) createLocalMusicOffer(peerId);
    });
  }
  appendChat('', '🎵 你正在向房间共享本地音乐（P2P 实时推流，文件不上传）', false, true);
}

// 停止推流（本地音乐停止播放时调用）
function stopLocalMusicSharing() {
  if (!isLocalMusicSharing && !localMusicStream) return;
  isLocalMusicSharing = false;
  localMusicStream = null;

  // 关闭所有本地音乐相关 PC；对端会检测到连接断开并自动清理远端收听
  for (const [key, pc] of localMusicPCs.entries()) {
    try { pc.close(); } catch (e) {}
    localMusicPCs.delete(key);
  }
}

// ---- WebRTC 传输（mediaType: 'localMusic'）----
function createLocalMusicSendPC(targetId) {
  const key = `send_${targetId}`;
  const oldPc = localMusicPCs.get(key);
  if (oldPc) { try { oldPc.close(); } catch (e) {} localMusicPCs.delete(key); }

  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, `localmusic-send-${targetId}`);

  if (localMusicStream) {
    localMusicStream.getTracks().forEach(track => pc.addTrack(track, localMusicStream));
  }

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({ type: 'ice_candidate', to: targetId, candidate: e.candidate, mediaType: 'localMusic' });
    }
  };

  localMusicPCs.set(key, pc);
  return pc;
}

function createLocalMusicRecvPC(fromId) {
  const key = `recv_${fromId}`;
  const oldPc = localMusicPCs.get(key);
  if (oldPc) { try { oldPc.close(); } catch (e) {} localMusicPCs.delete(key); }

  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  if (typeof monitorICEConnection === 'function') monitorICEConnection(pc, `localmusic-recv-${fromId}`);

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({ type: 'ice_candidate', to: fromId, candidate: e.candidate, mediaType: 'localMusic' });
    }
  };

  pc.ontrack = (e) => {
    const stream = e.streams[0];
    if (stream) showRemoteLocalMusic(fromId, stream);
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      if (remoteLocalMusicPeerId === fromId) hideRemoteLocalMusic();
    }
  };

  localMusicPCs.set(key, pc);
  return pc;
}

async function createLocalMusicOffer(targetId) {
  if (!localMusicStream) return;
  const pc = createLocalMusicSendPC(targetId);
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send({ type: 'offer', to: targetId, sdp: offer.sdp, mediaType: 'localMusic' });
  } catch (err) {
    console.error('[本地音乐P2P] 创建 offer 失败:', err);
  }
}

async function handleLocalMusicOffer(msg) {
  const pc = createLocalMusicRecvPC(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    send({ type: 'answer', to: msg.from, sdp: answer.sdp, mediaType: 'localMusic' });
  } catch (err) {
    console.error('[本地音乐P2P] 处理 offer 失败:', err);
  }
}

async function handleLocalMusicAnswer(msg) {
  const key = `send_${msg.from}`;
  const pc = localMusicPCs.get(key);
  if (pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
    } catch (err) {
      console.error('[本地音乐P2P] 设置 answer 失败:', err);
    }
  }
}

async function handleLocalMusicIceCandidate(msg) {
  let key = `send_${msg.from}`;
  let pc = localMusicPCs.get(key);
  if (!pc) {
    key = `recv_${msg.from}`;
    pc = localMusicPCs.get(key);
  }
  if (pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    } catch (err) {
      console.error('[本地音乐P2P] 添加 ICE 失败:', err);
    }
  }
}

// ---- 收听端渲染（中间「视频播放」窗口 + 音乐播放器面板）----
function showRemoteLocalMusic(peerId, stream) {
  const video = document.getElementById('mvVideoPlayer');
  const emptyState = document.getElementById('videoEmptyState');
  const controls = document.getElementById('mvControls');
  const progressWrap = document.getElementById('videoProgressWrap');
  const label = document.getElementById('remoteLocalMusicLabel');
  if (!video) return;

  // 若本机正在播放自己的内容（点歌 / 本地视频 / 本地音乐），不抢占窗口，直接忽略远端流
  // （兼容判断：isLocalVideoMode / isLocalMusicMode / currentMvHash 为星耀厅 room.js 的变量，
  //   放映厅 cinema-room 没有；vrMediaState 为语音厅/放映厅点歌模块 VrMedia 的状态）
  const _busyPlaying = (typeof isLocalVideoMode !== 'undefined' && isLocalVideoMode) ||
    (typeof isLocalMusicMode !== 'undefined' && isLocalMusicMode) ||
    (typeof currentMvHash !== 'undefined' && currentMvHash) ||
    !!(window.vrMediaState && window.vrMediaState.mode && window.vrMediaState.mode !== 'none');
  if (_busyPlaying) {
    return;
  }

  isViewingRemoteLocalMusic = true;
  remoteLocalMusicPeerId = peerId;

  if (emptyState) emptyState.style.display = 'none';
  // 远端为「收听」模式，不暴露播放/暂停/进度控件（由底部统一控件，视觉交给音乐面板）
  if (controls) controls.style.display = 'none';
  if (progressWrap) progressWrap.style.display = 'none';

  // 清除可能的本机 src（与 srcObject 互斥）
  try { video.removeAttribute('src'); video.srcObject = null; } catch (e) {}
  video.srcObject = stream;
  video.style.display = 'block';
  video.controls = false;
  video.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
  // 远端收听：强制有声（覆盖本机点歌的音量/静音设置，否则会继承 mvVolume=0 而无声）
  video.muted = false;
  video.volume = 1;
  showRemoteLocalMusicUnmute(false);

  const tryPlay = video.play();
  if (tryPlay && typeof tryPlay.catch === 'function') {
    tryPlay.catch(() => {
      // 浏览器自动播放策略拦截了「带声音」播放：先静音播放保证有声音可开，提示用户点击开启声音
      video.muted = true;
      video.play().catch(() => {});
      showRemoteLocalMusicUnmute(true);
    });
  }

  const data = (typeof peersData !== 'undefined') ? peersData.get(peerId) : null;
  const name = data ? data.nickname : '有人';
  if (label) {
    label.textContent = '🎵 正在收听 ' + name + ' 的本地音乐';
    label.style.display = 'block';
  }
  if (typeof showMusicPlayer === 'function') showMusicPlayer(null, { remote: true, name: name, stream: stream });
  appendChat('', '🎵 开始收听 ' + name + ' 的本地音乐', false, true);
}

// 自动播放被拦截时显示「点击开启声音」按钮（点击后取消静音并继续播放）
function showRemoteLocalMusicUnmute(show) {
  const btn = document.getElementById('remoteLocalMusicUnmute');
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
      // 用户点击属于合法手势，恢复可能被浏览器策略挂起的 AudioContext，使频谱重新动起来
      if (typeof resumeMusicAudioContext === 'function') resumeMusicAudioContext();
      btn.style.display = 'none';
    };
  } else {
    btn.style.display = 'none';
    btn.onclick = null;
  }
}

function hideRemoteLocalMusic() {
  if (!isViewingRemoteLocalMusic) return;
  isViewingRemoteLocalMusic = false;
  remoteLocalMusicPeerId = null;

  const video = document.getElementById('mvVideoPlayer');
  const emptyState = document.getElementById('videoEmptyState');
  const label = document.getElementById('remoteLocalMusicLabel');
  if (video) {
    video.pause();
    try { video.srcObject = null; } catch (e) {}
    video.style.display = 'none';
  }
  if (emptyState) emptyState.style.display = 'flex';
  if (label) label.style.display = 'none';
  showRemoteLocalMusicUnmute(false);
  if (typeof hideMusicPlayer === 'function') hideMusicPlayer();

  // 关闭接收端 PC
  for (const [key, pc] of localMusicPCs.entries()) {
    if (key.startsWith('recv_')) {
      try { pc.close(); } catch (e) {}
      localMusicPCs.delete(key);
    }
  }
}
