// voice-room-media.js — 纯语音房间：媒体播放（点歌 / 本地音乐）
// 设计要点：
//   1. 只保留「声音」，不提供任何视频画面：所有播放都走隐藏的 #mvVideoPlayer（仅作音频载体）。
//   2. 点歌：复用服务端 music_order / music_play / music_pause / music_next / music_seek /
//      music_position 队列协议，全员各自拉流播放并保持进度同步。
//   3. 本地音乐：复用 local-music-share.js 的 P2P 推流（文件不上传）。
//   4. 两者共用服务端房间级媒体互斥锁 media_lock_acquire / media_lock_release。

(function () {
  'use strict';

  var POSITION_SYNC_MS = 5000;

  var state = {
    mode: 'none',        // 'mv' | 'local' | 'remoteLocal' | 'none'
    queue: [],           // 服务端队列（点歌）
    current: null,       // 服务端当前播放项
    isPlaying: false,
    localQueue: [],      // 本机选择的本地音乐队列
    localIndex: -1,
    remoteFrom: '',
    syncTimer: null,
    lockWaiter: null,
    playerVisible: false,
    switching: false
  };

  window.vrMediaState = state;

  function el(id) { return document.getElementById(id); }
  function player() { return el('mvVideoPlayer'); }
  function esc(s) {
    if (typeof escapeHtml === 'function') return escapeHtml(String(s == null ? '' : s));
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function note(text, kind) {
    if (typeof window.showWarning === 'function') { window.showWarning('', text, 2600, kind || 'info'); return; }
    if (window.SkyToast && SkyToast.info) { SkyToast.info(text); }
  }
  function chat(text) {
    if (typeof window.appendChat === 'function') window.appendChat('', text, false, true);
  }
  function isController(item) {
    if (!item) return false;
    if (item.requesterId === window.myId) return true;
    var info = window.roomInfo || {};
    return !!(info.isOwner || info.isAdmin);
  }

  // ==================== 播放条 ====================
  function updatePlayerBar() {
    var bar = el('vrPlayer');
    if (!bar) return;
    var title = el('vrPlayerTitle');
    var sub = el('vrPlayerSub');
    var toggle = el('vrPlayerToggle');
    var nextBtn = el('vrPlayerNext');
    var pbar = el('vrPlayerBar');
    var label = '';
    var subtitle = '';
    var visible = false;

    if (state.mode === 'mv' && state.current) {
      visible = true;
      label = (state.current.song || '未知歌曲') + ' - ' + (state.current.singer || '');
      subtitle = '点歌 · ' + (state.current.requesterName || '') + (state.isPlaying ? '' : ' · 已暂停');
    } else if (state.mode === 'local' && state.localIndex >= 0) {
      var it = state.localQueue[state.localIndex];
      visible = true;
      label = it ? it.fileName : '本地音乐';
      subtitle = '本机播放 · 正在共享给房间';
    } else if (state.mode === 'remoteLocal') {
      visible = true;
      label = '正在收听他人本地音乐';
      subtitle = state.remoteFrom || '';
    }

    bar.classList.toggle('show', visible);
    state.playerVisible = visible;
    if (!visible) return;

    title.textContent = label;
    sub.textContent = subtitle;
    if (toggle) toggle.textContent = state.isPlaying ? '⏸' : '▶';
    if (nextBtn) nextBtn.style.display = (state.mode === 'mv') ? '' : 'none';
    tickPlayerBar();
  }

  function tickPlayerBar() {
    var pbar = el('vrPlayerBar');
    if (!pbar || !state.playerVisible) return;
    var v = player();
    if (!v) return;
    var dur = (isFinite(v.duration) && v.duration > 0) ? v.duration : 0;
    var cur = isFinite(v.currentTime) ? v.currentTime : 0;
    pbar.style.width = dur > 0 ? Math.min(100, (cur / dur) * 100) + '%' : '0%';
  }
  setInterval(tickPlayerBar, 700);

  // ==================== 房间级媒体互斥锁 ====================
  function acquireMediaLock(media) {
    return new Promise(function (resolve) {
      var lock = window.roomMediaLock;
      if (lock && lock.peerId === window.myId) { resolve(true); return; }
      if (lock && lock.peerId !== window.myId) {
        note((lock.name || '其他用户') + ' 正在播放' + (lock.media === 'localMusic' ? '本地音乐' : '本地媒体'), 'warning');
        resolve(false);
        return;
      }
      state.lockWaiter = resolve;
      send({ type: 'media_lock_acquire', media: media });
      setTimeout(function () {
        if (state.lockWaiter) { var r = state.lockWaiter; state.lockWaiter = null; r(false); }
      }, 4000);
    });
  }

  function releaseMediaLock() {
    if (window.roomMediaLock && window.roomMediaLock.peerId === window.myId) {
      send({ type: 'media_lock_release' });
    }
  }

  function onMediaLock(msg) {
    window.roomMediaLock = msg.lock || null;
    var lock = window.roomMediaLock;
    if (state.lockWaiter) {
      if (lock && lock.peerId === window.myId) { var r = state.lockWaiter; state.lockWaiter = null; r(true); }
      else if (!lock) { var r2 = state.lockWaiter; state.lockWaiter = null; r2(false); }
    }
    if (lock && lock.peerId !== window.myId) {
      note((lock.name || '其他用户') + ' 正在播放' + (lock.media === 'localMusic' ? '本地音乐' : '本地媒体'), 'warning');
    }
    refreshEntryStates();
  }

  function onMediaLockDenied(msg) {
    if (state.lockWaiter) { var r = state.lockWaiter; state.lockWaiter = null; r(false); }
    note(msg.message || '当前无法占用播放', 'warning');
  }

  // ==================== 点歌（服务端队列，纯音频播放） ====================
  function stopSyncTimer() {
    if (state.syncTimer) { clearInterval(state.syncTimer); state.syncTimer = null; }
  }

  function startSyncTimer() {
    stopSyncTimer();
    state.syncTimer = setInterval(function () {
      if (state.mode !== 'mv' || !state.current) return;
      if (!isController(state.current)) return;
      var v = player();
      if (v) send({ type: 'music_position', position: v.currentTime });
    }, POSITION_SYNC_MS);
  }

  async function resolveVideoUrl(item) {
    if (item.videoUrl) return item.videoUrl;
    if (!item.hash || String(item.hash).indexOf('vid_') === 0) return null;
    try {
      var r = await fetch('https://zilingwj.github.io/kg/api/mv-url?hash=' + encodeURIComponent(item.hash));
      var d = await r.json();
      if (d && d.url) return d.url;
    } catch (e) { /* ignore */ }
    return null;
  }

  async function playCurrent(item, seekTo) {
    var v = player();
    if (!v || !item) return;
    if (state.mode === 'local' && typeof window.stopLocalMusicSharing === 'function') window.stopLocalMusicSharing();
    if (state.mode === 'remoteLocal' && typeof window.hideRemoteLocalMusic === 'function') window.hideRemoteLocalMusic();

    state.mode = 'mv';
    state.current = item;
    state.isPlaying = true;
    updatePlayerBar();

    var url = await resolveVideoUrl(item);
    if (!url) {
      chat('⚠️ 无法获取播放地址：' + (item.song || ''));
      state.isPlaying = false;
      updatePlayerBar();
      return;
    }
    try {
      v.onended = null;
      v.pause();
      v.removeAttribute('src');
      v.src = url;
      v.muted = false;
      v.volume = Number(window.mvVolume) > 0 ? window.mvVolume : 0.8;
      v.load();
      if (typeof seekTo === 'number' && seekTo > 0) {
        try { v.currentTime = seekTo; } catch (e) {}
      }
      await v.play();
      state.isPlaying = true;
      if (window.Subtitle && Subtitle.enabled && !Subtitle.paused) Subtitle.pause('音乐播放');
    } catch (e) {
      state.isPlaying = false;
      note('自动播放被浏览器拦截，请点击播放条 ▶ 继续', 'warning');
    }
    startSyncTimer();
    updatePlayerBar();
  }

  function pauseCurrent(seekTo) {
    var v = player();
    if (v && state.mode === 'mv') {
      try { v.pause(); } catch (e) {}
      if (typeof seekTo === 'number' && seekTo > 0) { try { v.currentTime = seekTo; } catch (e) {} }
    }
    state.isPlaying = false;
    stopSyncTimer();
    updatePlayerBar();
  }

  function stopCurrent(silent) {
    var v = player();
    if (v && (state.mode === 'mv' || state.mode === 'remoteLocal')) {
      try { v.onended = null; v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
    }
    state.current = null;
    state.mode = 'none';
    state.isPlaying = false;
    state.remoteFrom = '';
    stopSyncTimer();
    if (window.Subtitle && Subtitle.enabled && Subtitle.paused && Subtitle.resume) Subtitle.resume('停止播放');
    updatePlayerBar();
  }

  function renderQueue() {
    var list = el('vrQueueList');
    if (list) {
      if (!state.queue.length) {
        list.innerHTML = '<div class="vr-empty">暂无已点歌曲</div>';
      } else {
        list.innerHTML = state.queue.map(function (it, i) {
          var playing = state.current && state.current.id === it.id;
          var mine = it.requesterId === window.myId;
          return '<div class="vr-list-item' + (playing ? ' active' : '') + '">' +
            '<span style="width:18px;text-align:center;">' + (playing ? '▶' : (i + 1)) + '</span>' +
            '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
              esc(it.song || it.fileName || '未知') + ' - ' + esc(it.singer || '') +
            '</span>' +
            '<span class="vr-item-sub">' + esc(it.requesterName || '') + '</span>' +
            (mine ? '<button class="vr-plain-btn danger" data-remove="' + i + '">删</button>' : '') +
          '</div>';
        }).join('');
        list.querySelectorAll('[data-remove]').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            send({ type: 'music_remove', index: Number(btn.getAttribute('data-remove')) });
          });
        });
      }
    }
    var badge = el('vrQueueCount');
    if (badge) badge.textContent = '队列 ' + state.queue.length;
  }

  function refreshEntryStates() {
    var bgm = el('vrBgmState');
    if (bgm) {
      var on = window.RoomBgm && RoomBgm.isBroadcasting && RoomBgm.isBroadcasting();
      bgm.textContent = on ? '播放中' : '房主未开启';
    }
  }

  // ---- 服务端消息 ----
  function onMusicOrder(msg) {
    if (msg.queue) state.queue = msg.queue;
    renderQueue();
    refreshEntryStates();
    var cur = msg.currentMusic;
    if (!cur) return;
    var changed = !state.current || state.current.id !== cur.id;
    state.current = cur;
    if (changed || state.mode !== 'mv') {
      playCurrent(cur, msg.playPosition || 0);
    } else {
      state.isPlaying = !!msg.isPlaying;
      updatePlayerBar();
    }
  }

  function onMusicRemove(msg) {
    if (msg.queue) state.queue = msg.queue;
    renderQueue();
    var cur = msg.currentMusic;
    if (!cur) { stopCurrent(); return; }
    var changed = !state.current || state.current.id !== cur.id;
    state.current = cur;
    if (changed || state.mode !== 'mv') playCurrent(cur, msg.playPosition || 0);
    else updatePlayerBar();
  }

  function onMusicPlay(msg) {
    if (msg.queue) state.queue = msg.queue;
    if (msg.currentMusic) state.current = msg.currentMusic;
    var pos = msg.playPosition || 0;
    var v = player();
    if (!state.current) return;
    if (state.mode !== 'mv') { playCurrent(state.current, pos); renderQueue(); return; }
    if (v) {
      if (pos > 0 && Math.abs((v.currentTime || 0) - pos) > 2) {
        try { v.currentTime = pos; } catch (e) {}
      }
      var p = v.play();
      if (p && p.catch) p.catch(function () {
        if (state.current && state.current.requesterId === window.myId) playCurrent(state.current, pos);
        else note('点击播放条 ▶ 继续收听', 'info');
      });
    }
    state.isPlaying = true;
    startSyncTimer();
    renderQueue();
    updatePlayerBar();
  }

  function onMusicPause(msg) {
    pauseCurrent(msg.position);
  }

  function onMusicNext(msg) {
    if (msg.queue) state.queue = msg.queue;
    renderQueue();
    if (!msg.currentMusic) { stopCurrent(); return; }
    state.current = msg.currentMusic;
    playCurrent(msg.currentMusic, msg.playPosition || 0);
  }

  function onMusicSeek(msg) {
    var v = player();
    if (v && state.mode === 'mv' && typeof msg.position === 'number') {
      try { v.currentTime = msg.position; } catch (e) {}
    }
  }

  function onMusicPosition(msg) {
    var v = player();
    if (!v || state.mode !== 'mv') return;
    if (state.current && !isController(state.current) && typeof msg.position === 'number') {
      if (Math.abs((v.currentTime || 0) - msg.position) > 2) {
        try { v.currentTime = msg.position; } catch (e) {}
      }
    }
  }

  function applyJoined(msg) {
    if (msg.mediaLock !== undefined) window.roomMediaLock = msg.mediaLock || null;
    state.queue = msg.musicQueue || [];
    renderQueue();
    refreshEntryStates();
    if (msg.currentMusic && msg.isPlaying) {
      playCurrent(msg.currentMusic, msg.playPosition || 0);
    }
  }

  // ==================== 本地音乐（P2P，音频） ====================
  function stopLocalPlayback(silent) {
    if (typeof window.stopLocalMusicSharing === 'function') window.stopLocalMusicSharing();
    if (typeof window.hideRemoteLocalMusic === 'function') window.hideRemoteLocalMusic();
    if (typeof hideMusicPlayer === 'function') hideMusicPlayer();
    var v = player();
    if (v) { try { v.onended = null; v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
    state.localQueue = [];
    state.localIndex = -1;
    state.isPlaying = false;
    state.mode = 'none';
    releaseMediaLock();
    updatePlayerBar();
    if (!silent) chat('🎵 已停止本地音乐播放');
  }

  function playLocalAt(index) {
    if (index < 0 || index >= state.localQueue.length) { stopLocalPlayback(true); return; }
    var item = state.localQueue[index];
    var v = player();
    if (!v) return;
    if (state.mode === 'mv') stopCurrent(true);
    if (state.mode === 'remoteLocal' && typeof window.hideRemoteLocalMusic === 'function') window.hideRemoteLocalMusic();
    state.mode = 'local';
    state.localIndex = index;
    state.current = null;
    state.isPlaying = true;
    v.pause();
    v.removeAttribute('src');
    v.src = item.videoUrl;
    v.muted = false;
    v.volume = Number(window.mvVolume) > 0 ? window.mvVolume : 0.8;
    v.loop = false;
    v.load();
    v.onended = function () { playLocalAt(state.localIndex + 1); };
    var p = v.play();
    if (p && p.catch) p.catch(function () { note('点击播放条 ▶ 继续播放', 'warning'); });
    if (typeof window.startLocalMusicSharing === 'function') {
      try { window.startLocalMusicSharing(); } catch (e) {}
    }
    if (window.Subtitle && Subtitle.enabled && !Subtitle.paused) Subtitle.pause('本地音乐播放');
    if (typeof showMusicPlayer === 'function') showMusicPlayer(item);
    updatePlayerBar();
  }

  async function shareLocalMusic() {
    var info = window.roomInfo || {};
    if (info.noMusic) { note('你已被禁止点歌（含本地音乐）', 'warning'); return; }
    if (state.queue.length > 0) { note('点歌队列有歌曲时无法播放本地音乐', 'warning'); return; }
    if (window.roomMediaLock && window.roomMediaLock.peerId !== window.myId) {
      note((window.roomMediaLock.name || '其他用户') + ' 正在播放媒体，请稍后再试', 'warning');
      return;
    }
    var ok = true;
    if (window.FeaturePricing && FeaturePricing.requestFeature) {
      ok = await FeaturePricing.requestFeature('local_music', '本地音乐点播');
    }
    if (!ok) return;

    var input = el('vrLocalMusicInput');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'vrLocalMusicInput';
      input.accept = 'audio/*';
      input.multiple = true;
      input.style.display = 'none';
      document.body.appendChild(input);
    }
    input.onchange = async function (e) {
      var files = e.target.files ? Array.prototype.slice.call(e.target.files) : [];
      input.value = '';
      if (!files.length) return;
      var acquired = await acquireMediaLock('localMusic');
      if (!acquired) return;
      state.localQueue = files.map(function (f) {
        return {
          type: 'music',
          local: true,
          videoUrl: URL.createObjectURL(f),
          fileName: f.name,
          fileSize: f.size,
          requesterId: window.myId,
          requesterName: window.nickname
        };
      });
      chat('🎵 本地音乐已加入播放（文件不上传，仅 P2P 推流给房间内其他人）');
      playLocalAt(0);
    };
    input.click();
  }

  // ==================== 搜索 / 点歌 ====================
  var searching = false;

  async function doSearch() {
    var input = el('vrSearchInput');
    if (!input || searching) return;
    var kw = input.value.trim();
    if (!kw) return;
    searching = true;
    var loading = el('vrSearchLoading');
    var box = el('vrSearchResults');
    if (loading) loading.style.display = 'block';
    if (box) box.innerHTML = '';
    try {
      var r = await fetch('https://zilingwj.github.io/kg/api/search?s=' + encodeURIComponent(kw));
      var d = await r.json();
      if (d && d.success && Array.isArray(d.data)) renderResults(d.data);
      else if (box) box.innerHTML = '<div class="vr-empty">搜索失败，请稍后重试</div>';
    } catch (e) {
      if (box) box.innerHTML = '<div class="vr-empty">搜索失败，请检查网络</div>';
    } finally {
      searching = false;
      if (loading) loading.style.display = 'none';
    }
  }

  function renderResults(data) {
    var box = el('vrSearchResults');
    if (!box) return;
    var seen = {};
    var items = [];
    data.forEach(function (it) {
      var hash = it && it.mvhash ? String(it.mvhash).trim() : '';
      if (!hash || seen[hash]) return;
      seen[hash] = 1;
      items.push({
        hash: hash,
        song: it.songname || '未知歌曲',
        singer: it.singername || '未知歌手'
      });
    });
    if (!items.length) { box.innerHTML = '<div class="vr-empty">未找到可点播的歌曲</div>'; return; }
    box.innerHTML = items.slice(0, 30).map(function (it) {
      return '<div class="vr-list-item">' +
        '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
          esc(it.song) + '<span class="vr-item-sub" style="margin-left:8px;">' + esc(it.singer) + '</span>' +
        '</span>' +
        '<button class="vr-plain-btn gold" data-hash="' + esc(it.hash) + '" data-song="' + esc(it.song) + '" data-singer="' + esc(it.singer) + '">点歌</button>' +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-hash]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        orderSong(btn.getAttribute('data-hash'), btn.getAttribute('data-song'), btn.getAttribute('data-singer'));
      });
    });
  }

  async function orderSong(hash, song, singer) {
    var info = window.roomInfo || {};
    if (info.noMusic) { note('你已被禁止点歌', 'warning'); return; }
    if (window.roomMediaLock && window.roomMediaLock.peerId !== window.myId) {
      note((window.roomMediaLock.name || '其他用户') + ' 正在播放媒体，暂时无法点歌', 'warning');
      return;
    }
    if (state.queue.some(function (it) { return it.hash === hash; })) {
      note('这首歌已经在队列里了', 'info');
      return;
    }
    var ok = true;
    if (window.FeaturePricing && FeaturePricing.requestFeature) {
      ok = await FeaturePricing.requestFeature('music_order', '点歌');
    }
    if (!ok) return;
    var videoUrl = await resolveVideoUrl({ hash: hash });
    chat('🎵 点歌：' + song + ' - ' + singer);
    send({ type: 'music_order', hash: hash, song: song, singer: singer, videoUrl: videoUrl || null });
  }

  function openOrderPanel() {
    var sheet = el('vrOrderSheet');
    if (sheet) sheet.classList.add('active');
    renderQueue();
  }
  function closeOrderPanel() {
    var sheet = el('vrOrderSheet');
    if (sheet) sheet.classList.remove('active');
  }

  // ==================== 播放条交互 ====================
  function bindPlayerBar() {
    var toggle = el('vrPlayerToggle');
    var nextBtn = el('vrPlayerNext');
    var stopBtn = el('vrPlayerStop');
    var v = player();
    if (v) {
      v.addEventListener('play', function () { state.isPlaying = true; updatePlayerBar(); });
      v.addEventListener('pause', function () {
        if (state.mode === 'mv' || state.mode === 'local' || state.mode === 'remoteLocal') {
          state.isPlaying = false;
          updatePlayerBar();
        }
      });
      v.addEventListener('ended', function () {
        // 本地音乐由 playLocalAt 里绑定的 onended 推进，这里不重复处理
        if (state.mode !== 'mv') return;
        state.isPlaying = false;
        updatePlayerBar();
        if (window.Subtitle && Subtitle.enabled && Subtitle.paused) Subtitle.resume('音乐播放结束');
        chat('🏁 播放结束，切到下一首');
        // 只有点歌者/房主/管理员有切歌权限，其他人发会被服务端拒绝并弹错误
        if (state.current && isController(state.current)) send({ type: 'music_next' });
      });
      v.addEventListener('timeupdate', tickPlayerBar);
      v.addEventListener('error', function () {
        if (state.switching) return;
        if (state.mode !== 'mv') return;
        state.isPlaying = false;
        updatePlayerBar();
        if (window.Subtitle && Subtitle.enabled && Subtitle.paused) Subtitle.resume('音乐播放失败');
        chat('❌ 音频加载失败');
        if (state.current && isController(state.current)) send({ type: 'music_next' });
      });
    }
    if (toggle) {
      toggle.addEventListener('click', function () {
        var pv = player();
        if (!pv) return;
        if (state.mode === 'local' || state.mode === 'remoteLocal') {
          if (pv.paused) { pv.muted = false; pv.play().catch(function () {}); } else pv.pause();
          return;
        }
        if (state.mode !== 'mv' || !state.current) return;
        if (!isController(state.current)) { note('只有点歌者或房主/管理员可以控制播放', 'info'); return; }
        if (state.isPlaying) send({ type: 'music_pause', position: pv.currentTime });
        else send({ type: 'music_play', position: pv.currentTime });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        if (state.mode !== 'mv') return;
        if (state.current && !isController(state.current)) { note('只有点歌者或房主/管理员可以切歌', 'info'); return; }
        send({ type: 'music_next' });
      });
    }
    if (stopBtn) {
      stopBtn.addEventListener('click', function () {
        if (state.mode === 'local') { stopLocalPlayback(); return; }
        if (state.mode === 'remoteLocal') {
          if (typeof window.hideRemoteLocalMusic === 'function') window.hideRemoteLocalMusic();
          return;
        }
        if (state.mode !== 'mv') return;
        if (!isController(state.current)) { note('只有点歌者或房主/管理员可以切歌', 'info'); return; }
        send({ type: 'music_next' });
      });
    }
    // 全屏音乐面板右上角的停止按钮（面板会盖住底部播放条，必须自带停止入口）
    var panelStop = el('musicPanelStop');
    if (panelStop) {
      panelStop.addEventListener('click', function (e) {
        e.stopPropagation();
        if (state.mode === 'local') { stopLocalPlayback(); return; }
        if (state.mode === 'remoteLocal') {
          if (typeof window.hideRemoteLocalMusic === 'function') window.hideRemoteLocalMusic();
          return;
        }
      });
    }
  }

  // 监听他人本地音乐开始/结束，同步自己的播放条
  function wrapRemoteHooks() {
    var origShow = window.showRemoteLocalMusic;
    if (typeof origShow === 'function') {
      window.showRemoteLocalMusic = function (peerId, stream) {
        try { origShow(peerId, stream); } catch (e) {}
        if (state.mode === 'mv') stopCurrent(true);
        state.mode = 'remoteLocal';
        var data = (window.peersData && window.peersData.get) ? window.peersData.get(peerId) : null;
        state.remoteFrom = data ? (data.nickname || '') : '';
        state.isPlaying = true;
        updatePlayerBar();
      };
    }
    var origHide = window.hideRemoteLocalMusic;
    if (typeof origHide === 'function') {
      window.hideRemoteLocalMusic = function () {
        try { origHide(); } catch (e) {}
        if (state.mode === 'remoteLocal') { state.mode = 'none'; state.isPlaying = false; state.remoteFrom = ''; updatePlayerBar(); }
      };
    }
  }

  function init() {
    bindPlayerBar();
    wrapRemoteHooks();
    renderQueue();
    refreshEntryStates();
    updatePlayerBar();
  }

  window.VrMedia = {
    state: state,
    init: init,
    applyJoined: applyJoined,
    onMediaLock: onMediaLock,
    onMediaLockDenied: onMediaLockDenied,
    onMusicOrder: onMusicOrder,
    onMusicRemove: onMusicRemove,
    onMusicPlay: onMusicPlay,
    onMusicPause: onMusicPause,
    onMusicNext: onMusicNext,
    onMusicSeek: onMusicSeek,
    onMusicPosition: onMusicPosition,
    openOrderPanel: openOrderPanel,
    closeOrderPanel: closeOrderPanel,
    doSearch: doSearch,
    shareLocalMusic: shareLocalMusic,
    stopAll: function () { stopLocalPlayback(true); stopCurrent(true); stopSyncTimer(); },
    refreshEntryStates: refreshEntryStates
  };
})();
