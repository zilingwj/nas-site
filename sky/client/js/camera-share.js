// ========== 摄像头共享相关 ==========
let cameraStream = null;
let isSharingCamera = false;
const cameraPCs = new Map();
const remoteCameraStreams = new Map();
let activeCameraPeerId = null;

// ========== 摄像头设备管理 ==========
let cameraDevices = [];
let selectedCameraDeviceId = '';
let currentCameraFacingMode = 'user'; // 'user' 或 'environment'

// ========== 摄像头共享排队系统 ==========
let cameraQueue = [];
let myCameraQueuePosition = -1;

// ========== 摄像头 WebSocket 消息分发 ==========
function handleCameraMessage(msg) {
  switch (msg.type) {
    case 'peer_camera':
      
      if (msg.peerId === myId) {
        
        // 如果是管理员强制停止，不需要播放TTS和再次调用stopCameraShare
        // 如果是用户自己开始共享，已经播放过TTS了，不需要重复播放
        if (!msg.enabled) {
          if (isSharingCamera) {
            // 同步状态但不重复调用stopCameraShare
            cleanupCameraResources();
          }
        } else {
          // 只有不是用户主动开始时才播放TTS
          if (!window._userStartedCamera) {
            if (window.TTS && window.TTS.enabled !== false) {
              TTS.play('开始共享摄像头');
            }
          }
          // 清除标记
          window._userStartedCamera = false;
        }
        renderControlsBar();
      } else {
        const cameraData = peersData.get(msg.peerId);
        const wasSharingCamera = cameraData?.hasCamera || false;
        if (cameraData) {
          cameraData.hasCamera = msg.enabled;
        } else {
        }
        
        if (window.TTS && window.TTS.enabled !== false) {
          const otherName = cameraData && cameraData.nickname ? cameraData.nickname : '有人';
          TTS.play(msg.enabled ? otherName + '开始共享摄像头' : otherName + '已停止共享摄像头');
        }
        
        if (wasSharingCamera && !msg.enabled) {
          cleanupCameraRecv(msg.peerId);
          setTimeout(function() { processCameraQueue(); }, 500);
          appendChat('', '📹 ' + (cameraData?.nickname || '有人') + ' 已停止共享摄像头', false, true);
        }
        
        if (msg.enabled && peersData.has(msg.peerId)) {
          appendChat('', '📹 ' + (cameraData?.nickname || '有人') + ' 开始共享摄像头', false, true);
        }
        
        renderSeats();
      }
      break;
      
    case 'camera_share':
      const camShareFrom = msg.peerId || msg.from || '';
      if (camShareFrom === myId) break;
      
      const camPeerData = peersData.get(camShareFrom);
      const wasCamSharing = camPeerData?.hasCamera || false;
      if (camPeerData) {
        camPeerData.hasCamera = msg.enabled;
      }
      
      if (window.TTS && window.TTS.enabled !== false) {
        const camPeerName = camPeerData && camPeerData.nickname ? camPeerData.nickname : '有人';
        TTS.play(msg.enabled ? `${camPeerName}开始共享摄像头` : `${camPeerName}停止共享摄像头`);
      }
      
      if (wasCamSharing && !msg.enabled) {
        cleanupCameraRecv(camShareFrom);
        setTimeout(() => {
          processCameraQueue();
        }, 500);
      }
      renderSeats();
      break;
      
    case 'camera_queue_update':
      cameraQueue = msg.queue || [];
      updateMyCameraQueuePosition();
      renderSeats();
      break;
      
    case 'camera_queue_your_turn':
      hideCameraQueueStatus();
      showWarning('轮到你了！', '现在可以开始共享摄像头了', 3000);
      setTimeout(() => {
        if (!isAnyoneSharingCamera()) {
          startCameraShare();
        }
      }, 1000);
      break;

    default:
  }
}

// ========== 摄像头辅助函数 ==========
function isAnyoneSharingCamera() {
  if (isSharingCamera) return true;
  for (const data of peersData.values()) {
    if (data.hasCamera) return true;
  }
  return false;
}

function getCameraSharerId() {
  if (isSharingCamera) return myId;
  for (const [peerId, data] of peersData.entries()) {
    if (data.hasCamera) return peerId;
  }
  return null;
}

function getCameraSharerInfo() {
  if (isSharingCamera) return { id: myId, nickname: nickname + ' (我)' };
  for (const [peerId, data] of peersData.entries()) {
    if (data.hasCamera) return { id: peerId, nickname: data.nickname };
  }
  return null;
}

function amIInCameraQueue() {
  return cameraQueue.includes(myId);
}

function getMyCameraQueuePosition() {
  const idx = cameraQueue.indexOf(myId);
  return idx === -1 ? -1 : idx + 1;
}

function updateMyCameraQueuePosition() {
  const oldPos = myCameraQueuePosition;
  myCameraQueuePosition = getMyCameraQueuePosition();
  if (myCameraQueuePosition !== -1) {
    showCameraQueueStatus();
  } else {
    hideCameraQueueStatus();
  }
  if (oldPos !== myCameraQueuePosition) {
    updateControlsBar();
  }
}

function showCameraQueueStatus() {
  const old = document.getElementById('camera-queue-status');
  if (old) old.remove();
  
  if (myCameraQueuePosition === -1) return;
  
  const div = document.createElement('div');
  div.id = 'camera-queue-status';
  div.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;">
      <span style="font-size:18px;">📹</span>
      <div>
        <div style="font-weight:600;">摄像头排队中</div>
        <div style="font-size:12px;opacity:0.9;">当前位置：第 ${myCameraQueuePosition} 位</div>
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

function hideCameraQueueStatus() {
  const el = document.getElementById('camera-queue-status');
  if (el) el.remove();
}

function focusOnPeerCamera(peerId) {
  const stream = remoteCameraStreams.get(peerId);
  const data = peersData.get(peerId);
  if (stream && data) {
    showCameraShare(peerId, stream, data.nickname);
  }
}

// 在右侧面板显示摄像头共享
function showCameraShare(peerId, stream, nickname) {
  const emptyState = document.getElementById('cameraShareEmptyState');
  const video = document.getElementById('cameraShareVideo');
  const controls = document.getElementById('cameraShareControls');
  const label = document.getElementById('cameraShareLabel');

  if (emptyState) emptyState.style.display = 'none';
  if (video) {
    video.srcObject = stream;
    video.style.display = 'block';
    video.muted = peerId === myId;
    video.autoplay = true;
    video.playsInline = true;
    video.play().catch(e => {});
  }
  if (controls) controls.style.display = 'flex';
  if (label) label.textContent = nickname ? `${nickname} 的视频` : '视频共享';

  activeCameraPeerId = peerId;
}

function hideCameraShare() {
  const emptyState = document.getElementById('cameraShareEmptyState');
  const video = document.getElementById('cameraShareVideo');
  const controls = document.getElementById('cameraShareControls');

  if (emptyState) emptyState.style.display = 'flex';
  if (video) {
    video.srcObject = null;
    video.style.display = 'none';
  }
  if (controls) controls.style.display = 'none';

  activeCameraPeerId = null;
}

// ========== 摄像头排队管理 ==========
function broadcastCameraQueueUpdate() {
  send({
    type: 'camera_queue_update',
    queue: cameraQueue
  });
  updateMyCameraQueuePosition();
}

function processCameraQueue() {
  if (isAnyoneSharingCamera()) return;
  
  cameraQueue = cameraQueue.filter(id => id === myId || peersData.has(id));
  
  if (cameraQueue.length > 0) {
    const nextPeerId = cameraQueue[0];
    cameraQueue.shift();
    
    broadcastCameraQueueUpdate();
    
    if (nextPeerId === myId) {
      hideCameraQueueStatus();
      showWarning('轮到你了！', '现在可以开始共享摄像头了', 3000);
      setTimeout(() => {
        if (!isAnyoneSharingCamera()) {
          startCameraShare();
        }
      }, 1000);
    } else {
      send({
        type: 'camera_queue_your_turn',
        to: nextPeerId
      });
    }
  }
}

function toggleCameraQueue(facingMode) {
  if (facingMode) {
    currentCameraFacingMode = facingMode;
    selectedCameraDeviceId = '';
  }

  // 被禁止摄像头时直接拦截，不进入队列
  if (window.roomInfo && window.roomInfo.noCamera) {
    showWarning('摄像头已禁用', '你已被禁止使用摄像头', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止使用摄像头');
    return;
  }

  const idx = cameraQueue.indexOf(myId);
  
  if (idx !== -1) {
    cameraQueue.splice(idx, 1);
    broadcastCameraQueueUpdate();
    showWarning('已取消排队', '你退出了摄像头共享队列', 3000, 'info');
    renderSeats();
  } else {
    if (!isAnyoneSharingCamera()) {
      startCameraShare();
      return;
    }
    
    cameraQueue.push(myId);
    broadcastCameraQueueUpdate();
    const pos = getMyCameraQueuePosition();
    showWarning('已加入队列', `当前排在第 ${pos} 位，请等待`, 3000, 'success');
    renderSeats();
  }
}

// ========== 摄像头共享 WebRTC 连接 ==========
function createCameraSendPC(targetId) {
  const key = `camera_send_${targetId}`;
  
  const oldPc = cameraPCs.get(key);
  if (oldPc) {
    oldPc.close();
    cameraPCs.delete(key);
  }
  
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  monitorICEConnection(pc, `camera-send-${targetId}`);

  if (cameraStream) {
    cameraStream.getTracks().forEach(track => {
      pc.addTrack(track, cameraStream);
    });
  }
  
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({
        type: 'ice_candidate',
        to: targetId,
        candidate: e.candidate,
        mediaType: 'camera'
      });
    }
  };
  
  cameraPCs.set(key, pc);
  return pc;
}

function createCameraRecvPC(fromId) {
  const key = `camera_recv_${fromId}`;
  
  const oldPc = cameraPCs.get(key);
  if (oldPc) {
    oldPc.close();
    cameraPCs.delete(key);
  }
  
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  monitorICEConnection(pc, `camera-recv-${fromId}`);
  
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      send({
        type: 'ice_candidate',
        to: fromId,
        candidate: e.candidate,
        mediaType: 'camera'
      });
    }
  };
  
  pc.ontrack = (e) => {
    const stream = e.streams[0];
    remoteCameraStreams.set(fromId, stream);
    displayRemoteCamera(fromId, stream);
  };
  
  cameraPCs.set(key, pc);
  return pc;
}

// ========== 摄像头共享 Offer/Answer 处理 ==========
async function createCameraOffer(targetId) {
  if (!cameraStream) {
    console.error('没有摄像头流，无法创建 camera offer');
    return;
  }
  
  const pc = createCameraSendPC(targetId);
  
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send({
      type: 'offer',
      to: targetId,
      sdp: offer.sdp,
      mediaType: 'camera'
    });
  } catch (err) {
    console.error('创建 camera offer 失败:', err);
  }
}

async function handleCameraOffer(msg) {
  const pc = createCameraRecvPC(msg.from);
  try {
    await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    send({
      type: 'answer',
      to: msg.from,
      sdp: answer.sdp,
      mediaType: 'camera'
    });
  } catch (err) {
    console.error('处理 camera offer 失败:', err);
  }
}

async function handleCameraAnswer(msg) {
  const key = `camera_send_${msg.from}`;
  const pc = cameraPCs.get(key);
  if (pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
    } catch (err) {
      console.error('设置 camera answer 失败:', err);
    }
  }
}

async function handleCameraIceCandidate(msg) {
  let key = `camera_send_${msg.from}`;
  let pc = cameraPCs.get(key);
  
  if (!pc) {
    key = `camera_recv_${msg.from}`;
    pc = cameraPCs.get(key);
  }
  
  if (pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
    } catch (err) {
      console.error('添加 camera ICE candidate 失败:', err);
    }
  }
}

function cleanupCameraRecv(fromId) {
  const key = `camera_recv_${fromId}`;
  const pc = cameraPCs.get(key);
  if (pc) { 
    pc.close(); 
    cameraPCs.delete(key); 
  }
  remoteCameraStreams.delete(fromId);
  
  if (activeCameraPeerId === fromId) {
    const otherCamera = Array.from(remoteCameraStreams.entries())[0];
    if (otherCamera) {
      const [peerId, stream] = otherCamera;
      const data = peersData.get(peerId);
      showCameraShare(peerId, stream, data ? data.nickname : '');
    } else if (isSharingCamera && cameraStream) {
      showCameraShare(myId, cameraStream, nickname + ' (我)');
    } else {
      hideCameraShare();
    }
  }
}

// ========== 摄像头共享控制 ==========
function toggleCameraShare() {
  if (isSharingCamera) {
    stopCameraShare();
  } else {
    startCameraShare();
  }
}

async function enumerateCameraDevices() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    cameraDevices = devices.filter(d => d.kind === 'videoinput');
    
    
    if (!selectedCameraDeviceId && cameraDevices.length > 0) {
      const defaultDevice = cameraDevices.find(d => d.deviceId === 'default') || cameraDevices[0];
      selectedCameraDeviceId = defaultDevice.deviceId;
    }
    
    return cameraDevices;
  } catch (err) {
    console.error('获取摄像头设备失败:', err);
    return [];
  }
}

async function startCameraShare() {
  console.log('[Camera] startCameraShare called');
  // 被禁止摄像头时直接拦截（服务端也会拒绝广播与协商，这里防止本地启动与泄漏）
  if (window.roomInfo && window.roomInfo.noCamera) {
    console.log('[Camera] blocked by roomInfo.noCamera');
    showWarning('摄像头已禁用', '你已被禁止使用摄像头', 3000, 'warning');
    if (window.TTS && TTS.play) TTS.play('你已被禁止使用摄像头');
    return;
  }

  try {
    const savedCameraDeviceId = selectedCameraDeviceId;
    const savedFacingMode = currentCameraFacingMode;
    console.log('[Camera] saved device:', savedCameraDeviceId, 'facing:', savedFacingMode);
    
    await enumerateCameraDevices();
    console.log('[Camera] devices enumerated');
    
    const videoConstraints = {
      width: { ideal: 640, max: 1280 }, 
      height: { ideal: 480, max: 720 }, 
      frameRate: { ideal: 15, max: 30 }
    };
    
    if (savedCameraDeviceId) {
      videoConstraints.deviceId = { exact: savedCameraDeviceId };
    } else {
      videoConstraints.facingMode = savedFacingMode;
    }
    
    console.log('[Camera] requesting getUserMedia with constraints:', JSON.stringify(videoConstraints));
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false
    });
    console.log('[Camera] getUserMedia success, tracks:', cameraStream.getVideoTracks().length);
    
    isSharingCamera = true;
    
    // 标记为用户主动开始，避免收到服务器广播时重复播放TTS
    window._userStartedCamera = true;
    
    showCameraShare(myId, cameraStream, nickname + ' (我)');
    
    if (window.TTS && window.TTS.play) {
      TTS.play('开始共享摄像头');
    }
    
    updateControlsBar();
    send({ type: 'camera_share', enabled: true });
    
    peersData.forEach((_, peerId) => {
      createCameraOffer(peerId);
    });
    
    cameraStream.getVideoTracks()[0].onended = () => {
      stopCameraShare();
    };
    
    renderSeats();
    
  } catch (err) {
    console.error('[Camera] 摄像头共享失败:', err.name, err.message, err);
    isSharingCamera = false;
    showWarning('摄像头共享失败', err.message || '无法访问摄像头', 5000, 'error');
  }
}

function cleanupCameraResources() {
  // 清理摄像头共享资源，但不发送消息（用于管理员强制停止时）
  isSharingCamera = false;
  
  if (cameraStream) {
    cameraStream.getTracks().forEach(function(t) { t.stop(); });
    cameraStream = null;
  }
  
  for (var key in cameraPCs) {
    if (key.startsWith('camera_send_')) {
      cameraPCs[key].close();
      delete cameraPCs[key];
    }
  }
  
  if (activeCameraPeerId === myId) {
    hideCameraShare();
  }
  
  renderSeats();
}

function stopCameraShare() {
  isSharingCamera = false;
  
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  
  for (const [key, pc] of cameraPCs.entries()) {
    if (key.startsWith('camera_send_')) {
      pc.close();
      cameraPCs.delete(key);
    }
  }
  
  if (activeCameraPeerId === myId) {
    const otherCamera = Array.from(remoteCameraStreams.entries())[0];
    if (otherCamera) {
      const [peerId, stream] = otherCamera;
      const data = peersData.get(peerId);
      showCameraShare(peerId, stream, data ? data.nickname : '');
    } else {
      hideCameraShare();
    }
  }
  
  if (window.TTS && window.TTS.play) {
    TTS.play('停止共享摄像头');
  }
  
  send({ type: 'camera_share', enabled: false });
  updateControlsBar();
  
  setTimeout(() => {
    processCameraQueue();
  }, 300);
  
  renderSeats();
}

async function switchCamera() {
  if (!isSharingCamera) {
    showWarning('请先开启摄像头共享', '需要先开始共享摄像头才能切换');
    return;
  }
  
  try {
    await enumerateCameraDevices();
    
    if (cameraDevices.length < 2) {
      showWarning('只有一个摄像头', '未检测到其他摄像头设备');
      return;
    }
    
    let currentIndex = 0;
    const currentTrack = cameraStream?.getVideoTracks()[0];
    
    if (currentTrack) {
      const currentDeviceId = currentTrack.getSettings?.()?.deviceId || 
                             currentTrack.label || 
                             currentTrack.id;
      
      currentIndex = cameraDevices.findIndex(d => 
        d.deviceId === currentDeviceId || 
        d.label === currentDeviceId ||
        d.deviceId.includes(currentDeviceId)
      );
    }
    
    if (currentIndex === -1) {
      currentIndex = selectedCameraDeviceId 
        ? cameraDevices.findIndex(d => d.deviceId === selectedCameraDeviceId) 
        : 0;
    }
    
    if (currentIndex === -1) {
      currentIndex = 0;
    }
    
    const nextIndex = (currentIndex + 1) % cameraDevices.length;
    const nextDevice = cameraDevices[nextIndex];
    
    selectedCameraDeviceId = nextDevice.deviceId;
    
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: { exact: nextDevice.deviceId },
        width: { ideal: 640, max: 1280 }, 
        height: { ideal: 480, max: 720 }, 
        frameRate: { ideal: 15, max: 30 }
      },
      audio: false
    });
    
    const newTrack = newStream.getVideoTracks()[0];
    if (!newTrack) {
      throw new Error('无法获取新摄像头 track');
    }
    
    if (cameraStream) {
      const oldTrack = cameraStream.getVideoTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        cameraStream.removeTrack(oldTrack);
      }
      cameraStream.addTrack(newTrack);
    } else {
      cameraStream = newStream;
    }
    
    for (const [key, pc] of cameraPCs.entries()) {
      if (key.startsWith('camera_send_')) {
        const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
    }
    
    const label = nextDevice.label || `摄像头 ${nextIndex + 1}`;
    if (window.TTS && window.TTS.play) {
      TTS.play(`已切换到${label}`);
    }
    
    showWarning('已切换摄像头', label, 2000, 'success');
    updateControlsBar();
    
  } catch (err) {
    console.error('切换摄像头失败:', err);
    showWarning('切换摄像头失败', err.message || '无法切换到该摄像头', 5000, 'error');
  }
}

function displayRemoteCamera(peerId, stream) {
  const data = peersData.get(peerId);
  remoteCameraStreams.set(peerId, stream);
  if (!isSharingCamera) {
    showCameraShare(peerId, stream, data ? data.nickname : '');
  }
}
