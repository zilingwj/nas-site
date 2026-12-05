// ==================== 语音特效模块 ====================
// 使用 Web Audio API 对麦克风音频进行实时处理
// 支持：正常（直通）+ 基于真实冲激响应（IR）的卷积混响音效
// IR 文件位于 IMreverbs/ 目录（Voxengo Impulse Modeler 生成，授权免费使用）

// IR 混响文件目录：根据脚本自身位置推导，兼容 /sky/ 与相对路径两种引用方式
const IR_REVERB_BASE_URL = (() => {
  try {
    const src = (document.currentScript && document.currentScript.src) || '';
    const m = src.match(/^(.*\/)js\/voice-effects\.js/);
    if (m) return m[1] + 'IMreverbs/';
  } catch (e) {}
  return '/sky/IMreverbs/';
})();

// IR 混响音效定义（IMreverbs/ 目录，Voxengo 授权免费使用）：冲激响应文件 + 中文名
const IR_REVERB_EFFECTS = [
  { file: 'Large Long Echo Hall.wav',      name: '长回声大厅' },
  { file: 'Large Wide Echo Hall.wav',      name: '宽回声大厅' },
 ];

// 文件名 -> 效果 id 尾段：小写、非字母数字转连字符
function _irSlug(filename) {
  return filename.replace(/\.wav$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// 效果 id（'reverb:xxx'）-> 冲激响应文件名
const IR_REVERB_FILES = {};
IR_REVERB_EFFECTS.forEach(e => { IR_REVERB_FILES['reverb:' + _irSlug(e.file)] = e.file; });

class VoiceEffects {
  constructor() {
    this.audioContext = null;
    this.sourceNode = null;
    this.destinationNode = null;
    this.currentEffect = 'normal';
    this.isEnabled = false;
    this.processedStream = null;
    this.originalStream = null;  // 原始麦克风流（未处理）
    this.originalTrack = null;   // 原始麦克风轨道（真实设备轨道，供音质采集约束使用）
    this.irCache = {};           // 已解码的 IR 缓冲
    this._effectToken = 0;       // 切换特效时的竞态保护

    // 持久化音频图节点
    this.dryGain = null;         // 干声增益
    this.wetGain = null;         // 混响湿声增益
    this.convolver = null;       // 卷积混响
    this.monitorGain = null;     // 本地监听增益

    // 可调参数（弹窗音量条 / 监听开关）
    this.dryLevel = 0.75;        // 干声音量 0~1
    this.wetLevel = 0.5;         // 混响音量 0~1
    this.monitorEnabled = false; // 本地监听开关
    this.lastReverbId = null;    // 最近一次使用的混响效果（供一键开关混响恢复）
  }

  /**
   * 处理原始 MediaStream，返回处理后的 MediaStream
   * @param {MediaStream} originalStream - getUserMedia 获取的原始流
   * @returns {MediaStream} 处理后的流
   */
  async processStream(originalStream) {
    if (!originalStream) return null;

    try {
      // 创建 AudioContext
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

      // 记录原始流（后续热替换输入源时需要停掉旧轨）
      this.originalStream = originalStream;
      // 记录原始麦克风轨道：调用方会把 localStream 里的轨道换成合成轨道（destinationNode.stream），
      // 关联后 originalStream 里也只剩合成轨道，所以必须在这里先把真实设备轨道留一份引用。
      // 后台「语音音质」的采集处理与立体声检测需要用这条真实轨道（合成轨道不支持 applyConstraints）。
      this.originalTrack = originalStream.getAudioTracks()[0] || null;

      // 从原始流创建源节点
      this.sourceNode = this.audioContext.createMediaStreamSource(originalStream);

      // 创建目标节点（输出为 MediaStream）
      this.destinationNode = this.audioContext.createMediaStreamDestination();

      // 构建持久化音频图
      this._buildGraph();

      // 默认：正常（无混响）
      this.applyEffect('normal');

      // 获取处理后的流
      this.processedStream = this.destinationNode.stream;

      // 保留原始视频轨道（如果有）
      originalStream.getVideoTracks().forEach(track => {
        this.processedStream.addTrack(track);
      });

      this.isEnabled = true;
      return this.processedStream;
    } catch (error) {
      console.error('[VoiceEffects] 初始化失败:', error);
      return originalStream; // 失败时返回原始流
    }
  }

  /**
   * 构建持久化音频图：
   *   干声：source → dryGain → 输出流
   *   湿声：source → convolver → wetGain → 输出流
   *   监听：dryGain/wetGain → monitorGain → 本地扬声器（增益后取信号，随音量条联动）
   */
  _buildGraph() {
    const ctx = this.audioContext;

    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.convolver = ctx.createConvolver();
    this.monitorGain = ctx.createGain();

    this.dryGain.gain.value = this.dryLevel;
    this.wetGain.gain.value = this.wetLevel;
    this.monitorGain.gain.value = this.monitorEnabled ? 1 : 0;

    // 干声通路
    this.sourceNode.connect(this.dryGain);
    this.dryGain.connect(this.destinationNode);

    // 湿声通路（正常模式 convolver.buffer 为空，输出静音）
    this.sourceNode.connect(this.convolver);
    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.destinationNode);

    // 本地监听通路（独立于发送流）
    this.dryGain.connect(this.monitorGain);
    this.wetGain.connect(this.monitorGain);
    this.monitorGain.connect(ctx.destination);
  }

  /**
   * 应用特效：仅切换卷积器的冲激响应，音频图不重建
   * @param {string} effect - 效果名称，IR 混响为 'reverb:xxx' 形式
   */
  async applyEffect(effect) {
    if (!this.sourceNode || !this.destinationNode) return;

    const token = ++this._effectToken;
    this.currentEffect = effect;

    // 记录最近一次使用的混响效果（供一键开关混响恢复）
    if (IR_REVERB_FILES[effect]) this.lastReverbId = effect;

    // 正常或未知效果：卸载 IR（卷积器无 buffer 时输出静音）
    if (!IR_REVERB_FILES[effect]) {
      try { this.convolver.buffer = null; } catch (e) {}
      return;
    }

    // IR 卷积混响：首次使用需异步加载并解码 IR 文件
    try {
      const irBuffer = await this._loadImpulseResponse(IR_REVERB_FILES[effect]);
      // 加载期间用户切换了其它特效，丢弃本次结果
      if (token !== this._effectToken || !this.convolver) return;
      this.convolver.buffer = irBuffer;
    } catch (error) {
      console.error('[VoiceEffects] 加载 IR 失败:', effect, error);
      if (token === this._effectToken && this.convolver) {
        try { this.convolver.buffer = null; } catch (e) {} // 兜底为正常
      }
    }
  }

  /**
   * 按需加载并解码 IR 文件（带缓存）
   * @param {string} filename - IMreverbs 目录下的文件名
   * @returns {Promise<AudioBuffer>}
   */
  async _loadImpulseResponse(filename) {
    if (this.irCache[filename]) return this.irCache[filename];
    const response = await fetch(IR_REVERB_BASE_URL + encodeURIComponent(filename));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
    this.irCache[filename] = audioBuffer;
    return audioBuffer;
  }

  /**
   * 设置干声音量（0~1），实时作用于发送流与监听
   */
  setDryVolume(v) {
    this.dryLevel = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.dryGain) this.dryGain.gain.value = this.dryLevel;
  }

  /**
   * 设置混响音量（0~1），实时作用于发送流与监听
   */
  setWetVolume(v) {
    this.wetLevel = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.wetGain) this.wetGain.gain.value = this.wetLevel;
  }

  /**
   * 开关本地监听（听到自己的干声+混响，建议戴耳机避免回授）
   */
  setMonitor(on) {
    this.monitorEnabled = !!on;
    if (this.monitorGain) this.monitorGain.gain.value = this.monitorEnabled ? 1 : 0;
  }

  /**
   * 热替换输入源：用新的 MediaStream 重建 sourceNode，保持原音频图其余部分不变。
   * 用于"检测到设备支持立体声、但当前轨因 AEC 强制降混为单声道"时，
   * 重新 getUserMedia 拿到真立体声轨后把输入源换过来。
   * @param {MediaStream} newStream - 新的原始麦克风流（已关 AEC、channelCount=2）
   */
  swapSource(newStream, opts) {
    if (!newStream || !this.audioContext || !this.destinationNode) return false;
    try {
      const newTrack = newStream.getAudioTracks()[0];
      if (!newTrack) return false;
      // stopOldTrack 默认 true（普通立体声重采：停掉旧设备轨）；
      // 高音质插件接管时传 false：浏览器原生麦轨仍挂在 localStream、其 onended 重采逻辑
      // 不应被触发，故只把旧源从音频图中断开、不主动 stop 旧轨。
      const stopOldTrack = !(opts && opts.stopOldTrack === false);

      // 断开旧 sourceNode
      if (this.sourceNode) {
        try { this.sourceNode.disconnect(); } catch (e) {}
      }
      // 停掉旧轨道（旧流里的合成轨不能停——它是 WebAudio 产出的——停的是原始设备轨）。
      // 仅 stopOldTrack=true 时执行（见上）。
      if (stopOldTrack && this.originalTrack) {
        try { this.originalTrack.stop(); } catch (e) {}
      }

      this.originalStream = newStream;
      this.originalTrack = newTrack;

      // 重建 sourceNode 并连回已有音频图
      this.sourceNode = this.audioContext.createMediaStreamSource(newStream);
      this.sourceNode.connect(this.dryGain);
      this.sourceNode.connect(this.convolver);

      return true;
    } catch (e) {
      console.error('[VoiceEffects] 热替换输入源失败:', e);
      return false;
    }
  }

  /**
   * 获取当前特效
   */
  getCurrentEffect() {
    return this.currentEffect;
  }

  /**
   * 销毁并释放资源
   */
  destroy() {
    // 停掉原始麦克风轨
    if (this.originalStream) {
      this.originalStream.getAudioTracks().forEach(t => {
        t.onended = null;
        try { t.stop(); } catch (e) {}
      });
    }
    this.originalStream = null;
    this.originalTrack = null;

    [this.sourceNode, this.dryGain, this.wetGain, this.convolver, this.monitorGain].forEach(n => {
      if (n) try { n.disconnect(); } catch (e) {}
    });
    this.sourceNode = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.monitorGain = null;

    if (this.audioContext) {
      try { this.audioContext.close(); } catch(e) {}
    }
    this.audioContext = null;
    this.isEnabled = false;
  }
}

// 全局实例
const voiceEffects = new VoiceEffects();
window.voiceEffects = voiceEffects;

// 特效列表（下拉菜单使用；icon 置空以兼容旧的渲染代码）
const VOICE_EFFECTS_LIST = [
  { id: 'normal', name: '正常（无混响）', icon: '' },
  ...IR_REVERB_EFFECTS.map(e => ({ id: 'reverb:' + _irSlug(e.file), name: e.name, icon: '' })),
];
window.VOICE_EFFECTS_LIST = VOICE_EFFECTS_LIST;

