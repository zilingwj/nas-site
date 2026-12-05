/**
 * 大厅公告 + 大厅公屏聊天（主页中栏）
 * ---------------------------------------------------------------
 * 公告：GET  /sky/api/announcement
 * 历史：GET  /sky/api/lobby-chat/messages?limit=30
 * 语音：POST /sky/api/lobby-chat/voice（base64 上传，返回文件 URL）
 * 实时：复用大厅 WebSocket（lobby-index.js 建立，window.lobbyWsRef）
 *       发送 { type:'lobby_chat', msgType:'text'|'image'|'voice', ... }
 *       接收 { type:'lobby_chat', id, userId, nickname, avatar, msgType,
 *              message, image, mediaUrl, duration, isGuest, createdAt }
 * 表情：复用 emoji-picker.js（toggleEmojiPicker / renderEmoticons），
 *       insertEmoji 重定向到本页输入框 #lobbyChatInput
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  var API_BASE = (typeof window.API_BASE !== 'undefined' && window.API_BASE) || '/sky/api';

  // 本地"清空聊天记录"位点：清空时记下当前最大消息 id，之后只加载该 id 之后的消息。
  // 仅对本浏览器生效（不清数据库、不影响其他用户）
  var CLEAR_MARKER_KEY = 'skyLobbyChatClearedBeforeId';

  function getClearMarker() {
    var v = parseInt(localStorage.getItem(CLEAR_MARKER_KEY), 10);
    return isNaN(v) || v < 0 ? 0 : v;
  }
  function setClearMarker(id) {
    var cur = getClearMarker();
    // 位点只增不减（重复清空取更大值）
    if (id > cur) localStorage.setItem(CLEAR_MARKER_KEY, String(id));
  }

  // 已渲染消息 id 集合（历史 + 广播去重）
  var renderedIds = new Set();
  var historyLoaded = false;
  var boundWs = null;

  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function myUserId() {
    var id = parseInt(localStorage.getItem('skyUserId'), 10);
    return Number.isFinite(id) ? id : null;
  }

  function getToken() {
    return localStorage.getItem('skyToken') || '';
  }

  function avatarUrl(avatarId) {
    if (!avatarId) return '';
    if (typeof window.getAvatarUrl === 'function') {
      try { return window.getAvatarUrl(avatarId) || ''; } catch (e) { return ''; }
    }
    return '/sky/face/' + avatarId + '.bmp';
  }

  var AVATAR_PLACEHOLDER = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';

  window.__lobbyChatAvatarError = function (img) {
    if (img && img.parentNode) img.parentNode.innerHTML = AVATAR_PLACEHOLDER;
  };

  function avatarHtml(avatarId) {
    var url = avatarUrl(avatarId);
    var img = url
      ? '<img src="' + escapeHtml(url) + '" alt="" onerror="__lobbyChatAvatarError(this)">'
      : AVATAR_PLACEHOLDER;
    return '<div class="lobby-msg-avatar">' + img + '</div>';
  }

  function formatTime(createdAt) {
    if (!createdAt) return '';
    var d = new Date(createdAt);
    if (isNaN(d.getTime())) return '';
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function formatDuration(sec) {
    sec = Math.max(1, parseInt(sec, 10) || 1);
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m > 0 ? m + '′' : '') + (s < 10 ? '0' : '') + s + '″';
  }

  function scrollToBottom() {
    var box = $('lobbyChatMessages');
    if (!box) return;
    // 多次重试：覆盖 DOM 回流、图片加载、flex 高度稳定等异步场景
    function once() { box.scrollTop = box.scrollHeight; }
    once();
    requestAnimationFrame(once);
    setTimeout(once, 50);
    setTimeout(once, 150);
  }

  // ========== 安全提示消息 ==========
  var SAFETY_NOTICE_SENDER = '星空小助手';
  var SAFETY_NOTICE_TEXT = '温馨提示：请保护好个人隐私，切勿向陌生人透露密码、验证码、手机号等信息；谨防来源不明的链接与二维码，请勿点击或扫描，谨防上当受骗。';

  /**
   * 进入大厅时往聊天流里插入一条安全提示（本地渲染，不入库、不参与消息去重）
   */
  function appendSafetyNotice() {
    var box = $('lobbyChatMessages');
    if (!box || box.querySelector('.lobby-msg-notice')) return;
    // 已有提示消息作为内容，不再显示"还没有消息"空态
    var empty = box.querySelector('.lobby-chat-empty');
    if (empty) empty.remove();
    box.insertAdjacentHTML('beforeend', renderMessage({
      id: '',
      userId: null,
      nickname: SAFETY_NOTICE_SENDER,
      avatar: '',
      message: SAFETY_NOTICE_TEXT,
      msgType: 'text',
      createdAt: Date.now()
    }, 'lobby-msg-notice'));
    scrollToBottom();
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      console.log('[大厅聊天]', msg);
    }
  }

  // ========== 表情：把 insertEmoji 重定向到大厅输入框 ==========
  // emoji-picker.js 原版写入 #chatInput（房间页输入框），主页覆盖为大厅输入框
  window.insertEmoji = function (code) {
    var input = $('lobbyChatInput');
    if (input) {
      // 插入到光标位置
      var start = input.selectionStart != null ? input.selectionStart : input.value.length;
      var end = input.selectionEnd != null ? input.selectionEnd : input.value.length;
      input.value = input.value.slice(0, start) + code + input.value.slice(end);
      var pos = start + code.length;
      input.focus();
      input.setSelectionRange(pos, pos);
    }
    var picker = $('emojiPicker');
    if (picker) picker.style.display = 'none';
  };

  // ========== 消息内容渲染（按类型统一入口）==========
  function renderMessageContent(m) {
    if (m.msgType === 'room' && m.roomId) {
      // 房间分享卡片：点击直接进房
      return '<div class="lobby-room-card" onclick="__lobbyChatJoinRoom(this)" ' +
        'data-room-id="' + escapeHtml(m.roomId) + '" ' +
        'data-room-name="' + escapeHtml(m.roomName || '') + '">' +
        '<span class="lobby-room-card-icon">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>' +
        '</span>' +
        '<span class="lobby-room-card-info">' +
          '<b class="lobby-room-card-name">' + escapeHtml(m.roomName || m.roomId) + '</b>' +
          '<small>点击进入房间</small>' +
        '</span>' +
        '<span class="lobby-room-card-go">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>' +
        '</span>' +
        '</div>';
    }
    if (m.msgType === 'image' && m.image) {
      return '<div class="lobby-msg-image-wrap">' +
        '<img class="lobby-msg-image" src="' + escapeHtml(m.image) + '" alt="图片" loading="lazy" onclick="__lobbyChatImagePreview(this.src)">' +
        '</div>';
    }
    if (m.msgType === 'voice' && m.mediaUrl) {
      // 微信风格语音条：喇叭 + 三档波形 + 时长，点击播放/停止（不使用原生播放器）
      var dur = Math.max(1, parseInt(m.duration, 10) || 1);
      // 语音条宽度随时长增长（60~200px）
      var barWidth = Math.min(200, 60 + dur * 5);
      // 语音转文字：服务端把识别文本存在 message 里，没识别结果时是占位符 '[语音]'
      var voiceText = (m.message && m.message !== '[语音]') ? m.message : '';
      return '<div class="lobby-voice-bubble" data-url="' + escapeHtml(m.mediaUrl) +
        '" data-duration="' + dur + '" style="min-width:' + barWidth + 'px" ' +
        'onclick="__lobbyChatPlayVoice(this)">' +
        '<span class="lobby-voice-icon">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>' +
        '</span>' +
        '<span class="lobby-voice-wave"><i></i><i></i><i></i></span>' +
        '<span class="lobby-voice-dur">' + dur + '″</span>' +
        '</div>' +
        (voiceText ? '<div class="lobby-voice-transcript">' + escapeHtml(voiceText) + '</div>' : '');
    }
    // 文本：先转义 HTML，再把表情短码转 <img>（renderEmoticons 由 emoji-picker.js 提供）
    var safe = escapeHtml(m.message || '');
    if (typeof window.renderEmoticons === 'function') {
      safe = window.renderEmoticons(safe);
    }
    return '<div class="lobby-msg-text">' + safe + '</div>';
  }

  // 图片点击预览（灯箱）
  window.__lobbyChatImagePreview = function (src) {
    var overlay = document.createElement('div');
    overlay.className = 'lobby-image-lightbox';
    overlay.innerHTML = '<img src="' + escapeHtml(src) + '" alt="预览">';
    overlay.addEventListener('click', function () { overlay.remove(); });
    document.body.appendChild(overlay);
  };

  // ========== 语音播放（微信风格，全局同时只播一条）==========
  var voiceAudio = null;
  var voiceBubble = null;

  function resetVoiceBubble(bubble) {
    if (bubble) bubble.classList.remove('playing');
  }

  function stopVoice() {
    if (voiceAudio) {
      try { voiceAudio.pause(); } catch (e) {}
      voiceAudio = null;
    }
    resetVoiceBubble(voiceBubble);
    voiceBubble = null;
  }

  window.__lobbyChatPlayVoice = function (bubble) {
    if (!bubble) return;
    var url = bubble.getAttribute('data-url');
    if (!url) return;

    // 点击正在播放的同一条 → 停止
    if (voiceBubble === bubble) {
      stopVoice();
      return;
    }
    // 停止上一条
    stopVoice();

    var audio = new Audio(url);
    voiceAudio = audio;
    voiceBubble = bubble;
    bubble.classList.add('playing');

    audio.onended = function () {
      resetVoiceBubble(bubble);
      if (voiceAudio === audio) { voiceAudio = null; voiceBubble = null; }
    };
    audio.onerror = function () {
      resetVoiceBubble(bubble);
      if (voiceAudio === audio) { voiceAudio = null; voiceBubble = null; }
      toast('语音加载失败');
    };
    var playPromise = audio.play();
    if (playPromise && playPromise.catch) {
      playPromise.catch(function () {
        resetVoiceBubble(bubble);
        if (voiceAudio === audio) { voiceAudio = null; voiceBubble = null; }
        toast('语音播放失败');
      });
    }
  };

  // ========== 语音转文字（浏览器 Web Speech API，免费、无需密钥、不消耗额度）==========
  // 与 MediaRecorder 并行跑：识别自己占一路麦克风，不影响录音内容。
  // 注意：Chrome/Edge 会把音频送到 Google/微软服务器识别（需联网）；
  //      Firefox / Brave 不支持该 API，此时静默降级为「只发语音、不带文字」。
  var srRec = null;
  var srRunning = false;
  var srFinalText = '';

  function startSpeechRecognition() {
    srFinalText = '';
    srRunning = false;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return; // Firefox / Brave 不支持，静默降级
    try {
      srRec = new SR();
      srRec.lang = 'zh-CN';
      srRec.continuous = true;
      srRec.interimResults = true; // 中间结果只用于续接，最终只取 isFinal
      srRec.onresult = function (e) {
        for (var i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) {
            srFinalText += e.results[i][0].transcript;
          }
        }
      };
      // Chrome 静音一段时间会自行结束，这里自动续上，保证整段录音都在识别
      srRec.onend = function () {
        if (!srRunning) return;
        try { srRec.start(); } catch (e) {}
      };
      srRec.onerror = function (e) {
        // no-speech 只是「这段没说话」，属正常，继续识别；
        // 其余错误（无网络/无权限/服务不可用）直接停掉，避免 onend 无限重启
        if (e && e.error && e.error !== 'no-speech') srRunning = false;
      };
      // 先置位再 start：start() 可能同步触发 onerror/onend，否则会判断错
      srRunning = true;
      srRec.start();
    } catch (e) {
      console.error('[大厅聊天] 语音识别启动失败:', e);
      srRec = null;
      srRunning = false;
    }
  }

  // 结束识别并返回最终文本（不支持或识别失败时返回空串）
  function stopSpeechRecognition() {
    srRunning = false;
    if (srRec) {
      try { srRec.stop(); } catch (e) {}
      srRec = null;
    }
    var text = (srFinalText || '').replace(/\s+/g, ' ').trim();
    srFinalText = '';
    return text;
  }

  // ========== 消息渲染 ==========
  function renderMessage(m, extraCls) {
    var self = myUserId() != null && m.userId === myUserId();
    var cls = 'lobby-msg' + (self ? ' lobby-msg-self' : '') + (m.isGuest ? ' lobby-msg-guest' : '')
      + (extraCls ? ' ' + extraCls : '');
    var time = formatTime(m.createdAt);
    return ''
      + '<div class="' + cls + '" data-id="' + escapeHtml(String(m.id || '')) + '"' +
        ' data-user-id="' + escapeHtml(String(m.userId == null ? '' : m.userId)) + '"' +
        ' data-guest="' + (m.isGuest ? '1' : '0') + '">'
      +   avatarHtml(m.avatar)
      +   '<div class="lobby-msg-body">'
      +     '<div class="lobby-msg-meta">'
      +       '<span class="lobby-msg-name">' + escapeHtml(m.nickname || '游客') + '</span>'
      +       (m.isGuest ? '<span class="lobby-msg-guest-tag">游客</span>' : '')
      +       (self ? '<span class="lobby-msg-self-tag">我</span>' : '')
      +       (time ? '<span class="lobby-msg-time">' + time + '</span>' : '')
      +     '</div>'
      +     renderMessageContent(m)
      +   '</div>'
      + '</div>';
  }

  function appendMessages(list) {
    var box = $('lobbyChatMessages');
    if (!box) return;
    if (!historyLoaded && list.length > 0) box.innerHTML = '';
    var html = '';
    list.forEach(function (m) {
      if (m.id != null && renderedIds.has(m.id)) return;
      if (m.id != null) renderedIds.add(m.id);
      html += renderMessage(m);
    });
    if (html) {
      // 有真实消息插入时，移除"消息已清空/还没有消息"等空态占位
      var empty = box.querySelector('.lobby-chat-empty');
      if (empty) empty.remove();
      box.insertAdjacentHTML('beforeend', html);
      scrollToBottom();
    }
  }

  // ========== 公告 ==========
  async function loadAnnouncement() {
    var el = $('announcementContent');
    if (!el) return;
    try {
      var resp = await fetch(API_BASE + '/announcement');
      var result = await resp.json();
      el.textContent = (result.code === 200 && result.data && result.data.content)
        ? result.data.content : '暂无公告';
    } catch (e) {
      el.textContent = '公告加载失败';
    }
  }

  // ========== 历史消息 ==========
  async function loadHistory() {
    var afterId = getClearMarker();
    try {
      var resp = await fetch(API_BASE + '/lobby-chat/messages?limit=30&afterId=' + afterId);
      var result = await resp.json();
      if (result.code === 200) {
        var list = result.data || [];
        historyLoaded = true;
        if (list.length === 0) {
          var box = $('lobbyChatMessages');
          if (box) {
            box.innerHTML = '<div class="lobby-chat-empty">' +
              (afterId > 0 ? '消息已清空，新消息会显示在这里' : '还没有消息，来发第一条吧~') +
              '</div>';
          }
        } else {
          appendMessages(list);
        }
        // 进入大厅后，往聊天流里插入一条安全提示消息
        appendSafetyNotice();
      }
    } catch (e) {
      var box2 = $('lobbyChatMessages');
      if (box2 && box2.children.length === 0) box2.innerHTML = '<div class="lobby-chat-empty">消息加载失败</div>';
    }
  }

  // ========== WS 发送 ==========
  function wsSend(payload) {
    var ws = window.lobbyWsRef;
    if (!ws || ws.readyState !== 1) {
      toast('连接中，请稍候再试...');
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }

  // ========== 大厅公屏禁言：禁用输入框+发送按钮，placeholder 显示倒计时 ==========
  var lobbyMuteTimer = null;

  function formatLobbyMuteRemain(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec >= 3600) {
      var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return m ? (h + ' 小时 ' + m + ' 分') : (h + ' 小时');
    }
    if (sec >= 60) {
      var mm = Math.floor(sec / 60), ss = sec % 60;
      return ss ? (mm + ' 分 ' + ss + ' 秒') : (mm + ' 分钟');
    }
    return sec + ' 秒';
  }

  function clearLobbyMuteTimer() {
    if (lobbyMuteTimer) { clearInterval(lobbyMuteTimer); lobbyMuteTimer = null; }
  }

  function setLobbyChatMuted(remainSec, permanent) {
    var input = $('lobbyChatInput');
    var btn = $('lobbyChatSendBtn');
    if (!input) return;
    clearLobbyMuteTimer();
    if (!input.dataset.normalPlaceholder) {
      input.dataset.normalPlaceholder = input.getAttribute('placeholder') || '说点什么...';
    }
    input.disabled = true;
    try { input.blur(); } catch (e) {}
    if (btn) btn.disabled = true;
    input.classList.add('chat-input-muted');
    if (btn) btn.classList.add('chat-input-muted');

    if (permanent) {
      input.placeholder = '🔇 你已被永久禁言';
      return;
    }
    var remain = Math.max(1, Math.floor(Number(remainSec) || 0));
    var tick = function () {
      if (remain <= 0) { clearLobbyChatMuted(); return; }
      input.placeholder = '🔇 已被禁言，剩余 ' + formatLobbyMuteRemain(remain);
      remain--;
    };
    tick();
    lobbyMuteTimer = setInterval(tick, 1000);
  }

  function clearLobbyChatMuted() {
    clearLobbyMuteTimer();
    var input = $('lobbyChatInput');
    var btn = $('lobbyChatSendBtn');
    if (!input) return;
    input.disabled = false;
    if (btn) btn.disabled = false;
    input.classList.remove('chat-input-muted');
    if (btn) btn.classList.remove('chat-input-muted');
    input.setAttribute('placeholder', input.dataset.normalPlaceholder || '说点什么...');
  }

  function sendText() {
    var input = $('lobbyChatInput');
    if (!input) return;
    // 禁言双保险：UI 已 disabled，发送入口再拦一层
    if (input.disabled) return;
    var text = input.value.trim();
    if (!text) return;
    if (text.length > 200) { toast('消息不能超过 200 字'); return; }
    if (wsSend({ type: 'lobby_chat', msgType: 'text', message: text })) {
      input.value = '';
      input.focus();
    }
  }

  // ========== 房间分享（发送房间卡片，点击可进房）==========
  function sendRoom(roomId, roomName) {
    if (!roomId) return;
    wsSend({ type: 'lobby_chat', msgType: 'room', roomId: String(roomId), roomName: roomName || '' });
  }

  // 点击消息里的房间卡片 → 进房（复用大厅 joinRoom，含密码房/昵称弹窗逻辑）
  window.__lobbyChatJoinRoom = function (el) {
    if (!el) return;
    var roomId = el.getAttribute('data-room-id');
    var roomName = el.getAttribute('data-room-name') || '';
    if (!roomId) return;
    if (typeof window.joinRoom === 'function') {
      window.joinRoom(roomId, roomName);
    } else {
      toast('请在大厅页面打开房间');
    }
  };

  function toggleRoomPicker(show) {
    var picker = $('lobbyRoomPicker');
    if (!picker) return;
    var willShow = show != null ? show : picker.style.display === 'none';
    if (willShow) {
      var rooms = (window.allRooms || []).filter(function (r) {
        return r && r.id && !r.isClosed;   // 排除已关闭房间
      });
      if (rooms.length === 0) {
        picker.innerHTML = '<div class="lobby-room-picker-empty">暂无可分享的房间</div>';
      } else {
        picker.innerHTML = '<div class="lobby-room-picker-title">选择要分享的房间</div>' +
          rooms.map(function (r) {
            var cnt = (r.onlineCount != null ? r.onlineCount : 0) + '/' + (r.maxUsers || 6);
            return '<div class="lobby-room-picker-item" data-room-id="' + escapeHtml(r.id) +
              '" data-room-name="' + escapeHtml(r.name || '') + '">' +
              '<span class="lobby-room-picker-name">' + escapeHtml(r.name || r.id) + '</span>' +
              '<span class="lobby-room-picker-count">' + cnt + ' 人</span>' +
              '</div>';
          }).join('');
      }
      picker.style.display = 'block';
      // 绑定选择
      picker.querySelectorAll('.lobby-room-picker-item').forEach(function (item) {
        item.addEventListener('click', function () {
          sendRoom(item.getAttribute('data-room-id'), item.getAttribute('data-room-name'));
          picker.style.display = 'none';
        });
      });
    } else {
      picker.style.display = 'none';
    }
  }

  window.__lobbyChatToggleRoomPicker = function () { toggleRoomPicker(); };

  // ========== 图片发送（压缩为 dataURL 走 WS）==========
  function fileToCompressedDataURL(file, maxDim, quality) {
    maxDim = maxDim || 800;
    quality = quality || 0.75;
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('读取文件失败')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('图片解析失败')); };
        img.onload = function () {
          var w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            var scale = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          var dataUrl;
          try {
            dataUrl = canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', quality);
          } catch (e) {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function sendImage(file) {
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) { toast('只能发送图片文件'); return; }
    if (file.size > 10 * 1024 * 1024) { toast('图片太大，请选择 10MB 以内的图片'); return; }
    toast('图片处理中...');
    var dataUrl;
    try {
      dataUrl = await fileToCompressedDataURL(file);
    } catch (e) {
      toast('图片处理失败：' + e.message);
      return;
    }
    if (!dataUrl || dataUrl.length > 700000) {
      toast('图片压缩后仍然过大，请换一张较小的图片');
      return;
    }
    wsSend({ type: 'lobby_chat', msgType: 'image', image: dataUrl });
  }

  // ========== 语音录制与发送 ==========
  var recorder = null;
  var recordChunks = [];
  var recordStream = null;
  var recordTimer = null;
  var recordSeconds = 0;
  var recordCancelled = false;
  var isRecording = false;
  var MAX_RECORD_SECONDS = 60;
  var pendingTranscript = ''; // 本次录音的转写文本（随语音消息一起发出）

  function setRecordingUI(recording) {
    var bar = $('lobbyVoiceRecording');
    var btn = $('lobbyVoiceBtn');
    var input = $('lobbyChatInput');
    var sendBtn = $('lobbyChatSendBtn');
    var tools = document.querySelector('.lobby-chat-tools');
    if (bar) bar.style.display = recording ? 'flex' : 'none';
    if (btn) btn.classList.toggle('lobby-tool-btn-active', recording);
    // 录音时只保留录音条，隐藏工具栏/输入框/发送
    if (tools) tools.style.display = recording ? 'none' : 'flex';
    if (input) input.style.display = recording ? 'none' : '';
    if (sendBtn) sendBtn.style.display = recording ? 'none' : '';
  }

  function updateRecordTime() {
    var el = $('lobbyVoiceTime');
    if (el) el.textContent = formatDuration(recordSeconds);
  }

  async function startRecording() {
    if (isRecording) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('当前浏览器不支持语音录制');
      return;
    }
    try {
      recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      toast('无法访问麦克风，请检查权限设置');
      return;
    }

    recordChunks = [];
    recordCancelled = false;
    recordSeconds = 0;

    // 与录音并行启动浏览器语音识别（不支持的浏览器会静默跳过）
    startSpeechRecognition();

    var mimeType = '';
    var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    for (var i = 0; i < candidates.length; i++) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(candidates[i])) { mimeType = candidates[i]; break; }
    }
    try {
      recorder = mimeType ? new MediaRecorder(recordStream, { mimeType: mimeType }) : new MediaRecorder(recordStream);
    } catch (e) {
      toast('当前浏览器不支持语音录制');
      stopSpeechRecognition();
      stopStreamTracks();
      return;
    }

    recorder.ondataavailable = function (e) { if (e.data && e.data.size > 0) recordChunks.push(e.data); };
    recorder.onstop = onRecorderStopped;
    recorder.start();

    isRecording = true;
    setRecordingUI(true);
    updateRecordTime();
    recordTimer = setInterval(function () {
      recordSeconds++;
      updateRecordTime();
      if (recordSeconds >= MAX_RECORD_SECONDS) {
        // 到上限自动发送
        finishRecording(false);
      }
    }, 1000);
  }

  function stopStreamTracks() {
    if (recordStream) {
      recordStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      recordStream = null;
    }
  }

  // cancel=true 放弃；false 发送
  function finishRecording(cancel) {
    if (!isRecording) return;
    recordCancelled = cancel;
    isRecording = false;
    if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
    setRecordingUI(false);
    // 结束识别并取出最终文本（取消录音时随后丢弃）
    pendingTranscript = stopSpeechRecognition();
    try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (e) {}
    stopStreamTracks();
  }

  async function onRecorderStopped() {
    if (recordCancelled) { recordChunks = []; pendingTranscript = ''; return; }
    if (recordSeconds < 1) { toast('录音太短了'); recordChunks = []; pendingTranscript = ''; return; }

    var blob = new Blob(recordChunks, { type: (recorder && recorder.mimeType) || 'audio/webm' });
    recordChunks = [];
    if (blob.size < 500) { toast('录音太短了'); pendingTranscript = ''; return; }
    if (blob.size > 1500000) { toast('语音文件过大（限 60 秒）'); pendingTranscript = ''; return; }

    var transcript = pendingTranscript;
    pendingTranscript = '';

    toast('语音发送中...');
    try {
      var dataUrl = await new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = function () { reject(new Error('读取失败')); };
        fr.readAsDataURL(blob);
      });

      var resp = await fetch(API_BASE + '/lobby-chat/voice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + getToken()
        },
        body: JSON.stringify({ audio: dataUrl, duration: recordSeconds })
      });
      var result = await resp.json();
      if (result.code === 200 && result.data && result.data.url) {
        wsSend({
          type: 'lobby_chat',
          msgType: 'voice',
          mediaUrl: result.data.url,
          duration: result.data.duration || recordSeconds,
          // 浏览器识别的转写文本，服务端会过违规词过滤后随消息一起广播
          transcript: transcript
        });
      } else {
        toast(result.message || '语音发送失败');
      }
    } catch (e) {
      toast('语音发送失败：' + e.message);
    }
  }

  // ========== WS 消息监听 ==========
  function handleWsMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'lobby_chat') {
      if (!historyLoaded) return;
      appendMessages([msg]);
    } else if (msg.type === 'lobby_notification' || msg.type === 'lobby_error') {
      if (msg.message) toast(msg.message);
      // 刷屏禁言：禁用大厅输入框并显示倒计时，到期自动恢复；普通频率提示（muted=false）不禁用
      if (msg.muted) {
        setLobbyChatMuted(msg.remainSec || 0, !!msg.permanent);
      }
    } else if (msg.type === 'moderation_mute') {
      // 聊天审核全局禁言状态同步（连入大厅/进出房间/解封时由服务端推送）
      if (msg.muted) {
        setLobbyChatMuted(msg.remainSec || 0, !!msg.permanent);
      } else {
        clearLobbyChatMuted();
      }
    }
  }

  // 主动询问当前聊天审核全局禁言状态：进出房间/刷新后也能尽快恢复显示，无需等发言动作
  function askModerationStatus() {
    var ws = window.lobbyWsRef;
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify({ type: 'lobby_moderation_status' })); } catch (e) {}
    }
  }

  function bindWs(ws) {
    if (!ws || ws === boundWs) return;
    boundWs = ws;
    ws.addEventListener('message', function (e) {
      try { handleWsMessage(JSON.parse(e.data)); } catch (err) {}
    });
    askModerationStatus();
  }

  function watchWs() { bindWs(window.lobbyWsRef); }
  setInterval(watchWs, 2000);
  setInterval(askModerationStatus, 5000);

  // ========== 消息区右键菜单（加好友 / 查看信息 / 全选 / 复制 / 清空）==========
  var ctxMenu = null;
  var ctxTargetUserId = null; // 右键命中的消息所属用户（非自己、非游客时可用）

  function buildCtxMenu() {
    var menu = document.createElement('div');
    menu.className = 'lobby-context-menu';
    menu.style.display = 'none';
    document.body.appendChild(menu);
    return menu;
  }

  function hideCtxMenu() {
    if (ctxMenu) ctxMenu.style.display = 'none';
  }

  // 根据右键命中的消息元素，判断能否对该用户操作
  function resolveMsgTarget(msgEl) {
    if (!msgEl) return null;
    var uid = parseInt(msgEl.getAttribute('data-user-id'), 10);
    var isGuestMsg = msgEl.getAttribute('data-guest') === '1';
    if (isNaN(uid)) return null;
    var iAmGuest = localStorage.getItem('skyIsGuest') === 'true';
    var self = myUserId() != null && uid === myUserId();
    var isOther = !isGuestMsg && !self;
    return {
      userId: uid,
      canFriend: isOther && !iAmGuest, // 游客不能加好友；自己/对方是游客也不行
      canView: isOther                // "查看信息"只看别人
    };
  }

  function showCtxMenu(x, y, msgEl) {
    if (!ctxMenu) ctxMenu = buildCtxMenu();
    var target = resolveMsgTarget(msgEl);
    ctxTargetUserId = target ? target.userId : null;

    // 动态拼装菜单项
    var html = '';
    if (target && (target.canFriend || target.canView)) {
      var nick = (msgEl.querySelector('.lobby-msg-name') || {}).textContent || '该用户';
      if (target.canFriend) {
        html += '<div class="lobby-ctx-item" data-act="addfriend">🤝 加为好友</div>';
      }
      if (target.canView) {
        html += '<div class="lobby-ctx-item" data-act="userinfo">👤 查看信息</div>';
      }
      html += '<div class="lobby-ctx-sep"></div>';
      html += '<div class="lobby-ctx-note">' + escapeHtml(nick) + '</div>';
      html += '<div class="lobby-ctx-sep"></div>';
    }
    html +=
      '<div class="lobby-ctx-item" data-act="selectall">全选</div>' +
      '<div class="lobby-ctx-item" data-act="copy">复制</div>' +
      '<div class="lobby-ctx-sep"></div>' +
      '<div class="lobby-ctx-item lobby-ctx-item-danger" data-act="clear">清屏</div>';
    ctxMenu.innerHTML = html;

    ctxMenu.style.display = 'block';
    // 先显示再测量尺寸，防止超出视口
    var mw = ctxMenu.offsetWidth || 150;
    var mh = ctxMenu.offsetHeight || 160;
    if (x + mw > window.innerWidth - 8) x = window.innerWidth - mw - 8;
    if (y + mh > window.innerHeight - 8) y = window.innerHeight - mh - 8;
    ctxMenu.style.left = x + 'px';
    ctxMenu.style.top = y + 'px';
  }

  // ========== 加为好友 ==========
  async function addFriend(userId) {
    if (!userId) return;
    if (localStorage.getItem('skyIsGuest') === 'true') {
      toast('游客不能添加好友，请先注册登录');
      return;
    }
    var token = (typeof getCurrentToken === 'function') ? getCurrentToken() : (localStorage.getItem('skyToken') || '');
    try {
      var resp = await fetch(API_BASE + '/friends/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ friendId: userId })
      });
      var result = await resp.json();
      toast(result.code === 200 ? '好友请求已发送，等对方同意~' : (result.message || '添加失败'));
    } catch (e) {
      toast('网络错误，添加失败');
    }
  }

  // ========== 查看用户信息 ==========
  async function showUserInfo(userId) {
    if (!userId) return;
    var modal = document.createElement('div');
    modal.className = 'lobby-userinfo-overlay';
    modal.innerHTML =
      '<div class="lobby-userinfo-card">' +
      '  <button class="lobby-userinfo-close" type="button" aria-label="关闭">✕</button>' +
      '  <div class="lobby-userinfo-body"><div class="lobby-userinfo-loading">加载中…</div></div>' +
      '</div>';
    document.body.appendChild(modal);

    function close() { modal.remove(); }
    modal.addEventListener('click', function (e) {
      if (e.target === modal || e.target.closest('.lobby-userinfo-close')) close();
    });
    document.addEventListener('keydown', function escClose(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escClose); }
    });

    var token = (typeof getCurrentToken === 'function') ? getCurrentToken() : (localStorage.getItem('skyToken') || '');
    try {
      var resp = await fetch(API_BASE + '/user/info?userId=' + userId, {
        headers: token ? { 'Authorization': 'Bearer ' + token } : {}
      });
      var result = await resp.json();
      if (result.code !== 200 || !result.data) {
        modal.querySelector('.lobby-userinfo-body').innerHTML =
          '<div class="lobby-userinfo-loading">' + escapeHtml(result.message || '用户不存在') + '</div>';
        return;
      }
      renderUserInfo(modal.querySelector('.lobby-userinfo-body'), result.data);
    } catch (e) {
      modal.querySelector('.lobby-userinfo-body').innerHTML =
        '<div class="lobby-userinfo-loading">加载失败</div>';
    }
  }

  function renderUserInfo(body, u, closeModal) {
    var aUrl = avatarUrl(u.avatar);
    var avatar = aUrl
      ? '<img src="' + escapeHtml(aUrl) + '" alt="" onerror="__lobbyChatAvatarError(this)">'
      : AVATAR_PLACEHOLDER;
    var online = u.onlineStatus === 'online' || u.onlineStatus === '1';
    var regDate = u.createdAt ? String(u.createdAt).slice(0, 10) : '—';

    // 加好友按钮按好友关系显示
    var friendBtn = '';
    if (u.friendStatus === 'self') {
      friendBtn = '<button class="lobby-ui-btn" disabled>这是你自己</button>';
    } else if (u.friendStatus === 'accepted') {
      friendBtn = '<button class="lobby-ui-btn lobby-ui-btn-friend" disabled>✓ 已是好友</button>';
    } else if (u.friendStatus === 'pending_sent') {
      friendBtn = '<button class="lobby-ui-btn" disabled>好友申请已发送</button>';
    } else if (u.friendStatus === 'pending_received') {
      friendBtn = '<button class="lobby-ui-btn" disabled>对方已申请，去好友列表处理</button>';
    } else if (localStorage.getItem('skyIsGuest') === 'true') {
      friendBtn = '<button class="lobby-ui-btn" disabled>游客不可加好友</button>';
    } else {
      friendBtn = '<button class="lobby-ui-btn lobby-ui-btn-add" type="button">🤝 加为好友</button>';
    }

    body.innerHTML =
      '<div class="lobby-ui-top">' +
      '  <div class="lobby-ui-avatar">' + avatar +
      '    <span class="lobby-ui-online ' + (online ? 'on' : '') + '"></span>' +
      '  </div>' +
      '  <div class="lobby-ui-namebox">' +
      '    <div class="lobby-ui-name">' + escapeHtml(u.nickname) + '</div>' +
      '    <div class="lobby-ui-vip" style="color:' + escapeHtml(u.vipColor) + ';border-color:' + escapeHtml(u.vipColor) + '66;">' +
             escapeHtml(u.vipName) + '</div>' +
      '  </div>' +
      '</div>' +
      '<div class="lobby-ui-stats">' +
      '  <div class="lobby-ui-stat"><b>' + u.experience + '</b><span>经验值</span></div>' +
      '  <div class="lobby-ui-stat"><b>' + (u.vipLevel || 0) + '</b><span>消费等级</span></div>' +
      '  <div class="lobby-ui-stat"><b>' + (online ? '在线' : '离线') + '</b><span>状态</span></div>' +
      '</div>' +
      '<div class="lobby-ui-meta">' +
      '  <div class="lobby-ui-meta-row"><span>注册时间</span><span>' + regDate + '</span></div>' +
      (u.currentRoom ? '  <div class="lobby-ui-meta-row"><span>所在房间</span><span>' + escapeHtml(u.currentRoom) + '</span></div>' : '') +
      '</div>' +
      '<div class="lobby-ui-actions">' + friendBtn + '</div>';

    var addBtn = body.querySelector('.lobby-ui-btn-add');
    if (addBtn) {
      addBtn.addEventListener('click', async function () {
        addBtn.disabled = true;
        addBtn.textContent = '发送中…';
        var token = (typeof getCurrentToken === 'function') ? getCurrentToken() : (localStorage.getItem('skyToken') || '');
        try {
          var resp = await fetch(API_BASE + '/friends/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ friendId: u.userId })
          });
          var result = await resp.json();
          if (result.code === 200) {
            addBtn.textContent = '✓ 申请已发送';
            addBtn.disabled = true;
            addBtn.classList.remove('lobby-ui-btn-add');
            toast('好友请求已发送，等对方同意~');
          } else {
            addBtn.disabled = false;
            addBtn.textContent = '🤝 加为好友';
            toast(result.message || '添加失败');
          }
        } catch (e) {
          addBtn.disabled = false;
          addBtn.textContent = '🤝 加为好友';
          toast('网络错误，添加失败');
        }
      });
    }
  }

  // 全选：用 Range 选中消息区全部文本
  function selectAllMessages() {
    var box = $('lobbyChatMessages');
    if (!box) return;
    var range = document.createRange();
    range.selectNodeContents(box);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    box.focus && box.focus();
  }

  // 复制：有选中文本复制选区，否则复制全部消息纯文本
  async function copyMessages() {
    var box = $('lobbyChatMessages');
    if (!box) return;
    var sel = window.getSelection();
    var selText = sel && sel.toString().trim();

    var text = '';
    if (selText) {
      // 选区在消息区内才用选区文本
      if (box.contains(sel.anchorNode) || box.contains(sel.focusNode)) {
        text = sel.toString();
      }
    }
    if (!text) {
      var lines = [];
      box.querySelectorAll('.lobby-msg').forEach(function (el) {
        var name = (el.querySelector('.lobby-msg-name') || {}).textContent || '';
        var time = (el.querySelector('.lobby-msg-time') || {}).textContent || '';
        var body = '';
        if (el.querySelector('.lobby-msg-image-wrap')) {
          body = '[图片]';
        } else if (el.querySelector('.lobby-voice-bubble')) {
          var dur = (el.querySelector('.lobby-voice-dur') || {}).textContent || '';
          body = '[语音 ' + dur + ']';
        } else if (el.querySelector('.lobby-room-card')) {
          var rn = (el.querySelector('.lobby-room-card-name') || {}).textContent || '';
          body = '[房间] ' + rn;
        } else {
          var t = el.querySelector('.lobby-msg-text');
          if (t) body = t.innerText || t.textContent || '';
        }
        lines.push((time ? '[' + time + '] ' : '') + (name ? name + ': ' : '') + body);
      });
      text = lines.join('\n');
    }

    if (!text.trim()) { toast('暂无可复制的内容'); return; }
    try {
      await navigator.clipboard.writeText(text);
      toast('已复制');
    } catch (e) {
      // 降级：execCommand
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;left:0;top:0;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('已复制'); }
      catch (err) { toast('复制失败'); }
      ta.remove();
    }
  }

  // 清空：记录当前最大消息 id 到本地（持久化，刷新后只加载该 id 之后的新消息）。
  // 不清数据库、不影响其他用户——聊天是公屏公共记录，"清空"仅对自己浏览器生效
  function clearMessages() {
    var box = $('lobbyChatMessages');
    if (!box) return;
    // 找出当前消息区最大消息 id 作为清空位点
    var maxId = getClearMarker();
    box.querySelectorAll('.lobby-msg[data-id]').forEach(function (el) {
      var id = parseInt(el.getAttribute('data-id'), 10);
      if (!isNaN(id) && id > maxId) maxId = id;
    });
    if (maxId > 0) setClearMarker(maxId);

    box.innerHTML = '<div class="lobby-chat-empty">消息已清空，新消息会显示在这里</div>';
    renderedIds.clear();
    toast('聊天记录已清空');
  }

  function initCtxMenu() {
    var box = $('lobbyChatMessages');
    if (!box) return;

    box.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      // 命中具体消息时传入消息元素（用于"加为好友/查看信息"）；图片/语音上右键也能唤起
      var msgEl = e.target.closest ? e.target.closest('.lobby-msg') : null;
      showCtxMenu(e.clientX, e.clientY, msgEl);
    });

    document.addEventListener('click', function (e) {
      if (ctxMenu && ctxMenu.style.display === 'block' && !ctxMenu.contains(e.target)) {
        hideCtxMenu();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideCtxMenu();
    });
    // 滚动/右键他处时关闭
    box.addEventListener('scroll', hideCtxMenu);
    window.addEventListener('resize', hideCtxMenu);

    if (!ctxMenu) ctxMenu = buildCtxMenu();
    ctxMenu.addEventListener('click', function (e) {
      var item = e.target.closest('.lobby-ctx-item');
      if (!item) return;
      var act = item.getAttribute('data-act');
      var uid = ctxTargetUserId;
      hideCtxMenu();
      if (act === 'selectall') selectAllMessages();
      else if (act === 'copy') copyMessages();
      else if (act === 'clear') clearMessages();
      else if (act === 'addfriend' && uid) addFriend(uid);
      else if (act === 'userinfo' && uid) showUserInfo(uid);
    });
  }

  // ========== 初始化 ==========
  function init() {
    loadAnnouncement();
    loadHistory();
    watchWs();
    initCtxMenu();

    var btn = $('lobbyChatSendBtn');
    var input = $('lobbyChatInput');
    if (btn) btn.addEventListener('click', sendText);
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); sendText(); }
      });
    }

    // 图片选择
    var imgInput = $('lobbyChatImageInput');
    if (imgInput) {
      imgInput.addEventListener('change', function () {
        if (imgInput.files && imgInput.files[0]) sendImage(imgInput.files[0]);
        imgInput.value = '';
      });
    }

    // 语音：点击开始 / 录音中点按钮无效（用录音条上的按钮控制）
    var voiceBtn = $('lobbyVoiceBtn');
    if (voiceBtn) {
      voiceBtn.addEventListener('click', function () {
        if (!isRecording) startRecording();
      });
    }
    var voiceSendBtn = $('lobbyVoiceSendBtn');
    if (voiceSendBtn) voiceSendBtn.addEventListener('click', function () { finishRecording(false); });
    var voiceCancelBtn = $('lobbyVoiceCancelBtn');
    if (voiceCancelBtn) voiceCancelBtn.addEventListener('click', function () { finishRecording(true); });

    // 房间分享：点击按钮弹出房间选择面板
    var roomBtn = $('lobbyRoomBtn');
    if (roomBtn) {
      roomBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleRoomPicker();
      });
    }
    // 点击面板外部关闭
    document.addEventListener('click', function (e) {
      var picker = $('lobbyRoomPicker');
      if (picker && picker.style.display === 'block' &&
          !picker.contains(e.target) && e.target !== roomBtn &&
          !(roomBtn && roomBtn.contains(e.target))) {
        picker.style.display = 'none';
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) loadAnnouncement();
      // 离开页面时放弃录音，释放麦克风；同时停止语音播放
      if (document.hidden) {
        if (isRecording) finishRecording(true);
        stopVoice();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
