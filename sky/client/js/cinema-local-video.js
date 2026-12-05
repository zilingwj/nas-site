// cinema-local-video.js — 放映厅：本地视频放映入口 + 画面显示调度
// 设计要点：
//   1. 复用 local-video-share.js 的 P2P 推流（文件不上传，captureStream 实时推给房间内其他人），
//      信令走 cinema-room.js 已有的 offer/answer/ice_candidate 转发通道（mediaType: 'localVideo'）。
//   2. 复用 voice-room-media.js（VrMedia）的点歌能力；「点歌 ↔ 本地视频」互斥：
//      - 点歌正在播放/排队时不允许放映本地视频；
//      - 本地视频放映中若有人点歌成功，自动停止本地视频并提示。
//   3. 仅放映员（房主/管理员）可点歌与放映本地视频，观众只看（与「仅房主可推流」的直播厅逻辑一致）。
//   4. 画面调度（syncMediaDisplay）：
//      - 本地点歌 MV（videoWidth>0）或正在观看/放映本地视频 → mvVideoPlayer 全屏覆盖放映大屏；
//      - 点歌为纯音频（videoWidth=0）→ 不遮挡大屏（放映画面/空状态继续显示），只有底部播放条；
//      - 媒体结束后自动恢复放映大屏。

(function () {
  'use strict';

  var state = {
    sharing: false,          // 本机是否正在放映本地视频
    lockHeld: false,         // 本机是否持有媒体互斥锁
    objUrl: null,            // 当前本地视频 objectURL
    displayTimer: null       // 画面调度循环
  };

  function el(id) { return document.getElementById(id); }
  function isPrivileged() {
    var info = window.roomInfo || {};
    return !!(info.isOwner || info.isAdmin);
  }
  function note(text, kind) {
    if (typeof window.showWarning === 'function') { window.showWarning('', text, 3000, kind || 'info'); return; }
    if (window.SkyToast && SkyToast.info) SkyToast.info(text);
  }
  function chat(text) {
    if (typeof window.appendChat === 'function') window.appendChat('', text, false, true);
  }

  /* ==================== 媒体互斥锁（复用服务端 media_lock 协议） ==================== */
  function acquireLock() {
    return new Promise(function (resolve) {
      var lock = window.roomMediaLock;
      if (lock && lock.peerId === window.myId) { resolve(true); return; }
      if (lock && lock.peerId !== window.myId) {
        note((lock.name || '其他用户') + ' 正在播放媒体，请稍后再试', 'warning');
        resolve(false);
        return;
      }
      if (typeof send === 'function') send({ type: 'media_lock_acquire', media: 'localVideo' });
      // VrMedia.onMediaLock 会把结果写入 window.roomMediaLock，这里轮询等待
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        var l = window.roomMediaLock;
        if (l && l.peerId === window.myId) { clearInterval(timer); resolve(true); }
        else if (l && l.peerId !== window.myId) { clearInterval(timer); resolve(false); }
        else if (tries > 20) { clearInterval(timer); resolve(false); } // 4s 超时
      }, 200);
    });
  }
  function releaseLock() {
    if (window.roomMediaLock && window.roomMediaLock.peerId === window.myId) {
      if (typeof send === 'function') send({ type: 'media_lock_release' });
      state.lockHeld = false;
    }
  }

  /* ==================== 入口：放映本地视频 ==================== */
  window.shareLocalVideoCinema = async function () {
    if (typeof closeMoreSheet === 'function') closeMoreSheet();
    if (!isPrivileged()) { note('只有放映员（房主）可以放映本地视频', 'warning'); return; }

    // 与点歌互斥
    var vr = window.vrMediaState;
    if (vr && (vr.mode !== 'none' || (vr.queue && vr.queue.length > 0))) {
      note('点歌正在播放/排队，无法放映本地视频', 'warning');
      return;
    }
    if (state.sharing) { note('你正在放映本地视频', 'info'); return; }

    var lock = await acquireLock();
    if (!lock) return;
    state.lockHeld = true;

    var input = el('cmLocalVideoInput');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'cmLocalVideoInput';
      input.accept = 'video/*';
      input.style.display = 'none';
      document.body.appendChild(input);
    }
    input.onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      input.value = '';
      if (!file) { releaseLock(); return; }
      playLocalVideoFile(file);
    };
    input.click();
  };

  async function playLocalVideoFile(file) {
    // 二次确认互斥（等待弹窗期间可能有人开始点歌）
    var vr = window.vrMediaState;
    if (vr && (vr.mode !== 'none' || (vr.queue && vr.queue.length > 0))) {
      note('点歌正在播放/排队，无法放映本地视频', 'warning');
      releaseLock();
      return;
    }

    var v = el('mvVideoPlayer');
    if (!v) { releaseLock(); return; }

    if (state.objUrl) { try { URL.revokeObjectURL(state.objUrl); } catch (e) {} }
    state.objUrl = URL.createObjectURL(file);

    v.onended = null;
    try { v.pause(); v.removeAttribute('src'); v.srcObject = null; } catch (e) {}
    v.src = state.objUrl;
    v.muted = false;
    v.volume = 0.9;
    v.load();

    try { await v.play(); } catch (e) {
      note('自动播放被浏览器拦截，请点击大屏画面继续', 'warning');
    }
    v.onended = function () { stopLocalVideoCinema(true); };

    state.sharing = true;
    chat('🎬 放映员开始放映本地视频「' + file.name + '」（P2P 实时推流，文件不上传）');

    // 推流给房间内其他人（复用 local-video-share.js）
    if (typeof startLocalVideoSharing === 'function') await startLocalVideoSharing();
    startDisplaySync();
  }

  /* ==================== 停止放映 ==================== */
  window.stopLocalVideoCinema = function (silent) {
    var wasSharing = state.sharing;
    state.sharing = false;

    var v = el('mvVideoPlayer');
    if (v && !v.srcObject) { // 仅停本机播放的本地视频，不动远端流
      try { v.onended = null; v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
    }
    if (state.objUrl) { try { URL.revokeObjectURL(state.objUrl); } catch (e) {} state.objUrl = null; }

    if (typeof stopLocalVideoSharing === 'function') stopLocalVideoSharing();
    releaseLock();
    if (wasSharing && !silent) chat('🎬 本地视频放映已结束');
    syncMediaDisplay();
  };

  // 点歌开始时自动停止本地视频（互斥兜底，由画面调度循环触发）
  function autoStopForMusic() {
    if (!state.sharing) return;
    note('点歌开始播放，本地视频放映已停止', 'info');
    stopLocalVideoCinema(true);
    chat('🎬 点歌开始，本地视频放映已停止');
  }

  /* ==================== 远端观看结束钩子 ==================== */
  // local-video-share.js 的 hideRemoteLocalVideo 会自己清理，这里只负责恢复大屏显示
  var _origHideRemoteLocalVideo = window.hideRemoteLocalVideo;
  window.hideRemoteLocalVideo = function () {
    if (typeof _origHideRemoteLocalVideo === 'function') { try { _origHideRemoteLocalVideo(); } catch (e) {} }
    syncMediaDisplay();
  };
  var _origShowRemoteLocalVideo = window.showRemoteLocalVideo;
  window.showRemoteLocalVideo = function (peerId, stream) {
    if (typeof _origShowRemoteLocalVideo === 'function') { try { _origShowRemoteLocalVideo(peerId, stream); } catch (e) {} }
    startDisplaySync();
  };

  /* ==================== 画面显示调度 ==================== */
  // 规则：MV 有画面 / 本地视频（本机放映或观看远端）→ mvVideoPlayer 覆盖大屏；否则让位给放映大屏
  window.syncMediaDisplay = function () {
    var mv = el('mvVideoPlayer');
    if (!mv) return;

    var vr = window.vrMediaState || {};
    var musicWithVideo = (vr.mode === 'mv' || vr.mode === 'local') && mv.videoWidth > 0;
    var watchingRemote = !!mv.srcObject;
    var localVideoActive = state.sharing && mv.videoWidth > 0;
    var showMv = musicWithVideo || watchingRemote || localVideoActive;

    mv.style.display = showMv ? 'block' : 'none';

    // 标签：观看远端时 local-video-share.js 自己管理 remoteLocalVideoLabel；
    // 本机放映时显示一个「正在放映」角标
    var badge = el('cmPlayingBadge');
    if (badge) badge.style.display = (localVideoActive || (vr.mode === 'mv' && !watchingRemote)) ? 'block' : 'none';
    if (badge && vr.mode === 'mv' && !watchingRemote) {
      var cur = vr.current || {};
      badge.textContent = '🎵 ' + (cur.song || '') + (cur.singer ? ' - ' + cur.singer : '');
    } else if (badge && localVideoActive) {
      badge.textContent = '🎬 正在放映本地视频';
    }
  };

  function startDisplaySync() {
    if (state.displayTimer) return;
    state.displayTimer = setInterval(function () {
      // 互斥兜底：本地视频放映中若点歌开始播放 → 自动停止本地视频
      var vr = window.vrMediaState;
      if (state.sharing && vr && vr.mode === 'mv') { autoStopForMusic(); return; }
      syncMediaDisplay();
    }, 800);
  }

  /* ==================== 房间事件钩子（由 cinema-room.js 调用） ==================== */
  // 有人离开：清理与其相关的本地视频连接 / 观看状态
  window.onPeerLeftLocalVideo = function (peerId) {
    if (typeof localVideoPCs !== 'undefined' && localVideoPCs) {
      var s = localVideoPCs.get('send_' + peerId);
      if (s) { try { s.close(); } catch (e) {} localVideoPCs.delete('send_' + peerId); }
      var r = localVideoPCs.get('recv_' + peerId);
      if (r) { try { r.close(); } catch (e) {} localVideoPCs.delete('recv_' + peerId); }
    }
    if (typeof remoteLocalVideoPeerId !== 'undefined' && remoteLocalVideoPeerId === peerId) {
      if (typeof hideRemoteLocalVideo === 'function') hideRemoteLocalVideo();
    }
  };

  // 离开房间 / 页面卸载：全部清理
  window.stopAllCinemaMedia = function () {
    stopLocalVideoCinema(true);
    if (typeof hideRemoteLocalVideo === 'function') { try { hideRemoteLocalVideo(); } catch (e) {} }
    if (state.displayTimer) { clearInterval(state.displayTimer); state.displayTimer = null; }
  };
  window.addEventListener('beforeunload', function () { window.stopAllCinemaMedia(); });

  /* ==================== 更多面板入口显隐（仅放映员可见） ==================== */
  window.refreshCinemaMediaEntries = function () {
    var box = el('cmMediaEntries');
    if (box) box.style.display = isPrivileged() ? '' : 'none';
  };

  // 页面加载即启动画面调度循环：中途加入的人也能看到正在播放的 MV / 本地视频
  startDisplaySync();
})();
