// 端到端"智能服务端"模拟：复刻真实小智后端行为——
//   收到 cmd:start → 自动回 stt/delta/audio/done → done 后【服务端主动关闭连接】
// 用以定位"第一轮好使、第二轮起没反应"的连续对话卡死点。
// 用法：node _xz_roundtrip_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'xiaozhi-voice.js'), 'utf8');

// ================= 浏览器环境 mock（精简） =================
const store = {};
global.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
};
global.document = { cookie: '', addEventListener: () => {}, hidden: false };
Object.defineProperty(global, 'navigator', {
    value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
    configurable: true, writable: true
});
Object.defineProperty(global, 'location', {
    value: { protocol: 'https:', host: 'pet.example.com', origin: 'https://pet.example.com' },
    configurable: true, writable: true
});
global.window = global;
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.fetch = async (url) => {
    if (url.includes('/auth/guest')) return { status: 200, json: async () => ({ success: true, token: 'test-token' }) };
    if (url.includes('/ai/sessions')) return { status: 200, json: async () => ({ success: true, session: { id: 123 } }) };
    return { status: 404, json: async () => ({}) };
};

const createdProcs = [];
class MockAudioCtx {
    constructor() { this.state = 'running'; this.sampleRate = 24000; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createScriptProcessor() { const p = { onaudioprocess: null, connect() {}, disconnect() {} }; createdProcs.push(p); return p; }
    createOscillator() { const o = { type: '', frequency: { value: 0 }, connect() {}, disconnect() {}, start() {}, stop() {} }; return o; }
    createBuffer() { return { getChannelData: () => new Float32Array(960), length: 960, duration: 0.04 }; }
    createBufferSource() { return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }; }
    get currentTime() { return 0; }
}
global.AudioContext = MockAudioCtx;

// ===== 智能服务端 MockWS：收到 cmd:start 后自动走完一轮并主动关连接 =====
const wsInstances = [];
let __roundOf = new WeakMap();   // ws -> 第几轮（用于日志）
let __binsByWs = new WeakMap();
class SmartWS {
    constructor(url) {
        this.url = url; this.readyState = 0; this.sent = []; this.round = 0; this._recvBuf = [];
        wsInstances.push(this);
    }
    send(data) {
        this.sent.push(data);
        if (typeof data === 'string' && data.includes('"start"')) {
            this.round++;
            const r = this.round;
            console.log('    [服务端] 第 ' + r + ' 轮收到 cmd:start，开始模拟回答…');
            const self = this;
            setTimeout(() => self.recv({ type: 'stt', text: '第' + r + '轮提问' }), 60);
            setTimeout(() => self.recv({ type: 'delta', content: '好的，' }), 120);
            setTimeout(() => self.recv({ type: 'audio', data: 'AAAA' }), 140);
            setTimeout(() => { self.recv({ type: 'done', fullText: '第' + r + '轮回答完毕' }); }, 200);
            // 模拟真实服务端：done 之后主动关闭连接
            setTimeout(() => { console.log('    [服务端] 第 ' + r + ' 轮 done 后主动关闭连接'); self.close(); }, 240);
        }
    }
    close() { this.readyState = 3; if (this.onclose) this.onclose({}); }
    open() { this.readyState = 1; if (this.onopen) this.onopen(); }
    recv(obj) {
        if (this.readyState !== 1) return;
        if (this.onmessage) this.onmessage({ data: JSON.stringify(obj) });
    }
    cmds() { return this.sent.filter(d => typeof d === 'string').map(d => { try { return JSON.parse(d).cmd; } catch (e) { return '?'; } }); }
    bins() { return this.sent.filter(d => typeof d !== 'string').length; }
}
SmartWS.OPEN = 1;
global.WebSocket = SmartWS;

eval(src);
const XZ = global.XiaoZhiVoice;

const sleep = ms => new Promise(r => setTimeout(r, ms));
function pump(n, amp) {
    const p = createdProcs[createdProcs.length - 1];
    if (!p || !p.onaudioprocess) return;
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (amp || 0.2);
    p.onaudioprocess({ inputBuffer: { getChannelData: () => a } });
}

(async () => {
    // 贴近生产配置
    XZ.WD_HANDSHAKE_MS = 3000;
    XZ.WD_CAPTURE_MS = 3000;
    XZ.WD_STT_MS = 600;
    XZ.WD_STT_MS_FIRST = 600;
    XZ.WD_REPLY_MS = 1500;
    XZ.TTS_TAIL_MS = 40;
    XZ.CONT_GAP_MS = 20;
    XZ.CONT_IDLE_MS = 200000;     // 测试期间不要被空闲看门狗误踢
    XZ.WARM_AUTH = false;
    XZ.WARM_MIC = false;
    XZ.WARM_CONN = false;          // 先排除热连接干扰，纯看状态机
    XZ.CONTINUOUS = true;
    XZ.CONT_RESTART_TIMEOUT_MS = 3000;

    const ev = { states: [], stts: [], texts: [], errs: [], cont: [], contLog: [] };
    const xz = XZ.create({
        onState: s => { ev.states.push(s); console.log('  · 状态 →', s); },
        onStatus: m => console.log('  · 状态提示 →', m),
        onStt: t => { ev.stts.push(t); console.log('  · stt →', t); },
        onText: (t, f) => { if (f) { ev.texts.push(t); console.log('  · 最终文本 →', t); } },
        onSpeaking: () => {},
        onError: m => { ev.errs.push(m); console.log('  ✗ 错误气泡 →', m); },
        onLevel: () => {},
        onContinuous: v => { ev.cont.push(v); ev.contLog.push('C=' + v); console.log('  · 持续对话开关 →', v); }
    });

    console.log('\n===== 第 1 轮：toggle 开启 =====');
    xz.toggle();
    await sleep(60);
    let ws = wsInstances[wsInstances.length - 1];
    ws.open();
    // 持续灌帧（模拟用户一直说话/环境音）
    for (let i = 0; i < 10; i++) { pump(4096, 0.2); await sleep(30); }
    console.log('  第1轮 WS cmd 列表：', JSON.stringify(ws.cmds()), ' 二进制帧数：', ws.bins());
    await sleep(400);  // 等 stt/delta/done/服务端关连接 + 自动重开

    console.log('\n===== 检查自动重开（第 2 轮） =====');
    const ws2 = wsInstances[wsInstances.length - 1];
    if (ws2 !== ws) {
        console.log('  检测到新 WS（重开触发）');
        ws2.open();
        for (let i = 0; i < 10; i++) { pump(4096, 0.2); await sleep(30); }
        console.log('  第2轮 WS cmd 列表：', JSON.stringify(ws2.cmds()), ' 二进制帧数：', ws2.bins());
    } else {
        console.log('  ⚠️ 没有新 WS 被创建 —— 自动重开【未触发】！');
    }
    await sleep(500);

    console.log('\n===== 检查第 3 轮 =====');
    const ws3 = wsInstances[wsInstances.length - 1];
    if (ws3 !== ws2) {
        console.log('  检测到第 3 轮新 WS');
        ws3.open();
        for (let i = 0; i < 10; i++) { pump(4096, 0.2); await sleep(30); }
        console.log('  第3轮 WS cmd 列表：', JSON.stringify(ws3.cmds()), ' 二进制帧数：', ws3.bins());
    } else {
        console.log('  ⚠️ 第 3 轮 WS 仍未新建');
    }
    await sleep(400);

    console.log('\n===== 汇总 =====');
    console.log('总 WS 数（应 >=3 才算每轮都重开成功）：', wsInstances.length);
    console.log('stt 收到次数（应 >=2 才说明多轮都识别到）：', ev.stts.length, JSON.stringify(ev.stts));
    console.log('最终文本数（应 >=2）：', ev.texts.length, JSON.stringify(ev.texts));
    console.log('错误气泡：', JSON.stringify(ev.errs));
    console.log('持续对话开关轨迹：', JSON.stringify(ev.contLog));
    console.log('最终 debugState：', JSON.stringify(xz.debugState()));
    xz.abort();
    process.exit(0);
})().catch(e => { console.error('测试异常：', e); process.exit(1); });
