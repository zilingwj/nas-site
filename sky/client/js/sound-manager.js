const SoundManager = (function () {
  const BASE_PATH = '/sky/wave/';
  const sounds = {};
  let enabled = true;
  let volume = 0.7;

  const SOUND_MAP = {
    friendOnline: '好友上线.mp3',
    friendRequest: '添加好友.mp3',
    friendMessage: '好友消息.mp3',
    friendEnterRoom: '好友进入房间.mp3'
  };

  function init() {
    for (const [key, filename] of Object.entries(SOUND_MAP)) {
      const url = BASE_PATH + encodeURIComponent(filename);
      const audio = new Audio(url);
      audio.volume = volume;
      audio.preload = 'auto';
      
      audio.addEventListener('loadeddata', () => {
      });
      
      audio.addEventListener('error', (e) => {
        console.error('[音效] 加载失败:', key, url, e);
        if (audio.error) {
          console.error('[音效] 错误详情:', audio.error.code, audio.error.message);
        }
      });
      
      sounds[key] = audio;
    }
    
    // 解锁浏览器音频上下文（用静音代替播放所有音效，避免"奇怪的声音"）
    const unlockAudio = () => {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start();
        // 立即断开，不会产生可听声音
        setTimeout(() => ctx.close(), 100);
      } catch(e) { /* ignore */ }
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
      document.removeEventListener('keydown', unlockAudio);
    };
    
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);
    document.addEventListener('keydown', unlockAudio);
  }

  function play(soundKey) {
    if (!enabled) return;
    const audio = sounds[soundKey];
    if (!audio) {
      return;
    }
    try {
      audio.currentTime = 0;
      audio.play().catch(e => {
      });
    } catch (e) {
    }
  }

  function setEnabled(value) {
    enabled = value;
  }

  function isEnabled() {
    return enabled;
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    for (const audio of Object.values(sounds)) {
      audio.volume = volume;
    }
  }

  function getVolume() {
    return volume;
  }

  return {
    init: init,
    play: play,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    setVolume: setVolume,
    getVolume: getVolume
  };
})();

window.SoundManager = SoundManager;