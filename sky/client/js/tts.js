// ====== 阿里云Sky Voice合成（欢迎语用）移动端强制系统语音 ======
(function(window) {
  'use strict';

  function isMobile() {
    return /android|iphone|ipad|ipod|mobile|ios/i.test(navigator.userAgent);
  }
  
  // ===== iOS Safari 语音解锁：第一次用户点击触发空语音 =====
  let _safari_unlocked = false;
  
  function _unlockSafariSpeech() {
    if (_safari_unlocked || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('');
      u.lang = 'zh-CN';
      u.volume = 0;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.cancel();
      _safari_unlocked = true;
    } catch(e) {}
  }
  
  if (isMobile()) {
    document.addEventListener('click', _unlockSafariSpeech, true);
    document.addEventListener('touchstart', _unlockSafariSpeech, true);
  }
  
  function _systemSpeak(text) {
    if (!window.speechSynthesis) return;
    if (!_safari_unlocked) _unlockSafariSpeech();
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.05;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const zhVoice = voices.find(v=> /zh|cn|chinese|中文/i.test((v.lang||'') + ' ' + (v.name||''))) || voices[0];
      if (zhVoice) utter.voice = zhVoice;
      window.speechSynthesis.speak(utter);
    } catch(e) {}
  }

  let currentToken = null;
  let currentAppKey = null;
  let audioQueue = [];
  let isPlayingWelcome = false;

  const CONFIG = {
    accessKeyId: '',
    accessKeySecret: '',
    appKey: '24QxDYbrWJECBHT4',
    voice: 'zhixiaobai',
    format: 'mp3',
    sampleRate: 16000,
    volume: 65,
    speechRate: 0,
    pitchRate: 0
  };
  
  // 消息朗读强制手机用系统语音
  let chatEnabled = true;
  let chatQueue = [];
  let isPlayingChat = false;
  
  function _playChatNext() {
    if (chatQueue.length === 0) { isPlayingChat = false; return; }
    const next = chatQueue.shift();
    _systemSpeak(next);
    setTimeout(()=> {
      isPlayingChat = false;
      _playChatNext();
    }, 4000);
  }
  
  function playChat(nickname, msg) {
    if (!chatEnabled) return;
    // 字幕消息不朗读
    if (msg.includes('【字幕】')) return;
    chatQueue.push(`${nickname}说，${msg}`);
    if (isMobile()) {
      if (!isPlayingChat) {
        isPlayingChat = true;
        _playChatNext();
      }
      return;
    }
    // 桌面版走阿里云
    if (!isPlayingChat) {
      isPlayingChat = true;
      _handleChatQueue();
    }
  }
  
  function skipChat() {
    chatQueue = [];
    isPlayingChat = false;
  }

  function encodeRFC3986(str) {
    return encodeURIComponent(str)
      .replace(/!/g, '%21').replace(/'/g, '%27').replace(/\(/g, '%28')
      .replace(/\)/g, '%29').replace(/\*/g, '%2A');
  }

  function hmacSha1(key, message) {
    if (window.CryptoJS) {
      return CryptoJS.HmacSHA1(message, key).toString(CryptoJS.enc.Base64);
    } else {
      return null;
    }
  }

  function percentEncode(str) {
    return encodeURIComponent(str).replace(/\+/g, '%20').replace(/\*/g, '%2A').replace(/%7E/g, '~');
  }

  async function getToken() {
    try {
      const params = {
        Action: 'CreateToken', Version: '2019-02-28', Format: 'JSON',
        AccessKeyId: CONFIG.accessKeyId, SignatureMethod: 'HMAC-SHA1',
        Timestamp: new Date().toISOString().replace(/\.\d{3}Z/, 'Z'),
        SignatureVersion: '1.0', SignatureNonce: Math.random().toString(36).substring(2,15),
        RegionId: 'cn-shanghai'
      };
      const sortedKeys = Object.keys(params).sort();
      const canonicalQueryString = sortedKeys.map(k=>percentEncode(k)+'='+percentEncode(params[k])).join('&');
      const stringToSign = 'GET&'+percentEncode('/')+'&'+percentEncode(canonicalQueryString);
      const signature = hmacSha1(CONFIG.accessKeySecret+'&', stringToSign);
      const url = 'https://nls-meta.cn-shanghai.aliyuncs.com/?'+canonicalQueryString+'&Signature='+percentEncode(signature);
      
      const res = await fetch(url, {method:'GET'});
      const json = await res.json();
      if (json.Token) {
        currentToken = json.Token.Id;
        currentAppKey = CONFIG.appKey;
        return true;
      }
    } catch(e) {
    }
    return false;
  }

  function buildTtsUrl(text) {
    if (!currentToken || !currentAppKey) return null;
    let url = 'https://nls-gateway.cn-shanghai.aliyuncs.com/stream/v1/tts?';
    url += 'appkey='+encodeRFC3986(currentAppKey)+'&';
    url += 'token='+encodeRFC3986(currentToken)+'&';
    url += 'text='+encodeRFC3986(text)+'&';
    url += 'format='+encodeRFC3986(CONFIG.format)+'&';
    url += 'sample_rate='+CONFIG.sampleRate+'&';
    url += 'voice='+encodeRFC3986(CONFIG.voice)+'&';
    url += 'volume='+CONFIG.volume+'&';
    url += 'speech_rate='+CONFIG.speechRate+'&';
    url += 'pitch_rate='+CONFIG.pitchRate;
    return url;
  }

  function playWelcome(nickname) {
    const roomNameForWelcome = (window.currentRoomName || '星空房间').replace(/[^\u4e00-\u9fa5_a-zA-Z0-9]/g,'');
    const cleanNickname = nickname.replace(/[^\u4e00-\u9fa5_a-zA-Z0-9]/g,'');
    const text = `欢迎 ${cleanNickname} 来到${roomNameForWelcome}。`;
    
    if (isMobile()) {
      _systemSpeak(text);
      return;
    }
    
    if (!currentToken || !currentAppKey) {
      return;
    }
    const url = buildTtsUrl(text);
    if (!url) return;
    
    if (!window._welcomes) window._welcomes = [];
    window._welcomes.push(url);

    function next() {
      if (!window._welcomes || !window._welcomes.length) {
        isPlayingWelcome = false;
        return;
      }
      isPlayingWelcome = true;
      const theUrl = window._welcomes.shift();
      const a = new Audio();
      a.onended = ()=> next();
      a.onerror = ()=> next();
      a.src = theUrl;
      a.play().catch(()=> next());
    }
    
    if (!isPlayingWelcome) next();
  }

  function init() {
    if (isMobile()) {
      if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.getVoices(); };
      }
      return;
    }
    getToken();
  }

  window.TTS = { 
    init, 
    playWelcome, 
    CONFIG, 
    getToken, 
    ready: ()=> !!(currentToken && currentAppKey),
    enabled: true,
    chatEnabled: true,
    play: function(text) {
      if (!currentToken || !currentAppKey || !TTS.enabled) return;
      const url = buildTtsUrl(String(text).slice(0, 280));
      if (!url) return;
      const a = new Audio();
      a.src = url;
      a.play().catch(()=>{});
    },
    playChat: function(nickname, message) {
      if (!TTS.chatEnabled || !currentToken || !currentAppKey) return;
      // 字幕消息不朗读
      if (message.includes('【字幕】')) return;
      const cleanName = nickname.replace(/[^\u4e00-\u9fa5_a-zA-Z0-9]/g,'');
      const cleanMsg = String(message).replace(/[^\u4e00-\u9fa5_a-zA-Z0-9，。！？、,.!?;:'"\s]/g,'').slice(0, 200);
      if (!cleanMsg.trim()) return;
      const text = `${cleanName}说，${cleanMsg}`;
      const url = buildTtsUrl(text);
      if (!url) return;
      
      if (!window._chatQueue) window._chatQueue = [];
      window._chatQueue.push(url);
      
      function nextChat() {
        if (!window._chatQueue || !window._chatQueue.length) {
          window._isPlayingChat = false;
          return;
        }
        window._isPlayingChat = true;
        const theUrl = window._chatQueue.shift();
        const a = new Audio();
        a.onended = ()=> nextChat();
        a.onerror = ()=> nextChat();
        a.src = theUrl;
        a.play().catch(()=> nextChat());
      }
      
      if (!window._isPlayingChat) nextChat();
    },
    skipChat: function() {
      window._chatQueue = [];
    }
  };
})(window);
