// xiaozhi-voice.js ESP32 对齐修复冒烟测试（Node mock 浏览器环境）
// 验证：①冷启动帧缓冲+补发 ②cmd:start 双就绪 ③dither ④尾帧补发
//       ⑤8s 无 stt 快速失败 ⑥stt 到达清看门狗 ⑦长录音期间无看门狗误杀 ⑧采集约束
//       ⑨全程静音轮也发 cmd:stop（对齐 chat.html：无本地"太短/太小声"拦截）
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'xiaozhi-voice.js'), 'utf8');

// ================= 浏览器环境 mock =================
const store = {};
global.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
};
global.document = { cookie: '', addEventListener: () => {}, hidden: false };
const __fetchLog = [];  // 记录所有 fetch URL：验证预热后首轮不再发起鉴权请求
let __gumCount = 0;     // getUserMedia 调用次数：验证预热与首轮不重复申请麦克风
// Node 22 原生 navigator/location 为只读全局，必须 defineProperty 覆盖
Object.defineProperty(global, 'navigator', {
    value: { mediaDevices: { getUserMedia: async (c) => { global.__lastGum = c; __gumCount++; return { getTracks: () => [{ stop() {} }] }; } } },
    configurable: true, writable: true
});
Object.defineProperty(global, 'location', {
    value: { protocol: 'https:', host: 'pet.example.com', origin: 'https://pet.example.com' },
    configurable: true, writable: true
});
global.window = global;
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.fetch = async (url) => {
    __fetchLog.push(String(url));
    if (url.includes('/auth/guest')) return { status: 200, json: async () => ({ success: true, token: 'test-token' }) };
    if (url.includes('/ai/sessions')) return { status: 200, json: async () => ({ success: true, session: { id: 123 } }) };
    return { status: 404, json: async () => ({}) };
};

const createdProcs = [];
const createdOscs = [];   // 提示音（OscillatorNode）记录：验证 beep 时机/次数/参数
const __evtLog = [];      // 全局时序日志：ws:<cmd> 与 beep 的交错顺序
class MockAudioCtx {
    constructor() { this.state = 'running'; this.sampleRate = 48000; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createScriptProcessor() {
        const p = { onaudioprocess: null, connect() {}, disconnect() {} };
        createdProcs.push(p); return p;
    }
    createOscillator() {
        __evtLog.push('beep');
        const o = {
            type: '', frequency: { value: 0 },
            started: null, stopped: null, onended: null,
            connect() {}, disconnect() {},
            start(t) { this.started = t; }, stop(t) { this.stopped = t; }
        };
        createdOscs.push(o); return o;
    }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len), length: len, duration: len / 24000 }; }
    createBufferSource() { return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }; }
    get currentTime() { return 0; }
}
global.AudioContext = MockAudioCtx;

const wsInstances = [];
class MockWS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; wsInstances.push(this); }
    send(data) {
        this.sent.push(data);
        if (typeof data === 'string') { try { __evtLog.push('ws:' + (JSON.parse(data).cmd || '?')); } catch (e) { __evtLog.push('ws:?'); } }
    }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; if (this.onopen) this.onopen(); }
    recv(obj) { if (this.onmessage) this.onmessage({ data: JSON.stringify(obj) }); }
    cmds() { return this.sent.filter(d => typeof d === 'string').map(d => { try { return JSON.parse(d).cmd; } catch (e) { return '?'; } }); }
    bins() { return this.sent.filter(d => typeof d !== 'string'); }
}
MockWS.OPEN = 1; // 模块内用 WebSocket.OPEN 判断就绪，必须提供
global.WebSocket = MockWS;

eval(src);
const XZ = global.XiaoZhiVoice;

// ================= 测试辅助 =================
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function check(name, cond, extra) {
    if (cond) { pass++; console.log('  ✓', name); }
    else { fail++; console.log('  ✗', name, extra === undefined ? '' : '→', extra); }
}
function pump(samples) {
    const p = createdProcs[createdProcs.length - 1];
    if (!p || !p.onaudioprocess) throw new Error('没有可用的 ScriptProcessor（采集未启动？）');
    p.onaudioprocess({ inputBuffer: { getChannelData: () => samples } });
}
function noise(n, amp) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * amp;
    return a;
}
function mkInstance() {
    const ev = { states: [], errs: [], stts: [], texts: [] };
    const xz = XZ.create({
        onState: s => ev.states.push(s),
        onStatus: () => {},
        onStt: t => ev.stts.push(t),
        onText: (t, f) => { if (f) ev.texts.push(t); },
        onSpeaking: () => {},
        onError: m => ev.errs.push(m),
        onLevel: () => {}
    });
    return { xz, ev };
}

(async () => {
    // 缩短看门狗便于测试（开跑前统一调小）
    XZ.WD_HANDSHAKE_MS = 3000;
    XZ.WD_CAPTURE_MS = 3000;
    XZ.WD_STT_MS = 600;
    XZ.WD_STT_MS_FIRST = 600;  // 首轮放宽值，测试里一并调小（既有"8s 快速失败"用例按短超时验证）
    XZ.WD_REPLY_MS = 1500;
    XZ.MIC_IDLE_RELEASE_MS = 3600000;
    XZ.WARM_AUTH = false;   // 既有场景不预热，保持改动前行为（场景 O 单独开启验证）
    XZ.WARM_MIC = false;

    // ============ 场景 A：冷启动缓冲 + 双就绪（帧先于 WS 到达） ============
    console.log('\n[A] 冷启动帧缓冲 + cmd:start 双就绪（麦克风先于 WS 采到帧）');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60); // 等 mic.start + token + session + new WebSocket
        const ws = wsInstances[wsInstances.length - 1];
        check('WS 已创建', !!ws);
        check('WS 尚未 open（模拟建连窗口）', ws.readyState === 0, ws.readyState);
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2)); pump(noise(4096, 0.2));
        await sleep(20);
        check('WS 未就绪时不丢帧：无二进制直接发出', ws.bins().length === 0, ws.bins().length);
        check('WS 未就绪时未发 cmd:start', ws.cmds().length === 0, ws.cmds());
        ws.open(); // 建连完成
        await sleep(20);
        check('open 后冷启动帧按序补发', ws.bins().length >= 10, ws.bins().length);
        check('首帧已到 → open 后即发 cmd:start', ws.cmds().includes('start'), ws.cmds());
        const startIdx = ws.sent.findIndex(d => typeof d === 'string' && d.includes('"start"'));
        check('补发顺序：二进制帧全部先于 cmd:start', startIdx > 0 && ws.sent.slice(0, startIdx).every(d => typeof d !== 'string'), 'startIdx=' + startIdx);
        // 收尾
        ws.recv({ type: 'stt', text: '你好' });
        await sleep(20);
        check('stt 到达回调', ev.stts.includes('你好'), ev.stts);
        ws.recv({ type: 'done', fullText: '你好呀' });
        await sleep(20);
        check('done 回调最终文本', ev.texts.includes('你好呀'), ev.texts);
        check('done 后状态回 idle', ev.states[ev.states.length - 1] === 'idle', ev.states);
        xz.abort();
    }

    // ============ 场景 B：WS 先就绪、首帧后到 → cmd:start 等首帧 ============
    console.log('\n[B] WS 先 open 但麦克风未泵出首帧 → cmd:start 等待');
    {
        const { xz } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open(); // 先建连，不泵帧
        await sleep(30);
        check('无首帧时不发 cmd:start', !ws.cmds().includes('start'), ws.cmds());
        check('无首帧时无二进制帧', ws.bins().length === 0, ws.bins().length);
        pump(noise(4096, 0.2)); // 首帧到达
        await sleep(20);
        check('首帧到达后补发 cmd:start', ws.cmds().includes('start'), ws.cmds());
        check('首帧二进制已发出', ws.bins().length >= 1, ws.bins().length);
        ws.recv({ type: 'done', fullText: 'ok' });
        await sleep(20);
        xz.abort();
    }

    // ============ 场景 C：dither 抖动注入 ============
    console.log('\n[C] 静音帧 ±1 LSB dither 注入');
    {
        XZ.XZ_DITHER = true;
        const { xz } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(new Float32Array(4096)); // 全零输入
        await sleep(20);
        const bins = ws.bins();
        check('全零输入仍有帧上行', bins.length >= 1, bins.length);
        let ditherCount = 0, total = 0;
        for (const b of bins) {
            const v = new Int16Array(b); // sent 帧即 ArrayBuffer 本体
            for (let i = 0; i < v.length; i++) { total++; if (v[i] === 1 || v[i] === -1) ditherCount++; }
        }
        check('零样本中出现 ±1 抖动', ditherCount > 0, 'dither=' + ditherCount + '/' + total);
        check('抖动稀疏（占比 < 20%）', ditherCount / total < 0.2, (ditherCount / total).toFixed(3));
        ws.recv({ type: 'done', fullText: 'ok' });
        await sleep(20);
        xz.abort();
    }

    // ============ 场景 D：尾帧补发 + 8s 无 stt 快速失败 ============
    console.log('\n[D] 尾帧补发 + 8s 无 stt 看门狗');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2)); // 攒几帧保时长
        await sleep(10);
        const binsBefore = ws.bins().length;
        pump(noise(100, 0.2)); // 100 样本 → 重采样后约 50 样本 < 480，形成残余
        await sleep(10);
        const framesBeforeStop = ws.bins().length;
        xz.stop(); // doStop
        await sleep(30);
        const binsAfter = ws.bins();
        check('停止后补发残余尾帧（短二进制帧）', binsAfter.length > framesBeforeStop, framesBeforeStop + '→' + binsAfter.length);
        const tailBin = binsAfter[binsAfter.length - 1];
        check('尾帧为残余样本（< 960 字节）', tailBin && tailBin.byteLength < 960, tailBin && tailBin.byteLength);
        check('cmd:stop 已发', ws.cmds().includes('stop'), ws.cmds());
        check('尾帧补发先于 cmd:stop', ws.sent.indexOf(tailBin) < ws.sent.findIndex(d => typeof d === 'string' && d.includes('"stop"')), 'order');
        check('状态进入 thinking', ev.states.includes('thinking'), ev.states);
        await sleep(900); // 超过 WD_STT_MS=600
        check('8s（测试 600ms）无 stt → 快速失败提示', ev.errs.some(m => m.includes('没有识别到语音')), ev.errs);
        check('失败后状态回 idle（按钮可再点）', ev.states[ev.states.length - 1] === 'idle', ev.states);
        xz.abort();
    }

    // ============ 场景 E：stt 到达清看门狗，done 正常收尾 ============
    console.log('\n[E] stt 到达取消无识别看门狗');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2));
        await sleep(10);
        xz.stop();
        await sleep(30);
        ws.recv({ type: 'stt', text: '今天天气怎么样' });
        await sleep(900); // 超过 WD_STT_MS，但 stt 已到不应触发
        check('stt 后无"没有识别到语音"误报', !ev.errs.some(m => m.includes('没有识别到语音')), ev.errs);
        ws.recv({ type: 'delta', content: '今天' });
        ws.recv({ type: 'done', fullText: '今天晴' });
        await sleep(30);
        check('done 正常回调', ev.texts.includes('今天晴'), ev.texts);
        check('无错误', ev.errs.length === 0, ev.errs);
        xz.abort();
    }

    // ============ 场景 F：长录音期间无看门狗误杀 ============
    console.log('\n[F] 长录音期间（无下行消息）不误杀');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(noise(4096, 0.2));
        await sleep(20);
        ws.recv({ type: 'status', bound: true }); // 服务端 cmd:start 后即回 status（清握手看门狗）
        // 模拟持续说话 1.2s（> WD_STT_MS=600ms），期间服务端无任何下行（正常：stt 只在 stop 后到）
        for (let i = 0; i < 30; i++) { pump(noise(4096, 0.2)); await sleep(40); }
        check('录音中无看门狗误触发', ev.errs.length === 0, ev.errs);
        check('仍处于 recording', ev.states[ev.states.length - 1] === 'recording', ev.states);
        check('看门狗标签为空（录音期无定时器）', xz.debugState().wd === '', xz.debugState().wd);
        xz.abort();
    }

    // ============ 场景 G：采集约束对齐网页场景（2026-10-24 对齐 chat.html）============
    console.log('\n[G] getUserMedia 约束（开 AEC / 关 NS,AGC + 单声道）');
    {
        const c = global.__lastGum;
        check('echoCancellation=true', c && c.audio.echoCancellation === true, JSON.stringify(c));
        check('noiseSuppression=false', c && c.audio.noiseSuppression === false);
        check('autoGainControl=false', c && c.audio.autoGainControl === false);
        check('channelCount=1', c && c.audio.channelCount === 1);
    }

    // ============ 场景 H：done 空回复给明确提示 ============
    console.log('\n[H] done 空回复提示');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2));
        await sleep(10);
        xz.stop();
        await sleep(20);
        ws.recv({ type: 'stt', text: '嗯' });
        ws.recv({ type: 'done', fullText: '' });
        await sleep(30);
        check('空回复 → 兜底文案（配置了 EMPTY_REPLY_FALLBACK）',
            ev.texts.some(t => t && t.includes('再说')), ev.texts);
        check('空兜底时无报错（onText 而非 onError）', ev.errs.length === 0, ev.errs);
        check('空回复不产生空气泡文本', !ev.texts.some(t => !t || !t.trim()), ev.texts);
        xz.abort();
    }

    // ============ 场景 H2：关闭兜底后空回复恢复报错（旧行为） ============
    console.log('\n[H2] 关闭兜底（EMPTY_REPLY_FALLBACK=[]）时空回复恢复报错');
    {
        const { xz, ev } = mkInstance();
        XZ.EMPTY_REPLY_FALLBACK = [];
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2));
        await sleep(10);
        xz.stop();
        await sleep(20);
        ws.recv({ type: 'stt', text: '嗯' });
        ws.recv({ type: 'done', fullText: '' });
        await sleep(30);
        check('无兜底配置 → 明确失败提示', ev.errs.some(m => m.includes('没有回复')), ev.errs);
        check('无兜底配置 → 不显示任何文本', ev.texts.length === 0, ev.texts);
        xz.abort();
    }

    // ============ 场景 I：全程静音轮也发 cmd:stop（对齐 chat.html） ============
    // 复现用户反馈：无麦克风时桌宠"直接听不到声音"——根因是 doStop 本地拦截直接 abort，
    // cmd:stop 发不出去，服务端没机会走"抖动噪声→幻觉词→小智回复"的正常流程。
    // chat.html 无此拦截；本场景验证桌宠与其对齐。
    console.log('\n[I] 全程静音（无麦克风）轮不再被本地拦截');
    {
        const { xz, ev } = mkInstance();
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        // 模拟无麦克风/被系统静音：全程全零输入（服务端靠 dither 噪声完成 ASR）
        for (let i = 0; i < 5; i++) { pump(new Float32Array(4096)); await sleep(20); }
        xz.stop(); // doStop
        await sleep(30);
        check('全程静音也发 cmd:stop（不被本地拦截）', ws.cmds().includes('stop'), ws.cmds());
        check('静音轮无"说得太短/没听到声音"本地报错', !ev.errs.some(m => m.includes('说得太短') || m.includes('没听到声音')), ev.errs);
        check('状态进入 thinking（等待服务端回复）', ev.states.includes('thinking'), ev.states);
        // 服务端对抖动噪声吐幻觉短词 → stt → done，完整走通（即 chat.html 的正常表现）
        ws.recv({ type: 'stt', text: '嗯' });
        await sleep(20);
        check('静音轮也能收到 stt（幻觉词正常流程）', ev.stts.includes('嗯'), ev.stts);
        ws.recv({ type: 'done', fullText: '你想说什么呀' });
        await sleep(30);
        check('done 正常回调（小智有回复）', ev.texts.includes('你想说什么呀'), ev.texts);
        check('无错误', ev.errs.length === 0, ev.errs);
        xz.abort();
    }

    // ============ 场景 N：采集开始/结束提示音（beep）============
    // 需求：点"说话"后用户往往立刻开口，但此刻可能还在建连/等首帧，前半句会丢。
    // 方案：cmd:start 真正发出的那一刻（WS 与麦克风双就绪）播放一声短"嘀"；
    //       第二次点击结束采集（cmd:stop 发出）时播放一声较低的"咚"。
    console.log('\n[N] 采集开始/结束提示音：cmd:start 响"嘀"、cmd:stop 响"咚"');
    {
        const { xz, ev } = mkInstance();
        createdOscs.length = 0; __evtLog.length = 0;
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        check('建连窗口内不响（采集还没开始）', createdOscs.length === 0, createdOscs.length);
        pump(noise(4096, 0.2));
        await sleep(20);
        check('首帧到但 WS 未就绪：仍不响（cmd:start 未发）', createdOscs.length === 0, createdOscs.length);
        ws.open(); // 双就绪 → 发 cmd:start
        await sleep(20);
        check('cmd:start 与开始提示音同帧发生', ws.cmds().includes('start') && createdOscs.length === 1, { cmds: ws.cmds(), oscs: createdOscs.length });
        check('开始提示音紧随 cmd:start 之后（时序）',
            __evtLog.indexOf('ws:start') >= 0 && __evtLog.indexOf('beep') === __evtLog.indexOf('ws:start') + 1, __evtLog);
        const beep1 = createdOscs[0];
        check('开始提示音参数（正弦 880Hz，有起止时长）',
            !!beep1 && beep1.type === 'sine' && beep1.frequency.value === 880 && beep1.stopped > beep1.started, beep1);
        pump(noise(4096, 0.2)); pump(noise(4096, 0.2)); // 继续灌帧
        await sleep(20);
        check('同一轮开始提示音只响一次（后续帧不重复）', createdOscs.length === 1, createdOscs.length);

        // 第二次点击：结束采集 → cmd:stop + 结束提示音"咚"
        xz.stop(); // doStop
        await sleep(20);
        check('cmd:stop 已发送', ws.cmds().includes('stop'), ws.cmds());
        check('结束提示音响一次（累计 2 次）', createdOscs.length === 2, createdOscs.length);
        const firstBeepIdx = __evtLog.indexOf('beep');
        const secondBeepIdx = __evtLog.indexOf('beep', firstBeepIdx + 1);
        check('结束提示音紧随 cmd:stop 之后（时序）',
            __evtLog.indexOf('ws:stop') >= 0 && secondBeepIdx === __evtLog.indexOf('ws:stop') + 1, __evtLog);
        const beep2 = createdOscs[1];
        check('结束提示音参数（正弦 660Hz，低于开始音可区分）',
            !!beep2 && beep2.type === 'sine' && beep2.frequency.value === 660 && beep2.frequency.value < beep1.frequency.value, beep2);
        check('结束提示音不短于开始提示音', !!beep2 && (beep2.stopped - beep2.started) >= (beep1.stopped - beep1.started),
            { stop: beep2 && beep2.stopped - beep2.started, start: beep1 && beep1.stopped - beep1.started });

        // 服务端随后走正常流程
        ws.recv({ type: 'stt', text: '你好' }); await sleep(20);
        ws.recv({ type: 'done', fullText: '你好呀' }); await sleep(30);
        check('本轮正常完成（提示音不影响主流程）', ev.texts.includes('你好呀'), ev.texts);
        check('状态回到 idle', ev.states[ev.states.length - 1] === 'idle', ev.states);

        // 第二轮：开始提示音重新响一次
        xz.start();
        await sleep(60);
        const ws2 = wsInstances[wsInstances.length - 1];
        pump(noise(4096, 0.2));
        await sleep(20);
        ws2.open();
        await sleep(20);
        check('新一轮开始提示音重新响（累计 3 次）', createdOscs.length === 3, createdOscs.length);
        ws2.recv({ type: 'stt', text: '在吗' }); await sleep(20);
        ws2.recv({ type: 'done', fullText: '在呢' }); await sleep(30);

        // 两个开关独立：只关开始音，结束音仍响
        XZ.BEEP_ON_START = false;
        createdOscs.length = 0;
        xz.start();
        await sleep(60);
        const ws3 = wsInstances[wsInstances.length - 1];
        pump(noise(4096, 0.2));
        await sleep(20);
        ws3.open();
        await sleep(20);
        check('BEEP_ON_START=false 时开始音不响', createdOscs.length === 0, createdOscs.length);
        xz.stop();
        await sleep(20);
        check('BEEP_ON_START=false 时结束音仍响（开关独立）', createdOscs.length === 1, createdOscs.length);
        XZ.BEEP_ON_START = true;
        ws3.recv({ type: 'stt', text: '嗯' }); await sleep(20);
        ws3.recv({ type: 'done', fullText: '好' }); await sleep(30);

        // 只关结束音
        XZ.BEEP_ON_STOP = false;
        createdOscs.length = 0;
        xz.start();
        await sleep(60);
        const ws3b = wsInstances[wsInstances.length - 1];
        pump(noise(4096, 0.2));
        await sleep(20);
        ws3b.open();
        await sleep(20);
        check('BEEP_ON_STOP=false 时开始音仍响', createdOscs.length === 1, createdOscs.length);
        xz.stop();
        await sleep(20);
        check('BEEP_ON_STOP=false 时结束音不响', createdOscs.length === 1, createdOscs.length);
        XZ.BEEP_ON_STOP = true;
        ws3b.recv({ type: 'stt', text: '啊' }); await sleep(20);
        ws3b.recv({ type: 'done', fullText: '好' }); await sleep(30);

        // setAutoVoice(false)：整机静音，两声都不响（与 chat.html 行为一致）
        xz.setAutoVoice(false);
        createdOscs.length = 0;
        xz.start();
        await sleep(60);
        const ws4 = wsInstances[wsInstances.length - 1];
        pump(noise(4096, 0.2));
        await sleep(20);
        ws4.open();
        await sleep(20);
        xz.stop();
        await sleep(20);
        check('setAutoVoice(false) 静音时两声都不响', createdOscs.length === 0, createdOscs.length);
        xz.setAutoVoice(true);
        xz.abort();
    }

    // ============ 场景 O：首次启动预热（修复"第一次对话卡住一会"）============
    // 首轮慢的几段：① 麦克风授权弹窗/设备枚举 ② 新建 AudioContext ③ 编译 Worklet
    // ④ 游客登录+建会话两次网络往返。预热把 ④ 提前到页面加载、①②③ 提前到首次交互。
    console.log('\n[O] 首次启动预热：加载备好鉴权，首次交互备好麦克风');
    {
        // 模拟全新浏览器档案：清掉历史场景留下的 token/会话缓存与计数器，
        // 否则新实例启动时从 localStorage 读到旧 token，预热就不再发请求（测不到）
        delete store['xzGuestToken']; delete store['xzGuestSession'];
        __fetchLog.length = 0; __gumCount = 0;
        XZ.WARM_AUTH = true; XZ.WARM_MIC = true;
        const { xz } = mkInstance();
        await sleep(50);
        check('加载后未点击：不申请麦克风（等首次交互，尊重隐私）', __gumCount === 0, __gumCount);
        check('加载后未点击：鉴权预热有延迟，尚未发起', __fetchLog.length === 0, __fetchLog.length);
        await sleep(700); // 等过 WARM_AUTH_DELAY_MS(600)
        check('鉴权预热自动发起：游客登录恰好 1 次', __fetchLog.filter(u => u.includes('/auth/guest')).length === 1, __fetchLog);
        check('鉴权预热自动发起：建会话恰好 1 次', __fetchLog.filter(u => u.includes('/ai/sessions')).length === 1, __fetchLog);
        check('游客 token 已写入 localStorage（刷新/重登不再登录）', !!store['xzGuestToken'], Object.keys(store));
        check('会话 id 已写入 localStorage', !!store['xzGuestSession'], Object.keys(store));

        // 手动触发麦克风预热（等价于用户的首次交互；mock 的 addEventListener 是空操作）
        xz.warmup();
        await sleep(60);
        check('预热申请麦克风恰好 1 次', __gumCount === 1, __gumCount);
        check('麦克风预热不额外发起鉴权请求（复用已有 token）', __fetchLog.length === 2, __fetchLog.length);
        __fetchLog.length = 0; __gumCount = 0;

        // 正式第一轮：鉴权/麦克风全热，不再发起任何鉴权请求、不重复申请麦克风
        xz.start();
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        pump(noise(4096, 0.2));
        await sleep(20);
        ws.open();
        await sleep(20);
        check('首轮零鉴权请求（token/会话已热）', __fetchLog.length === 0, __fetchLog);
        check('首轮不重复申请麦克风（acquire 在途复用）', __gumCount === 0, __gumCount);
        check('cmd:start 正常发出（主链路无损）', ws.cmds().includes('start'), ws.cmds());
        ws.recv({ type: 'stt', text: '你好' }); await sleep(20);
        ws.recv({ type: 'done', fullText: '你好呀' }); await sleep(30);

        // 预热幂等：再调一次不会重复申请麦克风
        __gumCount = 0;
        xz.warmup();
        await sleep(60);
        check('预热幂等：重复调用不重复申请麦克风', __gumCount === 0, __gumCount);

        XZ.WARM_AUTH = false; XZ.WARM_MIC = false;
    }

    // ============ 场景 P：连接预热常驻 + 首轮复用 ============
    // 修复"打开网页后第一次点麦克风才建连 → 长时间停在'小智连接中'，像卡住"。
    // 旧实现预热连接"连上保持 800ms 就关闭"，首轮仍要重新冷握手，等于没预热。
    console.log('\n[P] 连接预热常驻：打开页面自动连好，首次点击直接复用');
    {
        // 先关掉开关再建实例：让前面各场景遗留的预热定时器（1200ms）全部空转掉，
        // 否则它们会在本场景里插入无关的 WebSocket，干扰"是否复用"的计数。
        XZ.WARM_AUTH = true; XZ.WARM_CONN = false;
        const { xz, ev } = mkInstance();
        await sleep(1500);
        const base = wsInstances.length;
        XZ.WARM_CONN = true; XZ.WARM_CONN_KEEP = true;
        xz.warmup();                       // 等价于页面加载后自动发起的连接预热
        await sleep(100);
        const warm = wsInstances[wsInstances.length - 1];
        check('打开页面即自动建立预热连接', wsInstances.length === base + 1 && !!warm, wsInstances.length - base);
        warm.open();                       // 模拟建连完成
        await sleep(900);                  // 超过旧实现的 HOLD_MS(800)
        check('预热连接不再被关闭（常驻，首轮才有得复用）', warm.readyState === 1, warm.readyState);

        const before = wsInstances.length;
        xz.start();
        await sleep(80);
        check('首轮复用预热连接（未新建 WebSocket）', wsInstances.length === before, wsInstances.length - before);
        const ci = ev.states.indexOf('connecting');
        check('复用后无需等待握手即进入录音态', ci >= 0 && ev.states[ci + 1] === 'recording', ev.states);
        pump(noise(4096, 0.2));
        await sleep(20);
        check('复用连接上正常发出 cmd:start', warm.cmds().includes('start'), warm.cmds());
        warm.recv({ type: 'stt', text: '你好' }); await sleep(20);
        warm.recv({ type: 'done', fullText: '你好呀' }); await sleep(60);
        check('复用链路完整收尾回 idle', ev.states[ev.states.length - 1] === 'idle', ev.states);
        await sleep(XZ.TTS_TAIL_MS + 400);
        check('本轮结束后回补常驻热连接（下一轮同样免握手）', wsInstances.length > before, wsInstances.length);
        XZ.WARM_AUTH = false; XZ.WARM_CONN = false;
    }

    console.log('\n========== 结果：' + pass + ' 通过 / ' + fail + ' 失败 ==========');
    process.exit(fail ? 1 : 0);
})().catch(e => { console.error('测试执行异常：', e); process.exit(1); });
