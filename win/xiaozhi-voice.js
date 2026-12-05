// xiaozhi-voice.js（mac/win 通用）
// 小智AI 纯语音客户端 —— 复刻 chat.html 的小智语音协议。
//
// 协议要点（与 chat.html 保持一致，确保服务端无需改动即可对接）：
//   连接：  wss://<host>/ai/api/ai/xiaozhi/voice?sessionId=<id>&token=<jwt>
//           （服务端经 nginx 反向代理部署在 https://zilingwj.github.io，应用挂在 /ai/ 子路径下，
//             API 基址 = SERVER_BASE + '/ai/api'）
//   上行：  原始二进制 ArrayBuffer（Int16 LE PCM，16000Hz 单声道，每帧 320 样本=20ms）
//           ⚠️ 上行必须是 16k：机芯（后端）按 16k 训练 ASR、以 Opus 编码上传
//           （UP_SAMPLE_RATE=16000、UP_OPUS_FRAME=320）。此前按 24k 上传 = 把 24k 音频喂给
//           16k 的 ASR，识别率明显偏低（与 chat.html 同款修复，2026-10-24 移植到桌宠）。
//   下行：  JSON 文本消息，type 取值：stt / status / delta / audio / credits / done / error / verify
//           audio.data 为 base64(Int16 PCM 24kHz)，由本模块解码后通过 Web Audio 播放（即"小智原声"）
//
// ── 稳定性修复说明（本次重写重点）────────────────────────────────────────────
//   【症状】点小智按钮"经常没反应，隔一次好一次"，必须刷新页面才恢复。
//   【实测根因】（用 Node 脚本完整复刻本协议连服务端验证）
//     1. 服务端在 done 之后会【主动关闭 WebSocket】→ 每轮必须重连（这点没变）。
//     2. 当本轮上行音频为空/过短/纯静音时，服务端【完全不回包】：
//        实测「纯静音 1.0s」「0.15s 短音频」「只发 start/stop」三种情况，
//        均 12 秒内无任何下行（无 stt / 无 done / 无 error）。
//     3. 旧代码此时 active 永远为 true，按钮卡在"思考中"，
//        之后每次点击都被 `if (active) return` 吞掉 → 用户看到的就是"点了没反应"。
//     4. "隔一次"来自麦克风侧：旧代码每轮 new AudioContext() + close()、每轮重新 getUserMedia()，
//        释放与再申请存在竞态；某些轮次采集根本没泵出音频帧（ScriptProcessor 未触发），
//        服务端收到空音频 → 走进上面第 2 条的静默分支。
//   【修复策略】
//     A. 麦克风与 AudioContext【常驻复用】，不再每轮销毁重建；闲置 45s 自动释放（自动熄麦克风灯）。
//     B. 采集优先用 AudioWorklet（不受主线程卡顿影响），失败自动回退 ScriptProcessor。
//     C. 【无声轮交给服务端】（2026-10-23 调整，对齐 ai 聚合页 chat.html）：
//        本地不再做"说得太短/没听到声音"拦截——停止即发 cmd:stop，由服务端 ASR 判定。
//        拔麦/无麦克风时，静音帧的 ±1 LSB 抖动（见第二轮 2）会让服务端吐幻觉短词
//        走完 LLM（小智回"你想说什么"），这是对齐 ESP32 固件的正常表现；
//        本地拦截反而让桌宠无麦时"直接听不到声音"，与 chat.html 行为不一致，故移除。
//        服务端不回包由 8 秒无 stt 看门狗兜底（见 D/E）。
//     D. 【全程看门狗】：握手 / 采集启动 / 首条回复 / 停止后等待 四个阶段各有超时，
//        任一环节卡住都自动重置，保证按钮永远不会卡死在"思考中"。
//     E. 所有异常路径统一走 fail() 重置，不再出现"return 了但状态没清"的半死状态。
//     F. 连点两次（连接还没就绪就停）不再被吞，走 abort 干净取消。
//
// ── ESP32 固件对齐修复（第二轮，移植自主分支 chat.html 同款修复）──────────────────
//   【背景】主分支按 ESP32 固件标准改造小智语音链路后成功率大幅提升。本桌宠客户端
//   与 chat.html 走同一条服务端协议（上行原始 Int16 PCM 二进制帧，服务端负责 Opus
//   编码 + 20ms 帧泵匀速放帧），故把同款浏览器侧修复移植过来：
//     1. 采集约束（网页场景与 ESP32 裸麦不同，2026-10-24 对齐 chat.html）：
//        echoCancellation【开】——网页是外放的，小智原声会被麦克风收回混进语音，必须靠 AEC 消掉
//        （这是网页语音助手识别变差的头号原因）；noiseSuppression / autoGainControl【关】——
//        前者把句尾轻声当噪声抑制、后者在停顿时泵增益，都会让 ASR 边缘丢词；channelCount:1 单声道。
//     2. 静音帧注入 ±1 LSB 稀疏抖动（dither）：复刻 I2S 拔麦后数据线浮动的噪声底，
//        让 ASR 对静音吐幻觉短词走完流程，而非返回空结果导致服务端死寂。
//     3. cmd:start 双就绪才发：WS 就绪 + 麦克风已泵出首帧，listen 与音频流同步，
//        消灭"listen 激活后无音频被 1005 断连、前半句发到死连接"的静默窗。
//     4. 冷启动窗口不丢帧：麦克风先于 WS 启动（先拿麦再建连），此期间采集的帧
//        入队暂存（上限 200 帧=4s），WS open 后按序补发——不再静默丢弃。
//     5. 尾帧补发：停止时把不足一帧的残余样本发给后端（服务端 _pcmAccum 会继续
//        攒整帧），尾音不再丢 20ms。
//     6. 8 秒无 stt 快速失败：对齐固件秒级失败反馈，不再干等 20s 回复看门狗。
//     7. 修正 'first' 看门狗误触发：录音期间服务端本就不发下行消息，旧逻辑 15s
//        无消息即判失败会把超过 15s 的正常长录音杀掉——移除，由 capture/stt/reply
//        三阶段看门狗覆盖。
//     8. 移除 doStop 的本地"说得太短/没听到声音"拦截，与 chat.html 对齐：
//        无声轮（无麦克风/被静音）也照发 cmd:stop，让服务端走
//        "抖动噪声→ASR 幻觉短词→小智回复"的正常流程。此前本地拦截会直接 abort，
//        桌宠无麦时"直接听不到声音"，而 ai 聚合页同场景有幻觉词+回复，行为不一致。
//
// ── 采集开始/结束提示音（2026-10-23 小改动）──────────────────────────────────
//   【需求】点击"说话"后用户往往立刻开口，但此刻可能还在 拿麦克风 / 游客登录 /
//            建 WS / 等首帧，前半句落在采集窗口外 → 服务端 ASR 识别不到。
//   【方案】cmd:start 真正发出的那一刻（WS 与麦克风双就绪，见第二轮修复 3）
//            播放一声短"嘀"（880Hz/120ms），听到"嘀"再开口；第二次点击采集
//            结束（cmd:stop 发出）时播放一声较低的"咚"（660Hz/150ms），表示
//            音频已提交、等待识别即可，不用反复点按钮。
//            两声均淡入淡出无爆音，复用麦克风 AudioContext（这两个时刻 ctx
//            必然已在运行，无需用户手势即可发声，也不新建第二个音频上下文；
//            结束音播放时采集链已断开，不会被采进去发给服务端）。
//            与 ai 聚合页 chat.html 行为一致——setAutoVoice(false) 整机静音时
//            同样不发声。频率/时长/音量/开关见文件顶部配置区 BEEP_*。
//
// ── 首次启动预热（第三轮，修复"第一次对话卡住一会，刷新/第二次就好"）────────────────
//   【症状】首次启动后第一轮对话明显卡顿；刷新页面或等一会，第二轮就正常。
//   【根因】首轮点击路径里串了好几段"只需做一次"的冷启动耗时：① getUserMedia
//            首次授权弹窗（最久，还要等用户点"允许"）② 新建 AudioContext
//            ③ 编译 AudioWorklet ④ 游客登录+建会话两次网络往返 ⑤ WS 冷连接
//            （DNS/TLS）。这些做完都进了缓存（token/会话 → localStorage，
//            麦克风常驻），所以"第二次对话就好了"。
//   【修复】把能提前的全部提前：④ 页面加载即预热（WARM_AUTH，与点击路径共用
//            同一在途请求，不会多建游客）；①②③ 挪到页面加载后的首次交互
//            （pointerdown/keydown，WARM_MIC）——授权弹窗提前出现，点"小智"时
//            麦克风/上下文/Worklet 全热；⑤ 由 ④ 的同源 fetch 顺带热身。
//            预热失败一律静默，真正的报错仍走点击路径。开关见配置区 WARM_*。
//
// ── 首轮"卡 8 秒"的两处优化（2026-10-24）──────────────────────────────────────
//   【现象】第一次对话明显比后续慢一截，像是固定要等约 8 秒。
//   【原因 1｜握手串行】start() 原来按 ① 拿麦克风 → ② 取 token/会话 → ③ 建 WS 串行 await。
//            首轮最慢的正是 ①（等用户点"允许"、设备枚举，动辄数秒），这段期间 ② 的网络
//            请求完全空转。→ 改为【① 与 ② 并行发起】，③ 仍等两者都就绪（时序语义不变）。
//   【原因 2｜首轮被看门狗误杀】WD_STT_MS=8s 是给"稳定链路"的秒级失败反馈，但首轮服务端
//            ASR/LLM 也在冷启动，8 秒很容易把正常请求判死，用户看到的就是"卡 8 秒后失败"。
//            → 新增 WD_STT_MS_FIRST（首轮放宽），收到第一次 stt 后自动恢复秒级反馈。
//   【附】WARM_CTX：页面加载即预建 AudioContext + 编译 Worklet（不申请麦克风权限、
//            不弹授权框、不亮指示灯，隐私行为不变），把这段纯本地开销挪出首轮点击路径。
//
// 身份/会话策略（沿用，勿改）：
//   - 服务端"游客登录"不种 cookie（只有注册用户登录才种），每次调用游客登录都会得到**全新 guestId**；
//     且服务端有游客数上限（config: auth.guest.maxSessions，部署值 10，TTL 240 分钟）。
//   - 故：token 优先级 = cookie(注册用户) > localStorage 缓存(游客) > 新游客登录(结果写回 localStorage)；
//     一个浏览器尽量只建一个游客。sessionId 与 token 配对持久化，token 一变配对即作废。
//
// 用法（对外接口与旧版完全一致，调用方无需改动）：
//   const xz = XiaoZhiVoice.create({
//     onState:   (s) => {},      // idle | connecting | recording | thinking | error
//     onStatus: (t) => {},
//     onStt:    (t) => {},
//     onText:   (t, final) => {},
//     onSpeaking:(on) => {},
//     onError:  (m) => {},
//     onLevel:  (rms) => {}      // 可选：实时麦克风音量（0~1），用于做声波动画
//   });
//   xz.toggle();   // 第 1 次点击=开始说话；第 2 次点击=结束采集并发送
//   xz.abort();               // 可选：取消当前这一轮（Esc 快捷键即调用它）
//
//   ⚠️ 关于"连续对话"（ESP32 风格 · 2026-11-14 重新启用，参考 /z/ai 聚合页 chat.js 的 xzContinuous）：
//      服务端在 done 之后会主动关闭 WebSocket（见上面实测第 1 条），一条连接撑不了第二轮，每轮必须重连。
//      本版采用【服务端驱动】的连续方案：每轮 done + TTS 尾音收完后，客户端自动重开下一轮（cmd:start 重新发、
//      麦克风重新泵帧），实现"麦克风常开、一轮接一轮"。AI 一开始回复（首个 delta）即【锁麦】防回声；连续
//      CONT_IDLE_MS 无语音则【空闲看门狗】自动退出。不再使用旧版"客户端 VAD 自动提交"（体验不佳已废弃），
//      结束判定交给服务端 VAD（下发行 stt/delta），与 ESP32 裸麦行为一致。开关见配置区 CONTINUOUS / CONT_*。
//
(function () {
    'use strict';

    const XiaoZhiVoice = {};

    // ===== 可配置项（按需修改）=====
    XiaoZhiVoice.SERVER_BASE = 'https://zilingwj.github.io';
    XiaoZhiVoice.API_PREFIX = '/ai/api';
    XiaoZhiVoice.AUTO_VOICE = true;      // 小智原声：下行音频是否自动播放
    XiaoZhiVoice.DEBUG = false;          // 打开后控制台打印关键链路日志，排查问题时置 true
    XiaoZhiVoice.XZ_DITHER = true;       // 静音帧注入 ±1 LSB 抖动（复刻 I2S 麦克风噪声底，让 ASR 对静音吐幻觉词而非空结果，拔麦场景也能得到"你想说什么"式回复；置 false 关闭）
    XiaoZhiVoice.XZ_MIC_GAIN = 1.0;     // 麦克风线性增益（软件放大，带削波保护）。默认 1.0 = 不动。
                                        // 若后端「上行PCM帧」日志 RMS 很低（<200）/ 峰值 <1500，说明送进 ASR 的音量偏小，
                                        // 逐步调大到 1.5 / 2.0 / 3.0 再试。不要用浏览器 autoGainControl（它会忽大忽小反而丢词）。

    // —— 空回复兜底文案 ——
    // 整轮没有任何回复内容（识别失败/服务端静默丢弃）时，从前随机取一条显示在对话里，
    // 避免界面只出现"…"或一个空白气泡（旧行为是弹错误提示）。
    // 置为空数组 [] 则恢复旧行为：报"本轮小智没有回复（未识别到有效语音）"。
    XiaoZhiVoice.EMPTY_REPLY_FALLBACK = [
        '没听清呀，能再说一遍吗？',
        '嗯？这句话我没捕捉到，再讲一次给我听吧～',
        '刚刚走神了，再说一次好不好？'
    ];

    // —— 采集开始/结束提示音（"嘀"=可以开口了，"咚"=已提交等待识别）——
    XiaoZhiVoice.BEEP_ON_START = true;   // cmd:start 真正发出时播放开始提示音（置 false 关闭）
    XiaoZhiVoice.BEEP_FREQ = 880;        // 开始提示音频率（Hz）
    XiaoZhiVoice.BEEP_MS = 120;          // 开始提示音时长（ms）
    XiaoZhiVoice.BEEP_ON_STOP = true;    // 第二次点击结束采集（cmd:stop）时播放结束提示音（置 false 关闭）
    XiaoZhiVoice.STOP_BEEP_FREQ = 660;   // 结束提示音频率（Hz，低于开始音，一听就能区分）
    XiaoZhiVoice.STOP_BEEP_MS = 150;     // 结束提示音时长（ms）
    XiaoZhiVoice.BEEP_GAIN = 0.22;       // 提示音音量（0~1，两个提示音共用）

    // —— 稳定性相关阈值 ——
    XiaoZhiVoice.MIC_IDLE_RELEASE_MS = 45000;  // 麦克风闲置多久自动释放（自动熄灭录音指示灯）
    XiaoZhiVoice.MAX_RECORD_SEC = 60;          // 单次录音上限，超时自动结束（防止忘记点第二次）
    XiaoZhiVoice.FETCH_TIMEOUT_MS = 10000;     // 鉴权/建会话 HTTP 超时：服务端挂起时避免无限 pending（配合 20s 握手看门狗）
    XiaoZhiVoice.WD_HANDSHAKE_MS = 20000;      // 看门狗：麦克风授权+建连（首次授权弹窗可能较慢，给足时间）
    XiaoZhiVoice.WD_CAPTURE_MS = 2500;         // 看门狗：采集启动后多久内必须泵出第一帧
    XiaoZhiVoice.WD_STT_MS = 8000;             // 看门狗：点停止后 8 秒没收到 stt 即判定本轮失败（对齐 ESP32 固件秒级失败反馈）
    XiaoZhiVoice.WD_STT_MS_FIRST = 20000;      // 首轮放宽：本页还没成功识别过一次时，链路仍在冷启动
                                               // （服务端首轮 ASR/LLM 也要热身），8 秒容易误杀正常请求。
                                               // 收到第一次 stt 之后即恢复用 WD_STT_MS 的秒级反馈。
    XiaoZhiVoice.WD_REPLY_MS = 20000;          // 看门狗：收到 stt 后多久内必须收到 done/error
    XiaoZhiVoice.TTS_TAIL_MS = 2500;           // 收尾窗口：done 后仍保持连接这么久，再 flush + 断连。
                                               // 服务端 TTS 是分句推送的，最后几帧音频常晚于 done 才到达；
                                               // 旧逻辑 done 一到就 flush 并断连，尾部音频被丢掉 ——
                                               // 表现为"小智话没说完就停了"（时有时无，取决于 TTS 分包时序）。

    // —— 首次启动预热（修复"第一次对话卡住一会，刷新/第二次就好"）——
    // 首轮点击路径里的冷启动耗时：① getUserMedia 首次授权弹窗（最久，还要等用户点"允许"）
    // ② 新建 AudioContext ③ 编译 AudioWorklet ④ 游客登录+建会话两次网络往返 ⑤ WS 冷连接。
    // ④ 页面加载即预热；①②③ 挪到页面加载后的首次交互；⑤ 由 ④ 的同源 fetch 顺带热身。
    XiaoZhiVoice.WARM_AUTH = true;             // 页面加载即预热鉴权（游客 token + 会话）
    XiaoZhiVoice.WARM_MIC = true;              // 首次交互（pointerdown/keydown）即预热麦克风
    XiaoZhiVoice.WARM_CTX = true;              // 页面加载即预建 AudioContext + 编译 Worklet。
                                               // 与 WARM_MIC 的区别：这一步【不申请麦克风权限】（不弹授权框、
                                               // 不亮录音指示灯），只是把"建音频上下文 + 编译采集 Worklet"
                                               // 这段纯本地开销挪出首轮点击路径，隐私行为不变。
    XiaoZhiVoice.WARM_CTX_DELAY_MS = 300;      // 加载后多久预建音频上下文（避开页面初始资源抢占）
    XiaoZhiVoice.WARM_AUTH_DELAY_MS = 600;     // 加载后多久发起鉴权预热（避开页面初始资源抢占）

    // —— 连接预热（修复"刚打开网页第一次对话失败 / 要等很久 / 刷新才好"）——
    // 鉴权预热只省掉了 token 的网络往返；首轮真正最慢的一段是【WS 冷连接 + 后端机芯首次
    // 连接小智服务器 + ASR 热身】，而它只在"第一次建 WS"时才发生，全部压在用户第一次点击上，
    // 于是表现就是：第一次必失败、按钮长时间 connecting 点不动、刷新后（机芯已热）就好了。
    // 这里在鉴权就绪后先建一条【静默常驻连接】：不发 cmd:start、不采集、不占用对话，
    // 纯粹把链路热起来（后端机芯是全局单例，预热连接只 attach 不说话，不会影响真正对话）。
    // ⚠️ 关键：预热连接【不能关闭】。旧实现"连上保持 800ms 就 close"，结果第一次真实点击
    // 仍要重新冷握手 —— 用户照样看到"小智连接中"，误以为卡住。改为常驻 + 首轮直接复用，
    // 被服务端踢掉后静默重建，保证任何时候点麦克风都有一条热连接可用。
    XiaoZhiVoice.WARM_CONN = true;             // 页面加载即预热连接（置 false 关闭）
    XiaoZhiVoice.WARM_CONN_DELAY_MS = 1200;    // 加载后多久发起（晚于鉴权预热，确保 token 已就绪）
    XiaoZhiVoice.WARM_CONN_KEEP = true;        // 预热连接保持常驻（false = 退回旧的"热一下就关"）
    XiaoZhiVoice.WARM_CONN_RETRY_MS = 5000;    // 预热连接被断开后，隔多久静默重建
    XiaoZhiVoice.WARM_CONN_HOLD_MS = 800;      // 仅当 WARM_CONN_KEEP=false 时：建立后保持多久再关闭
    XiaoZhiVoice.WARM_CONN_TIMEOUT_MS = 15000; // 仅当 WARM_CONN_KEEP=false 时：兜底关闭时间

    // —— ESP32 风格「持续对话」：麦克风常开，唤醒后一直听，自动一轮接一轮 ——
    // 参考 /z/ai 聚合页 chat.js 的 xzContinuous 实现：每轮 done + 尾音收完后【自动重开下一轮】，
    // 服务端开始回复（首个 delta）时【立刻锁麦】防回声，连续 CONT_IDLE_MS 无语音【空闲看门狗】自动退出。
    // 这是服务端驱动方案——由服务端 VAD 判定用户说完（下发 stt/delta），客户端无需本地 VAD，
    // 故不会重蹈旧版「客户端 VAD 自动提交」体验不佳的覆辙（已被移除，此处不再实现本地 VAD）。
    XiaoZhiVoice.CONTINUOUS = true;       // 全局默认：是否启用持续对话（实例可用 create({continuous:true}) 或 setContinuous 覆盖）
    XiaoZhiVoice.CONT_GAP_MS = 200;       // 两轮之间间隔（done/尾音放完 → 等多久再自动开麦），给 TTS 余音收尾、避免回声被收进下一轮
    XiaoZhiVoice.CONT_IDLE_MS = 20000;    // 持续对话空闲看门狗：连续这么多毫秒没听到任何语音（无 stt）即自动退出，避免麦一直开着
    XiaoZhiVoice.BEEP_ON_CONTINUE = true; // 持续对话中每轮自动重开是否也播「嘀」提示音；置 false 仅首轮响，更接近 ESP32 无提示音体验
    XiaoZhiVoice.CONT_RESTART_TIMEOUT_MS = 8000; // 连续对话自动重开看门狗：超过此时长仍未连上则自愈报错退出，绝不"无报错永久卡住"

    const LS_TOKEN_KEY = 'xzGuestToken';
    const LS_SESSION_KEY = 'xzGuestSession';

    const XZ_FRAME = 320; // 16kHz * 20ms = 320 样本/帧（上行 ASR 采样率 16000，与 Opus 帧对齐）

    function log() { if (XiaoZhiVoice.DEBUG) { try { console.log('[XZ]', ...arguments); } catch (e) {} } }

    // 空回复兜底文案：从 EMPTY_REPLY_FALLBACK 随机取一条；未配置/空数组返回 ''（不兜底）
    function pickFallback() {
        const list = XiaoZhiVoice.EMPTY_REPLY_FALLBACK;
        if (!Array.isArray(list) || !list.length) return '';
        return String(list[Math.floor(Math.random() * list.length)] || '');
    }

    // base64(Int16 PCM) -> Float32Array
    function b64ToInt16(b64) {
        const bin = atob(b64);
        const len = bin.length >> 1;
        const out = new Float32Array(len);
        const view = new DataView(new ArrayBuffer(bin.length));
        for (let i = 0; i < bin.length; i++) view.setUint8(i, bin.charCodeAt(i));
        for (let i = 0; i < len; i++) out[i] = view.getInt16(i * 2, true) / 32768;
        return out;
    }

    // 跨块线性插值重采样器：输入任意采样率 -> 16000Hz 单声道（上行 ASR 采样率）
    function PCMResampler(inRate, outRate) {
        const ratio = inRate / outRate;
        let lastIn = 0, outFrac = 0;
        this.process = function (input) {
            const out = [];
            let nextOut = outFrac;
            while (nextOut < input.length - 1) {
                const i0 = Math.floor(nextOut);
                const frac = nextOut - i0;
                const a = (i0 === 0) ? lastIn : input[i0 - 1];
                const b = (i0 < input.length) ? input[i0] : lastIn;
                out.push(a + (b - a) * frac);
                nextOut += ratio;
            }
            lastIn = input[input.length - 1];
            outFrac = nextOut - (input.length - 1);
            return Float32Array.from(out);
        };
    }

    // ===== 小智原声播放（Web Audio，24kHz 单声道 Int16 PCM）=====
    function createVoice() {
        let ctx = null, nextStartTime = 0, enabled = XiaoZhiVoice.AUTO_VOICE;
        const sources = new Set();
        function ensure() {
            if (ctx) return;
            const AC = window.AudioContext || window.webkitAudioContext;
            try { ctx = new AC(); } catch (e) { ctx = null; }
            nextStartTime = 0;
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden && ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) {} }
            });
        }
        function resumeCtx() { if (ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) {} } }
        function schedule(float32, sampleCount) {
            ensure(); resumeCtx();
            if (!ctx || !float32 || !float32.length) return;
            let ab;
            try {
                ab = ctx.createBuffer(1, sampleCount || float32.length, 24000);
                ab.getChannelData(0).set(float32.subarray(0, ab.length));
            } catch (e) { return; }
            const src = ctx.createBufferSource();
            src.buffer = ab; src.connect(ctx.destination);
            src.onended = () => { sources.delete(src); try { src.disconnect(); } catch (e) {} };
            const now = ctx.currentTime;
            if (nextStartTime < now) nextStartTime = now + 0.03; // 避免排到过去导致抢播爆音
            try { src.start(nextStartTime); sources.add(src); nextStartTime += ab.duration; } catch (e) {}
        }
        function stopAll() {
            for (const s of sources) { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
            sources.clear(); nextStartTime = 0;
        }
        return {
            push(float32) { if (!enabled) return; schedule(float32); },
            // 流结束追加 150ms 静音尾垫，确保尾部帧完整播完
            flush() { if (!enabled) return; ensure(); resumeCtx(); if (!ctx) return; schedule(new Float32Array(Math.floor(24000 * 0.15))); },
            setEnabled(v) { enabled = v; stopAll(); if (v) { ensure(); resumeCtx(); } },
            isEnabled() { return enabled; },
            stopAll: stopAll,
            resume() { ensure(); resumeCtx(); }
        };
    }

    // ===== 采集用的 AudioWorklet（优先）=====
    // 相比 ScriptProcessorNode：不受主线程卡顿/节流影响，泵帧更稳定（AudioWorklet 不可用时自动回退）
    const WORKLET_CODE = [
        'class XZCapture extends AudioWorkletProcessor {',
        '  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }',
        '  process(inputs) {',
        '    const ch = inputs[0] && inputs[0][0];',
        '    if (ch) {',
        '      for (let i = 0; i < ch.length; i++) {',
        '        this.buf[this.n++] = ch[i];',
        '        if (this.n >= this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0; }',
        '      }',
        '    }',
        '    return true;',
        '  }',
        '}',
        'registerProcessor("xz-capture", XZCapture);'
    ].join('\n');

    // ===== 麦克风管理：AudioContext + MediaStream 常驻复用 =====
    // 旧版每轮 new/close，释放与重申请竞态导致某些轮次采不到音 → 服务端静默 → 卡死。
    function createMic(onLevel) {
        let ctx = null, stream = null, src = null, node = null, sink = null, resampler = null;
        let leftover = [], frames = 0, eSum = 0, eN = 0, capturing = false, frameCb = null;
        let idleTimer = 0, acq = null, workletOk = false, workletTried = false;

        function keepAlive() {
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(destroy, XiaoZhiVoice.MIC_IDLE_RELEASE_MS);
        }

        async function ensureCtx() {
            if (!ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) throw new Error('浏览器不支持 AudioContext');
                ctx = new AC();
                workletOk = false; workletTried = false;
            }
            if (ctx.state !== 'running') { try { await ctx.resume(); } catch (e) {} }
            if (ctx.state !== 'running') throw new Error('音频上下文未启动（' + ctx.state + '），请点击页面任意处后重试');
            return ctx;
        }

        async function ensureWorklet() {
            if (workletTried || !ctx.audioWorklet) return;
            workletTried = true;
            try {
                const url = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));
                await ctx.audioWorklet.addModule(url);
                URL.revokeObjectURL(url);
                workletOk = true;
                log('采集方式：AudioWorklet');
            } catch (e) { workletOk = false; log('AudioWorklet 不可用，回退 ScriptProcessor：', e && e.message); }
        }

        // 串行化申请，避免连点导致重复 getUserMedia 竞态
        function acquire() {
            if (acq) return acq;
            acq = (async () => {
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
                    throw new Error('当前环境不支持麦克风（需在 https 或 localhost 下打开页面）');
                await ensureCtx();
                if (!stream) stream = await navigator.mediaDevices.getUserMedia({
                    // 网页场景与 ESP32 裸麦不同，三个开关各自的影响：
                    //  · echoCancellation【必须开】：网页是外放的，小智说话的声音会被麦克风收回去，
                    //    混进你的语音一起送 ASR——这是网页语音助手识别变差的头号原因，必须靠 AEC 消掉。
                    //  · noiseSuppression【保持关】：实测它会把句尾轻声当噪声吃掉，导致边缘丢词。
                    //  · autoGainControl【保持关】：停顿时泵增益、说话时压增益，ASR 同样丢词。
                    //    （音量偏小改用 XZ_MIC_GAIN 线性放大，比 AGC 稳定得多）
                    //  对齐 chat.html 2026-10-24 修复：此前 echoCancellation=false 导致小智原声被麦收回、识别串音。
                    audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
                });
                await ensureWorklet();
                keepAlive();
            })();
            const p = acq;
            p.catch(() => {}).then(() => { if (acq === p) acq = null; });
            return p;
        }

        function handleChunk(input) {
            if (!capturing || !input || !input.length) return;
            // 每泵到一帧音频都重置"闲置销毁"定时器：只要对话中持续有音频（含静音帧），
            // 麦克风就不会被 45s 的闲置定时器误杀——否则长对话会被静默掐断（"说一半没反应"）。
            keepAlive();
            let s = 0, c = 0;
            for (let i = 0; i < input.length; i += 4) { s += input[i] * input[i]; c++; }
            if (c) { eSum += s; eN += c; }
            const out = resampler.process(input);
            if (out && out.length) {
                for (let i = 0; i < out.length; i++) leftover.push(out[i]);
                while (leftover.length >= XZ_FRAME) {
                    const frame = Float32Array.from(leftover.splice(0, XZ_FRAME));
                    frames++;
                    if (frameCb) frameCb(frame);
                }
                if (onLevel) {
                    const rms = eN ? Math.sqrt(eSum / eN) : 0;
                    try { onLevel(Math.min(1, rms * 8)); } catch (e) {}
                }
            }
        }

        const api = {
            // 开始采集：cb(frame) 每 20ms 收到一帧 320 样本 Float32（16kHz）
            async start(cb) {
                await acquire();
                api.stop();
                frameCb = cb; frames = 0; eSum = 0; eN = 0; leftover = [];
                resampler = new PCMResampler(ctx.sampleRate, 16000, 1); // 上行 16k（ASR），下行播放仍 24k
                capturing = true;
                src = ctx.createMediaStreamSource(stream);
                sink = ctx.createGain(); sink.gain.value = 0;   // 静音汇入，仅用于驱动图
                if (workletOk) {
                    try {
                        node = new AudioWorkletNode(ctx, 'xz-capture');
                        node.port.onmessage = (e) => handleChunk(e.data);
                        log('本轮使用 AudioWorklet 采集');
                    } catch (e) { node = null; workletOk = false; }
                }
                if (!node) {
                    node = ctx.createScriptProcessor(4096, 1, 1);
                    node.onaudioprocess = (e) => handleChunk(e.inputBuffer.getChannelData(0));
                    log('本轮使用 ScriptProcessor 采集');
                }
                src.connect(node); node.connect(sink); sink.connect(ctx.destination);
                keepAlive();
            },
            stop() {
                capturing = false;
                if (node) {
                    try { if (node.port) node.port.onmessage = null; } catch (e) {}
                    try { node.onaudioprocess = null; } catch (e) {}
                    try { node.disconnect(); } catch (e) {}
                    node = null;
                }
                if (src) { try { src.disconnect(); } catch (e) {} src = null; }
                if (sink) { try { sink.disconnect(); } catch (e) {} sink = null; }
                resampler = null;
                // 返回残余样本（不足一帧的部分）交由调用方补发，不再静默丢弃：
                // 服务端 _pcmAccum 会把残余样本继续攒成整帧，尾音不再丢 20ms（对齐 ESP32 松手时序）
                const tail = leftover;
                leftover = [];
                return tail;
            },
            // 本轮统计：有效时长（秒）与平均音量 RMS
            stats() {
                return {
                    seconds: frames * XZ_FRAME / 16000,
                    frames: frames,
                    rms: eN ? Math.sqrt(eSum / eN) : 0
                };
            },
            isCapturing() { return capturing; },
            // 预热：仅申请 麦克风 + AudioContext + 编译 Worklet，不连接采集图。
            // 把首轮最慢的授权弹窗/设备枚举挪出点击路径；acquire() 自带在途复用，
            // 随后 start() 搭同一辆车，不会重复弹授权、不会重复 getUserMedia。
            warm() { return acquire(); },
            // 只预热音频上下文与采集 Worklet，【不碰麦克风权限】（不弹授权框、不亮指示灯）。
            // 建 AudioContext + 编译 Worklet 是纯本地开销、与用户手势无关，可以提前到页面
            // 加载时做，把这段耗时从首轮点击路径里挪走；真正的 getUserMedia 仍等首次交互。
            async warmCtx() {
                try { await ensureCtx(); await ensureWorklet(); } catch (e) { /* 预热失败一律静默，点击路径会重试 */ }
            },
            // 暴露 AudioContext（只读）：供"采集开始提示音"复用发声——能泵出帧就说明
            // ctx 正在运行，无需再等用户手势，也不新建第二个音频上下文
            getCtx() { return ctx; },
            keepAlive
        };
        return api;

        function destroy() {
            if (idleTimer) { clearTimeout(idleTimer); idleTimer = 0; }
            capturing = false;
            if (node) { try { node.disconnect(); } catch (e) {} node = null; }
            if (src) { try { src.disconnect(); } catch (e) {} src = null; }
            if (sink) { try { sink.disconnect(); } catch (e) {} sink = null; }
            if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} stream = null; }
            if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; }
            workletOk = false; workletTried = false;
            log('麦克风已释放（闲置超时）');
        }
    }

    // 与服务器同源？（同源时用相对路径，彻底规避 CORS 与 mixed-content）
    function sameOrigin() {
        try { return new URL(XiaoZhiVoice.SERVER_BASE).origin === location.origin; } catch (e) { return false; }
    }
    function apiUrl(p) {
        return (sameOrigin() ? '' : (XiaoZhiVoice.SERVER_BASE || '')) + XiaoZhiVoice.API_PREFIX + p;
    }

    XiaoZhiVoice.create = function (opts) {
        opts = opts || {};
        const cb = {
            onState: opts.onState || function () {},
            onStatus: opts.onStatus || function () {},
            onStt: opts.onStt || function () {},
            onText: opts.onText || function () {},
            onSpeaking: opts.onSpeaking || function () {},
            onError: opts.onError || function () {},
            onLevel: opts.onLevel || function () {},
            onContinuous: opts.onContinuous || function () {}
        };
        // 持续对话（ESP32 风格）相关配置：实例可覆盖，默认取全局 XiaoZhiVoice.*
        const contModeDefault = (typeof opts.continuous === 'boolean') ? opts.continuous : XiaoZhiVoice.CONTINUOUS;
        const beepOnContinue  = (typeof opts.beepOnContinue === 'boolean') ? opts.beepOnContinue : XiaoZhiVoice.BEEP_ON_CONTINUE;
        const contIdleMs      = (typeof opts.contIdleMs === 'number') ? opts.contIdleMs : XiaoZhiVoice.CONT_IDLE_MS;
        const contGapMs       = (typeof opts.contGapMs === 'number') ? opts.contGapMs : XiaoZhiVoice.CONT_GAP_MS;
        const onContinuous = cb.onContinuous;   // 持续对话开关变化回调（setContinuous / toggle / 空闲退出等会触发）

        let ws = null, active = false, recording = false, sendSuppressed = false, done = false, pendingStop = false;
        // —— ESP32 对齐：cmd:start 双就绪 + 冷启动帧缓冲（详见文件头第二轮修复说明）——
        let wsOpen = false;          // WS 是否已 open
        let firstFrameSeen = false;  // 麦克风是否已泵出首帧（音频流真正启动的标志）
        let cmdStartSent = false;    // cmd:start 是否已发送（WS 与麦克风双就绪后才发）
        let pendingFrames = [];      // 冷启动缓冲：WS 未就绪期间采集的帧（上限 200 帧=4s）
        let fullText = '', speaking = false, started = false;
        // 本页是否已成功收到过一次识别结果。首轮（false）链路仍在冷启动，stt 看门狗用放宽的
        // WD_STT_MS_FIRST，避免把"服务端首轮热身慢"误判成本轮失败（用户体感就是"卡了 8 秒"）。
        let firstRoundDone = false;
        // —— 持续对话（ESP32 风格）状态 ——
        let continuous = false;        // 当前会话是否处于持续对话（麦克风常开，一轮接一轮）
        let voiceInputLocked = false;  // 服务端开始回复后锁住上行（停麦防回声），对齐 chat.js xzLockVoiceInput
        let micOpen = false;           // 麦克风采集图是否已常开：连续对话期间保持 true，避免重入 getUserMedia 卡死（"好使一次又不行"根因）
        let contRestartTimer = 0;      // 连续对话自动重开看门狗：重开超时则自愈报错，绝不"无报错永久卡住"
        let contIdleTimer = 0;         // 持续对话空闲看门狗：长时间没听到语音即自动退出
        let contRounds = 0;            // 持续对话已进行的轮次（控制后续轮是否播「嘀」提示音）
        let cachedToken = '', sessionId = '', sessionToken = '', handshakeRetried = false;
        const voice = createVoice();
        const mic = createMic(cb.onLevel);

        // ===== 首次启动预热（修复"第一次对话卡住一会，刷新/第二次就好"）=====
        // 首轮慢的几段都只需做一次：① 麦克风首次授权弹窗（还要等用户点"允许"，最久）
        // ② 新建 AudioContext ③ 编译 AudioWorklet ④ 游客登录+建会话两次网络往返。
        // ④ 页面加载即预热；①②③ 挪到页面加载后的首次交互（任何 pointerdown/keydown）——
        // 授权弹窗提前出现，用户点"小智"时麦克风/上下文/Worklet 全热，点击路径只剩建连。
        // 预热失败一律静默（只记日志），真正的报错仍走点击路径重试。
        let micWarmed = false;
        function warmMic() {
            if (micWarmed || !XiaoZhiVoice.WARM_MIC) return;
            micWarmed = true;
            try { if (voice.isEnabled()) voice.resume(); } catch (e) {} // 播放上下文也提前建好
            try {
                const p = mic.warm();
                if (p && p.catch) p.catch(function (e) { log('麦克风预热失败（点击时会重试）：', e && e.message); });
            } catch (e) { log('麦克风预热异常：', e); }
        }
        // 鉴权就绪（token + 会话），带在途复用：加载预热与首次点击共用同一请求，
        // 避免"预热建一个游客、点击又建一个游客"（服务端游客名额有上限）。
        // 语义与旧 start() 内联逻辑完全一致（重试路径不建会话）。
        let authPromise = null;
        function ensureAuth(isRetry, onFail) {
            if (authPromise && !isRetry) return authPromise;   // 预热在途：点击路径直接搭车
            const p = (async function () {
                const token = await getToken(onFail, isRetry);
                if (!token) return '';
                if (!isRetry) {
                    if (sessionToken !== token) { sessionId = ''; sessionToken = ''; }
                    if (!sessionId) { sessionId = await getSession(token); sessionToken = token; persistSessionPair(); }
                }
                return token;
            })();
            if (!isRetry) {
                authPromise = p;
                p.catch(function () {}).then(function () { if (authPromise === p) authPromise = null; });
            }
            return p;
        }
        function warmAuth() {
            if (!XiaoZhiVoice.WARM_AUTH) return;
            if (authPromise) return authPromise;
            authPromise = ensureAuth(false, function (m) { log('鉴权预热失败（不影响首轮，点击时会重试）：', m); });
            return authPromise;
        }
        // —— 连接预热：把"WS 冷连接 + 后端机芯首次连接小智服务器"提前做掉 ——
        // 只预热鉴权(token)不够：首轮最慢的是第一次建 WS 时后端机芯才去连小智服务器，
        // 这段冷启动压在用户第一次点击上，就是"第一次必失败 + 长时间 connecting 点不动"。
        // 做法：鉴权就绪后建一次静默 WS，连上保持片刻再关闭。不发 cmd:start、不采集、
        // 不占用对话（后端机芯是全局单例，预热连接只 attach 不说话）。失败一律静默重试走点击路径。
        let connWarmed = false, warmConnWs = null, warmConnUrl = '', warmConnRetryTimer = 0;
        function closeWarmConn() {
            if (warmConnRetryTimer) { clearTimeout(warmConnRetryTimer); warmConnRetryTimer = 0; }
            if (!warmConnWs) return;
            try {
                warmConnWs.onerror = null; warmConnWs.onclose = null;
                warmConnWs.onopen = null; warmConnWs.onmessage = null;
                warmConnWs.close();
            } catch (e) {}
            warmConnWs = null; warmConnUrl = '';
        }
        // 真实对话开始时【接管】预热连接，首轮免握手。
        // 只有"仍 OPEN 且 url 完全一致（token 未轮换）"才复用；否则关掉旧的重新建，
        // 避免 token 变了却连到旧会话上。
        function takeWarmConn(url) {
            if (!warmConnWs) return null;
            const w = warmConnWs;
            if (w.readyState !== 1 || warmConnUrl !== url) { closeWarmConn(); return null; }
            warmConnWs = null; warmConnUrl = '';
            if (warmConnRetryTimer) { clearTimeout(warmConnRetryTimer); warmConnRetryTimer = 0; }
            try { w.onmessage = null; w.onerror = null; w.onclose = null; w.onopen = null; } catch (e) {}
            log('复用预热连接，首轮免握手');
            return w;
        }
        function warmConn() {
            if (connWarmed || !XiaoZhiVoice.WARM_CONN) return;
            connWarmed = true;
            ensureAuth(false, function () {}).then(function (token) {
                if (!token) { scheduleWarmRetry(); return; }
                let url;
                try { url = voiceUrl(token); } catch (e) { scheduleWarmRetry(); return; }
                let w = null;
                try { w = new WebSocket(url); } catch (e) { scheduleWarmRetry(); return; }
                w.binaryType = 'arraybuffer';
                warmConnWs = w; warmConnUrl = url;
                w.onopen = function () {
                    log('连接预热：WS 已建立并保持（后端机芯已热，首次点击直接复用）');
                    // 常驻模式下【不关闭】：关了首轮又变冷启动，用户仍会看到"连接中"。
                    if (!XiaoZhiVoice.WARM_CONN_KEEP) {
                        setTimeout(closeWarmConn, XiaoZhiVoice.WARM_CONN_HOLD_MS);
                    }
                };
                w.onerror = function () {};    // 预热失败一律静默，不影响正常点击
                w.onmessage = function () {};  // 预热连接不参与对话，忽略一切下行
                w.onclose = function () {
                    if (warmConnWs === w) { warmConnWs = null; warmConnUrl = ''; }
                    // 被服务端/网络断开（匿名设备空闲被踢很常见）：静默重建，始终保持一条热连接，
                    // 否则"打开网页放一会儿再点"又会退回冷启动。
                    scheduleWarmRetry();
                };
                // 仅非常驻模式需要兜底关闭，常驻模式下连接由 takeWarmConn / 页面卸载接管
                if (!XiaoZhiVoice.WARM_CONN_KEEP) {
                    setTimeout(closeWarmConn, XiaoZhiVoice.WARM_CONN_TIMEOUT_MS);
                }
            }).catch(function () { scheduleWarmRetry(); });
        }
        // 预热没成功 / 连接被断开后的静默重建（只在常驻模式下启用，失败一律不打扰用户）
        function scheduleWarmRetry() {
            if (!XiaoZhiVoice.WARM_CONN || !XiaoZhiVoice.WARM_CONN_KEEP) return;
            connWarmed = false;
            if (warmConnRetryTimer) clearTimeout(warmConnRetryTimer);
            warmConnRetryTimer = setTimeout(warmConn, XiaoZhiVoice.WARM_CONN_RETRY_MS);
        }
        function warmOnce() { warmAuth(); warmMic(); warmConn(); }
        try {
            document.addEventListener('pointerdown', warmOnce, { once: true, capture: true });
            document.addEventListener('keydown', warmOnce, { once: true, capture: true });
        } catch (e) { /* 极端环境忽略 */ }
        if (XiaoZhiVoice.WARM_AUTH) setTimeout(warmAuth, XiaoZhiVoice.WARM_AUTH_DELAY_MS);
        if (XiaoZhiVoice.WARM_CONN) setTimeout(warmConn, XiaoZhiVoice.WARM_CONN_DELAY_MS);
        // 音频上下文 / Worklet 预建：不需要任何权限，加载即可做（与 WARM_MIC 的授权弹窗分工）
        if (XiaoZhiVoice.WARM_CTX) {
            setTimeout(function () {
                try { const p = mic.warmCtx(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
            }, XiaoZhiVoice.WARM_CTX_DELAY_MS);
        }

        // 看门狗：任一阶段卡住都自动重置，保证按钮永不卡死
        let wdTimer = 0, wdTag = '', maxTimer = 0;
        function clearWd() { if (wdTimer) { clearTimeout(wdTimer); wdTimer = 0; } wdTag = ''; }
        function arm(tag, ms) {
            clearWd(); wdTag = tag;
            wdTimer = setTimeout(function () { const t = wdTag; wdTag = ''; onWatchdog(t); }, ms);
        }
        function onWatchdog(tag) {
            if (!active) return;
            log('看门狗触发：', tag);
            if (tag === 'handshake') { cb.onError('连接小智超时，请检查网络后重试'); fail('握手超时'); return; }
            if (tag === 'capture') { cb.onError('麦克风没有采集到声音，请检查麦克风权限后重试'); fail('采集未启动'); return; }
            // 对齐 ESP32 固件的秒级失败反馈：停止后 8 秒收不到 stt（ASR 空/连接异常），
            // 快速结束本轮让用户重点，而非干等 20s 回复看门狗（旧体验体感"卡死"）
            if (tag === 'stt') { cb.onError('8 秒没有识别到语音，本轮已结束，请重点再说一次'); abort(); return; }
            if (tag === 'reply') { cb.onError('小智这轮没回应，请再说一次'); fail('等待回复超时'); return; }
            if (tag === 'maxrec') { log('达到单次录音上限，自动结束'); doStop(); return; }
        }

        try {
            const t = localStorage.getItem(LS_TOKEN_KEY), s = localStorage.getItem(LS_SESSION_KEY);
            if (t && s) { sessionId = s; sessionToken = t; }
        } catch (e) { /* 隐私模式等场景忽略 */ }

        function setState(s) { cb.onState(s); }

        function persistSessionPair() {
            try { if (sessionId) localStorage.setItem(LS_SESSION_KEY, sessionId); } catch (e) {}
        }
        function clearSessionPair() {
            sessionId = ''; sessionToken = '';
            try { localStorage.removeItem(LS_SESSION_KEY); } catch (e) {}
        }

        async function getToken(onFail, forceFresh) {
            if (!forceFresh) {
                try {
                    const m = document.cookie && document.cookie.match(/ai_token=([^;]+)/);
                    if (m) return decodeURIComponent(m[1]);
                } catch (e) {}
                if (cachedToken) return cachedToken;
                try {
                    const t = localStorage.getItem(LS_TOKEN_KEY);
                    if (t) { cachedToken = t; return t; }
                } catch (e) {}
            }
            try {
                const ctrl = new AbortController();
                const fto = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, XiaoZhiVoice.FETCH_TIMEOUT_MS);
                let r;
                try { r = await fetch(apiUrl('/auth/guest'), { method: 'POST', credentials: 'include', signal: ctrl.signal }); }
                finally { clearTimeout(fto); }
                const j = await r.json();
                if (j && j.success && j.token) {
                    cachedToken = j.token;
                    try { localStorage.setItem(LS_TOKEN_KEY, j.token); } catch (e) {}
                    return j.token;
                }
                if (onFail) onFail('小智游客登录失败（HTTP ' + r.status + (j && j.error ? '：' + j.error : '') + '）'
                    + (r.status === 503 ? '。游客名额已满，可重启小智服务释放名额，或注册账号登录' : ''));
            } catch (e) {
                log('游客登录失败：', e);
                if (onFail) onFail('无法连接小智服务器 ' + XiaoZhiVoice.SERVER_BASE + '（' + (e && e.message ? e.message : e) + '）。若宠物页面不在该服务器同源下，浏览器会拦截跨域请求');
            }
            return '';
        }

        async function getSession(token) {
            try {
                const ctrl = new AbortController();
                const fto = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, XiaoZhiVoice.FETCH_TIMEOUT_MS);
                let r;
                try {
                    r = await fetch(apiUrl('/ai/sessions'), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
                        credentials: 'include',
                        body: JSON.stringify({ title: '桌宠小智', model: 'xiaozhi' }),
                        signal: ctrl.signal
                    });
                } finally { clearTimeout(fto); }
                const j = await r.json();
                if (j && j.success && j.session && j.session.id) return j.session.id;
            } catch (e) { log('创建会话失败：', e); }
            return '';
        }

        function voiceUrl(token) {
            let proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
            let host = location.host;
            try {
                const u = new URL(XiaoZhiVoice.SERVER_BASE);
                proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
                host = u.host;
            } catch (e) {}
            const q = 'sessionId=' + encodeURIComponent(sessionId || '') + (token ? '&token=' + encodeURIComponent(token) : '');
            return proto + '//' + host + XiaoZhiVoice.API_PREFIX + '/ai/xiaozhi/voice?' + q;
        }

        function sendPcm(frame) {
            if (!ws || ws.readyState !== WebSocket.OPEN || !recording) return;
            const n = frame.length;
            const buf = new ArrayBuffer(n * 2);
            const view = new DataView(buf);
            for (let i = 0; i < n; i++) {
                let s = frame[i];
                if (!isFinite(s)) s = 0;
                if (XiaoZhiVoice.XZ_MIC_GAIN !== 1.0) s = s * XiaoZhiVoice.XZ_MIC_GAIN;   // 软件增益（XZ_MIC_GAIN，默认 1.0 不动）
                if (s > 1) s = 1; else if (s < -1) s = -1;      // 削波保护，避免爆音
                let v = (s < 0 ? s * 0x8000 : s * 0x7FFF) | 0;
                // 对齐 ESP32：I2S 麦克风拔掉后数据线浮动，始终带着低能量噪声底——服务端 ASR 对
                // 噪声会吐幻觉短词（"嗯/啊"）走完 LLM 流程（小智回"你想说什么"），对纯数字静音却
                // 返回空结果导致服务端死寂（拔麦场景高比例失败即此因）。
                // 给零样本注入 ±1 LSB 稀疏抖动（数字音频标准 dither 技巧）复刻硬件噪声底；
                // 正常语音幅度远大于 1 LSB，无感。XZ_DITHER=false 可关闭。
                if (XiaoZhiVoice.XZ_DITHER && v === 0 && Math.random() < 0.1) v = Math.random() < 0.5 ? -1 : 1;
                view.setInt16(i * 2, v, true);
            }
            try { ws.send(buf); } catch (_) {}
        }

        // ESP32 对齐：WS 与麦克风双就绪才发送 cmd:start（listen 与音频流同步，消灭静默窗）
        function maybeSendStart() {
            if (cmdStartSent || !wsOpen || !firstFrameSeen || !recording) return;
            cmdStartSent = true;
            started = true;
            try { ws.send(JSON.stringify({ cmd: 'start' })); } catch (_) {}
            playStartBeep(); // 采集真正开始的提示音：听到"嘀"再开口，前半句不再丢
            log('cmd:start 已发送（WS 与麦克风双就绪，音频流与 listen 同步）');
        }

        // 持续对话：服务端开始回复（首个 delta）即立刻锁住上行——停麦并丢弃残余样本，
        // 防止「小智自己的回答被麦克风收回」混进下一轮 ASR（网页 AEC 远弱于 ESP32 裸麦）。
        // 不在此关 WS：回复音频还在下行，由 done → finish 统一收尾。对齐 chat.js xzLockVoiceInput。
        // 彻底关闭麦克风并清除 micOpen 标志。连续对话正常续轮时【不】调用它（麦克风保持常开），
        // 仅 abort/fail/非连续 finish/releaseMic 等"真正结束"时调用。
        function closeMic() {
            try { mic.stop(); } catch (_) {}
            micOpen = false;
        }

        function lockVoiceInput(reason) {
            if (voiceInputLocked) return;
            voiceInputLocked = true;
            recording = false;       // 立刻掐断上行：onMicFrame/sendPcm 以 recording 为准（防回声靠"不发"而非"停麦"）
            if (contIdleTimer) { clearTimeout(contIdleTimer); contIdleTimer = 0; }
            // 持续对话：麦克风保持常开（ESP32 风格），仅停止上行发送即可防回声，不再 mic.stop ——
            // 否则下一轮 start 要再次 getUserMedia/重建采集图，桌面壳环境易挂起（"好使一次又不行"根因）。
            if (!continuous) { try { mic.stop(); } catch (_) {} micOpen = false; }
            log('持续对话：输入已锁定（服务端开始回复）：', reason || 'delta');
        }

        // 持续对话空闲看门狗：开麦后连续 contIdleMs 毫秒没收到任何 stt（即一直没人说话），
        // 自动退出持续对话，避免麦克风一直开着。与 chat.js 的 XZ_CONT_IDLE_MS 行为一致。
        function armContIdle() {
            if (contIdleTimer) clearTimeout(contIdleTimer);
            contIdleTimer = setTimeout(function () {
                contIdleTimer = 0;
                if (!continuous || !active) return;
                log('持续对话空闲超时，自动退出（' + contIdleMs + 'ms 无语音）');
                continuous = false;
                if (recording) { closeMic(); recording = false; }
                onContinuous(false);
                setState('idle');
                reWarm();
            }, contIdleMs);
        }

        // 提示音播放（开始/结束共用）：正弦波 + 淡入淡出包络，无直启直停的点击爆音。
        // 复用麦克风的 AudioContext——这两个时刻（cmd:start / cmd:stop）ctx 必然
        // 已在运行，无需用户手势即可发声，也不新建第二个音频上下文。
        function playBeep(freq, ms) {
            const ctx = mic.getCtx && mic.getCtx();
            if (!ctx || ctx.state !== 'running') return;
            try {
                const dur = ms / 1000;
                const t0 = ctx.currentTime + 0.01;
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                g.gain.setValueAtTime(0, t0);
                g.gain.linearRampToValueAtTime(XiaoZhiVoice.BEEP_GAIN, t0 + 0.012);
                g.gain.setValueAtTime(XiaoZhiVoice.BEEP_GAIN, t0 + Math.max(0.02, dur - 0.03));
                g.gain.linearRampToValueAtTime(0, t0 + dur);
                osc.connect(g);
                g.connect(ctx.destination);
                osc.start(t0);
                osc.stop(t0 + dur + 0.02);
                osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
            } catch (e) { log('提示音播放失败（不影响录音）：', e && e.message); }
        }

        // 开始提示音：cmd:start 发出的那一刻播放一声短"嘀"（默认 880Hz/120ms）。
        // 背景：点按钮后要经过 拿麦克风 → 游客登录/建会话 → 建 WS → 等首帧 才开始采集，
        // 这期间用户一开口，前半句落在采集窗口外被丢掉（"前面的识别不到"）。
        // 听到"嘀"再开口，整句话都落在采集窗口内。
        function playStartBeep() {
            if (!XiaoZhiVoice.BEEP_ON_START || !voice.isEnabled()) return;
            if (continuous && !beepOnContinue && contRounds > 1) return;  // 持续对话后续轮不重复播「嘀」
            playBeep(XiaoZhiVoice.BEEP_FREQ, XiaoZhiVoice.BEEP_MS);
            log('开始提示音已播放（%dHz / %dms）', XiaoZhiVoice.BEEP_FREQ, XiaoZhiVoice.BEEP_MS);
        }

        // 结束提示音：第二次点击结束采集（cmd:stop 发出）时播放一声较低的"咚"
        // （默认 660Hz/150ms），表示音频已提交、等待识别即可，不用反复点按钮。
        // 时序上 mic.stop() 先断采集链、尾帧已补发，此刻发声不会被采进去发给服务端。
        function playStopBeep() {
            if (!XiaoZhiVoice.BEEP_ON_STOP || !voice.isEnabled()) return;
            playBeep(XiaoZhiVoice.STOP_BEEP_FREQ, XiaoZhiVoice.STOP_BEEP_MS);
            log('结束提示音已播放（%dHz / %dms）', XiaoZhiVoice.STOP_BEEP_FREQ, XiaoZhiVoice.STOP_BEEP_MS);
        }

        // 麦克风帧入口（替代直接把 sendPcm 传给 mic.start）：
        //  - WS 未就绪（冷启动窗口：先拿麦再建连，token/会话/建连期间持续在采）：
        //    帧入队暂存，WS open 后按序补发——旧逻辑此处直接 return 静默丢弃，
        //    表现为"服务器久置后第一轮必失败/空回复"（首轮前半句全丢）。
        //  - WS 已就绪：直接发送；首帧到达时顺势触发 maybeSendStart。
        function onMicFrame(frame) {
            if (!firstFrameSeen) firstFrameSeen = true;
            if (!ws || ws.readyState !== WebSocket.OPEN) {
                if (recording) {
                    pendingFrames.push(frame);
                    if (pendingFrames.length > 200) pendingFrames.splice(0, pendingFrames.length - 200); // 4s 硬上限，丢最旧保最新
                }
                return;
            }
            if (pendingFrames.length) {
                for (let i = 0; i < pendingFrames.length; i++) sendPcm(pendingFrames[i]);
                pendingFrames.length = 0;
            }
            sendPcm(frame);
            maybeSendStart();
        }

        function handleEvent(ev) {
            if (ev.type === 'stt') {
                firstRoundDone = true;          // 链路已跑通，后续轮次恢复秒级失败反馈
                if (contIdleTimer) { clearTimeout(contIdleTimer); contIdleTimer = 0; } // 听到语音 → 取消空闲看门狗
                // stt 到达：取消"无识别"超时，转入回复等待看门狗（done/error 到来再清）
                if (wdTag === 'stt' || wdTag === 'reply') clearWd();
                arm('reply', XiaoZhiVoice.WD_REPLY_MS);
                cb.onStt(ev.text || ''); return;
            }
            if (ev.type === 'status') { cb.onStatus(ev.message || (ev.bound != null ? '小智已就绪' : '')); return; }
            if (ev.type === 'delta') {
                fullText += (ev.content || ''); cb.onText(fullText, false);
                // 持续对话：服务端已判定用户说完并开始回复 → 立刻锁麦防回声（对齐 chat.js xzLockVoiceInput）
                if (recording) lockVoiceInput('delta');
                return;
            }
            if (ev.type === 'audio') {
                voice.push(b64ToInt16(ev.data));
                if (!speaking) { speaking = true; cb.onSpeaking(true); }
                return;
            }
            if (ev.type === 'credits') { return; }
            if (ev.type === 'done') {
                if (done) return;   // 收尾窗口内可能收到重复 done，忽略，避免重复 finish
                done = true;
                clearWd();
                if (speaking) { speaking = false; cb.onSpeaking(false); }
                const finalText = ev.fullText || fullText || '';
                if (!finalText.trim()) {
                    // 空回复（无 stt/无 tts，典型是识别失败轮）：
                    // 配置了兜底文案（EMPTY_REPLY_FALLBACK）就随机显示一条，界面不至于
                    // 只剩"…"或空白；未配置则给明确失败提示（旧行为）。
                    if (continuous) { continuous = false; onContinuous(false); } // 空回复：退出持续对话，避免无人说话时无限开麦循环
                    const fb = pickFallback();
                    if (fb) {
                        log('空回复，显示兜底文案：', fb);
                        cb.onText(fb, true);
                    } else {
                        cb.onError('本轮小智没有回复（未识别到有效语音），请重点再说一次');
                    }
                } else {
                    cb.onText(finalText, true);
                }
                // 不再立即 voice.flush()：服务端最后几帧音频常晚于 done 到达，
                // 立刻补静音垫会把静音插在真实语音中间，听感就是"话没说完就停了"。
                // flush 与断连统一交给 finish() 的收尾窗口（TTS_TAIL_MS）处理。
                finish();
                return;
            }
            if (ev.type === 'error') {
                clearWd();
                if (!handshakeRetried && /会话|无权|过期|不存在|禁用|积分/.test(ev.message || '')) {
                    handshakeRetried = true;
                    reconnectFresh();
                    return;
                }
                cb.onError(ev.message || '未知错误'); fail(ev.message || '未知错误'); return;
            }
            if (ev.type === 'verify') return;
        }

        // 统一收尾：任何异常路径都走这里，保证状态彻底复位（按钮不会再卡死）
        function fail(msg) {
            log('fail：', msg);
            clearWd();
            if (contIdleTimer) { clearTimeout(contIdleTimer); contIdleTimer = 0; }
            if (continuous) { continuous = false; onContinuous(false); }
            if (maxTimer) { clearTimeout(maxTimer); maxTimer = 0; }
            active = false; recording = false; sendSuppressed = false; done = false; pendingStop = false; started = false;
            if (speaking) { speaking = false; cb.onSpeaking(false); }
            closeMic();
            voice.stopAll();
            if (ws) {
                try {
                    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cmd: 'abort' }));
                } catch (_) {}
                try { ws.onerror = null; ws.onclose = null; ws.onmessage = null; ws.onopen = null; ws.close(); } catch (_) {}
                ws = null;
            }
            setState('error');
        }

        function finish() {
            clearWd();
            if (maxTimer) { clearTimeout(maxTimer); maxTimer = 0; }
            active = false; recording = false; pendingStop = false; started = false;
            // 持续对话：麦克风保持常开（micOpen 仍为 true），不关闭——下一轮直接复用，
            // 避免重入 getUserMedia/重建采集图导致桌面壳环境卡死（"好使一次又不行"根因）。
            // 非持续：彻底关闭麦克风。
            if (!continuous) closeMic();
            // 收尾窗口（修复"话没说完就停"）：done 后【不立即断连】，留出 TTS_TAIL_MS 让服务端
            // 晚到的尾部分句音频收完。期间只摘掉 onclose/onerror（避免服务端正常断连被报成错误），
            // 但【保留 onmessage】——否则尾部音频根本收不到，这正是"话说到一半断了"的成因。
            // 窗口结束再 flush(补静音垫) 并关闭连接；UI 状态仍立即回到 idle，用户不用多等。
            const tailWs = ws; ws = null;
            if (tailWs) {
                try { tailWs.onclose = null; tailWs.onerror = null; } catch (_) {}
                // 尾巴重叠：done 后立刻并行重连（把 getToken + WS 握手的耗时藏进收尾窗口），
                // 但"麦发送"压到尾巴放完才放开（releaseSend）——既不等腰音被截断，也避免回声被收进下一轮。
                if (continuous && !active) restartContinuous();
                setTimeout(function () {
                    try { voice.flush(); } catch (_) {}
                    try { tailWs.onmessage = null; tailWs.onopen = null; tailWs.close(); } catch (_) {}
                    reWarm();     // 本轮彻底结束，回补常驻热连接
                    releaseSend(); // 尾巴放完：放开麦发送，进入下一轮聆听（对齐 chat.js xzContinuous 分支）
                }, XiaoZhiVoice.TTS_TAIL_MS + contGapMs);
            } else {
                try { voice.flush(); } catch (_) {}
                reWarm();
                if (continuous && !active) restartContinuous();
            }
            if (!continuous) setState('idle');   // 持续对话中不闪 idle，麦克风仍常开
        }

        // 持续对话：自动开启下一轮，并挂"重开看门狗"兜底——第二轮若在 CONT_RESTART_TIMEOUT_MS
        // 内仍未 onWsReady（active 但 wsOpen=false，说明重开挂死），则自愈报错并退出，
        // 绝不"无报错永久卡住"（修复"好使一次又不行"）。
        function restartContinuous() {
            contRestartTimer = setTimeout(function () {
                contRestartTimer = 0;
                if (active && !wsOpen) {
                    cb.onError('连续对话重连超时，已自动退出，请再按一次空格重试');
                    fail('连续对话重开超时');
                }
            }, XiaoZhiVoice.CONT_RESTART_TIMEOUT_MS);
            start(false, true, true);
        }

        // 回补一条常驻预热连接：不补的话本轮结束后连接就没了，下一轮又变成冷启动
        // （用户会再次看到"连接中"，且首轮同样的慢）。失败静默，不影响任何交互。
        function reWarm() {
            if (!XiaoZhiVoice.WARM_CONN || !XiaoZhiVoice.WARM_CONN_KEEP) return;
            if (warmConnWs) return;                 // 已有热连接，不用重复建
            connWarmed = false;
            try { warmConn(); } catch (e) {}
        }

        function abort() {
            log('abort');
            clearWd();
            if (contIdleTimer) { clearTimeout(contIdleTimer); contIdleTimer = 0; }
            if (continuous) { continuous = false; onContinuous(false); }
            if (maxTimer) { clearTimeout(maxTimer); maxTimer = 0; }
            active = false; recording = false; sendSuppressed = false; done = false; pendingStop = false; started = false;
            if (speaking) { speaking = false; cb.onSpeaking(false); }
            closeMic();
            voice.stopAll();
            if (ws) {
                try { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cmd: 'abort' })); } catch (_) {}
                try { ws.onerror = null; ws.onclose = null; ws.onmessage = null; ws.onopen = null; ws.close(); } catch (_) {}
                ws = null;
            }
            setState('idle');
            reWarm();   // 中止后也回补热连接，下一轮仍免握手
        }

        // 结束采集并等待小智回复（第 2 次点击）
        function doStop() {
            if (!recording) return;
            // 连接还没就绪就点了第二次 → 直接取消，不再傻等
            if (!ws || ws.readyState !== WebSocket.OPEN) {
                log('连接未就绪时停止 → 直接取消');
                pendingStop = false;
                cb.onError('还没连上呢，请再说一次～');
                abort();
                return;
            }
            let tail = null;
            try { tail = mic.stop(); } catch (_) {}
            // 尾帧补发：把不足一帧的残余样本发给后端（服务端 _pcmAccum 会继续攒整帧，
            // 尾音不再丢 20ms，对齐 ESP32 固件"尾帧完整"）。
            // ⚠️ 必须在 recording=false 之前补发，否则被 sendPcm 的采集状态检查挡掉
            if (tail && tail.length) sendPcm(tail);
            recording = false;
            if (maxTimer) { clearTimeout(maxTimer); maxTimer = 0; }
            if (speaking) { speaking = false; cb.onSpeaking(false); }

            // 与 ai 聚合页（chat.html）保持同一逻辑：停止即把音频（含静音帧的 ±1 LSB
            // 抖动噪声）交给服务端 ASR 判定，不做本地"说得太短/没听到声音"拦截。
            // 拔麦/无麦克风时服务端会对抖动噪声吐幻觉短词走完 LLM（小智回"你想说什么"），
            // 这是对齐 ESP32 固件的正常表现；本地拦截反而让桌宠"直接听不到声音"。
            // 服务端不回包由 8 秒无 stt 看门狗兜底。
            const st = mic.stats();
            log('本轮音频：', st.seconds.toFixed(2) + 's, rms=' + st.rms.toFixed(4), 'frames=' + st.frames);

            setState('thinking');
            try { ws.send(JSON.stringify({ cmd: 'stop' })); } catch (_) {}
            playStopBeep(); // 结束提示音：听到"咚"表示音频已提交，等待识别即可，不用反复点
            // 对齐 ESP32 固件的秒级失败反馈：8 秒收不到 stt 即判定本轮失败。
            // 收到 stt 后由 handleEvent 转入 reply 看门狗（等 done/error）。
            // 例外：首轮（本页还没成功识别过一次）链路仍在冷启动——服务端 ASR/LLM 头一次
            // 也要热身，8 秒容易把正常请求误杀，用户体感正是"首轮固定卡 8 秒"。
            // 故首轮放宽到 WD_STT_MS_FIRST 并给一句明确提示；收到第一次 stt 后恢复秒级反馈。
            if (!firstRoundDone) { try { cb.onStatus('首轮热身中，稍等一下～'); } catch (e) {} }
            arm('stt', firstRoundDone ? XiaoZhiVoice.WD_STT_MS : XiaoZhiVoice.WD_STT_MS_FIRST);
        }

        function reconnectFresh() {
            if (ws) { try { ws.onerror = null; ws.onclose = null; ws.onopen = null; ws.onmessage = null; ws.close(); } catch (_) {} ws = null; }
            cachedToken = '';
            try { localStorage.removeItem(LS_TOKEN_KEY); } catch (e) {}
            // 同源时顺带清掉可能已过期的 cookie token，避免重连又拿到同一个坏 token
            try {
                if (sameOrigin()) document.cookie = 'ai_token=; Max-Age=0; path=/';
            } catch (e) {}
            clearSessionPair();
            start(true);
        }

        // 本轮连接的四个事件：冷建与"复用预热连接"共用同一套语义，避免两条路径行为分叉。
        function attachWsHandlers() {
            ws.onmessage = (ev) => {
                // 注意：不再清除 'first'（已移除该看门狗——录音期间服务端本就不发下行消息，
                // 旧逻辑 15s 无消息即判失败会把正常长录音杀掉）；stt/reply 由 handleEvent 精控
                if (wdTag === 'handshake') clearWd();
                let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
                handleEvent(m);
            };
            ws.onerror = () => {
                if (!active) return;
                if (!handshakeRetried) { handshakeRetried = true; reconnectFresh(); return; }
                cb.onError('语音连接出错（' + (XiaoZhiVoice.SERVER_BASE || location.host) + '），请确认小智服务已开启且网络可达');
                fail('语音连接出错');
            };
            ws.onclose = () => {
                if (active && !done) { cb.onError('语音连接已断开'); fail('语音连接已断开'); }
            };
            ws.onopen = () => { onWsReady(); };
        }

        // 连接就绪后的统一流程：新建连接的 onopen 到达时调用；复用预热连接时（已 OPEN）直接调用。
        function onWsReady() {
            if (!active) { try { ws.close(); } catch (_) {} return; }
            // 每轮（含连续对话自动重开的第 2/N 轮）都给可见反馈，便于确认"重开是否真的连上了"
            if (continuous) { try { cb.onStatus('已连接，直接说话～（第 ' + contRounds + ' 轮）'); } catch (e) {} }
            // 连点两次：连接刚就绪用户就点了停止 → 干净取消
            if (pendingStop) {
                pendingStop = false;
                cb.onError('还没开始录呢，请再说一次～');
                abort();
                return;
            }
            wsOpen = true;
            if (contRestartTimer) { clearTimeout(contRestartTimer); contRestartTimer = 0; }  // 重开成功，取消自愈看门狗
            // 冷启动补发：麦克风先于 WS 启动期间采集的帧按序发出。
            // （服务端 sendAudioFrame 对未就绪连接也会入队、listen start 后由帧泵补发，双保险）
            if (pendingFrames.length) {
                log('冷启动补发 %d 帧（WS 就绪前采集）', pendingFrames.length);
                for (let i = 0; i < pendingFrames.length; i++) sendPcm(pendingFrames[i]);
                pendingFrames.length = 0;
            }
            // 对齐 ESP32 固件：listen start 必须与音频流同步——WS 就绪且麦克风已泵出
            // 首帧才发 cmd:start。旧逻辑 WS 一 open 就发，麦克风可能还没采到音频，
            // listen 激活后 2s 无音频即被服务端 1005 断连，用户前半句发到死连接被丢。
            maybeSendStart();
            // 尾巴重叠模式：重连已就绪但"麦发送"压到尾巴放完才放开，这里先不切 recording 状态、
            // 也不起空闲看门狗（否则会在尾巴播放期间误判"超时退出"）；放开由 releaseSend 统一处理。
            if (!sendSuppressed) {
                setState('recording');
                if (continuous) armContIdle();
                armCaptureHealth();
            }
            // 单次录音上限（无论是否重叠都计）
            if (maxTimer) clearTimeout(maxTimer);
            maxTimer = setTimeout(function () { maxTimer = 0; onWatchdog('maxrec'); }, XiaoZhiVoice.MAX_RECORD_SEC * 1000);
        }

        // 采集健康检查：限定时间内必须泵出第一帧，否则判定麦克风没工作
        function armCaptureHealth() {
            const t0 = Date.now();
            const chk = setInterval(function () {
                if (!active || !recording) { clearInterval(chk); return; }
                if (mic.stats().frames > 0) {
                    clearInterval(chk);
                    log('采集已启动，首帧 +' + (Date.now() - t0) + 'ms');
                    return;
                }
                if (Date.now() - t0 > XiaoZhiVoice.WD_CAPTURE_MS) {
                    clearInterval(chk);
                    cb.onError('麦克风没有采集到声音，请检查麦克风权限后重试');
                    fail('采集未启动');
                }
            }, 200);
        }

        // 尾巴重叠模式专用：重连在收尾窗口内已就绪，但"麦发送"被压住；待尾巴放完（finish 收尾窗口）
        // 调用本函数放开 recording，立刻进入下一轮聆听，把"重连耗时"完全隐藏在尾巴播放里。
        function releaseSend() {
            if (!active || !sendSuppressed) return;   // 期间已被中止/非重叠轮，不动作
            sendSuppressed = false;
            recording = true;
            maybeSendStart();                          // 双就绪则立刻发 cmd:start，进入聆听
            setState('recording');
            if (continuous) armContIdle();             // 空闲看门狗从"真正开始聆听"起算
            armCaptureHealth();
            if (XiaoZhiVoice.DEBUG) log('releaseSend：尾巴结束，麦发送已放开');
        }

        async function start(isRetry, cont, tailMode) {
            try {
            if (active) return;
            if (typeof cont === 'boolean') continuous = cont;   // 持续对话模式随入口决定
            if (continuous && !isRetry) contRounds++;            // 新开一轮（非 token 重试）才计数
            active = true;
            // 尾巴重叠模式（done 后立即并行重连，但压住"麦发送"直到尾巴放完再放开，避免回声被收进下一轮）
            sendSuppressed = !!tailMode;
            recording = sendSuppressed ? false : true;
            done = false; pendingStop = false;
            wsOpen = false; firstFrameSeen = false; cmdStartSent = false; pendingFrames = [];
            fullText = ''; speaking = false; voiceInputLocked = false;
            handshakeRetried = !!isRetry;
            if (continuous) { try { cb.onStatus('正在连接小智…（第 ' + (contRounds || 1) + ' 轮）'); } catch (e) {} }
            setState('connecting');
            arm('handshake', XiaoZhiVoice.WD_HANDSHAKE_MS);   // 麦克风授权 + 建连的总超时

            // ① 与 ②【并行】发起：拿麦克风与取 token/会话互不依赖。
            //    旧逻辑是串行 await（先等麦克风就绪，才开始走网络鉴权），首轮最慢的一段
            //    ——等用户点"允许"、设备枚举——期间网络请求完全空转，白等好几秒。
            //    并行后这段时间被鉴权请求占满；建连（③）仍等两者都就绪，时序语义不变。
            let micFailed = null;
            let tokenErr = '';
            // 每轮都重新 mic.start：createMic 已缓存 getUserMedia 的 stream，重复 start 不会再次弹授权/重申请，
            // 仅停掉旧采集图、用同一 stream 重建图——稳定且保留"麦克风常开"体验；同时每轮都会重新 keepAlive，
            // 杜绝"连续对话第 2 轮跳过重开 → 采集图被 45s 空闲销毁后无法重建"的静默卡死（无报错、无反应）。
            const micP = mic.start(onMicFrame).then(function () { micOpen = true; }, function (err) { micFailed = err; });
            const authP = ensureAuth(isRetry, function (m) { tokenErr = m; }).catch(function () { return ''; });

            await micP;
            if (micFailed) {
                cb.onError('无法访问麦克风：' + (micFailed && micFailed.message ? micFailed.message : micFailed));
                fail('麦克风不可用');
                return;
            }
            if (!active) { closeMic(); return; }   // 期间已被取消（下一轮 start 会重新 mic.start，不需保留）

            const token = await authP;
            if (!token) {
                cb.onError(tokenErr || '小智服务器连接失败：无法获取访问令牌');
                fail('token 获取失败');
                return;
            }
            if (!active) { closeMic(); return; }

            // ③ 建连接：优先复用页面加载时预热的常驻连接（首轮免握手，不再长时间停在"连接中"），
            //    没有热连接（token 轮换 / 刚被服务端踢掉 / 预热还没建好）才走原来的冷建路径。
            let url;
            try { url = voiceUrl(token); } catch (e) { cb.onError('语音地址错误'); fail('url'); return; }
            const warm = takeWarmConn(url);
            if (warm) {
                ws = warm;
                attachWsHandlers();
                onWsReady();          // 连接已经是 OPEN，直接进入"就绪"流程
                return;
            }
            try { ws = new WebSocket(url); }
            catch (err) { cb.onError('无法建立语音连接'); fail('new WebSocket'); return; }
            ws.binaryType = 'arraybuffer';
            attachWsHandlers();
            } catch (startErr) {
                log('start 执行异常：', startErr);
                try { cb.onError('启动对话失败：' + (startErr && startErr.message ? startErr.message : startErr)); } catch (_) {}
                try { fail('start 异常'); } catch (_) {}
            }
        }

        // 点击式交互：
        //   持续对话进行中 → 再点一次 = 结束持续对话（无论正在聆听还是正在回复）
        //   非持续 → 第 1 次点击=开始录音；第 2 次点击=结束采集、继续接收小智回答
        // 任何状态下再点一次都一定会"有反应"（旧版连接/思考中会被静默吞掉，是"没反应"的元凶之一）
        // 一键开关「持续对话」（ESP32 风格）：第一次按下=开始（麦克风常开、说完自动识别、一轮接一轮）；
        // 再次按下=结束持续对话。与参考 /z/ai chat.js 的麦克风按钮语义完全一致。
        function toggle() {
            // 持续对话进行中（continuous 为真即代表有一个持续会话在跑：无论当前是聆听中、回复中、
            // 还是两轮之间的收尾窗口）→ 一键结束。先落 continuous=false，避免 finish() 收尾窗口
            // 又把下一轮顶起来（否则会双开会话）。
            if (continuous) {
                continuous = false;
                onContinuous(false);
                abort();          // 干净退出：断连接、停麦克风、复位状态（对 null ws 安全）
                return;
            }
            // 异常残留态（非持续却仍 active/recording，理论上不会到这）：直接复位
            if (active || recording) { abort(); return; }
            // 空闲 → 进入持续对话（麦克风常开，一轮接一轮，说完自动识别、自动开下一轮）
            contRounds = 0;
            if (contModeDefault) onContinuous(true);   // 进入持续对话：通知 UI
            const sp = start(false, contModeDefault);
            if (sp && sp.catch) sp.catch(function (err) {
                console.error('[小智] 启动对话异常：', err);
                try { cb.onError('启动语音出错：' + (err && err.message ? err.message : err)); } catch (_) {}
            });
        }

        return {
            toggle,
            start,
            stop: doStop,
            abort,
            // 持续对话（ESP32 风格）：setContinuous(true) 开启麦克风常开、一轮接一轮；
            // 之后每次点击 = 结束持续对话。也可通过 create({ continuous: true }) 默认开启。
            setContinuous: function (v) {
                v = !!v;
                if (v === continuous) return;
                continuous = v;
                if (v) contRounds = 0;
                onContinuous(v);
                if (!v && active && recording) abort();   // 关闭时若正在聆听则立即收尾
            },
            isContinuous: function () { return continuous; },
            // 新增：手动预热（鉴权 + 麦克风）。页面加载/首次交互会自动调用，
            // 外部（如 pet.js 想更早预热）也可主动调；重复调用幂等，失败静默。
            warmup: function () { warmOnce(); },
            setAutoVoice: function (v) { voice.setEnabled(v); },
            isAutoVoice: function () { return voice.isEnabled(); },
            resume: function () { voice.resume(); },
            // 新增：手动释放麦克风（如切到后台、用户主动停止）
            releaseMic: function () { closeMic(); },
            // 新增：调试用，返回当前内部状态
            debugState: function () {
                return { active, recording, done, started, continuous, contArmed: !!contIdleTimer, ws: ws ? ws.readyState : -1, wd: wdTag, st: mic.stats() };
            }
        };
    };

    window.XiaoZhiVoice = XiaoZhiVoice;
})();
