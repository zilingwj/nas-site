// chat-toolbar.js - 聊天工具栏与历史记录模块

const CHAT_HISTORY_KEY = 'sky_chat_history';
const MAX_HISTORY = 10; // 最多保存100条消息

async function saveChatMessage(nickname, message, isMe, isSystem, image) {
  try {
    const roomName = window.currentRoomName || 'default';
    const key = CHAT_HISTORY_KEY + '_' + roomName;
    let history = JSON.parse(localStorage.getItem(key) || '[]');

    history.push({
      nickname: nickname,
      message: message,
      isMe: isMe,
      isSystem: isSystem,
      image: image || null,
      timestamp: Date.now()
    });

    // 只保留最近 MAX_HISTORY 条消息
    if (history.length > MAX_HISTORY) {
      history = history.slice(-MAX_HISTORY);
    }

    localStorage.setItem(key, JSON.stringify(history));
    
    // 注册用户同步保存到数据库（按房间区分）
    const token = localStorage.getItem('skyToken');
    const isGuest = localStorage.getItem('skyIsGuest') === 'true';
    
    if (token && !isGuest) {
      try {
        await fetch('/sky/api/auth/save-settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + token
          },
          body: JSON.stringify({ chatHistoryRoom: roomName, chatHistoryMessages: history })
        });
      } catch (e) {
        console.error('[聊天记录] 保存到数据库失败:', e);
      }
    }
  } catch(e) {
    console.error('[聊天记录] 保存失败:', e);
  }
}

async function loadChatHistory() {
  try {
    const roomName = window.currentRoomName || 'default';
    const key = CHAT_HISTORY_KEY + '_' + roomName;
    
    let history = JSON.parse(localStorage.getItem(key) || '[]');
    
    // 注册用户从数据库加载历史记录
    const token = localStorage.getItem('skyToken');
    const isGuest = localStorage.getItem('skyIsGuest') === 'true';
    
    if (token && !isGuest) {
      try {
        const response = await fetch('/sky/api/auth/get-settings', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        const result = await response.json();
        
        if (result.code === 200 && result.data && result.data.chatHistory) {
          const dbData = result.data.chatHistory;
          // 数据库存储格式为 { roomName: [messages] } 的对象
          let dbHistory = null;
          if (Array.isArray(dbData)) {
            // 兼容旧格式（扁平数组，无房间区分）
            dbHistory = dbData;
          } else if (dbData && typeof dbData === 'object') {
            dbHistory = dbData[roomName] || [];
          }
          if (dbHistory && dbHistory.length > history.length) {
            history = dbHistory;
            localStorage.setItem(key, JSON.stringify(history));
          }
        }
      } catch (e) {
        console.error('[聊天记录] 从数据库加载失败:', e);
      }
    }

    const container = document.getElementById('chatMessages');
    if (!container) return;

    // 绑定图片灯箱点击（历史消息中的图片同样可点击放大）
    bindChatImageLightbox(container);

    // 清空现有消息
    container.innerHTML = '';

    // 显示历史消息（直接插入 DOM，不调用 appendChat，避免触发 TTS 朗读）
    history.forEach(item => {
      const div = document.createElement('div');
      div.className = `chat-message ${item.isMe ? 'me' : ''} ${item.isSystem ? 'system-msg' : ''}`;
      const imgHtml = item.image ? `<img class="chat-image" src="${item.image}" alt="图片">` : '';
      if (item.isSystem) {
        div.innerHTML = `<div class="msg-text">${imgHtml || renderEmoticons(escapeHtml(item.message))}</div>`;
      } else {
        const textHtml = imgHtml || renderEmoticons(escapeHtml(item.message || ''));
        div.innerHTML = `
          <div class="msg-nickname">${escapeHtml(item.nickname || '')}：</div>
          <div class="msg-text">${textHtml}</div>
        `;
      }
      container.appendChild(div);
    });

    // 滚动到底部
    requestAnimationFrame(() => {
      const wrapper = document.getElementById('chatMessagesWrapper');
      if (wrapper) { wrapper.scrollTop = wrapper.scrollHeight; }
      else if (container) { container.scrollTop = container.scrollHeight; }
    });

    // 二次确保滚动到底部（处理异步内容渲染）
    setTimeout(() => {
      const w = document.getElementById('chatMessagesWrapper');
      if (w) { w.scrollTop = w.scrollHeight; }
      else if (container) { container.scrollTop = container.scrollHeight; }
    }, 100);

  } catch(e) {
    console.error('[聊天记录] 加载失败:', e);
  }
}

function clearChatHistory() {
  SkyConfirm.show('确定要清空聊天记录吗？', '确认', { danger: true }).then(function(ok) {
    if (!ok) return;
    _doClearChat();
  });
}

function _doClearChat() {
  try {
    const roomName = window.currentRoomName || 'default';
    const key = CHAT_HISTORY_KEY + '_' + roomName;
    localStorage.removeItem(key);

    // 清空当前显示的聊天消息
    const container = document.getElementById('chatMessages');
    if (container) {
      container.innerHTML = '';
    }

  } catch(e) {
    console.error('[聊天记录] 清空失败:', e);
  }
}

// ===== 私聊功能 =====

/**
 * 解析消息中的 @提及
 * 返回 { isPrivate, target, cleanMessage }
 * - isPrivate: 是否为私聊消息（含@）
 * - target: @的目标昵称（无@则为null）
 * - cleanMessage: 去掉@部分后的正文
 */
function parsePrivateChat(message) {
  const match = message.match(/^@(\S{1,20})\s+(.+)$/s);
  if (match) {
    return { isPrivate: true, target: match[1], cleanMessage: match[2].trim() };
  }
  return { isPrivate: false, target: null, cleanMessage: message };
}

/**
 * 判断当前用户是否应该看到这条私聊消息
 */
function shouldShowPrivateMsg(senderNickname, targetNickname) {
  const myNick = window.nickname || localStorage.getItem('skyNickname') || '';
  // 发送者自己发的 → 显示
  // @的目标是我 → 显示
  // 其他情况 → 隐藏
  return senderNickname === myNick || targetNickname === myNick;
}

// ===== @ 联想选择器 =====

let atMentionPanel = null;
let atMentionItems = [];
let atActiveIndex = -1;
let atTriggerPos = -1; // @ 在输入框中的位置

/**
 * 获取当前房间在线用户列表（排除自己）
 */
function getOnlineUsers() {
  const users = [];
  const myNick = window.nickname || localStorage.getItem('skyNickname') || '';
  // peersData 是 room.js 中定义的全局 Map
  if (typeof peersData !== 'undefined' && peersData instanceof Map) {
    peersData.forEach((data, peerId) => {
      if (data.nickname && data.nickname !== myNick) {
        users.push({ nickname: data.nickname, peerId: peerId });
      }
    });
  }
  return users;
}

/**
 * 创建/更新 @ 联想浮层
 */
function showAtMentionPanel(input, query) {
  let panel = document.getElementById('atMentionPanel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'atMentionPanel';
    panel.className = 'at-mention-panel';
    document.body.appendChild(panel);
    atMentionPanel = panel;
  }

  const users = getOnlineUsers();
  // 按查询关键词过滤
  const filtered = query
    ? users.filter(u => u.nickname.toLowerCase().includes(query.toLowerCase()))
    : users;

  if (filtered.length === 0) {
    hideAtMentionPanel();
    return;
  }

  atMentionItems = filtered;
  atActiveIndex = 0;

  panel.innerHTML = filtered.map((u, i) => `
    <div class="at-mention-item ${i === 0 ? 'active' : ''}" data-index="${i}" data-nickname="${u.nickname}">
      <span class="at-mention-avatar">${String.fromCodePoint(0x1F464)}</span>
      <span class="at-mention-name">${escapeHtml(u.nickname)}</span>
    </div>
  `).join('');

  // 定位：输入框正上方
  const rect = input.getBoundingClientRect();
  panel.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
  panel.style.left = rect.left + 'px';
  panel.style.minWidth = Math.max(rect.width, 200) + 'px';
  panel.style.display = 'block';

  // 点击事件
  panel.querySelectorAll('.at-mention-item').forEach(el => {
    el.addEventListener('click', () => selectAtMention(input, el.dataset.nickname));
    el.addEventListener('mouseenter', () => setAtActiveItem(parseInt(el.dataset.index)));
  });
}

/**
 * 隐藏 @ 联想浮层
 */
function hideAtMentionPanel() {
  const panel = document.getElementById('atMentionPanel');
  if (panel) {
    panel.style.display = 'none';
  }
  atMentionItems = [];
  atActiveIndex = -1;
  atTriggerPos = -1;
}

/**
 * 设置高亮项
 */
function setAtActiveItem(index) {
  if (index < 0 || index >= atMentionItems.length) return;
  atActiveIndex = index;
  const panel = document.getElementById('atMentionPanel');
  if (!panel) return;
  panel.querySelectorAll('.at-mention-item').forEach((el, i) => {
    el.classList.toggle('active', i === index);
  });
}

/**
 * 选中某个用户，替换输入框中的 @ 为 @昵称 
 */
function selectAtMention(input, nickname) {
  if (atTriggerPos < 0) { hideAtMentionPanel(); return; }
  const before = input.value.substring(0, atTriggerPos);
  const after = input.value.substring(input.selectionStart || input.value.length);
  input.value = before + '@' + nickname + ' ';
  hideAtMentionPanel();
  input.focus();
  // 光标移到末尾
  input.setSelectionRange(input.value.length, input.value.length);
}

/**
 * 初始化输入框 @ 联想监听
 */
function initAtMention() {
  const input = document.getElementById('chatInput');
  if (!input) return;

  input.addEventListener('input', () => {
    const val = input.value;
    const pos = input.selectionStart ?? val.length;

    // 找光标前最近的 @ 位置
    let atIdx = -1;
    for (let i = pos - 1; i >= 0; i--) {
      if (val[i] === '@') { atIdx = i; break; }
      // 遇到空格就中断（@ 必须在词首）
      if (val[i] === ' ') break;
    }

    if (atIdx >= 0 && (pos === atIdx + 1 || val.substring(atIdx + 1, pos).trim() === '' || !val.substring(atIdx + 1, pos).includes(' '))) {
      atTriggerPos = atIdx;
      const query = val.substring(atIdx + 1, pos);
      showAtMentionPanel(input, query);
    } else {
      hideAtMentionPanel();
    }
  });

  // 键盘导航
  input.addEventListener('keydown', (e) => {
    const panel = document.getElementById('atMentionPanel');
    if (!panel || panel.style.display === 'none') return;

    switch(e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setAtActiveItem((atActiveIndex + 1) % atMentionItems.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setAtActiveItem((atActiveIndex - 1 + atMentionItems.length) % atMentionItems.length);
        break;
      case 'Enter':
      case 'Tab':
        e.preventDefault();
        if (atMentionItems[atActiveIndex]) {
          selectAtMention(input, atMentionItems[atActiveIndex].nickname);
        }
        break;
      case 'Escape':
        e.preventDefault();
        hideAtMentionPanel();
        break;
    }
  });

  // @提及面板仅通过输入框逻辑（Escape/选中/清空）关闭，不再支持点击外部关闭
}

// ===== 图片发送功能 =====

// 一次性注入图片消息 / 灯箱 / 按钮样式（兼容 room.html 与 mobile.html 不同样式表）
function ensureChatImageStyles() {
  if (document.getElementById('chatImageStyles')) return;
  const style = document.createElement('style');
  style.id = 'chatImageStyles';
  style.textContent = `
.chat-image-btn {
  background: rgba(255,255,255,0.12);
  border: 1px solid rgba(255,255,255,0.2);
  color: #fff;
  border-radius: 8px;
  cursor: pointer;
  font-size: 18px;
  padding: 0 10px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.chat-image-btn:active { background: rgba(255,255,255,0.22); }
.chat-image-btn svg { display: block; width: 20px; height: 20px; }
.chat-message .msg-text .chat-image {
  display: block;
  max-width: min(220px, 55vw);
  max-height: 260px;
  width: auto;
  height: auto;
  border-radius: 8px;
  margin: 2px 0 0;
  cursor: zoom-in;
  border: 1px solid rgba(255,255,255,0.2);
  object-fit: cover;
}
.chat-image-lightbox {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.88);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 99999;
  padding: 20px;
}
.chat-image-lightbox.open { display: flex; }
.chat-image-lightbox img {
  max-width: 92vw;
  max-height: 92vh;
  border-radius: 10px;
  box-shadow: 0 10px 50px rgba(0,0,0,0.7);
  cursor: default;
}
.chat-image-lightbox .lb-close {
  position: absolute;
  top: 18px;
  right: 22px;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: rgba(255,255,255,0.15);
  color: #fff;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.chat-image-lightbox .lb-close:hover { background: rgba(255,255,255,0.3); }
.chat-history-image {
  max-width: 140px;
  max-height: 140px;
  border-radius: 8px;
  margin-top: 6px;
  display: block;
  border: 1px solid rgba(255,255,255,0.15);
  cursor: zoom-in;
}
`;
  document.head.appendChild(style);
}

// 将图片文件压缩为 dataURL（限制最大尺寸与体积，避免 WebSocket 负载过大）
function fileToCompressedDataURL(file, maxDim, quality) {
  maxDim = maxDim || 1024;
  quality = (typeof quality === 'number') ? quality : 0.82;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const scale = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl;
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

function chatImageError(msgText) {
  if (window.SkyAlert && typeof SkyAlert.show === 'function') {
    SkyAlert.show(msgText, '提示');
  } else {
    alert(msgText);
  }
}

async function sendChatImage(file) {
  ensureChatImageStyles();
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    chatImageError('只能发送图片文件');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    chatImageError('图片太大，请选择 10MB 以内的图片');
    return;
  }
  let dataUrl;
  try {
    dataUrl = await fileToCompressedDataURL(file);
  } catch (e) {
    chatImageError('图片处理失败：' + e.message);
    return;
  }
  if (!dataUrl || dataUrl.length > 2500000) {
    chatImageError('图片压缩后仍然过大，请换一张较小的图片');
    return;
  }
  send({ type: 'chat', isImage: true, image: dataUrl, message: '' });
}

function openChatImagePicker() {
  ensureChatImageStyles();
  const input = document.getElementById('chatImageInput');
  if (input) input.click();
}

function handleChatImageSelect(event) {
  const input = event.target;
  if (input.files && input.files[0]) {
    sendChatImage(input.files[0]);
  }
  input.value = '';
}

// 图片点击放大（灯箱）
let _chatImageLightbox = null;
let _chatImageLightboxBound = false;

function bindChatImageLightbox(container) {
  if (_chatImageLightboxBound || !container) return;
  _chatImageLightboxBound = true;
  container.addEventListener('click', (e) => {
    const t = e.target;
    if (t && t.classList && t.classList.contains('chat-image')) {
      openChatImageLightbox(t.getAttribute('src'));
    }
  });
}

function openChatImageLightbox(src) {
  ensureChatImageStyles();
  if (!_chatImageLightbox) {
    _chatImageLightbox = document.createElement('div');
    _chatImageLightbox.id = 'chatImageLightbox';
    _chatImageLightbox.className = 'chat-image-lightbox';
    _chatImageLightbox.innerHTML = '<button class="lb-close" title="关闭">✕</button><img alt="图片预览">';
    // 灯箱仅通过右上角 ✕ 按钮关闭，不再支持点击任意处关闭
    _chatImageLightbox.querySelector('.lb-close').addEventListener('click', () => {
      _chatImageLightbox.classList.remove('open');
    });
    document.body.appendChild(_chatImageLightbox);
  }
  const img = _chatImageLightbox.querySelector('img');
  if (img) img.src = src || '';
  _chatImageLightbox.classList.add('open');
}

// DOMReady 后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAtMention);
} else {
  initAtMention();
}

// ===== AI 聊天 =====

const AI_APPID = '03408fa82f8d4398bd37dd5591014c78';
const AI_API = 'https://api.sizhi.com/chat';
let aiActiveRequest = null; // 当前活跃的 AI 请求 AbortController
let aiPanelContent = '';     // 累计的 AI 回复内容

/** 生成唯一用户标识 */
function getAiUserId() {
  const nick = window.nickname || localStorage.getItem('skyNickname') || 'anonymous';
  const room = window.currentRoomName || 'default';
  return encodeURIComponent(`${room}_${nick}`);
}

/** 显示 AI 回复面板 */
function showAiPanel() {
  const overlay = document.getElementById('aiModalOverlay');
  if (!overlay) return;
  overlay.style.display = 'flex';
  const body = document.getElementById('aiResponseBody');
  if (body) {
    body.innerHTML = '<div class="ai-loading"><span class="ai-dot"></span><span class="ai-dot"></span><span class="ai-dot"></span></div>';
  }
  const shareBtn = document.getElementById('aiShareBtn');
  if (shareBtn) shareBtn.disabled = true;
  aiPanelContent = '';
}

/** 隐藏 AI 回复弹窗 */
function hideAiPanel() {
  const overlay = document.getElementById('aiModalOverlay');
  if (overlay) overlay.style.display = 'none';
  if (aiActiveRequest) {
    aiActiveRequest.abort();
    aiActiveRequest = null;
  }
  aiPanelContent = '';
}

/** 流式获取 AI 回复 */
async function streamAiResponse(question) {
  showAiPanel();

  const body = document.getElementById('aiResponseBody');
  if (!body) return;

  aiActiveRequest = new AbortController();

  try {
    const url = `${AI_API}?appid=${AI_APPID}&userid=${getAiUserId()}&spoken=${encodeURIComponent(question)}&stream=true`;
    const resp = await fetch(url, { signal: aiActiveRequest.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let firstChunk = true;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // 解析 SSE 数据块
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // 最后一段可能不完整

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        const jsonStr = trimmed.substring(5).trim();
        if (!jsonStr) continue;

        try {
          const data = JSON.parse(jsonStr);
          if (data.data && data.data.info && data.data.info.text) {
            let text = data.data.info.text;
            text = text.replace(/思知/g, '光遇AI');

            if (firstChunk) {
              // 清空加载状态
              firstChunk = false;
            }

            aiPanelContent += text;
            body.innerHTML = renderEmoticons(escapeHtml(aiPanelContent));

            // 滚动到底部
            body.scrollTop = body.scrollHeight;
          }
        } catch (e) { /* 跳过解析失败的 chunk */ }
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    body.innerHTML = `<span class="ai-error">❌ AI 请求失败: ${escapeHtml(err.message)}</span>`;
  } finally {
    aiActiveRequest = null;
    // 启用分享按钮
    const shareBtn = document.getElementById('aiShareBtn');
    if (shareBtn) shareBtn.disabled = false;
  }
}

/** 将 AI 回复分享到房间聊天 */
function shareAiToRoom() {
  if (!aiPanelContent) return;
  const finalText = '🤖 AI: ' + aiPanelContent;
  send({ type: 'chat', message: finalText });
  hideAiPanel();
}

// ===== 聊天输入框禁言状态管理（单一数据源：仅由 WebSocket 禁言/解禁消息驱动）=====
// 只禁用输入框本身与发送按钮，不禁用工具栏（表情/礼物/图片等入口保持可用）
let chatMuteTimer = null;

function _getChatInputEls() {
  const input = document.getElementById('chatInput');
  if (!input) return null;
  const row = input.closest('.chat-input-row') || input.parentElement;
  const btn = row ? row.querySelector('button') : null;
  return { input, btn };
}

function _formatMuteRemain(sec) {
  sec = Math.max(0, Math.floor(sec));
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return m ? (h + ' 小时 ' + m + ' 分') : (h + ' 小时');
  }
  if (sec >= 60) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return s ? (m + ' 分 ' + s + ' 秒') : (m + ' 分钟');
  }
  return sec + ' 秒';
}

function _clearChatMuteTimer() {
  if (chatMuteTimer) { clearInterval(chatMuteTimer); chatMuteTimer = null; }
}

/**
 * 进入禁言态：禁用输入框+发送按钮，placeholder 显示剩余时间倒计时，到期自动恢复
 * @param {number} remainSec 剩余秒数（permanent 为 true 时忽略）
 * @param {boolean} permanent 是否永久禁言（不自动恢复）
 * @param {string} [customText] 自定义禁言提示文案（如房主手动禁言）
 */
function setChatInputMuted(remainSec, permanent, customText) {
  const els = _getChatInputEls();
  if (!els) return;
  const { input, btn } = els;
  _clearChatMuteTimer();
  // 记住原始 placeholder，解封时恢复
  if (!input.dataset.normalPlaceholder) {
    input.dataset.normalPlaceholder = input.getAttribute('placeholder') || '发送消息...';
  }
  input.disabled = true;
  try { input.blur(); } catch (e) {}
  if (btn) btn.disabled = true;
  input.classList.add('chat-input-muted');
  if (btn) btn.classList.add('chat-input-muted');

  if (permanent) {
    input.placeholder = customText || '🔇 你已被永久禁言';
    return;
  }
  let remain = Math.max(1, Math.floor(Number(remainSec) || 0));
  const tick = () => {
    if (remain <= 0) { clearChatInputMuted(); return; }
    input.placeholder = '🔇 已被禁言，剩余 ' + _formatMuteRemain(remain);
    remain--;
  };
  tick();
  chatMuteTimer = setInterval(tick, 1000);
}

/** 解除禁言态：恢复输入框、发送按钮与原始 placeholder */
function clearChatInputMuted() {
  _clearChatMuteTimer();
  const els = _getChatInputEls();
  if (!els) return;
  const { input, btn } = els;
  input.disabled = false;
  if (btn) btn.disabled = false;
  input.classList.remove('chat-input-muted');
  if (btn) btn.classList.remove('chat-input-muted');
  input.setAttribute('placeholder', input.dataset.normalPlaceholder || '发送消息...');
}

window.setChatInputMuted = setChatInputMuted;
window.clearChatInputMuted = clearChatInputMuted;

function sendChat() {
  const input = document.getElementById('chatInput');
  if(!input) return;
  // 禁言双保险：UI 已 disabled，这里再拦一层（回车键/脚本调用均无法发送）
  if (input.disabled) return;
  const text = input.value.trim();
  if (!text) return;

  // ===== 检测 #ai 命令 =====
  const aiMatch = text.match(/^#ai\s+(.+)$/is);
  if (aiMatch) {
    const question = aiMatch[1].trim();
    // 在聊天区显示提示消息（仅自己可见的上下文提示）
    const myNick = window.nickname || localStorage.getItem('skyNickname') || '';
    appendChat(myNick, '🤖 #ai ' + question, true, false);
    input.value = '';
    streamAiResponse(question);
    return;
  }

  send({ type: 'chat', message: text });
  input.value = '';
}

/** 构建用户标签HTML（等级、消费等级、房主/管理） */
function buildUserBadges(senderData) {
  if (!senderData || !senderData.nickname) return '';
  const parts = [];
  // 经验等级 LV
  const level = senderData.level || 1;
  parts.push(`<span class="chat-badge chat-badge-level">LV${level}</span>`);
  // 房主/管理 标签
  if (senderData.isOwner) {
    parts.push(`<span class="chat-badge chat-badge-owner">房主</span>`);
  } else if (senderData.isAdmin) {
    parts.push(`<span class="chat-badge chat-badge-admin">管理</span>`);
  }
  // 消费等级（排除默认的"普通用户"等级）
  if (senderData.vipLevel > 1 && senderData.vipTitle) {
    var vipColor = (window.vipLevelColorMap && window.vipLevelColorMap[senderData.vipLevel]) || null;
    if (vipColor) {
      parts.push(`<span class="chat-badge" style="background:${vipColor};color:#fff;">${senderData.vipTitle}</span>`);
    } else {
      parts.push(`<span class="chat-badge chat-badge-vip">${senderData.vipTitle}</span>`);
    }
  }
  return parts.join('');
}

// ===== 进入房间时的安全提示（仅本地渲染，不入库、不朗读） =====
const SAFETY_NOTICE_SENDER = '星空小助手';
const SAFETY_NOTICE_TEXT = '温馨提示：请保护好个人隐私，切勿向陌生人透露密码、验证码、手机号等信息；谨防来源不明的链接与二维码，请勿点击或扫描，谨防上当受骗。';

/** 在聊天流中追加入一条安全提示消息，样式与普通用户发言一致 */
function appendSafetyNotice() {
  const container = document.getElementById('chatMessages');
  if (!container || container.querySelector('.notice-msg')) return;
  const div = document.createElement('div');
  div.className = 'chat-message notice-msg';
  div.innerHTML =
    '<span class="msg-nickname">' + escapeHtml(SAFETY_NOTICE_SENDER) + '</span>' +
    '<span class="msg-text">' + renderEmoticons(escapeHtml(SAFETY_NOTICE_TEXT)) + '</span>';
  container.appendChild(div);

  const wrapper = document.getElementById('chatMessagesWrapper');
  requestAnimationFrame(() => {
    if (wrapper) wrapper.scrollTop = wrapper.scrollHeight;
    else container.scrollTop = container.scrollHeight;
  });
}

function appendChat(nickname, message, isMe, isSystem, isSubtitle, senderData, isImage, imageUrl) {
  // 图片消息标记
  const isImageMsg = isImage === true && !!imageUrl;
  const chatImgHtml = isImageMsg ? `<img class="chat-image" src="${imageUrl}" alt="图片">` : '';

  // 只保存用户发言，不保存系统消息（进出房间、操作提示等）
  if (!isSystem) {
    saveChatMessage(nickname, message, isMe, isSystem, isImageMsg ? imageUrl : null);
  }

  const container = document.getElementById('chatMessages');
  const wrapper = document.getElementById('chatMessagesWrapper');
  if(!container) return;

  // 绑定图片灯箱点击（委托监听，只绑定一次）
  bindChatImageLightbox(container);

  // ===== 字幕消息处理：显示在字幕区域 =====
  const isSubtitleMsg = isSubtitle || message.startsWith('【字幕】');
  if (isSubtitleMsg) {
    const cleanMessage = message.replace('【字幕】', '');
    appendSubtitle(nickname, cleanMessage);
    // 字幕消息不朗读
    if (window.TTS && TTS.skipChat) {
      TTS.skipChat();
    }
    return; // 字幕消息不再显示在聊天区域
  }

  // ===== 私聊过滤 =====
  if (!isMe && !isSystem) {
    const parsed = parsePrivateChat(message);
    if (parsed.isPrivate) {
      if (!shouldShowPrivateMsg(nickname, parsed.target)) {
        // 不是发给我的私聊消息，直接跳过不显示
        return;
      }
      // 是发给我的私聊，用高亮样式显示
      const div = document.createElement('div');
      div.className = 'chat-message private-msg';
      div.innerHTML = `
        <div class="msg-nickname private-label">🔒 ${nickname} 悄悄对你说</div>
        <div class="msg-text">${renderEmoticons(escapeHtml(parsed.cleanMessage))}</div>
      `;
      container.appendChild(div);
    } else {
      // 普通公聊消息
      const badges = buildUserBadges(senderData || {});
      const div = document.createElement('div');
      div.className = `chat-message ${isMe ? 'me' : ''}`;
      div.innerHTML = `
        <span class="msg-nickname">${badges}${escapeHtml(nickname)}：</span>
        <span class="msg-text">${isImageMsg ? chatImgHtml : renderEmoticons(escapeHtml(message))}</span>
      `;
      container.appendChild(div);
    }
  } else if (isSystem) {
    const div = document.createElement('div');
    div.className = 'chat-message system-msg';
    div.innerHTML = `<div class="msg-text">${renderEmoticons(escapeHtml(message))}</div>`;
    container.appendChild(div);
  } else {
    // 自己发的消息（含私聊），始终显示
    const parsed = parsePrivateChat(message);
    const div = document.createElement('div');
    div.className = `chat-message me`;
    if (parsed.isPrivate) {
      div.innerHTML = `
        <div class="msg-nickname private-label">🔒 你悄悄对 ${parsed.target} 说</div>
        <div class="msg-text">${renderEmoticons(escapeHtml(parsed.cleanMessage))}</div>
      `;
    } else {
      const badges = buildUserBadges(senderData || {});
      div.innerHTML = `
        <span class="msg-nickname">${badges}${escapeHtml(nickname)}：</span>
        <span class="msg-text">${isImageMsg ? chatImgHtml : renderEmoticons(escapeHtml(message))}</span>
      `;
    }
    container.appendChild(div);
  }

  requestAnimationFrame(() => {
    if (wrapper) {
      wrapper.scrollTop = wrapper.scrollHeight;
    } else if (container) {
      container.scrollTop = container.scrollHeight;
    }
  });

  if (!isMe && !isSystem && window.TTS && window.TTS.playChat) {
    TTS.playChat(nickname, message);
  }
}

// ===== 字幕显示函数（顶部横幅） =====
let subtitleBannerTimer = null;

function appendSubtitle(speaker, text) {
  const banner = document.getElementById('subtitleBanner');
  const speakerEl = document.getElementById('subtitleBannerSpeaker');
  const textEl = document.getElementById('subtitleBannerText');

  if (!banner || !speakerEl || !textEl) return;

  // 更新内容
  speakerEl.textContent = escapeHtml(speaker);
  textEl.textContent = escapeHtml(text);

  // 显示横幅
  banner.classList.add('visible');

  // 清除旧的淡出定时器
  if (subtitleBannerTimer) {
    clearTimeout(subtitleBannerTimer);
  }

  // 4 秒后淡出隐藏
  subtitleBannerTimer = setTimeout(() => {
    banner.classList.remove('visible');
  }, 4000);
}
