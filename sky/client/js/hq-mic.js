/*
 * hq-mic.js —— 浏览器端「高音质采集插件」客户端
 *
 * 作用：探测本机 Node 插件是否在线；若在线且用户启用，则经 WebSocket 接收 Node 用 ffmpeg
 *       采集到的真·立体声 s16le PCM，用 AudioWorklet 重建为 MediaStreamTrack，交给 voice-sfu.js
 *       发布到 LiveKit。这样「采集」完全由本机 Node 接管，绕开浏览器 getUserMedia 的强制单声道
 *       与 AEC/NS/AGC 处理。P2P 模式不使用本模块（沿用浏览器原生通道）。
 *
 * 约定：
 *   - 插件服务仅监听 127.0.0.1，外部不可达；
 *   - 本模块挂到 window.HQMic，供 voice-sfu.js / 控制栏调用。
 */
(function () {
  'use strict';

  const VERSION = '1.0.0';
  // 端口可由宿主预设（window.HQMIC_PORT），便于多实例/隔离测试；默认保持原端口不变
  const PORT = (window.HQMIC_PORT != null) ? (parseInt(window.HQMIC_PORT, 10) || 17333) : 17333;
  const TLS_PORT = (window.HQMIC_TLS_PORT != null) ? (parseInt(window.HQMIC_TLS_PORT, 10) || 17334) : 17334;
  // 始终使用本地 http 明文通道（ws://127.0.0.1:17333）连接插件，
  // 不依赖 17334 的 WSS / 自签证书通道。注意：房间页须以 http 方式访问，
  // 否则在 https 页面下浏览器会因混合内容策略拦截 ws:// 明文连接。
  const USE_TLS = false;
  const WS_URL = (USE_TLS ? 'wss://127.0.0.1:' : 'ws://127.0.0.1:') + (USE_TLS ? TLS_PORT : PORT);
  const HEALTH_URL = (USE_TLS ? 'https://127.0.0.1:' : 'http://127.0.0.1:') + (USE_TLS ? TLS_PORT : PORT) + '/health';

  // 由本脚本自身路径推导 worklet 路径（与 hq-mic.js 同目录）
  const SELF_SRC = (document.currentScript && document.currentScript.src) || '';
  const SELF_DIR = SELF_SRC ? SELF_SRC.slice(0, SELF_SRC.lastIndexOf('/')) : '/sky/js';
  // worklet 模块会被浏览器强缓存；复用 hq-mic.js 自身的 ?v= 查询串来 bust，
  // 否则改了 worklet 后浏览器仍加载旧版（典型现象：Node 端有电平、房间却没声）
  let SELF_QS = '';
  try {
    const _u = new URL(SELF_SRC, (typeof location !== 'undefined' && location.href) || 'http://localhost/');
    SELF_QS = _u.search || '';
  } catch (e) { SELF_QS = ''; }
  const WORKLET_URL = SELF_DIR + '/hq-mic-worklet.js' + SELF_QS;

  const CHANNELS = 2;      // 插件统一真·立体声
  const SAMPLE_RATE = 48000;  // 期望采样率（请求值，实际以 AudioContext 为准）
  let ACTUAL_SR = SAMPLE_RATE; // 浏览器 AudioContext 真实采样率（驱动 ffmpeg 采集，两端必须一致，否则卡顿/变调）

  let available = false;   // 插件服务是否在线
  let enabled = false;     // 用户是否启用
  let active = false;      // 采集是否正在运行（WS 已连接 + ffmpeg 采集中）
  let devices = [];        // 设备列表 [{id,name,type}]
  let currentDeviceId = null;
  let lastStatus = '待命';

  let audioCtx = null;
  let workletNode = null;
  let destNode = null;
  let stream = null;       // 重建出的 MediaStream（含插件音轨）
  let cmdWs = null;
  let lastContainer = null; // 记住控制栏容器，用于局部刷新「高音质插件」区块（避免重建整栏导致下拉面板关闭）        // 长连接（控制 + PCM）
  let pcmFrames = 0;       // 已收到 PCM 帧数（诊断用）
  let pcmBytes = 0;        // 已收到 PCM 字节数（诊断用）
  let ctxState = '未创建'; // AudioContext 状态（诊断用）
  let underrunTotal = 0;   // worklet 累计欠载次数（诊断卡顿用）
  let statsTimer = null;   // 缓冲健康度轮询定时器（仅一个）
  let lastStats = null;    // 最近一次 worklet 回传的 {underrun,avail,size}

  // ===================== 健康看门狗（插件掉线 → 自动自愈 / 降级） =====================
  // 背景：插件原先是硬单点故障——Node 进程一崩，WS 断开后房间永久静音，
  // 而 SFU 模式下 voice-room.js 会跳过浏览器原生麦采集（localStream=null），
  // 房间里连一根备用轨道都没有，只能退出房间重进。
  // 现在分三层处理：
  //   1) 自愈：Node 若只是重启/抖动，重新 WS 连接 + 重启采集即可无缝接回；
  //   2) 降级：health 也不通（服务真的没了）→ 回调 onLost，由 voice-sfu 换到浏览器麦；
  //   3) 回升：服务恢复并稳定后再回调 onRestored 切回插件轨。
  const WATCHDOG_MS = 3000;      // 巡检间隔
  const PCM_TIMEOUT_MS = 5000;   // 超过这么久没收到 PCM 判定为断流
  let lastPcmAt = 0;             // 最近一次收到 PCM 的时刻（数据面心跳）
  let watchdogTimer = null;
  let recoverBusy = false;       // 自愈进行中，避免重入叠加
  let serverStopped = false;     // 服务端主动停止了采集（用户在调音台点停止）→ 不自动拉起，尊重其意图
  let fallback = false;          // 当前是否已处于「降级到浏览器麦」状态
  let downReason = '';           // 降级原因（面板显示用）
  let awaitingFirstPcm = true; // 每次新建控制连接置 true；收到首帧 PCM 后置 false。
                               // 用于区分「握手时的初始 idle 问候」与「真正的采集停止」——
                               // server 每次建立连接都会先发一条 status idle("等待指令")，
                               // 若不加区分就会被误判成停止，进而把 active 打成 false 使看门狗失效。
  const lostCbs = [];            // 插件失联回调
  const restoredCbs = [];        // 插件恢复回调

  function emitLost(reason) {
    fallback = true;
    downReason = reason || '插件服务不可用';
    lastStatus = '⚠ ' + downReason + '（已回退系统麦克风）';
    for (let i = 0; i < lostCbs.length; i++) { try { lostCbs[i](downReason); } catch (e) { /* ignore */ } }
    refreshSection();
  }

  function emitRestored(stream) {
    fallback = false;
    downReason = '';
    lastStatus = '采集中 · 插件已恢复';
    for (let i = 0; i < restoredCbs.length; i++) { try { restoredCbs[i](stream); } catch (e) { /* ignore */ } }
    refreshSection();
  }

  /** 数据面是否健康：控制连接未断 且 近期有 PCM 到达 */
  function isDataHealthy() {
    const wsOk = !!(cmdWs && cmdWs.readyState === 1 /* OPEN */);
    if (!wsOk) return false;
    return (Date.now() - lastPcmAt) < PCM_TIMEOUT_MS;
  }

  /**
   * 巡检一次：不健康时先尝试自愈，自愈失败才升级为「降级」事件。
   * 只有 enabled（用户确实在用插件）时才干预，避免无关场景下乱动轨道。
   */
  async function checkHealth() {
    // 以 active（实际正在提供这条轨道）为准，而不是 enabled（用户意图）：
    // 只要本模块此刻正替 LiveKit 提供音频轨，断了就必须处理。
    // stop() 会把 active 置 false，因此用户主动停止后不会自作主张重启。
    if (!active || recoverBusy) return;
    if (isDataHealthy()) return;
    recoverBusy = true;
    try {
      const ok = await probe();               // 服务是否还在（127.0.0.1:17333/health）
      if (!ok) {
        if (!fallback) emitLost('高音质插件服务未运行');
        return;
      }
      // 服务在线但数据流断了：可能是崩溃后重启，或 ffmpeg 单独挂掉。
      // 若服务端明确报过 idle（用户在调音台点了停止），则不自作主张重新拉起。
      if (serverStopped) {
        if (!fallback) emitLost('采集已被停止');
        return;
      }
      const s = await start();                // 重建 WS + 新轨道（内部不复用 ended 轨道）
      console.warn('[HQMic] 插件数据流已自动恢复');
      emitRestored(s);
    } catch (e) {
      if (!fallback) emitLost('高音质插件连接失败');
    } finally {
      recoverBusy = false;
    }
  }

  function startWatchdog() {
    if (watchdogTimer) return;
    watchdogTimer = setInterval(function () {
      try { checkHealth(); } catch (e) { /* ignore */ }
    }, WATCHDOG_MS);
  }

  // ===================== 工具 =====================
  function dispatchRefresh() {
    try { document.dispatchEvent(new Event('hqmic:refresh')); } catch (e) { /* ignore */ }
  }

  // 仅局部刷新「高音质插件」区块（不重建整栏，避免打开的下拉面板被关掉）
  function refreshSection() {
    if (lastContainer) { try { renderControls(lastContainer); } catch (e) { /* ignore */ } }
    else dispatchRefresh();
  }

  function statusTextOf(m) {
    if (!m) return lastStatus;
    const s = m.state;
    if (s === 'capturing') return '采集中 · ' + (m.detail || '');
    if (s === 'error') return '错误：' + (m.detail || '未知');
    if (s === 'idle') return m.detail || '待命';
    if (s === 'connecting') return '连接中…';
    return m.detail || lastStatus;
  }

  function pickDefaultDevice() {
    if (currentDeviceId) return currentDeviceId;
    try { const s = localStorage.getItem('hqmic.device'); if (s) return s; } catch (e) { /* ignore */ }
    if (!devices.length) return null;
    let inp = devices.find(function (d) { return d.type === 'input' && d.type !== 'virtual'; });
    inp = inp || devices.find(function (d) { return d.type === 'input'; });
    return (inp || devices[0]).id;
  }

  // ===================== 探测设备 =====================
  async function fetchDevices() {
    return new Promise(function (resolve) {
      let ws;
      try { ws = new WebSocket(WS_URL); } catch (e) { return resolve(devices); }
      ws.binaryType = 'arraybuffer';
      const to = setTimeout(function () { try { ws.close(); } catch (e) {} resolve(devices); }, 3000);
      ws.onopen = function () {
        available = true;   // 连通即视为在线（https 自签证书下 /health fetch 会失败，以 WS 为准）
        ws.send(JSON.stringify({ type: 'handshake', version: VERSION }));
        ws.send(JSON.stringify({ type: 'list_devices' }));
      };
      ws.onmessage = function (ev) {
        if (typeof ev.data === 'string') {
          try {
            const m = JSON.parse(ev.data);
            if (m.type === 'devices') {
              devices = m.devices || [];
              clearTimeout(to);
              try { ws.close(); } catch (e) {}
              resolve(devices);
            }
          } catch (e) { /* ignore */ }
        }
      };
      ws.onerror = function () { clearTimeout(to); resolve(devices); };
    });
  }

  async function probe() {
    try {
      const r = await fetch(HEALTH_URL, { cache: 'no-store' });
      const j = await r.json();
      available = !!(j && j.ok);
    } catch (e) {
      available = false;
    }
    // https 页：/health 因自签证书必然 fetch 失败，直接以 WS 连通为准
    if (available || USE_TLS) {
      try { await fetchDevices(); } catch (e) { /* ignore */ }
    }
    // 房间内且插件可用 → 自动启用（满足「房间检测到插件 自动启动」）
    if (available && inSfuRoom()) { autoEnable(); }
    // 用局部刷新（只重渲染高音质区块），不要全量重建整栏——
    // probe 由巡检/轮询周期调用，全量重建会把用户打开的下拉面板（如声音控制弹窗）自动关掉。
    refreshSection();
    return available;
  }

  // ===================== 音频图（AudioWorklet → MediaStream）=====================
  // 仅创建/保活 AudioContext 与 worklet 处理器（这两个可长期复用）。
  // 注意：不在这里创建「轨道」，轨道每次采集都重建（见 buildTrack），避免复用已 ended 的旧轨道。
  async function ensureGraph() {
    if (audioCtx) {
      // 已有 AudioContext：仅保证它处于 running（自动播放策略可能曾挂起它）
      if (audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch (e) { /* ignore */ } }
      ctxState = audioCtx.state;
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx({ sampleRate: SAMPLE_RATE });
    ctxState = audioCtx.state;
    // 浏览器可能忽略请求的 sampleRate，改用系统实际值；必须用真实值驱动 ffmpeg 采集，
    // 否则两端采样率不一致 → 环形缓冲被异常速率抽空 → 「一卡一卡」+ 音高偏移
    ACTUAL_SR = audioCtx.sampleRate || SAMPLE_RATE;
    await audioCtx.audioWorklet.addModule(WORKLET_URL);
    workletNode = new AudioWorkletNode(audioCtx, 'hq-mic-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [CHANNELS]
    });
    // worklet → 主线程 回传缓冲健康度（诊断卡顿用），只注册一次
    workletNode.port.onmessage = function (e) {
      const d = e.data;
      if (d && d.type === 'stats') {
        const inc = (d.underrun || 0) - underrunTotal;
        underrunTotal = d.underrun || 0;
        if (inc > 0) console.warn('[HQMic][诊断] 2 秒内缓冲欠载 ' + inc + ' 次（avail=' + d.avail + '/' + d.size + '）— 卡顿多因于此');
        lastStats = { underrun: d.underrun || 0, avail: d.avail, size: d.size };
      }
    };
    if (!statsTimer) {
      statsTimer = setInterval(function () {
        if (workletNode && active) { try { workletNode.port.postMessage({ type: 'getStats' }); } catch (e) {} }
      }, 2000);
    }
  }

  // 重建「MediaStreamDestination + 轨道」。每次（重新）采集都新建一条轨道，
  // 因为 LiveKit 断线/重连时会把上一条发布的 MediaStreamTrack 标记为 ended；
  // 若直接复用那条 ended 的轨道重新发布，结果就是“发布了但永远静音”（readyState=ended）。
  function buildTrack() {
    if (destNode) {
      try { workletNode.disconnect(destNode); } catch (e) { /* ignore */ }
      try { destNode.disconnect(); } catch (e) { /* ignore */ }
    }
    destNode = audioCtx.createMediaStreamDestination();
    workletNode.connect(destNode);
    stream = destNode.stream;
    const t = stream.getAudioTracks()[0];
    if (t) {
      t.__hqMic = true; // 供 voice-sfu.js 识别「这是插件轨，已是真·立体声」
      try { t.label = '高音质插件'; } catch (e) { /* ignore */ }
      if (t.readyState !== 'live') {
        console.warn('[HQMic] 警告：新建轨道 readyState=' + t.readyState + '（非 live，可能无声音）');
      }
    }
    return stream;
  }

  // ===================== WS 消息 =====================
  function onCmdMessage(ev) {
    if (typeof ev.data === 'string') {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === 'status') {
        lastStatus = statusTextOf(m);
        if (m.state === 'error') console.warn('[HQMic] 插件错误：', m.detail);
        // 服务端主动停止采集（用户在调音台点了「停止采集」）：记录下来，
        // 看门狗据此不再自动重新拉起，否则会把用户刚刚停掉的采集又打开。
        // 区分「用户主动停」与「插件崩了」的关键在于这条 idle 是否由服务端发出。
        // 服务端主动停止采集（用户在调音台点了「停止采集」）：记录下来，
        // 看门狗据此不再自动重新拉起，否则会把用户刚刚停掉的采集又打开。
        // 注意必须跳过握手时的初始 idle问候（awaitingFirstPcm 仍为 true），
        // 否则连接刚建好就被误判为停止 → active=false → 看门狗失效 → 插件崩溃时无法降级。
        if (m.state === 'idle' && !awaitingFirstPcm) {
          serverStopped = true;
          active = false;
        } else if (m.state === 'capturing') {
          serverStopped = false;
          // 调音台（或别处）已开始采集：若本房间在场且尚未启用，自动接上，
          // 满足「插件里点开始采集 → 房间也自动启动插件」的双向联动。
          if (inSfuRoom() && !active) autoEnable();
        }
        refreshSection();
      } else if (m.type === 'devices') {
        devices = m.devices || [];
        refreshSection();
      }
      return;
    }
    // 二进制：s16le 交错 PCM
    let buf;
    try { buf = new Int16Array(ev.data); } catch (e) { return; }
    const frames = (buf.length / CHANNELS) | 0;
    if (frames <= 0) return;
    lastPcmAt = Date.now();   // 数据面心跳（看门狗据此判断是否断流）
    awaitingFirstPcm = false; // 数据确实流起来了，此后的 idle 才可能代表「真的停了」
    // 数据面兜底：只要 PCM 还在来，就必然处于采集中。若状态因时序问题被误置为
    // 非采集态（例如握手 idle 晚到），这里纠正回来，确保看门狗始终在线。
    if (!active) active = true;
    pcmFrames++;
    pcmBytes += buf.length * 2;
    const chans = [];
    for (let c = 0; c < CHANNELS; c++) chans.push(new Float32Array(frames));
    for (let i = 0; i < frames; i++) {
      for (let c = 0; c < CHANNELS; c++) {
        chans[c][i] = buf[i * CHANNELS + c] / 32768;
      }
    }
    if (workletNode) workletNode.port.postMessage({ type: 'pcm', channels: chans, sampleRate: ACTUAL_SR });
    // 诊断：限制刷新频率（约 2 次/秒），避免每个 PCM 帧都重建面板
    const _now = Date.now();
    if (!onCmdMessage._lastRefresh || _now - onCmdMessage._lastRefresh > 500) {
      onCmdMessage._lastRefresh = _now;
      refreshSection();
    }
  }

  // ===================== 启动 / 停止 =====================
  // 建立/复用与插件的持久 WS 控制长连接。
  // 与旧逻辑的区别：本连接不但在「采集中」时作为 PCM 通道，
  // 也会一直在线接收服务端广播（captureClient 的赋值由 'start' 消息决定，与是否连接无关），
  // 因此即便尚未启用，房间也能监听调音台发来的「开始采集」并自动接上。
  function ensureCmdWs() {
    return new Promise(function (res, rej) {
      if (cmdWs && cmdWs.readyState === 1 /* OPEN */) { res(); return; }
      // 旧连接可能处于 CONNECTING/CLOSING：先彻底关掉，避免残留半死连接继续投递数据
      if (cmdWs) { try { cmdWs.onclose = null; cmdWs.onmessage = null; cmdWs.close(); } catch (e) { /* ignore */ } }
      cmdWs = new WebSocket(WS_URL);
      cmdWs.binaryType = 'arraybuffer';
      const to = setTimeout(function () { try { cmdWs.close(); } catch (e) {} rej(new Error('连接插件服务超时')); }, 4000);
      cmdWs.onopen = function () { clearTimeout(to); res(); };
      cmdWs.onerror = function () { clearTimeout(to); rej(new Error('无法连接高音质插件服务')); };
      cmdWs.onmessage = onCmdMessage;
      awaitingFirstPcm = true;   // 本条新连接尚未收到数据，先忽略握手阶段的 idle
      cmdWs.onclose = function () {
        cmdWs = null;
        lastStatus = '插件连接已断开';
        refreshSection();
        if (active) { try { checkHealth(); } catch (e) { /* ignore */ } }
      };
    });
  }

  async function start() {
    await ensureGraph();
    if (audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch (e) { /* ignore */ } }
    ctxState = audioCtx.state;

    if (!currentDeviceId) currentDeviceId = pickDefaultDevice();
    if (!currentDeviceId) throw new Error('没有可用的音频设备');

    // 仅在「已在采集中且旧轨道仍为 live」时复用，否则重建（关键：防止复用 ended 轨道导致静音）
    const curTrack = (stream && stream.getAudioTracks) ? stream.getAudioTracks()[0] : null;
    if (!(active && curTrack && curTrack.readyState === 'live')) {
      buildTrack();
    }

    // 控制长连接（同时兼作监听连接：始终在线接收服务端状态广播，
    // 以便调音台在别处点「开始采集」时，本房间也能立即收到并自动启用插件）
    await ensureCmdWs();
    cmdWs.send(JSON.stringify({ type: 'handshake', version: VERSION }));
    cmdWs.send(JSON.stringify({ type: 'start', device: currentDeviceId, channels: CHANNELS, sampleRate: ACTUAL_SR }));

    active = true;
    serverStopped = false;
    lastPcmAt = Date.now();      // 起始心跳，避免刚连上就被判定为断流
    lastStatus = '采集中';
    startWatchdog();             // 幂等：只在第一次真正建立
    refreshSection();
    return stream;
  }

  // 房间内自动启用插件：检测可用 + 处于 SFU 房间内即自动开始采集，
  // 并通过 replaceAudioTrack 平滑切到插件轨（无重连、无重音）。
  // 同时在场时若调音台从别处点了「开始采集」，本函数也会被 onCmdMessage 触发。
  async function autoEnable() {
    if (active || !available || !inSfuRoom()) return;
    enabled = true;
    let s = null;
    try { s = await start(); }
    catch (e) {
      enabled = false;
      console.warn('[HQMic] 房间内自动启用插件失败：', e && e.message);
      refreshSection();
      return;
    }
    try {
      const t = (s && s.getAudioTracks) ? s.getAudioTracks()[0] : null;
      if (t && window.SkySfu && typeof SkySfu.replaceAudioTrack === 'function') {
        await SkySfu.replaceAudioTrack(t);
        console.log('[HQMic] 房间内自动启用并切换到高音质插件轨（无重连、无重音）');
      }
    } catch (e) { /* ignore */ }
    refreshSection();
  }

  async function stop() {
    if (cmdWs) {
      try { cmdWs.send(JSON.stringify({ type: 'stop' })); } catch (e) { /* ignore */ }
      try { cmdWs.close(); } catch (e) { /* ignore */ }
      cmdWs = null;
    }
    active = false;
    serverStopped = true;        // 本次是本地主动停止，看门狗不要再把它拉起来
    fallback = false;
    downReason = '';
    if (workletNode) {
      try { workletNode.port.postMessage({ type: 'reset' }); } catch (e) { /* ignore */ }
    }
    lastStatus = '待命';
    refreshSection();
  }

  // 强制恢复 AudioContext（发布前调用，规避自动播放策略把 context 挂起导致 worklet 出静音）
  async function resumeCtx() {
    if (audioCtx && audioCtx.state !== 'running') {
      try { await audioCtx.resume(); } catch (e) { /* ignore */ }
    }
    ctxState = audioCtx ? audioCtx.state : '无';
    return ctxState;
  }

  // ===================== 对外的开关 / 设备选择 =====================
  // 是否处于 SFU 语音房间内（用于锁定开关，防止房内反复开关触发重连→重复订阅→重音）
  function inSfuRoom() {
    try { return !!(window.SkySfu && typeof SkySfu.isActive === 'function' && SkySfu.isActive()); }
    catch (e) { return false; }
  }

  async function toggle() {
    if (!available) return;
    if (active) {
      // 已在采集中：仅在未进房时可停止。进房后高音质锁定，禁止关闭——
      // 这正是「勾掉→重勾」操作越多、重音越多的根因（每次重连都会遗留一份旧订阅）。
      if (inSfuRoom()) {
        console.warn('[HQMic] 语音房间内高音质已锁定，无法关闭（防止重复订阅产生重音）');
        refreshSection();
        return;
      }
      enabled = false;
      await stop();
    } else {
      enabled = true;
      let newStream = null;
      try { newStream = await start(); }
      catch (e) { enabled = false; console.warn('[HQMic] 启动失败：', e && e.message); refreshSection(); return; }
      // 已在房间内：用 replaceAudioTrack 平滑切换到插件轨（不重连、不重订阅），杜绝重音。
      // 进房前开启则无需在此处理，enter() 会自动采用插件轨（高音质直接生效）。
      if (inSfuRoom()) {
        try {
          const t = newStream && newStream.getAudioTracks ? newStream.getAudioTracks()[0] : null;
          if (t && window.SkySfu && typeof SkySfu.replaceAudioTrack === 'function') {
            await SkySfu.replaceAudioTrack(t);
            console.log('[HQMic] 已在房间内切换到高音质插件轨（无重连、无重音）');
          }
        } catch (e) { /* ignore */ }
      }
    }
    refreshSection();
  }

  function setDevice(id) {
    currentDeviceId = id;
    try { localStorage.setItem('hqmic.device', id); } catch (e) { /* ignore */ }
    if (active && cmdWs) {
      cmdWs.send(JSON.stringify({ type: 'stop' }));
      cmdWs.send(JSON.stringify({ type: 'start', device: id, channels: CHANNELS, sampleRate: ACTUAL_SR }));
    }
    refreshSection();
  }

  // ===================== 控制栏注入 =====================
  // 由 room.js / voice-room.js 的 renderControlsBar 在末尾调用
  function renderControls(container) {
    if (container) lastContainer = container;
    // 兼容两种宿主：room.js 的声音弹出层 #audioControlDropdown，voice-room.js 的声音抽屉 #vrAudioSheet
    let panel = null;
    if (container && container.querySelector) {
      panel = container.querySelector('#audioControlDropdown') || container.querySelector('#vrAudioSheet');
    }
    if (!panel) {
      panel = document.querySelector('#audioControlDropdown') || document.querySelector('#vrAudioSheet');
    }
    if (!panel) return;
    ensureMixerBtn();   // 调音台入口按钮（挂在麦克风静音按钮旁，仅插件可用时显示）
    // 进房后高音质锁定：开关禁用，禁止手动关闭（避免重连双订阅→重音）
    const locked = inSfuRoom() && enabled;
    let sec = panel.querySelector('#hqMicSection');
    if (!sec) {
      sec = document.createElement('div');
      sec.id = 'hqMicSection';
      sec.className = 'sound-effects-section';
      panel.appendChild(sec);
    }
    // 服务不在且未处于降级态才隐藏区块；降级时仍需展示「已回退系统麦克风」，
    // 否则插件一崩整个区块消失，用户会误以为高音质还在生效。
    if (!available && !fallback) return;
    const opts = (devices && devices.length)
      ? devices.map(function (d) {
          const icon = d.type === 'loopback' ? '🔊' : (d.type === 'virtual' ? '🎵' : '🎤');
          const sel = (d.id === (currentDeviceId || pickDefaultDevice())) ? 'selected' : '';
          return '<option value="' + d.id + '" ' + sel + '>' + icon + ' ' + d.name + '</option>';
        }).join('')
      : '<option>无可用设备</option>';
    sec.innerHTML =
      '<div class="sound-effects-title-row">' +
        '<span class="sound-effects-title">高音质插件</span>' +
        '<label class="sound-fx-toggle-row" title="' + (locked ? '语音房间内已锁定，无法关闭' : '启用本机采集旁路，绕过浏览器音质限制') + '">' +
          '<input type="checkbox" ' + (enabled ? 'checked' : '') + (locked ? ' disabled' : '') + ' onchange="window.HQMic && HQMic.toggle()">' +
          '<span>' + (locked ? '已锁定' : '启用') + '</span>' +
        '</label>' +
      '</div>' +
      '<div class="sound-device-row">' +
        '<span class="sound-device-label">采集源</span>' +
        '<select class="sound-device-select" onchange="window.HQMic && HQMic.setDevice(this.value)">' + opts + '</select>' +
      '</div>' +
      '<div class="sound-device-row" style="font-size:11px;opacity:.7">' + lastStatus +
        ' · ctx:' + ctxState + ' · ' + ACTUAL_SR + 'Hz · PCM帧:' + pcmFrames +
        (lastStats ? ' · 欠载:' + lastStats.underrun : '') +
        (locked ? ' · 房间内锁定(防重音)' : '') + '</div>';
  }

  // ===================== 调音台入口按钮（声音面板内） =====================
  // 位置：贴在「麦克风静音按钮」旁边（两种宿主各自的选择器）。
  // 只在插件可用（available）时出现；不可用时移除，不占地方。
  // 用轮询维护：room.js 的声音弹层会被 toggleMute 等逻辑整块重建，
  // 静态插入的按钮会被冲掉，这里自动补回。开销可忽略（每 2 秒一次 DOM 查询）。
  const MIXER_URL = 'http://127.0.0.1:17333/';

  function injectMixerBtnStyle() {
    if (document.getElementById('skyMixerEntryStyle')) return;
    const s = document.createElement('style');
    s.id = 'skyMixerEntryStyle';
    s.textContent =
      '.sky-mixer-entry{cursor:pointer}' +
      '.sound-control-popup .sky-mixer-entry,.vr-sheet-content .sky-mixer-entry{' +
      'background:linear-gradient(135deg,rgba(61,240,255,.18),rgba(110,120,255,.14));' +
      'border:1px solid rgba(120,200,255,.45);color:#e8f6ff}' +
      '.vr-sheet-content .sky-mixer-entry{font-size:14px}';
    document.head.appendChild(s);
  }

  function findMuteEl() {
    // room.js 动态弹层里的静音按钮；voice-room.html 抽屉里的静音列表项
    return document.querySelector('#audioControlDropdown .sound-mute-btn') ||
           document.querySelector('#vrAudioSheet #vrAudioMuteItem') || null;
  }

  function ensureMixerBtn() {
    const mute = findMuteEl();
    let btn = document.getElementById('skyMixerEntryBtn');
    if (!mute || !available) {          // 面板没打开、或插件不可用 → 不显示
      if (btn) btn.remove();
      return;
    }
    if (btn && btn.previousElementSibling === mute) return;   // 已在正确位置
    if (btn) btn.remove();                                     // 结构变了（弹层重建），重建一个
    injectMixerBtnStyle();
    const el = document.createElement(mute.tagName === 'BUTTON' ? 'button' : 'div');
    el.id = 'skyMixerEntryBtn';
    if (el.tagName === 'BUTTON') el.type = 'button';
    // 继承静音按钮的样式（列表项 / 胶囊按钮），但要剔除可能存在的「已静音」高亮态
    const cls = (mute.className || '').split(/\s+/).filter(function (c) { return c && c !== 'is-muted'; });
    el.className = cls.concat(['sky-mixer-entry']).join(' ');
    el.textContent = '🎚️ 调音台';
    el.title = '打开本机调音台（内嵌窗口）';
    el.addEventListener('click', function (ev) {
      ev.preventDefault();
      if (window.SkyMixer && window.SkyMixer.open) { window.SkyMixer.open(); return; }
      // 兜底：若当前页面没有内嵌窗口实现，直接新开标签页
      window.open(MIXER_URL, '_blank');
    });
    mute.insertAdjacentElement('afterend', el);
  }
  setInterval(ensureMixerBtn, 2000);

  // ===================== 暴露 =====================
  window.HQMic = {
    probe: probe,
    listDevices: fetchDevices,
    start: start,
    stop: stop,
    toggle: toggle,
    setDevice: setDevice,
    resume: resumeCtx,
    renderControls: renderControls,
    getStream: function () { return stream; },
    isAvailable: function () { return available; },
    isEnabled: function () { return enabled; },
    isActive: function () { return active; },
    getDevices: function () { return devices; },
    // 失联 / 恢复订阅：voice-sfu.js 据此自动切换到浏览器麦，再自动切回，
    // 全程走 replaceAudioTrack（同一连接内换轨），不重连因此不会产生重复订阅（重音）。
    onLost: function (fn) { if (typeof fn === 'function' && lostCbs.indexOf(fn) === -1) lostCbs.push(fn); },
    onRestored: function (fn) { if (typeof fn === 'function' && restoredCbs.indexOf(fn) === -1) restoredCbs.push(fn); },
    isFallback: function () { return fallback; },
    // 供 voice-sfu.js 在降级前调用，确认插件轨此刻是否真的还活着
    isStreaming: function () { return active && isDataHealthy(); },
    // 排错用快照：一次拿到看门狗判定所需的全部内部状态
    getStats: function () {
      return {
        available: available, enabled: enabled, active: active,
        fallback: fallback, serverStopped: serverStopped, recoverBusy: recoverBusy,
        pcmFrames: pcmFrames, pcmBytes: pcmBytes,
        lastPcmAt: lastPcmAt,
        pcmAgeMs: lastPcmAt ? (Date.now() - lastPcmAt) : -1,
        wsReadyState: cmdWs ? cmdWs.readyState : -1,
        ctxState: ctxState, sampleRate: ACTUAL_SR, device: currentDeviceId,
        status: lastStatus
      };
    }
  };

  // 页面加载即探测（异步；完成后触发控制栏刷新）
  probe();
  // 房内持续轮询探测：插件服务若晚于进房才启动，也能被检测到并自动启用
  setInterval(function () { try { if (inSfuRoom() && !available) probe(); } catch (e) {} }, 5000);

  // 订阅 SFU 连接状态：进房立即把开关切成「已锁定」禁用态、离房自动解锁，
  // 避免用户进房后还能点到开关（尽管 toggle() 内有守卫，UI 也应同步反映）
  (function watchSfuState() {
    try {
      if (window.SkySfu && typeof SkySfu.onState === 'function') {
        SkySfu.onState(function () {
          refreshSection();
          // 进入 SFU 房间且插件可用 → 自动启用并采集（满足双向联动的房间侧）
          if (available && inSfuRoom()) autoEnable();
        });
      }
    } catch (e) { /* ignore */ }
  })();
})();
