/* 灵云音乐播放器（共享）：本地歌曲 + 点歌
 * - 参考 lym.html 的 /lym/api/music 接口做点歌搜索与播放
 * - 本地歌曲：<input type=file> 选择后直接播放
 * - 自建 AnalyserNode，暴露 window.musicPlayer.{analyser, isPlaying}
 *   桌面宠物读取它来跟随节奏跳舞（不再读电台 analyser）
 */
(function () {
    'use strict';

    var widget = document.getElementById('musicWidget');
    if (!widget) return;

    var API = '/lym/api/music';
    var TYPES = [
        ['all', '全部'], ['yc', '原创'], ['fc', '翻唱'], ['bz', '伴奏'],
        ['wy', '网易云'], ['qq', 'QQ音乐'], ['kugou', '酷狗'], ['kuwo', '酷我'],
        ['migu', '咪咕'], ['qianqian', '千千'], ['soda', 'Soda']
    ];

    var ICON_PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    var ICON_PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    var ICON_VOL_HIGH = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><path d="M14 8a5 5 0 0 1 0 8"/><path d="M17 5a10 10 0 0 1 0 14"/></svg>';
    var ICON_VOL_LOW = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><path d="M14 8a5 5 0 0 1 0 8"/></svg>';
    var ICON_VOL_MUTE = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><line x1="15" y1="9" x2="21" y2="15"/><line x1="21" y1="9" x2="15" y2="15"/></svg>';

    var audio = document.getElementById('musicAudio');
    var playBtn = document.getElementById('musicPlayBtn');
    var volSlider = document.getElementById('musicVolSlider');
    var volIcon = document.getElementById('musicVolIcon');
    var titleEl = document.getElementById('musicTitle');
    var artistEl = document.getElementById('musicArtist');
    var closeBtn = document.getElementById('musicClose');
    var tabLocal = document.getElementById('tabLocal');
    var tabSearch = document.getElementById('tabSearch');
    var paneLocal = document.getElementById('paneLocal');
    var paneSearch = document.getElementById('paneSearch');
    var fileBtn = document.getElementById('musicFileBtn');
    var fileInput = document.getElementById('musicFileInput');
    var fileNameEl = document.getElementById('musicFileName');
    var kwInput = document.getElementById('musicKw');
    var searchBtn = document.getElementById('musicSearchBtn');
    var filtersEl = document.getElementById('musicFilters');
    var resultsEl = document.getElementById('musicResults');
    var dot = document.getElementById('musicDot');
    var viz = document.getElementById('musicViz');

    /* ===== 音频图：analyser → destination（本播放器本身就是输出） ===== */
    var audioCtx = null, analyser = null, isConnected = false;
    var isPlaying = false;
    var useGraph = true; // 是否把音频接入 Web Audio（taint/跨域失败时置 false 以免静音）

    function initAudio() {
        if (!useGraph || isConnected) return;
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64; // frequencyBinCount = 32
            var src = audioCtx.createMediaElementSource(audio);
            src.connect(analyser);
            analyser.connect(audioCtx.destination);
            isConnected = true;
        } catch (e) {
            console.log('music audio init error', e);
        }
    }

    // 暴露给桌面宠物（getter 实时返回闭包内最新值）
    window.musicPlayer = {
        get analyser() { return analyser; },
        get isPlaying() { return isPlaying; }
    };

    /* ===== 面板开关（与电台互斥，避免重叠突兀） ===== */
    function openWidget() {
        widget.classList.add('active');
        var rb = document.getElementById('radioWidget');
        if (rb) rb.classList.remove('active');
        var mb = document.getElementById('musicBtn');
        if (mb) mb.classList.add('active');
        requestAnimationFrame(initViz);
    }
    function closeWidget() {
        widget.classList.remove('active');
        var mb = document.getElementById('musicBtn');
        if (mb) mb.classList.remove('active');
    }
    var musicBtn = document.getElementById('musicBtn');
    if (musicBtn) {
        musicBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (widget.classList.contains('active')) closeWidget(); else openWidget();
        });
    }
    // 点电台按钮时也关掉音乐面板（互斥）
    var radioBtn = document.getElementById('radioBtn');
    if (radioBtn) radioBtn.addEventListener('click', closeWidget);
    if (closeBtn) closeBtn.addEventListener('click', closeWidget);
    document.addEventListener('click', function (e) {
        if (!widget.classList.contains('active')) return;
        if (widget.contains(e.target)) return;
        if (musicBtn && musicBtn.contains(e.target)) return;
        closeWidget();
    });

    /* ===== 播放控制 ===== */
    function loadTrack(title, artist, autoplay) {
        titleEl.textContent = title || '未知';
        artistEl.textContent = artist || '';
        playBtn.disabled = false;
        if (autoplay) play();
    }
    function play() {
        initAudio();
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        audio.play().catch(function () { artistEl.textContent = '播放失败'; });
    }
    function pause() { audio.pause(); }
    function toggle() { if (!audio.src) return; if (audio.paused) play(); else pause(); }
    if (playBtn) playBtn.addEventListener('click', toggle);

    function updateVolIcon() {
        if (!volIcon) return;
        var v = audio.muted ? 0 : audio.volume;
        volIcon.innerHTML = (v === 0) ? ICON_VOL_MUTE : (v < 0.5 ? ICON_VOL_LOW : ICON_VOL_HIGH);
    }
    function applyVol() { audio.volume = (volSlider ? volSlider.value : 80) / 100; updateVolIcon(); }
    if (volSlider) volSlider.addEventListener('input', applyVol);
    if (volIcon) volIcon.addEventListener('click', function () { audio.muted = !audio.muted; updateVolIcon(); });

    audio.addEventListener('play', function () { isPlaying = true; playBtn.innerHTML = ICON_PAUSE; if (dot) dot.classList.remove('offline'); });
    audio.addEventListener('pause', function () { isPlaying = false; playBtn.innerHTML = ICON_PLAY; if (dot) dot.classList.add('offline'); });
    audio.addEventListener('ended', function () { nextInList(); });
    audio.addEventListener('error', function () { artistEl.textContent = '加载失败'; });

    /* ===== 本地歌曲 ===== */
    if (fileBtn && fileInput) {
        fileBtn.addEventListener('click', function () { fileInput.click(); });
        fileInput.addEventListener('change', function () {
            var f = fileInput.files && fileInput.files[0];
            if (!f) return;
            audio.src = URL.createObjectURL(f);
            audio.muted = false;
            useGraph = true;
            curList = null; playingId = ''; qIdx = -1;
            if (fileNameEl) fileNameEl.textContent = f.name;
            loadTrack(f.name.replace(/\.[^.]+$/, ''), '本地文件', true);
        });
    }

    /* ===== 点歌（参考 lym.html 接口） ===== */
    var curType = 'all', curKw = '', curPage = 1, curList = null, playingId = '', qIdx = -1;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
        });
    }
    function normSearch(it) {
        return {
            id: (it.songType || 'x') + '_' + it.songId,
            songId: it.songId, songType: it.songType,
            title: it.name, artist: it.singer || '未知',
            quality: it.quality || '', sizeText: it.sizeText || '', typeName: it.typeName || ''
        };
    }
    function streamUrl(it) { return API + '/stream?songId=' + it.songId + '&type=' + encodeURIComponent(it.songType || 'yc'); }

    function renderFilters() {
        if (!filtersEl) return;
        filtersEl.innerHTML = TYPES.map(function (t) {
            return '<span class="music-chip ' + (t[0] === curType ? 'on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</span>';
        }).join('');
        Array.prototype.forEach.call(filtersEl.querySelectorAll('.music-chip'), function (c) {
            c.addEventListener('click', function () {
                curType = c.dataset.t;
                Array.prototype.forEach.call(filtersEl.querySelectorAll('.music-chip'), function (x) {
                    x.classList.toggle('on', x.dataset.t === curType);
                });
                if (curKw) doSearch(1);
            });
        });
    }

    function doSearch(page) {
        var kw = kwInput ? kwInput.value.trim() : '';
        if (!kw) { if (kwInput) kwInput.focus(); return; }
        curKw = kw; curPage = page || 1;
        if (resultsEl) resultsEl.innerHTML = '<div class="music-empty"><span class="music-spin"></span> 搜索中…</div>';
        var lim = curType === 'all' ? 18 : 25;
        var url = API + '/search?kw=' + encodeURIComponent(kw) + '&type=' + curType + '&limit=' + lim + '&withUrl=0&page=' + curPage;
        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
            if (!data.ok) { if (resultsEl) resultsEl.innerHTML = '<div class="music-empty">' + esc(data.msg || '搜索失败') + '</div>'; return; }
            var list = (data.list || []).map(normSearch);
            if (curPage === 1) curList = [];
            list.forEach(function (x) { curList.push(x); });
            renderResults(curList, data.total || 0);
        }).catch(function (e) {
            if (resultsEl) resultsEl.innerHTML = '<div class="music-empty">请求失败：' + esc(e.message || e) + '</div>';
        });
    }

    function renderResults(list, total) {
        if (!resultsEl) return;
        if (!list || !list.length) { resultsEl.innerHTML = '<div class="music-empty">没有结果，换个词试试</div>'; return; }
        var html = list.map(function (it, i) {
            var playing = it.id === playingId;
            return '<div class="music-row ' + (playing ? 'playing' : '') + '" data-id="' + it.id + '">' +
                '<div class="mr-idx">' + (i + 1) + '</div>' +
                '<div class="mr-main"><div class="mr-name">' + esc(it.title) + '</div><div class="mr-art">' + esc(it.artist) + '</div></div>' +
                '<div class="mr-type">' + esc(it.typeName || '') + '</div>' +
                '<button class="mr-play" data-id="' + it.id + '">' + (playing ? '播放中' : '播放') + '</button>' +
                '</div>';
        }).join('');
        if (curList.length < total) html += '<div class="music-loadmore" data-page="' + (curPage + 1) + '">加载更多 ↓</div>';
        resultsEl.innerHTML = html;
        Array.prototype.forEach.call(resultsEl.querySelectorAll('.mr-play'), function (b) {
            b.addEventListener('click', function () { playSong(b.dataset.id); });
        });
        var lm = resultsEl.querySelector('.music-loadmore');
        if (lm) lm.addEventListener('click', function () { doSearch(parseInt(lm.dataset.page, 10)); });
    }

    // 用 fetch 把同源 stream 拉成 blob 再播放：保证 AnalyserNode 拿到干净数据（节奏跟随可用）；
    // 若同源 fetch 失败（多为跨域重定向且无 CORS 头），回退为直接设置 src 且不接管音频图，
    // 避免 taint 导致静音——此时仍可出声，只是桌宠不跟随节奏。
    function playStreamUrl(url, title, artist) {
        if (artistEl) artistEl.textContent = '加载中…';
        fetch(url).then(function (r) {
            if (!r.ok) throw new Error('bad status ' + r.status);
            return r.blob();
        }).then(function (blob) {
            useGraph = true;
            audio.src = URL.createObjectURL(blob);
            loadTrack(title, artist, true);
        }).catch(function () {
            useGraph = false;
            audio.src = url;
            loadTrack(title, artist, true);
        });
    }

    function playSong(id) {
        if (!curList) return;
        var it = null;
        for (var i = 0; i < curList.length; i++) { if (curList[i].id === id) { it = curList[i]; qIdx = i; break; } }
        if (!it) return;
        playingId = id;
        audio.muted = false;
        playStreamUrl(streamUrl(it), it.title, it.artist);
        Array.prototype.forEach.call(resultsEl.querySelectorAll('.music-row'), function (r) {
            var p = r.querySelector('.mr-play');
            if (p) p.textContent = r.dataset.id === id ? '播放中' : '播放';
            r.classList.toggle('playing', r.dataset.id === id);
        });
    }
    function nextInList() {
        if (curList && curList.length && qIdx >= 0) {
            var n = (qIdx + 1) % curList.length;
            playSong(curList[n].id);
        }
    }
    if (searchBtn) searchBtn.addEventListener('click', function () { doSearch(1); });
    if (kwInput) kwInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(1); });

    /* ===== 分段标签（本地 / 点歌） ===== */
    function showTab(src) {
        if (src === 'local') {
            if (tabLocal) tabLocal.classList.add('active');
            if (tabSearch) tabSearch.classList.remove('active');
            if (paneLocal) paneLocal.classList.remove('hidden');
            if (paneSearch) paneSearch.classList.add('hidden');
        } else {
            if (tabSearch) tabSearch.classList.add('active');
            if (tabLocal) tabLocal.classList.remove('active');
            if (paneSearch) paneSearch.classList.remove('hidden');
            if (paneLocal) paneLocal.classList.add('hidden');
        }
    }
    if (tabLocal) tabLocal.addEventListener('click', function () { showTab('local'); });
    if (tabSearch) tabSearch.addEventListener('click', function () { showTab('search'); });

    /* ===== 可视化（频率柱状，与电台波形呼应） ===== */
    var vctx = null;
    var freqData = new Uint8Array(32);
    function initViz() {
        if (!viz) return;
        var r = viz.getBoundingClientRect();
        viz.width = r.width || 300;
        viz.height = r.height || 150;
        vctx = viz.getContext('2d');
    }
    function drawViz() {
        requestAnimationFrame(drawViz);
        if (!vctx || !viz) return;
        var w = viz.width, h = viz.height;
        vctx.clearRect(0, 0, w, h);
        var i, n = 16, bw = w / n;
        if (!analyser) {
            vctx.fillStyle = 'rgba(255,255,255,0.18)';
            for (i = 0; i < n; i++) {
                var bh = 4 + (Math.sin(Date.now() / 400 + i) + 1) * 3;
                vctx.fillRect(i * bw + 4, h - bh, bw - 8, bh);
            }
            return;
        }
        analyser.getByteFrequencyData(freqData);
        for (i = 0; i < n; i++) {
            var v = freqData[i] / 255;
            var bar = Math.max(3, v * h);
            vctx.fillStyle = 'rgba(150,210,255,' + (0.35 + 0.65 * v) + ')';
            vctx.fillRect(i * bw + 3, h - bar, bw - 6, bar);
        }
    }

    /* ===== 初始化 ===== */
    renderFilters();
    applyVol();
    if (playBtn) playBtn.innerHTML = ICON_PLAY;
    if (volIcon) volIcon.innerHTML = ICON_VOL_HIGH;
    setTimeout(function () { initViz(); drawViz(); }, 300);
    window.addEventListener('resize', initViz);
})();
