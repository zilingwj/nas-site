// ========== 管理员控制台命令 ==========
// 在浏览器控制台输入 admin.help() 查看所有可用命令
window.admin = {
  // 管理员密钥（可以改成你自己知道的密码）
  _key: 'my-secret-admin-key',

  // 验证是否是管理员
  _checkKey: function(key) {
    return key === this._key;
  },

  // 发送管理员消息到后端
  _adminSend: function(action, data, key) {
    if (!this._checkKey(key)) {
      console.log('❌ 密钥错误！');
      return false;
    }
    send({
      type: 'admin_action',
      action: action,
      ...data
    });
    return true;
  },

  // 显示帮助信息
  help: function() {
    console.log(`
🌟 ===== 管理员控制台帮助 ===== 🌟

【用法】 admin.命令(参数, '密钥')

【示例】 admin.mute('用户ID', 'my-secret-admin-key')

━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 可用命令：

1️⃣  mute(peerId, key)
    └─ 强制静音指定用户

2️⃣  unmute(peerId, key)
    └─ 强制取消静音指定用户

3️⃣  stopScreen(peerId, key)
    └─ 强制停止指定用户的屏幕共享

4️⃣  stopCamera(peerId, key)
    └─ 强制停止指定用户的摄像头共享

5️⃣  stopMv(key)
    └─ 强制停止当前MV播放并清空队列

6️⃣  kick(peerId, key)
    └─ 将指定用户踢出房间

7️⃣  broadcast('消息内容', key)
    └─ 广播系统消息给所有人

8️⃣  list(key)
    └─ 列出所有在线用户

━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💡 提示：在控制台输入 admin.help() 查看此帮助
    `);
  },

  // 强制静音用户
  mute: function(peerId, key) {
    if (!peerId) {
      console.log('❌ 请提供用户ID，如: admin.mute("user-123", "密钥")');
      return;
    }
    if (this._adminSend('force_mute', { targetPeerId: peerId }, key)) {
      console.log(`🔇 已发送强制静音指令给 ${peerId}`);
    }
  },

  // 强制取消静音
  unmute: function(peerId, key) {
    if (!peerId) {
      console.log('❌ 请提供用户ID，如: admin.unmute("user-123", "密钥")');
      return;
    }
    if (this._adminSend('force_unmute', { targetPeerId: peerId }, key)) {
      console.log(`🎤 已发送强制取消静音指令给 ${peerId}`);
    }
  },

  // 强制停止屏幕共享
  stopScreen: function(peerId, key) {
    if (!peerId) {
      console.log('❌ 请提供用户ID，如: admin.stopScreen("user-123", "密钥")');
      return;
    }
    if (this._adminSend('force_stop_screen', { targetPeerId: peerId }, key)) {
      console.log(`🖥️ 已发送强制停止屏幕共享指令给 ${peerId}`);
    }
  },

  // 强制停止摄像头共享
  stopCamera: function(peerId, key) {
    if (!peerId) {
      console.log('❌ 请提供用户ID，如: admin.stopCamera("user-123", "密钥")');
      return;
    }
    if (this._adminSend('force_stop_camera', { targetPeerId: peerId }, key)) {
      console.log(`📹 已发送强制停止摄像头共享指令给 ${peerId}`);
    }
  },

  // 强制停止MV
  stopMv: function(key) {
    if (this._adminSend('force_stop_mv', {}, key)) {
      console.log('🎵 已发送强制停止MV指令');
    }
  },

  // 踢出用户
  kick: function(peerId, key) {
    if (!peerId) {
      console.log('❌ 请提供用户ID，如: admin.kick("user-123", "密钥")');
      return;
    }
    if (this._adminSend('force_kick', { targetPeerId: peerId }, key)) {
      console.log(`🚪 已发送踢出用户指令: ${peerId}`);
    }
  },

  // 广播消息
  broadcast: function(message, key) {
    if (!message) {
      console.log('❌ 请提供消息内容，如: admin.broadcast("大家注意！", "密钥")');
      return;
    }
    if (this._adminSend('broadcast', { message: message }, key)) {
      console.log(`📢 已广播消息: ${message}`);
    }
  },

  // 列出所有用户
  list: function(key) {
    if (!this._checkKey(key)) {
      console.log('❌ 密钥错误！');
      return;
    }
    console.log('👥 当前房间用户列表:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    // 列出自己
    console.log(`👤 ${nickname} (我) - ID: ${myId}`);
    if (isMuted) console.log('   🔇 已静音');
    if (isSharingScreen) console.log('   🖥️ 正在屏幕共享');
    if (isSharingCamera) console.log('   📹 正在摄像头共享');
    
    // 列出其他用户
    peersData.forEach((data, id) => {
      console.log(`👤 ${data.nickname} - ID: ${id}`);
      if (data.isMuted) console.log('   🔇 已静音');
      if (data.hasScreen) console.log('   🖥️ 正在屏幕共享');
      if (data.hasCamera) console.log('   📹 正在摄像头共享');
    });
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  },

  // 清空MV队列
  clearMv: function(key) {
    if (this._adminSend('force_clear_mv', {}, key)) {
      console.log('🎵 已发送清空MV队列指令');
    }
  },

  // 关闭所有共享（屏幕+摄像头）
  stopAllShare: function(key) {
    if (this._adminSend('force_stop_all_share', {}, key)) {
      console.log('🛑 已发送停止所有共享指令');
    }
  }
};

// 显示欢迎信息
console.log(`
🌟 ======================================== 🌟
   管理员控制台已就绪！
   输入 admin.help() 查看可用命令
🌟 ======================================== 🌟
`);
