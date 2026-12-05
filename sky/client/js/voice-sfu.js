// voice-sfu.js — 语音厅 LiveKit SFU 语音通道（可选语音连接方式）
// 说明：
//   - 只替换「人声」通道：麦位/聊天/禁言/礼物/进出场等仍走原 sky-room WebSocket；
//   - p2p 模式下本模块完全不工作，原有 P2P 逻辑一行不动；
//   - 依赖 Client/js/vendor/livekit-client.umd.js（全局 LivekitClient）。
//
// 对接约定（由 voice-room.js 调用）：
//   SkySfu.enter({ roomId, nickname, localStream })  进房后建立 SFU 连接并推麦克风
//   SkySfu.leave()                                    断开 SFU（不停止本地麦克风轨道）
//   SkySfu.reconnect()                                软刷新：断开后用原参数重连
//   SkySfu.setMuted(muted)                            静音/开麦（SFU 级 mute）
//   SkySfu.replaceAudioTrack(newTrack)                变声后替换已发布的音频轨道
//   SkySfu.isActive()                                 当前是否处于 SFU 连接态
(function () {
  'use strict';

  const LK = window.LivekitClient;
  const TOKEN_API = (window.API_BASE || '/sky/api') + '/livekit/token';
  const AUDIO_CFG_API = (window.API_BASE || '/sky/api') + '/audio/config';

  // ===== 音质配置（后台 admin2.html「语音音质」可调，持久化在 server/data/audio-config.json）=====
  // 这里保留一份兜底默认值：接口不可用时按它走，保证语音不因配置拉取失败而中断。
  // dtx:false 关闭不连续传输，消除"说话停顿时一顿一顿、断续"；
  // tiers 按在线人数自动选档：人少给高码率，人多给低码率；
  // stereo:'auto' 检测到立体声源（如「立体声混音」放歌）才按立体声推流。
  const FALLBACK_CONFIG = {
    enabled: true,
    autoAdaptive: true,
    dtx: false,
    red: true,
    stereo: 'auto',
    preset: 'musicHighQuality',
    tiers: [
      { maxUsers: 4, preset: 'musicHighQuality' },
      { maxUsers: 8, preset: 'music' },
      { maxUsers: 16, preset: 'speech' },
      { maxUsers: 0, preset: 'telephone' }
    ],
    capture: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      voiceIsolation: false,
      channelCount: 2
    }
  };

  // 放歌（立体声混音）时用的采集参数：必须关掉浏览器音频处理，
  // 否则 Chrome 的处理链会把信号降成单声道，并把人声以外的音乐当噪声削弱。
  const MUSIC_CAPTURE = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    voiceIsolation: false,
    channelCount: 2
  };

  // 单声道档位 → 立体声档位（放歌时同样按人数分档，避免人一多就顶满带宽）
  const STEREO_PRESET_MAP = {
    telephone: 'musicStereo',
    speech: 'musicStereo',
    music: 'musicStereo',
    musicStereo: 'musicStereo',
    musicHighQuality: 'musicHighQualityStereo',
    musicHighQualityStereo: 'musicHighQualityStereo'
  };

  let audioCfg = null;
  let cfgFetchedAt = 0;
  let lastPresetName = null; // 当前已生效的档位，避免重复重发
  let adaptTimer = null;
  let stereoSource = false;  // 当前推流是否按立体声（放歌设备）处理

  /** 拉取后台音质配置（60 秒内复用缓存；失败则用兜底默认值） */
  async function loadAudioConfig(force) {
    if (!force && audioCfg && (Date.now() - cfgFetchedAt) < 60000) return audioCfg;
    try {
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2000) : null;
      const resp = await fetch(AUDIO_CFG_API, ctrl ? { signal: ctrl.signal } : {});
      if (timer) clearTimeout(timer);
      const json = await resp.json();
      audioCfg = (json && json.code === 200 && json.data) ? json.data : Object.assign({}, FALLBACK_CONFIG);
    } catch (e) {
      audioCfg = audioCfg || Object.assign({}, FALLBACK_CONFIG);
    }
    cfgFetchedAt = Date.now();
    return audioCfg;
  }

  function presetOf(name) {
    return (LK && LK.AudioPresets && LK.AudioPresets[name]) || null;
  }

  function currentPeerCount() {
    try { return (room && room.remoteParticipants ? room.remoteParticipants.size : 0) + 1; }
    catch (e) { return 1; }
  }

  /** 按在线人数选档位；返回 null 表示交给 LiveKit 默认参数 */
  function pickPresetName(count) {
    const cfg = audioCfg || FALLBACK_CONFIG;
    if (!cfg.enabled) return null;
    if (!cfg.autoAdaptive) return presetOf(cfg.preset) ? cfg.preset : null;
    const tiers = Array.isArray(cfg.tiers) ? cfg.tiers.slice() : [];
    // 按人数上限升序，0（兜底）永远排最后
    tiers.sort(function (a, b) {
      const az = a.maxUsers === 0 ? 1 : 0;
      const bz = b.maxUsers === 0 ? 1 : 0;
      return (az - bz) || (a.maxUsers - b.maxUsers);
    });
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      if ((t.maxUsers === 0 || count <= t.maxUsers) && presetOf(t.preset)) return t.preset;
    }
    return presetOf(cfg.preset) ? cfg.preset : null;
  }

  /** 单声道档位 → 立体声档位 */
  function stereoVariantOf(name) {
    return STEREO_PRESET_MAP[name] || 'musicHighQualityStereo';
  }

  /** 组装推流参数：关闭自定义时返回 {}（即 LiveKit 默认） */
  function buildPublishOpts(count, presetName, stereo) {
    const cfg = audioCfg || FALLBACK_CONFIG;
    if (!cfg.enabled) return {};
    const stereoOn = stereo === true;
    const name = presetName || pickPresetName(count);
    const want = stereoOn ? stereoVariantOf(name || cfg.preset) : name;
    const opts = { dtx: !!cfg.dtx, red: cfg.red !== false, forceStereo: stereoOn };
    const preset = want ? presetOf(want) : null;
    if (preset) opts.audioPreset = preset;
    return opts;
  }

  /**
   * 取"后台音质配置应该作用的轨道"：真实麦克风轨道。
   * 进房时变声模块会把 localStream 里的麦克风轨道换成 WebAudio 合成轨道（destinationNode.stream），
   * 而合成轨道上 applyConstraints 会抛 OverconstrainedError、getSettings().channelCount 恒为 2
   * （会被误判成立体声，档位被改写成立体声档），所以采集处理与立体声检测必须作用在真实设备轨道上。
   * 拿不到原始轨道（未启用变声 / 已重采麦克风等）时退回传入的轨道。
   */
  function captureTargetTrack(track) {
    try {
      const raw = window.voiceEffects && window.voiceEffects.originalTrack;
      if (raw && raw.readyState === 'live' && typeof raw.applyConstraints === 'function') return raw;
    } catch (e) { /* ignore */ }
    return track || null;
  }

  /**
   * 判断当前麦克风是不是立体声源（典型场景：玩家用专业声卡 / 立体声混音放歌）。
   * 返回 true 时保留"放歌"采集参数（已关闭回声消除/降噪），否则恢复后台配置的常规处理。
   * auto 模式下纯按通道数判断，不依赖设备名匹配：
   *   1) 如果当前已是 2 声道 → 直接走立体声路径；
   *   2) 如果当前是单声道，先用 getCapabilities（只读，不改参数、不触发 AEC 开关）
   *      看设备硬件是否支持 2 声道，排除掉确实不支持的普通单声道麦克风；
   *   3) 能支持 2 声道但被浏览器 AEC 强制降混的设备（专业声卡、立体声混音等），
   *      先试 applyConstraints 关 AEC，若 Chrome 仍不改 channelCount（已知行为），
   *      则重新 getUserMedia 拿真立体声轨并热替换进 WebAudio 图。
   */
  async function detectStereoSource(track) {
    const cfg = audioCfg || FALLBACK_CONFIG;
    if (!cfg.enabled) return false;
    const mode = cfg.stereo || 'auto';
    // 采集约束与立体声判定都作用在真实麦克风轨道上（见 captureTargetTrack）
    const target = captureTargetTrack(track);
    if (!target || typeof target.applyConstraints !== 'function') return false;
    if (mode === 'off') {
      await applyCaptureConstraints(target);
      return false;
    }
    if (mode === 'always') {
      // always 模式也走重新采集路径，确保拿到真立体声轨
      return await reacquireStereoIfNeeded(target, track);
    }
    let alreadyStereo = false;
    try { alreadyStereo = ((target.getSettings && target.getSettings().channelCount) || 1) >= 2; } catch (e) { /* ignore */ }
    if (alreadyStereo) {
      // 当前已是立体声：确保 AEC/NS 关闭后直接走立体声
      try { await target.applyConstraints(MUSIC_CAPTURE); } catch (e) { /* ignore */ }
      return true;
    }
    // 设备当前是单声道（通常被浏览器 AEC 强制降混）。先用 getCapabilities 探测硬件能力
    // （只读，不改参数、不触发 AEC 开关），排除掉确实不支持 2 声道的普通麦克风。
    let canStereo = true;
    try {
      const caps = target.getCapabilities && target.getCapabilities();
      if (caps && caps.channelCount && typeof caps.channelCount.max === 'number') {
        canStereo = caps.channelCount.max >= 2;
      }
    } catch (e) { /* getCapabilities 不可用时保守地继续探测 */ }
    if (!canStereo) {
      await applyCaptureConstraints(target);
      return false;
    }
    // 设备支持 2 声道但当前轨是单声道：Chrome 的 applyConstraints 无法在已运行轨道上改
    // channelCount，需要重新 getUserMedia 才能拿到真立体声轨
    return await reacquireStereoIfNeeded(target, track);
  }

  /**
   * 用关 AEC + channelCount:2 的约束重新 getUserMedia，拿到真立体声轨后热替换进 WebAudio 图。
   * Chrome 的 applyConstraints 无法在已运行轨道上改变 channelCount，所以必须重新采集。
   * 拿不到 2 声道（设备降级或不支持）时回退，按原配置走单声道。
   */
  async function reacquireStereoIfNeeded(target, publishTrack) {
    try {
      // 取设备 ID 以确保重新采集同一个设备
      let deviceId = undefined;
      try {
        const s = target.getSettings && target.getSettings();
        if (s && s.deviceId) deviceId = s.deviceId;
      } catch (e) { /* ignore */ }

      const constraints = {
        audio: Object.assign({
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          voiceIsolation: false,
          channelCount: 2
        }, deviceId ? { deviceId: { exact: deviceId } } : {}),
        video: false
      };
      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      const newTrack = newStream.getAudioTracks()[0];
      if (!newTrack) { newStream.getTracks().forEach(function (t) { t.stop(); }); return false; }

      const ch = (newTrack.getSettings && newTrack.getSettings().channelCount) || 1;
      if (ch < 2) {
        // 设备确实给不出 2 声道，停掉新流，恢复原配置
        newStream.getTracks().forEach(function (t) { t.stop(); });
        await applyCaptureConstraints(target);
        return false;
      }

      // 拿到了真立体声轨：热替换进变声模块的 WebAudio 图
      if (window.voiceEffects && typeof window.voiceEffects.swapSource === 'function') {
        const ok = window.voiceEffects.swapSource(newStream);
        if (ok) {
          log('已重新采集为立体声 (channelCount=' + ch + ')');
          return true;
        }
      }
      // 变声模块不可用或替换失败：停掉新流，回退
      newStream.getTracks().forEach(function (t) { t.stop(); });
      await applyCaptureConstraints(target);
      return false;
    } catch (e) {
      log('重新采集立体声失败，回退单声道:', e && e.message);
      await applyCaptureConstraints(target);
      return false;
    }
  }

  /**
   * 按后台配置热切换麦克风采集处理（部分设备不支持，忽略失败）。
   * 注意：只"补关"不"强开"——用户已手动关闭的处理项（如唱歌/放歌模式会关掉
   * 回声消除/降噪/自动增益）必须保持关闭。此前把后台配置的 autoGainControl:true
   * 强行套回去，Chrome 的 AGC 会把放歌和说话声自动压低，导致 SFU 模式比 P2P 明显偏小。
   */
  async function applyCaptureConstraints(track) {
    const cfg = audioCfg || FALLBACK_CONFIG;
    if (!track || !cfg || !cfg.capture || typeof track.applyConstraints !== 'function') return;
    const capture = Object.assign({}, cfg.capture);
    try {
      const cur = (track.getSettings && track.getSettings()) || {};
      ['echoCancellation', 'noiseSuppression', 'autoGainControl'].forEach(function (k) {
        if (cur[k] === false) capture[k] = false; // 尊重用户已关闭的处理项
      });
    } catch (e) { /* ignore */ }
    try { await track.applyConstraints(capture); } catch (e) { /* ignore */ }
  }

  /** 人数变化后（防抖）重新评估档位；仅在档位真的变化时重发音频轨道 */
  function scheduleQualityAdapt() {
    const cfg = audioCfg || FALLBACK_CONFIG;
    if (!cfg.enabled || !cfg.autoAdaptive) return;
    if (adaptTimer) clearTimeout(adaptTimer);
    adaptTimer = setTimeout(function () {
      adaptTimer = null;
      const want = pickPresetName(currentPeerCount());
      if (!want || want === lastPresetName) return;
      republishAudioWithPreset(want);
    }, 4000);
  }

  /** 用指定档位重发当前音频轨道（unpublish → publish，短暂重协商） */
  async function republishAudioWithPreset(presetName) {
    if (!room || !publishedTrack) return;
    const track = publishedTrack;
    try {
      await room.localParticipant.unpublishTrack(track, false);
      const pub = await room.localParticipant.publishTrack(track, Object.assign({
        name: 'microphone',
        source: LK.Track.Source.Microphone,
        stream: 'sky-voice'
      }, buildPublishOpts(currentPeerCount(), presetName, stereoSource)));
      publishedTrack = track;
      lastPresetName = presetName;
      mutePub(pub, !!window.isMuted);
      log('已按在线人数切换音质档位:', presetName, '(' + currentPeerCount() + ' 人)');
    } catch (e) {
      log('切换音质档位失败', e && e.message);
    }
  }

  let room = null;          // LiveKit Room 实例
  let active = false;       // 业务期望处于 SFU 模式（断线重连判断用）
  let lastOpts = null;      // 最近一次 enter 参数（reconnect 复用）
  let reconnectAttempts = 0;
  let reconnectTimer = null;
  let publishedTrack = null;

  // ===== 高音质插件降级通道 =====
  // SFU + 插件模式下 voice-room.js 会把 localStream 置为 null（采集交给本机 Node），
  // 一旦 Node 进程崩溃/退出，房间里没有任何备用音频轨 → 直接失声，只能退出重进房间。
  // 这里维护一根浏览器原生麦作为「热备」，插件失联时热替换过去（不重连 → 不会有重复订阅/重音），
  // 插件恢复后再换回来。
  let nativeMicStream = null;   // 降级用的浏览器原生麦克风
  let releaseTimer = null;      // 切回插件后延迟释放原生麦（给频繁抖动留缓冲）

  // 连接状态回调：'connecting' | 'connected' | 'reconnecting' | 'error' | 'disconnected'
  // 供页面顶部的语音通道徽标实时显示
  const stateListeners = [];
  function onState(fn) {
    if (typeof fn === 'function' && stateListeners.indexOf(fn) === -1) stateListeners.push(fn);
  }
  function emitState(state) {
    for (let i = 0; i < stateListeners.length; i++) {
      try { stateListeners[i](state); } catch (e) { /* 单个回调异常不影响其他订阅者 */ }
    }
  }

  // identity（sky-u<userId>）→ 房间内 peerId 的映射结果缓存
  const peerIdCache = new Map();

  function log() {
    try {
      if (window.console) console.log.apply(console, ['[SkySfu]'].concat([].slice.call(arguments)));
    } catch (e) { /* ignore */ }
  }

  /** LiveKit 参与者 identity → 当前房间麦位 peerId（依据 peersData 中的 userId） */
  function resolvePeerId(identity) {
    if (peerIdCache.has(identity)) return peerIdCache.get(identity);
    const m = /^sky-u(-?\d+)$/.exec(identity || '');
    if (!m) return null;
    const uid = String(parseInt(m[1], 10));
    const peersData = window.peersData;
    if (!peersData) return null;
    let hit = null;
    peersData.forEach(function (d, pid) {
      if (!hit && d.userId != null && String(d.userId) === uid) hit = pid;
    });
    if (hit) peerIdCache.set(identity, hit);
    return hit;
  }

  /** identity 可能先于 WS peer_joined 到达，短轮询等一下映射 */
  function waitPeerId(identity, cb) {
    const direct = resolvePeerId(identity);
    if (direct) { cb(direct); return; }
    let tries = 0;
    const timer = setInterval(function () {
      tries++;
      const pid = resolvePeerId(identity);
      if (pid) { clearInterval(timer); cb(pid); }
      else if (tries >= 25) { clearInterval(timer); } // ~5s
    }, 200);
  }

  function detachParticipantAudio(participant) {
    try {
      participant.audioTracks.forEach(function (pub) {
        if (pub.track) {
          const els = pub.track.detach();
          (els || []).forEach(function (el) {
            if (el && el.parentNode) el.parentNode.removeChild(el);
            if (el && el.getAttribute('data-peer') && window.audioDetectorManager) {
              window.audioDetectorManager.removeDetector(el.getAttribute('data-peer'));
            }
          });
        }
      });
    } catch (e) { /* ignore */ }
  }

  function detachAllRemoteAudio() {
    if (!room) return;
    try { room.remoteParticipants.forEach(detachParticipantAudio); } catch (e) { /* ignore */ }
  }

  function attachRemoteAudio(track, participant) {
    let el = null;
    try { el = track.attach(); } catch (e) { return; }
    if (!el) return;
    el.setAttribute('data-sfu', '1');
    el.style.display = 'none';
    el.autoplay = true;
    document.body.appendChild(el);
    // 浏览器自动播放策略兜底
    const tryPlay = function () {
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
    };
    tryPlay();
    const unlock = function () { tryPlay(); document.removeEventListener('click', unlock); };
    document.addEventListener('click', unlock);

    waitPeerId(participant.identity, function (peerId) {
      if (!el) return;
      el.setAttribute('data-peer', peerId);
      // 复用语音厅既有的音量检测（驱动麦位声波动画）
      if (window.audioDetectorManager && el.srcObject) {
        window.audioDetectorManager.addDetector(el.srcObject, peerId);
      }
    });
  }

  function wireEvents() {
    const E = LK.RoomEvent;

    room.on(E.TrackSubscribed, function (track, _pub, participant) {
      if (track.kind === LK.Track.Kind.Audio) attachRemoteAudio(track, participant);
    });

    room.on(E.TrackUnsubscribed, function (track, _pub, participant) {
      if (track.kind !== LK.Track.Kind.Audio) return;
      try {
        const els = track.detach() || [];
        els.forEach(function (el) {
          if (el && el.parentNode) el.parentNode.removeChild(el);
        });
      } catch (e) { /* ignore */ }
      const pid = resolvePeerId(participant.identity);
      if (pid && window.audioDetectorManager) window.audioDetectorManager.removeDetector(pid);
    });

    room.on(E.ParticipantDisconnected, function (participant) {
      detachParticipantAudio(participant);
      peerIdCache.delete(participant.identity);
      scheduleQualityAdapt(); // 人少了 → 可升档
    });

    // 人数变化时按后台分档自动升降音质（防抖后仅档位变化才重发）
    if (E.ParticipantConnected) room.on(E.ParticipantConnected, function () { scheduleQualityAdapt(); });

    // LiveKit 内置信令重连（网络抖动时先于 Disconnected 触发）
    if (E.Reconnecting) room.on(E.Reconnecting, function () { emitState('reconnecting'); });
    if (E.Reconnected) room.on(E.Reconnected, function () { emitState('connected'); scheduleQualityAdapt(); });

    room.on(E.Disconnected, function () {
      detachAllRemoteAudio();
      publishedTrack = null;
      room = null;
      // 非主动离开的异常断开：有限次自动重连（LiveKit 自身的信令重连失败后才走到这里）
      if (active && reconnectAttempts < 5) {
        reconnectAttempts++;
        emitState('reconnecting');
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(function () {
          enter(lastOpts || {}).catch(function (e) { log('自动重连失败', e && e.message); });
        }, 1500 * reconnectAttempts);
      } else if (active) {
        emitState('error');
      }
    });
  }

  async function fetchToken(roomId, nickname) {
    const token = localStorage.getItem('skyToken') || '';
    const query = 'roomId=' + encodeURIComponent(roomId) + '&name=' + encodeURIComponent(nickname || '');
    const resp = await fetch(TOKEN_API + '?' + query, {
      headers: token ? { Authorization: 'Bearer ' + token } : {}
    });
    const json = await resp.json();
    if (json.code !== 200 || !json.data || !json.data.token) {
      throw new Error(json.message || '获取语音令牌失败');
    }
    return json.data;
  }

  async function publishMicrophone(localStream, muted) {
    if (!room) return;
    let track = localStream && localStream.getAudioTracks ? localStream.getAudioTracks()[0] : null;
    try {
    if (track) {
      // 插件轨：发布前强制确保 AudioContext 处于 running（自动播放策略可能已挂起它，
      // 一旦挂起 worklet 重建的轨道就是静音，LiveKit 仍会"发布成功"但转发静音）
      if (track.__hqMic && window.HQMic && typeof window.HQMic.resume === 'function') {
        try { const st = await window.HQMic.resume(); log('[诊断] 发布前 AudioContext=' + st); } catch (e) {}
      }
      if (track.__hqMic) {
        // 插件轨已是真·立体声（本机 Node 直采），跳过浏览器轨道的立体声/处理检测
        stereoSource = true;
      } else {
        stereoSource = await detectStereoSource(track);
      }
        const presetName = pickPresetName(currentPeerCount());
        const pub = await room.localParticipant.publishTrack(track, Object.assign({
          name: 'microphone',
          source: LK.Track.Source.Microphone,
          stream: 'sky-voice'
        }, buildPublishOpts(currentPeerCount(), presetName, stereoSource)));
        publishedTrack = track;
        lastPresetName = presetName;
        log('推流音质档位:', presetName || 'LiveKit 默认', stereoSource ? '[立体声]' : '[单声道]', '(' + currentPeerCount() + ' 人)');
        // —— 诊断：确认轨道真的被 LiveKit 接管且未被静音/暂停 ——
        try {
          const lt = pub && pub.track;
          const mt = lt && lt.mediaStreamTrack;
          log('[诊断] 已发布 sid=' + (lt && lt.sid) +
              ' readyState=' + (mt && mt.readyState) +
              ' enabled=' + (mt && mt.enabled) +
              ' channelCount=' + (mt && mt.getSettings && mt.getSettings().channelCount) +
              ' pub.muted=' + (pub && pub.muted) +
              ' track.isMuted=' + (lt && lt.isMuted) +
              ' hqMic=' + (!!track.__hqMic));
          if (lt) {
            lt.on('muted', function () { log('[诊断] 轨道被 LiveKit 静音'); });
            lt.on('unmuted', function () { log('[诊断] 轨道被 LiveKit 取消静音'); });
          }
          setTimeout(function () {
            try {
              const m2 = lt && lt.mediaStreamTrack;
              log('[诊断·2s] readyState=' + (m2 && m2.readyState) + ' enabled=' + (m2 && m2.enabled) +
                  ' pub.muted=' + (pub && pub.muted) + ' isMuted=' + (lt && lt.isMuted));
            } catch (e) {}
          }, 2000);
        } catch (e) { /* ignore */ }
        if (muted && pub && pub.setEnabled) {
          try { await pub.setEnabled(false); } catch (e) { /* ignore */ }
        }
      } else {
        // 本地没拿到麦克风流（权限被拒等）：交给 LiveKit 自己采集
        await room.localParticipant.setMicrophoneEnabled(true);
      }
    } catch (e) {
      log('发布麦克风失败', e && e.message);
      throw e;
    }
  }

  /** 建立 SFU 连接。重复调用会先断开旧连接。 */
  async function enter(opts) {
    if (!LK) throw new Error('LiveKit SDK 未加载');
    if (!opts || !opts.roomId) throw new Error('缺少房间号');
    lastOpts = Object.assign({}, opts);

    if (room) {
      // 重连重建前，先把上一条本地轨道显式 unpublish（await，确保信令真正到达服务端），
      // 避免断线瞬间信令未达、旧轨残留造成对方「双订阅 → 重音/回声」
      if (publishedTrack) {
        try { await room.localParticipant.unpublishTrack(publishedTrack); } catch (e) { /* 已断开则忽略 */ }
      }
      try { if (typeof room.removeAllListeners === 'function') room.removeAllListeners(); } catch (e) { /* ignore */ }
      try { room.disconnect(); } catch (e) { /* ignore */ }
      room = null;
    }
    publishedTrack = null;
    detachAllRemoteAudioElements();

    active = true;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    emitState('connecting');

    // 推流前拉取后台音质配置（失败自动回退默认值，不阻塞进房）
    try { await loadAudioConfig(!!opts.forceAudioConfig); } catch (e) { /* ignore */ }

    try {
      const data = await fetchToken(opts.roomId, opts.nickname);
      const cfgSnapshot = audioCfg || FALLBACK_CONFIG;
      const r = new LK.Room({
        adaptiveStream: true,
        dynacast: true,
        stopLocalTrackOnUnpublish: false,
        audioCaptureDefaults: cfgSnapshot.capture || FALLBACK_CONFIG.capture,
        publishDefaults: buildPublishOpts(1)
      });
      room = r;
      wireEvents();

      await r.connect(data.url, data.token, { autoSubscribe: true });
      reconnectAttempts = 0;
      // 高音质插件：若用户已启用，改用本机 Node 采集的轨道（绕过浏览器音质限制）
      let publishStream = opts.localStream;
      if (window.HQMic && HQMic.isAvailable && HQMic.isEnabled && HQMic.isAvailable() && HQMic.isEnabled()) {
        try {
          publishStream = await HQMic.start();
          // 高音质插件轨经 voiceEffects 混响图处理后再发布，使房间 IR 音效在高音质下也生效
          const hqT = publishStream && publishStream.getAudioTracks ? publishStream.getAudioTracks()[0] : null;
          if (hqT) {
            const proc = await hqTrackWithReverb(hqT);
            publishStream = new MediaStream([proc]);
          }
          log('使用高音质插件采集通道（经 IR 混响处理）');
        } catch (e) {
          log('高音质插件启动失败，回退浏览器采集', e && e.message);
          publishStream = opts.localStream;
        }
      }
      // SFU + 插件模式下 voice-room.js 会把 localStream 置为 null（采集交给本机 Node），
      // 一旦插件没拉起来，publishStream 就是空的 → 进房后完全没声音。
      // 这里兜底补一根浏览器原生麦，保证「人一定能被听见」。
      const hasAudio = !!(publishStream && publishStream.getAudioTracks && publishStream.getAudioTracks().length);
      if (!hasAudio) {
        try {
          publishStream = await ensureNativeMic();
          log('未拿到插件/宿主音频轨，已改用浏览器原生麦克风');
        } catch (e) {
          log('获取浏览器麦克风失败，交由 LiveKit 自行采集', e && e.message);
        }
      }
      await publishMicrophone(publishStream, !!opts.muted);
      emitState('connected');
      log('已连接 SFU 房间', opts.roomId);
    } catch (e) {
      // 连接/发布失败：提示徽标进入错误态；若仍在 SFU 模式，交由外层或自动重连恢复
      if (active && reconnectAttempts < 5) {
        reconnectAttempts++;
        emitState('reconnecting');
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(function () {
          enter(lastOpts || {}).catch(function (err) { log('自动重连失败', err && err.message); });
        }, 1500 * reconnectAttempts);
      } else {
        emitState('error');
      }
      throw e;
    }
  }

  // 上面 wireEvents 之外使用：不经事件的兜底清理（如 enter 重建前）
  function detachAllRemoteAudioElements() {
    document.querySelectorAll('audio[data-sfu="1"]').forEach(function (el) {
      const pid = el.getAttribute('data-peer');
      if (pid && window.audioDetectorManager) window.audioDetectorManager.removeDetector(pid);
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }

  /** 房间内轻量提示（各宿主页面提供的能力不同，取其一即可） */
  function notifyRoom(text) {
    try { if (typeof window.appendChat === 'function') { window.appendChat('', text, false, true); return; } } catch (e) { /* ignore */ }
    try { if (typeof window.showWarning === 'function') { window.showWarning('高音质插件', text, 4000, 'warning'); } } catch (e) { /* ignore */ }
  }

  /** 彻底停止并释放降级用的原生麦（释放浏览器/系统的麦克风占用） */
  function releaseNativeMic() {
    if (!nativeMicStream) return;
    try {
      nativeMicStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
    nativeMicStream = null;
  }

  /** 延迟释放：插件在反复抖动时不至于每几秒就重新 getUserMedia 一次 */
  function scheduleReleaseNativeMic() {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = setTimeout(function () { releaseTimer = null; releaseNativeMic(); }, 8000);
  }
  function cancelReleaseNativeMic() {
    if (releaseTimer) { clearTimeout(releaseTimer); releaseTimer = null; }
  }

  /** 取一根可用的浏览器原生麦克风（已存在且仍 live 则复用） */
  async function ensureNativeMic() {
    if (nativeMicStream) {
      const t = nativeMicStream.getAudioTracks()[0];
      if (t && t.readyState === 'live') return nativeMicStream;
      releaseNativeMic();
    }
    // 保守约束：与 voice-room.js 的 acquireMicrophone 对齐（打开常规 3A，关闭语音隔离），
    // 不带 channelCount 等强约束，避免在部分设备上触发 OverconstrainedError 而降级失败。
    const cap = Object.assign({ voiceIsolation: false }, (audioCfg || FALLBACK_CONFIG).capture || {});
    delete cap.channelCount;
    const s = await navigator.mediaDevices.getUserMedia({ audio: cap, video: false });
    nativeMicStream = s;
    return s;
  }

  /** 插件失联：热替换到浏览器原生麦，保持房间有声音 */
  async function handlePluginLost(reason) {
    if (!room || !active) return;
    log('高音质插件失联（' + reason + '），自动回退浏览器麦克风');
    cancelReleaseNativeMic();
    try {
      const t = (await ensureNativeMic()).getAudioTracks()[0];
      if (!t) throw new Error('未拿到浏览器麦克风轨道');
      await replaceAudioTrack(t, false);
      notifyRoom('🔁 高音质插件已断开，已自动切换为系统麦克风');
    } catch (e) {
      log('回退浏览器麦克风失败', e && e.message);
      notifyRoom('⚠ 高音质插件已断开，且无法启用系统麦克风（请检查麦克风权限）');
    }
  }

  /** 插件恢复：切回插件轨（本机旁路，音质更高），并释放原生麦 */
  async function handlePluginRestored(stream) {
    if (!room || !active) return;
    const t = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    if (!t) return;
    try {
      const proc = await hqTrackWithReverb(t);
      await replaceAudioTrack(proc, true);
      log('高音质插件已恢复，已切回本机采集通道');
      notifyRoom('✅ 高音质插件已恢复，已切回高音质通道');
      scheduleReleaseNativeMic();   // 延迟释放，避免抖动时反复申请麦克风
    } catch (e) {
      log('切回插件轨失败', e && e.message);
    }
  }

  // hq-mic.js 在本脚本之后加载，这里轮询等待其就绪后订阅失联/恢复回调
  (function hookHqMic() {
    let tries = 0;
    const timer = setInterval(function () {
      tries++;
      try {
        if (window.HQMic && typeof window.HQMic.onLost === 'function') {
          clearInterval(timer);
          window.HQMic.onLost(handlePluginLost);
          window.HQMic.onRestored(handlePluginRestored);
        } else if (tries > 60) {
          clearInterval(timer); // ~12s 仍未就绪则放弃（未启用插件时属正常）
        }
      } catch (e) { /* ignore */ }
    }, 200);
  })();

  /** 主动断开（离开房间 / 切回 P2P / 软刷新）。不停止本地麦克风轨道。 */
  async function leave() {
    active = false;
    cancelReleaseNativeMic();
    // 退出 SFU 时一并停止高音质插件采集（释放 ffmpeg 资源）
    if (window.HQMic && HQMic.isActive && HQMic.isActive()) {
      try { await HQMic.stop(); } catch (e) { /* ignore */ }
    }
    releaseNativeMic();   // 降级用的原生麦也要释放，否则离房后系统麦克风指示灯一直亮
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (adaptTimer) { clearTimeout(adaptTimer); adaptTimer = null; }
    reconnectAttempts = 0;
    publishedTrack = null;
    lastPresetName = null;
    stereoSource = false;
    const r = room;
    room = null;
    if (r) {
      try { r.disconnect(); } catch (e) { /* ignore */ }
    }
    detachAllRemoteAudioElements();
    peerIdCache.clear();
    emitState('disconnected');
  }

  /** 软刷新：用上次参数重建连接 */
  async function reconnect() {
    const opts = lastOpts;
    if (!opts) return;
    await leave();
    await enter(opts);
  }

  /**
   * 对单个已发布轨道执行静音/取消静音。
   * 注意：LiveKit v2 的 LocalTrackPublication 上没有 setEnabled（旧写法会被静默忽略，
   * 这正是「强制静音在 SFU 模式失效」的原因），正确通道是 track.mute()/unmute()，
   * 它会同时关闭本地轨道并给 SFU 下发静音信令（服务端停止转发）。
   */
  function mutePub(pub, muted) {
    if (!pub) return;
    try {
      const t = pub.track;
      if (t && muted && typeof t.mute === 'function') {
        const r = t.mute(); if (r && r.catch) r.catch(function () {});
        return;
      }
      if (t && !muted && typeof t.unmute === 'function') {
        const r = t.unmute(); if (r && r.catch) r.catch(function () {});
        return;
      }
      // 兜底：未来 SDK 版本若恢复了 setEnabled，仍然可用
      if (typeof pub.setEnabled === 'function') { try { pub.setEnabled(!muted); } catch (e) { /* ignore */ } }
    } catch (e) { /* ignore */ }
  }

  /** 遍历本地所有音频发布轨道执行静音/取消静音 */
  function muteAllPubs(muted) {
    try {
      const pubs = room.localParticipant.audioTrackPublications;
      if (pubs && typeof pubs.forEach === 'function') {
        pubs.forEach(function (pub) { mutePub(pub, muted); });
      } else if (Array.isArray(pubs)) {
        pubs.forEach(function (pub) { mutePub(pub, muted); });
      }
    } catch (e) { /* ignore */ }
  }

  /** 静音开关（muted=true 为静音）。本地轨道 enabled 已由外层处理，这里同步 SFU 状态 */
  async function setMuted(muted) {
    if (!room) return;
    // 优先走 LiveKit v2 正式静音通道（会同时关闭本地轨道 + 下发静音信令）
    try { await room.localParticipant.setTrackEnabled(LK.Track.Source.Microphone, !muted); } catch (e) { /* ignore */ }
    // 兜底：再对每个已发布音频轨道补一次 mute/unmute（幂等，已同步时为 no-op）
    muteAllPubs(muted);
  }

  /**
   * 把高音质插件轨接入 voiceEffects 混响图，返回「已加混响」的发布轨。
   * 目的：让房间的 IR 音效在高音质模式下也生效（高音质插件轨原本直接进 LiveKit，绕过混响图）。
   * - 仅对带 __hqMic 标记的轨生效；普通浏览器麦轨原样返回。
   * - 幂等：已处理过的轨(__reverbProcessed)直接返回，避免重复处理导致静音/双路。
   * - voiceEffects 未初始化时先 processStream 建图（并恢复用户已选中的 IR）；
   *   已初始化则 swapSource 换源（保留当前混响设置，不丢 IR）。
   */
  async function hqTrackWithReverb(srcTrack) {
    if (!srcTrack || !srcTrack.__hqMic || !window.voiceEffects) return srcTrack;
    if (srcTrack.__reverbProcessed) return srcTrack;
    const ve = window.voiceEffects;
    try {
      const srcStream = (window.HQMic && typeof window.HQMic.getStream === 'function') ? window.HQMic.getStream() : null;
      if (!srcStream) return srcTrack;
      if (!ve.isEnabled) {
        // 首次建图：processStream 会把效果重置为 normal，这里用 lastReverbId 恢复用户选中的混响
        const prev = (ve.currentEffect && ve.currentEffect !== 'normal') ? ve.currentEffect : (ve.lastReverbId || 'normal');
        await ve.processStream(srcStream);
        if (prev && prev !== 'normal') ve.applyEffect(prev);
      } else {
        // 已建图：把音源从浏览器麦换成插件轨；stopOldTrack=false 避免误停仍被引用的原生麦轨
        await ve.swapSource(srcStream, { stopOldTrack: false });
      }
      const out = (ve.processedStream && ve.processedStream.getAudioTracks && ve.processedStream.getAudioTracks()[0]) || srcTrack;
      try { out.__hqMic = true; out.__reverbProcessed = true; } catch (e) { /* 标记失败不影响音频 */ }
      return out;
    } catch (e) {
      console.error('[SkySfu] HQ 混响处理失败，退回原始轨:', e);
      return srcTrack;
    }
  }

  async function replaceAudioTrack(newTrack, stereo) {
    if (!room || !newTrack) return;
    try {
      // HQ 插件轨：经 voiceEffects 混响图处理后发布（让房间 IR 音效在高音质下也生效）。
      // 已处理过的轨(__reverbProcessed)直接发布，避免重复处理。
      if (newTrack.__hqMic && !newTrack.__reverbProcessed && window.voiceEffects) {
        newTrack = await hqTrackWithReverb(newTrack);
      }
      // stereo 显式传入时以它为准（降级到原生麦时传 false）；
      // 否则按轨道来源判断：插件轨已是真·立体声，跳过浏览器立体声检测。
      if (typeof stereo === 'boolean') stereoSource = stereo;
      else if (newTrack.__hqMic) stereoSource = true;
      if (publishedTrack && room.localParticipant.unpublishTrack) {
        try { await room.localParticipant.unpublishTrack(publishedTrack, false); } catch (e) { /* ignore */ }
      }
      const presetName = pickPresetName(currentPeerCount());
      const pub = await room.localParticipant.publishTrack(newTrack, Object.assign({
        name: 'microphone',
        source: LK.Track.Source.Microphone,
        stream: 'sky-voice'
      }, buildPublishOpts(currentPeerCount(), presetName, stereoSource)));
      publishedTrack = newTrack;
      lastPresetName = presetName;
      mutePub(pub, !!window.isMuted);
    } catch (e) {
      log('替换音频轨道失败', e && e.message);
    }
  }

  function isActive() { return active && !!room; }

  window.SkySfu = {
    enter: enter,
    leave: leave,
    reconnect: reconnect,
    setMuted: setMuted,
    replaceAudioTrack: replaceAudioTrack,
    isActive: isActive,
    onState: onState
  };
})();
