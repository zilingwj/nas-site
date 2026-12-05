// 连续对话专项冒烟测试（Node mock 浏览器环境）
// 复用 _xz_smoke_test.js 的 mock 骨架（不重复维护一套 mock），验证 2026-10-24 新增的连续对话：
//   ① 默认关闭时不自动开下一轮（不改变任何既有行为）
//   ② 开启后 done → 自动重开新一轮（协议上仍是新建 WS，因为服务端 done 后主动断连）
//   ③ VAD：检测到"说完"（停顿）自动提交 cmd:stop
//   ④ VAD：自动开麦后一直没人说话 → 自动退出连续对话（防空转死循环）
//   ⑤ abort / Esc 取消后不再自动开下一轮
//   ⑥ 用户手动按下的轮次不被 VAD 收尾（仍是松开提交）
const fs = require('fs');
const path = require('path');

const smoke = fs.readFileSync(path.join(__dirname, '_xz_smoke_test.js'), 'utf8');
const cut = smoke.indexOf('// ================= 测试辅助 =================');
if (cut < 0) throw new Error('没找到 _xz_smoke_test.js 的 mock 段，骨架可能已改动');
// 复用 mock 前缀，并把 mock 内部句柄暴露出来供用例使用
eval(smoke.slice(0, cut) + '\nglobal.__mock = { wsInstances, createdProcs, MockWS };');
const XZ = global.XiaoZhiVoice;
const { wsInstances, createdProcs } = global.__mock;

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
    const ev = { states: [], errs: [], stts: [], texts: [], status: [], cont: [] };
    const xz = XZ.create({
        onState: s => ev.states.push(s),
        onStatus: t => ev.status.push(t),
        onStt: t => ev.stts.push(t),
        onText: (t, f) => { if (f) ev.texts.push(t); },
        onSpeaking: () => {},
        onError: m => ev.errs.push(m),
        onLevel: () => {},
        onContinuous: v => ev.cont.push(v)
    });
    return { xz, ev };
}
// 走完一整轮：start → 建连 → 采集 → stop → stt → done
async function oneRound(xz, wsIdxRef) {
    xz.start();
    await sleep(60);
    const ws = wsInstances[wsInstances.length - 1];
    ws.open();
    await sleep(20);
    pump(noise(4096, 0.2));
    await sleep(20);
    xz.stop();
    await sleep(20);
    ws.recv({ type: 'stt', text: '你好' });
    ws.recv({ type: 'done', fullText: '你好呀' });
    await sleep(20);
    return ws;
}

(async () => {
    XZ.WD_HANDSHAKE_MS = 3000;
    XZ.WD_CAPTURE_MS = 3000;
    XZ.WD_STT_MS = 600;
    XZ.WD_REPLY_MS = 1500;
    XZ.MIC_IDLE_RELEASE_MS = 3600000;
    XZ.WARM_AUTH = false;
    XZ.WARM_MIC = false;
    // 连续对话参数调到测试友好值（真实默认值见配置区注释）
    XZ.CONT_GAP_MS = 120;
    XZ.VAD_ON_LEVEL = 0.08;
    XZ.VAD_ONSET_MS = 60;
    XZ.VAD_SILENCE_MS = 250;
    XZ.VAD_WAIT_MS = 700;

    console.log('\n[P0] 默认关闭：不改变任何既有行为');
    {
        const { xz } = mkInstance();
        check('库层默认关闭（CONTINUOUS=false）', XZ.CONTINUOUS === false);
        check('实例默认 isContinuous()=false', xz.isContinuous() === false);
        await oneRound(xz);                  // 这轮自身会建 1 个 WS，基线必须在轮结束后取
        const before = wsInstances.length;
        await sleep(400);   // 远超 CONT_GAP
        check('done 之后没有自动开下一轮（行为与改动前一致）', wsInstances.length === before, wsInstances.length - before);
    }

    console.log('\n[P1] 开启连续：done 后自动重开新一轮');
    {
        const { xz, ev } = mkInstance();
        xz.setContinuous(true);
        check('setContinuous(true) 已生效', xz.isContinuous() === true);
        check('开关变化回调已触发', ev.cont[ev.cont.length - 1] === true);
        await oneRound(xz);                  // 本轮 WS 不计入基线
        const before = wsInstances.length;
        await sleep(400);   // CONT_GAP(120) + 建连
        check('done 后自动新建了 WS（连续 = 客户端重开一轮）', wsInstances.length === before + 1, wsInstances.length - before);
        const st = xz.debugState();
        check('新一轮被标记为连续模式自动开麦（contArmed）', st.contArmed === true, JSON.stringify({ contArmed: st.contArmed, recording: st.recording }));
        check('新一轮确实在录音', st.recording === true);
        xz.setContinuous(false);
        xz.abort();
        await sleep(50);
    }

    console.log('\n[P2] VAD：说完停顿后自动提交（不用按键）');
    {
        const { xz } = mkInstance();
        xz.setContinuous(true);
        await oneRound(xz);
        await sleep(400);                   // 等自动开麦
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(20);
        const st0 = xz.debugState();
        check('自动轮已开麦', st0.recording === true && st0.contArmed === true);
        // 模拟开口：连续泵入高音量帧
        for (let i = 0; i < 6; i++) { pump(noise(4096, 0.25)); await sleep(30); }
        check('静音前尚未提交（还在听）', !ws.cmds().includes('stop'), ws.cmds());
        // 静音：VAD_SILENCE_MS 后应自动提交
        await sleep(500);
        check('VAD 检测到说完 → 自动发出 cmd:stop', ws.cmds().includes('stop'), ws.cmds());
        check('提交后已退出录音态', xz.debugState().recording === false);
        check('提交后 contArmed 已复位', xz.debugState().contArmed === false);
        xz.setContinuous(false);
        xz.abort();
        await sleep(50);
    }

    console.log('\n[P3] VAD：一直没人说话 → 自动退出连续对话（防空转）');
    {
        const { xz, ev } = mkInstance();
        xz.setContinuous(true);
        await oneRound(xz);
        await sleep(400);
        check('自动轮已开麦', xz.debugState().recording === true);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(20);
        await sleep(900);                    // > VAD_WAIT_MS(700)，全程不泵音频（模拟没人说话）
        check('等待开口超时后自动关闭连续对话', xz.isContinuous() === false);
        check('未误提交 cmd:stop（没人说话就不该提交）', !ws.cmds().includes('stop'), ws.cmds());
        check('已复位到空闲态', xz.debugState().active === false && xz.debugState().recording === false);
        check('给了"没听到你说话"的提示', ev.status.some(s => String(s).indexOf('没听到') >= 0), ev.status);
        const before = wsInstances.length;
        await sleep(400);
        check('退出后不再自动开麦（无死循环）', wsInstances.length === before, wsInstances.length - before);
    }

    console.log('\n[P4] 取消后不再自动开下一轮');
    {
        const { xz } = mkInstance();
        xz.setContinuous(true);
        xz.start();
        await sleep(60);
        const before = wsInstances.length;
        xz.setContinuous(false);            // 等价于 Esc：先关连续再 abort
        xz.abort();
        await sleep(400);
        check('取消后没有自动开下一轮', wsInstances.length === before, wsInstances.length - before);
        check('取消后处于空闲态', xz.debugState().active === false);
    }

    console.log('\n[P5] 手动按下的轮次不被 VAD 收尾（仍是松开提交）');
    {
        const { xz } = mkInstance();
        xz.setContinuous(true);
        xz.start();                          // 手动 start（非自动轮 → contArmed=false）
        await sleep(60);
        const ws = wsInstances[wsInstances.length - 1];
        ws.open();
        await sleep(20);
        check('手动轮未标记为自动开麦', xz.debugState().contArmed === false);
        for (let i = 0; i < 4; i++) { pump(noise(4096, 0.25)); await sleep(30); }
        await sleep(500);                    // 静音超过 VAD_SILENCE_MS
        check('手动轮不会被 VAD 自动提交', !ws.cmds().includes('stop'), ws.cmds());
        check('手动轮仍在录音（等用户松开空格）', xz.debugState().recording === true);
        xz.stop();
        await sleep(20);
        check('手动提交后正常发出 cmd:stop', ws.cmds().includes('stop'), ws.cmds());
        xz.setContinuous(false);
        xz.abort();
        await sleep(50);
    }

    console.log('\n========== 结果：' + pass + ' 通过 / ' + fail + ' 失败 ==========');
    process.exit(fail ? 1 : 0);
})();
