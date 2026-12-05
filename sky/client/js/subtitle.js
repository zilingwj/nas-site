// ========== 实时字幕模块 ==========
// 每个人识别自己的语音，然后广播给所有人

(function() {
  let enabled = true;  // 默认开启
  let myRecognizer = null;
  let myNickname = '我';
  let myPeerId = null;
  let restartCount = 0;
  const maxRestarts = 30;
  let paused = false;  // 暂停标志（MV播放/静音时暂停，区别于用户主动关闭）
  let lastText = '';
  let lastAcceptTime = 0;  // 上次成功接受字幕的时间，跨会话保留用于放宽去重

  // 幻觉防护：置信度阈值 + 音频电平检测
  const CONFIDENCE_THRESHOLD = 0.3;  // 放宽：低于此值才丢弃（原 0.5 过严，误杀正常识别）
  let audioContext = null;
  let audioAnalyser = null;
  let audioLevelData = null;
  let micMonitorStream = null;
  let lastAudioLevel = 0;
  let micMonitorActive = false;

  function log(msg) {
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[m]));
  }

  // 初始化音频电平监控（用于检测是否真的有麦克风输入）
  async function initMicMonitor() {
    if (micMonitorActive) return true;
    try {
      // 复用 room.js 的 localStream（如果可用且未静音）
      if (window.localStream && window.localStream.getAudioTracks().length > 0) {
        micMonitorStream = window.localStream;
      } else {
        // 独立获取一条音频流用于电平检测
        micMonitorStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      // 浏览器常把 AudioContext 挂起直到用户手势；挂起时频域数据全为 0，会把正常字幕误杀
      if (audioContext.state === 'suspended') { try { audioContext.resume(); } catch(e){} }
      const source = audioContext.createMediaStreamSource(micMonitorStream);
      audioAnalyser = audioContext.createAnalyser();
      audioAnalyser.fftSize = 256;
      audioAnalyser.smoothingTimeConstant = 0.5;
      source.connect(audioAnalyser);
      audioLevelData = new Uint8Array(audioAnalyser.frequencyBinCount);
      micMonitorActive = true;
      log('音频电平监控已启动');
      return true;
    } catch (e) {
      log('音频电平监控启动失败: ' + e);
      return false;
    }
  }

  // 检查当前音频电平是否高于阈值（即是否真的有人在说话）
  function checkAudioLevel() {
    if (!audioAnalyser || !audioLevelData) return 0;
    audioAnalyser.getByteFrequencyData(audioLevelData);
    let sum = 0;
    for (let i = 0; i < audioLevelData.length; i++) {
      sum += audioLevelData[i];
    }
    const avg = sum / audioLevelData.length;
    lastAudioLevel = avg;
    return avg;
  }

  // 清理音频监控资源
  function cleanupMicMonitor() {
    if (audioContext) {
      try { audioContext.close(); } catch(e) {}
      audioContext = null;
    }
    // 如果是我们自己获取的流（不是复用 localStream），需要停止
    if (micMonitorStream && micMonitorStream !== window.localStream) {
      micMonitorStream.getTracks().forEach(t => t.stop());
    }
    micMonitorStream = null;
    audioAnalyser = null;
    audioLevelData = null;
    micMonitorActive = false;
  }

  // 获取说话人对应的 DOM 元素
  function getPeerElement(peerId) {
    const seat = document.getElementById(`seat-${peerId}`);
    if (seat) return seat;
    const participant = document.querySelector(`.participant-item[data-peer-id="${peerId}"]`);
    if (participant) return participant;
    return null;
  }

  // 显示字幕在说话人头像旁边
  function showSubtitleNearSpeaker(peerId, speaker, text) {
    if (!enabled) return;
    log(`显示字幕: ${speaker}: ${text}`);
    // 移除该用户之前的字幕 
  }

  // 发送字幕消息给其他人（作为特殊聊天消息发送）
  function broadcastSubtitle(text) {
    if (!window.send || typeof window.send !== 'function') {
      log('send 函数不可用');
      return;
    }
    window.send({
      type: 'chat',
      message: `【字幕】${text}`,
      isSubtitle: true  // 标记为字幕消息
    });
  }

  // 创建本地语音识别器（只识别自己的声音）
  // 采用「每次重启用全新实例」的方式，规避 Chrome 复用同一实例在 onend 里 start() 会抛
  // "recognition has already started" 导致识别器卡死、彻底不识别的问题
  function createLocalRecognizer() {
    if (!isSupported) {
      log('浏览器不支持语音识别：' + (supportReason || '未知原因'));
      return false;
    }
    return beginSession();
  }

  // 启动一轮全新的识别会话（每次都创建新实例）
  function beginSession() {
    if (!enabled || paused) {
      log('跳过启动：未启用或已暂停');
      return false;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition;
    try {
      recognition = new SpeechRecognition();
    } catch(e) {
      log('创建识别器失败: ' + e);
      return false;
    }
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-CN';

    recognition.onresult = handleResult;
    recognition.onerror = handleError;
    recognition.onstart = () => { restartCount = 0; };
    recognition.onend = () => {
      log('识别器结束');
      if (paused) {
        log('识别器已暂停，不自动重启');
        return;
      }
      if (!enabled) return;
      // 只有连续多次真正出错（restartCount 达到上限）才放弃；
      // 正常结束（静音/超时）一律用新实例重启，不再消耗重启预算
      if (restartCount >= maxRestarts) {
        log('连续错误过多，停止识别');
        myRecognizer = null;
        return;
      }
      const delay = Math.min(500 + restartCount * 200, 800);
      setTimeout(beginSession, delay);
    };

    myRecognizer = recognition;
    try {
      recognition.start();
      log('已启动本地语音识别器');
      return true;
    } catch(e) {
      log('启动失败: ' + e);
      // 启动失败（如识别引擎尚未就绪）则延迟重试，避免静默死亡
      restartCount = Math.min(maxRestarts, restartCount + 1);
      if (enabled && !paused && restartCount < maxRestarts) {
        setTimeout(beginSession, Math.min(500 + restartCount * 200, 1500));
      } else {
        myRecognizer = null;
      }
      return false;
    }
  }

  // 识别结果处理（跨会话复用，依赖模块级 lastText / lastAcceptTime 做去重）
  function handleResult(event) {
    if (paused) return;  // 暂停期间不处理识别结果
    // 去重放宽：距上次成功接受超过 2 秒则清空，允许重复句（解决「再说一遍一样的话不识别」）
    if (Date.now() - lastAcceptTime > 2000) lastText = '';
    let text = '';
    let isFinal = false;
    let maxConfidence = 0;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      text += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
      var conf = event.results[i][0].confidence || 0;
      if (conf > maxConfidence) maxConfidence = conf;
    }

    // 调试模式：移除全部过滤闸门（置信度门 / 电平门 / 去重），最大化灵敏度。
    // 仅保留最基本的「非空 + 最终结果」校验，避免把空串 / 半截 interim 广播出去。
    // 注意：去掉去重后，连续识别偶发重复 final 时同一句可能重复上屏/广播，属预期（测试用）。
    if (text.trim() && isFinal) {
      lastText = text;
      lastAcceptTime = Date.now();
      restartCount = 0;

      // 显示自己的字幕（使用最新昵称）
      const currentNickname = window.peersData?.get(myPeerId)?.nickname || myNickname;
      showSubtitleNearSpeaker(myPeerId || 'me', currentNickname, text.trim());

      // 广播给其他人
      broadcastSubtitle(text.trim());
    }
  }

  // 错误处理：仅真正的错误计入失败预算；no-speech/audio-capture/aborted 属正常现象，不计
  function handleError(e) {
    log(`识别错误: ${e.error}`);
    if (e.error !== 'no-speech' && e.error !== 'audio-capture' && e.error !== 'aborted') {
      restartCount = Math.min(maxRestarts, restartCount + 1);
    }
  }

  // 启动字幕功能
  async function start(nickname, peerId) {
    if (myRecognizer) return;  // 已经启动过就不要再启动

    // 关键修复：stop() 会把 enabled 置为 false。若不在此处先恢复 enabled，
    // 下面的 createLocalRecognizer()->beginSession() 会因 !enabled 直接返回 false，
    // 上层误判为「浏览器不支持」而持续播报「不支持语音识别」。
    enabled = true;
    paused = false;
    myNickname = nickname || '我';
    myPeerId = peerId;
    restartCount = 0;

    // 检查麦克风是否可用且未静音
    if (window.isMuted === true) {
      log('麦克风处于静音状态，字幕暂不启动');
      // enabled 已置为 true，paused 置为 true 以便取消静音时通过 resume 正常启动
      paused = true;
      return;
    }

    // 初始化音频电平监控
    await initMicMonitor();

    const ok = createLocalRecognizer();

    // 仅在「真正不支持」时才提示不支持；其它原因（如启动失败会自动重试）不应误报
    if (!ok && !isSupported) {
      log('字幕启动失败：' + (supportReason || '浏览器可能不支持语音识别'));
      if (window.TTS && TTS.play) {
        TTS.play('抱歉，您的浏览器暂时无法使用语音识别，请改用 Chrome 或开启系统语音识别');
      }
      return;
    }

    log(`字幕已启动，昵称: ${myNickname}`);
  }

  // 停止字幕功能
  function stop() {
    enabled = false;
    paused = false;
    if (myRecognizer) {
      try { myRecognizer.stop(); } catch(e) {}
      myRecognizer = null;
    }

    cleanupMicMonitor();

    // 清除所有字幕（包括顶部横幅）
    document.querySelectorAll('[id^="subtitle-"]').forEach(el => el.remove());
    const banner = document.getElementById('subtitleBanner');
    const speakerEl = document.getElementById('subtitleBannerSpeaker');
    const textEl = document.getElementById('subtitleBannerText');
    if (banner) banner.classList.remove('visible');
    if (speakerEl) speakerEl.textContent = '';
    if (textEl) textEl.textContent = '';
    log('字幕已停止');
  }

  // 暂停识别（MV播放/静音时调用，不改变 enabled 状态）
  function pause(reason) {
    if (!enabled || !myRecognizer) return;
    paused = true;
    try { myRecognizer.stop(); } catch(e) {}
    log(`字幕已暂停${reason ? '（' + reason + '）' : ''}`);
  }

  // 恢复识别
  async function resume(reason) {
    if (!enabled) return;
    if (!paused) return;  // 本来就没暂停
    paused = false;
    restartCount = 0;  // 重置重启计数

    // 检查麦克风是否静音
    if (window.isMuted === true) {
      log('麦克风处于静音状态，字幕不恢复');
      paused = true;  // 保持暂停
      return;
    }

    // 确保音频监控可用
    if (!micMonitorActive) {
      await initMicMonitor();
    }

    // 用全新实例恢复，避免复用旧实例导致的卡死
    const ok = beginSession();
    if (ok) {
      log(`字幕已恢复${reason ? '（' + reason + '）' : ''}`);
    } else {
      log('字幕恢复失败');
    }
  }

  // 接收其他人的字幕消息
  function receiveSubtitle(peerId, nickname, text) {
    if (!enabled) return;
    // 从 peersData 获取最新昵称（防止昵称更新后显示旧值）
    const latestNickname = window.peersData?.get(peerId)?.nickname || nickname;
    showSubtitleNearSpeaker(peerId, latestNickname, text);
  }

  // 移除某人的字幕
  function removeForPeer(peerId) {
    const subtitleEl = document.getElementById(`subtitle-${peerId}`);
    if (subtitleEl) subtitleEl.remove();
  }

  // 添加动画样式
  if (!document.querySelector('#subtitle-style')) {
    const style = document.createElement('style');
    style.id = 'subtitle-style';
    style.textContent = `
      @keyframes subtitlePop {
        from {
          opacity: 0;
          transform: scale(0.9);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }
    `;
    document.head.appendChild(style);
  }

  // 检查浏览器是否支持语音识别
  // 区分两种失败原因，避免笼统报「不支持」导致误诊：
  //  1) 非安全上下文（非 https / 非 localhost）→ 浏览器不挂载该 API
  //  2) 浏览器/系统未提供该 API（典型：Edge 未开启 Windows「在线语音识别」）
  const _isSecureCtx = window.isSecureContext === true;
  const _hasSpeechAPI = ('webkitSpeechRecognition' in window) || ('SpeechRecognition' in window);
  const isSupported = _isSecureCtx && _hasSpeechAPI;
  let supportReason = '';
  if (_hasSpeechAPI && !_isSecureCtx) {
    supportReason = '当前不是安全上下文（需 https 或 localhost），请检查访问地址';
  } else if (!_hasSpeechAPI) {
    const _ua = navigator.userAgent || '';
    if (/Edg\//.test(_ua)) {
      supportReason = 'Edge 未提供语音识别 API：请开启 Windows「设置→隐私和安全性→语音→在线语音识别」，或在 Edge 设置中开启在线语音识别，或改用 Chrome';
    } else {
      supportReason = '浏览器未提供语音识别 API（请使用 Chrome/Edge 最新版，并通过 https 或 localhost 访问）';
    }
  }
  if (!isSupported) {
    log('浏览器不支持语音识别功能：' + supportReason);
  }

  // 首次用户手势时恢复 AudioContext（挂起会导致电平监控为 0、字幕被误杀，表现就是「有时识别有时不识别」）
  function resumeAudioContextOnGesture() {
    if (audioContext && audioContext.state === 'suspended') {
      try { audioContext.resume(); } catch(e) {}
    }
  }
  ['click', 'touchstart', 'keydown'].forEach(function(ev) {
    document.addEventListener(ev, resumeAudioContextOnGesture);
  });

  window.Subtitle = {
    start: start,
    stop: stop,
    pause: pause,
    resume: resume,
    receiveSubtitle: receiveSubtitle,
    removeForPeer: removeForPeer,
    get enabled() { return enabled; },
    get paused() { return paused; },
    get supported() { return isSupported; }
  };

  log('模块已加载（本地识别+广播模式）' + (isSupported ? '' : ' - 不支持'));
})();