// ========== 本地音乐播放器 UI（可视化、频谱、唱片、进度） ==========
// 与本地视频/本地音乐 P2P 协作：播放本地音乐时展示一个好看的播放器面板，
// 通过 Web Audio API 的 AnalyserNode 抓取 #mvVideoPlayer 的实时音频做频谱可视化。
// 面板只负责「好看」与展示，真正的播放/暂停/音量/进度仍由底部 #videoProgressWrap 控件驱动。

let _musicAudioCtx = null;
let _musicAnalyser = null;
let _musicSourceNode = null;       // createMediaElementSource（本地播放时用）
let _musicStreamSourceNode = null;  // createMediaStreamSource（收听远端 P2P 音乐时用）
let _musicVizRAF = null;
let _musicProgressRAF = null;
let _musicVizCanvas = null;
let _musicVizCtx = null;
let _musicVizReady = false;

// 建立音频分析图。
// - 本地播放：video → MediaElementSource → Analyser → destination（Web Audio 接管音频输出）
// - 收听远端 P2P：WebRTC MediaStream → MediaStreamSource → Analyser（视频元素自己负责发声，避免双重音频）
function ensureMusicAudioGraph(stream) {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return false;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    if (!_musicAudioCtx) {
      _musicAudioCtx = new AC();
      _musicAnalyser = _musicAudioCtx.createAnalyser();
      _musicAnalyser.fftSize = 128;
      _musicAnalyser.smoothingTimeConstant = 0.8;
    }

    const isRemote = !!(stream && typeof stream.getAudioTracks === 'function' && stream.getAudioTracks().length > 0);

    if (isRemote) {
      // 远端：视频元素自己出声，分析器只接收、不输出到扬声器
      if (_musicStreamSourceNode) {
        try { _musicStreamSourceNode.disconnect(); } catch(e) {}
        _musicStreamSourceNode = null;
      }
      // 断开旧的本地元素音源与 destination，避免远端音频被双重播放
      try { _musicAnalyser.disconnect(_musicAudioCtx.destination); } catch(e) {}

      _musicStreamSourceNode = _musicAudioCtx.createMediaStreamSource(stream);
      _musicStreamSourceNode.connect(_musicAnalyser);
      console.info('[音乐播放器] 已将远端 P2P 流接入频谱分析器');
    } else {
      // 本地：首次创建 MediaElementSource，并把 Analyser 接到扬声器
      if (!_musicSourceNode) {
        try {
          _musicSourceNode = _musicAudioCtx.createMediaElementSource(video);
          _musicSourceNode.connect(_musicAnalyser);
        } catch (e) {
          console.warn('[音乐播放器] createMediaElementSource 失败（可能已调用过）:', e.message);
        }
      }
      // 切回本地时清理远端 stream source
      if (_musicStreamSourceNode) {
        try { _musicStreamSourceNode.disconnect(); } catch(e) {}
        _musicStreamSourceNode = null;
      }
      try { _musicAnalyser.connect(_musicAudioCtx.destination); } catch(e) {}
    }

    if (_musicAudioCtx.state === 'suspended') _musicAudioCtx.resume();
    return true;
  } catch (e) {
    console.warn('[音乐播放器] 无法建立音频分析图（可视化将使用空闲动画）:', e);
    return false;
  }
}

function resizeMusicCanvas() {
  if (!_musicVizCanvas) return;
  const rect = _musicVizCanvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  _musicVizCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  _musicVizCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  if (_musicVizCtx) _musicVizCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function roundRectPath(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function startMusicVisualizer(stream) {
  _musicVizCanvas = document.getElementById('musicVizCanvas');
  if (!_musicVizCanvas) return;
  _musicVizCtx = _musicVizCanvas.getContext('2d');
  resizeMusicCanvas();
  window.removeEventListener('resize', resizeMusicCanvas);
  window.addEventListener('resize', resizeMusicCanvas);

  const hasGraph = ensureMusicAudioGraph(stream || null);
  if (!hasGraph) console.info('[音乐播放器] 无 Web Audio 分析图，使用空闲动画');

  const bufferLength = _musicAnalyser ? _musicAnalyser.frequencyBinCount : 0;
  const dataArray = _musicAnalyser ? new Uint8Array(bufferLength) : null;

  const draw = () => {
    _musicVizRAF = requestAnimationFrame(draw);
    const canvas = _musicVizCanvas, ctx = _musicVizCtx;
    if (!canvas || !ctx) return;
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bars = 40;
    const values = [];
    if (_musicAnalyser && dataArray) {
      _musicAnalyser.getByteFrequencyData(dataArray);
      for (let i = 0; i < bars; i++) {
        const idx = Math.floor((i / bars) * bufferLength);
        // 取低频段（音乐能量多集中于此），并做一点增益
        const v = Math.min(1, (dataArray[idx] / 255) * 1.15);
        values.push(v < 0.04 ? 0.04 : v);
      }
    } else {
      // 空闲时的柔和呼吸动画
      const t = Date.now() / 320;
      for (let i = 0; i < bars; i++) {
        values.push(0.12 + 0.1 * Math.abs(Math.sin(t + i * 0.35)));
      }
    }

    const gap = Math.max(2, w * 0.006);
    const bw = (w - gap * (bars - 1)) / bars;
    for (let i = 0; i < bars; i++) {
      const v = values[i];
      const bh = Math.max(3, v * h * 0.92);
      const x = i * (bw + gap);
      const y = (h - bh) / 2;
      const grad = ctx.createLinearGradient(0, y, 0, y + bh);
      grad.addColorStop(0, '#8b7bff');
      grad.addColorStop(0.55, '#5b8cff');
      grad.addColorStop(1, '#36d1dc');
      ctx.fillStyle = grad;
      roundRectPath(ctx, x, y, bw, bh, Math.min(bw / 2, 4));
      ctx.fill();
    }
  };
  draw();
}

function startMusicProgress() {
  const video = document.getElementById('mvVideoPlayer');
  const bar = document.getElementById('musicProgressBar');
  const tick = () => {
    _musicProgressRAF = requestAnimationFrame(tick);
    if (!video) return;
    const d = video.duration || 0;
    const c = video.currentTime || 0;
    if (bar) bar.style.width = (d > 0 ? (c / d * 100) : 0) + '%';
  };
  tick();
}

// 展示音乐播放器面板（本地播放或收听他人时调用）
// opts.stream: 收听远端 P2P 音乐时传入 WebRTC MediaStream，用于直接接入频谱分析器
function showMusicPlayer(item, opts) {
  opts = opts || {};
  const panel = document.getElementById('musicPlayerPanel');
  if (!panel) return;
  panel.style.display = 'flex';
  panel.classList.toggle('remote', !!opts.remote);

  const disc = document.getElementById('musicDisc');
  if (disc) disc.classList.add('spinning');

  const titleEl = document.getElementById('musicPlayerTitle');
  const subEl = document.getElementById('musicPlayerSub');
  if (titleEl) titleEl.textContent = (item && item.fileName) ? item.fileName : (opts.remote ? '对方共享的本地音乐' : '未命名音乐');
  if (subEl) {
    if (opts.remote) {
      subEl.innerHTML = '<span class="music-live-dot"></span> 正在收听 ' + (opts.name || '有人') + ' 的本地音乐';
    } else {
      subEl.innerHTML = '<span class="music-live-dot"></span> 本地音乐 · 已向房间 P2P 共享';
    }
  }

  // 隐藏底部文字信息行 + 底部控制条（播放/暂停/进度/音量/全屏已在娱乐中心面板内，不需要重复）
  const ctl = document.getElementById('mvControls');
  if (ctl) ctl.style.display = 'none';
  const progressWrap = document.getElementById('videoProgressWrap');
  if (progressWrap) progressWrap.style.display = 'none';

  // ★ 关键：不能用 display:none 隐藏 video（会导致 captureStream 断开、P2P 推流变静音）
  // 改用 visibility:hidden + 缩到 0：元素仍在 DOM 树中渲染、音频继续输出、captureStream 正常
  const video = document.getElementById('mvVideoPlayer');
  if (video) {
    video.style.visibility = 'hidden';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.overflow = 'hidden';
  }

  // 建立音频分析图并启动可视化：远端模式传入 WebRTC stream，确保频谱能抓到数据
  startMusicVisualizer(opts.stream || null);
  startMusicProgress();
}

// 在用户手势（如点击「开启声音」）时恢复 AudioContext，解决浏览器自动播放策略导致的频谱静止
function resumeMusicAudioContext() {
  if (_musicAudioCtx && typeof _musicAudioCtx.resume === 'function') {
    _musicAudioCtx.resume().catch(() => {});
  }
}
window.resumeMusicAudioContext = resumeMusicAudioContext;

function hideMusicPlayer() {
  const panel = document.getElementById('musicPlayerPanel');
  if (panel) panel.style.display = 'none';
  const disc = document.getElementById('musicDisc');
  if (disc) disc.classList.remove('spinning');
  // 恢复 video 元素可见性（与 showMusicPlayer 的隐藏对应）
  const video = document.getElementById('mvVideoPlayer');
  if (video) {
    video.style.visibility = '';
    video.style.width = '';
    video.style.height = '';
    video.style.overflow = '';
  }
  // 断开远端 stream 音源（下次收听时重新连接）
  if (_musicStreamSourceNode) {
    try { _musicStreamSourceNode.disconnect(); } catch(e) {}
    _musicStreamSourceNode = null;
  }
  // 恢复底部控制条（如果有媒体在播放则重新显示）
  const progressWrap = document.getElementById('videoProgressWrap');
  if (progressWrap && window.isMusicPlaying) progressWrap.style.display = '';
  if (_musicVizRAF) { cancelAnimationFrame(_musicVizRAF); _musicVizRAF = null; }
  if (_musicProgressRAF) { cancelAnimationFrame(_musicProgressRAF); _musicProgressRAF = null; }
  window.removeEventListener('resize', resizeMusicCanvas);
}
