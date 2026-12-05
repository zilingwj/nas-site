/*
 * hq-mic-worklet.js —— AudioWorklet 处理器（由 hq-mic.js 通过 audioWorklet.addModule 加载）
 *
 * 职责：接收主线程从本机 Node 插件收到的 s16le→Float32 分通道 PCM，写入环形缓冲，
 *       在 process() 中按 128 样本/帧 持续输出，欠载时补静音。
 * 注意：本文件运行在 AudioWorkletGlobalScope，不能使用 window / document，只能 registerProcessor。
 */
(function () {
  'use strict';

  const RING_SECONDS = 4;        // 环形缓冲最大时长（秒），用于平滑网络/主线程抖动
  const DEFAULT_SR = 48000;

  class HQMicProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.rings = null;         // 每个声道的 Float32Array 环形缓冲
      this.ri = 0;              // 读指针
      this.wi = 0;              // 写指针
      this.avail = 0;           // 当前可用样本数（每声道）
      this.size = RING_SECONDS * DEFAULT_SR; // 初始化默认尺寸，收到第一帧后会按真实采样率调整
      this.sampleRate = DEFAULT_SR;
      this.underrun = 0;

      this.port.onmessage = (e) => {
        const d = e.data;
        if (!d) return;
        if (d.type === 'pcm' && d.channels && d.channels.length > 0) {
          this._write(d.channels, d.sampleRate || DEFAULT_SR);
        } else if (d.type === 'reset') {
          this.avail = 0; this.ri = 0; this.wi = 0;
        } else if (d.type === 'getStats') {
          // 主线程定期轮询缓冲健康度（诊断卡顿用）
          try { this.port.postMessage({ type: 'stats', underrun: this.underrun, avail: this.avail, size: this.size, sampleRate: this.sampleRate }); } catch (e2) {}
        }
      };
    }

    _ensure(chCount, sampleRate) {
      if (sampleRate && sampleRate !== this.sampleRate) {
        this.sampleRate = sampleRate;
        this.size = RING_SECONDS * sampleRate;
      }
      if (!this.rings || this.rings.length !== chCount) {
        this.rings = [];
        for (let c = 0; c < chCount; c++) this.rings.push(new Float32Array(this.size));
        this.ri = 0; this.wi = 0; this.avail = 0;
      }
    }

    _write(channels, sampleRate) {
      this._ensure(channels.length, sampleRate);
      const chCount = this.rings.length;
      const frames = channels[0].length;
      for (let f = 0; f < frames; f++) {
        for (let c = 0; c < chCount; c++) {
          const src = channels[c] ? channels[c][f] : 0;
          this.rings[c][this.wi] = src;
        }
        this.wi = (this.wi + 1) % this.size;
        this.avail++;
        if (this.avail > this.size) {
          // 缓冲溢出：丢弃最旧样本（防止延迟无限累积）
          this.avail = this.size;
          this.ri = (this.ri + 1) % this.size;
        }
      }
    }

    process(_inputs, outputs) {
      const out = outputs[0];
      if (!out || out.length === 0) return true;
      const frameLen = out[0].length;
      const outCh = out.length;
      const chCount = this.rings ? this.rings.length : 0;

      // 按「样本帧」为单位读环形缓冲：先在同一读指针 ri 处取出所有声道，
      // 再统一推进 ri 并递减 avail。
      // 注意：绝不能在「声道循环」内各自推进 ri / 递减 avail，否则读指针会比
      // 写指针快一倍（写侧每个样本帧只推进一次，读侧每个声道推进一次），
      // 缓冲会被瞬间抽空并永久保持 0，导致输出静音。
      let frameUnderrun = false;
      for (let i = 0; i < frameLen; i++) {
        if (chCount > 0 && this.avail > 0) {
          for (let c = 0; c < outCh; c++) {
            // 真实声道不足时复用第 0 路（如单声道源播放到立体声轨道）
            const ring = this.rings[Math.min(c, chCount - 1)];
            out[c][i] = ring ? ring[this.ri] : 0;
          }
          this.ri = (this.ri + 1) % this.size;
          this.avail--;
        } else {
          for (let c = 0; c < outCh; c++) out[c][i] = 0; // 欠载补静音
          frameUnderrun = true;
        }
      }
      // 整帧都处于欠载才计入一次（避免每样本计数），用于诊断「一卡一卡」是否由缓冲枯竭导致
      if (frameUnderrun) this.underrun++;
      return true; // 保持节点存活
    }
  }

  registerProcessor('hq-mic-processor', HQMicProcessor);
})();
