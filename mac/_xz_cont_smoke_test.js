// 持续对话（ESP32 风格 · 服务端驱动）专项冒烟测试（Node mock 浏览器环境）
// 验证：①默认开启时不点击第二下也能 done→自动重开下一轮（麦克风常开）
//       ②新一轮被标记为持续对话自动开麦（contArmed=true, recording=true）
//       ③abort / 退出持续对话后不再自动重开
//       ④空回复自动退出持续对话（避免无人说话无限开麦）
//       ⑤AI 开始回复（delta）后锁麦防回声（recording 变 false，WS 仍开供下行）
// 复用 _xz_smoke_test.js 的 mock 骨架（不含 VAD，VAD 已废弃）。
const fs = require('fs');
const path = require('path');
const smoke = fs.readFileSync(path.join(__dirname, '_xz_smoke_test.js'), 'utf8');
const cut = smoke.indexOf('// ================= 测试辅助 =================');
if (cut < 0) throw new Error('没找到 _xz_smoke_test.js 的 mock 段');
eval(smoke.slice(0, cut) + '\nglobal.__mock = { wsInstances, createdProcs };');
const XZ = global.XiaoZhiVoice;
const { wsInstances, createdProcs } = global.__mock;

const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function check(name, cond, extra) {
    if (cond) { pass++; console.log('  \u2713', name); }
    else { fail++; console.log('  \u2717', name, extra === undefined ? '' : '\u2192', extra); }
}
function pump(samples) {
    const p = createdProcs[createdProcs.length - 1];
    if (!p || !p.onaudioprocess) throw new Error('没有可用的 ScriptProcessor');
    p.onaudioprocess({ inputBuffer: { getChannelData: () => samples } });
}
function noise(n, amp) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * amp;
    return a;
}
function mkInstance() {
    const ev = { states: [], errs: [], stts: [], texts: [], cont: [] };
    const xz = XZ.create({
        onState: s => ev.states.push(s),
        onStatus: () => {},
        onStt: t => ev.stts.push(t),
        onText: (t, f) => { if (f) ev.texts.push(t); },
        onSpeaking: () => {},
        onError: m => ev.errs.push(m),
        onLevel: () => {},
        onContinuous: v => ev.cont.push(v)
    });
    return { xz, ev };
}

(async () => {
    // 缩短看门狗与收尾窗口，便于测试
    XZ.WD_HANDSHAKE_MS = 3000;
    XZ.WD_CAPTURE_MS = 3000;
    XZ.WD_STT_MS = 600;
    XZ.WD_REPLY_MS = 1500;
    XZ.TTS_TAIL_MS = 40;       // 收尾窗口
    XZ.CONT_GAP_MS = 20;       // 两轮间隔
    XZ.CONT_IDLE_MS = 200000;  // 测试中不要被空闲看门狗误踢
    XZ.MIC_IDLE_RELEASE_MS = 3600000;
    XZ.WARM_AUTH = false;      // 关掉页面加载预热，避免异步干扰
    XZ.WARM_CONN = false;      // 关掉常驻预热连接，每轮走冷建更直观
    XZ.CONTINUOUS = true;      // 全局默认开启持续对话

    console.log('\n[C0] 全局默认 CONTINUOUS=true');
    check('XZ.CONTINUOUS === true', XZ.CONTINUOUS === true);

    console.log('\n[C1] 开启后 done → 自动重开下一轮（麦克风常开，无需二次点击）');
    {
        const { xz, ev } = mkInstance();
        xz.toggle();                       // 首次点击 = 进入持续对话并开麦
        await sleep(40);
        const ws1 = wsInstances[wsInstances.length - 1];
        ws1.open();
        await sleep(10);
        pump(noise(4096, 0.2));
        await sleep(10);
        ws1.recv({ type: 'stt', text: '你好小智' });
        ws1.recv({ type: 'delta', content: '你好' });
        const stMid = xz.debugState();
        ws1.recv({ type: 'done', fullText: '你好呀' });
        await sleep(120);                  // 等收尾窗口 + 自动重开
        // mock：浏览器会异步触发 onopen，这里手动打开重启出来的 WS
        const ws2 = wsInstances[wsInstances.length - 1];
        if (ws2 && ws2.readyState !== 1) ws2.open();
        await sleep(20);
        const st = xz.debugState();
        check('AI 回复时已锁麦（recording=false 防回声）', stMid.recording === false, JSON.stringify(stMid));
        check('done 后自动新建了 WS（持续 = 客户端重开一轮）', wsInstances.length >= 2, wsInstances.length);
        check('新一轮被标记为持续对话自动开麦（contArmed）', st.contArmed === true, JSON.stringify({ contArmed: st.contArmed, recording: st.recording }));
        check('新一轮确实在录音', st.recording === true);
        check('onContinuous 回调触发过 true', ev.cont.indexOf(true) >= 0);
        xz.abort();
        await sleep(20);
    }

    console.log('\n[C2] abort 后不再自动重开');
    {
        const { xz } = mkInstance();
        xz.toggle();
        await sleep(40);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(10);
        pump(noise(4096, 0.2));
        await sleep(10);
        ws.recv({ type: 'stt', text: '在吗' });
        ws.recv({ type: 'done', fullText: '在的' });
        await sleep(80);
        const before = wsInstances.length;
        xz.abort();
        await sleep(80);
        check('abort 后 isContinuous()=false', xz.isContinuous() === false);
        check('abort 后没有再自动开新 WS', wsInstances.length === before, wsInstances.length - before);
    }

    console.log('\n[C3] 空回复自动退出持续对话（避免无人说话无限开麦）');
    {
        const { xz, ev } = mkInstance();
        xz.toggle();
        await sleep(40);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(10);
        // 静音帧无 stt，直接 done 空文本
        ws.recv({ type: 'done', fullText: '' });
        await sleep(80);
        check('空回复后 isContinuous()=false', xz.isContinuous() === false);
        check('空回复触发 onContinuous(false)', ev.cont[ev.cont.length - 1] === false);
    }

    console.log('\n[C4] 默认 CONTINUOUS=false 时行为不变（仍点两次）');
    {
        XZ.CONTINUOUS = false;
        const { xz } = mkInstance();
        check('库层可动态切回 false', XZ.CONTINUOUS === false);
        xz.toggle();
        await sleep(40);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(10);
        pump(noise(4096, 0.2));
        await sleep(10);
        const before = wsInstances.length;
        ws.recv({ type: 'stt', text: '你好' });
        ws.recv({ type: 'done', fullText: '你好' });
        await sleep(120);
        check('done 之后没有自动开下一轮（与改动前一致）', wsInstances.length === before, wsInstances.length - before);
        XZ.CONTINUOUS = true; // 复原
    }

    console.log('\n[C5] 持续对话中再按一次 toggle = 干净结束（不双开、不残留）');
    {
        const { xz, ev } = mkInstance();
        xz.toggle();                       // 开始
        await sleep(40);
        const ws1 = wsInstances[wsInstances.length - 1];
        ws1.open();
        await sleep(10);
        pump(noise(4096, 0.2));
        await sleep(10);
        ws1.recv({ type: 'stt', text: '在吗' });
        ws1.recv({ type: 'done', fullText: '在的' });
        await sleep(120);                  // 等自动重开第二轮
        const before = wsInstances.length;
        check('第二轮已在持续对话中（continuous=true）', xz.isContinuous() === true);
        xz.toggle();                      // 再按一次 = 结束
        await sleep(40);
        check('再次 toggle 后 isContinuous()=false', xz.isContinuous() === false);
        check('再次 toggle 触发 onContinuous(false)', ev.cont[ev.cont.length - 1] === false);
        check('结束后没有再开新 WS（不双开）', wsInstances.length === before, wsInstances.length - before);
        check('结束后已复位（active=false）', xz.debugState().active === false);
    }

    console.log('\n[C6] 尾巴重叠重连期（active=true，旧 dead gap 已消除）再按 = 干净结束，不双开');
    {
        const { xz } = mkInstance();
        xz.toggle();
        await sleep(40);
        const ws1 = wsInstances[wsInstances.length - 1];
        ws1.open();
        await sleep(10);
        pump(noise(4096, 0.2));
        await sleep(10);
        const wsBefore = wsInstances.length;
        ws1.recv({ type: 'stt', text: '你好' });
        ws1.recv({ type: 'done', fullText: '你好' });
        await sleep(30);                  // 收尾窗口内：新逻辑已并行重连（active=true）
        const stGap = xz.debugState();
        check('重叠重连期 continuous=true 且 active=true（旧 dead gap 已消除）', stGap.continuous === true && stGap.active === true, JSON.stringify(stGap));
        xz.toggle();                      // 此刻再按 = 应结束而非再开一个
        await sleep(150);                 // 等原定自动重开/尾巴结束时刻过去
        check('再按后 isContinuous()=false', xz.isContinuous() === false);
        check('再按后无残留聆听轮（active=false）', xz.debugState().active === false, JSON.stringify(xz.debugState()));
        // 若重叠重连的 WS 已建，它应被中止（不会真的开出一个聆听轮）
        if (wsInstances.length > wsBefore) {
            const ws2 = wsInstances[wsInstances.length - 1];
            check('重叠重连的 WS 已被中止', ws2.readyState === 3, 'readyState=' + ws2.readyState);
        }
    }

    console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
    process.exit(fail ? 1 : 0);
})();
