// room-friends.js — 房间页面的好友/社交功能
// 下拉式好友列表 + 浮动聊天窗口，不遮挡房间布局

// ========== 工具函数 ==========
function getCurrentToken() { return localStorage.getItem('skyToken'); }
function getCurrentUserId() { return localStorage.getItem('skyUserId'); }

function _avatarUrl(id) {
  return window.getAvatarUrl ? window.getAvatarUrl(id) : '/sky/face/' + id + '.bmp';
}

function escapeHtml(text) {
  var d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

function formatTime(dateStr) {
  var date = new Date(dateStr);
  var now = new Date();
  var diff = now - date;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
  return date.toLocaleDateString();
}

// ========== 全局状态 ==========
var currentChatUserId = null;
var currentChatUserName = '';
var chatPollTimer = null;
var unreadMessageCount = 0;
var unreadFriendRequestCount = 0;

// ========== 预加载缓存 ==========
var cachedFriends = [];
var cachedPendingRequests = [];
var friendsCacheReady = false;

// ========== 好友关系校验（供"好友上线/进房"提示音判断使用）==========
// 仅当 userId 确实存在于当前用户已加载的好友列表中才返回 true；
// 列表尚未加载（无法判断）时返回 null，调用方再决定是否回退到服务端判定。
window.SkyFriends = {
  isFriend: function(userId) {
    var id = Number(userId);
    if (!cachedFriends || cachedFriends.length === 0) return null;
    for (var i = 0; i < cachedFriends.length; i++) {
      if (Number(cachedFriends[i].id) === id) return true;
    }
    return false;
  },
  ready: function() { return !!(cachedFriends && cachedFriends.length > 0); }
};

// ========== 初始化：注入 DOM ==========
(function() {
  try {
    // 1. 创建下拉菜单（不包裹按钮，菜单用 fixed 定位）
    var menu = document.createElement('div');
    menu.className = 'friend-dropdown-menu';
    menu.id = 'friendDropdownMenu';
    menu.innerHTML = '<div class="friend-dropdown-body" id="friendDropdownBody"></div>';
    document.body.appendChild(menu);

    // 2. 创建浮动聊天窗口
    var chat = document.createElement('div');
    chat.className = 'floating-chat';
    chat.id = 'floatingChat';
    chat.innerHTML =
      '<div class="floating-chat-header">' +
        '<div class="fc-avatar" id="fcAvatar"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>' +
        '<div class="fc-name" id="fcName">聊天</div>' +
        '<button class="fc-btn-delete" onclick="deleteFcChat()" title="删除聊天记录">🗑️</button>' +
        '<button class="fc-close" onclick="closeFloatingChat()">×</button>' +
      '</div>' +
      '<div class="floating-chat-messages" id="fcMessages"></div>' +
      '<div class="floating-chat-input-wrap">' +
        '<input class="floating-chat-input" id="fcInput" placeholder="输入消息..." onkeypress="if(event.key===\'Enter\')sendFcMessage()" autocomplete="off" readonly onfocus="this.removeAttribute(\'readonly\')">' +
        '<button class="floating-chat-send" onclick="sendFcMessage()">发送</button>' +
      '</div>';
    document.body.appendChild(chat);

    // 3. 为聊天窗口头部添加拖拽功能
    var chatHeader = chat.querySelector('.floating-chat-header');
    if (chatHeader) {
      var dragState = null;
      chatHeader.addEventListener('mousedown', function(e) {
        if (e.target.closest('.fc-close')) return;
        var rect = chat.getBoundingClientRect();
        // 清除居中 transform，转为像素定位，拖拽才准确
        chat.style.transform = 'none';
        chat.style.left = rect.left + 'px';
        chat.style.top = rect.top + 'px';
        chat.style.right = 'auto';
        chat.style.bottom = 'auto';
        dragState = {
          startX: e.clientX,
          startY: e.clientY,
          origLeft: rect.left,
          origTop: rect.top
        };
        e.preventDefault();
      });
      document.addEventListener('mousemove', function(e) {
        if (!dragState) return;
        var dx = e.clientX - dragState.startX;
        var dy = e.clientY - dragState.startY;
        chat.style.left = (dragState.origLeft + dx) + 'px';
        chat.style.top = (dragState.origTop + dy) + 'px';
        chat.style.right = 'auto';
        chat.style.bottom = 'auto';
      });
      document.addEventListener('mouseup', function() {
        dragState = null;
      });
    }
  } catch (e) { console.error('room-friends init error:', e); }
})();

// ========== 下拉菜单控制 ==========
window.toggleFriendDropdown = function() {
  var menu = document.getElementById('friendDropdownMenu');
  if (!menu) return;
  var isOpen = menu.classList.contains('show');
  // 关闭所有其他下拉菜单
  document.querySelectorAll('.share-menu-dropdown').forEach(function(el) {
    el.style.display = 'none';
  });
  if (!isOpen) {
    // 定位菜单到按钮上方（fixed 定位，基于按钮位置）
    var btn = document.getElementById('friendPanelBtn');
    if (btn) {
      var rect = btn.getBoundingClientRect();
      menu.style.left = (rect.left + rect.width / 2) + 'px';
      menu.style.top = (rect.top - 8) + 'px';
      menu.style.bottom = 'auto';
      menu.style.transform = 'translateX(-50%) translateY(-100%)';
    } else {
      menu.style.left = '50%';
      menu.style.top = 'auto';
      menu.style.bottom = '80px';
      menu.style.transform = 'translateX(-50%)';
    }
    menu.classList.add('show');
    // 优先使用缓存渲染，同时后台刷新
    if (friendsCacheReady) {
      renderFriends(cachedFriends, cachedPendingRequests);
    }
    loadFriends();
    if (unreadFriendRequestCount > 0) {
      unreadFriendRequestCount = 0;
      updateBadge();
    }
  } else {
    menu.classList.remove('show');
  }
};

// 好友下拉菜单：鼠标在弹窗（#friendDropdownMenu 之外）以外点击后自动关闭
document.addEventListener('click', function (e) {
  var menu = document.getElementById('friendDropdownMenu');
  if (!menu || !menu.classList.contains('show')) return;
  var btn = document.getElementById('friendPanelBtn');
  if (btn && (btn === e.target || btn.contains(e.target))) return; // 点按钮由 toggle 处理
  if (!menu.contains(e.target)) {
    menu.classList.remove('show');
  }
});

// ========== 获取房间显示名 ==========
function getRoomDisplayName(roomId) {
  if (!roomId || roomId === '离线') return '';
  var roomMap = {
    'default': '🏠 默认房间', 'cloud': '☁️ 云野回响', 'forest': '🌲 雨林低语',
    'valley': '⛷️ 霡谷竞速', 'wasteland': '🏜️ 暮土守望',
    'vault': '✨ 禁阁星光', 'edan': '💎 伊甸重生'
  };
  if (roomMap[roomId]) return roomMap[roomId];
  if (roomId.startsWith('personal_')) return '🏠 个人房间';
  return roomId;
}

// ========== 好友列表（带缓存）==========
async function loadFriends() {
  try {
    var token = getCurrentToken();
    if (!token) return;
    var res = await fetch('/sky/api/friends', { headers: { 'Authorization': 'Bearer ' + token } });
    var result = await res.json();
    var pres = await fetch('/sky/api/friends/pending', { headers: { 'Authorization': 'Bearer ' + token } });
    var pendingResult = await pres.json();
    cachedFriends = result.data || [];
    cachedPendingRequests = pendingResult.data || [];
    friendsCacheReady = true;
    // 只在菜单打开时渲染
    var menu = document.getElementById('friendDropdownMenu');
    if (menu && menu.classList.contains('show')) {
      renderFriends(cachedFriends, cachedPendingRequests);
    }
  } catch (e) { console.error('加载好友失败:', e); }
}

function renderFriends(friends, pendingRequests) {
  var body = document.getElementById('friendDropdownBody');
  if (!body) return;
  var html = '';

  // 好友请求
  if (pendingRequests.length > 0) {
    html += '<div class="fd-section-title">好友请求 (' + pendingRequests.length + ')</div>';
    html += pendingRequests.map(function(req) {
      return '<div class="fd-item">' +
        '<div class="fd-avatar">' + (req.avatar ? '<img src="' + _avatarUrl(req.avatar) + '">' : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>') + '</div>' +
        '<div class="fd-info"><div class="fd-name">' + req.nickname + '</div><div class="fd-status">请求添加您为好友</div></div>' +
        '<div class="fd-actions">' +
          '<button class="fd-btn accept" onclick="acceptFriend(' + req.id + ')">接受</button>' +
          '<button class="fd-btn reject" onclick="rejectFriend(' + req.id + ')">拒绝</button>' +
        '</div></div>';
    }).join('');
  }

  // 好友列表
  var online = friends.filter(function(f) { return f.onlineStatus === 'online'; });
  var offline = friends.filter(function(f) { return f.onlineStatus !== 'online'; });

  if (friends.length > 0) {
    html += '<div class="fd-section-title">我的好友 (' + friends.length + ')</div>';
    online.forEach(function(f) {
      html += '<div class="fd-item">' +
        '<div class="fd-avatar">' + (f.avatar ? '<img src="' + _avatarUrl(f.avatar) + '">' : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>') + '</div>' +
        '<div class="fd-info"><div class="fd-name">' + f.nickname + '</div><div class="fd-status"><span class="fd-online-dot"></span>' + (f.currentRoom && f.currentRoom !== '离线' ? '📍 ' + getRoomDisplayName(f.currentRoom) : '在线') + '</div></div>' +
        '<div class="fd-actions">' +
          '<button class="fd-btn chat" data-uid="' + f.id + '" data-nick="' + (f.nickname || '') + '">聊天</button>' +
          '<button class="fd-btn remove" data-uid="' + f.id + '" title="删除">删除</button>' +
        '</div></div>';
    });
    offline.forEach(function(f) {
      html += '<div class="fd-item offline">' +
        '<div class="fd-avatar">' + (f.avatar ? '<img src="' + _avatarUrl(f.avatar) + '">' : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>') + '</div>' +
        '<div class="fd-info"><div class="fd-name">' + f.nickname + '</div><div class="fd-status">离线</div></div>' +
        '<div class="fd-actions">' +
          '<button class="fd-btn chat" data-uid="' + f.id + '" data-nick="' + (f.nickname || '') + '">聊天</button>' +
          '<button class="fd-btn remove" data-uid="' + f.id + '" title="删除">删除</button>' +
        '</div></div>';
    });
  } else {
    html += '<div class="fd-empty">' +
      '<div class="fd-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>' +
      '<div class="fd-empty-text">还没有好友</div>' +
      '<div class="fd-empty-hint">去在线列表添加好友吧</div>' +
    '</div>';
  }

  body.innerHTML = html;
}

// ========== 好友请求操作 ==========
window.acceptFriend = async function(friendId) {
  try {
    var res = await fetch('/sky/api/friends/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ friendId: friendId })
    });
    var result = await res.json();
    if (result.code === 200) { showToast('已接受好友请求', 'success'); loadFriends(); }
    else { showToast(result.message || '操作失败', 'error'); }
  } catch (e) { showToast('接受好友失败', 'error'); }
};

window.rejectFriend = async function(friendId) {
  try {
    await fetch('/sky/api/friends/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ friendId: friendId })
    });
    loadFriends();
  } catch (e) {}
};

window.removeFriend = async function(friendId) {
  if (!confirm('确定要删除这个好友吗？')) return;
  try {
    await fetch('/sky/api/friends/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ friendId: friendId })
    });
    loadFriends();
  } catch (e) {}
};

// ========== 收藏功能 ==========
async function loadFavorites() {
  try {
    var res = await fetch('/sky/api/room/favorites', {
      headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
    });
    var result = await res.json();
    var body = document.getElementById('friendDropdownBody');
    if (!body) return;

    if (result.code === 200 && result.data.length > 0) {
      body.innerHTML = result.data.map(function(room) {
        return '<div class="fd-item">' +
          '<div class="fd-avatar" style="font-size:18px;">⭐</div>' +
          '<div class="fd-info"><div class="fd-name">' + (room.roomName || room.roomId) + '</div><div class="fd-status">收藏于 ' + new Date(room.addedAt || room.createdAt).toLocaleDateString() + '</div></div>' +
          '<div class="fd-actions">' +
            '<button class="fd-btn chat fav-join" data-room-id="' + room.roomId + '" data-room-name="' + (room.roomName || room.roomId) + '">加入</button>' +
            '<button class="fd-btn remove fav-remove" data-room-id="' + room.roomId + '" title="取消收藏">×</button>' +
          '</div></div>';
      }).join('');
    } else {
      body.innerHTML = '<div class="fd-empty"><div class="fd-empty-icon">⭐</div><div class="fd-empty-text">还没有收藏房间</div><div class="fd-empty-hint">在房间卡片上点击星星收藏</div></div>';
    }
  } catch (e) { console.error('加载收藏失败:', e); }
}

window.removeFavorite = async function(roomId) {
  try {
    await fetch('/sky/api/room/favorites/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ roomId: roomId })
    });
    loadFavorites();
  } catch (e) {}
};

// ========== 在线用户 ==========
async function loadOnlineUsers() {
  try {
    var res = await fetch('/sky/api/online-users', {
      headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
    });
    var result = await res.json();
    var body = document.getElementById('friendDropdownBody');
    if (!body) return;

    if (result.code === 200) {
      var users = result.data || [];
      var myId = parseInt(getCurrentUserId());
      users.sort(function(a, b) { return (a.id === myId ? -1 : 0) - (b.id === myId ? -1 : 0); });

      if (users.length > 0) {
        body.innerHTML =
          '<div style="font-size:11px;color:rgba(255,255,255,0.4);padding:6px 10px;">当前在线: ' + users.length + ' 人</div>' +
          users.map(function(u) {
            var isMe = u.id === myId;
            return '<div class="fd-item' + (isMe ? '' : '') + '">' +
              '<div class="fd-avatar">' + (u.avatar ? '<img src="' + _avatarUrl(u.avatar) + '">' : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>') + '</div>' +
              '<div class="fd-info"><div class="fd-name">' + (u.nickname || '匿名') + (isMe ? ' <span style="color:#00e5ff;font-size:11px;">（我）</span>' : '') + '</div><div class="fd-status"><span class="fd-online-dot"></span>' + (u.currentRoom ? '📍 ' + u.currentRoom : '在线') + '</div></div>' +
              (!isMe ? '<div class="fd-actions">' +
                '<button class="fd-btn chat online-chat" data-uid="' + u.id + '" data-nick="' + (u.nickname || '') + '">聊天</button>' +
                (u.id > 0 ? '<button class="fd-btn add online-add" data-uid="' + u.id + '">加好友</button>' : '') +
              '</div>' : '') +
            '</div>';
          }).join('');
      } else {
        body.innerHTML = '<div class="fd-empty"><div class="fd-empty-icon">🌐</div><div class="fd-empty-text">暂无在线用户</div></div>';
      }
    } else {
      body.innerHTML = '<div class="fd-empty"><div class="fd-empty-text">' + (result.message || '加载失败') + '</div></div>';
    }
  } catch (e) { console.error('加载在线用户失败:', e); }
}

// ========== 添加好友 ==========
window.addFriendById = async function(friendId) {
  if (localStorage.getItem('skyIsGuest') === 'true') { showToast('游客暂不支持添加好友', 'error'); return; }
  if (friendId < 0) { showToast('游客暂不支持好友功能', 'error'); return; }
  try {
    var res = await fetch('/sky/api/friends/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ friendId: friendId })
    });
    var result = await res.json();
    if (result.code === 200) showToast('好友请求已发送', 'success');
    else showToast(result.message || '添加好友失败', 'error');
  } catch (e) { showToast('添加好友失败', 'error'); }
};

// ========== 浮动聊天窗口 ==========
window.openFloatingChat = function(userId, nickname, avatar) {
  currentChatUserId = userId;
  currentChatUserName = nickname;

  if (unreadMessageCount > 0) {
    unreadMessageCount = Math.max(0, unreadMessageCount - 1);
    updateBadge();
  }

  var chat = document.getElementById('floatingChat');
  var avatarEl = document.getElementById('fcAvatar');
  var nameEl = document.getElementById('fcName');

  avatarEl.innerHTML = avatar
    ? '<img src="' + _avatarUrl(avatar) + '">'
    : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
  nameEl.textContent = nickname;

  document.getElementById('fcMessages').innerHTML = '<div class="fc-loading">加载中...</div>';
  // 居中显示
  chat.style.left = '50%';
  chat.style.top = '50%';
  chat.style.right = 'auto';
  chat.style.bottom = 'auto';
  chat.style.transform = 'translate(-50%, -50%)';
  chat.classList.add('show');

  loadFcMessages(userId);

  if (chatPollTimer) clearInterval(chatPollTimer);
  chatPollTimer = setInterval(function() {
    if (currentChatUserId && document.getElementById('floatingChat').classList.contains('show')) {
      loadFcMessages(currentChatUserId);
    }
  }, 5000);
};

window.deleteFcChat = async function() {
  if (!currentChatUserId) return;
  try {
    var res = await fetch('/sky/api/messages/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ friendId: currentChatUserId })
    });
    var result = await res.json();
    if (result.code === 200) {
      document.getElementById('fcMessages').innerHTML = '<div class="fc-empty"><div class="fc-empty-icon">💬</div><div class="fc-empty-text">聊天记录已清除</div></div>';
    } else {
      showToast(result.message || '操作失败', 'error');
    }
  } catch (e) { showToast('删除聊天记录失败', 'error'); }
};

window.closeFloatingChat = function() {
  document.getElementById('floatingChat').classList.remove('show');
  currentChatUserId = null;
  if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
};

window.sendFcMessage = async function() {
  var input = document.getElementById('fcInput');
  var message = input.value.trim();
  if (!message || !currentChatUserId) return;

  try {
    var res = await fetch('/sky/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
      body: JSON.stringify({ toUserId: Number(currentChatUserId), message: message })
    });
    var result = await res.json();
    if (result.code === 200) {
      input.value = '';
      var container = document.getElementById('fcMessages');
      var msgEl = document.createElement('div');
      msgEl.className = 'fc-msg me';
      msgEl.innerHTML =
        '<div style="flex:1;text-align:right;"><div class="fc-msg-bubble">' + escapeHtml(message) + '</div><div class="fc-msg-time">刚刚</div></div>';
      container.appendChild(msgEl);
      container.scrollTop = container.scrollHeight;
      loadFcMessages(currentChatUserId);
    } else {
      showToast(result.message || '发送失败', 'error');
    }
  } catch (e) { showToast('发送消息失败', 'error'); }
};

async function loadFcMessages(friendId) {
  try {
    var res = await fetch('/sky/api/messages/' + friendId, {
      headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
    });
    var result = await res.json();
    if (result.code === 200) renderFcMessages(result.data);
  } catch (e) {}
}

function renderFcMessages(messages) {
  var container = document.getElementById('fcMessages');
  var wasNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 60;

  if (!messages || messages.length === 0) {
    container.innerHTML = '<div class="fc-empty"><div class="fc-empty-icon">💬</div><div class="fc-empty-text">还没有消息</div></div>';
    return;
  }

  container.innerHTML = messages.map(function(msg) {
    var isMe = Number(msg.fromUserId) === Number(getCurrentUserId());
    return '<div class="fc-msg' + (isMe ? ' me' : '') + '">' +
      (!isMe ? '<div class="fc-msg-avatar">' + (msg.fromAvatar ? '<img src="' + _avatarUrl(msg.fromAvatar) + '">' : '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>') + '</div>' : '') +
      '<div style="' + (isMe ? 'text-align:right;' : '') + 'flex:1;">' +
        '<div class="fc-msg-bubble">' + escapeHtml(msg.message) + '</div>' +
        '<div class="fc-msg-time">' + formatTime(msg.createdAt) + '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  if (wasNearBottom) container.scrollTop = container.scrollHeight;
}

// ========== 事件委托 ==========
document.addEventListener('click', function(e) {
  // 聊天按钮（好友列表）
  var chatBtn = e.target.closest('.fd-btn.chat');
  if (chatBtn) {
    var uid = parseInt(chatBtn.dataset.uid);
    var nick = chatBtn.dataset.nick || '';
    if (uid) openFloatingChat(uid, nick);
    return;
  }
  // 搜索页聊天
  var onlineChat = e.target.closest('.online-chat');
  if (onlineChat) {
    var uid2 = parseInt(onlineChat.dataset.uid);
    var nick2 = onlineChat.dataset.nick || '';
    if (uid2) openFloatingChat(uid2, nick2);
    return;
  }
  // 加好友
  var addBtn = e.target.closest('.fd-btn.add');
  if (addBtn) {
    var uid3 = parseInt(addBtn.dataset.uid);
    addFriendById(uid3);
    return;
  }
  // 删除好友
  var removeBtn = e.target.closest('.fd-btn.remove:not(.fav-remove)');
  if (removeBtn) {
    var uid4 = parseInt(removeBtn.dataset.uid);
    removeFriend(uid4);
    return;
  }
  // 收藏 - 加入
  var favJoin = e.target.closest('.fav-join');
  if (favJoin) {
    var roomId = favJoin.dataset.roomId;
    showToast('加入房间: ' + (favJoin.dataset.roomName || roomId), 'info');
    return;
  }
  // 收藏 - 取消
  var favRemove = e.target.closest('.fav-remove');
  if (favRemove) {
    var roomId2 = favRemove.dataset.roomId;
    removeFavorite(roomId2);
    return;
  }
});

// ========== 角标更新 ==========
function updateBadge() {
  var btn = document.getElementById('friendPanelBtn');
  if (!btn) return;
  var total = unreadMessageCount + unreadFriendRequestCount;
  var badge = btn.querySelector('.friend-badge');
  if (total > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'friend-badge';
      btn.appendChild(badge);
    }
    badge.textContent = total > 99 ? '99+' : total;
  } else if (badge) {
    badge.remove();
  }
}
window.updateNotificationBadge = updateBadge;

// ========== Toast ==========
function showToast(message, type) {
  type = type || 'info';
  var toast = document.createElement('div');
  toast.className = 'fd-toast';
  toast.style.borderColor = type === 'error' ? 'rgba(239,68,68,0.5)' : type === 'success' ? 'rgba(34,197,94,0.5)' : 'rgba(255,255,255,0.15)';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(function() {
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(10px)';
    setTimeout(function() { toast.remove(); }, 300);
  }, 3000);
}

// ========== 定期刷新 ==========
setInterval(function() {
  loadFriends();
}, 15000);

// ========== 大厅 WebSocket ==========
var lobbyWs = null;
var lobbyWsConnected = false;
var lobbyPingTimer = null;
var lobbyReconnectTimer = null;
var LOBBY_WS_URL = (window.location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + window.location.host + '/ws';

function connectLobbyWebSocket() {
  var token = localStorage.getItem('skyToken');
  if (!token || lobbyWsConnected) return;
  try {
    lobbyWs = new WebSocket(LOBBY_WS_URL);
    lobbyWs.onopen = function() {
      lobbyWsConnected = true;
      lobbyWs.send(JSON.stringify({ type: 'lobby_join', token: token }));
      if (lobbyPingTimer) clearInterval(lobbyPingTimer);
      lobbyPingTimer = setInterval(function() {
        if (lobbyWs && lobbyWs.readyState === WebSocket.OPEN) lobbyWs.send(JSON.stringify({ type: 'lobby_ping' }));
      }, 25000);
    };
    lobbyWs.onmessage = function(e) {
      try { handleLobbyMessage(JSON.parse(e.data)); } catch (err) {}
    };
    lobbyWs.onclose = function() {
      lobbyWsConnected = false;
      if (lobbyPingTimer) { clearInterval(lobbyPingTimer); lobbyPingTimer = null; }
      if (lobbyReconnectTimer) clearTimeout(lobbyReconnectTimer);
      lobbyReconnectTimer = setTimeout(function() {
        if (localStorage.getItem('skyToken')) connectLobbyWebSocket();
      }, 5000);
    };
    lobbyWs.onerror = function() {};
  } catch (e) {}
}

function handleLobbyMessage(msg) {
  switch (msg.type) {
    case 'kicked_by_login':
      if (lobbyPingTimer) { clearInterval(lobbyPingTimer); lobbyPingTimer = null; }
      if (lobbyReconnectTimer) { clearTimeout(lobbyReconnectTimer); lobbyReconnectTimer = null; }
      if (lobbyWs) { lobbyWs.onclose = null; try { lobbyWs.close(); } catch(e) {} }
      localStorage.removeItem('skyToken');
      localStorage.removeItem('skyUserId');
      alert(msg.message || '您的账号在其他地方登录');
      window.location.href = '/sky/login.html';
      break;
    case 'lobby_status_update':
      loadFriends();
      if (msg.onlineStatus === 'online' && !msg.isBackfill) {
        var lobbyFriend = window.SkyFriends ? window.SkyFriends.isFriend(msg.userId) : null;
        if (lobbyFriend === true && window.SoundManager) SoundManager.play('friendOnline');
      }
      break;
    case 'lobby_friend_room_change':
      loadFriends();
      break;
    case 'lobby_nickname_update':
      break;
    case 'lobby_message':
      unreadMessageCount++;
      updateBadge();
      if (window.SoundManager) SoundManager.play('friendMessage');
      if (Number(currentChatUserId) === Number(msg.fromUserId) && document.getElementById('floatingChat').classList.contains('show')) {
        loadFcMessages(currentChatUserId);
      } else {
        showToast(msg.fromNickname + ': ' + (msg.message || ''), 'info');
      }
      break;
    case 'lobby_friend_request':
      unreadFriendRequestCount++;
      updateBadge();
      if (window.SoundManager) SoundManager.play('friendRequest');
      showToast(msg.fromNickname + ' 请求添加你为好友', 'info');
      loadFriends();
      break;
    case 'lobby_friend_accepted':
      showToast(msg.fromNickname + ' 接受了你的好友请求', 'success');
      loadFriends();
      break;
  }
}

// ========== 初始化 ==========
window.addEventListener('load', function() {
  if (localStorage.getItem('skyToken')) {
    connectLobbyWebSocket();
    loadFriends(); // 预加载好友数据，打开菜单时秒开
  }
});

window.addEventListener('beforeunload', function() {
  if (lobbyWs) { lobbyWs.onclose = null; lobbyWs.close(); }
});

// ========== 保留外部兼容接口 ==========
window.toggleFriendsPanel = window.toggleFriendDropdown;
window.openChat = window.openFloatingChat;
window.closeChat = window.closeFloatingChat;
window.sendChatMessage = window.sendFcMessage;
