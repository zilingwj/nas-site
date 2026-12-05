    (function() {
        'use strict';

        const pet = document.getElementById('desktopPet');
        if (!pet) return;
        const bubble = document.getElementById('petBubble');
        const sprite = document.getElementById('petSprite');

        const SPRITE_DIR = 'desktop-pet-sprites';
        const STATES = {
            idle:  ['idle/frame_1.webp',  'idle/frame_2.webp',  'idle/frame_3.webp',  'idle/frame_4.webp'],
            walk:  ['walk/frame_1.webp',  'walk/frame_2.webp',  'walk/frame_3.webp',  'walk/frame_4.webp'],
            sleep: ['sleep/frame_1.webp', 'sleep/frame_2.webp', 'sleep/frame_3.webp', 'sleep/frame_4.webp'],
            sit:   ['sit/frame_1.webp',   'sit/frame_2.webp',   'sit/frame_3.webp',   'sit/frame_4.webp'],
            happy: ['happy/frame_1.webp', 'happy/frame_2.webp', 'happy/frame_3.webp', 'happy/frame_4.webp'],
            drag:  ['drag/frame_1.webp',  'drag/frame_2.webp',  'drag/frame_3.webp',  'drag/frame_4.webp'],
            wave:  ['wave/frame_1.webp',  'wave/frame_2.webp',  'wave/frame_3.webp',  'wave/frame_4.webp'],
            run:    ['run/frame_1.webp',     'run/frame_2.webp',     'run/frame_3.webp',     'run/frame_4.webp'],
            eat:    ['eat/frame_1.webp',     'eat/frame_2.webp',     'eat/frame_3.webp',     'eat/frame_4.webp'],
            think:  ['think/frame_1.webp',   'think/frame_2.webp',   'think/frame_3.webp',   'think/frame_4.webp'],
            play:   ['play/frame_1.webp',    'play/frame_2.webp',    'play/frame_3.webp',    'play/frame_4.webp'],
            shy:    ['shy/frame_1.webp',     'shy/frame_2.webp',     'shy/frame_3.webp',     'shy/frame_4.webp'],
            angry:  ['angry/frame_1.webp',   'angry/frame_2.webp',   'angry/frame_3.webp',   'angry/frame_4.webp'],
            stretch:['stretch/frame_1.webp', 'stretch/frame_2.webp', 'stretch/frame_3.webp', 'stretch/frame_4.webp'],
            wavebye:['wavebye/frame_1.webp', 'wavebye/frame_2.webp', 'wavebye/frame_3.webp', 'wavebye/frame_4.webp'],
            peek:  ['peek/frame_1.webp',  'peek/frame_2.webp',  'peek/frame_3.webp',  'peek/frame_4.webp'],   // 扒窗专用：手扒窗沿→探眼→探头→惊讶
            music: ['happy/frame_1.webp', 'happy/frame_2.webp', 'happy/frame_3.webp', 'happy/frame_4.webp'], // 随音乐跳舞（复用 happy 素材）
            approach: ['walk/frame_1.webp', 'walk/frame_2.webp', 'walk/frame_3.webp', 'walk/frame_4.webp']     // 走向窗边阶段保持走路动作（真正扒窗用 peek）
        };

        // 预加载所有精灵帧，避免播放/切状态时实时解码造成卡顿
        const _spriteCache = {};
        (function preloadSprites() {
            const list = [];
            for (const st in STATES) { STATES[st].forEach(function (rel) { list.push(rel); }); }
            list.forEach(function (rel) {
                const url = SPRITE_DIR + '/' + rel;
                if (_spriteCache[url]) return;
                const img = new Image();
                img.decoding = 'async';
                img.src = url;                                   // 提前发起加载
                if (img.decode) img.decode().catch(function () {});  // 提前解码，播放时不再卡
                _spriteCache[url] = img;
            });
        })();

        // 各状态动画帧间隔（ms）：越安静的动作节奏越慢
        const FRAME_INTERVALS = { idle: 320, walk: 160, sit: 420, sleep: 520, happy: 140, drag: 200, wave: 200, music: 150, approach: 160, peek: 340, run: 130, angry: 180, eat: 300, play: 170, shy: 350, stretch: 260, think: 420, wavebye: 220 };
        // 光遇主题文案
        const CLICK_MSGS = ['今天的烛火收集了吗？', '带我去云野看日落吧~', '小心暮土的冥龙！', '累了就回遇境歇一歇~', '想去霞谷滑冰！', '♪~', '先祖在等你哦'];
        const WALK_MSGS = ['去那边看看~', '这边有烛火！', '跟紧我呀'];
        const SLEEP_MSG = '梦见飞过云野了... zzz';
        // 新动作文案
        const RUN_MSGS = ['冲呀——', '那边有光！', '追风去咯~'];
        const EAT_MSGS = ['开饭啦，苹果好甜~', '咔嚓咔嚓，补充光之能量'];
        const THINK_MSGS = ['唔…烛火放哪儿了呢', '让我想想…', '冥龙为什么总在暮土？'];
        const PLAY_MSGS = ['一起玩呀！', '接住我~', '蹦蹦跳跳真开心'];
        const SHY_MSGS = ['别、别戳我啦~', '你再戳我要脸红了'];
        const ANGRY_MSGS = ['哼！不理你了！', '戳够了没有！', '我要生气啦！'];
        const STRETCH_MSGS = ['伸个懒腰，元气满满~', '哈——睡得真香'];
        const WAVEBYE_MSGS = ['下次再来找我玩哦~', '拜拜，路上小心~'];
        let _pokeCount = 0, _lastPokeTs = 0;   // 连戳计数：3 次害羞、5 次生气
        const INIT_POS = 80;

        let posX = INIT_POS, posY = 0;   // 桌宠二维坐标（left/top）
        let dir = 1;
        let speed = 40;
        let mode = 'wave';          // 开机先挥手问候
        let modeUntil = 0;
        let lastTs = 0;
        let frameIdx = 0;
        let lastFrameTs = 0;
        let dragging = false;
        let moved = false;
        let activePointerId = null;   // 当前拖拽指针 id，失焦兜底时用于安全释放
        let downX = 0, downY = 0, startPos = 0, startPosY = 0;
        let target = null;          // 自动行走目标点 {x, y}
        let teaseWin = null;        // 当前要调皮挪动的窗口
        let lastTeaseTs = -999999;  // 上次调皮时间（冷却用）
        let lastUserActive = performance.now();  // 用户最近操作（干扰前检查）

        // 初始化竖直坐标：覆盖 CSS 的 bottom，改用 top 控制二维移动
        (function initPetPos() {
            const r = pet.getBoundingClientRect();
            posX = r.left; posY = r.top;
            pet.style.bottom = 'auto';
            pet.style.left = posX + 'px';
            pet.style.top = posY + 'px';
        })();

        // ===== 新增：拖拽物理 / 自动巡视 / 情绪系统 =====
        let flying = false;            // 是否处于“被扔出”的飞行状态
        let flyVel = 0;                // 飞行水平速度 px/s
        let flyBounce = 0;             // 飞行竖直弹跳幅度 px
        let lastMoveX = 0, lastMoveTs = 0;     // 计算松手时的抛掷速度
        let wanderTarget = null;       // 自动巡视：目标图标中心 x
        let lastInteract = performance.now();  // 最近一次互动时间（情绪用）
        let mood = 0.6;                // 心情值 0..1（图标多→升，久不理→降）
        let boredShown = false;        // 是否已展示过“无聊打哈欠”
        let _iconCache = [];           // 桌面图标中心坐标缓存
        let _iconCacheTs = 0;
        // 昼夜作息 / 天气联动 状态
        let nightMode = false;         // 是否处于“夜晚该睡觉”状态
        let nightWakeUntil = 0;        // 夜里用户摸/拖宠物后临时清醒的截止时间
        let nightAnnounced = false;    // 本次夜晚是否已说过"去睡"
        let drowsyAnchor = null;       // 夜晚犯困发呆的锚点（屏幕角落位置）
        let drowsyTarget = null;       // 角落内随机小目标，用于小幅游走
        let _drowsyYawnUntil = 0;      // 下次打哈欠的时间戳
        // 凑近偷看（扒窗户）状态
        let approachPhase = 'walk';    // walk(先溜到任务栏后藏好) | rise(升起探头) | hold(停留) | retreat(退回)
        let approachHoldUntil = 0;     // 停留结束时间戳
        const APPROACH_RISE_MIN = 110; // 升起/下降最小速度 px/s（实际速度按距离自适应，见下方 riseSpeed）
        // peek 素材是"没有下半身"的扒窗图：画面底边就是窗沿线。
        // 所以不能再按容器高度比例定位（那样角色会整体沉到页面任务栏后面被挡掉一大半），
        // 必须按"窗沿线"来反推容器坐标 —— 以下数值由素材像素实测得出。
        const PEEK_SILL = [0.8813, 0.7847, 0.8779, 0.8169];  // 各帧窗沿线在素材高度中的位置(0~1)
        const PEEK_SILL_REF = 0.8402;                        // 基准窗沿线（各帧均值），逐帧补偿对齐到它
        const PEEK_TOP = 0.173;                              // 最高一帧的角色顶部（算"完全藏起来"用）
        const PEEK_HIDE_GAP = 10;                            // 藏好后角色顶部再往任务栏里缩进 px
        // 页面任务栏（mac 是悬浮 Dock，win 是底部整条）的上沿：扒窗时"窗沿线"对齐到这里
        function taskbarTop() {
            const bar = document.getElementById('mainTaskbar') || document.querySelector('.taskbar');
            if (bar) { const t = bar.getBoundingClientRect().top; if (t > 0) return t; }
            return window.innerHeight - 48;
        }
        // 扒窗几何：容器是"以中心为原点"的多级缩放（.pet-body 放大 s，容器再乘 petScale），
        // 视觉上窗沿线离容器顶部的距离 ≠ 容器高度比例，必须按缩放后的实际距离反推。
        function peekGeom() {
            const H = pet.offsetHeight || 96;
            const s = Math.max(2.2, Math.min(3.8, window.innerHeight / 420));
            const m = s * (petScale || 1);                              // 总放大倍数
            const sillY = taskbarTop() + 1;                             // 窗沿线贴任务栏上沿（+1 避免留缝）
            const sillSink = H / 2 + (PEEK_SILL_REF * H - H / 2) * m;   // 窗沿线到容器顶部的视觉距离
            const topSink = H / 2 + (PEEK_TOP * H - H / 2) * m;         // 角色最高点相对容器顶部（负值=在容器上方）
            return {
                m: m,
                topSink: topSink,                               // 角色头顶相对容器顶部（负数=在容器上方），气泡用
                peekY: sillY - sillSink,                        // 探头位：窗沿线正好落在任务栏上沿
                fromY: sillY + PEEK_HIDE_GAP - topSink,         // 藏好位：角色刚好看不见
                leaveY: window.innerHeight - topSink + 10       // 完全退到屏幕外
            };
        }
        // 调皮挪图标状态
        let prankIcon = null;         // 当前被宠物搬动的图标元素
        let prankFromX = 0, prankFromY = 0, prankToX = 0, prankToY = 0;
        let prankStartTs = 0;
        const PRANK_DUR = 650;        // 搬动图标动画时长 ms
        let lastPrankTs = -999999;    // 上次调皮挪图标时间（冷却用）
        const DROWSY_SPEED = 12;       // 犯困发呆时缓慢游走速度
        let _lastWeatherCheck = 0;     // 上次检查天气节流
        let _weatherType = null;       // 当前天气类型（与天气面板 icon 一致）
        // 情绪指示小圆点（保留引用用于取色，本体不再显示，改在菜单里以文本呈现）
        const moodDot = document.createElement('div');
        moodDot.className = 'pet-mood';
        moodDot.style.display = 'none';
        pet.appendChild(moodDot);
        // 天气小图标（头顶显示，随天气变化）
        const weatherDot = document.createElement('div');
        weatherDot.className = 'pet-weather';
        weatherDot.style.display = 'none';
        pet.appendChild(weatherDot);
        // 菜单按钮（⋮），点击打开宠物设置菜单
        const menuBtn = document.createElement('button');
        menuBtn.className = 'pet-menu-btn';
        menuBtn.title = '宠物菜单';
        menuBtn.setAttribute('type', 'button');
        menuBtn.innerHTML = '⋮';
        menuBtn.style.display = 'none';   // 已迁移到任务栏入口，隐藏头顶三点按钮
        pet.appendChild(menuBtn);

        // 宠物大小（菜单内调整，localStorage 记忆；作用于整个桌宠容器，不干扰各状态自身的旋转/缩放）
        let petScale = 1;
        try { petScale = Math.max(0.5, Math.min(2.5, parseFloat(localStorage.getItem('petScale')) || 1)); } catch (e) {}
        function setPetScale(v) {
            petScale = Math.max(0.5, Math.min(2.5, Math.round((v || 1) * 100) / 100));
            try { localStorage.setItem('petScale', String(petScale)); } catch (e) {}
            pet.style.setProperty('--pet-scale', petScale);
        }
        setPetScale(petScale);
        // 给容器挂上带缩放的 transform；之后各种旋转/弹跳都在此基础上叠加，缩放不会丢失
        pet.style.transform = 'scale(var(--pet-scale))';

        const WEATHER_EMOJI = {
            sunny: '☀', partly: '⛅', overcast: '☁', fog: '🌫',
            rain: '🌧', snow: '❄', thunder: '⛈', moon: '🌙'
        };
        function updateWeatherDot() {
            const t = getWeatherType();
            _weatherType = t;
            if (!t || nightMode || mode === 'drowsy') { weatherDot.style.display = 'none'; return; }
            weatherDot.style.display = 'block';
            weatherDot.textContent = WEATHER_EMOJI[t] || WEATHER_EMOJI.sunny;
        }

        // 昼夜判断：22:00 - 次日 6:00 视为夜晚
        function isNight() { const h = new Date().getHours(); return h >= 22 || h < 6; }

        // 犯困发呆：在角落锚点附近随机选一个小目标点（小幅游走用）
        function pickDrowsyTarget() {
            if (!drowsyAnchor) return null;
            const b = bounds();
            let tx = drowsyAnchor.x + (Math.random() * 80 - 40);
            let ty = drowsyAnchor.y + (Math.random() * 50 - 25);
            tx = Math.min(b[1], Math.max(b[0], tx));
            ty = Math.min(b[3], Math.max(b[2], ty));
            return { x: tx, y: ty };
        }

        // 天气类型：优先用天气脚本暴露的最新值，否则读项目天气缓存
        // 返回与天气面板一致的 icon 名：sunny/partly/overcast/fog/rain/snow/thunder/moon
        function getWeatherType() {
            try {
                if (window.currentWeatherType) return window.currentWeatherType;
                const keys = ['lingyunWeatherCacheMac', 'lingyunWeatherCacheWin'];
                for (let i = 0; i < keys.length; i++) {
                    const c = JSON.parse(localStorage.getItem(keys[i]) || 'null');
                    const cur = c && c.weather && c.weather.current;
                    const code = cur && cur.weather_code;
                    const isDay = cur && cur.is_day;
                    if (code != null) {
                        if ([51,53,55,56,57,61,63,65,66,67,80,81,82].indexOf(code) >= 0) return 'rain';
                        if ([71,73,75,77,85,86].indexOf(code) >= 0) return 'snow';
                        if ([95,96,99].indexOf(code) >= 0) return 'thunder';
                        if ([45,48].indexOf(code) >= 0) return 'fog';
                        if (code === 3) return 'overcast';
                        if (code === 2) return 'partly';
                        if ((code === 0 || code === 1) && !isDay) return 'moon';
                        if (code === 0 || code === 1) return 'sunny';
                    }
                }
            } catch (e) {}
            return null;
        }

        function bounds() {
            const h = pet.offsetHeight;
            return [8, window.innerWidth - pet.offsetWidth - 8, 56, window.innerHeight - h - 96];
        }

        // 读取桌面图标中心坐标 {x, y}（优先用 js 暴露的接口，带 1s 缓存兜底）
        function getIconPoints() {
            const now = performance.now();
            if (now - _iconCacheTs < 1000) return _iconCache;
            _iconCacheTs = now;
            const arr = [];
            try {
                if (typeof window.getDesktopIconCenters === 'function') {
                    const r = window.getDesktopIconCenters();
                    if (r && r.length) return (_iconCache = r.map(function (x) {
                        return (typeof x === 'object' && x.x != null) ? x : { x: x, y: window.innerHeight - 150 };
                    }));
                }
            } catch (e) { /* 忽略 */ }
            document.querySelectorAll('.desktop-icon').forEach(function (el) {
                const rc = el.getBoundingClientRect();
                arr.push({ x: rc.left + rc.width / 2, y: rc.top + rc.height / 2 });
            });
            return (_iconCache = arr);
        }
        // 读取当前桌面窗口（排除最大化/正在被用户拖动的），返回 {x, y, el, rect}
        function getWindows() {
            const arr = [];
            document.querySelectorAll('.window').forEach(function (el) {
                if (el.classList.contains('maximized')) return;
                if (el.classList.contains('dragging')) return;
                const rc = el.getBoundingClientRect();
                if (rc.width === 0) return;
                arr.push({ x: rc.left + rc.width / 2, y: rc.top + rc.height / 2, el: el, rect: rc });
            });
            return arr;
        }
        // 记录一次互动（点击/拖拽/看图标等）：重置无聊计时并提升心情
        function noteInteract(boost) {
            lastInteract = performance.now();
            boredShown = false;
            mood = Math.min(1, mood + (boost || 0.06));
        }

        // 朝向：素材默认朝向表（walk 素材朝左、run 素材朝右），移动方向相反时水平镜像；其余状态恢复正面
        const STATE_FACING = { walk: 'left', run: 'right' };
        function applyFacing() {
            if (!sprite) return;
            const f = STATE_FACING[mode];
            if (!f) { sprite.style.transform = ''; return; }
            const flip = (f === 'left' && dir === 1) || (f === 'right' && dir === -1);
            sprite.style.transform = flip ? 'scaleX(-1)' : '';
        }

        function updateSprite(ts) {
            if (!sprite) return;
            // 扒窗（approach）专用 peek 素材：乒乓式播放，人物完全出现后停住不乱动
            //   升起 rise：1→2→3→4 正放（一级级从任务栏后爬上来），到最后一帧停住
            //   探头 hold：保持最后一帧不动（完全露出后动作要小，避免在窗沿上下跳）
            //   退回 retreat：4→3→2→1 倒放（一点点缩回去），到最小帧停住
            if (mode === 'approach') {
                const pf = STATES.peek;
                const n = pf.length;
                const pInt = FRAME_INTERVALS.peek || 340;
                if (ts - lastFrameTs >= pInt) {
                    lastFrameTs = ts;
                    if (approachPhase === 'retreat') frameIdx = Math.max(0, frameIdx - 1);   // 倒放缩回，到最小帧停住
                    else frameIdx = Math.min(n - 1, frameIdx + 1);                            // rise/hold 正向补到最后一帧后停住
                    sprite.src = (_spriteCache[SPRITE_DIR + '/' + pf[frameIdx]] || {}).src || (SPRITE_DIR + '/' + pf[frameIdx]);
                }
                return;
            }
            const frames = STATES[mode] || STATES.idle;
            const interval = FRAME_INTERVALS[mode] || 320;
            if (ts - lastFrameTs >= interval) {
                lastFrameTs = ts;
                frameIdx = (frameIdx + 1) % frames.length;
                sprite.src = (_spriteCache[SPRITE_DIR + '/' + frames[frameIdx]] || {}).src || (SPRITE_DIR + '/' + frames[frameIdx]);
            }
        }

        function say(text, dur) {
            bubble.textContent = text;
            bubble.classList.add('show');
            clearTimeout(say._t);
            say._t = setTimeout(() => bubble.classList.remove('show'), dur || 2000);
        }

        // ===== 灵云AI 驱动桌宠文案（弱AI够用，带本地兜底）=====
        let PET_AI_ON = true;
        try { PET_AI_ON = localStorage.getItem('petAIOn') !== '0'; } catch (e) {}
        let NIGHT_OFF = false;        // 关闭后夜晚不再自动去角落犯困（方便测试）
        try { NIGHT_OFF = localStorage.getItem('petNightOff') === '1'; } catch (e) {}

        // 桌宠行为开关（存 localStorage，跨刷新记忆）
        let LOCK_WINDOW = false;   // 禁止宠物调皮挪窗口（不影响用户自己拖窗口）
        let LOCK_ICON = false;     // 禁止宠物调皮挪图标（不影响用户自己拖图标）
        let PET_HIDDEN = false;    // 隐藏自己
        try { LOCK_WINDOW = localStorage.getItem('petLockWindow') === '1'; } catch (e) {}
        try { LOCK_ICON = localStorage.getItem('petLockIcon') === '1'; } catch (e) {}
        try { PET_HIDDEN = localStorage.getItem('petHidden') === '1'; } catch (e) {}

        // ===== 小智AI 语音（任务栏按钮 / 空格键 = 一键开关持续对话）=====
        // 第一次点按钮或按空格=开始持续对话（麦克风常开、说完自动识别、一轮接一轮）；再点一次或再按空格=结束。
        // 回复文本走宠物气泡，原声自动播放。Esc=取消当前这一轮。
        // 快捷键：空格=开关持续对话（无需按住）；Esc=取消当前这一轮。
        try {
            if (window.XiaoZhiVoice) {
                const xzBtn = document.getElementById('xiaozhiBtn');
                const xz = XiaoZhiVoice.create({
                    onState: function (s) {
                        if (!xzBtn) return;
                        xzBtn.classList.toggle('recording', s === 'recording');
                        xzBtn.classList.toggle('thinking', s === 'thinking' || s === 'connecting');
                        // 关键修复：connecting 期间【不禁用】按钮（旧逻辑把它和 thinking 一起禁用）。
                        // 首次连接是冷启动（WS 冷连接 + 后端机芯首次连接小智服务器 + ASR 热身），
                        // 可能较慢，禁用后用户只能干等（最坏要等 20s 握手看门狗）或直接刷新页面。
                        // 连接中再点一次 = 取消本轮（toggle 已支持 abort），随时可重试，不再"点不动"。
                        xzBtn.disabled = (s === 'thinking');
                        xzBtn.title = s === 'recording' ? '持续对话中…（再按空格 / 点按钮结束）'
                                   : (s === 'connecting' ? '准备中…（再点一次可取消）'
                                   : (s === 'thinking' ? '小智思考中…' : '小智AI 语音（点击 / 按空格 开始持续对话）'));
                    },
                    onStatus: function (t) { if (t) say(t, 1600); },
                    onStt: function (t) { if (t) say('你说：' + t, 2200); },
                    onText: function (t, final) { say((t && t.trim()) ? t : '…', final ? 9000 : 4000); },
                    onSpeaking: function (on) { if (pet) pet.classList.toggle('pet-talking', on); },
                    onError: function (m) { say('小智：' + m, 4500); if (pet) pet.classList.remove('pet-talking'); },
                    // 持续对话开关变化：更新麦克风按钮文案，让用户一眼看出"正在持续对话"
                    onContinuous: function (on) {
                        if (!xzBtn) return;
                        xzBtn.classList.toggle('xz-continuous', !!on);
                        xzBtn.title = on ? '持续对话中…（再按空格 / 点按钮结束）'
                                         : '小智AI 语音（点击 / 按空格 开始持续对话）';
                    }
                });
                // 安全调用 toggle：任何异常都打到控制台 + 屏幕气泡，杜绝"按了没反应却不知为何"
                function safeToggle() {
                    try {
                        if (typeof xz.toggle !== 'function') {
                            console.error('[小智] xz.toggle 不存在——请完全重启应用或硬刷新页面（Ctrl+Shift+R）');
                            say('小智语音未就绪，请重启应用', 5000);
                            return;
                        }
                        xz.toggle();
                    } catch (err) {
                        console.error('[小智] 切换语音出错：', err);
                        try { say('小智语音出错：' + (err && err.message ? err.message : err), 5000); } catch (_) {}
                    }
                }
                if (xzBtn) xzBtn.addEventListener('click', function () { try { xz.resume(); } catch (_) {} safeToggle(); });

                // ===== 小智AI 语音：空格键 = 一键开关「持续对话」（ESP32 风格，无需按住）=====
                // 按一下开始（麦克风常开、说完自动识别、一轮接一轮）；再按一下结束。
                // 与鼠标点击麦克风按钮同语义（都走 xz.toggle()）。
                // 安全边界（避免误触/抢键）：
                //   ① e.repeat：长按的系统重复事件只认第一次；
                //   ② 输入框 / 文本域 / 下拉 / 可编辑元素内不生效，打字时不会误触发；
                //   ③ 带 Ctrl / Cmd / Alt 的组合键不抢（留给系统与其他快捷键）。
                function xzIsTyping(el) {
                    if (!el) return false;
                    const tag = (el.tagName || '').toLowerCase();
                    return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
                }
                function xzIsSpace(e) { return e.code === 'Space' || e.key === ' ' || e.keyCode === 32; }
                document.addEventListener('keydown', function (e) {
                    if (!xzIsSpace(e) || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
                    if (xzIsTyping(e.target)) return;
                    e.preventDefault();                     // 阻止页面滚动 + 阻止空格"点击"当前聚焦的按钮
                    try { xz.resume(); } catch (_) {}       // 音频上下文若被浏览器挂起，先恢复（与点击路径一致）
                    safeToggle();                           // 开始 / 结束持续对话（按一次=开，再按=关）
                }, true);
                // 兜底：切走窗口 / 页面隐藏时若正持续对话，自动结束，避免麦克风一直开着
                function xzAutoEndOnLeave() {
                    try { if (xz.isContinuous && xz.isContinuous()) safeToggle(); } catch (_) {}
                }
                window.addEventListener('blur', xzAutoEndOnLeave);
                document.addEventListener('visibilitychange', function () { if (document.hidden) xzAutoEndOnLeave(); });

                // ===== Esc：取消当前这一轮（录音中 / 连接中 / 思考中）=====
                // 只在小智有正在进行的轮次时接管，空闲时原样放行，不影响 Esc 关闭面板等既有功能。
                document.addEventListener('keydown', function (e) {
                    if (e.key !== 'Escape' && e.code !== 'Escape' && e.keyCode !== 27) return;
                    let st = {};
                    try { st = xz.debugState(); } catch (_) { return; }
                    if (!st.active) return;
                    e.preventDefault();
                    e.stopPropagation();                    // 优先中断语音，避免顺手把面板也关掉
                    try { xz.abort(); } catch (_) {}
                    if (pet) pet.classList.remove('pet-talking');
                    say('已取消这一轮', 1800);
                }, true);
            }
        } catch (e) { console.warn('小智AI 语音初始化失败：', e); }

        const petAiCache = {};
        let lastAiCallTs = 0;

        // 调用灵云AI（思知接口，与项目内 AI 面板同一后端），返回一句话
        function petAskAI(prompt) {
            return new Promise((resolve, reject) => {
                if (!navigator.onLine) return reject(new Error('offline'));
                if (petAiCache[prompt]) return resolve(petAiCache[prompt]);
                const appid = '03408fa82f8d4398bd37dd5591014c78';
                let uid = 'pet_';
                try {
                    uid += localStorage.getItem('petUserId') || (function () {
                        const id = 'u' + Date.now();
                        localStorage.setItem('petUserId', id);
                        return id;
                    })();
                } catch (e) { uid += 'guest'; }
                const q = '你是一只可爱傲娇的桌面宠物（光遇小精灵）。请用一句话（不超过15个字，不要引号、不要结尾标点）回应这个情境：' + prompt + '。只输出那句话。';
                const url = 'https://api.sizhi.com/chat?appid=' + appid + '&userid=' + encodeURIComponent(uid) + '&spoken=' + encodeURIComponent(q) + '&stream=true';
                const ctrl = new AbortController();
                const to = setTimeout(function () { ctrl.abort(); }, 8000);
                let full = '';
                fetch(url, { signal: ctrl.signal }).then(function (r) {
                    const reader = r.body.getReader();
                    const dec = new TextDecoder('utf-8');
                    let buf = '';
                    const read = function () {
                        return reader.read().then(function (res) {
                            if (res.done) { clearTimeout(to); finish(); return; }
                            buf += dec.decode(res.value, { stream: true });
                            const lines = buf.split('\n'); buf = lines.pop();
                            lines.forEach(function (line) {
                                if (!line.includes('data:')) return;
                                const s = line.split('data:')[1];
                                if (!s || !s.trim()) return;
                                try { const d = JSON.parse(s.trim()); const t = d.data && d.data.info && d.data.info.text; if (t) full += t; } catch (e) {}
                            });
                            return read();
                        });
                    };
                    return read();
                }).catch(function (err) { clearTimeout(to); reject(err); });
                function finish() {
                    let txt = (full || '').replace(/思知/g, '灵云智能');
                    txt = txt.replace(/^(你|宠物|小精灵|灵云智能|我)[：:]\s*/, '');
                    txt = txt.split(/[。！？!?~～，,、\n]/)[0];
                    txt = txt.replace(/^[\s"'“」『]+|[\s"'”』，,、。！？!?]+$/g, '');
                    if (txt.length > 14) txt = txt.slice(0, 14);
                    if (!txt.trim()) return reject(new Error('empty'));
                    petAiCache[prompt] = txt;
                    resolve(txt);
                }
            });
        }

        // 说话：优先用灵云AI 生成文案，慢/失败时本地兜底
        function petSayAI(fallback, dur, prompt) {
            dur = dur || 2000;
            if (PET_AI_ON && navigator.onLine && performance.now() - lastAiCallTs > 2000) {
                lastAiCallTs = performance.now();
                let shown = false;
                const fb = setTimeout(function () { shown = true; say(fallback, dur); }, 450);
                petAskAI(prompt).then(function (t) {
                    clearTimeout(fb);
                    if (t && t.trim()) say(t, dur);
                    else if (!shown) say(fallback, dur);
                }).catch(function () {
                    clearTimeout(fb);
                    if (!shown) say(fallback, dur);
                });
            } else {
                say(fallback, dur);
            }
        }

        function hearts(n) {
            for (let i = 0; i < (n || 3); i++) {
                const h = document.createElement('span');
                h.className = 'pet-heart';
                h.textContent = '✦';
                h.style.left = (35 + Math.random() * 30) + '%';
                h.style.animationDelay = (i * 0.12) + 's';
                pet.appendChild(h);
                setTimeout(() => h.remove(), 1400);
            }
        }

        // 光遇风格的风铃声
        function chime() {
            try {
                const ac = new (window.AudioContext || window.webkitAudioContext)();
                const notes = [880, 1320];  // A5, E6
                notes.forEach((freq, i) => {
                    const o = ac.createOscillator();
                    const g = ac.createGain();
                    const t = ac.currentTime + i * 0.08;
                    o.type = 'triangle';
                    o.frequency.setValueAtTime(freq, t);
                    g.gain.setValueAtTime(0.001, t);
                    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
                    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
                    o.connect(g).connect(ac.destination);
                    o.start(t);
                    o.stop(t + 0.55);
                });
            } catch (e) { /* 忽略音频错误 */ }
        }

        // ============ 音乐节奏跟随（灵云音乐播放器） ============
        // 说明：音乐源 = 灵云音乐播放器 window.musicPlayer.analyser（本地歌曲 + 点歌），不再读电台 analyser
        const _freqData = new Uint8Array(32); // 与电台 analyser.fftSize=64 对应 (frequencyBinCount=32)
        const NOTE_CHARS = ['♪', '♫', '♬', '🎵'];

        let musicActive = false;     // 当前是否在随音乐跳舞
        let musicLevel = 0;          // 平滑后的音量强度 0..1
        let musicPeak = 0;           // 节拍峰值（用于节拍检测）
        let lastBeatTs = 0;          // 上次节拍时间戳

        // 读取电台 analyser 的实时音量（低频加权），返回 0..1
        function getAudioLevel() {
            const mp = window.musicPlayer;
            if (!mp || !mp.isPlaying || !mp.analyser) return 0;
            const an = mp.analyser;
            an.getByteFrequencyData(_freqData);
            let bass = 0;
            for (let i = 0; i < 8; i++) bass += _freqData[i];   // 低频（鼓点/贝斯）
            bass /= (8 * 255);
            let all = 0;
            for (let i = 0; i < _freqData.length; i++) all += _freqData[i];
            const overall = all / (_freqData.length * 255);
            return Math.max(bass, overall * 0.85);
        }

        // 跟随音乐开关：电台开始播放→进入跳舞，停止→恢复正常
        function syncMusic() {
            if (dragging) return;
            const playing = !!(window.musicPlayer && window.musicPlayer.isPlaying);
            if (playing && !musicActive) {
                musicActive = true;
                flying = false; pet.style.transform = 'scale(var(--pet-scale))';   // 放歌时结束飞行
                mode = 'music';
                frameIdx = 0;
                lastFrameTs = 0;
                applyFacing();
                say('♪ 跟着节奏摇摆~', 2200);
            } else if (!playing && musicActive) {
                musicActive = false;
                resetMusicTransform();
                nextMode();
            }
        }

        function resetMusicTransform() {
            const body = pet.querySelector('.pet-body');
            if (body) body.style.transform = '';
            musicLevel = 0;
            musicPeak = 0;
        }

        // 把音量强度映射成跳动/摇摆/缩放，作用在 .pet-body 上
        function applyMusicTransform(ts, level) {
            const body = pet.querySelector('.pet-body');
            if (!body) return;
            const bounce = -Math.min(level, 1) * 22;               // 随节拍向上跳
            const rot = Math.sin(ts / 110) * (4 + level * 9);      // 左右摇摆
            const scale = 1 + level * 0.16;                        // 随音量缩放
            body.style.transform = 'translateY(' + bounce.toFixed(1) + 'px) rotate(' + rot.toFixed(1) + 'deg) scale(' + scale.toFixed(3) + ')';
        }

        // 节拍命中：撒出音符
        function onBeat() {
            const n = document.createElement('span');
            n.className = 'pet-note';
            n.textContent = NOTE_CHARS[Math.floor(Math.random() * NOTE_CHARS.length)];
            n.style.left = (28 + Math.random() * 44) + '%';
            pet.appendChild(n);
            setTimeout(() => n.remove(), 1300);
        }

        // 状态切换：走路、站立、坐下、睡觉、调皮挪窗
        const TEASE_MSGS = ['嘿，这个窗口我帮你挪挪~', '借过一下下窗口哈', '你的窗口挡我路啦！', '挪一挪，给我腾个地儿~', '看我把它推走~'];

        // 从桌面图标与窗口里挑一个自动巡视目标点
        function pickWanderTarget() {
            const b = bounds();
            const pts = [];
            getIconPoints().forEach(function (p) { pts.push({ x: p.x, y: Math.max(b[2], p.y) }); });
            getWindows().forEach(function (w) {
            pts.push({ x: w.x, y: Math.min(b[3], w.rect.bottom + 24) });
            pts.push({ x: w.x, y: Math.max(b[2] + 6, w.rect.top - 34), onTop: true });
        });
            if (!pts.length) return null;
            return pts[Math.floor(Math.random() * pts.length)];
        }

        // 调皮：把目标窗口平滑挪到一个新位置（幅度小、限制在可视区、不关窗）
        function doTease() {
            if (performance.now() - lastUserActive < 3000) { mode = 'idle'; applyFacing(); return; }
            if (LOCK_WINDOW) { mode = 'idle'; applyFacing(); return; }   // 禁止宠物挪窗口：中途开锁也不动手
            if (!teaseWin || !teaseWin.el || !teaseWin.el.isConnected) { mode = 'idle'; applyFacing(); return; }
            const w = teaseWin.el;
            const r = w.getBoundingClientRect();
            const dx = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 90);
            const dy = (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 60);
            const nx = Math.max(10, Math.min(window.innerWidth - r.width - 10, r.left + dx));
            const ny = Math.max(54, Math.min(window.innerHeight - r.height - 110, r.top + dy));
            w.style.transition = 'left .55s cubic-bezier(.34,1.4,.64,1), top .55s cubic-bezier(.34,1.4,.64,1)';
            w.style.left = nx + 'px';
            w.style.top = ny + 'px';
            setTimeout(function () { w.style.transition = ''; }, 640);
            lastTeaseTs = performance.now();
            petSayAI(TEASE_MSGS[Math.floor(Math.random() * TEASE_MSGS.length)], 2600, '你调皮地把主人的窗口挪了个位置');
            mood = Math.min(1, mood + 0.1);
            // 干完坏事撒腿就跑（run 素材朝右，朝向表自动镜像）
            mode = 'run';
            speed = 110;
            target = pickWanderTarget();
            applyFacing();
            frameIdx = 0; lastFrameTs = 0;
            modeUntil = performance.now() + (target ? 2400 : 1600);
        }

        function nextMode() {
            const r = Math.random();
            const now = performance.now();
            // 低概率：凑近偷看（扒窗户）——走到屏幕中下方再放大靠近（需用户闲置、非夜晚、非音乐）
            if (r < 0.08 && (now - lastUserActive > 6000) && !nightMode && !musicActive) {
                // 先溜到任务栏后面藏好（此时看不到角色），再从任务栏上沿探出头来
                const g = peekGeom();
                target = { x: window.innerWidth / 2 + (Math.random() * 240 - 120), y: g.fromY + pet.offsetHeight / 2, isApproach: true };
                mode = 'walk';
                speed = 34 + Math.random() * 14;
                modeUntil = now + 999999;
                applyFacing(); frameIdx = 0; lastFrameTs = 0;
                if (Math.random() < 0.5) petSayAI('我去瞅瞅主人在不在~', 1900, '你蹑手蹑脚地想走到屏幕前偷看主人');
                return;
            }
            // 低概率调皮：挪动一个窗口（仅当用户闲置、有窗口、冷却已过、且未开“禁止宠物挪窗口”）
            else if (r < 0.14 && !LOCK_WINDOW && (now - lastUserActive > 8000) && (now - lastTeaseTs > 45000)) {
                const wins = getWindows();
                if (wins.length) {
                    teaseWin = wins[Math.floor(Math.random() * wins.length)];
                    target = { x: teaseWin.x, y: Math.min(bounds()[3], teaseWin.rect.bottom + 26) };
                    mode = 'tease';
                    modeUntil = now + 999999;
                    speed = 46 + Math.random() * 20;
                    if (Math.random() < 0.5) petSayAI('那个窗口有点碍事…', 1800, '你看到主人的窗口挡路了');
                    return;
                }
            }
            // 低概率：调皮挪图标（仅用户闲置、有图标、冷却过、且未开“禁止宠物挪图标”）
            else if (r < 0.26 && !LOCK_ICON && (now - lastUserActive > 8000) && (now - lastPrankTs > 60000)) {
                const api = window.desktopIconAPI;
                const icons = api ? api.list() : [];
                if (icons.length) {
                    const ic = icons[Math.floor(Math.random() * icons.length)];
                    prankIcon = ic.el;
                    target = { x: ic.vx, y: Math.min(bounds()[3], ic.vy + 26), iconEl: ic.el };
                    mode = 'walk';
                    speed = 46 + Math.random() * 18;
                    modeUntil = now + 999999;
                    if (Math.random() < 0.5) petSayAI('这个图标放这儿不顺眼…', 1800, '你看到主人的图标位置不顺眼');
                    return;
                }
            }
            if (r < 0.40) {
                // 走路：朝目标点二维移动，朝向跟随移动方向
                mode = 'walk';
                speed = 30 + Math.random() * 25;
                modeUntil = now + 3000 + Math.random() * 4000;
                target = pickWanderTarget();
                if (target && Math.random() < 0.3) petSayAI(WALK_MSGS[Math.floor(Math.random() * WALK_MSGS.length)], 1800, '你正蹦蹦跳跳地散步');
            } else if (r < 0.46) {
                // 奔跑：快速冲向一个目标点（run 素材朝右，applyFacing 朝向表会自动镜像）
                mode = 'run';
                speed = 95 + Math.random() * 45;
                modeUntil = now + 2200 + Math.random() * 2200;
                target = pickWanderTarget();
                if (target && Math.random() < 0.4) petSayAI(RUN_MSGS[Math.floor(Math.random() * RUN_MSGS.length)], 1600, '你兴奋地朝着目标飞奔');
            } else if (r < 0.72) {
                mode = 'idle';
                target = null;
                modeUntil = now + 2000 + Math.random() * 4000;
            } else if (r < 0.82) {
                mode = 'sit';
                target = null;
                modeUntil = now + 3000 + Math.random() * 4000;
            } else if (r < 0.88) {
                // 吃东西：坐着啃苹果
                mode = 'eat';
                target = null;
                modeUntil = now + 3500 + Math.random() * 2500;
                petSayAI(EAT_MSGS[Math.floor(Math.random() * EAT_MSGS.length)], 2400, '你坐下来津津有味地吃苹果');
            } else if (r < 0.94) {
                // 思考：盘腿托腮发呆
                mode = 'think';
                target = null;
                modeUntil = now + 3200 + Math.random() * 2800;
                petSayAI(THINK_MSGS[Math.floor(Math.random() * THINK_MSGS.length)], 2400, '你盘腿坐着托腮发呆思考');
            } else {
                mode = 'sleep';
                target = null;
                modeUntil = now + 5000 + Math.random() * 5000;
                petSayAI(SLEEP_MSG, 2500, '你睡着了，做个甜甜的梦');
            }
            applyFacing();
            frameIdx = 0;
            lastFrameTs = 0;
        }

        // 开始“调皮挪图标”：把当前 prankIcon 搬到容器内随机位置（带缓动）
        function beginIconPrank() {
            const api = window.desktopIconAPI;
            if (!prankIcon || !api || LOCK_ICON) { mode = 'idle'; applyFacing(); modeUntil = performance.now() + 1000; return; }
            const list = api.list();
            const it = list.find(function (o) { return o.el === prankIcon; });
            if (!it) { mode = 'idle'; applyFacing(); modeUntil = performance.now() + 1000; return; }
            prankFromX = it.relX; prankFromY = it.relY;
            const cs = api.contSize(), isz = api.iconSize();
            const maxX = Math.max(1, cs.w - isz.w), maxY = Math.max(1, cs.h - isz.h);
            prankToX = 8 + Math.random() * Math.max(1, maxX - 16);
            prankToY = 8 + Math.random() * Math.max(1, maxY - 16);
            prankStartTs = performance.now();
            prankIcon.classList.add('pet-lifting');
            prankIcon.style.transition = 'none';
            petSayAI('把这个挪个地儿~', 1800, '你悄悄把主人的图标搬到了别处');
        }

        function loop(ts) {
            requestAnimationFrame(loop);
            syncMusic();

            // ===== 音乐跳舞模式 =====
            if (musicActive && !dragging) {
                const lvl = getAudioLevel();
                musicLevel = musicLevel * 0.6 + lvl * 0.4;               // 平滑
                // 节拍检测：音量突增且超过动态阈值
                if (lvl > 0.42 && lvl > musicPeak * 0.55 && ts - lastBeatTs > 170) {
                    lastBeatTs = ts;
                    musicPeak = lvl;
                    onBeat();
                }
                musicPeak = Math.max(musicPeak * 0.92, lvl);
                applyMusicTransform(ts, musicLevel);

                // 跳舞帧（复用 happy 素材，快速循环）
                const frames = STATES.music;
                const interval = FRAME_INTERVALS.music;
                if (ts - lastFrameTs >= interval) {
                    lastFrameTs = ts;
                    frameIdx = (frameIdx + 1) % frames.length;
                    sprite.src = (_spriteCache[SPRITE_DIR + '/' + frames[frameIdx]] || {}).src || (SPRITE_DIR + '/' + frames[frameIdx]);
                }
                lastTs = ts;
                return;
            }

            updateSprite(ts);
            if (dragging) { lastTs = ts; return; }
            if (!lastTs) lastTs = ts;
            const dt = Math.min(50, ts - lastTs) / 1000;
            lastTs = ts;

            // ===== 拖拽物理：被扔出后的惯性 + Q 弹回弹 =====
            if (flying) {
                posX += flyVel * dt;
                flyVel *= 0.95;                       // 摩擦衰减
                const [fmin, fmax] = bounds();
                if (posX <= fmin) { posX = fmin; flyVel = -flyVel * 0.55; flyBounce = Math.max(flyBounce, 12); }
                else if (posX >= fmax) { posX = fmax; flyVel = -flyVel * 0.55; flyBounce = Math.max(flyBounce, 12); }
                pet.style.left = posX + 'px';
                // 竖直 Q 弹：落地后做衰减弹跳
                flyBounce *= 0.88;
                const yo = -Math.abs(Math.sin(ts / 70)) * flyBounce;
                pet.style.transform = 'translateY(' + yo.toFixed(1) + 'px) scale(var(--pet-scale))';
                if (Math.abs(flyVel) < 6 && flyBounce < 1.5) {
                    flying = false;
                    pet.style.transform = 'scale(var(--pet-scale))';
                    mode = 'idle';
                    applyFacing();
                    modeUntil = performance.now() + 1200;
                }
                return;   // 飞行期间不跑走路/状态切换
            }

            // ===== 情绪系统：图标越多越开心，久不理人则打哈欠 =====
            const idleFor = ts - lastInteract;
            const iconN = (getIconPoints() || []).length;
            mood += (iconN > 2 ? 0.018 : -0.03) * dt;   // 图标多缓升，否则缓降
            mood = Math.max(0, Math.min(1, mood));
            moodDot.style.background = mood > 0.66 ? '#6be3a2' : (mood > 0.33 ? '#ffd76b' : '#9aa3b2');
            moodDot.style.boxShadow = '0 0 6px ' + (mood > 0.66 ? 'rgba(107,227,162,0.85)' : (mood > 0.33 ? 'rgba(255,215,107,0.8)' : 'rgba(154,163,178,0.5)'));
            if (idleFor > 22000 && !boredShown && (mode === 'idle' || mode === 'sit')) {
                boredShown = true;
                mode = 'sit';
                frameIdx = 0; lastFrameTs = 0; applyFacing();
                petSayAI('哈……欠，陪我玩会儿嘛', 2800, '你等了好久主人都不理你，打了个哈欠');
                modeUntil = performance.now() + 4000;
            }

            // ===== 昼夜作息：深夜自动去角落犯困发呆（不静止），早晨醒来伸懒腰 =====
            const night = isNight() && !NIGHT_OFF;
            if (night) {
                if (!nightMode) { nightMode = true; nightAnnounced = false; drowsyTarget = null; drowsyAnchor = null; }
                if (nightMode && !dragging && !flying && !musicActive && mode !== 'drowsy' && mode !== 'tease' && performance.now() > nightWakeUntil) {
                    const b = bounds();
                    target = { x: b[0] + 28, y: b[3] - 8, isDrowsy: true };
                    mode = 'walk'; speed = 32; modeUntil = performance.now() + 999999;
                    applyFacing(); frameIdx = 0; lastFrameTs = 0;
                    if (!nightAnnounced) { nightAnnounced = true; petSayAI('好困，我去角落发会儿呆~', 2200, '夜深了你想去屏幕角落犯困发呆'); }
                }
            } else if (nightMode) {
                nightMode = false; nightAnnounced = false; drowsyTarget = null; drowsyAnchor = null;
                updateWeatherDot();
                if (mode === 'drowsy') { mode = 'stretch'; petSayAI(STRETCH_MSGS[Math.floor(Math.random() * STRETCH_MSGS.length)], 2400, '清晨到了你伸个懒腰醒来'); modeUntil = performance.now() + 2400; }
            }

            // ===== 天气联动：每 60s 检查天气，变化时冒泡 + 更新头顶图标 =====
            if (performance.now() - _lastWeatherCheck > 60000) {
                _lastWeatherCheck = performance.now();
                const wt = getWeatherType();
                if (wt && wt !== _weatherType && !nightMode && !dragging && !flying && mode !== 'drowsy') {
                    if (wt === 'rain') petSayAI('下雨啦，我撑把伞~', 2200, '外面下雨了你想撑伞');
                    else if (wt === 'snow') petSayAI('下雪咯，堆个小雪人~', 2200, '外面下雪了你想堆雪人');
                }
                updateWeatherDot();
            }

            // 移动状态（walk / run / tease）：朝 target 二维移动
            if (mode === 'walk' || mode === 'run' || mode === 'tease') {
                if (target) {
                    const cx = posX + pet.offsetWidth / 2;
                    const cy = posY + pet.offsetHeight / 2;
                    const dx = target.x - cx, dy = target.y - cy;
                    const dist = Math.hypot(dx, dy);
                    if (dist < 16) {
                        if (mode === 'tease') {
                            if (LOCK_WINDOW) {   // 开关已锁：走到窗前也不动手，转身歇着
                                target = null; mode = 'idle'; applyFacing();
                                frameIdx = 0; lastFrameTs = 0;
                                modeUntil = performance.now() + 1200;
                            } else {
                                doTease();   // 到达窗口旁 → 调皮挪窗
                            }
                        } else if (target.isDrowsy) {
                            target = null;
                            mode = 'drowsy';
                            frameIdx = 0; lastFrameTs = 0; applyFacing();
                            drowsyAnchor = { x: posX, y: posY };
                            drowsyTarget = pickDrowsyTarget();
                            petSayAI('唔…有点困了', 2000, '你蜷在角落犯困发呆');
                            modeUntil = performance.now() + 999999;
                            updateWeatherDot();
                        } else if (target.onTop) {
                            target = null;
                            mode = 'sit';
                            frameIdx = 0; lastFrameTs = 0; applyFacing();
                            petSayAI('窗口顶上视野好~', 2000, '你爬到窗口顶上坐着俯瞰桌面');
                            modeUntil = performance.now() + 3000 + Math.random() * 3000;
                        } else if (target.isApproach) {
                            target = null;
                            mode = 'approach';
                            approachPhase = 'rise';
                            frameIdx = 0; lastFrameTs = 0; applyFacing();
                            modeUntil = performance.now() + 999999;
                        } else if (target.iconEl) {
                            target = null;
                            if (LOCK_ICON) {   // 开关已锁：走到图标旁也只看看，不搬
                                mode = 'idle'; applyFacing();
                                frameIdx = 0; lastFrameTs = 0;
                                modeUntil = performance.now() + 1200;
                            } else {
                                mode = 'iconprank';
                                frameIdx = 0; lastFrameTs = 0; applyFacing();
                                modeUntil = performance.now() + 999999;
                                beginIconPrank();
                            }
                        } else {
                            target = null;
                            const rv = Math.random();
                            if (rv < 0.35) { mode = 'sit'; petSayAI('在这儿歇会儿~', 2200, '你逛累了，在一个图标边坐下歇息'); }
                            else if (rv < 0.65) { mode = 'wave'; petSayAI('嗨，找到你啦~', 2200, '你走到一个图标或窗口旁边，开心地打招呼'); }
                            else { mode = 'play'; petSayAI(PLAY_MSGS[Math.floor(Math.random() * PLAY_MSGS.length)], 2200, '你走到目的地旁边，开心地蹦跳玩耍'); }
                            frameIdx = 0; lastFrameTs = 0; applyFacing();
                            modeUntil = performance.now() + 2500 + Math.random() * 2500;
                        }
                    } else {
                        const ux = dx / dist, uy = dy / dist;
                        posX += ux * speed * dt;
                        posY += uy * speed * dt;
                        const ndir = dx > 0 ? 1 : (dx < 0 ? -1 : dir);
                        if (ndir !== dir) { dir = ndir; applyFacing(); }
                        const b = bounds();
                        if (posX < b[0]) posX = b[0]; else if (posX > b[1]) posX = b[1];
                        // 扒窗户时允许走到屏幕下方（窗口外），不限制下边界
                        if (target && target.isApproach) {
                            if (posY < b[2]) posY = b[2];
                        } else {
                            if (posY < b[2]) posY = b[2]; else if (posY > b[3]) posY = b[3];
                        }
                        pet.style.left = posX + 'px';
                        pet.style.top = posY + 'px';
                    }
                } else {
                    mode = 'idle';
                    modeUntil = performance.now() + 1000;
                }
            }

            // 用户正在拖动窗口时，桌宠转头盯着看（不移动、不打断其它状态）
            if (!dragging && !flying && !musicActive && mode !== 'tease' && mode !== 'hover-idle' && mode !== 'approach' && mode !== 'iconprank') {
                const dw = document.querySelector('.window.dragging');
                if (dw) {
                    const rc = dw.getBoundingClientRect();
                    const cx = posX + pet.offsetWidth / 2;
                    const d = (rc.left + rc.width / 2) < cx ? -1 : 1;
                    pet.style.transform = 'rotate(' + (d * 7) + 'deg) scale(1.04) scale(var(--pet-scale))';
                } else if (pet.style.transform && pet.style.transform.indexOf('rotate') === 0) {
                    pet.style.transform = 'scale(var(--pet-scale))';
                }
            }

            // ===== 犯困发呆：在角落附近小幅游走 + 周期性打哈欠（不静止，避免误判卡死）=====
            if (mode === 'drowsy') {
                if (!drowsyTarget) drowsyTarget = pickDrowsyTarget();
                const cx = posX + pet.offsetWidth / 2;
                const cy = posY + pet.offsetHeight / 2;
                const dx = drowsyTarget.x - cx, dy = drowsyTarget.y - cy;
                const dist = Math.hypot(dx, dy);
                if (dist < 12) {
                    drowsyTarget = pickDrowsyTarget();
                } else {
                    const ux = dx / dist, uy = dy / dist;
                    posX += ux * DROWSY_SPEED * dt;
                        posY += uy * DROWSY_SPEED * dt;
                        const ndir = dx > 0 ? 1 : (dx < 0 ? -1 : dir);
                        if (ndir !== dir) { dir = ndir; applyFacing(); }
                    const b = bounds();
                    if (posX < b[0]) posX = b[0]; else if (posX > b[1]) posX = b[1];
                    if (posY < b[2]) posY = b[2]; else if (posY > b[3]) posY = b[3];
                    pet.style.left = posX + 'px';
                    pet.style.top = posY + 'px';
                }
                // 周期性打哈欠，做出犯困的轻微表现
                if (performance.now() > _drowsyYawnUntil) {
                    _drowsyYawnUntil = performance.now() + 9000 + Math.random() * 7000;
                    petSayAI('哈……欠，好困~', 2000, '你困得打了个哈欠');
                }
            }

            // ===== 凑近偷看（扒窗户）：先藏到任务栏后 → 从任务栏上沿升起探头 → 停留 → 退回屏幕外 =====
            if (mode === 'approach') {
                const body = pet.querySelector('.pet-body');
                const H = pet.offsetHeight;
                const g = peekGeom();
                const peekY = g.peekY;
                // 升起速度跟着距离走：让 4 帧爬升动画正好在升起过程中播完一轮，
                // 大屏 / 放大宠物时不会出现"动画播完了人还在慢慢飘上来"
                const riseSpeed = Math.max(APPROACH_RISE_MIN, Math.min(240,
                    (g.fromY - g.peekY) / (STATES.peek.length * (FRAME_INTERVALS.peek || 340) / 1000)));
                // 逐帧补偿：各帧"窗沿线"在素材里的高度略有差异，统一对齐到基准线，
                // 否则爬升过程中角色会相对任务栏上下抖动
                const shift = (PEEK_SILL_REF - (PEEK_SILL[frameIdx] || PEEK_SILL_REF)) * H;
                const bodyT = 'scale(' + g.m + ') translateY(' + shift.toFixed(2) + 'px)';
                if (body) body.style.transform = bodyT;
                if (approachPhase === 'rise') {
                    // 从任务栏后升起，直到窗沿线贴上任务栏上沿
                    if (posY > peekY) {
                        posY = Math.max(peekY, posY - riseSpeed * dt);
                        pet.style.left = posX + 'px';
                        pet.style.top = posY + 'px';
                    } else {
                        approachPhase = 'hold';
                        approachHoldUntil = performance.now() + 2400 + Math.random() * 1800;
                        // 角色被整体放大了，气泡要抬到头顶上方，否则会压在头发上
                        if (bubble) bubble.style.bottom = 'calc(100% + ' + Math.round(8 - g.topSink) + 'px)';
                        petSayAI('嘿，主人你在干嘛~', 2600, '你从任务栏后面扒着边偷看主人');
                    }
                } else if (approachPhase === 'hold') {
                    // 人物完全出现后保持不动：只留极轻微的左右呼吸，去掉上下起伏（避免在窗沿上下跳）
                    const sway = Math.sin(ts / 900) * 1.0;
                    if (body) body.style.transform = bodyT + ' rotate(' + sway.toFixed(2) + 'deg)';
                    if (performance.now() > approachHoldUntil) approachPhase = 'retreat';
                } else if (approachPhase === 'retreat') {
                    // 倒放缩回任务栏后面直到完全离开屏幕，像悄悄溜走
                    const sway = Math.sin(ts / 900) * 1.0;
                    if (body) body.style.transform = bodyT + ' rotate(' + sway.toFixed(2) + 'deg)';
                    if (posY < g.leaveY) {
                        posY = Math.min(g.leaveY, posY + riseSpeed * dt);
                        pet.style.left = posX + 'px';
                        pet.style.top = posY + 'px';
                    }
                    if (posY >= g.leaveY - 0.5) {
                        if (body) body.style.transform = '';
                        if (bubble) bubble.style.bottom = '';
                        mode = 'idle';
                        applyFacing();
                        frameIdx = 0; lastFrameTs = 0;
                        modeUntil = performance.now() + 1200;
                        approachPhase = 'walk';
                    }
                }
            }

            // ===== 调皮挪图标：走到图标旁→拾起→搬到随机位置→放下 =====
            if (mode === 'iconprank') {
                if (!prankIcon || !window.desktopIconAPI) {
                    mode = 'idle'; applyFacing(); modeUntil = performance.now() + 1000;
                } else {
                    const t = Math.min(1, (ts - prankStartTs) / PRANK_DUR);
                    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;  // easeInOut
                    const nx = prankFromX + (prankToX - prankFromX) * e;
                    const ny = prankFromY + (prankToY - prankFromY) * e;
                    window.desktopIconAPI.setPos(prankIcon, nx, ny);
                    if (t >= 1) {
                        prankIcon.classList.remove('pet-lifting');
                        prankIcon.style.transition = '';
                        window.desktopIconAPI.save();
                        prankIcon = null;
                        mode = 'run'; speed = 110;            // 搬完图标撒腿就跑
                        target = pickWanderTarget();
                        applyFacing();
                        frameIdx = 0; lastFrameTs = 0;
                        modeUntil = performance.now() + (target ? 2400 : 1500);
                        lastPrankTs = performance.now();
                    }
                }
            }

            if (mode !== 'hover-idle' && ts >= modeUntil) {
                nextMode();
            }
        }

                // ===== 交互：拖拽 / 戳一下 =====
        // 刻意不用 setPointerCapture：在本项目“多窗口模拟桌面 / iframe / webview”环境里，
        // setPointerCapture 经常丢失 pointermove / pointerup，表现为拖不动、戳一下没反应、
        // 松手事件收不到。改为在 pointerdown 时挂 document 级监听、pointerup 时摘除，
        // 任何环境下都不会丢事件；同时修正垂直拖拽起点（startPosY = posY）。
        function onPetPointerMove(e) {
            if (!dragging) return;
            if (!moved && Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 8) moved = true;
            if (moved) {
                const now = performance.now();
                const dtm = Math.max(16, now - lastMoveTs);
                flyVel = (e.clientX - lastMoveX) / (dtm / 1000);   // 即时抛掷速度
                lastMoveX = e.clientX; lastMoveTs = now;
                const b = bounds();
                posX = Math.min(b[1], Math.max(b[0], startPos + e.clientX - downX));
                posY = Math.min(b[3], Math.max(b[2], startPosY + e.clientY - downY));
                pet.style.left = posX + 'px';
                pet.style.top = posY + 'px';
            }
        }
        function onPetPointerUp(e) {
            if (!dragging) return;
            dragging = false;
            document.removeEventListener('pointermove', onPetPointerMove);
            document.removeEventListener('pointerup', onPetPointerUp);
            document.removeEventListener('pointercancel', onPetPointerUp);
            if (!moved) {
                // 戳一下 → 开心 + 风铃声 + 星星；连戳会害羞/生气，心情极好会蹦跳
                if (nightMode) nightWakeUntil = performance.now() + 30000;   // 夜里摸我，陪你一会儿
                noteInteract(0.12);
                const nowUp = performance.now();
                if (nowUp - _lastPokeTs < 1400) _pokeCount++; else _pokeCount = 1;
                _lastPokeTs = nowUp;
                frameIdx = 0;
                lastFrameTs = 0;
                applyFacing();
                chime();
                if (_pokeCount >= 5) {          // 连戳 5 次 → 叉腰生气
                    _pokeCount = 0;
                    mode = 'angry';
                    petSayAI(ANGRY_MSGS[Math.floor(Math.random() * ANGRY_MSGS.length)], 2600, '主人连续戳了你很多下，你叉腰生气了');
                    modeUntil = nowUp + 2800;
                } else if (_pokeCount >= 3) {   // 连戳 3 次 → 捂脸害羞
                    mode = 'shy';
                    petSayAI(SHY_MSGS[Math.floor(Math.random() * SHY_MSGS.length)], 2400, '主人连续戳了你好几下，你捂脸害羞了');
                    modeUntil = nowUp + 2200;
                } else if (mood > 0.85) {       // 心情极好 → 开心蹦跳
                    mode = 'play';
                    petSayAI(PLAY_MSGS[Math.floor(Math.random() * PLAY_MSGS.length)], 2400, '你被主人摸了一下，开心得蹦了起来');
                    modeUntil = nowUp + 2000;
                } else {                        // 普通戳一下 → 开心
                    mode = 'happy';
                    petSayAI(CLICK_MSGS[Math.floor(Math.random() * CLICK_MSGS.length)], 2600, '你被主人摸了一下，特别开心');
                    modeUntil = nowUp + 1800;
                }
                hearts(mood > 0.66 ? 5 : 3);   // 心情好撒更多星星
            } else {
                // 拖动后松手：按松手速度抛出，进入弹性飞行
                const v = Math.max(-2600, Math.min(2600, flyVel || 0));
                if (Math.abs(v) > 120) {
                    flying = true;
                    flyVel = v;
                    flyBounce = 22;
                    mode = 'drag';             // 用 drag 素材表现“飞出去”
                    frameIdx = 0; lastFrameTs = 0;
                    modeUntil = performance.now() + 999999;  // 飞行期间由 loop 内 flying 分支接管
                } else {
                    mode = 'idle';
                    applyFacing();
                    modeUntil = performance.now() + 1000;
                }
            }
            lastTs = 0;
        }
        function forceEndDrag() {
            if (!dragging) return;
            dragging = false;
            document.removeEventListener('pointermove', onPetPointerMove);
            document.removeEventListener('pointerup', onPetPointerUp);
            document.removeEventListener('pointercancel', onPetPointerUp);
            mode = 'idle';
            applyFacing();
            modeUntil = performance.now() + 1000;
            lastTs = 0;
        }
        pet.addEventListener('pointerdown', function (e) {
            if (e.button !== 0) return;   // 仅左键触发拖拽/互动，右键留给菜单
            dragging = true;
            flying = false;           // 抓回时取消飞行
            if (nightMode) nightWakeUntil = performance.now() + 30000;   // 夜里抓我，陪你一会儿
            pet.style.transform = 'scale(var(--pet-scale))';
            const _pb = pet.querySelector('.pet-body'); if (_pb) _pb.style.transform = '';
            if (bubble) bubble.style.bottom = '';   // 气泡位置复位
            approachPhase = 'walk';   // 打断凑近偷看，回到地面（pet-body 缩放已在前一行清空）
            resetMusicTransform();   // 抓取时清掉音乐跳动变换
            noteInteract(0.08);
            moved = false;
            downX = e.clientX;
            downY = e.clientY;
            startPos = posX;
            startPosY = posY;        // 修正：垂直拖拽起点，否则会瞬移到屏幕顶部
            lastMoveX = e.clientX; lastMoveTs = performance.now();
            mode = 'drag';
            frameIdx = 0;
            lastFrameTs = 0;
            if (e.cancelable) e.preventDefault();
            document.addEventListener('pointermove', onPetPointerMove);
            document.addEventListener('pointerup', onPetPointerUp);
            document.addEventListener('pointercancel', onPetPointerUp);
        });
        // 安全兜底：仅在真实拖拽中断时强制结束，不误杀正常拖拽
        //   - 标签页切后台/最小化（visibilitychange）
        //   - 指针在窗口外松开（window 级 pointerup 兜底）
        //   - 鼠标移出浏览器视口（mouseleave，不会因多窗口焦点切换误触发）
        document.addEventListener('visibilitychange', function () { if (document.hidden) forceEndDrag(); });
        window.addEventListener('pointerup', forceEndDrag);
        document.documentElement.addEventListener('mouseleave', forceEndDrag);

// 鼠标靠近：仅在闲置/坐下时短暂“注意到你”并暂停；走路途中不中断，避免“该走却站着”
        pet.addEventListener('pointerenter', () => {
            noteInteract(0.02);
            if (mode === 'idle' || mode === 'sit') {
                mode = 'hover-idle';
                applyFacing();
            }
        });
        pet.addEventListener('pointerleave', () => {
            if (mode === 'hover-idle') {
                if (Math.random() < 0.18) {
                    mode = 'wavebye';   // 偶尔挥手/飞吻道别
                    frameIdx = 0; lastFrameTs = 0; applyFacing();
                    petSayAI(WAVEBYE_MSGS[Math.floor(Math.random() * WAVEBYE_MSGS.length)], 2200, '主人走开了，你挥手飞吻道别');
                    modeUntil = performance.now() + 2000;
                } else {
                    mode = 'idle';
                    modeUntil = performance.now() + 800;
                }
            }
        });

        // 记录用户最近一次操作，供“调皮挪窗”判断用户是否在场
        ['mousemove', 'keydown', 'pointerdown'].forEach(function (ev) {
            document.addEventListener(ev, function () { lastUserActive = performance.now(); }, { passive: true });
        });

        // ===== 桌宠对桌面图标的反应 =====
        // lookDir: 0=不注视, -1=看向左, 1=看向右（作用在 pet 容器，不影响 .pet-body 与 sprite）
        let lookDir = 0;
        function applyLook() {
            if (mode === 'approach' || mode === 'tease' || mode === 'iconprank') { lookDir = 0; pet.style.transform = 'scale(var(--pet-scale))'; return; }
            if (lookDir === 0) { pet.style.transform = 'scale(var(--pet-scale))'; return; }
            pet.style.transform = 'rotate(' + (lookDir * 7) + 'deg) scale(1.04) scale(var(--pet-scale))';
        }
        // 传入图标中心 x 坐标；传 null/undefined 取消注视
        function lookAt(targetX) {
            noteInteract(0.03);
            if (!targetX || dragging || flying) { lookDir = 0; if (!flying) applyLook(); return; }
            const cx = posX + pet.offsetWidth / 2;
            lookDir = targetX < cx ? -1 : 1;
            say('咦？', 1000);
            applyLook();
        }
        // 桌面图标被点击打开时，桌宠欢呼
        function cheer() {
            if (dragging || flying) return;
            if (nightMode) nightWakeUntil = performance.now() + 30000;   // 夜里摸我，陪你一会儿
            noteInteract(0.1);
            mode = 'happy';
            frameIdx = 0;
            lastFrameTs = 0;
            applyFacing();
            chime();
            hearts(mood > 0.66 ? 5 : 3);
            petSayAI('打开啦~', 2200, '主人的图标打开了，你高兴地欢呼');
            modeUntil = performance.now() + 1800;
        }
        // 右键桌宠：弹出玻璃菜单（同时也可通过菜单按钮 ⋮ 打开）
        const petMenu = document.createElement('div');
        petMenu.className = 'pet-menu';
        petMenu.innerHTML =
            '<div class="pet-menu-item" data-key="mood"></div>' +
            '<div class="pet-menu-item" data-key="ai"></div>' +
            '<div class="pet-menu-item" data-key="night"></div>' +
            '<div class="pet-menu-item" data-key="lockWindow"></div>' +
            '<div class="pet-menu-item" data-key="lockIcon"></div>' +
            '<div class="pet-menu-item" data-key="hideSelf"></div>' +
            '<div class="pet-menu-item pet-size-row" data-key="size">' +
                '<span class="pet-size-label">大小</span>' +
                '<span class="pet-size-ctrl">' +
                    '<button type="button" data-act="dec" title="缩小">－</button>' +
                    '<button type="button" data-act="reset" title="恢复默认">重置</button>' +
                    '<button type="button" data-act="inc" title="放大">＋</button>' +
                '</span>' +
            '</div>' +
            '<div class="pet-menu-item" data-key="arrange">整理图标</div>';
        document.body.appendChild(petMenu);
        function moodLabelText() {
            return mood > 0.66 ? '开心' : (mood > 0.33 ? '不错' : '无聊');
        }
        function moodLabelColor() {
            return mood > 0.66 ? '#6be3a2' : (mood > 0.33 ? '#ffd76b' : '#9aa3b2');
        }
        function refreshPetMenu() {
            const moodEl = petMenu.querySelector('[data-key="mood"]');
            moodEl.textContent = '心情：' + moodLabelText();
            moodEl.style.color = moodLabelColor();
            petMenu.querySelector('[data-key="ai"]').textContent = '灵云AI对话：' + (PET_AI_ON ? '开' : '关');
            petMenu.querySelector('[data-key="night"]').textContent = '夜间休息：' + (NIGHT_OFF ? '关' : '开');
            petMenu.querySelector('[data-key="lockWindow"]').textContent = '禁止宠物挪窗口：' + (LOCK_WINDOW ? '开' : '关');
            petMenu.querySelector('[data-key="lockIcon"]').textContent = '禁止宠物挪图标：' + (LOCK_ICON ? '开' : '关');
            petMenu.querySelector('[data-key="hideSelf"]').textContent = '隐藏自己：' + (PET_HIDDEN ? '开' : '关');
            const sizeLabel = petMenu.querySelector('.pet-size-label');
            if (sizeLabel) sizeLabel.textContent = '大小 ' + Math.round(petScale * 100) + '%';
        }
        // 应用“隐藏自己”开关（仅隐藏桌宠本体，任务栏图标与菜单仍可呼出以恢复）
        function applyPetHidden() {
            pet.style.display = PET_HIDDEN ? 'none' : '';
        }
        function showPetMenu(anchorX, anchorY, placement) {
            refreshPetMenu();
            // 先临时显示以量取菜单真实尺寸，避免写死高度导致底部超出屏幕
            petMenu.style.visibility = 'hidden';
            petMenu.style.display = 'block';
            const mw = petMenu.offsetWidth || 184;
            const mh = petMenu.offsetHeight || 250;
            let x = Math.max(8, Math.min(anchorX, window.innerWidth - mw - 8));
            let y;
            // placement='top'：贴在锚点上方（任务栏在底部时）；否则默认向下弹，放不下则向上翻
            if (placement === 'top' || anchorY + mh > window.innerHeight - 8) {
                y = anchorY - mh;
            } else {
                y = anchorY;
            }
            y = Math.max(8, Math.min(y, window.innerHeight - mh - 8));
            petMenu.style.left = x + 'px';
            petMenu.style.top = y + 'px';
            petMenu.style.visibility = '';
            petMenu.style.display = 'block';
        }
        window.showPetMenu = showPetMenu;
        petMenu.querySelectorAll('.pet-menu-item').forEach(function (it) {
            it.addEventListener('click', function (e) {
                if (e.target.closest('.pet-size-ctrl')) return;   // 大小调节由下方按钮单独处理，不关闭菜单
                const k = it.getAttribute('data-key');
                if (k === 'ai') {
                    PET_AI_ON = !PET_AI_ON;
                    try { localStorage.setItem('petAIOn', PET_AI_ON ? '1' : '0'); } catch (err) { /* 忽略 */ }
                    say('AI对话：' + (PET_AI_ON ? '开~' : '关'), 1600);
                } else if (k === 'night') {
                    NIGHT_OFF = !NIGHT_OFF;   // 关闭后夜晚不再自动去角落犯困，方便测试
                    try { localStorage.setItem('petNightOff', NIGHT_OFF ? '1' : '0'); } catch (err) { /* 忽略 */ }
                    say('夜间休息：' + (NIGHT_OFF ? '已关闭' : '开启'), 1600);
                } else if (k === 'lockWindow') {
                    LOCK_WINDOW = !LOCK_WINDOW;
                    try { localStorage.setItem('petLockWindow', LOCK_WINDOW ? '1' : '0'); } catch (err) { /* 忽略 */ }
                    say(LOCK_WINDOW ? '好啦，我不挪你的窗口了' : '好奇心回来啦，偶尔还是会戳戳窗口', 1800);
                } else if (k === 'lockIcon') {
                    LOCK_ICON = !LOCK_ICON;
                    try { localStorage.setItem('petLockIcon', LOCK_ICON ? '1' : '0'); } catch (err) { /* 忽略 */ }
                    say(LOCK_ICON ? '好啦，我不动你的图标了' : '手指痒痒…看到图标还想搬', 1800);
                } else if (k === 'hideSelf') {
                    PET_HIDDEN = !PET_HIDDEN;
                    try { localStorage.setItem('petHidden', PET_HIDDEN ? '1' : '0'); } catch (err) { /* 忽略 */ }
                    applyPetHidden();
                    if (PET_HIDDEN) { petMenu.style.display = 'none'; return; }
                    say('我又出来啦~', 1500);
                } else if (k === 'arrange') {
                    if (window.arrangeIcons) window.arrangeIcons();   // 按网格重新排齐所有图标
                    say('帮你整理好啦~', 1500);
                }
                refreshPetMenu();
                petMenu.style.display = 'none';
            });
        });
        // 大小调节按钮（不关闭菜单，可连续调整；每次点击实时缩放整个桌宠）
        petMenu.querySelectorAll('.pet-size-ctrl button').forEach(function (b) {
            b.addEventListener('click', function (e) {
                e.stopPropagation();
                const act = b.getAttribute('data-act');
                if (act === 'inc') setPetScale(petScale + 0.15);
                else if (act === 'dec') setPetScale(petScale - 0.15);
                else setPetScale(1);
                refreshPetMenu();
            });
        });
        // 菜单按钮：点击打开菜单，阻止冒泡避免触发拖拽
        menuBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        menuBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            e.preventDefault();
            const rect = menuBtn.getBoundingClientRect();
            showPetMenu(rect.left, rect.bottom + 4);
        });
        // 任务栏宠物图标：点击弹出菜单（在任务栏上方弹出），再次点击关闭
        const petTrayBtn = document.getElementById('petTrayBtn');
        if (petTrayBtn) {
            petTrayBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                e.preventDefault();
                const rect = petTrayBtn.getBoundingClientRect();
                if (petMenu.style.display === 'block') {
                    petMenu.style.display = 'none';
                } else {
                    showPetMenu(rect.left, rect.top, 'top');   // 'top'：从任务栏往上弹
                }
            });
        }
        pet.addEventListener('contextmenu', function (e) {
            e.preventDefault(); e.stopPropagation();
            showPetMenu(e.clientX, e.clientY);
        });
        document.addEventListener('click', function (e) {
            if (petMenu.style.display !== 'none' && !petMenu.contains(e.target)) petMenu.style.display = 'none';
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') petMenu.style.display = 'none'; });

        window.desktopPet = { lookAt: lookAt, cheer: cheer };

        window.addEventListener('resize', () => {
            const b = bounds();
            posX = Math.min(b[1], Math.max(b[0], posX));
            posY = Math.min(b[3], Math.max(b[2], posY));
            pet.style.left = posX + 'px';
            pet.style.top = posY + 'px';
        });

        // 整点 / 傍晚主动播报（不打扰睡觉/音乐/拖拽状态）
        let _lastHour = new Date().getHours();
        setInterval(function () {
            const h = new Date().getHours();
            if (h === _lastHour) return;
            _lastHour = h;
            if (dragging || flying || musicActive || mode === 'sleep' || nightMode) return;
            if (h === 18) petSayAI('傍晚啦，主人吃饭没~', 2400, '傍晚到了你提醒主人吃饭');
            else if (h === 12) petSayAI('中午好呀~', 2000, '中午了你打招呼');
            else if (h === 0) petSayAI('新的一天开始啦~', 2200, '零点了你迎接新的一天');
            else petSayAI(h + '点啦~', 1800, '整点了你报时');
        }, 60000);

        // 应用“隐藏自己”持久化状态（跨刷新保持）
        applyPetHidden();

        // 开机问候：挥手 + 文字
        mode = 'wave';
        modeUntil = performance.now() + 3000;
        frameIdx = 0;
        updateWeatherDot();
        petSayAI('你好呀~', 2500, '你刚被召唤出来，和主人打招呼');
        requestAnimationFrame(loop);
    })();
