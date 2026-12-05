// ====== 视障/盲人辅助功能模块 ======
(function(window) {
  'use strict';
  
  
  const HELP_TEXT = `键盘快捷键说明：
Alt + 1 : 开麦/静音切换
Alt + 2 : 消息朗读开关
Alt + 3 : 屏幕共享开关
Alt + 4 : 退出房间
Alt + P : 打开/关闭偏好设置
Alt + H : 显示/隐藏快捷键帮助
Alt + S : 播报当前房间状态
Alt + C : 中断当前朗读
方向键左右 : 切换标签页
Tab / Shift+Tab : 在可聚焦元素间切换`;

  let synth = window.speechSynthesis;
  let inited = false;
  
  // ===== iOS Safari 语音解锁 =====
  let safariUnlocked = false;
  function unlockSafariSpeech() {
    if (safariUnlocked || !synth) return;
    try {
      synth.cancel();
      const unlockUtter = new SpeechSynthesisUtterance('');
      unlockUtter.lang = 'zh-CN';
      unlockUtter.volume = 0;
      synth.speak(unlockUtter);
      synth.cancel();
      safariUnlocked = true;
    } catch(e) {}
  }
  document.addEventListener('click', unlockSafariSpeech, true);
  document.addEventListener('touchstart', unlockSafariSpeech, true);
  
  function speak(text, immediately = false) {
    if (!synth) return;
    if (!safariUnlocked) unlockSafariSpeech();
    if (immediately) { try { synth.cancel(); } catch(e) {} }
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.1;
      const voices = synth.getVoices ? synth.getVoices() : [];
      const zhVoice = voices.find(v=> /zh|cn|chinese|中文/i.test((v.lang||'') + ' ' + (v.name||''))) || voices[0];
      if (zhVoice) utter.voice = zhVoice;
      synth.speak(utter);
    } catch(e) {}
  }

  function announceRoomStatus() {
    const count = 1 + (typeof peersData !== 'undefined' && peersData.size ? peersData.size : 0);
    let sharerInfo = '';
    if (typeof getScreenSharerInfo === 'function') {
      try {
        const info = getScreenSharerInfo();
        if (info && info.nickname) sharerInfo = `${info.nickname}正在共享屏幕。`;
      } catch(e) {}
    }
    speak(`当前${count}人在线。${sharerInfo || '没有人共享屏幕。'}消息朗读${(window.TTS && window.TTS.chatEnabled)?'已开启':'已关闭'}。`, true);
  }
  
  function showHelpAlert() {
    speak('快捷键帮助已显示在弹窗。');
    
    let helpPanel = document.getElementById('accessibilityHelpPanel');
    if (!helpPanel) {
      helpPanel = document.createElement('div');
      helpPanel.id = 'accessibilityHelpPanel';
      helpPanel.style.cssText = `
        position:fixed;top:0;left:0;width:100%;height:100%;
        background:rgba(0,0,0,0.8);display:flex;align-items:center;
        justify-content:center;z-index:2147483647;
      `;
      helpPanel.onclick = (e) => {
        if (e.target === helpPanel) helpPanel.style.display = 'none';
      };
      document.body.appendChild(helpPanel);
    }
    
    helpPanel.style.display = 'flex';
    helpPanel.innerHTML = `
      <div style="background:#1e293b;color:#e2e8f0;padding:24px;border-radius:12px;
        max-width:90%;max-height:80vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,0.5);">
        <h3 style="margin:0 0 16px 0;font-size:18px;color:#00e5ff;">⌨️ 快捷键帮助</h3>
        <pre style="white-space:pre-wrap;margin:0;font-size:13px;line-height:1.8;
          font-family:Consolas,monospace;color:#cbd5e1;">${HELP_TEXT}</pre>
        <div style="margin-top:20px;display:flex;gap:12px;justify-content:center;">
          <button onclick="document.getElementById('accessibilityHelpPanel').style.display='none';"
            style="padding:8px 16px;background:#00e5ff;color:#0f172a;border:none;
            border-radius:6px;cursor:pointer;font-weight:600;">知道了</button>
        </div>
      </div>
    `;
  }

  function setupKeyboardShortcuts() {
    
    document.addEventListener('keydown', (e) => {
      if (!e.altKey) return;
      
      switch(e.key.toLowerCase()) {
        case '1':
          e.preventDefault();
          try {
            const newMute1 = !isMuted;
            toggleMute();
            speak(newMute1 ? '已静音麦克风' : '已开启麦克风', true);
          } catch(e) {}
          break;
        case '2':
          e.preventDefault();
          if (window.RoomPrefs) {
            RoomPrefs.toggle('tts');
            speak(RoomPrefs.get('tts') ? '已开启消息朗读' : '已关闭消息朗读', true);
          } else if (window.TTS && window.TTS.chatEnabled !== undefined) {
            TTS.chatEnabled = !TTS.chatEnabled;
            if (typeof renderControlsBar === 'function') renderControlsBar();
            speak(TTS.chatEnabled ? '已开启消息朗读' : '已关闭消息朗读', true);
          } else {
            speak('暂不可用');
          }
          break;
        case '3':
          e.preventDefault();
          try {
            if (isSharingScreen) {
              stopScreenShare();
              speak('已停止屏幕共享', true);
            } else {
              startScreenShare();
              speak('正在启动屏幕共享', true);
            }
          } catch(err) { speak('暂不可用', true); }
          break;
        case '4':
          e.preventDefault();
          speak('正在退出房间');
          setTimeout(typeof leaveRoom === 'function' ? leaveRoom : function(){}, 500);
          break;
        case 'p':
          e.preventDefault();
          if (typeof togglePreferencesModal === 'function') {
            togglePreferencesModal();
            speak('偏好设置');
          } else {
            speak('暂不可用');
          }
          break;
        case 'h':
          e.preventDefault();
          showHelpAlert();
          break;
        case 's':
          e.preventDefault();
          announceRoomStatus();
          break;
        case 'c':
          e.preventDefault();
          if (synth) try { synth.cancel(); } catch(e){}
          if (window.TTS && typeof window.TTS.skipChat === 'function') TTS.skipChat();
          speak('已停止朗读');
          break;
      }
    });
    
    // 方向键左右切换标签页
    document.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (typeof switchTab !== 'function') return;
      if (e.key === 'ArrowLeft') {
        switchTab('chat');
      } else if (e.key === 'ArrowRight') {
        switchTab('screen');
      }
    });
    
  }

  // 房间成员状态语音播报 hook
  function hookWsCallback() {
    if (typeof ws === 'undefined' || !ws || !ws.onmessage) {
      return false;
    }
    if (window['_origRoomWsOnMessage']) {
      return true;
    }
    
    window._origRoomWsOnMessage = ws.onmessage.bind(ws);
    ws.onmessage = function(evt) {
      window._origRoomWsOnMessage(evt);
      // 语音提示统一由 room.js 的 TTS 处理，这里不再重复播报
      try {
      } catch(e) {}
    };
    return true;
  }
  
  // 重试机制
  function tryInit() {
    if (inited) return;
    
    try {
      setupKeyboardShortcuts();
    } catch(e) {}
    
    try {
      hookWsCallback();
    } catch(e) {}
    
    inited = true;
  }
  
  setTimeout(tryInit, 300);
  setTimeout(tryInit, 800);
  setTimeout(tryInit, 1800);
  setTimeout(tryInit, 3000);
  
})(window);
