
var API_BASE = '/sky/api';

let currentUserId = null;
let currentToken = null;

window.initFeatures = function(userId, token) {
  currentUserId = userId;
  currentToken = token;
}

function getAuthHeader() {
  return { Authorization: `Bearer ${currentToken}` };
}

async function apiRequest(url, options = {}) {
  const response = await fetch(API_BASE + url, {
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
      ...(options.headers || {})
    },
    ...options
  });
  return await response.json();
}

window.toggleSidePanel = function(type) {
  SkyToast.info('侧边面板功能: ' + type);
}

window.searchUser = async function() {
  SkyPrompt.show('请输入用户名或昵称:', '', '搜索用户').then(async (keyword) => {
    if (!keyword) return;
    try {
      const result = await apiRequest('/user/search?keyword=' + encodeURIComponent(keyword));
      if (result.code === 200) {
        SkyToast.info('搜索结果: ' + JSON.stringify(result.data));
      } else {
        SkyToast.error(result.message);
      }
    } catch (error) {
      SkyToast.error('搜索失败: ' + error.message);
    }
  });
}

window.showAchievements = async function() {
  try {
    const result = await apiRequest('/achievements');
    if (result.code === 200) {
      SkyToast.info('成就: ' + JSON.stringify(result.data));
    } else {
      SkyToast.error(result.message);
    }
  } catch (error) {
    SkyToast.error('获取成就失败: ' + error.message);
  }
}

window.showGiftCatalog = async function() {
  try {
    const result = await apiRequest('/gifts/catalog');
    if (result.code === 200) {
      SkyToast.info('礼物: ' + JSON.stringify(result.data));
    } else {
      SkyToast.error(result.message);
    }
  } catch (error) {
    SkyToast.error('获取礼物列表失败: ' + error.message);
  }
}

window.addFriend = async function() {
  SkyPrompt.show('请输入用户ID:', '', '添加好友').then(async (userId) => {
    if (!userId) return;
    try {
      const result = await apiRequest('/friends/add', {
        method: 'POST',
        body: JSON.stringify({ friendId: parseInt(userId) })
      });
      if (result.code === 200) {
        SkyToast.success('好友请求已发送');
      } else {
        SkyToast.error(result.message);
      }
    } catch (error) {
      SkyToast.error('添加好友失败');
    }
  });
}

window.showRoomRanking = async function() {
  try {
    const result = await apiRequest('/room/ranking');
    if (result.code === 200) {
      SkyToast.info('房间排行: ' + JSON.stringify(result.data));
    } else {
      SkyToast.error(result.message);
    }
  } catch (error) {
    SkyToast.error('获取房间排行失败: ' + error.message);
  }
}

