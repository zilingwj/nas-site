// ==================== 头像配置（后端管理，前端不硬编码） ====================
// 页面加载时从 GET /sky/api/avatars/config 获取最新配置
// 以下为兜底空数据，API 成功时会覆盖
let avatarLevels = {};

// 扁平列表和映射表（由 rebuildAvatarMaps 维护）
let avatarList = [];
let avatarLevelMap = {};

function rebuildAvatarMaps() {
  var list = [];
  var map = {};
  for (var lv in avatarLevels) {
    if (avatarLevels.hasOwnProperty(lv)) {
      avatarLevels[lv].ids.forEach(function(id) { map[id] = parseInt(lv); });
      list = list.concat(avatarLevels[lv].ids);
    }
  }
  avatarList = list;
  avatarLevelMap = map;
}
rebuildAvatarMaps();

let currentAvatar = '';
let allRooms = [];
let currentUserVipLevel = 1; // 头像解锁用的VIP等级，从API获取
let currentVipInfo = null;    // 消费等级信息（称号、图标、颜色）

// ===== 工具函数：兜底（页面内联脚本后定义的函数也可正常使用）=====
if (typeof getCurrentToken !== 'function') {
  window.getCurrentToken = function() { return localStorage.getItem('skyToken'); };
}
if (typeof getCurrentUserId !== 'function') {
  window.getCurrentUserId = function() { return localStorage.getItem('skyUserId'); };
}

// 从API获取用户消费等级
function fetchUserVipLevel() {
  var token = getCurrentToken();
  if (!token) return;
  fetch((window.API_BASE || '/sky/api') + '/vip/me', {
    headers: { 'Authorization': 'Bearer ' + token }
  })
  .then(function(r) { return r.json(); })
  .then(function(res) {
    if (res.code === 200 && res.data) {
      currentUserVipLevel = res.data.level || 1;
      currentVipInfo = res.data.levelInfo || null;
      window.currentUserVipLevel = currentUserVipLevel;
    }
  })
  .catch(function() {});
}

// 从API获取头像配置（后端管理，数据来源权威）
// 同时更新消费等级信息（以数据库 vip_levels 为准）
function fetchAvatarConfig() {
  var token = getCurrentToken();
  // 加时间戳防浏览器缓存
  var ts = Date.now();
  fetch((window.API_BASE || '/sky/api') + '/avatars/config?_t=' + ts, {
    headers: token ? { 'Authorization': 'Bearer ' + token } : {}
  })
  .then(function(r) { return r.json(); })
  .then(function(res) {
    if (res.code === 200 && res.data && res.data.avatarLevels) {
      var apiLevels = res.data.avatarLevels;
      // 至少有一个有效等级才算成功
      var hasData = false;
      for (var k in apiLevels) {
        if (apiLevels.hasOwnProperty(k) && Array.isArray(apiLevels[k].ids)) { hasData = true; break; }
      }
      if (hasData) {
        avatarLevels = apiLevels;
        rebuildAvatarMaps();
        // 数据到位后重新渲染头像选择器并刷新右上角头像
        if (typeof renderAvatarSelector === 'function') renderAvatarSelector();
        if (typeof updateUserBadge === 'function') updateUserBadge();
      }
      // 从 API 同步用户等级信息（后端 vip_levels 表权威）
      if (res.data.userLevelInfo) {
        currentVipInfo = res.data.userLevelInfo;
      }
    }
  })
  .catch(function() {});
}

// 手动刷新头像配置（编辑 avatars.json 后调用，无需刷新页面）
window.refreshAvatars = function() {
  fetchAvatarConfig();
  fetchUserVipLevel();
  setTimeout(function() {
    renderAvatarSelector();
  }, 300);
};

// 页面加载完成后渲染头像选择器（确保 API 已返回数据）
window.addEventListener('load', function() {
  if (typeof renderAvatarSelector === 'function') {
    setTimeout(renderAvatarSelector, 100);
  }
});

// 在页面加载时获取
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    fetchUserVipLevel();
    fetchAvatarConfig();
  });
} else {
  fetchUserVipLevel();
  fetchAvatarConfig();
}

// 定期刷新消费等级（后台修改后前端自动更新）
setInterval(fetchUserVipLevel, 30000);

function getAvatarUrl(avatarId) {
  if (!avatarId) return '';
  var level = avatarLevelMap[avatarId];
  // level 可能为 0（普通玩家等级），0 是 falsy，不能用 || 兜底
  if (level === undefined || level === null) level = 1;
  return '/sky/server/face/' + level + '/' + avatarId + '.bmp';
}

function getRandomAvatar() {
  // 只从用户已解锁的等级中随机
  var available = [];
  var keys = Object.keys(avatarLevels).map(Number).sort(function(a,b){return a-b;});
  for (var i = 0; i < keys.length; i++) {
    var lv = keys[i];
    if (lv <= currentUserVipLevel) {
      available = available.concat(avatarLevels[lv].ids);
    }
  }
  if (available.length === 0) return '';
  return available[Math.floor(Math.random() * available.length)];
}

function renderAvatarSelector() {
  var container = document.getElementById('avatarSelector');
  if (!container) return;

  // 数据库图标 key → emoji 映射
  var savedAvatar = localStorage.getItem('skyAvatar') || '';
  currentAvatar = savedAvatar;

  var levelKeys = Object.keys(avatarLevels).map(Number).sort(function(a,b){return a-b;});
  
  // 找出第一个有头像且已解锁的等级作为默认标签
  var defaultTab = levelKeys[0];
  for (var t = 0; t < levelKeys.length; t++) {
    var lv = levelKeys[t];
    var d = avatarLevels[lv];
    if (d && d.ids.length > 0 && lv <= currentUserVipLevel) { defaultTab = lv; break; }
  }

  // 标签栏
  var html = '<div style="display:flex;gap:4px;margin-bottom:10px;flex-wrap:wrap;">';
  for (var i = 0; i < levelKeys.length; i++) {
    var lv = levelKeys[i];
    var data = avatarLevels[lv];
    if (!data || data.ids.length === 0) continue;
    var unlocked = lv <= currentUserVipLevel;
    var active = lv === defaultTab ? ' active' : '';
    html += '<div class="avatar-tab' + active + '" data-level="' + lv + '" onclick="switchAvatarTab(' + lv + ')" style="padding:4px 10px;border-radius:6px;cursor:pointer;font-size:12px;display:flex;align-items:center;gap:4px;background:' + (active ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)') + ';border:1px solid ' + (active ? 'rgba(102,126,234,0.5)' : 'rgba(255,255,255,0.1)') + ';color:' + (active ? '#fff' : 'rgba(255,255,255,0.6)') + ';' + (unlocked ? '' : 'opacity:0.5') + '">' +
      data.name +
    '</div>';
  }
  html += '</div>';

  // 默认标签的内容
  html += '<div id="avatarTabContent" style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;">';
  var defaultData = avatarLevels[defaultTab];
  if (defaultData) {
    defaultData.ids.forEach(function(id) {
      var sel = id === savedAvatar ? ' selected' : '';
      var unlocked = defaultTab <= currentUserVipLevel;
      var opacity = unlocked ? '1' : '0.3';
      html += '<div class="avatar-option' + sel + '" onclick="' + (unlocked ? "selectAvatar('" + id + "')" : '') + '" style="opacity:' + opacity + ';cursor:' + (unlocked ? 'pointer' : 'not-allowed') + ';border-radius:8px;overflow:hidden;border:2px solid ' + (sel ? 'var(--accent-color,#667eea)' : 'transparent') + ';transition:all 0.2s;">' +
        '<img src="' + getAvatarUrl(id) + '" alt="头像" class="avatar-img">' +
      '</div>';
    });
  }
  html += '</div>';

  container.innerHTML = html;
  updatePreviewAvatar(savedAvatar);
}

// 切换头像标签页
window.switchAvatarTab = function(level) {
  var savedAvatar = localStorage.getItem('skyAvatar') || '';
  var data = avatarLevels[level];
  if (!data) return;
  var unlocked = level <= currentUserVipLevel;

  // 更新标签高亮
  document.querySelectorAll('.avatar-tab').forEach(function(tab) {
    var lv = parseInt(tab.getAttribute('data-level'));
    var isActive = lv === level;
    tab.style.background = isActive ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)';
    tab.style.border = isActive ? '1px solid rgba(102,126,234,0.5)' : '1px solid rgba(255,255,255,0.1)';
    tab.style.color = isActive ? '#fff' : 'rgba(255,255,255,0.6)';
  });

  // 重新渲染该等级的头像
  var content = document.getElementById('avatarTabContent');
  if (!content) return;
  var html = '';
  data.ids.forEach(function(id) {
    var sel = id === savedAvatar ? ' selected' : '';
    var opacity = unlocked ? '1' : '0.3';
    html += '<div class="avatar-option' + sel + '" onclick="' + (unlocked ? "selectAvatar('" + id + "')" : '') + '" style="opacity:' + opacity + ';cursor:' + (unlocked ? 'pointer' : 'not-allowed') + ';border-radius:8px;overflow:hidden;border:2px solid ' + (sel ? 'var(--accent-color,#667eea)' : 'transparent') + ';transition:all 0.2s;">' +
      '<img src="' + getAvatarUrl(id) + '" alt="头像" class="avatar-img">' +
    '</div>';
  });
  content.innerHTML = html;
};

function selectAvatar(id) {
  currentAvatar = id;
  localStorage.setItem('skyAvatar', id);

  document.querySelectorAll('.avatar-option').forEach(function(opt) {
    opt.classList.toggle('selected', opt.querySelector('img').src.includes(id));
  });

  updatePreviewAvatar(id);
  if (typeof updateUserBadge === 'function') updateUserBadge();
  saveUserSetting('avatar', id);
}

function updatePreviewAvatar(id) {
  var preview = document.getElementById('randomAvatar');
  if (!preview) return;
  
  if (id) {
    preview.innerHTML = '<img src="' + getAvatarUrl(id) + '" class="preview-avatar-img">';
  } else {
    preview.textContent = '✨';
  }
}

window.renderAvatarSelector = renderAvatarSelector;
window.selectAvatar = selectAvatar;
window.updatePreviewAvatar = updatePreviewAvatar;
window.getAvatarUrl = getAvatarUrl;
window.getRandomAvatar = getRandomAvatar;
window.currentUserVipLevel = currentUserVipLevel;

// ==================== 用户设置保存到数据库 ====================
const API_BASE = '/sky/api';
window.API_BASE = API_BASE;

async function saveUserSetting(key, value) {
  const token = localStorage.getItem('skyToken');
  if (!token) return;

  try {
    const currentNickname = localStorage.getItem('skyNickname');
    const currentAvatar = localStorage.getItem('skyAvatar');
    const currentTheme = localStorage.getItem('skyroom_theme') || 'theme-game';

    const data = {
      nickname: currentNickname || '',
      avatar: currentAvatar || '',
      theme: currentTheme
    };

    await fetch(`${API_BASE}/auth/update-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify(data)
    });
  } catch (error) {
    console.error('保存用户设置失败:', error);
  }
}

// ==================== 随机昵称生成器 - 光遇风格：形容词 + 的 + 名词 ====================
const SKY_STYLES = [
  { adj: '慵懒的', noun: '白鸟' },
  { adj: '腼腆的', noun: '蝴蝶' },
  { adj: '温柔的', noun: '晚风' },
  { adj: '沉默的', noun: '蜡烛' },
  { adj: '贪吃的', noun: '遥鲲' },
  { adj: '安静的', noun: '浮石' },
  { adj: '散漫的', noun: '烛火' },
  { adj: '笨拙的', noun: '飞鸟' },
  { adj: '温柔的', noun: '晨雾' },
  { adj: '孤僻的', noun: '黑石' },
  { adj: '调皮的', noun: '光点' },
  { adj: '温顺的', noun: '巨鸟' },
  { adj: '清冷的', noun: '星光' },
  { adj: '懵懂的', noun: '碎石' },
  { adj: '爱笑的', noun: '霞光' },
  { adj: '沉默的', noun: '雨林' },
  { adj: '慵懒的', noun: '暮土' },
  { adj: '温柔的', noun: '云野' },
  { adj: '神秘的', noun: '禁阁' },
  { adj: '安静的', noun: '霞谷' },
  { adj: '懵懂的', noun: '小黑' },
  { adj: '傲娇的', noun: '先祖' },
  { adj: '慵懒的', noun: '花瓣' },
  { adj: '细腻的', noun: '落雨' },
  { adj: '孤单的', noun: '月亮' },
  { adj: '热闹的', noun: '人群' },
  { adj: '清冷的', noun: '远山' },
  { adj: '软糯的', noun: '微光' },
  { adj: '迟钝的', noun: '季风' },
  { adj: '自在的', noun: '飞鸟' },
  { adj: '自由的', noun: '灵魂' },
  { adj: '温暖的', noun: '拥抱' },
  { adj: '流浪的', noun: '旅人' },
  { adj: '迷失的', noun: '灵魂' },
  { adj: '坠落的', noun: '星星' },
  { adj: '奔跑的', noun: '少年' },
  { adj: '发光的', noun: '少年' },
  { adj: '透明的', noun: '蝴蝶' },
  { adj: '白色的', noun: '飞鸟' },
  { adj: '黑色的', noun: '螃蟹' },
  { adj: '呆萌的', noun: '遥鲲' },
  { adj: '孤独的', noun: '遥鲲' },
  { adj: '飞翔的', noun: '白鸟' },
  { adj: '夜行的', noun: '蝙蝠' },
  { adj: '追逐的', noun: '蝴蝶' },
  { adj: '闪耀的', noun: '星星' },
  { adj: '微弱的', noun: '灯火' },
  { adj: '摇曳的', noun: '烛火' },
  { adj: '飘散的', noun: '烟花' },
  { adj: '沉睡的', noun: '先祖' },
  { adj: '苏醒的', noun: '光之' },
];

function generateSkyName() {
  const style = SKY_STYLES[Math.floor(Math.random() * SKY_STYLES.length)];
  const num = Math.random() > 0.7 ? Math.floor(Math.random() * 99) + 1 : '';
  return `${style.adj}${style.noun}${num}`;
}

// ==================== 设备检测 ====================
function isMobileDevice() {
  // User-Agent 检测
  const ua = navigator.userAgent;
  const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  
  // 屏幕宽度检测（兜底，iPad Pro 等大屏设备可选）
  const mobileWidth = window.innerWidth <= 768;
  
  return mobileUA || mobileWidth;
}

// 房间类型：full=星耀厅（原房间页）/ voiceHall=语音厅（纯语音房间页）/ live=直播厅（房主推流 + 大屏围观）/ cinema=放映厅（房主放映 + 弹幕）
var ROOM_TYPE_OPTIONS = [
  { value: 'full', label: '星耀厅（语音 + 视频，功能最全）' },
  { value: 'voiceHall', label: '语音厅（纯语音，简洁清爽）' },
  { value: 'live', label: '直播厅（房主开播，观众围观）' },
  { value: 'cinema', label: '放映厅（房主放映，弹幕围观）' }
];
function normalizeRoomType(t) {
  return (t === 'full' || t === 'voiceHall' || t === 'live' || t === 'cinema') ? t : 'full';
}
function roomTypeOptionsHtml(selected) {
  var cur = normalizeRoomType(selected);
  return ROOM_TYPE_OPTIONS.map(function (o) {
    return '<option value="' + o.value + '"' + (o.value === cur ? ' selected' : '') + '>' + o.label + '</option>';
  }).join('');
}
var ROOM_TYPE_LABELS = { full: '星耀厅', voiceHall: '语音厅', live: '直播厅', cinema: '放映厅' };
function roomTypeLabel(t) {
  return ROOM_TYPE_LABELS[normalizeRoomType(t)] || '星耀厅';
}
// 房间类型小标签（用于房间列表/卡片/最近访问）
function roomTypeTagHtml(t) {
  var type = normalizeRoomType(t);
  return '<span class="room-type-tag room-type-' + type + '">' + roomTypeLabel(type) + '</span>';
}
function getRoomTypeById(roomId) {
  try {
    var list = window.allRooms || allRooms || [];
    var r = list.find(function (x) { return x.id === roomId; });
    return r ? normalizeRoomType(r.roomType) : 'full';
  } catch (e) { return 'full'; }
}

// 获取正确的房间页面 URL
function getRoomPageUrl(roomId, roomName, roomType) {
  const encodedName = encodeURIComponent(roomName || '星空房间');
  const type = normalizeRoomType(roomType);
  if (type === 'voiceHall') {
    return `/sky/voice-room.html?room=${roomId}&name=${encodedName}`;
  }
  if (type === 'live') {
    return `/sky/live-room.html?room=${roomId}&name=${encodedName}`;
  }
  if (type === 'cinema') {
    return `/sky/cinema-room.html?room=${roomId}&name=${encodedName}`;
  }
  return isMobileDevice()
    ? `/sky/mobile.html?room=${roomId}&name=${encodedName}`
    : `/room/${roomId}?name=${encodedName}`;
}

// 按房间类型跳转到对应房间页（full=原房间页 / voiceHall=语音厅 / live=直播间）
function gotoRoom(roomId, roomName) {
  const type = getRoomTypeById(roomId);
  const url = getRoomPageUrl(roomId, roomName, type);
  if (!url) {
    showToast('无法打开该房间页面，请稍后重试', 'error');
    return;
  }
  window.location.href = url;
}

// ==================== 全局状态 ====================
let currentNickname = '';

// ==================== 游客登录 ====================
async function guestLogin() {
  purgeLeakedIdentityIfGuest();
  try {
    const response = await fetch(`${API_BASE}/auth/guest-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const data = await response.json();
    
    if (data.code === 200) {
      localStorage.setItem('skyToken', data.data.token);
      localStorage.setItem('skyUserId', data.data.userId);
      localStorage.setItem('skyUsername', data.data.username);
      localStorage.setItem('skyNickname', data.data.nickname);
      localStorage.setItem('skyIsGuest', 'true');
      
      currentNickname = data.data.nickname;
      if (typeof updateUserBadge === 'function') updateUserBadge();
      if (typeof updateDisplayNickname === 'function') updateDisplayNickname();
      // 认证状态已确定，刷新顶栏登录/退出按钮（首屏可能在 skyIsGuest 写入前已渲染过一次）
      if (typeof window.updateAuthButtons === 'function') window.updateAuthButtons();
    }
  } catch (error) {
    console.error('游客登录失败:', error);
  }
}

window.guestLogin = guestLogin;

// ==================== 登录态缓存管理 ====================
// 所有与会话 / 身份 / 用户数据相关的 localStorage 键。
// 用户主动退出时统一清除，避免后续游客继承上一位用户的头像、昵称、等级等信息。
const AUTH_STORAGE_KEYS = [
  'skyToken',      // 令牌
  'skyUserId',     // 用户 ID
  'skyUsername',   // 用户名
  'skyNickname',   // 昵称
  'skyAvatar',     // 头像
  'skyIsGuest',    // 游客标记
  'skyFavorites',  // 我的收藏（用户数据）
  'skyPendingRoom' // 待加入房间（会话数据）
];

// 主题（skyroom_theme）、聊天记录、房间布局等属于纯本地 UI 偏好，
// 不在清除范围内，避免每次退出都重置视觉风格与本地配置。

function clearAllAuthCache() {
  AUTH_STORAGE_KEYS.forEach(function (k) {
    try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
  });
  // 房间密码等会话级数据（sessionStorage）
  try { sessionStorage.removeItem('roomPassword'); } catch (e) { /* ignore */ }
  // 兜底：清除任何遗留的 sky 开头会话键，防止遗漏
  try {
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^sky(Token|UserId|Username|Nickname|Avatar|IsGuest|Favorites|PendingRoom|CurrentRoom|RoomId)/.test(key)) {
        toRemove.push(key);
      }
    }
    toRemove.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) { /* ignore */ }
}

// 进入游客身份前，若本地残留的是“已登录用户”的会话（skyIsGuest 不为 'true'），
// 说明上次登录态未清除干净，必须清掉泄漏的头像/昵称等，避免游客继承上一位用户的脸。
// 真正的回头游客（skyIsGuest === 'true'）则保留其自身头像。
function purgeLeakedIdentityIfGuest() {
  if (localStorage.getItem('skyIsGuest') === 'true') return;
  try {
    localStorage.removeItem('skyAvatar');
    localStorage.removeItem('skyNickname');
    localStorage.removeItem('skyUsername');
    localStorage.removeItem('skyUserId');
  } catch (e) { /* ignore */ }
}

// 自动认证：页面加载时若缓存中存在登录态，则向服务端校验并恢复会话；
// 若令牌失效、用户不存在或请求失败，则清掉残留缓存并以游客身份重新进入。
async function autoAuthenticate() {
  const token = localStorage.getItem('skyToken');

  if (!token) {
    // 无令牌 → 直接以游客身份进入
    return guestLogin();
  }

  try {
    const res = await fetch((window.API_BASE || '/sky/api') + '/auth/profile', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const data = await res.json();

    if (data && data.code === 200 && data.data) {
      // 令牌有效 → 以服务端权威资料刷新本地缓存，保持登录
      const u = data.data;
      localStorage.setItem('skyUserId', u.userId);
      localStorage.setItem('skyUsername', u.username);
      localStorage.setItem('skyNickname', u.nickname || u.username);
      if (u.avatar) localStorage.setItem('skyAvatar', u.avatar);
      if (u.isGuest) localStorage.setItem('skyIsGuest', 'true');
      else localStorage.removeItem('skyIsGuest');

      currentNickname = u.nickname || u.username;
      if (typeof updateUserBadge === 'function') updateUserBadge();
      if (typeof updateDisplayNickname === 'function') updateDisplayNickname();
      fetchUserVipLevel();
      // 认证状态已确定（回头用户：已登录或回头游客），刷新顶栏登录/退出按钮
      if (typeof window.updateAuthButtons === 'function') window.updateAuthButtons();
      return;
    }
  } catch (e) {
    /* 网络错误等，继续走下方兜底 */
  }

  // 令牌无效 / 已过期 / 请求失败 → 清掉残留登录态，以游客身份重新开始
  clearAllAuthCache();
  return guestLogin();
}

window.clearAllAuthCache = clearAllAuthCache;
window.autoAuthenticate = autoAuthenticate;

// ==================== 初始化 ====================
function init() {
  // createStars(); // 注释掉星星生成，减少性能消耗
  loadViewStateFromDB();
  renderRooms();
  // 页面加载时自动认证：有有效令牌则保持登录，否则以游客进入
  autoAuthenticate();

  // 延迟检查：确保用户信息栏最终会显示（解决异步操作竞态问题）
  setTimeout(() => {
    const userSettingsBtn = document.getElementById('userSettingsBtn');
    const token = localStorage.getItem('skyToken');
    const nickname = localStorage.getItem('skyNickname');
    if (userSettingsBtn && token && nickname && userSettingsBtn.style.display === 'none') {
      if (typeof updateUserBadge === 'function') {
        updateUserBadge();
      } else {
        userSettingsBtn.style.display = 'flex';
      }
    }
  }, 2000);
}

function createStars() {
  const container = document.getElementById('starsBg');
  if (!container) return;
  
  for (let i = 0; i < 150; i++) {
    const star = document.createElement('div');
    star.className = 'star';
    star.style.left = Math.random() * 100 + '%';
    star.style.top = Math.random() * 100 + '%';
    star.style.setProperty('--duration', (2 + Math.random() * 3) + 's');
    star.style.setProperty('--opacity', 0.3 + Math.random() * 0.7);
    star.style.animationDelay = Math.random() * 5 + 's';
    container.appendChild(star);
  }
  
  for (let i = 0; i < 20; i++) {
    const orb = document.createElement('div');
    orb.className = 'orb';
    orb.style.left = Math.random() * 100 + '%';
    orb.style.animationDelay = Math.random() * 8 + 's';
    orb.style.animationDuration = (6 + Math.random() * 6) + 's';
    container.appendChild(orb);
  }
}

// ==================== 昵称管理 ====================

// 退出登录
async function logout() {
  // 通过 WS 发送退出登录指令，让服务端立即清理 lobbyClients 并通知好友离线
  try {
    if (window.lobbyWsRef && window.lobbyWsRef.readyState === WebSocket.OPEN) {
      window.lobbyWsRef.send(JSON.stringify({ type: 'lobby_leave' }));
      // 给服务端一点时间处理（50ms 足够发送消息）
      await new Promise(r => setTimeout(r, 50));
    }
  } catch (e) { /* ignore */ }

  const token = localStorage.getItem('skyToken');
  // 标记离线
  if (token) {
    try {
      await fetch('/sky/api/offline', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token }
      });
    } catch (e) { /* ignore */ }
  }
  // 清除所有登录态 / 身份 / 用户数据缓存，避免后续游客继承上一位用户的信息
  clearAllAuthCache();
  window.location.reload();
}

window.logout = logout;

// ==================== 分组大窗口 Modal（标签切换） ====================
const GROUP_CONFIG = {
  profile: {
    title: '我的',
    tabs: [
      { id: 'changeIdentity', label: '更换身份', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`, inline: true },
      { id: 'avatarSelect', label: '头像选择', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="7" r="4"/><path d="M4.93 19.93A9.97 9.97 0 0 1 12 16c2.62 0 5 1.01 6.77 2.66"/></svg>`, inline: true },
      { id: 'changeOutfit', label: '更换装扮', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`, inline: true },
      { id: 'effectsToggle', label: '特效开关', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="5" width="22" height="14" rx="7" ry="7"/><circle cx="8" cy="12" r="3"/></svg>`, inline: true }
    ]
  },
  shop: {
    title: '商城',
    tabs: [
      { id: 'recharge', label: '蜡烛充值', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`, inline: true },
      { id: 'rentRoom', label: '租用房间', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`, inline: true },
      { id: 'effects', label: '特效中心', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`, inline: true }
    ]
  },
  social: {
    title: '社交',
    tabs: [
      { id: 'friends', label: '好友列表', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`, inline: true },
      { id: 'favorites', label: '收藏房间', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`, inline: true },
      { id: 'online', label: '在线用户', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="21.17" y1="8" x2="12" y2="8"/><line x1="3.95" y1="6.06" x2="8.54" y2="14"/><line x1="10.88" y1="21.94" x2="15.46" y2="14"/></svg>`, inline: true }
    ]
  }
};

// 渲染个人设置顶部信息栏（头像/昵称/等级/蜡烛/经验合并）
function renderProfileTopInfo(el) {
  if (!el) return;
  var nickname = localStorage.getItem('skyNickname') || '光之子';
  var avatar = localStorage.getItem('skyAvatar');
  var avatarHtml = avatar ? '<img src="' + getAvatarUrl(avatar) + '" style="width:48px;height:48px;border-radius:50%;object-fit:cover;">' : '<div style="width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:22px;">✨</div>';

  // 消费等级信息（来自后端 vip_levels 表）
  var vipName = '普通玩家';
  var vipColor = '#94a3b8';
  if (currentVipInfo) {
    vipName = currentVipInfo.name || '普通玩家';
    vipColor = currentVipInfo.color || '#94a3b8';
  }

  var candlesEl = document.getElementById('headerCandles') || document.getElementById('userCandles');
  var candles = candlesEl ? candlesEl.textContent : '0';
  var levelEl = document.getElementById('headerLevel') || document.getElementById('userLevel');
  var levelText = levelEl ? levelEl.textContent : 'Lv.1';

  el.style.display = 'block';
  el.innerHTML =
    '<div style="display:flex;align-items:center;gap:16px;padding:12px 16px;background:rgba(255,255,255,0.03);border-radius:12px;">' +
      // 头像
      '<div style="flex-shrink:0;width:48px;height:48px;">' + avatarHtml + '</div>' +
      // 昵称 + 消费等级
      '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:17px;font-weight:700;">' + escapeHtml(nickname) + '</div>' +
        '<div style="font-size:12px;color:' + vipColor + ';margin-top:2px;">' + vipName + '</div>' +
      '</div>' +
      // 蜡烛 + 等级
      '<div style="text-align:right;flex-shrink:0;">' +
        '<div style="font-size:14px;"><span style="color:#FFD700;">🕯️</span> <span style="color:#FFD700;font-weight:600;">' + candles + '</span></div>' +
        '<div style="font-size:13px;margin-top:4px;"><span style="color:#9333EA;">⭐</span> <span style="color:#9333EA;font-weight:600;">' + levelText + '</span></div>' +
      '</div>' +
    '</div>' +
    // 经验值行
    '<div style="margin-top:8px;padding:6px 16px;background:rgba(255,255,255,0.02);border-radius:8px;display:flex;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.45);">' +
      '<span id="gExpDetail">经验值: --</span>' +
      '<span id="gNextLevel">下一级需 -- 经验</span>' +
    '</div>';

  // 异步加载等级详情
  var token = getCurrentToken();
  if (token) {
    fetch((window.API_BASE || '/sky/api') + '/user/level', {
      headers: { 'Authorization': 'Bearer ' + token }
    }).then(function(r) { return r.json(); }).then(function(result) {
      if (result.code === 200 && result.data) {
        var expEl = document.getElementById('gExpDetail');
        if (expEl && result.data.exp !== undefined) {
          expEl.textContent = '经验值: ' + result.data.exp;
        }
        var nextEl = document.getElementById('gNextLevel');
        if (nextEl && result.data.nextLevelExp !== undefined) {
          nextEl.textContent = '下一级需 ' + result.data.nextLevelExp + ' 经验';
        }
      }
    }).catch(function() {});
  }
}

window.showGroupModal = function(group) {
  var config = GROUP_CONFIG[group];
  if (!config) return;

  var modal = document.getElementById('groupModal');
  var titleEl = document.getElementById('groupModalTitle');
  var tabsEl = document.getElementById('groupTabs');
  var contentEl = document.getElementById('groupTabContent');
  var topInfoEl = document.getElementById('groupTopInfo');

  // 设置标题
  titleEl.textContent = config.title;

  // 渲染顶部信息栏（仅个人设置）
  if (group === 'profile') {
    renderProfileTopInfo(topInfoEl);
  } else if (topInfoEl) {
    topInfoEl.style.display = 'none';
  }

  // 渲染标签栏
  tabsEl.innerHTML = config.tabs.map(function(t, i) {
    return '<button class="group-tab' + (i === 0 ? ' active' : '') + '" data-index="' + i + '" data-id="' + t.id + '" onclick="switchGroupTab(\'' + group + '\', ' + i + ')">' + t.icon + '<span>' + t.label + '</span></button>';
  }).join('');

  // 渲染第一个标签内容
  var firstTab = config.tabs[0];
  if (firstTab.inline) {
    renderGroupTabContent(group, 0);
  } else if (firstTab.action) {
    contentEl.innerHTML = '<div style="text-align:center;padding:40px 20px;color:rgba(255,255,255,0.45);">' +
      '<div style="font-size:48px;margin-bottom:16px;opacity:0.3;">📋</div>' +
      '<div style="font-size:15px;font-weight:600;margin-bottom:8px;color:rgba(255,255,255,0.7);">选择功能标签</div>' +
      '<div style="font-size:13px;">点击上方标签打开对应功能</div>' +
    '</div>';
  }

  // 显示模态框
  modal.style.display = 'flex';
  // 触发过渡动画
  requestAnimationFrame(function() {
    modal.classList.add('active');
  });
};

window.closeGroupModal = function() {
  var modal = document.getElementById('groupModal');
  if (modal) {
    modal.classList.remove('active');
    // 等待过渡动画完成后隐藏
    setTimeout(function() {
      modal.style.display = 'none';
    }, 250);
  }
};

window.switchGroupTab = function(group, index) {
  var config = GROUP_CONFIG[group];
  if (!config) return;

  var tabsEl = document.getElementById('groupTabs');
  var tabBtns = tabsEl.querySelectorAll('.group-tab');
  tabBtns.forEach(function(btn, i) {
    btn.classList.toggle('active', i === index);
  });

  var tab = config.tabs[index];
  if (tab.inline) {
    renderGroupTabContent(group, index);
  } else if (tab.action) {
    // 非 inline 标签：关闭大窗口，执行外部动作
    closeGroupModal();
    // 延迟执行以避免界面卡顿
    setTimeout(function() {
      // 解析动作表达式并执行
      try {
        // 支持函数调用表达式如 showRechargeModal() 或属性如 RoomShop.showModal
        new Function(tab.action)();
      } catch (e) {
        console.error('执行标签动作失败:', tab.action, e);
      }
    }, 100);
  }
};

function renderGroupTabContent(group, index) {
  var config = GROUP_CONFIG[group];
  if (!config) return;
  var tab = config.tabs[index];
  if (!tab) return;

  var contentEl = document.getElementById('groupTabContent');

  if (tab.id === 'profileInfo') {
    // 个人信息 - 显示头像、昵称、蜡烛、等级
    var nickname = localStorage.getItem('skyNickname') || '光之子';
    var avatar = localStorage.getItem('skyAvatar');
    var avatarHtml = avatar ? '<img src="' + getAvatarUrl(avatar) + '" style="width:64px;height:64px;border-radius:50%;object-fit:cover;">' : '<div style="width:64px;height:64px;border-radius:50%;background:rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:28px;">✨</div>';

    contentEl.innerHTML = '<div style="text-align:center;padding:20px 0;">' +
      '<div style="margin:0 auto 16px;width:64px;height:64px;">' + avatarHtml + '</div>' +
      '<div style="font-size:20px;font-weight:700;margin-bottom:8px;">' + escapeHtml(nickname) + '</div>' +
      '<div style="display:flex;justify-content:center;gap:24px;margin:16px 0;">' +
        '<div><span style="color:#FFD700;font-size:14px;">🕯️ </span><span id="gCandles" class="candle-count" style="color:#FFD700;font-weight:600;">' + ((document.getElementById('headerCandles') || document.getElementById('userCandles')) ? (document.getElementById('headerCandles') || document.getElementById('userCandles')).textContent : '0') + '</span></div>' +
        '<div><span style="color:#9333EA;font-size:14px;">⭐ </span><span id="gLevel" style="color:#9333EA;font-weight:600;">' + ((document.getElementById('headerLevel') || document.getElementById('userLevel')) ? (document.getElementById('headerLevel') || document.getElementById('userLevel')).textContent : 'Lv.1') + '</span></div>' +
      '</div>' +
    '</div>';

  } else if (tab.id === 'myLevel') {
    // 我的等级 - 显示等级详情
    var levelText = (document.getElementById('headerLevel') || document.getElementById('userLevel')) ? (document.getElementById('headerLevel') || document.getElementById('userLevel')).textContent : 'Lv.1';
    // 尝试从服务器获取等级详情
    fetch(API_BASE + '/user/level', {
      headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
    }).then(function(r) { return r.json(); }).then(function(result) {
      if (result.code === 200 && result.data) {
        var levelEl = document.getElementById('gLevelDetail');
        if (levelEl) {
          levelEl.textContent = 'Lv.' + result.data.level;
        }
        var expEl = document.getElementById('gExpDetail');
        if (expEl && result.data.exp !== undefined) {
          expEl.textContent = '经验值: ' + result.data.exp;
        }
        var nextEl = document.getElementById('gNextLevel');
        if (nextEl && result.data.nextLevelExp !== undefined) {
          nextEl.textContent = '下一级需 ' + result.data.nextLevelExp + ' 经验';
        }
      }
    }).catch(function() {});

    contentEl.innerHTML = '<div style="text-align:center;padding:40px 20px;">' +
      '<div style="font-size:48px;font-weight:800;color:#9333EA;margin-bottom:12px;text-shadow:0 0 20px rgba(147,51,234,0.3);" id="gLevelDetail">' + levelText + '</div>' +
      '<div style="color:rgba(255,255,255,0.6);font-size:14px;margin-bottom:8px;" id="gExpDetail">经验值: --</div>' +
      '<div style="color:rgba(255,255,255,0.4);font-size:13px;" id="gNextLevel">下一级需 -- 经验</div>' +
    '</div>';

  } else if (tab.id === 'changeIdentity') {
    // 更换身份 - 昵称编辑（头像选择已移至独立标签）
    var curNick = localStorage.getItem('skyNickname') || '';

    contentEl.innerHTML =
      // 昵称输入
      '<div style="margin-bottom:14px;">' +
        '<label style="display:block;font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:4px;">昵称</label>' +
        '<div style="display:flex;gap:8px;">' +
          '<input id="gNickInput" class="sky-input" type="text" value="' + escapeHtml(curNick) + '" placeholder="输入昵称" maxlength="20" style="flex:1;">' +
          '<button class="sky-btn secondary" onclick="document.getElementById(\'gNickInput\').value=generateSkyName();" style="flex-shrink:0;padding:0 12px;">随机</button>' +
        '</div>' +
      '</div>' +
      // 保存按钮
      '<button class="sky-btn" style="width:100%;" onclick="saveIdentityFromTab()">保存身份</button>';

  } else if (tab.id === 'avatarSelect') {
    // 头像选择 - 独立的头像选择标签
    var curAv = localStorage.getItem('skyAvatar') || '';

    var levelKeys = Object.keys(avatarLevels).map(Number).sort(function(a,b){return a-b;});
    var defaultTab = levelKeys[0];
    for (var t = 0; t < levelKeys.length; t++) {
      var lv = levelKeys[t];
      var d = avatarLevels[lv];
      if (d && d.ids.length > 0 && lv <= currentUserVipLevel) { defaultTab = lv; break; }
    }

    // 标签栏
    var tabBarHtml = '<div style="display:flex;gap:4px;margin-bottom:10px;flex-wrap:wrap;">';
    for (var i = 0; i < levelKeys.length; i++) {
      var lv = levelKeys[i];
      var data = avatarLevels[lv];
      if (!data || data.ids.length === 0) continue;
      var unlocked = lv <= currentUserVipLevel;
      var active = lv === defaultTab;
      tabBarHtml += '<div class="g-avatar-tab" data-level="' + lv + '" onclick="switchGAvatarTab(' + lv + ')" style="padding:4px 10px;border-radius:6px;cursor:pointer;font-size:12px;display:flex;align-items:center;gap:4px;background:' + (active ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)') + ';border:1px solid ' + (active ? 'rgba(102,126,234,0.5)' : 'rgba(255,255,255,0.1)') + ';color:' + (active ? '#fff' : 'rgba(255,255,255,0.6)') + ';' + (unlocked ? '' : 'opacity:0.5') + '">' +
        data.name +
      '</div>';
    }
    tabBarHtml += '</div>';

    var gridHtml = '';
    var defaultData = avatarLevels[defaultTab];
    if (defaultData) {
      var unlocked = defaultTab <= currentUserVipLevel;
      gridHtml += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:4px;">';
      defaultData.ids.forEach(function(id) {
        var sel = id === curAv ? ' selected' : '';
        var opacity = unlocked ? '1' : '0.3';
        gridHtml += '<div class="avatar-option' + sel + '" data-avid="' + id + '" onclick="' + (unlocked ? "selectGridAvatar('" + id + "')" : '') + '" style="opacity:' + opacity + ';cursor:' + (unlocked ? 'pointer' : 'not-allowed') + ';aspect-ratio:1;border-radius:8px;overflow:hidden;border:2px solid ' + (sel ? 'var(--accent-color,#667eea)' : 'transparent') + ';transition:all 0.2s;">' +
          '<img src="' + getAvatarUrl(id) + '" style="width:100%;height:100%;object-fit:cover;">' +
        '</div>';
      });
      gridHtml += '</div>';
    }

    contentEl.innerHTML =
      '<div style="margin-bottom:14px;">' +
        '<label style="display:block;font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:4px;">选择头像（按消费等级分类）</label>' +
        tabBarHtml +
        '<div id="gAvatarGrid" style="max-height:360px;overflow-y:auto;padding:2px 0;">' +
          gridHtml +
        '</div>' +
      '</div>' +
      '<button class="sky-btn" style="width:100%;" onclick="saveAvatarFromSelectTab()">保存头像</button>';

  } else if (tab.id === 'changeOutfit') {
    // 更换装扮 - 主题选择器
    var THEMES = [
      { key: 'game',         label: '默认',   icon: '🎨', color: 'linear-gradient(135deg,#667eea,#764ba2)' },
      { key: 'sky',          label: '光遇',   icon: '🕊️', color: 'linear-gradient(135deg,#f5af19,#f12711)' },
      { key: 'skyDawn',      label: '晨岛',   icon: '🏝️', color: 'linear-gradient(135deg,#fddb92,#d1fdff)' },
      { key: 'skyPrairie',   label: '云野',   icon: '🌿', color: 'linear-gradient(135deg,#a8e063,#56ab2f)' },
      { key: 'skyForest',    label: '雨林',   icon: '🌧️', color: 'linear-gradient(135deg,#4facfe,#00f2fe)' },
      { key: 'skyValley',    label: '霞谷',   icon: '🌅', color: 'linear-gradient(135deg,#fa709a,#fee140)' },
      { key: 'skyWasteland', label: '暮土',   icon: '💀', color: 'linear-gradient(135deg,#434343,#000000)' },
      { key: 'skyVault',     label: '禁阁',   icon: '🌌', color: 'linear-gradient(135deg,#9796f0,#fbc7d4)' }
    ];
    var currentTheme = localStorage.getItem('skyroom_theme') || 'game';

    contentEl.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;padding:8px 0;">' +
      THEMES.map(function(t) {
        var isActive = t.key === currentTheme;
        return '<div onclick="applyTheme(\'' + t.key + '\');document.querySelectorAll(\'.theme-card\').forEach(function(c){c.classList.remove(\'active\')});this.classList.add(\'active\');" class="theme-card' + (isActive ? ' active' : '') + '" style="cursor:pointer;border-radius:12px;padding:16px 12px;text-align:center;background:' + t.color + ';transition:all 0.25s;border:2px solid ' + (isActive ? '#fff' : 'transparent') + ';box-shadow:' + (isActive ? '0 0 20px rgba(255,255,255,0.3)' : '0 4px 12px rgba(0,0,0,0.2)') + ';">' +
          '<div style="font-size:32px;margin-bottom:6px;">' + t.icon + '</div>' +
          '<div style="font-size:13px;font-weight:700;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,0.3);">' + t.label + '</div>' +
          (isActive ? '<div style="font-size:11px;color:rgba(255,255,255,0.8);margin-top:4px;background:rgba(255,255,255,0.2);border-radius:4px;padding:2px 6px;display:inline-block;">使用中</div>' : '') +
        '</div>';
      }).join('') +
    '</div>';

  } else if (tab.id === 'effectsToggle') {
    // 特效开关 - 从 EffectsShop/EffectsPlayer 读取设置
    var s = {};
    try {
      if (window.EffectsPlayer && EffectsPlayer.getSettings) {
        s = EffectsPlayer.getSettings();
      }
    } catch(e) {}
    var ena = s.enabled !== false;
    var bOn = s.blockOnline || false;
    var bEn = s.blockEnter || false;
    var bMsg = s.blockMessage || false;
    contentEl.innerHTML =
      '<div style="padding:4px 0;">' +
        '<div style="margin-bottom:16px;">' +
          '<div style="font-size:14px;font-weight:600;color:var(--text-primary, rgba(255,255,255,0.9));margin-bottom:4px;">屏蔽设置</div>' +
          '<div style="font-size:12px;color:var(--text-muted, rgba(255,255,255,0.4));">大量用户同时使用特效可能导致卡顿，可在此屏蔽他人特效。</div>' +
        '</div>' +
        // 全局开关
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;">' +
          '<div><div style="font-size:14px;color:var(--text-tag, rgba(255,255,255,0.8));">全局特效开关</div><div style="font-size:12px;color:var(--text-muted, rgba(255,255,255,0.35));margin-top:2px;">关闭后将屏蔽所有特效</div></div>' +
          '<label class="ep-toggle"><input type="checkbox" ' + (ena ? 'checked' : '') + ' onchange="EffectsShop.toggleSetting(\'enabled\',this.checked)"><span class="ep-toggle-slider"></span></label>' +
        '</div>' +
        '<div style="height:1px;background:var(--glass-border, rgba(255,255,255,0.08));opacity:0.35;margin:8px 0;"></div>' +
        // 上线特效
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;">' +
          '<div><div style="font-size:14px;color:var(--text-tag, rgba(255,255,255,0.8));">屏蔽上线特效</div><div style="font-size:12px;color:var(--text-muted, rgba(255,255,255,0.35));margin-top:2px;">不显示其他用户的上线特效</div></div>' +
          '<label class="ep-toggle"><input type="checkbox" ' + (bOn ? 'checked' : '') + ' onchange="EffectsShop.toggleSetting(\'blockOnline\',this.checked)"><span class="ep-toggle-slider"></span></label>' +
        '</div>' +
        // 进场特效
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;">' +
          '<div><div style="font-size:14px;color:var(--text-tag, rgba(255,255,255,0.8));">屏蔽进场特效</div><div style="font-size:12px;color:var(--text-muted, rgba(255,255,255,0.35));margin-top:2px;">不显示其他用户的房间进场特效</div></div>' +
          '<label class="ep-toggle"><input type="checkbox" ' + (bEn ? 'checked' : '') + ' onchange="EffectsShop.toggleSetting(\'blockEnter\',this.checked)"><span class="ep-toggle-slider"></span></label>' +
        '</div>' +
        // 消息特效
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;">' +
          '<div><div style="font-size:14px;color:var(--text-tag, rgba(255,255,255,0.8));">屏蔽消息特效</div><div style="font-size:12px;color:var(--text-muted, rgba(255,255,255,0.35));margin-top:2px;">不显示其他用户的聊天消息特效</div></div>' +
          '<label class="ep-toggle"><input type="checkbox" ' + (bMsg ? 'checked' : '') + ' onchange="EffectsShop.toggleSetting(\'blockMessage\',this.checked)"><span class="ep-toggle-slider"></span></label>' +
        '</div>' +
      '</div>';

  } else if (tab.id === 'recharge') {
    // 蜡烛充值 inline 完整流程
    contentEl.innerHTML =
      '<div id="rechStepSelect">' +
        '<div style="font-size:13px;color:rgba(255,255,255,0.6);margin-bottom:12px;">选择充值数量</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:12px;">' +
          [10,50,100,200,500,1000].map(function(a) {
            return '<div class="rech-opt" data-amt="' + a + '" onclick="selInlineRech(' + a + ')" style="cursor:pointer;border-radius:10px;padding:14px 8px;text-align:center;background:rgba(255,255,255,0.04);border:2px solid rgba(255,255,255,0.06);transition:all 0.2s;">' +
              '<div style="font-size:20px;font-weight:700;">🕯️' + a + '</div>' +
              '<div style="font-size:12px;color:rgba(255,255,255,0.4);margin-top:2px;">¥' + a + '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:rgba(255,255,255,0.03);border-radius:8px;margin-bottom:12px;">' +
          '<span style="font-size:13px;color:rgba(255,255,255,0.6);">已选择：</span>' +
          '<span style="font-size:16px;font-weight:700;color:#FFD700;"><span id="rechSelectedAmt">0</span> 根</span>' +
        '</div>' +
        '<button id="rechConfirmBtn" class="sky-btn" style="width:100%;" disabled onclick="doInlineRecharge()">确认充值</button>' +
      '</div>' +
      '<div id="rechStepQrcode" style="display:none;">' +
        '<div style="text-align:center;padding:16px 0;">' +
          '<div style="width:180px;height:180px;margin:0 auto 12px;background:rgba(255,255,255,0.08);border-radius:12px;display:flex;align-items:center;justify-content:center;">' +
            '<img id="rechQrImg" src="" style="width:160px;height:160px;">' +
          '</div>' +
          '<div style="font-size:13px;color:rgba(255,255,255,0.6);">扫描二维码完成充值</div>' +
          '<div style="font-size:14px;font-weight:700;color:#FFD700;margin:4px 0;">充值 <span id="rechQrAmt">0</span> 根蜡烛</div>' +
          '<div style="font-size:12px;color:rgba(255,255,255,0.35);margin-bottom:12px;">二维码有效期：<span id="rechCountdown">10:00</span></div>' +
          '<div style="display:flex;gap:8px;justify-content:center;">' +
            '<button class="sky-btn secondary" style="flex:1;" onclick="backRechSelect()">返回</button>' +
            '<button class="sky-btn" style="flex:1;background:linear-gradient(135deg,#FFD700,#FFA500);color:#1a1a2e;" onclick="simRechScan()">模拟扫码</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="rechStepSuccess" style="display:none;text-align:center;padding:40px 0;">' +
        '<div style="font-size:48px;margin-bottom:12px;">✅</div>' +
        '<div style="font-size:18px;font-weight:700;margin-bottom:4px;">充值成功</div>' +
        '<div style="font-size:14px;color:#FFD700;margin-bottom:4px;">+<span id="rechSuccessAmt">0</span> 根蜡烛</div>' +
        '<div style="font-size:12px;color:rgba(255,255,255,0.45);">蜡烛已到账</div>' +
      '</div>';

  } else if (tab.id === 'rentRoom') {
    // 租用房间 inline - 从 RoomShop 加载定价
    var roomCandles = 0;
    try { roomCandles = parseInt((document.getElementById('headerCandles') || document.getElementById('userCandles')).textContent) || 0; } catch(e) {}
    var opts = [];
    try { opts = window.RoomShop ? RoomShop.rentalOptions : []; } catch(e) {}
    if (!opts.length) {
      opts = [
        { id:'1h', name:'1小时', duration:3600, price:2, description:'临时聊天' },
        { id:'3h', name:'3小时', duration:10800, price:5, description:'小型聚会' },
        { id:'1d', name:'1天', duration:86400, price:10, description:'全天可用' },
        { id:'7d', name:'7天', duration:604800, price:50, description:'周卡，最划算' }
      ];
    }
    var _x = '_' + Date.now();
    contentEl.innerHTML =
      '<form autocomplete="off" style="display:contents;">' +
      '<div style="margin-bottom:12px;text-align:center;font-size:14px;color:rgba(255,255,255,0.7);">当前 🕯️<span style="color:#FFD700;font-weight:700;">' + roomCandles + '</span></div>' +
      '<div style="margin-bottom:10px;">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5);display:block;margin-bottom:4px;">房间名称</label>' +
        '<input id="rrName" class="sky-input" type="text" placeholder="请输入房间名称" maxlength="20" autocomplete="off" name="rrn_' + _x + '" style="width:100%;box-sizing:border-box;">' +
      '</div>' +
      '<div style="margin-bottom:10px;">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5);display:block;margin-bottom:4px;">房间介绍</label>' +
        '<textarea id="rrDesc" class="sky-input" placeholder="请输入房间介绍" maxlength="100" rows="2" style="width:100%;box-sizing:border-box;resize:none;" autocomplete="off" name="rrd_' + _x + '"></textarea>' +
      '</div>' +
      '<div style="margin-bottom:10px;">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5);display:block;margin-bottom:4px;">房间密码（可选）</label>' +
        '<input id="rrSecret" class="sky-input" type="password" placeholder="不设置则留空" maxlength="20" autocomplete="new-password" name="rrs_' + _x + '" style="width:100%;box-sizing:border-box;">' +
      '</div>' +
      '<div style="margin-bottom:10px;">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5);display:block;margin-bottom:4px;">房间类型</label>' +
        '<select id="rrType" class="sky-input" style="width:100%;box-sizing:border-box;" onchange="window.refreshInlineRentDurations && window.refreshInlineRentDurations()">' + roomTypeOptionsHtml('full') + '</select>' +
      '</div>' +
      '<div style="margin-bottom:14px;">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5);display:block;margin-bottom:4px;">租用时长</label>' +
        '<select id="rrDuration" class="sky-input" style="width:100%;box-sizing:border-box;">' +
          '<option value="">加载中…</option>' +
        '</select>' +
      '</div>' +
      '<button class="sky-btn" style="width:100%;" type="button" onclick="doInlineRentRoom()">租用房间</button>' +
      '<div id="rrResult" style="margin-top:8px;text-align:center;font-size:13px;display:none;"></div>' +
      '</form>';
    // 强制清除浏览器自动填充
    setTimeout(function(){
      var _n = document.getElementById('rrName');
      var _p = document.getElementById('rrSecret');
      var _d = document.getElementById('rrDesc');
      if (_n) _n.value = '';
      if (_p) _p.value = '';
      if (_d) _d.value = '';
    }, 50);
    // 按当前房间类型加载对应的租用套餐
    window.refreshInlineRentDurations && window.refreshInlineRentDurations();

  } else if (tab.id === 'effects') {
    // 特效中心 inline - 直接载入完整 EffectsShop 功能
    contentEl.innerHTML = '<div id="effectsInlineContainer" style="height:100%;position:relative;"><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,0.45);font-size:14px;">✨ 特效中心加载中...</div></div>';
    // 异步加载数据和渲染
    if (window.EffectsShop) {
      EffectsShop.loadDataAndRenderInline(document.getElementById('effectsInlineContainer'));
    } else {
      contentEl.innerHTML = '<div style="text-align:center;padding:40px 20px;color:rgba(255,255,255,0.45);">特效系统加载中...</div>';
    }

  } else if (tab.id === 'friends') {
    // 好友列表 inline
    contentEl.innerHTML = '<div id="friendsPanelContent"></div>';
    if (typeof loadFriends === 'function') loadFriends();

  } else if (tab.id === 'favorites') {
    // 收藏房间 inline
    contentEl.innerHTML = '<div id="favoritesPanelContent"></div>';
    if (typeof loadFavorites === 'function') loadFavorites();

  } else if (tab.id === 'online') {
    // 在线用户 inline
    contentEl.innerHTML = '<div id="onlineUsersPanelContent"></div>';
    if (typeof loadOnlineUsers === 'function') loadOnlineUsers();

  } else {
    contentEl.innerHTML = '<div style="text-align:center;padding:40px 20px;color:rgba(255,255,255,0.45);">' +
      '<div style="font-size:15px;font-weight:600;margin-bottom:4px;">功能加载中</div>' +
      '<div style="font-size:12px;">请稍候...</div>' +
    '</div>';
  }
}

// 全局装扮切换（供 inline onclick 调用）
window.applyTheme = function(themeName) {
  var THEMES = {
    game:         { file: '/sky/css/themes/theme-game.css' },
    sky:          { file: '/sky/css/themes/theme-sky.css' },
    skyDawn:      { file: '/sky/css/themes/theme-sky-dawn.css' },
    skyPrairie:   { file: '/sky/css/themes/theme-sky-prairie.css' },
    skyForest:    { file: '/sky/css/themes/theme-sky-forest.css' },
    skyValley:    { file: '/sky/css/themes/theme-sky-valley.css' },
    skyWasteland: { file: '/sky/css/themes/theme-sky-wasteland.css' },
    skyVault:     { file: '/sky/css/themes/theme-sky-vault.css' }
  };
  var link = document.getElementById('themeCss');
  if (!link) return;
  var file = THEMES[themeName] ? THEMES[themeName].file : THEMES.game.file;
  link.href = file;
  localStorage.setItem('skyroom_theme', themeName);
  // 同步保存到数据库
  if (typeof saveUserSetting === 'function') {
    saveUserSetting('theme', themeName);
  }
};

// 更换身份标签页：选择头像
window.selectGridAvatar = function(id) {
  // 更新选中状态
  document.querySelectorAll('#gAvatarGrid .avatar-option').forEach(function(el) {
    el.classList.toggle('selected', el.dataset.avid === id);
    el.style.borderColor = el.dataset.avid === id ? 'var(--accent-color,#667eea)' : 'transparent';
  });
};

// 切换身份标签页的头像等级
window.switchGAvatarTab = function(level) {
  var curAv = localStorage.getItem('skyAvatar') || '';
  var data = avatarLevels[level];
  if (!data) return;
  var unlocked = level <= currentUserVipLevel;

  document.querySelectorAll('.g-avatar-tab').forEach(function(tab) {
    var lv = parseInt(tab.getAttribute('data-level'));
    var isActive = lv === level;
    tab.style.background = isActive ? 'rgba(102,126,234,0.3)' : 'rgba(255,255,255,0.05)';
    tab.style.border = isActive ? '1px solid rgba(102,126,234,0.5)' : '1px solid rgba(255,255,255,0.1)';
    tab.style.color = isActive ? '#fff' : 'rgba(255,255,255,0.6)';
  });

  var grid = document.getElementById('gAvatarGrid');
  if (!grid) return;
  var html = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:4px;">';
  data.ids.forEach(function(id) {
    var sel = id === curAv ? ' selected' : '';
    var opacity = unlocked ? '1' : '0.3';
    html += '<div class="avatar-option' + sel + '" data-avid="' + id + '" onclick="' + (unlocked ? "selectGridAvatar('" + id + "')" : '') + '" style="opacity:' + opacity + ';cursor:' + (unlocked ? 'pointer' : 'not-allowed') + ';aspect-ratio:1;border-radius:8px;overflow:hidden;border:2px solid ' + (sel ? 'var(--accent-color,#667eea)' : 'transparent') + ';transition:all 0.2s;">' +
      '<img src="' + getAvatarUrl(id) + '" style="width:100%;height:100%;object-fit:cover;">' +
    '</div>';
  });
  html += '</div>';
  grid.innerHTML = html;
};

// 消费中心 inline 辅助函数
window.selInlineRech = function(amt) {
  document.querySelectorAll('#rechStepSelect .rech-opt').forEach(function(el) {
    el.classList.toggle('active', parseInt(el.dataset.amt) === amt);
  });
  document.getElementById('rechSelectedAmt').textContent = amt;
  document.getElementById('rechConfirmBtn').disabled = false;
  window._rechAmt = amt;
};
window.doInlineRecharge = function() {
  var amt = window._rechAmt || 0;
  if (amt <= 0) return;
  var btn = document.getElementById('rechConfirmBtn');
  if (btn) { btn.disabled = true; btn.textContent = '创建订单中...'; }
  var token = getCurrentToken();
  if (!token) { showCustomAlert('请先登录'); if(btn){btn.disabled=false;btn.textContent='确认充值';} return; }
  fetch((window.API_BASE||'/sky/api')+'/currency/recharge/create', {
    method: 'POST', headers: {'Content-Type':'application/json','Authorization':'Bearer '+token},
    body: JSON.stringify({amount: amt})
  }).then(function(r){return r.json()}).then(function(result){
      if (result.code===200 && result.data) {
        document.getElementById('rechStepSelect').style.display='none';
        document.getElementById('rechStepQrcode').style.display='block';
        document.getElementById('rechQrAmt').textContent=amt;
        var qrImg=document.getElementById('rechQrImg');
        qrImg.src=(window.API_BASE||'/sky/api')+'/qr/generate?text='+encodeURIComponent(result.data.qrContent||'');
        startRechCountdown(result.data);
      } else {
        showCustomAlert(result.message||'创建订单失败');
        if(btn){btn.disabled=false;btn.textContent='确认充值';}
      }
  }).catch(function(e){
    showCustomAlert('创建订单失败: '+e.message);
    if(btn){btn.disabled=false;btn.textContent='确认充值';}
  });
};
window.backRechSelect = function() {
  clearRechTimer();
  document.getElementById('rechStepSelect').style.display='block';
  document.getElementById('rechStepQrcode').style.display='none';
};
window.simRechScan = function() {
  var oid = window._rechOrderId;
  if (!oid) return;
  var scanUrl = location.protocol + '//' + location.host + '/sky/api/currency/recharge/scan/' + oid;
  window.open(scanUrl, '_blank');
  // 监听页面关闭后刷新
  var checkInterval = setInterval(function() {
    if (!scanUrl) { clearInterval(checkInterval); return; }
    clearRechTimer();
    var _q = document.getElementById('rechStepQrcode'); if (_q) _q.style.display='none';
    var _s = document.getElementById('rechStepSuccess'); if (_s) _s.style.display='block';
    var _a = document.getElementById('rechSuccessAmt'); if (_a) _a.textContent = window._rechAmt||0;
    if (window.CurrencySystem) CurrencySystem.refresh();
    clearInterval(checkInterval);
    setTimeout(function(){location.reload();},2000);
  }, 3000);
};
var _rechTimer = null;
function startRechCountdown(data) {
  window._rechOrderId = data.orderId;
  var expiry = data.expireAt || data.expire_at || (Date.now() + 600000);
  var endTime = typeof expiry === 'number' && expiry > 1e12 ? expiry : Date.now() + 600000;
  clearRechTimer();
  function tick() {
    var left = Math.max(0, Math.floor((endTime - Date.now())/1000));
    var m = Math.floor(left/60), s = left%60;
    var el = document.getElementById('rechCountdown');
    if (el) el.textContent = (m<10?'0':'')+m+':'+(s<10?'0':'')+s;
    if (left <= 0) {
      clearRechTimer();
      showCustomAlert('二维码已过期，请重新选择金额', '提示');
      backRechSelect();
    }
  }
  tick();
  _rechTimer = setInterval(tick, 1000);
}
function clearRechTimer() { if(_rechTimer){clearInterval(_rechTimer);_rechTimer=null;} }

// 按当前选中的房间类型刷新「租用时长」套餐（不同类型各自一套定价）
window.refreshInlineRentDurations = function() {
  var typeSel = document.getElementById('rrType');
  var sel = document.getElementById('rrDuration');
  if (!sel) return;
  var roomType = normalizeRoomType(typeSel ? typeSel.value : 'full');
  var form = sel.closest ? sel.closest('form') : null;
  var btn = form ? form.querySelector('button[onclick*="doInlineRentRoom"]') : null;
  sel.disabled = true;
  sel.innerHTML = '<option value="">加载中…</option>';
  if (btn) btn.disabled = true;
  fetch((window.API_BASE||'/sky/api') + '/room/pricing?roomType=' + encodeURIComponent(roomType) + '&_=' + Date.now())
    .then(function(r){ return r.json(); })
    .then(function(res){
      var sel2 = document.getElementById('rrDuration');
      if (!sel2) return;
      var list = (res && res.code === 200 && res.data ? res.data : []).filter(function(i){ return i.isActive !== false && i.is_active !== 0; });
      var btn2 = sel2.closest ? sel2.closest('form') : null;
      var b2 = btn2 ? btn2.querySelector('button[onclick*="doInlineRentRoom"]') : null;
      if (!list.length) {
        sel2.innerHTML = '<option value="">该房间类型暂未配置租用套餐</option>';
        sel2.disabled = true;
        if (b2) b2.disabled = true;
        return;
      }
      sel2.disabled = false;
      if (b2) b2.disabled = false;
      sel2.innerHTML = list.map(function(o){
        var dur = o.total_seconds || o.duration;
        var p = o.price;
        return '<option value="'+dur+'" data-price="'+p+'">'+ (o.name || o.duration_label) +' ('+p+'🕯️) - '+ (o.description||'') +'</option>';
      }).join('');
    })
    .catch(function(){
      var sel3 = document.getElementById('rrDuration');
      if (sel3) { sel3.innerHTML = '<option value="">套餐加载失败，请重试</option>'; sel3.disabled = true; }
    });
};

window.doInlineRentRoom = function() {
  var name = (document.getElementById('rrName')||{}).value || '';
  var desc = (document.getElementById('rrDesc')||{}).value || '';
  var secret = (document.getElementById('rrSecret')||{}).value || '';
  var typeSel = document.getElementById('rrType');
  var roomType = normalizeRoomType(typeSel ? typeSel.value : 'full');
  var sel = document.getElementById('rrDuration');
  var opt = (sel && sel.selectedIndex >= 0) ? sel.options[sel.selectedIndex] : null;
  if (!opt || !opt.getAttribute('data-price')) { showCustomAlert('该房间类型暂未配置租用套餐，请联系管理员'); return; }
  var duration = parseInt(sel.value);
  var price = parseInt(opt.getAttribute('data-price'));
  if (!name.trim()) { showCustomAlert('请输入房间名称'); return; }
  // 检查蜡烛余额
  var candles = 0;
  try { candles = parseInt((document.getElementById('headerCandles') || document.getElementById('userCandles')).textContent) || 0; } catch(e) {}
  if (candles < price) { showCustomAlert('蜡烛不足，需要 '+price+' 根蜡烛'); return; }
  var token = getCurrentToken();
  if (!token) { showCustomAlert('请先登录'); return; }
  var userId = localStorage.getItem('skyUserId');
  fetch((window.API_BASE||'/sky/api')+'/room/create', {
    method: 'POST', headers: {'Content-Type':'application/json','Authorization':'Bearer '+token},
    body: JSON.stringify({
      userId: userId, roomName: name.trim(), description: desc.trim(),
      password: secret, duration: duration, price: price,
      roomType: roomType,
      isPersonal: true, category: '个人房间'
    })
  }).then(function(r){return r.json()}).then(function(result){
    if (result.code===200) {
      if (typeof SkyToast !== 'undefined' && SkyToast.success) {
        SkyToast.success('🎉 房间创建成功！');
      } else if (typeof showCustomAlert === 'function') {
        showCustomAlert('房间创建成功！', '成功');
      }
      // 服务端 createRoom 已扣费，不再重复调用 spendCandles
      if (window.CurrencySystem && typeof CurrencySystem.loadFromDB === 'function') {
        CurrencySystem.loadFromDB();
      }
      // 立即刷新房间列表（不等轮询、也不依赖推送）
      if (typeof window.renderRooms === 'function') window.renderRooms();
      setTimeout(function(){
        if (typeof closeGroupModal === 'function') closeGroupModal();
      }, 1500);
    } else {
      var errMsg = result.message || '创建失败';
      if (typeof SkyToast !== 'undefined' && SkyToast.error) {
        SkyToast.error('❌ ' + errMsg);
      } else if (typeof showCustomAlert === 'function') {
        showCustomAlert(errMsg, '错误');
      }
    }
  }).catch(function(e){
    console.error('[内联租用] fetch异常:', e);
    if (typeof SkyToast !== 'undefined' && SkyToast.error) {
      SkyToast.error('❌ 请求失败，请重试');
    } else if (typeof showCustomAlert === 'function') {
      showCustomAlert('请求失败，请重试', '错误');
    }
  });
};

// 更换身份标签页：保存（仅保存昵称，头像移至独立标签）
window.saveIdentityFromTab = function() {
  var nickInput = document.getElementById('gNickInput');
  if (!nickInput) return;
  var nickname = nickInput.value.trim();
  if (!nickname) {
    nickInput.style.borderColor = '#ef4444';
    nickInput.focus();
    setTimeout(function() { nickInput.style.borderColor = ''; }, 1500);
    return;
  }

  // 保存昵称
  localStorage.setItem('skyNickname', nickname);
  currentNickname = nickname;

  // 同步更新大厅各处显示
  if (typeof updateUserBadge === 'function') updateUserBadge();
  if (typeof updateDisplayNickname === 'function') updateDisplayNickname();
  saveUserSetting('nickname', nickname);

  // 关闭大窗口（让用户看到效果）
  closeGroupModal();

  // 显示成功提示
  if (typeof SkyToast !== 'undefined' && SkyToast.success) {
    SkyToast.success('昵称已更新');
  }
};

// 头像选择标签页：保存
window.saveAvatarFromSelectTab = async function() {
  var selectedAv = document.querySelector('#gAvatarGrid .avatar-option.selected');
  var avatarId = selectedAv ? selectedAv.dataset.avid : (localStorage.getItem('skyAvatar') || getRandomAvatar());

  // 保存头像到 localStorage
  localStorage.setItem('skyAvatar', avatarId);
  currentAvatar = avatarId;

  // 同步更新大厅各处显示
  if (typeof updateUserBadge === 'function') updateUserBadge();

  // 等待服务端保存完成
  await saveUserSetting('avatar', avatarId);

  // 关闭大窗口
  closeGroupModal();

  // 显示成功提示
  if (typeof SkyToast !== 'undefined' && SkyToast.success) {
    SkyToast.success('头像已更新');
  }
};

function escapeHtml(str) {
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// 显示昵称设置弹窗
function showNicknameModal(isFirst) {
  // 已迁移到个人设置大窗口
  if (typeof window.showGroupModal === 'function') {
    window.showGroupModal('profile');
  }
}

// 已废弃 - 昵称设置移至个人设置大窗口
function hideNicknameModal() {}
function generateRandomNickname() {}
function quickSelect(name) {}
function saveNickname() {}

// 更新用户设置面板
function updateUserBadge() {
  const btn = document.getElementById('userSettingsBtn');
  const headerNickname = document.getElementById('headerNickname');
  const avatarEl = document.getElementById('userAvatar');
  
  if (headerNickname) headerNickname.textContent = currentNickname;
  
  // 使用用户选择的头像
  const savedAvatar = localStorage.getItem('skyAvatar');
  const avatarHtml = savedAvatar ? `<img src="${getAvatarUrl(savedAvatar)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">` : '✨';
  
  if (avatarEl) {
    avatarEl.innerHTML = avatarHtml;
  }
  
  // 显示设置按钮
  if (btn) btn.style.display = 'flex';
  
  // 加载等级数据
  loadLevelInfo();
}

// 获取并显示用户等级
async function loadLevelInfo() {
  try {
    const response = await fetch(API_BASE + '/user/level', {
      headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
    });
    const result = await response.json();
    if (result.code === 200 && result.data) {
      const levelEl = document.getElementById('userLevel');
      if (levelEl) {
        levelEl.textContent = 'Lv.' + result.data.level;
      }
      const headerLevelEl = document.getElementById('headerLevel');
      if (headerLevelEl) {
        headerLevelEl.textContent = 'Lv.' + result.data.level;
      }
    }
  } catch (e) {
    console.error('加载等级失败:', e);
  }
}

// 右键菜单相关
var currentContextRoomId = null;
var currentContextRoomName = null;

function showRoomContextMenu(e, roomId, roomName) {
  e.preventDefault();
  currentContextRoomId = roomId;
  currentContextRoomName = roomName;
  
  var menu = document.getElementById('roomContextMenu');
  if (!menu) return;

  // 3D 房间入口仅对「星耀厅(full)」开放：语音厅/直播厅/放映厅都有自己的专属房间页
  var ctx3d = document.getElementById('ctxJoin3D');
  if (ctx3d) {
    ctx3d.style.display = (getRoomTypeById(roomId) === 'full') ? '' : 'none';
  }

  var favoriteText = document.getElementById('ctxFavoriteText');
  if (favoriteText) {
    var favorites = JSON.parse(localStorage.getItem('skyFavorites') || '[]');
    favoriteText.textContent = favorites.includes(roomId) ? '取消收藏' : '收藏房间';
  }
  
  var x = e.clientX;
  var y = e.clientY;
  var menuWidth = menu.offsetWidth;
  var menuHeight = menu.offsetHeight;
  
  if (x + menuWidth > window.innerWidth) {
    x = window.innerWidth - menuWidth - 10;
  }
  if (y + menuHeight > window.innerHeight) {
    y = window.innerHeight - menuHeight - 10;
  }
  
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.classList.add('active');
}

function hideRoomContextMenu() {
  var menu = document.getElementById('roomContextMenu');
  if (menu) {
    menu.classList.remove('active');
  }
}

// 右键菜单点击菜单项后自行关闭；左键点击外部也关闭
document.addEventListener('contextmenu', function(e) {
  if (!e.target.closest('.room-card') && !e.target.closest('.room-list-item')) {
    hideRoomContextMenu();
  }
});

// 左键点击外部关闭
document.addEventListener('click', function(e) {
  var menu = document.getElementById('roomContextMenu');
  if (!menu) return;
  // 点到菜单本身不关闭（菜单项自己的 click handler 会调 hideRoomContextMenu）
  if (menu.contains(e.target)) return;
  // 点到房间卡片/列表项不关闭（它们有自己的 oncontextmenu）
  if (e.target.closest('.room-card') || e.target.closest('.room-list-item')) return;
  hideRoomContextMenu();
});

// 右键菜单点击事件
document.getElementById('ctxJoinRoom').addEventListener('click', function() {
  if (currentContextRoomId && currentContextRoomName) {
    joinRoom(currentContextRoomId, currentContextRoomName);
  }
  hideRoomContextMenu();
});

document.getElementById('ctxJoin3D').addEventListener('click', function() {
  if (currentContextRoomId && currentContextRoomName) {
    enterRoom3D(currentContextRoomId, currentContextRoomName);
  }
  hideRoomContextMenu();
});

document.getElementById('ctxFavorite').addEventListener('click', function() {
  if (currentContextRoomId && currentContextRoomName) {
    var btn = document.createElement('button');
    btn.textContent = '⭐';
    toggleFavorite(currentContextRoomId, currentContextRoomName, btn);
  }
  hideRoomContextMenu();
});

window.addEventListener('load', function initModulesOnLoad() {
  if (window.CurrencySystem) {
    CurrencySystem.init(getCurrentUserId());
  }
  
  if (window.RoomShop) {
    RoomShop.init();
  }
});

// （原更新创建房间弹窗昵称，已删除弹窗，保留空壳防报错）
function updateDisplayNickname() {
  // no-op
}

// ==================== 房间列表 ====================
// mockRooms 已删除，房间数据完全从数据库 API 获取

const STORAGE_KEY = 'sky_room_view';
let storedView = localStorage.getItem(STORAGE_KEY);
let currentCategory = storedView ? JSON.parse(storedView).category || '全部' : '全部';
let currentView = 'grid';

async function loadViewStateFromDB() {
  const token = localStorage.getItem('skyToken');
  const isGuest = localStorage.getItem('skyIsGuest') === 'true';
  
  if (!token || isGuest) return;
  
  try {
    const response = await fetch(`${API_BASE}/auth/get-settings`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const result = await response.json();
    
    if (result.code === 200 && result.data && result.data.viewState) {
      const vs = result.data.viewState;
      currentCategory = vs.category || '全部';
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        category: currentCategory,
        view: 'grid'
      }));
      
      if (window.renderRooms) window.renderRooms();
      if (window.renderCategories) window.renderCategories();
    }
  } catch (e) {
    console.error('[加载视图设置] 失败:', e);
  }
}

const categories = ['全部', '养老', '跑图', '竞技', '打卡', '音乐', '聊天', '教学', '游戏', '学习', '娱乐', '交易'];

const roomIcons = {
  cloud: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19c0 2-3.5 4-8 4s-8-2-8-4 3.5-4 8-4c.5 0 1 .1 1.5.2"/></svg>`,
  forest: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M9 12l2 2 4-4"/></svg>`,
  valley: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  wasteland: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>`,
  vault: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/><circle cx="12" cy="12" r="3"/></svg>`,
  edan: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  music: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  chat: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  beginner: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  photo: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  game: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="11" width="12" height="8" rx="2"/><circle cx="10" cy="15" r="2"/><circle cx="18" cy="15" r="2"/><path d="M18 7V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v2"/></svg>`,
  story: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  study: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  dance: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.66V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.34"/><path d="M12 2v8"/><path d="m8 14 4-4 4 4"/><path d="M8 22l4-4 4 4"/></svg>`,
  trade: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 12 15 12 12 15 9 12 3 12"/><path d="M18 3h3v3"/><path d="M21 18h-3v3"/><path d="M3 21H0v-3"/><path d="M6 3H3V0"/></svg>`,
  user: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
};

let cachedApiRooms = null;
let apiRoomsLoading = false;

async function fetchApiRooms() {
  if (apiRoomsLoading) return cachedApiRooms || [];
  apiRoomsLoading = true;
  try {
    const API_BASE = location.protocol + '//' + location.host + '/sky/api';
    // 加时间戳绕过浏览器缓存，保证房间列表实时
    const res = await fetch(API_BASE + '/rooms?_=' + Date.now(), { cache: 'no-store' });
    const data = await res.json();
    if (data.code === 200 && data.data && data.data.length > 0) {
      cachedApiRooms = data.data;
      return cachedApiRooms;
    }
    return cachedApiRooms || [];
  } catch (e) {
    return cachedApiRooms || [];
  } finally {
    apiRoomsLoading = false;
  }
}

function renderRooms() {
  const list = document.getElementById('roomsList');
  if (!list) return;
  
  // 从 API 加载房间数据
    fetchApiRooms().then(apiRooms => {
      allRooms = apiRooms || [];
    window.allRooms = allRooms; // 暴露给三栏布局左侧面板使用
    // 同步刷新左侧栏
    if (typeof window.renderLeftRoomList === 'function') {
      window.renderLeftRoomList('official');
      window.renderLeftRoomList('personal');
    }
    // 房间列表已渲染，关闭首页加载动画
    if (window.SkyLoading) window.SkyLoading.done('rooms');
    const baseCategories = ['全部', ...new Set(allRooms.map(r => r.category))];
    const dynamicCategories = baseCategories.includes('个人房间') 
      ? [...baseCategories.filter(c => c !== '个人房间'), '个人房间']
      : [...baseCategories, '个人房间'];
    
    if (typeof window.updateCategories === 'function') {
      window.updateCategories(dynamicCategories);
    }
    
    let filteredRooms;
    if (currentCategory === '全部') {
      filteredRooms = allRooms;
    } else if (currentCategory === '个人房间') {
      filteredRooms = allRooms.filter(r => r.isPersonal);
    } else {
      filteredRooms = allRooms.filter(r => r.category === currentCategory);
    }
    
    // 无房间数据时显示提示
    if (filteredRooms.length === 0) {
      list.className = 'rooms-list';
      if (currentCategory === '个人房间') {
        list.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.5);"><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;margin:0 auto 16px;"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg><p>暂无个人房间</p><p style="font-size:12px;margin-top:8px;">点击头像 → 购买房间，创建属于你的专属空间</p></div>';
      } else {
        list.innerHTML = '<div style="text-align:center;padding:40px;color:rgba(255,255,255,0.5);">暂无可用房间</div>';
      }
      return;
    }
    
    if (currentView === 'list') {
      list.className = 'rooms-list';
      list.innerHTML = filteredRooms.map(room => {
        const roomNameSafe = (room.name || room.id).replace(/'/g, "\\'");
        const clickHandler = room.isClosed ? `onclick="showRoomClosedAlert()"` : `onclick="joinRoom('${room.id}', '${roomNameSafe}')"`;
        const opacityStyle = room.isClosed ? ' style="opacity:0.5;pointer-events:auto;cursor:not-allowed;"' : '';
        const hotClass = room.isHot ? ' hot' : '';
        return `
          <div class="room-list-item glass-card${hotClass}"${opacityStyle} ${clickHandler} oncontextmenu="showRoomContextMenu(event, '${room.id}', '${roomNameSafe}')">
            <div class="room-list-info">
              <div class="room-list-name">${room.name || room.id}${room.isHot ? '<span class="room-hot-tag">热门</span>' : ''}${room.isClosed ? '<span style="color:#ef4444;font-size:12px;margin-left:4px;">🔒 已关闭</span>' : ''}${room.hasPassword ? '<span style="color:#FFD700;font-size:12px;margin-left:4px;">🔐</span>' : ''}</div>
              <div class="room-list-desc">${room.desc || ''}</div>
              <div class="room-list-meta">
                <span class="room-category-tag">${room.category}</span>
                ${roomTypeTagHtml(room.roomType)}
                <span style="color:rgba(0,229,255,0.7);font-size:12px;">${room.onlineCount || 0}/${room.maxUsers || 12}</span>
              </div>
            </div>
            <div class="room-list-right">
              <span class="room-status-dot ${room.isHot ? 'hot' : (room.onlineCount > 0 ? '' : 'empty')}"></span>
            </div>
          </div>
        `;
      }).join('');
    } else {
      list.className = 'rooms-grid';
      list.innerHTML = filteredRooms.map(room => {
        const roomNameSafe = (room.name || room.id).replace(/'/g, "\\'");
        const clickHandler = room.isClosed ? `onclick="showRoomClosedAlert()"` : `onclick="joinRoom('${room.id}', '${roomNameSafe}')"`;
        const opacityStyle = room.isClosed ? ' style="opacity:0.5;cursor:not-allowed;"' : '';
        const hotClass = room.isHot ? ' hot' : '';
        return `
          <div class="room-card glass-card${hotClass}"${opacityStyle} ${clickHandler} oncontextmenu="showRoomContextMenu(event, '${room.id}', '${roomNameSafe}')">
            <div class="room-name">${room.name || room.id}${room.isHot ? '<span class="room-hot-tag">热门</span>' : ''}${room.isClosed ? '<span style="color:#ef4444;font-size:11px;margin-left:4px;">🔒 已关闭</span>' : ''}${room.hasPassword ? '<span style="color:#FFD700;font-size:11px;margin-left:4px;">🔐</span>' : ''}</div>
            <div class="room-status">
              <span class="status-dot ${room.isHot ? 'hot' : (room.onlineCount > 0 ? '' : 'empty')}"></span>
              ${room.desc || ''}
            </div>
            <div class="room-grid-meta">
              <span class="room-category-tag">${room.category}</span>
              ${roomTypeTagHtml(room.roomType)}
              <span style="color:rgba(0,229,255,0.7);font-size:12px;">${room.onlineCount || 0}/${room.maxUsers || 12}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  });
}

function enterRoom3D(roomId, roomName) {
  // 仅星耀厅支持 3D 模式；语音厅/直播厅/放映厅都有自己的专属房间页
  if (getRoomTypeById(roomId) !== 'full') {
    showToast('仅星耀厅支持 3D 模式，请直接进入房间');
    return;
  }
  const currentNickname = localStorage.getItem('skyNickname') || sessionStorage.getItem('skyNickname') || '';
  if (!currentNickname) {
    showNicknameModal();
    return;
  }
  const encodedName = encodeURIComponent(roomName);
  const base = location.pathname.replace(/\/[^/]*$/, '/');
  window.location.href = `${base}room-3d.html?room=${encodeURIComponent(roomId)}&name=${encodedName}`;
}

async function saveViewState() {
  const viewState = {
    category: currentCategory,
    view: currentView
  };
  
  localStorage.setItem(STORAGE_KEY, JSON.stringify(viewState));
  
  const token = localStorage.getItem('skyToken');
  const isGuest = localStorage.getItem('skyIsGuest') === 'true';
  
  if (token && !isGuest) {
    try {
      await fetch(`${API_BASE}/auth/save-settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ viewState })
      });
    } catch (e) {
      console.error('[保存视图设置] 失败:', e);
    }
  }
}

function setCategory(cat) {
  currentCategory = cat;
  document.querySelectorAll('.category-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.category === cat);
  });
  saveViewState();
  renderRooms();
}

// 更新分类列表（API 加载后动态更新）
window.updateCategories = function(newCategories) {
  if (newCategories && newCategories.length > 0) {
    window.categories = newCategories;
    // 更新 index.html 的分类标签
    var container = document.getElementById('categoryTabs');
    if (container) {
      var activeCat = currentCategory || '全部';
      container.innerHTML = newCategories.map(cat => 
        '<button class="category-tab ' + (cat === activeCat ? 'active' : '') + '" data-category="' + cat + '" onclick="setCategory(\'' + cat + '\')">' + cat + '</button>'
      ).join('');
    }
  }
};

// ==================== 加入房间 ====================
function showRoomClosedAlert() {
  if (window.SkyAlert && window.SkyAlert.show) {
    SkyAlert.show(
      '该房间已被管理员关闭，请选择其他房间或租用您自己的房间。',
      '房间已关闭',
      [
        { text: '租用房间', type: 'primary', key: 'rent' },
        { text: '知道了', type: 'default', key: 'ok' }
      ]
    ).then(result => {
      if (result === 'rent') window.location.href = '/sky/room-shop.html';
    });
  } else {
    SkyAlert.show('该房间已被管理员关闭');
  }
}

function joinRoom(roomId, roomName) {
  if (!currentNickname) {
    showNicknameModal();
    localStorage.setItem('skyPendingRoom', JSON.stringify({ roomId, roomName }));
    return;
  }
  
  const room = allRooms.find(r => r.id === roomId);
  if (room && room.hasPassword) {
    showRoomPasswordModal(roomId, roomName);
  } else {
    gotoRoom(roomId, roomName);
  }
}

function showRoomPasswordModal(roomId, roomName) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  const randomName = 'roomPwd_' + Math.random().toString(36).substr(2, 9);
  modal.innerHTML = `
    <div class="modal-content glass-card custom-modal" style="max-width: 360px;">
      <div class="custom-modal-header">
        <h3><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> 房间密码</h3>
        <button class="custom-modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
      </div>
      <div class="custom-modal-body">
        <div style="margin-bottom:16px;color:rgba(255,255,255,0.8);text-align:center;">
          <p>${roomName} 需要密码才能进入</p>
        </div>
        <form autocomplete="off" onsubmit="event.preventDefault();">
          <div class="form-group">
            <label>请输入密码</label>
            <input type="text" id="roomSecretInput" class="sky-input" placeholder="房间密码" maxlength="20" autocomplete="off" name="${randomName}" style="-webkit-text-security:disc" onkeypress="if(event.key==='Enter')verifyRoomPassword('${roomId}', '${roomName.replace(/'/g, "\\'")}')">
          </div>
        </form>
      </div>
      <div class="custom-modal-footer">
        <button class="sky-btn secondary" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="sky-btn" onclick="verifyRoomPassword('${roomId}', '${roomName.replace(/'/g, "\\'")}')">确认</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  setTimeout(() => { modal.classList.add('active'); }, 10);
  setTimeout(() => { document.getElementById('roomSecretInput')?.focus(); }, 50);
}

async function verifyRoomPassword(roomId, roomName) {
  const password = document.getElementById('roomSecretInput').value.trim();
  if (!password) {
    showToast('请输入密码', 'error');
    return;
  }
  
  try {
    const response = await fetch('/sky/api/room/verify-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, password })
    });
    const data = await response.json();
    
    if (data.code === 200 && data.data?.valid) {
      sessionStorage.setItem('roomPassword', password);
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove());
      gotoRoom(roomId, roomName);
    } else {
      showToast(data.message || '密码错误', 'error');
      document.getElementById('roomSecretInput').value = '';
      document.getElementById('roomSecretInput')?.focus();
    }
  } catch (error) {
    showToast('验证失败，请重试', 'error');
  }
}

function showToast(message, type = 'error') {
  const toast = document.createElement('div');
  toast.className = 'sky-toast ' + type;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ==================== 启动 ====================
init();

// 检查是否有待进入的房间（设置昵称后自动进入）
const pendingRoom = localStorage.getItem('skyPendingRoom');
if (pendingRoom) {
  const { roomId, roomName } = JSON.parse(pendingRoom);
  localStorage.removeItem('skyPendingRoom');
  // 等房间列表加载出来后再跳转，否则拿不到房间类型会误判为星耀厅
  let pendingTries = 0;
  const pendingTimer = setInterval(() => {
    pendingTries++;
    const loaded = window.allRooms && window.allRooms.length > 0;
    if (loaded || pendingTries > 30) {
      clearInterval(pendingTimer);
      gotoRoom(roomId, roomName);
    }
  }, 100);
}