// ========== 连接监控模块 ==========
const peerConnectionStates = new Map();
const peerConnectionTypes = new Map();
let myConnectionState = 'connected';
let myConnectionType = 'p2p';
let turnServerStatus = 'checking';
let turnCheckInterval = null;

// 供 room.js 调用的连接标签生成函数（避免跨脚本直接访问 Map）
function getConnectionBadgeHTML(peerId) {
  const connType = peerConnectionTypes.get(peerId) || '';
  if (connType === 'p2p') {
    return '<span class="st-badge st-p2p">P2P</span>';
  } else if (connType === 'turn') {
    return '<span class="st-badge st-turn">TURN</span>';
  }
  return '';
}

// 供 room.js 调用的自身连接标签
function getMyConnectionBadgeHTML() {
  if (myConnectionType === 'p2p') {
    return '<span class="st-badge st-p2p">P2P</span>';
  } else if (myConnectionType === 'turn') {
    return '<span class="st-badge st-turn">TURN</span>';
  }
  return '';
}

// TURN 检测结果 → 徽章样式类 + 短文案（圆点颜色表达状态，窄栏不占空间）
const TURN_BADGE_MAP = {
  ok: { cls: 'is-ok', text: '中继正常' },
  fail: { cls: 'is-fail', text: '中继异常' },
  timeout: { cls: 'is-timeout', text: '中继超时' },
  checking: { cls: 'is-checking', text: '检测中' }
};

function updateTurnStatusUI(status) {
  turnServerStatus = status;
  const statusEl = document.getElementById('turnServerStatus');
  if (!statusEl) return;

  const cfg = TURN_BADGE_MAP[status] || TURN_BADGE_MAP.checking;
  // 仅重写类名与内容；onclick 由 HTML 属性保留在元素上，不受影响
  statusEl.className = 'status-badge turn-badge ' + cfg.cls;
  statusEl.title = 'TURN 服务器: lydn.qzz.io:3478（点击重新检测）';
  statusEl.innerHTML = '<i class="sb-dot"></i><span class="sb-label">' + cfg.text + '</span>';
}

function getConnectionSignalHTML(peerId, isMe = false) {
  const actualState = isMe ? myConnectionState : peerConnectionStates.get(peerId);
  const connType = isMe ? myConnectionType : peerConnectionTypes.get(peerId) || 'unknown';
  
  let bgColor = '#6b7280';
  let textColor = '#fff';
  let title = '未知';
  let connLabel = '?';
  let borderColor = '#6b7280';
  
  switch(actualState) {
    case 'new':
    case 'checking':
      bgColor = 'rgba(251, 191, 36, 0.9)';
      textColor = '#1f2937';
      title = '正在建立连接...';
      connLabel = '连接中';
      borderColor = '#fbbf24';
      break;
    case 'connected':
    case 'completed':
      if (connType === 'p2p') {
        bgColor = 'rgba(34, 197, 94, 0.9)';
        textColor = '#fff';
        title = '✓ P2P直连';
        connLabel = 'P2P';
        borderColor = '#22c55e';
      } else if (connType === 'turn') {
        bgColor = 'rgba(59, 130, 246, 0.9)';
        textColor = '#fff';
        title = '🔄 TURN中继';
        connLabel = 'TURN';
        borderColor = '#3b82f6';
      } else {
        bgColor = 'rgba(107, 114, 128, 0.9)';
        textColor = '#fff';
        title = '连接正常 - 检测中';
        connLabel = '检测中';
        borderColor = '#6b7280';
      }
      break;
    case 'disconnected':
      bgColor = 'rgba(245, 158, 11, 0.9)';
      textColor = '#fff';
      title = '连接断开';
      connLabel = '断开';
      borderColor = '#f59e0b';
      break;
    case 'failed':
      bgColor = 'rgba(239, 68, 68, 0.9)';
      textColor = '#fff';
      title = '连接失败';
      connLabel = '失败';
      borderColor = '#ef4444';
      break;
    case 'closed':
      bgColor = 'rgba(75, 85, 99, 0.9)';
      textColor = '#9ca3af';
      title = '连接已关闭';
      connLabel = '关闭';
      borderColor = '#4b5563';
      break;
    default:
      bgColor = 'rgba(107, 114, 128, 0.9)';
      textColor = '#fff';
      title = '连接正常';
      connLabel = '?';
      borderColor = '#6b7280';
  }
  
  return `
    <div class="connection-status-badge" title="${title}" style="
      position:absolute;
      top:4px;
      right:4px;
      padding:2px 8px;
      border-radius:10px;
      background:${bgColor};
      border:1px solid ${borderColor};
      color:${textColor};
      font-size:10px;
      font-weight:600;
      z-index:10;
      box-shadow:0 2px 8px rgba(0,0,0,0.3);
      text-shadow:none;
    ">
      ${connLabel}
    </div>
  `;
}


// ========== 统一按钮样式 ==========
const BTN_STYLE_BASE = `
  width:44px;
  height:44px;
  border-radius:10px;
  border:1px solid rgba(255,255,255,0.15);
  background:rgba(255,255,255,0.08);
  color:rgba(255,255,255,0.85);
  font-size:16px;
  cursor:pointer;
  transition:all 0.2s ease;
  display:flex;
  align-items:center;
  justify-content:center;
  position:relative;
  -webkit-tap-highlight-color:transparent;
  flex-shrink:0;
  padding:0;
  margin:0;
  outline:none;
  box-sizing:border-box;
`;

const BTN_STYLE_ACTIVE = `
  background:rgba(0,229,255,0.2);
  color:#00e5ff;
`;

const BTN_STYLE_MUTED = `
  background:rgba(220,38,38,0.2);
  color:#ef4444;
`;

const BTN_STYLE_LEAVE = `
  background:rgba(220,38,38,0.2);
  color:#ef4444;
`;

function checkTURNInBackground(runOnce = false) {
  updateTurnStatusUI('checking');
  
  const testPC = new RTCPeerConnection({
    iceServers: ICE_SERVERS.filter(s => s.urls.includes('turn:')),
    iceTransportPolicy: 'relay'
  });
  
  let finished = false;
  const timer = setTimeout(() => {
    if (!finished) {
      finished = true;
      testPC.close();
      updateTurnStatusUI('timeout');
      if (turnServerStatus !== 'ok' && runOnce) {
        showWarning('中继服务器可能不可用', 'TURN 服务器连接超时，语音通话可能无法正常建立', 8000);
      }
    }
  }, 5000);
  
  testPC.createDataChannel('test');
  
  let gotRelay = false;
  
  testPC.onicecandidate = (e) => {
    if (e.candidate?.candidate.includes('typ relay')) {
      gotRelay = true;
      clearTimeout(timer);
      if (!finished) { 
        finished = true; 
        testPC.close(); 
        updateTurnStatusUI('ok');
      }
    }
  };
  
  testPC.onicegatheringstatechange = () => {
    if (testPC.iceGatheringState === 'complete') {
      clearTimeout(timer);
      if (!finished) { 
        finished = true; 
        testPC.close(); 
        if (gotRelay) {
          updateTurnStatusUI('ok');
        } else {
          updateTurnStatusUI('fail');
        }
      }
    }
  };
  
  testPC.createOffer()
    .then(offer => testPC.setLocalDescription(offer))
    .catch(() => {
      clearTimeout(timer);
      if (!finished) { 
        finished = true; 
        testPC.close(); 
        updateTurnStatusUI('fail');
      }
    });
}

function startTurnMonitor() {
  setTimeout(() => checkTURNInBackground(true), 1000);
  
  turnCheckInterval = setInterval(() => {
    checkTURNInBackground(false);
  }, 30000);
}

function stopTurnMonitor() {
  if (turnCheckInterval) {
    clearInterval(turnCheckInterval);
    turnCheckInterval = null;
  }
}

function monitorICEConnection(pc, label = '', peerId = '') {
  if (!pc) return;
  
  // 通过 ICE candidate 实时判定连接类型（最可靠的方式）
  pc.addEventListener('icecandidate', (event) => {
    if (event.candidate) {
      const isRelay = event.candidate.candidate.includes('relay');
      const connType = isRelay ? 'turn' : 'p2p';
      if (peerId) {
        peerConnectionTypes.set(peerId, connType);
      } else if (myId && label && label.startsWith('audio-')) {
        myConnectionType = connType;
      }
    }
  });
  
  const detectConnectionType = async () => {
    try {
      const stats = await pc.getStats();
      let isRelay = false;
      let isP2P = false;
      let isSrflx = false;
      let isHostAny = false;
      
      stats.forEach(stat => {
        if (stat.type === 'candidate-pair' || stat.type === 'transport') {
          if (stat.state === 'succeeded' || stat.state === 'connected') {
            if (stat.localCandidateType === 'relay' || stat.remoteCandidateType === 'relay') {
              isRelay = true;
            } else if (stat.localCandidateType === 'host' && stat.remoteCandidateType === 'host') {
              isP2P = true;
            } else if (stat.localCandidateType === 'host' || stat.remoteCandidateType === 'host') {
              isHostAny = true;
            } else if (stat.localCandidateType === 'srflx' || stat.remoteCandidateType === 'srflx') {
              isSrflx = true;
            }
          }
        }
        
        if ((stat.type === 'local-candidate' || stat.type === 'remote-candidate') && stat.candidateType === 'relay') {
          isRelay = true;
        }
      });
      
      let connType = 'p2p';
      if (isRelay) {
        connType = 'turn';
      } else if (isP2P) {
        connType = 'p2p';
      } else if (isSrflx && isHostAny) {
        connType = 'p2p';
      } else if (isSrflx) {
        connType = 'p2p';
      } else if (isHostAny) {
        connType = 'p2p';
      } else {
        const fallbackType = detectConnectionTypeFallback(pc);
        connType = fallbackType === 'unknown' ? 'p2p' : fallbackType;
      }
      
      
      if (peerId) {
        peerConnectionTypes.set(peerId, connType);
      } else if (myId && label && label.startsWith('audio-')) {
        myConnectionType = connType;
      }
      
      renderSeats();
    } catch (e) {
      const fallbackType = detectConnectionTypeFallback(pc);
      const connType = fallbackType === 'unknown' ? 'p2p' : fallbackType;
      if (peerId) {
        peerConnectionTypes.set(peerId, connType);
      } else if (myId && label && label.startsWith('audio-')) {
        myConnectionType = connType;
      }
      renderSeats();
    }
  };
  
  pc.oniceconnectionstatechange = () => {
    
    if (label && label.startsWith('audio-') && peerId) {
      peerConnectionStates.set(peerId, pc.iceConnectionState);
    }
    
    if (label && label.startsWith('audio-') && !peerId && myId) {
      myConnectionState = pc.iceConnectionState;
    }
    
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
      // 立即用 SDP 回退判定连接类型，确保标签即时显示
      if (peerId && !peerConnectionTypes.has(peerId)) {
        const fallbackType = detectConnectionTypeFallback(pc, peerId);
        const connType = fallbackType === 'unknown' ? 'p2p' : fallbackType;
        peerConnectionTypes.set(peerId, connType);
      }
      setTimeout(detectConnectionType, 1000);
      setTimeout(detectConnectionType, 3000);
    }
    
    renderSeats();
  };
  
  if (label && label.startsWith('audio-')) {
    pc.onconnectionstatechange = () => {
      if (peerId) {
        peerConnectionStates.set(peerId, pc.connectionState === 'connected' ? 'connected' : pc.iceConnectionState);
      } else if (myId) {
        myConnectionState = pc.connectionState === 'connected' ? 'connected' : pc.iceConnectionState;
      }
      
      if (pc.connectionState === 'connected') {
        setTimeout(detectConnectionType, 1000);
        setTimeout(detectConnectionType, 3000);
      }
      
      renderSeats();
    };
  }
}

async function detectConnectionTypeForPeer(pc, peerId) {
  if (!pc) return;
  try {
    const stats = await pc.getStats();
    let isRelay = false;
    let isP2P = false;
    let isSrflx = false;
    let isHostAny = false;
    
    stats.forEach(stat => {
      if (stat.type === 'candidate-pair' || stat.type === 'transport') {
        if (stat.state === 'succeeded' || stat.state === 'connected') {
          if (stat.localCandidateType === 'relay' || stat.remoteCandidateType === 'relay') {
            isRelay = true;
          } else if (stat.localCandidateType === 'host' && stat.remoteCandidateType === 'host') {
            isP2P = true;
          } else if (stat.localCandidateType === 'host' || stat.remoteCandidateType === 'host') {
            isHostAny = true;
          } else if (stat.localCandidateType === 'srflx' || stat.remoteCandidateType === 'srflx') {
            isSrflx = true;
          }
        }
      }
      
      if ((stat.type === 'local-candidate' || stat.type === 'remote-candidate') && stat.candidateType === 'relay') {
        isRelay = true;
      }
    });
    
    let connType = 'unknown';
    if (isRelay) {
      connType = 'turn';
    } else if (isP2P) {
      connType = 'p2p';
    } else if (isSrflx && isHostAny) {
      connType = 'p2p';
    } else if (isSrflx) {
      connType = 'p2p';
    } else if (isHostAny) {
      connType = 'p2p';
    } else {
      connType = detectConnectionTypeFallback(pc);
    }
    
    
    peerConnectionTypes.set(peerId, connType);
    renderSeats();
  } catch (e) {
    detectConnectionTypeFallback(pc, peerId);
  }
}

function detectConnectionTypeFallback(pc, peerId) {
  try {
    if (!pc) return 'unknown';
    
    const remoteDesc = pc.remoteDescription;
    if (!remoteDesc || !remoteDesc.sdp) {
      return 'unknown';
    }
    
    if (remoteDesc.sdp.includes('relay')) {
      if (peerId) peerConnectionTypes.set(peerId, 'turn');
      return 'turn';
    }
    
    if (peerId) peerConnectionTypes.set(peerId, 'p2p');
    return 'p2p';
  } catch (e) {
    return 'unknown';
  }
}

