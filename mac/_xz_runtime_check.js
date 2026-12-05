'use strict';
// 最小浏览器环境 stub：用 Proxy 兜底未知 API，让 xiaozhi-voice.js 能加载到 create/toggle 并暴露真实运行时错误。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 万能 stub：属性访问返回自身（既当函数也当对象），调用返回自身。
function makeUniversal() {
  const f = function () { return f; };
  return new Proxy(f, {
    get(t, k) {
      if (k === 'then') return undefined; // 避免被当作 thenable
      if (k === Symbol.toPrimitive) return function () { return ''; };
      return makeUniversalProp();
    },
    apply() { return makeUniversalProp(); },
    construct() { return makeUniversalProp(); }
  });
}
function makeUniversalProp() {
  const f = function () { return f; };
  return new Proxy(f, {
    get(t, k) {
      if (k === 'then') return undefined;
      if (k === 'catch') return function () { return makeUniversalProp(); };
      if (k === 'state') return 'running';
      if (k === 'currentTime') return 0;
      if (k === 'sampleRate') return 16000;
      if (k === 'destination') return makeUniversalProp();
      if (k === 'readyState') return 1;
      if (k === 'length') return 0;
      return makeUniversalProp();
    },
    set() { return true; },
    apply() { return makeUniversalProp(); },
    construct() { return makeUniversalProp(); }
  });
}

// 可控 WebSocket stub
let lastWs = null;
class FakeWebSocket {
  constructor(url) { this.url = url; this.readyState = 0; this.binaryType = ''; lastWs = this; }
  close() { this.readyState = 3; if (this.onclose) this.onclose(); }
  send() {}
  open() { this.readyState = 1; if (this.onopen) this.onopen(); }
  message(data) { if (this.onmessage) this.onmessage({ data }); }
}

// 受控 AudioContext
class FakeAudioContext {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 16000; this.destination = makeUniversalProp(); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createMediaStreamSource() { return makeUniversalProp(); }
  createScriptProcessor() { return makeUniversalProp(); }
  createGain() { return makeUniversalProp(); }
  createBufferSource() { return makeUniversalProp(); }
  createBuffer() { return makeUniversalProp(); }
  createAudioWorkletProcessor() { return makeUniversalProp(); }
}

const fakeStream = {
  getTracks() { return [{ stop() {} }]; },
  getAudioTracks() { return [{ stop() {} }]; }
};

const sandbox = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  Promise, Date, Math, JSON, URL,
  WebSocket: FakeWebSocket,
  AudioContext: FakeAudioContext,
  webkitAudioContext: FakeAudioContext,
  location: { host: 'zilingwj.github.io', origin: 'https://zilingwj.github.io', href: 'https://zilingwj.github.io/' },
  localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} },
  navigator: { mediaDevices: { getUserMedia: () => Promise.resolve(fakeStream) } },
  fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 'FAKE_TOKEN', sessionId: 's1', sessionToken: 't1' }) }),
  XMLHttpRequest: function(){ return makeUniversalProp(); },
  document: {
    addEventListener() {},
    getElementById() { return null; },
    visibilityState: 'visible',
    createElement() { return makeUniversalProp(); },
    hidden: false
  },
  window: null,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
// 兜底未知全局
const ctx = vm.createContext(sandbox);

const file = path.resolve(__dirname, 'xiaozhi-voice.js');
const code = fs.readFileSync(file, 'utf8');

try {
  vm.runInContext(code, ctx, { filename: 'xiaozhi-voice.js' });
  console.log('[1] 文件加载成功，XiaoZhiVoice 类型：', typeof sandbox.XiaoZhiVoice, '| create：', typeof (sandbox.XiaoZhiVoice && sandbox.XiaoZhiVoice.create));
} catch (e) {
  console.error('[1] 文件加载阶段抛错：', e && e.stack || e);
  process.exit(0);
}

let xz;
try {
  xz = sandbox.XiaoZhiVoice.create({
    onState: () => {}, onStatus: (t)=>console.log('  onStatus:', t),
    onStt: (t)=>console.log('  onStt:', t), onText: ()=>{},
    onSpeaking: ()=>{}, onError: (m)=>console.log('  onError:', m),
    onLevel: ()=>{}, onContinuous: (v)=>console.log('  onContinuous:', v)
  });
  console.log('[2] create() 成功，返回对象方法：', ['toggle','start','stop','abort','setContinuous','isContinuous','debugState'].map(k=>k+':'+typeof xz[k]).join(' '));
} catch (e) {
  console.error('[2] create() 抛错（这会导致 pet.js 全部监听未绑定 → 没反应）：\n', e && e.stack || e);
  process.exit(0);
}

// 触发 toggle（模拟按空格/点按钮），看是否抛错
try {
  console.log('[3] 调用 xz.toggle() ...');
  xz.toggle();
  console.log('[3] toggle() 调用未同步抛错（异步路径见下方日志）');
} catch (e) {
  console.error('[3] toggle() 同步抛错：\n', e && e.stack || e);
}

// 给异步路径一点时间（mic.start / auth / ws.onopen）
setTimeout(() => {
  try {
    const st = xz.debugState();
    console.log('[4] debugState：', JSON.stringify(st));
    if (lastWs) { console.log('[5] 触发 ws.onopen() ...'); lastWs.open(); }
    setTimeout(() => {
      console.log('[6] 最终 debugState：', JSON.stringify(xz.debugState()));
      process.exit(0);
    }, 200);
  } catch (e) {
    console.error('[4] debugState/onopen 抛错：', e && e.stack || e);
    process.exit(0);
  }
}, 300);
