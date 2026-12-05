// mv-player.js - 点歌与 MV 视频播放模块

// ========== 变量声明 ==========
let musicQueue = [];
let currentMvHash = null;
let currentMvRequesterId = null; // 当前MV的发起者ID
let isMusicModalOpen = false;
let positionSyncInterval = null;
let lastSyncTime = 0;
let mvVolume = 0.8;
let mvProgressInterval = null;
let isMvDragging = false;
let mvDragVideo = null;
window.isMusicPlaying = false; // 全局播放状态，renderControlsBar 用于按钮显示
window.disconnectedPeers = new Set(); // 已离线用户集合，用于允许删除他们的歌曲

// ========== 本地视频点播（不上传，仅本机播放） ==========
let localVideoQueue = [];       // 本地视频队列（仅本机播放，文件不离开浏览器，不上传服务器）
let isLocalVideoMode = false;   // 当前是否处于「本地视频点播」模式（不走服务器同步）

// ========== 本地音乐点播（不上传，仅本机播放，逻辑同本地视频，仅本人可听，不 P2P 推流） ==========
let localMusicQueue = [];       // 本地音乐队列（仅本机播放，文件不离开浏览器，不上传服务器）
let isLocalMusicMode = false;   // 当前是否处于「本地音乐点播」模式（不走服务器同步）

// ========== 预览功能变量 ==========
let currentPreviewHash = null;     // 当前正在预览的歌曲hash
let currentPreviewData = null;     // 当前预览的歌曲信息 {hash, song, singer}
let previewVideoEl = null;          // 预览用的 video 元素
let previewTimer = null;            // 预览自动停止定时器
const PREVIEW_DURATION = 15;         // 预览时长（秒）

// ========== WebSocket 消息处理 ==========
function handleMusicMessage(msg) {
  switch (msg.type) {

    case 'music_order':
      musicQueue = msg.queue || [];
      renderMusicQueue();
      // 如果后端已经设置了当前歌曲和播放状态，开始播放
      // 视频项与 MV 统一：都通过 mvVideoPlayer 以 URL 播放
      if (msg.currentMusic && msg.isPlaying && !currentMvHash) {
        playMv(msg.currentMusic);
      }
      break;

    case 'music_remove':
      {
        const prevFirstHash = musicQueue.length > 0 ? musicQueue[0].hash : null;
        // 防御性检查:确保msg.queue存在且是数组
        if (Array.isArray(msg.queue)) {
          musicQueue = msg.queue;
        } else {
          console.error('[music_remove] 队列数据格式错误:', msg.queue);
          return;
        }
        renderMusicQueue();

        // 如果删除的是当前播放的歌曲，处理下一首
        if (currentMvHash !== null && prevFirstHash === currentMvHash) {
          if (musicQueue.length === 0 || musicQueue[0].hash !== currentMvHash) {
            const video = document.getElementById('mvVideoPlayer');
            if (video) {
              video.pause();
            }
            currentMvHash = null;
            currentMvRequesterId = null; // 清空发起者ID
            window.isMusicPlaying = false;
            renderControlsBar(); // 更新按钮状态

            // 如果后端已经设置了新的当前歌曲/视频，播放它（音乐与视频统一处理）
            if (msg.currentMusic && msg.isPlaying) {
              playMv(msg.currentMusic);
              if (msg.playPosition !== undefined) {
                setTimeout(() => {
                  const v = document.getElementById('mvVideoPlayer');
                  if (v) {
                    v.currentTime = msg.playPosition;
                  }
                }, 500);
              }
            } else {
              showMvEmptyState();
            }
          }
        }
      }
      break;

    case 'music_play':
      musicQueue = msg.queue || [];
      renderMusicQueue();

      if (msg.currentMusic) {
        const video = document.getElementById('mvVideoPlayer');

        // 如果是同一首歌，只需要继续播放并设置位置
        if (currentMvHash === msg.currentMusic.hash && video && video.src) {
          currentMvRequesterId = msg.currentMusic.requesterId || null;
          video.play().then(() => {
            if (msg.playPosition !== undefined && msg.playPosition > 0) {
              video.currentTime = msg.playPosition;
            }
          }).catch(e => {
          });
        } else {
          // 新歌曲/视频，需要重新加载（音乐与视频统一通过 URL 播放）
          playMv(msg.currentMusic);
          if (msg.playPosition !== undefined && msg.playPosition > 0) {
            setTimeout(() => {
              const v = document.getElementById('mvVideoPlayer');
              if (v) {
                v.currentTime = msg.playPosition;
              }
            }, 1000); // 增加延迟确保视频加载完成
          }
        }
      }
      startMvProgressSync();
      updateMvProgressPermission();
      updateMvPlayIcon(true);
      window.isMusicPlaying = true;
      renderControlsBar(); // 更新按钮显示状态
      break;

    case 'music_pause':
      {
        const pauseVideo = document.getElementById('mvVideoPlayer');
        if (pauseVideo) {
          pauseVideo.pause();
          if (msg.position !== undefined) {
            pauseVideo.currentTime = msg.position;
          }
        }
        stopMvProgressSync(); // 停止进度条同步
        updateMvProgressPermission();
        updateMvPlayIcon(false);
        window.isMusicPlaying = false;
        renderControlsBar(); // 更新按钮显示状态
      }
      break;

    case 'music_seek':
      {
        const seekVideo = document.getElementById('mvVideoPlayer');
        if (seekVideo && msg.position !== undefined) {
          seekVideo.currentTime = msg.position;
          updateMvProgress();
        }
      }
      break;

    case 'music_position':
      {
        const posVideo = document.getElementById('mvVideoPlayer');
        if (posVideo && msg.position !== undefined) {
          const diff = Math.abs(posVideo.currentTime - msg.position);
          if (diff > 1) {
            posVideo.currentTime = msg.position;
          }
        }
      }
      break;

    case 'music_next':
      musicQueue = msg.queue || [];
      renderMusicQueue();
      if (msg.currentMusic) {
        // 音乐与视频统一：都通过 URL 播放
        playMv(msg.currentMusic);
        // 新歌曲从头开始播放
        if (msg.playPosition !== undefined) {
          setTimeout(() => {
            const video = document.getElementById('mvVideoPlayer');
            if (video) {
              video.currentTime = msg.playPosition;
            }
          }, 500);
        }
      } else {
        // 队列已清空：恢复空状态
        showMvEmptyState();
        // 服务端队列空了，若本地仍有视频/音乐，继续播放本地队列（仅本机）
        if (localVideoQueue.length > 0 && !isLocalVideoMode && !isLocalMusicMode) {
          playLocalVideo(localVideoQueue[0]);
        } else if (localMusicQueue.length > 0 && !isLocalMusicMode) {
          playLocalMusic(localMusicQueue[0]);
        }
      }
      break;
  }
}

// ========== 切换点歌弹窗（现统一由「娱乐中心」承载） ==========
function toggleMusicOrderModal() {
  if (typeof toggleEntertainCenter === 'function') {
    toggleEntertainCenter();
    return;
  }
  // 兜底：娱乐中心脚本未加载时保持原弹窗行为
  const modal = document.getElementById('musicOrderModal');
  isMusicModalOpen = !isMusicModalOpen;
  if (isMusicModalOpen) {
    if (modal) modal.classList.add('active');
    renderMusicQueue();
  } else {
    stopPreview();
    if (modal) modal.classList.remove('active');
  }
}

// ========== MV搜索 ==========
async function doMvSearch() {
  const keyword = document.getElementById('mvSearchInput').value.trim();
  if (!keyword) return;

  // 停止正在进行的预览
  stopPreview();

  const loading = document.getElementById('mvSearchLoading');
  const results = document.getElementById('mvSearchResults');

  loading.style.display = 'block';
  results.innerHTML = '';

  try {
    const response = await fetch(`https://zilingwj.github.io/kg/api/search?s=${encodeURIComponent(keyword)}`);
    const data = await response.json();

    if (data.success && data.data) {
      renderMvSearchResults(data.data);
    } else {
      results.innerHTML = '<div class="queue-empty">搜索失败，请稍后重试</div>';
    }
  } catch (error) {
    console.error('MV搜索失败:', error);
    results.innerHTML = '<div class="queue-empty">搜索失败，请检查网络连接</div>';
  } finally {
    loading.style.display = 'none';
  }
}

// ========== 渲染搜索结果 ==========
function renderMvSearchResults(data) {
  const results = [];
  const seen = new Set();
  let noMvCount = 0;

  data.forEach(item => {
    const hasMv = item.hasMvhash !== false && String(item.mvhash || '').trim().length > 0;
    if (!hasMv) { noMvCount++; return; } // 无MV的直接过滤

    const hash = String(item.mvhash).trim();
    const key = `${item.singername || ''}-${item.songname || ''}-${hash}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({
        hash: hash,
        song: item.songname || '未知歌曲',
        singer: item.singername || '未知歌手',
        album: item.album_name || '',
        duration: item.duration || 0
      });
    }
  });

  const container = document.getElementById('mvSearchResults');

  if (results.length === 0) {
    container.innerHTML = '<div class="queue-empty">未找到可用的MV' + (noMvCount > 0 ? '（已过滤 ' + noMvCount + ' 首无MV歌曲）' : '') + '</div>';
    return;
  }

  container.innerHTML = results.map(function(r) {
    var id = 'preview-' + r.hash.substring(0, 8);
    var durStr = r.duration ? ' &middot; ' + formatDuration(r.duration) : '';
    var albumStr = r.album ? ' &middot; 《' + escapeHtml(r.album) + '》' : '';
    return '<div class="search-result-item" data-hash="' + r.hash + '">' +
      '<div class="search-result-icon">&#9835;</div>' +
      '<div class="search-result-info">' +
        '<div class="search-result-title">' + escapeHtml(r.song) + '</div>' +
        '<div class="search-result-meta">&#127908; ' + escapeHtml(r.singer) + albumStr + durStr + '</div>' +
      '</div>' +
      '<div class="search-result-actions">' +
        '<span class="mv-badge">MV</span>' +
        '<button class="btn-preview" onclick="previewMv(\'' + r.hash + '\', \'' + escapeHtml(r.song) + '\', \'' + escapeHtml(r.singer) + '\')">预览</button>' +
        '<button class="btn-order" onclick="orderMv(\'' + r.hash + '\', \'' + escapeHtml(r.song) + '\', \'' + escapeHtml(r.singer) + '\')">视频点歌</button>' +
      '</div>' +
      '<div class="preview-container" id="' + id + '" style="display:none;"></div>' +
    '</div>';
  }).join('') + (noMvCount > 0 ? '<div style="font-size:11px;color:rgba(255,255,255,0.3);padding:4px 0;text-align:center;">已自动过滤 ' + noMvCount + ' 首无MV的歌曲</div>' : '');
}

// ========== 预览MV ==========
async function previewMv(hash, song, singer) {
  // 停止上一个预览
  if (currentPreviewHash && currentPreviewHash !== hash) {
    stopPreview();
  }

  // 如果点击的是正在预览的歌曲，则停止
  if (currentPreviewHash === hash) {
    stopPreview();
    return;
  }

  currentPreviewHash = hash;
  currentPreviewData = { hash: hash, song: song, singer: singer };

  // 暂停语音识别（如果MV正在播放则已经暂停过了，不需要重复）
  if (window.Subtitle && Subtitle.enabled && !Subtitle.paused && !window.isMusicPlaying) {
    Subtitle.pause('预览播放');
  }

  // 找到对应的预览容器
  var shortId = 'preview-' + hash.substring(0, 8);
  var container = document.getElementById(shortId);
  if (!container) {
    console.error('[预览] 找不到容器:', shortId);
    return;
  }

  // 高亮当前卡片
  var allItems = document.querySelectorAll('.search-result-item');
  allItems.forEach(function(el) { el.classList.remove('previewing'); });
  var currentItem = container.closest('.search-result-item');
  if (currentItem) currentItem.classList.add('previewing');

  container.style.display = 'block';
  container.innerHTML = '<div class="preview-loading"><span class="loading-spin"></span> 获取预览地址...</div>';

  try {
    var videoUrl = null;

    // 调用已有API获取MV地址
    var apiUrl = 'https://zilingwj.github.io/kg/api/mv-url?hash=' + hash;
    var response = await fetch(apiUrl);
    var data = await response.json();

    if (data.url) {
      videoUrl = data.url;
    } else {
      // 备用解析
      var hashUpper = hash.toUpperCase();
      var key = md5(hashUpper + 'kugoumvcloud');
      var fallbackUrl = 'https://trackermv.kugou.com/interface/index/cmd=100&hash=' + hashUpper + '&key=' + key + '&pid=6&ext=mp4&ismp3=0';

      try {
        var resp = await fetch(fallbackUrl);
        var html = await resp.text();
        var urlMatch = html.match(/["']url["']\s*[=:]\s*["']([^"']+\.mp4[^"']*)["']/i);
        if (urlMatch) {
          videoUrl = decodeURIComponent(urlMatch[1]);
          videoUrl = videoUrl.replace(/\\\//g, '/');
          videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');
        }
      } catch (e) {
        console.error('[预览] 备用解析失败:', e);
      }
    }

    if (!videoUrl) {
      container.innerHTML = '<div class="preview-error">&#9888; 无法获取预览地址，请直接点歌</div>';
      return;
    }

    // 清理URL
    videoUrl = videoUrl.replace(/\\\//g, '/');
    videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');

    // 渲染预览播放器
    container.innerHTML =
      '<div class="preview-video-wrapper">' +
        '<video class="preview-video"></video>' +
        '<button class="preview-volume-toggle" onclick="togglePreviewVolume(this)" title="声音">&#128263;</button>' +
      '</div>' +
      '<div class="preview-info">' +
        '<span class="preview-time" id="previewTime-' + shortId + '">0:00 / 0:15</span>' +
        '<div class="preview-bar"><div class="preview-bar-fill" id="previewBar-' + shortId + '"></div></div>' +
      '</div>' +
      '<div class="preview-actions">' +
        '<button class="btn-confirm-order" onclick="confirmOrderFromPreview()">&#10003; 确认视频点歌</button>' +
        '<button class="btn-stop-preview" onclick="stopPreview()">&#10005; 停止</button>' +
      '</div>';

    previewVideoEl = container.querySelector('.preview-video');
    previewVideoEl.src = videoUrl;
    previewVideoEl.muted = false; // 默认有声音，用户点击按钮属于用户交互

    // 播放（尝试带声音，若被浏览器阻止则自动降级为静音）
    playPreviewWithFallback(container);

  } catch (error) {
    console.error('[预览] 获取地址失败:', error);
    container.innerHTML = '<div class="preview-error">&#9888; 获取预览地址失败</div>';
  }
}

// ========== 预览播放（带声音降级） ==========
function playPreviewWithFallback(container) {
  if (!previewVideoEl) return;

  var shortId = container.id;

  previewVideoEl.play().then(function() {
    updatePreviewVolumeIcon(previewVideoEl.muted);
    attachPreviewListeners(container, shortId);
  }).catch(function(err) {
    previewVideoEl.muted = true;
    previewVideoEl.play().then(function() {
      updatePreviewVolumeIcon(true);
      attachPreviewListeners(container, shortId);
    }).catch(function(err2) {
      console.error('[预览] 静音播放也失败:', err2);
      container.innerHTML = '<div class="preview-error">&#9888; 自动播放被阻止，请直接点歌</div>';
    });
  });
}

// ========== 附加预览监听事件 ==========
function attachPreviewListeners(container, shortId) {
  if (!previewVideoEl) return;

  previewVideoEl.addEventListener('timeupdate', function() {
    var elapsed = previewVideoEl.currentTime;
    var pct = Math.min(100, (elapsed / PREVIEW_DURATION) * 100);
    var barEl = document.getElementById('previewBar-' + shortId);
    var timeEl = document.getElementById('previewTime-' + shortId);
    if (barEl) barEl.style.width = pct + '%';
    if (timeEl) timeEl.textContent = formatTime(elapsed) + ' / 0:' + PREVIEW_DURATION.toString().padStart(2, '0');

    if (elapsed >= PREVIEW_DURATION) {
      previewVideoEl.pause();
      stopPreviewTimer();
      var timeEl2 = document.getElementById('previewTime-' + shortId);
      if (timeEl2) timeEl2.textContent = '预览结束';
    }
  });

  previewTimer = setTimeout(function() {
    if (previewVideoEl && !previewVideoEl.paused) {
      previewVideoEl.pause();
      stopPreviewTimer();
    }
  }, (PREVIEW_DURATION + 2) * 1000);
}

// ========== 切换预览声音 ==========
function togglePreviewVolume(btn) {
  if (!previewVideoEl) return;
  previewVideoEl.muted = !previewVideoEl.muted;
  updatePreviewVolumeIcon(previewVideoEl.muted);
}

function updatePreviewVolumeIcon(muted) {
  var btn = document.querySelector('.preview-volume-toggle');
  if (!btn) return;
  btn.innerHTML = muted ? '&#128263;' : '&#128266;';
  btn.title = muted ? '已静音，点击开启声音' : '已开启声音，点击静音';
}

// ========== 停止预览 ==========
function stopPreview() {
  stopPreviewTimer();

  if (previewVideoEl) {
    previewVideoEl.pause();
    previewVideoEl.removeAttribute('src');
    previewVideoEl.load();
    previewVideoEl = null;
  }

  // 清理预览容器
  if (currentPreviewHash) {
    var shortId = 'preview-' + currentPreviewHash.substring(0, 8);
    var container = document.getElementById(shortId);
    if (container) {
      container.style.display = 'none';
      container.innerHTML = '';
    }
    var item = document.querySelector('.search-result-item[data-hash="' + currentPreviewHash + '"]');
    if (item) item.classList.remove('previewing');
  }

  currentPreviewHash = null;
  currentPreviewData = null;

  // 恢复语音识别（仅当MV未在播放时，MV播放时会自己管理）
  if (window.Subtitle && Subtitle.enabled && Subtitle.paused && !window.isMusicPlaying) {
    Subtitle.resume('预览停止');
  }
}

// ========== 停止预览定时器 ==========
function stopPreviewTimer() {
  if (previewTimer) {
    clearTimeout(previewTimer);
    previewTimer = null;
  }
}

// ========== 预览后确认点歌 ==========
function confirmOrderFromPreview() {
  if (!currentPreviewData) return;
  var data = currentPreviewData;
  stopPreview(); // 先停止预览
  orderMv(data.hash, data.song, data.singer);
}

// ========== 点歌 ==========
async function orderMv(hash, song, singer) {
  // 被禁止点歌时直接拦截
  if (window.roomInfo && window.roomInfo.noMusic) {
    showWarning('点歌已禁用', '你已被禁止点歌', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('你已被禁止点歌');
    return;
  }

  // 互斥规则：本地视频/本地音乐与歌曲点播二选一。已有本地视频或本地音乐时不允许点歌
  if (typeof localVideoQueue !== 'undefined' && localVideoQueue.length > 0) {
    showWarning('已有本地视频', '当前正在播放/排队本地视频，请先停止本地视频后再点歌', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('有本地视频时不能点歌');
    return;
  }
  if (typeof localMusicQueue !== 'undefined' && localMusicQueue.length > 0) {
    showWarning('已有本地音乐', '当前正在播放/排队本地音乐，请先停止本地音乐后再点歌', 3000, 'warning');
    if (window.TTS && window.TTS.play) TTS.play('有本地音乐时不能点歌');
    return;
  }

  if (musicQueue.find(item => item.hash === hash)) {
    showWarning('已在队列中', '这首歌已经在点歌队列里了');
    return;
  }

  const ok = await FeaturePricing.requestFeature('music_order', '视频点歌');
  if (!ok) return;

  // 停止预览
  stopPreview();

  // 先关闭弹窗，避免阻塞消息处理
  toggleMusicOrderModal();

  showWarning('正在获取视频地址...', '请稍候', 3000, 'info');

  try {
    const apiUrl = `https://zilingwj.github.io/kg/api/mv-url?hash=${hash}`;
    const response = await fetch(apiUrl);
    const data = await response.json();

    let videoUrl = null;

    if (data.url) {
      videoUrl = data.url;
    } else {
      const hashUpper = hash.toUpperCase();
      const key = md5(hashUpper + 'kugoumvcloud');
      const fallbackUrl = `https://trackermv.kugou.com/interface/index/cmd=100&hash=${hashUpper}&key=${key}&pid=6&ext=mp4&ismp3=0`;

      try {
        const resp = await fetch(fallbackUrl);
        const html = await resp.text();
        const urlMatch = html.match(/["']url["']\s*[=:]\s*["']([^"']+\.mp4[^"']*)["']/i);
        if (urlMatch) {
          videoUrl = decodeURIComponent(urlMatch[1]);
          videoUrl = videoUrl.replace(/\\\//g, '/');
          videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');
        }
      } catch (e) {
        console.error('[点歌] 备用解析失败:', e);
      }
    }

    appendChat('', `🎬 视频点歌: ${song} - ${singer}`, false, true);

    if (!videoUrl) {
      appendChat('', `⚠️ 暂未获取到视频地址，播放时将尝试获取`, false, true);
    }

    send({
      type: 'music_order',
      hash: hash,
      song: song,
      singer: singer,
      videoUrl: videoUrl
    });

    showWarning('视频点歌成功', `${song} - ${singer}`, 3000, 'success');
  } catch (error) {
    console.error('[点歌] 获取视频地址失败:', error);
    appendChat('', `🎬 视频点歌: ${song} - ${singer}`, false, true);
    appendChat('', `🔑 Hash: ${hash}`, false, true);
    appendChat('', `❌ 获取视频地址失败: ${error.message}`, false, true);
    send({
      type: 'music_order',
      hash: hash,
      song: song,
      singer: singer,
      videoUrl: null
    });
    showWarning('视频点歌成功', `${song} - ${singer}\n视频地址将在播放时获取`, 5000, 'warning');
  }
}

// ========== 格式化时长 ==========
function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ========== 渲染队列 ==========
function renderMusicQueue(listId, countId) {
  const container = document.getElementById(listId || 'musicQueueList');
  const countEl = document.getElementById(countId || 'queueCount');
  if (!container || !countEl) return;

  const totalCount = musicQueue.length + localVideoQueue.length + localMusicQueue.length;
  countEl.textContent = totalCount;

  if (totalCount === 0) {
    container.innerHTML = '<div class="queue-empty">暂无已点歌曲</div>';
    return;
  }

  let html = '';

  // 服务端点歌队列（点歌/MV，全员可见、同步播放）
  musicQueue.forEach((item, index) => {
    const isPlaying = index === 0;
    const isVideo = item.type === 'video';
    const isRequester = item.requesterId === myId;
    const requesterLeft = window.disconnectedPeers && window.disconnectedPeers.has(item.requesterId);
    const canRemove = isRequester || requesterLeft;
    const removeTitle = isRequester ? '取消' : (requesterLeft ? '用户已离开，可代为删除' : '');
    const title = isVideo ? (item.fileName || '未命名视频') : item.song;
    const icon = isVideo ? '🎬' : '🎵';
    const status = isPlaying
      ? (isVideo ? '🎬 正在播放视频' : '🎵 正在播放')
      : ('👤 ' + escapeHtml(item.requesterName || ''));
    html += `
      <div class="queue-item ${isPlaying ? 'playing' : ''} ${isVideo ? 'video-item' : ''}">
        <div class="queue-item-info">
          <div class="queue-item-title">${icon} ${escapeHtml(title)}</div>
          <div class="queue-item-requester">${status}</div>
        </div>
        ${canRemove ? `
          <div class="queue-item-actions">
            <button class="btn-remove" onclick="removeFromQueue(${index})" title="${removeTitle}">×</button>
          </div>
        ` : ''}
      </div>
    `;
  });

  // 本地视频队列（仅本人可见，文件不离开本机，不上传）
  localVideoQueue.forEach((item, index) => {
    const isPlaying = isLocalVideoMode && index === 0;
    const title = item.fileName || '未命名视频';
    const status = isPlaying ? '🎬 正在播放（本地）' : ('👤 ' + escapeHtml(item.requesterName || nickname));
    html += `
      <div class="queue-item ${isPlaying ? 'playing' : ''} video-item">
        <div class="queue-item-info">
          <div class="queue-item-title">🎬 ${escapeHtml(title)}</div>
          <div class="queue-item-requester">${status}</div>
        </div>
        <div class="queue-item-actions">
          <button class="btn-remove" onclick="removeLocalVideo(${index})" title="移除">×</button>
        </div>
      </div>
    `;
  });

  // 本地音乐队列（仅本人可听，文件不离开本机，不上传）
  localMusicQueue.forEach((item, index) => {
    const isPlaying = isLocalMusicMode && index === 0;
    const title = item.fileName || '未命名音乐';
    const status = isPlaying ? '🎵 正在播放（本地）' : ('👤 ' + escapeHtml(item.requesterName || nickname));
    html += `
      <div class="queue-item ${isPlaying ? 'playing' : ''} music-item">
        <div class="queue-item-info">
          <div class="queue-item-title">🎵 ${escapeHtml(title)}</div>
          <div class="queue-item-requester">${status}</div>
        </div>
        <div class="queue-item-actions">
          <button class="btn-remove" onclick="removeLocalMusic(${index})" title="移除">×</button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

// ========== 从队列移除 ==========
function removeFromQueue(index) {
  const idx = parseInt(index, 10);
  if (isNaN(idx) || idx < 0 || idx >= musicQueue.length) {
    console.error('[removeFromQueue] 无效索引:', index);
    return;
  }
  const item = musicQueue[idx];
  if (!item) {
    console.error('[removeFromQueue] 找不到歌曲:', idx);
    return;
  }

  send({
    type: 'music_remove',
    index: idx
  });
}

// ========== 播放下一首 ==========
function playNextMv() {
  if (musicQueue.length === 0) {
    currentMvHash = null;
    showMvEmptyState();
    return;
  }

  send({
    type: 'music_next'
  });
}

function startPositionSync() {
  if (isLocalVideoMode || isLocalMusicMode) return; // 本地视频/本地音乐均不上传播放进度
  if (positionSyncInterval) {
    clearInterval(positionSyncInterval);
  }
  positionSyncInterval = setInterval(() => {
    const video = document.getElementById('mvVideoPlayer');
    if (video && !video.paused && video.currentTime > 0) {
      const now = Date.now();
      if (now - lastSyncTime > 3000) {
        send({
          type: 'music_position',
          position: video.currentTime
        });
        lastSyncTime = now;
      }
    }
  }, 1000);
}

function stopPositionSync() {
  if (positionSyncInterval) {
    clearInterval(positionSyncInterval);
    positionSyncInterval = null;
  }
}

// ========== 播放MV / 本地视频（统一通过 URL 播放） ==========
async function playMv(item) {
  isLocalVideoMode = false; // 进入服务器点歌/MV 流程，退出本地模式
  isLocalMusicMode = false; // 退出本地音乐模式
  if (typeof hideRemoteLocalVideo === 'function') hideRemoteLocalVideo(); // 收回「观看他人本地视频」窗口
  if (typeof hideRemoteLocalMusic === 'function') hideRemoteLocalMusic(); // 收回「收听他人本地音乐」窗口
  if (typeof hideMusicPlayer === 'function') hideMusicPlayer(); // 收起音乐播放器面板
  if (!item) return;
  const isVideoItem = item.type === 'video';
  const itemTitle = isVideoItem ? (item.fileName || '未命名视频') : `${item.song} - ${item.singer}`;

  currentMvHash = item.hash || null;
  currentMvRequesterId = item.requesterId || null; // 记录发起者ID
  startPositionSync();

  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');
  const info = document.getElementById('mvInfo');

  if (!video) {
    appendChat('', `❌ 找不到视频播放器元素`, false, true);
    console.error('[playMv] 错误: 找不到视频播放器元素 mvVideoPlayer');
    return;
  }

  if (emptyState) emptyState.style.display = 'none';

  try {
    let videoUrl = null;

    // 优先使用已获取的视频地址（本地视频点播必带 videoUrl；点歌可能预先解析过）
    if (item.videoUrl) {
      videoUrl = item.videoUrl;
    } else if (isVideoItem || !item.hash || String(item.hash).indexOf('vid_') === 0) {
      // 视频项没有酷狗 hash，无地址时无法播放
      throw new Error('视频地址缺失，无法播放');
    } else {
      // 使用后端API获取MV地址
      const apiUrl = `https://zilingwj.github.io/kg/api/mv-url?hash=${item.hash}`;

      appendChat('', `🔄 请求API: ${apiUrl}`, false, true);

      const response = await fetch(apiUrl);
      const data = await response.json();

      appendChat('', `📥 响应: ${JSON.stringify(data)}`, false, true);

      if (data.url) {
        videoUrl = data.url;
        appendChat('', `✅ 获取成功: ${videoUrl}`, false, true);
      } else {
        appendChat('', `❌ 获取失败: ${data.message || '未知错误'}`, false, true);
      }

      // 如果后端API失败，尝试直接解析
      if (!videoUrl) {
        const hashUpper = item.hash.toUpperCase();
        const key = md5(hashUpper + 'kugoumvcloud');

        const fallbackUrls = [
          `https://trackermv.kugou.com/interface/index/cmd=100&hash=${hashUpper}&key=${key}&pid=6&ext=mp4&ismp3=0`
        ];

        for (const url of fallbackUrls) {
          try {
            appendChat('', `🔄 尝试备用API: ${url.substring(0, 80)}...`, false, true);

            const resp = await fetch(url);
            const html = await resp.text();

            const urlMatch = html.match(/["']url["']\s*[=:]\s*["']([^"']+\.mp4[^"']*)["']/i);
            if (urlMatch) {
              videoUrl = decodeURIComponent(urlMatch[1]);
              videoUrl = videoUrl.replace(/\\\//g, '/');
              videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');
              appendChat('', `✅ 备用解析成功: ${videoUrl}`, false, true);
              break;
            }
          } catch (e) {
            appendChat('', `❌ 备用API失败: ${e.message}`, false, true);
          }
        }
      }

      // 如果以上都失败，使用备用地址
      if (!videoUrl) {
        videoUrl = `https://fs.kugou.com/202405261458/${item.hash}.mp4`;
        appendChat('', `🔧 使用备用地址: ${videoUrl}`, false, true);
      }
    }


    if (videoUrl) {
        videoUrl = videoUrl.replace(/\\\//g, '/');
        videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');

        if (video) {
          video.src = videoUrl;
          video.style.display = 'block';
          video.controls = false; // 禁用原生控制条
          
          // 禁用视频点击播放（只有点歌者可以通过进度条控制）
          video.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
          };

          video.play().then(() => {
            window.isMusicPlaying = true;
            renderControlsBar(); // 更新按钮显示状态
            updateMvProgress();
            startMvProgressSync(); // 开始进度条同步
            // 暂停语音识别，防止MV音频被麦克风拾取后产生乱码字幕
            if (window.Subtitle && Subtitle.enabled && !Subtitle.paused) {
              Subtitle.pause('MV播放');
            }
          }).catch(e => {
            // 不允许手动点击播放，只能通过点歌者控制
          });
      }
      if (controls) controls.style.display = 'flex';
      if (info) info.textContent = itemTitle;

      // 显示统一进度条（音乐与视频共用），更新权限与播放图标
      const progressWrap = document.getElementById('videoProgressWrap');
      if (progressWrap) progressWrap.style.display = 'flex';
      updateMvPlayIcon(true);
      updateMvProgressPermission();

      renderMusicQueue();
      appendChat('', `${isVideoItem ? '🎬' : '🎵'} 正在播放：${itemTitle}`, false, true);

      if (video) {
        video.onended = () => {
          window.isMusicPlaying = false;
          renderControlsBar();
          // 恢复语音识别
          if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
            Subtitle.resume('MV播放结束');
          }
          appendChat('', `🏁 MV播放结束，播放下一首`, false, true);
          if (!isLocalVideoMode) send({ type: 'music_next' });
        };
        video.onerror = (e) => {
          console.error('视频播放错误:', e);
          window.isMusicPlaying = false;
          renderControlsBar();
          // 恢复语音识别
          if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
            Subtitle.resume('MV播放错误');
          }
          appendChat('', `❌ 视频加载失败`, false, true);
          
          // 检查队列是否还有歌曲
          if (musicQueue.length > 0) {
            // 有下一首，自动切换
            if (!isLocalVideoMode) send({ type: 'music_next' });
          } else {
            // 没有下一首，显示空状态
            currentMvHash = null;
            currentMvRequesterId = null;
            showMvEmptyState();
          }
        };
      }
    } else {
      throw new Error('无法获取MV播放地址');
    }
  } catch (error) {
    console.error('获取MV地址失败:', error);
    appendChat('', `❌ 获取失败: ${error.message}`, false, true);
    showWarning('获取失败', '无法获取MV播放地址，请尝试其他歌曲', 5000, 'warning');
    musicQueue.shift();
    renderMusicQueue();
    playNextMv();
  }
}

// ========== 本地视频点播（不上传，仅本机播放，操作逻辑同点歌） ==========
// 与普通点歌的区别：视频文件用 URL.createObjectURL 在本地生成地址，
// 不调用上传接口、不向服务器发送 video_order，因此只有点播者本机能看到/听到；
// 同时通过 WebRTC P2P 把画面推给房间内其他人（文件不离开本机）。
async function playLocalVideo(item) {
  if (!item || !item.videoUrl) return;
  if (typeof hideRemoteLocalVideo === 'function') hideRemoteLocalVideo(); // 先收回「观看他人」窗口
  if (typeof hideRemoteLocalMusic === 'function') hideRemoteLocalMusic(); // 先收回「收听他人本地音乐」窗口
  if (typeof hideMusicPlayer === 'function') hideMusicPlayer(); // 收起音乐播放器面板
  isLocalVideoMode = true; // 进入本地模式，后续 play/pause/seek 不再向服务器同步

  const itemTitle = item.fileName || '未命名视频';

  currentMvHash = item.hash || null;
  currentMvRequesterId = item.requesterId || myId; // 本地视频：点播者本人即控制者

  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');
  const info = document.getElementById('mvInfo');

  if (!video) {
    console.error('[playLocalVideo] 找不到视频播放器元素');
    return;
  }
  if (emptyState) emptyState.style.display = 'none';

  // ★ 换片时先停掉上一条的 P2P 推流：部分浏览器在 src 切换后旧捕获流会失效（他人黑屏/消失），
  //   下面新内容加载完成后会重新抓流并重新向所有人发 offer。
  if (typeof stopLocalVideoSharing === 'function') stopLocalVideoSharing();

  try {
    let videoUrl = item.videoUrl;
    videoUrl = videoUrl.replace(/\\\//g, '/');
    videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');

    // ★ 切换片源必须先停掉上一个并强制重新加载，否则会继承上一个的播放进度/缓冲
    video.pause();
    video.src = videoUrl;
    video.load();
    video.addEventListener('loadedmetadata', function _resetStart() {
      try { if (video.currentTime > 0.05) video.currentTime = 0; } catch (err) {}
    }, { once: true });

    // 立刻清空进度条 UI，避免残留上一个的时间显示
    const pb0 = document.getElementById('mvProgressBar');
    const pt0 = document.getElementById('mvProgressTime');
    if (pb0) pb0.style.width = '0%';
    if (pt0) pt0.textContent = '0:00 / 0:00';

    video.style.display = 'block';
    video.controls = false; // 禁用原生控制条
    video.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };

    video.play().then(() => {
      window.isMusicPlaying = true;
      renderControlsBar();
      updateMvProgress();
      startMvProgressSync(); // 仅本地刷新进度条，不向服务器同步
      if (window.Subtitle && Subtitle.enabled && !Subtitle.paused) {
        Subtitle.pause('本地视频播放');
      }

      // ★ 关键：必须在 play() resolve 之后才推流（与本地音乐同理）。
      //   过早调用 captureStream 会抓到「没有画面」的流，导致他人完全看不到。
      //   startLocalVideoSharing 内部还会再等 readyState>=2，双保险。
      if (typeof startLocalVideoSharing === 'function') startLocalVideoSharing();
    }).catch(e => {
      // 自动播放被拦截时，等待用户手动点击播放按钮（权限已是本人）
    });

    if (controls) controls.style.display = 'flex';
    if (info) info.textContent = '🎬 ' + itemTitle;

    const progressWrap = document.getElementById('videoProgressWrap');
    if (progressWrap) progressWrap.style.display = 'flex';
    updateMvPlayIcon(true);
    updateMvProgressPermission();

    renderMusicQueue();
    appendChat('', `🎬 正在播放本地视频：${itemTitle}`, false, true);

    video.onended = () => {
      window.isMusicPlaying = false;
      renderControlsBar();
      if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
        Subtitle.resume('本地视频播放结束');
      }
      playNextLocalVideo();
    };
    video.onerror = () => {
      console.error('[playLocalVideo] 视频加载失败');
      window.isMusicPlaying = false;
      renderControlsBar();
      if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
        Subtitle.resume('本地视频播放错误');
      }
      appendChat('', `❌ 本地视频加载失败`, false, true);
      playNextLocalVideo();
    };
  } catch (error) {
    console.error('[playLocalVideo] 播放失败:', error);
    showWarning('播放失败', '无法播放该本地视频', 4000, 'warning');
    isLocalVideoMode = false;
  }
}

// 播放本地队列中的下一首（不向服务器发送 music_next）
function playNextLocalVideo() {
  if (!isLocalVideoMode) return;
  if (localVideoQueue.length === 0) {
    showMvEmptyState();
    return;
  }
  // 当前播放的是 localVideoQueue[0]，结束后出队
  const finished = localVideoQueue.shift();
  if (finished && finished.videoUrl && finished.videoUrl.indexOf('blob:') === 0) {
    URL.revokeObjectURL(finished.videoUrl); // 释放已播放完的本地地址
  }
  renderMusicQueue();
  if (localVideoQueue.length > 0) {
    playLocalVideo(localVideoQueue[0]);
  } else {
    showMvEmptyState();
  }
}

// 从本地视频队列移除（本人随时可删）
function removeLocalVideo(index) {
  const idx = parseInt(index, 10);
  if (isNaN(idx) || idx < 0 || idx >= localVideoQueue.length) return;

  const item = localVideoQueue[idx];
  const wasPlaying = isLocalVideoMode && idx === 0;

  if (item && item.videoUrl && item.videoUrl.indexOf('blob:') === 0) {
    URL.revokeObjectURL(item.videoUrl);
  }
  localVideoQueue.splice(idx, 1);
  renderMusicQueue();

  if (wasPlaying) {
    const video = document.getElementById('mvVideoPlayer');
    if (video) video.pause();
    if (localVideoQueue.length > 0) {
      playLocalVideo(localVideoQueue[0]);
    } else {
      showMvEmptyState();
    }
  }
}

// ========== 本地音乐点播（不上传，仅本机播放，逻辑同本地视频，仅本人可听，不 P2P 推流） ==========
// 与本地视频的区别：本地音乐仅本机播放，不通过 WebRTC 推流给他人（用户仅要求本地音乐 + 扣费）。
async function playLocalMusic(item) {
  if (!item || !item.videoUrl) return;
  if (typeof hideRemoteLocalVideo === 'function') hideRemoteLocalVideo(); // 先收回「观看他人」窗口
  isLocalMusicMode = true; // 进入本地音乐模式，后续 play/pause/seek 不再向服务器同步

  const itemTitle = item.fileName || '未命名音乐';

  currentMvHash = item.hash || null;
  currentMvRequesterId = item.requesterId || myId; // 本地音乐：点播者本人即控制者

  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');
  const info = document.getElementById('mvInfo');

  if (!video) {
    console.error('[playLocalMusic] 找不到视频播放器元素');
    return;
  }
  if (emptyState) emptyState.style.display = 'none';

  try {
    let videoUrl = item.videoUrl;
    videoUrl = videoUrl.replace(/\\\//g, '/');
    videoUrl = videoUrl.replace(/([^:]\/)\/+/g, '$1');

    // ★ 切换音源必须先停掉上一首并强制重新加载，否则会继承上一首的播放进度/缓冲
    video.pause();
    video.src = videoUrl;
    video.load();
    // 元数据就绪后再次归零，双保险（load() 之前设 currentTime 可能被忽略）
    video.addEventListener('loadedmetadata', function _resetStart() {
      try { if (video.currentTime > 0.05) video.currentTime = 0; } catch (err) {}
    }, { once: true });

    // 立刻清空进度条 UI，避免残留上一首的时间显示
    const pb0 = document.getElementById('mvProgressBar');
    const pt0 = document.getElementById('mvProgressTime');
    if (pb0) pb0.style.width = '0%';
    if (pt0) pt0.textContent = '0:00 / 0:00';

    video.style.display = 'block';
    video.controls = false; // 禁用原生控制条
    video.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };

    video.play().then(() => {
      window.isMusicPlaying = true;
      renderControlsBar();
      updateMvProgress();
      startMvProgressSync(); // 仅本地刷新进度条，不向服务器同步
      if (window.Subtitle && Subtitle.enabled && !Subtitle.paused) {
        Subtitle.pause('本地音乐播放');
      }

      // ★ 关键：必须在 play() resolve 之后才推流（此时音频真正开始渲染，captureStream 才能抓到有效音轨）
      // 同时才展示音乐面板（面板会隐藏 video 元素，但此时捕获已完成、流已在推送）
      if (typeof startLocalMusicSharing === 'function') startLocalMusicSharing();
      if (typeof showMusicPlayer === 'function') showMusicPlayer(item);
    }).catch(e => {
      // 自动播放被拦截时，等待用户手动点击播放按钮（权限已是本人）
      // 推流和面板在用户手动点播放后由 toggleMvPlay 触发
    });

    if (controls) controls.style.display = 'flex';
    if (info) info.textContent = '🎵 ' + itemTitle;

    const progressWrap = document.getElementById('videoProgressWrap');
    if (progressWrap) progressWrap.style.display = 'flex';
    updateMvPlayIcon(true);
    updateMvProgressPermission();

    renderMusicQueue();
    appendChat('', `🎵 正在播放本地音乐：${itemTitle}`, false, true);

    video.onended = () => {
      window.isMusicPlaying = false;
      renderControlsBar();
      if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
        Subtitle.resume('本地音乐播放结束');
      }
      playNextLocalMusic();
    };
    video.onerror = () => {
      console.error('[playLocalMusic] 音乐加载失败');
      window.isMusicPlaying = false;
      renderControlsBar();
      if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
        Subtitle.resume('本地音乐播放错误');
      }
      appendChat('', `❌ 本地音乐加载失败`, false, true);
      playNextLocalMusic();
    };
  } catch (error) {
    console.error('[playLocalMusic] 播放失败:', error);
    showWarning('播放失败', '无法播放该本地音乐', 4000, 'warning');
    isLocalMusicMode = false;
  }
}

// 播放本地音乐队列中的下一首（不向服务器发送 music_next）
function playNextLocalMusic() {
  if (!isLocalMusicMode) return;
  if (localMusicQueue.length === 0) {
    showMvEmptyState();
    return;
  }
  // 当前播放的是 localMusicQueue[0]，结束后出队
  const finished = localMusicQueue.shift();
  if (finished && finished.videoUrl && finished.videoUrl.indexOf('blob:') === 0) {
    URL.revokeObjectURL(finished.videoUrl); // 释放已播放完的本地地址
  }
  renderMusicQueue();
  if (localMusicQueue.length > 0) {
    playLocalMusic(localMusicQueue[0]);
  } else {
    showMvEmptyState();
  }
}

// 从本地音乐队列移除（本人随时可删）
function removeLocalMusic(index) {
  const idx = parseInt(index, 10);
  if (isNaN(idx) || idx < 0 || idx >= localMusicQueue.length) return;

  const item = localMusicQueue[idx];
  const wasPlaying = isLocalMusicMode && idx === 0;

  if (item && item.videoUrl && item.videoUrl.indexOf('blob:') === 0) {
    URL.revokeObjectURL(item.videoUrl);
  }
  localMusicQueue.splice(idx, 1);
  renderMusicQueue();

  if (wasPlaying) {
    const video = document.getElementById('mvVideoPlayer');
    if (video) video.pause();
    if (localMusicQueue.length > 0) {
      playLocalMusic(localMusicQueue[0]);
    } else {
      showMvEmptyState();
    }
  }
}

// ========== 切换MV播放/暂停 ==========
function toggleMvPlay() {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return;

  // 只有发起者才能控制播放/暂停
  if (currentMvRequesterId && currentMvRequesterId !== myId) {
    showWarning('无权限控制', '只有点歌者才能控制播放', 3000, 'warning');
    return;
  }

  if (video.paused) {
    video.play().then(() => {
      window.isMusicPlaying = true;
      updateMvPlayIcon(true);
      startMvProgressSync(); // 开始进度条同步
      updateMvProgressPermission(); // 更新权限
      // 通知其他客户端开始播放（本地视频/音乐点播不上传、不同步）
      if (!isLocalVideoMode && !isLocalMusicMode) {
        send({
          type: 'music_play',
          position: video.currentTime
        });
      }
      // 本地音乐模式：用户手动点播放后，补推流 + 展示面板（autoplay 被拦截时 play().then 才是真正开始播放的时机）
      if (isLocalMusicMode) {
        if (typeof startLocalMusicSharing === 'function') startLocalMusicSharing();
        if (typeof showMusicPlayer === 'function') showMusicPlayer(null);
      }
      // 本地视频模式：autoplay 被拦截时，用户手动点播放后补推流（与他人看到的画面同步）
      if (isLocalVideoMode) {
        if (typeof startLocalVideoSharing === 'function') startLocalVideoSharing();
      }
    }).catch(e => {
    });
  } else {
    video.pause();
    window.isMusicPlaying = false;
    updateMvPlayIcon(false);
    stopMvProgressSync(); // 停止进度条同步
    updateMvProgressPermission(); // 更新权限
    if (!isLocalVideoMode && !isLocalMusicMode) {
      send({
        type: 'music_pause',
        position: video.currentTime
      });
    }
  }
  renderControlsBar();
}

// ========== 切换MV静音 ==========
function toggleMvMute() {
  const video = document.getElementById('mvVideoPlayer');
  if (!video) return;
  
  if (mvVolume === 0) {
    mvVolume = 0.8;
  } else {
    mvVolume = 0;
  }
  updateMvVolume(mvVolume);
  renderControlsBar();
}

// ========== 更新MV音量 ==========
function updateMvVolume(volume) {
  const video = document.getElementById('mvVideoPlayer');
  if (video) {
    video.volume = volume;
  }
}

// ========== 显示MV空状态 ==========
function showMvEmptyState() {
  isLocalVideoMode = false; // 退出本地视频模式
  isLocalMusicMode = false; // 退出本地音乐模式
  // 释放房间级媒体互斥锁（本地视频/本地音乐结束时）
  if (typeof ecReleaseMediaLockIfMine === 'function') ecReleaseMediaLockIfMine();
  if (typeof stopLocalVideoSharing === 'function') stopLocalVideoSharing(); // 停止本地视频 P2P 推流
  if (typeof stopLocalMusicSharing === 'function') stopLocalMusicSharing(); // 停止本地音乐 P2P 推流
  if (typeof hideMusicPlayer === 'function') hideMusicPlayer(); // 收起音乐播放器面板
  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');
  const progressWrap = document.getElementById('videoProgressWrap');

  if (emptyState) emptyState.style.display = 'flex';
  if (video) {
    video.pause();
    video.src = '';
    video.style.display = 'none';
    // 清除事件处理器，避免错误继续触发
    video.onerror = null;
    video.onended = null;
    video.onclick = null;
  }
  if (progressWrap) progressWrap.style.display = 'none';
  if (controls) controls.style.display = 'none';

  // 清除进度条
  const progressBar = document.getElementById('mvProgressBar');
  const progressTime = document.getElementById('mvProgressTime');
  if (progressBar) progressBar.style.width = '0%';
  if (progressTime) progressTime.textContent = '0:00 / 0:00';

  // 停止进度条更新定时器
  stopMvProgressSync();

  currentMvHash = null;
  currentMvRequesterId = null;
  window.isMusicPlaying = false;
  renderControlsBar(); // 更新按钮显示状态
}

// ========== 更新进度条显示 ==========
function updateMvProgress() {
  const video = document.getElementById('mvVideoPlayer');
  const progressBar = document.getElementById('mvProgressBar');
  const progressTime = document.getElementById('mvProgressTime');

  if (!video || !progressBar) return;

  if (video.duration) {
    const percent = (video.currentTime / video.duration) * 100;
    progressBar.style.width = percent + '%';

    if (progressTime) {
      progressTime.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
    }
  }
}

// ========== 更新播放/暂停按钮图标 ==========
function updateMvPlayIcon(playing) {
  const btn = document.getElementById('mvPlayBtn');
  if (btn) btn.textContent = playing ? '⏸' : '▶';
}

// ========== 格式化时间 ==========
function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// ========== 更新进度条权限（只有点歌者可以操作） ==========
function updateMvProgressPermission() {
  const progress = document.getElementById('mvProgress');
  const progressBar = document.getElementById('mvProgressBar');

  if (!progress) return;

  // 检查是否是点歌者
  const canSeek = myId === currentMvRequesterId;

  if (canSeek) {
    progress.classList.add('can-seek');
    progress.style.cursor = 'pointer';
    
    // 移除 onclick，改用 mousedown + touchstart 支持拖动
    progress.onclick = null;
    progress.onmousedown = startMvDrag;
    progress.ontouchstart = startMvDrag;
    
    if (progressBar) {
      progressBar.style.cursor = 'pointer';
    }
  } else {
    progress.classList.remove('can-seek');
    progress.style.cursor = 'not-allowed';
    
    // 移除所有事件监听
    progress.onclick = null;
    progress.onmousedown = null;
    progress.ontouchstart = null;
    
    if (progressBar) {
      progressBar.style.cursor = 'not-allowed';
    }
  }
}

// ========== 处理进度条点击（只有点歌者可以） ==========
function handleMvProgressClick(e) {
  // 再次检查权限
  if (myId !== currentMvRequesterId) return;

  const progress = document.getElementById('mvProgress');
  const video = document.getElementById('mvVideoPlayer');

  if (!progress || !video || !video.duration) return;

  const rect = progress.getBoundingClientRect();
  const percent = (e.clientX - rect.left) / rect.width;
  const newTime = percent * video.duration;

  // 设置新的播放位置
  video.currentTime = newTime;
  updateMvProgress();

  // 通知其他用户（本地视频点播不上传、不同步）
  if (!isLocalVideoMode && !isLocalMusicMode) {
    send({
      type: 'music_seek',
      hash: currentMvHash,
      position: newTime
    });
  }
}

// ==================== 进度条拖动功能 ====================

// 开始拖动进度条
function startMvDrag(e) {
  // 只有点歌者才能拖动
  if (myId !== currentMvRequesterId) return;
  
  const progress = document.getElementById('mvProgress');
  const video = document.getElementById('mvVideoPlayer');
  
  if (!progress || !video || !video.duration) return;
  
  isMvDragging = true;
  mvDragVideo = video;
  
  // 阻止默认行为（避免选中文本）
  e.preventDefault();
  
  // 立即更新进度条位置
  updateMvProgressDrag(e);
  
  // 添加全局 mousemove 和 mouseup 监听
  document.addEventListener('mousemove', handleMvDrag);
  document.addEventListener('mouseup', endMvDrag);
  
  // 触摸事件
  document.addEventListener('touchmove', handleMvDragTouch, { passive: false });
  document.addEventListener('touchend', endMvDragTouch);
}

// 更新拖动时的进度条显示
function updateMvProgressDrag(e) {
  const progress = document.getElementById('mvProgress');
  if (!progress || !mvDragVideo || !mvDragVideo.duration) return;
  
  const rect = progress.getBoundingClientRect();
  const clientX = e.clientX || (e.touches && e.touches[0].clientX);
  if (!clientX) return;
  
  const percent = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  
  // 实时更新进度条视觉效果
  const progressBar = document.getElementById('mvProgressBar');
  if (progressBar) {
    progressBar.style.width = (percent * 100) + '%';
  }
  
  // 实时更新时间显示
  const progressTime = document.getElementById('mvProgressTime');
  if (progressTime) {
    const newTime = percent * mvDragVideo.duration;
    const currentTimeStr = formatTime(newTime);
    const durationTimeStr = formatTime(mvDragVideo.duration);
    progressTime.textContent = currentTimeStr + ' / ' + durationTimeStr;
  }
}

// 鼠标拖动中
function handleMvDrag(e) {
  if (!isMvDragging) return;
  updateMvProgressDrag(e);
}

// 触摸拖动中
function handleMvDragTouch(e) {
  if (!isMvDragging) return;
  e.preventDefault(); // 阻止页面滚动
  updateMvProgressDrag(e);
}

// 结束鼠标拖动
function endMvDrag(e) {
  if (!isMvDragging) return;
  
  const progress = document.getElementById('mvProgress');
  if (!progress || !mvDragVideo || !mvDragVideo.duration) {
    isMvDragging = false;
    mvDragVideo = null;
    return;
  }
  
  // 计算最终位置
  const rect = progress.getBoundingClientRect();
  const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const newTime = percent * mvDragVideo.duration;
  
  // 跳转到新位置
  mvDragVideo.currentTime = newTime;
  
  // 使用暂停→播放逻辑同步给其他人
  // 先暂停
  mvDragVideo.pause();
  if (!isLocalVideoMode && !isLocalMusicMode) {
    send({
      type: 'music_pause',
      position: newTime
    });
  }

  // 再播放（会触发同步）
  mvDragVideo.play().then(() => {
    if (!isLocalVideoMode && !isLocalMusicMode) {
      send({
        type: 'music_play',
        position: newTime
      });
    }
  });
  
  // 更新进度条
  updateMvProgress();
  renderControlsBar();
  
  // 清理状态
  isMvDragging = false;
  mvDragVideo = null;
  
  // 移除全局监听
  document.removeEventListener('mousemove', handleMvDrag);
  document.removeEventListener('mouseup', endMvDrag);
  document.removeEventListener('touchmove', handleMvDragTouch);
  document.removeEventListener('touchend', endMvDragTouch);
}

// 结束触摸拖动
function endMvDragTouch(e) {
  if (!isMvDragging) return;
  
  const progress = document.getElementById('mvProgress');
  if (!progress || !mvDragVideo || !mvDragVideo.duration) {
    isMvDragging = false;
    mvDragVideo = null;
    return;
  }
  
  // 从 changedTouches 获取触摸位置
  const touch = e.changedTouches[0];
  const rect = progress.getBoundingClientRect();
  const percent = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
  const newTime = percent * mvDragVideo.duration;
  
  // 跳转到新位置
  mvDragVideo.currentTime = newTime;
  
  // 使用暂停→播放逻辑同步给其他人
  // 先暂停
  mvDragVideo.pause();
  if (!isLocalVideoMode && !isLocalMusicMode) {
    send({
      type: 'music_pause',
      position: newTime
    });
  }

  // 再播放（会触发同步）
  mvDragVideo.play().then(() => {
    if (!isLocalVideoMode && !isLocalMusicMode) {
      send({
        type: 'music_play',
        position: newTime
      });
    }
  });
  
  // 更新进度条
  updateMvProgress();
  renderControlsBar();
  
  // 清理状态
  isMvDragging = false;
  mvDragVideo = null;
  
  // 移除全局监听
  document.removeEventListener('mousemove', handleMvDrag);
  document.removeEventListener('mouseup', endMvDrag);
  document.removeEventListener('touchmove', handleMvDragTouch);
  document.removeEventListener('touchend', endMvDragTouch);
}

// ==================== 键盘控制功能 ====================

// 处理键盘控制（左右箭头键控制播放位置）
function handleMvKeyboard(e) {
  // 检查是否在输入框中，如果是则不处理
  const activeElement = document.activeElement;
  if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
    return;
  }
  
  // 检查是否有视频在播放
  const video = document.getElementById('mvVideoPlayer');
  if (!video || video.paused || !video.duration) return;
  
  // 检查权限（只有点歌者才能控制）
  if (myId !== currentMvRequesterId) return;
  
  const seekStep = 2; // 每次跳转2秒（更精细的控制）
  let newTime = video.currentTime;
  
  if (e.key === 'ArrowLeft') {
    // 左箭头：后退2秒
    newTime = Math.max(0, video.currentTime - seekStep);
    e.preventDefault(); // 阻止页面滚动
  } else if (e.key === 'ArrowRight') {
    // 右箭头：前进2秒
    newTime = Math.min(video.duration, video.currentTime + seekStep);
    e.preventDefault(); // 阻止页面滚动
  } else {
    return; // 不是方向键，退出
  }
  
  // 跳转到新位置
  video.currentTime = newTime;
  
  // 使用暂停→播放逻辑同步给其他人（和播放/暂停按钮一样的机制）
  // 先暂停并同步
  video.pause();
  if (!isLocalVideoMode && !isLocalMusicMode) {
    send({
      type: 'music_pause',
      position: newTime
    });
  }

  // 再播放并同步
  video.play();
  if (!isLocalVideoMode && !isLocalMusicMode) {
    send({
      type: 'music_play',
      position: newTime
    });
  }
  
}

// ========== 开始进度条同步 ==========
function startMvProgressSync() {
  stopMvProgressSync();
  mvProgressInterval = setInterval(() => {
    const video = document.getElementById('mvVideoPlayer');
    if (video && video.duration && !video.paused) {
      updateMvProgress();
    }
  }, 250); // 每250ms更新一次
}

// ========== 停止进度条同步 ==========
function stopMvProgressSync() {
  if (mvProgressInterval) {
    clearInterval(mvProgressInterval);
    mvProgressInterval = null;
  }
}

// ========== 停止MV ==========
function stopMv() {
  isLocalMusicMode = false; // 退出本地音乐模式
  // 释放房间级媒体互斥锁
  if (typeof ecReleaseMediaLockIfMine === 'function') ecReleaseMediaLockIfMine();
  if (typeof stopLocalVideoSharing === 'function') stopLocalVideoSharing(); // 停止本地视频 P2P 推流
  if (typeof stopLocalMusicSharing === 'function') stopLocalMusicSharing(); // 停止本地音乐 P2P 推流
  if (typeof hideMusicPlayer === 'function') hideMusicPlayer(); // 收起音乐播放器面板
  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');

  if (emptyState) emptyState.style.display = 'block';
  if (video) {
    video.pause();
    video.style.display = 'none';
  }
  if (controls) controls.style.display = 'none';
  window.isMusicPlaying = false;
  // 恢复语音识别
  if (window.Subtitle && Subtitle.enabled && Subtitle.paused) {
    Subtitle.resume('MV停止');
  }
}

// ========== 测试播放 ==========
function testPlay() {
  const testUrl = 'https://zilingwj.github.io/kg/api/mv-proxy?url=http%3A%2F%2Ffsmvpc.tx.kugou.com%2F202606111006%2F4c88c342abcbf1f9f8cc64bdfb7a18a8%2Fv2%2F79dfb66f421704f68ade27ffbeb09645%2FKGTX%2FCLTX002%2F79dfb66f421704f68ade27ffbeb09645.mp4';
  testPlayMvUrl(testUrl, '测试歌曲', '测试歌手');
}

// 测试播放指定视频地址
function testPlayMvUrl(videoUrl, songName = '测试视频', singerName = '测试歌手') {
  const emptyState = document.getElementById('videoEmptyState');
  const video = document.getElementById('mvVideoPlayer');
  const controls = document.getElementById('mvControls');
  const info = document.getElementById('mvInfo');

  if (emptyState) emptyState.style.display = 'none';
  
  appendChat('', `🎬 测试播放: ${songName} - ${singerName}`, false, true);
  appendChat('', `📹 视频地址: ${videoUrl}`, false, true);

  if (video) {
    video.src = videoUrl;
    video.style.display = 'block';

    video.play().then(() => {
      appendChat('', `✅ 测试播放成功`, false, true);
    }).catch(e => {
      appendChat('', `⚠️ 自动播放被阻止，请点击视频区域播放`, false, true);
    });
  }
  
  if (controls) controls.style.display = 'block';
  if (info) info.textContent = `${songName} - ${singerName}`;
}

// ========== MD5工具函数 ==========
function md5(str) {
  const crypto = window.CryptoJS;
  if (crypto && crypto.MD5) {
    return crypto.MD5(str).toString();
  }
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).padStart(32, '0');
}
