// 验证"连续对话中麦克风不被 45s 闲置定时器误销毁"修复：
//   MIC_IDLE_RELEASE_MS 调小到 150ms，开始后持续泵音频超过 150ms，
//   若修复生效（handleChunk 周期性 keepAlive），mic 应存活、二进制帧持续增长；
//   若未修复，idle 定时器到点 destroy()，帧在 ~150ms 后停止增长。
// 通过 globalThis 记录 WS 实例，规避测试闭包作用域问题。
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'xiaozhi-voice.js'), 'utf8');
global.__WS = [];
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.document = { cookie: '', addEventListener: () => {}, hidden: false };
Object.defineProperty(global, 'navigator', { value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } }, configurable: true, writable: true });
Object.defineProperty(global, 'location', { value: { protocol: 'https:', host: 'pet.example.com', origin: 'https://pet.example.com' }, configurable: true, writable: true });
global.window = global;
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.fetch = async (u) => u.includes('/auth/guest') ? { status: 200, json: async () => ({ success: true, token: 't' }) } : u.includes('/ai/sessions') ? { status: 200, json: async () => ({ success: true, session: { id: 1 } }) } : { status: 404, json: async () => ({}) };
const createdProcs = [];
class MockAudioCtx { constructor() { this.state = 'running'; this.sampleRate = 24000; this.destination = {}; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } createMediaStreamSource() { return { connect() {}, disconnect() {} }; } createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; } createScriptProcessor() { const p = { onaudioprocess: null, connect() {}, disconnect() {} }; createdProcs.push(p); return p; } createOscillator() { return { type: '', frequency: { value: 0 }, connect() {}, disconnect() {}, start() {}, stop() {} }; } createBuffer() { return { getChannelData: () => new Float32Array(960), length: 960, duration: 0.04 }; } createBufferSource() { return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }; } get currentTime() { return 0; } }
global.AudioContext = MockAudioCtx;
class SmartWS { constructor(u) { this.url = u; this.readyState = 0; this.sent = []; global.__WS.push(this); } send(d) { this.sent.push(d); /* 本测试服务端不回任何事件，保持 recording=true，专门验证"持续泵帧下 45s 闲置定时器不会误杀麦克风" */ } close() { this.readyState = 3; if (this.onclose) this.onclose({}); } open() { this.readyState = 1; if (this.onopen) this.onopen(); } recv(o) { if (this.readyState !== 1) return; if (this.onmessage) this.onmessage({ data: JSON.stringify(o) }); } bins() { return this.sent.filter(d => typeof d !== 'string').length; } }
SmartWS.OPEN = 1; global.WebSocket = SmartWS;
eval(src);
const XZ = global.XiaoZhiVoice;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function pump(n, amp) { const p = createdProcs[createdProcs.length - 1]; if (!p || !p.onaudioprocess) return; const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (amp || 0.2); p.onaudioprocess({ inputBuffer: { getChannelData: () => a } }); }

(async () => {
    XZ.WD_HANDSHAKE_MS = 3000; XZ.WD_CAPTURE_MS = 3000; XZ.WD_STT_MS = 600; XZ.WD_STT_MS_FIRST = 600; XZ.WD_REPLY_MS = 1500;
    XZ.TTS_TAIL_MS = 30; XZ.CONT_GAP_MS = 10; XZ.CONT_IDLE_MS = 200000; XZ.WARM_AUTH = false; XZ.WARM_MIC = false; XZ.WARM_CONN = false;
    XZ.CONTINUOUS = true; XZ.CONT_RESTART_TIMEOUT_MS = 3000;
    XZ.MIC_IDLE_RELEASE_MS = 150;   // 故意调小，复刻"长对话被 45s 定时器误杀"

    const xz = XZ.create({ onState() {}, onStatus() {}, onStt() {}, onText() {}, onSpeaking() {}, onError(m) { console.log('  错误气泡:', m); }, onLevel() {}, onContinuous() {} });
    xz.toggle();
    await sleep(80);
    const ws = global.__WS[global.__WS.length - 1];
    if (!ws) { console.log('  ✗ WebSocket 未创建'); process.exit(1); }
    ws.open();
    await sleep(20);
    pump(4096, 0.2);

    // 持续泵音频 > 150ms（超过闲置定时器），观察二进制帧是否持续增长（未被 destroy 掐断）
    let prev = -1, stalledAt = -1;
    for (let i = 0; i < 14; i++) {
        pump(4096, 0.2);
        await sleep(30);
        const b = ws.bins();
        if (i % 2 === 0 || b <= prev) console.log('    迭代# ' + i + '  二进制帧数=' + b + '  active=' + (xz.debugState().active) + '  recording=' + (xz.debugState().recording));
        if (prev !== -1 && b <= prev) { if (stalledAt < 0) stalledAt = i; }
        prev = b;
    }
    const finalBins = ws.bins();
    console.log('  持续泵帧后二进制帧总数：', finalBins, '（stalledAt 帧序号：', stalledAt, '，即第几轮泵帧后停止增长；-1 表示一直增长）');
    if (stalledAt < 0 && finalBins > 5) { console.log('  ✓ 修复生效：长对话中麦克风未被闲置定时器销毁，音频持续上行'); process.exit(0); }
    else { console.log('  ✗ 修复失败：麦克风在对话中被销毁，帧在第', stalledAt, '次泵帧后停止增长'); process.exit(1); }
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
