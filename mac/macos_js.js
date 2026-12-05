// 调试日志函数
function log(msg) {
    console.log(msg);
}

let startBtn, startMenu, desktopIcons, windowsContainer, contextMenu, taskbarWindows;
let wallpaperPicker, wallpaperPickerClose, wallpaperGrid, wallpaperUrlInput, wallpaperCustomButton;
let contextSetWallpaper, wallpaper, wallpaperFileInput, wallpaperUploadButton, themeModeToggle;
let windows = [];
let zIndexCounter = 101;

function initElements() {
    log('initElements() 开始');
    startBtn = document.getElementById('startBtn');
    startMenu = document.getElementById('startMenu');
    desktopIcons = document.getElementById('desktopIcons');
    windowsContainer = document.getElementById('windowsContainer');
    contextMenu = document.getElementById('contextMenu');
    taskbarWindows = document.getElementById('taskbarWindows');
    wallpaperPicker = document.getElementById('wallpaperPicker');
    wallpaperPickerClose = document.getElementById('wallpaperPickerClose');
    wallpaperGrid = document.getElementById('wallpaperGrid');
    wallpaperUrlInput = document.getElementById('wallpaperUrlInput');
    wallpaperCustomButton = document.getElementById('wallpaperCustomButton');
    contextSetWallpaper = document.getElementById('contextSetWallpaper');
    wallpaper = document.querySelector('.wallpaper');
    wallpaperFileInput = document.getElementById('wallpaperFileInput');
    wallpaperUploadButton = document.getElementById('wallpaperUploadButton');
    themeModeToggle = document.getElementById('themeModeToggle');
    log('initElements() 完成');
}

// ============ AI 功能 ============
const aiHandler = {
    apiUrl: 'https://api.sizhi.com/chat',
    appid: '03408fa82f8d4398bd37dd5591014c78',
    currentBotBubble: null,
    isStreaming: false,

    generateUserId() {
        const ua = navigator.userAgent.replace(/[^a-zA-Z0-9]/g, '');
        return `user_${ua.slice(0, 10)}_${Date.now().toString(36)}`;
    }
};

function openAiPanel(presetQuestion = '') {
    document.getElementById('aiPanel').classList.add('active');
    document.getElementById('aiOverlay').classList.add('active');
    document.body.style.overflow = 'hidden';
    
    if (presetQuestion) {
        document.getElementById('aiInput').value = presetQuestion;
        setTimeout(() => sendAiMessage(), 100);
    } else {
        setTimeout(() => document.getElementById('aiInput').focus(), 300);
    }
}

function closeAiPanel() {
    document.getElementById('aiPanel').classList.remove('active');
    document.getElementById('aiOverlay').classList.remove('active');
    document.body.style.overflow = '';
}

function showAiWelcome() {
    document.getElementById('aiMessages').innerHTML = '';
    loadAiMessages();
}

function addAiMessage(text, sender, isStreaming = false, skipSave = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `ai-message ${sender}`;

    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.innerHTML = sender === 'user'
        ? '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></svg>'
        : '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="14" rx="4"/><circle cx="9" cy="12" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/><line x1="12" y1="16" x2="12" y2="19"/><line x1="9" y1="19" x2="15" y2="19"/></svg>';

    const bubble = document.createElement('div');
    bubble.className = `ai-bubble ${isStreaming ? 'streaming' : ''}`;
    bubble.textContent = text;

    if (sender === 'user') {
        msgDiv.appendChild(bubble);
        msgDiv.appendChild(avatar);
    } else {
        msgDiv.appendChild(avatar);
        msgDiv.appendChild(bubble);
    }

    document.getElementById('aiMessages').appendChild(msgDiv);
    document.getElementById('aiMessages').scrollTop = document.getElementById('aiMessages').scrollHeight;

    if (sender === 'bot') {
        aiHandler.currentBotBubble = bubble;
    }

    if (!skipSave) {
        saveAiMessage(text, sender);
    }

    return bubble;
}

function saveAiMessage(text, sender) {
    const messages = getAiMessages();
    messages.push({ text, sender, timestamp: Date.now() });
    localStorage.setItem('aiMessages', JSON.stringify(messages));
}

function getAiMessages() {
    const saved = localStorage.getItem('aiMessages');
    return saved ? JSON.parse(saved) : [];
}

function loadAiMessages() {
    const messages = getAiMessages();
    if (messages.length === 0) {
        addAiMessage('你好！我是灵云AI，输入问题开始对话吧。', 'bot');
        return;
    }
    messages.forEach(msg => {
        addAiMessage(msg.text, msg.sender, false, true);
    });
}

function clearAiMessages() {
    localStorage.removeItem('aiMessages');
    document.getElementById('aiMessages').innerHTML = '';
    addAiMessage('你好！我是灵云AI，输入问题开始对话吧。', 'bot');
}

function updateAiMessage(text, append = false) {
    if (!aiHandler.currentBotBubble) return;

    if (append) {
        aiHandler.currentBotBubble.textContent += text;
    } else {
        aiHandler.currentBotBubble.textContent = text;
    }

    document.getElementById('aiMessages').scrollTop = document.getElementById('aiMessages').scrollHeight;
}

function removeStreamingState() {
    if (aiHandler.currentBotBubble) {
        aiHandler.currentBotBubble.classList.remove('streaming');
        const botMessage = aiHandler.currentBotBubble.textContent.trim();
        if (botMessage) {
            saveAiMessage(botMessage, 'bot');
        }
    }
    aiHandler.isStreaming = false;
    document.getElementById('aiDot').classList.remove('thinking');
    document.getElementById('aiSendBtn').disabled = false;
}

function setAiThinking(thinking) {
    aiHandler.isStreaming = thinking;
    document.getElementById('aiDot').classList.toggle('thinking', thinking);
    document.getElementById('aiSendBtn').disabled = thinking;
}

function sendAiMessage() {
    const question = document.getElementById('aiInput').value.trim();
    if (!question || aiHandler.isStreaming) return;

    document.getElementById('aiInput').value = '';
    addAiMessage(question, 'user');
    addAiMessage('', 'bot', true, true);
    setAiThinking(true);

    const url = `${aiHandler.apiUrl}?appid=${aiHandler.appid}&userid=${aiHandler.generateUserId()}&spoken=${encodeURIComponent(question)}&stream=true`;

    fetch(url)
        .then(response => {
            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';

            function read() {
                return reader.read().then(({ done, value }) => {
                    if (done) {
                        removeStreamingState();
                        return;
                    }

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop();

                    lines.forEach(line => {
                        if (!line.trim() || !line.includes('data:')) return;

                        const dataStr = line.split('data:')[1]?.trim();
                        if (!dataStr) return;

                        try {
                            const data = JSON.parse(dataStr);
                            if (data.data?.info?.text) {
                                let text = data.data.info.text;
                                text = text.replace(/思知/g, '灵云智能');
                                updateAiMessage(text, true);
                            }
                        } catch (e) {
                            // 忽略解析错误
                        }
                    });

                    return read();
                });
            }

            return read();
        })
        .catch(err => {
            removeStreamingState();
            updateAiMessage('请求失败: ' + err.message);
        });
}

function handleAiKeyDown(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendAiMessage();
    }
}

// ============ 搜索功能 ============
function goToBaidu(keyword) {
    const encodedKeyword = encodeURIComponent(keyword);
    const url = `https://www.baidu.com/s?wd=${encodedKeyword}`;
    
    saveBrowsingHistory({
        url: url,
        title: `百度搜索: ${keyword}`,
        icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>'
    });
    
    window.open(url, '_blank');
}

function isAiQuery(input) {
    const trimmed = input.trim().toLowerCase();
    return trimmed.startsWith('ai-') || trimmed.startsWith('ai ');
}

function extractAiQuestion(input) {
    const trimmed = input.trim();
    if (trimmed.toLowerCase().startsWith('ai-')) return trimmed.slice(3).trim();
    if (trimmed.toLowerCase().startsWith('ai ')) return trimmed.slice(3).trim();
    return trimmed;
}

function getSearchHistory() {
    const saved = localStorage.getItem('searchHistory');
    return saved ? JSON.parse(saved) : [];
}

function saveSearchHistory(query) {
    if (!query.trim()) return;
    let history = getSearchHistory();
    history = history.filter(item => item.toLowerCase() !== query.toLowerCase());
    history.unshift(query);
    history = history.slice(0, 15);
    localStorage.setItem('searchHistory', JSON.stringify(history));
}

function renderSearchHistoryDropdown() {
    // 这里暂时不实现历史记录下拉菜单，因为HTML中没有对应的元素
}

function showSearchHistoryDropdown() {
    // 暂时不实现
}

function hideSearchHistoryDropdown() {
    // 暂时不实现
}

function executeSearch(value) {
    if (!value.trim()) return;

    saveSearchHistory(value);

    if (isAiQuery(value)) {
        const question = extractAiQuestion(value);
        const searchInput = document.getElementById('searchInput');
        if (searchInput) searchInput.value = '';
        openAiPanel(question);
        return;
    }

    goToBaidu(value);
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
}

// ============ 浏览历史功能 ============
function getBrowsingHistory() {
    const saved = localStorage.getItem('browsingHistory');
    return saved ? JSON.parse(saved) : [];
}

function saveBrowsingHistory(bookmark) {
    if (!bookmark || !bookmark.url) return;
    let history = getBrowsingHistory();
    history = history.filter(item => item.url !== bookmark.url);
    history.unshift({
        url: bookmark.url,
        title: bookmark.title,
        icon: bookmark.icon || '',
        time: Date.now()
    });
    history = history.slice(0, 50);
    localStorage.setItem('browsingHistory', JSON.stringify(history));
}

function clearBrowsingHistory() {
    localStorage.removeItem('browsingHistory');
}

function getHistoryIframeHtml() {
    const history = getBrowsingHistory();
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const textPrimary = isDark ? 'rgba(255,255,255,0.9)' : 'rgba(30,30,50,0.9)';
    const textSecondary = isDark ? 'rgba(255,255,255,0.7)' : 'rgba(30,30,50,0.7)';
    const textMuted = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(30,30,50,0.4)';
    const borderColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    const hoverBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
    const bodyBg = isDark ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.5)';
    
    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                /* 历史记录窗口滚动条 - 与主界面统一风格，跟随深浅主题 */
                * {
                    scrollbar-width: thin;
                    scrollbar-color: ${isDark ? 'rgba(255,255,255,0.22) rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.2) rgba(0,0,0,0.05)'};
                }
                ::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                ::-webkit-scrollbar-track {
                    background: ${isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)'};
                    border-radius: 9999px;
                }
                ::-webkit-scrollbar-thumb {
                    background-color: ${isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)'};
                    border-radius: 9999px;
                    border: 2px solid transparent;
                    background-clip: padding-box;
                    transition: background-color 0.25s ease;
                }
                ::-webkit-scrollbar-thumb:hover {
                    background-color: ${isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)'};
                }
                ::-webkit-scrollbar-corner {
                    background: transparent;
                }
                body {
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    padding: 16px;
                    background: ${bodyBg};
                    min-height: 100vh;
                }
                .header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 16px;
                    padding-bottom: 12px;
                    border-bottom: 1px solid ${borderColor};
                }
                .title {
                    font-size: 15px;
                    color: ${textPrimary};
                }
                .clear-btn {
                    background: rgba(232, 17, 35, 0.1);
                    border: 1px solid rgba(232, 17, 35, 0.3);
                    color: #e81123;
                    padding: 6px 12px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                }
                .clear-btn:hover {
                    background: rgba(232, 17, 35, 0.2);
                }
                .history-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 10px 12px;
                    margin-bottom: 4px;
                    border-radius: 6px;
                    cursor: pointer;
                    transition: background 0.15s;
                }
                .history-item:hover {
                    background: ${hoverBg};
                }
                .item-icon {
                    width: 28px;
                    height: 28px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 16px;
                    flex-shrink: 0;
                }
                .item-icon img {
                    width: 100%;
                    height: 100%;
                    object-fit: contain;
                    border-radius: 4px;
                    display: block;
                }
                .item-info {
                    flex: 1;
                    min-width: 0;
                }
                .item-title {
                    font-size: 13px;
                    color: ${textPrimary};
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .item-url {
                    font-size: 11px;
                    color: ${textSecondary};
                    margin-top: 2px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .empty-state {
                    text-align: center;
                    padding: 40px 20px;
                    color: ${textMuted};
                    font-size: 13px;
                }
            </style>
        </head>
        <body>
            <div class="header">
                <span class="title">浏览历史 (${history.length})</span>
                ${history.length > 0 ? '<button class="clear-btn" onclick="parent.clearHistoryAndRefresh()">清空历史</button>' : ''}
            </div>
            <div id="historyList">
                ${history.length === 0 ? 
                    '<div class="empty-state">暂无浏览历史<br>打开网页后会自动记录在这里</div>' :
                    history.map(item => {
                        const icon = item.icon || '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
                        return `
                        <div class="history-item" onclick="parent.openHistoryItem('${encodeURIComponent(item.url)}', '${encodeURIComponent(item.title)}', '${encodeURIComponent(icon)}')">
                            <span class="item-icon">${icon}</span>
                            <div class="item-info">
                                <div class="item-title">${item.title}</div>
                                <div class="item-url">${item.url}</div>
                            </div>
                        </div>
                        `;
                    }).join('')
                }
            </div>
        </body>
        </html>
    `;
}

function openHistoryWindow() {
    openWindow({
        id: 'history_list',
        title: '历史记录',
        url: 'about:blank',
        icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="12" height="18" rx="2"/><path d="M7 7h2v14H7a2 2 0 0 1-2-2V7z"/><line x1="12" y1="8" x2="16" y2="8"/><line x1="12" y1="12" x2="16" y2="12"/><line x1="12" y1="16" x2="14" y2="16"/></svg>',
        desc: '浏览历史记录',
        tags: [],
        _historyWindow: true
    });
    
    setTimeout(() => {
        const allWindows = document.querySelectorAll('.window');
        for (const win of allWindows) {
            const title = win.querySelector('.window-title');
            if (title && title.textContent.includes('历史记录')) {
                const iframe = win.querySelector('.window-iframe');
                if (iframe) iframe.srcdoc = getHistoryIframeHtml();
                win.querySelector('.window-address-bar').value = '浏览历史记录';
                break;
            }
        }
    }, 50);
}

window.openHistoryItem = function(url, title, icon) {
    window.open(decodeURIComponent(url), '_blank');
};

window.clearHistoryAndRefresh = function() {
    clearBrowsingHistory();
    const allWindows = document.querySelectorAll('.window');
    for (const win of allWindows) {
        const title = win.querySelector('.window-title');
        if (title && title.textContent.includes('历史记录')) {
            const iframe = win.querySelector('.window-iframe');
            if (iframe) iframe.srcdoc = getHistoryIframeHtml();
            break;
        }
    }
};

function toggleHistoryWindow() {
    const allWindows = document.querySelectorAll('.window');
    for (const win of allWindows) {
        const header = win.querySelector('.window-header');
        if (header && header.dataset.title === '历史记录') {
            if (win.classList.contains('active')) {
                win.classList.remove('active');
            } else {
                win.classList.add('active');
                win.style.zIndex = zIndexCounter++;
            }
            return;
        }
    }
    openHistoryWindow();
}

function showConfirmDialog(callback) {
    const overlay = document.getElementById('confirmDialogOverlay');
    const cancelBtn = document.getElementById('confirmDialogCancel');
    const confirmBtn = document.getElementById('confirmDialogConfirm');
    
    overlay.classList.add('active');
    
    const closeDialog = () => {
        overlay.classList.remove('active');
        cancelBtn.removeEventListener('click', closeDialog);
        confirmBtn.removeEventListener('click', handleConfirm);
    };
    
    const handleConfirm = () => {
        closeDialog();
        callback();
    };
    
    cancelBtn.addEventListener('click', closeDialog);
    confirmBtn.addEventListener('click', handleConfirm);
}

function clearCache() {
    showConfirmDialog(() => {
        const keys = [
            'aiMessages',
            'searchHistory',
            'browsingHistory',
            'desktopWallpaperMac',
            'themeMode'
        ];
        
        keys.forEach(key => {
            localStorage.removeItem(key);
        });
        
        location.reload();
    });
}

// ============ Apple菜单功能 ============
function initAppleMenu() {
    const appleMenuBtn = document.getElementById('appleMenuBtn');
    const appleMenu = document.getElementById('appleMenu');
    const appleAbout = document.getElementById('appleAbout');
    const appleWallpaper = document.getElementById('appleWallpaper');
    const appleAi = document.getElementById('appleAi');
    const appleRadio = document.getElementById('appleRadio');
    const appleHistory = document.getElementById('appleHistory');
    const appleRefresh = document.getElementById('appleRefresh');
    const appleSettings = document.getElementById('appleSettings');
    
    if (!appleMenuBtn || !appleMenu) return;
    
    appleMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        appleMenu.classList.toggle('active');
    });
    
    document.addEventListener('click', (e) => {
        if (!appleMenu.contains(e.target) && e.target !== appleMenuBtn) {
            appleMenu.classList.remove('active');
        }
    });
   
document.getElementById('windows').addEventListener('click', () => {
    window.location.href = 'https://zilingwj.github.io/index.html?c';
});
 
    if (appleAbout) {
        appleAbout.addEventListener('click', () => {
            alert('LingYun Desktop\n版本 1.0.0');
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleWallpaper) {
        appleWallpaper.addEventListener('click', () => {
            openWallpaperPicker();
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleAi) {
        appleAi.addEventListener('click', () => {
            openAiPanel();
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleRadio) {
        appleRadio.addEventListener('click', () => {
            const widget = document.getElementById('radioWidget');
            widget.classList.add('active');
            if (!radioWidget) {
                radioWidget = new RadioWidget();
                window.radioWidget = radioWidget;
            }
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleHistory) {
        appleHistory.addEventListener('click', () => {
            toggleHistoryWindow();
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleSettings) {
        appleSettings.addEventListener('click', () => {
            openWallpaperPicker();
            appleMenu.classList.remove('active');
        });
    }
    
    if (appleRefresh) {
        appleRefresh.addEventListener('click', () => {
            location.reload();
        });
    }
}

// ============ Dock固定应用初始化 ============
function initDockApps() {
    const dockApps = document.getElementById('dockApps');
    if (!dockApps) return;
    
    // 固定选取bookmarks中的前8个应用
    const availableApps = bookmarks.filter(b => b.open !== '1').slice(0, 8);
    const selectedApps = [...availableApps];
    
    // 添加搜索按钮在最后
    selectedApps.push({ icon: '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>', title: '搜索', action: 'search' });
    
    dockApps.innerHTML = '';
    
    selectedApps.forEach(app => {
        const appEl = document.createElement('div');
        appEl.className = 'dock-app';
        appEl.title = app.title;
        
        const iconEl = document.createElement('div');
        iconEl.className = 'dock-app-icon';
        
        if (app.icon && (app.icon.startsWith('<img') || app.icon.startsWith('<svg'))) {
            iconEl.innerHTML = app.icon;
        } else {
            iconEl.innerHTML = app.icon || '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>';
        }
        
        appEl.appendChild(iconEl);
        
        appEl.addEventListener('click', () => {
            if (app.action === 'search') {
                const searchModal = document.getElementById('searchModal');
                const searchOverlay = document.getElementById('searchOverlay');
                if (searchModal && searchOverlay) {
                    searchOverlay.classList.add('active');
                    searchModal.classList.add('active');
                    const searchInput = document.getElementById('searchModalInput');
                    if (searchInput) {
                        setTimeout(() => searchInput.focus(), 100);
                    }
                }
            } else {
                openWindow(app);
            }
        });
        
        dockApps.appendChild(appEl);
    });
}

// ============ 搜索框事件初始化 ============
function initSearchBoxEvents() {
}

// ============ 电台功能 ============
class RadioWidget {
    constructor() {
        this.audio = document.getElementById('radioAudio');
        this.isPlaying = false;
        this.config = null;
        this.currentTrackIndex = 0;
        this.basePath = 'https://zilingwj.github.io/player/computer/';
        this.audioContext = null;
        this.analyser = null;
        this.source = null;
        this.isConnected = false;

        this.initUI();
        this.loadConfig();
        this.initAudioContext();
    }

    resolvePath(filePath) {
        if (!filePath) return filePath;
        if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('/')) {
            return filePath;
        }
        return this.basePath + filePath;
    }

    initUI() {
        document.getElementById('radioPlayBtn').addEventListener('click', () => this.togglePlay());
        document.getElementById('radioVolSlider').addEventListener('input', e => {
            this.audio.volume = e.target.value / 100;
            this.updateVolIcon();
        });
        document.getElementById('radioVolIcon').addEventListener('click', () => {
            this.audio.muted = !this.audio.muted;
            this.updateVolIcon();
        });

        this.audio.addEventListener('ended', () => this.nextTrack());
    }

    initAudioContext() {
        if (!this.audio || this.isConnected) return;
        
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 64;
            
            this.source = this.audioContext.createMediaElementSource(this.audio);
            this.source.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);
            
            this.isConnected = true;
        } catch (e) {
            console.log('Audio context error:', e);
        }
    }

    updateVolIcon() {
        const icon = document.getElementById('radioVolIcon');
        if (this.audio.muted || this.audio.volume === 0) {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><line x1="15" y1="9" x2="21" y2="15"/><line x1="21" y1="9" x2="15" y2="15"/></svg>';
        } else if (this.audio.volume < 0.5) {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><path d="M14 8a5 5 0 0 1 0 8"/></svg>';
        } else {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2"><polygon points="4 9 2 9 2 15 4 15 9 18 9 6 4 9"/><path d="M14 8a5 5 0 0 1 0 8"/><path d="M17 5a10 10 0 0 1 0 14"/></svg>';
        }
    }

    async loadConfig() {
        try {
            const res = await fetch('https://zilingwj.github.io/player/computer/config.json?_=' + Date.now());
            if (!res.ok) throw new Error('HTTP ' + res.status);
            this.config = await res.json();

            if (this.config.tracks) {
                this.config.tracks = this.config.tracks.map(t => ({
                    ...t,
                    file: this.resolvePath(t.file)
                }));
            }
        } catch (e) {
            this.config = this.getDefaultConfig();
        }
        this.updateStatus();
        setInterval(() => this.updateStatus(), 1000);
    }

    getDefaultConfig() {
        const now = new Date();
        const tomorrow = new Date(now.getTime() + 86400000);
        return {
            name: "灵云电台",
            startTime: now.toISOString(),
            endTime: tomorrow.toISOString(),
            tracks: [
                {
                    title: "测试曲目",
                    artist: "请检查 player/config.json",
                    file: this.resolvePath("sound/test.mp3"),
                    duration: 372
                }
            ]
        };
    }

    getStatus() {
        const now = Date.now();
        const start = new Date(this.config.startTime).getTime();
        const end = this.config.endTime ? new Date(this.config.endTime).getTime() : Infinity;
        if (now < start) return { state: 'before', wait: start - now };
        if (now >= end) return { state: 'after' };
        return { state: 'live' };
    }

    getCurrentTrack() {
        const now = Date.now();
        const start = new Date(this.config.startTime).getTime();
        const elapsed = Math.floor((now - start) / 1000);

        let trackStart = 0;
        const tracks = this.config.tracks;

        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i];
            const trackEnd = trackStart + track.duration;
            if (elapsed >= trackStart && elapsed < trackEnd) {
                this.currentTrackIndex = i;
                return { track, offset: elapsed - trackStart, index: i };
            }
            trackStart = trackEnd;
        }

        const totalDuration = tracks.reduce((sum, t) => sum + t.duration, 0);
        const loopElapsed = elapsed % totalDuration;
        trackStart = 0;

        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i];
            const trackEnd = trackStart + track.duration;
            if (loopElapsed >= trackStart && loopElapsed < trackEnd) {
                this.currentTrackIndex = i;
                return { track, offset: loopElapsed - trackStart, index: i };
            }
            trackStart = trackEnd;
        }
        return null;
    }

    updateStatus() {
        const s = this.getStatus();
        const dot = document.getElementById('radioDot');
        const btn = document.getElementById('radioPlayBtn');

        if (s.state === 'before') {
            dot.classList.add('offline');
            btn.disabled = true;
            document.getElementById('radioTitle').textContent = '即将开播';
            document.getElementById('radioArtist').textContent = this.fmtTime(s.wait / 1000);
        } else if (s.state === 'after') {
            dot.classList.add('offline');
            btn.disabled = true;
            this.stop();
        } else {
            dot.classList.remove('offline');
            btn.disabled = false;

            const current = this.getCurrentTrack();
            if (current) {
                document.getElementById('radioTitle').textContent = current.track.title;
                document.getElementById('radioArtist').textContent = current.track.artist;
            }
        }
    }

    fmtTime(sec) {
        if (!isFinite(sec) || sec < 0) return '00:00';
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = Math.floor(sec % 60);
        if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    async togglePlay() {
        if (!this.config) return;

        if (this.isPlaying) {
            this.audio.pause();
            this.isPlaying = false;
            this.updatePlayIcon();
            return;
        }

        // 确保音频上下文已初始化（浏览器需要用户交互才能激活）
        if (!this.isConnected) {
            this.initAudioContext();
        }

        const current = this.getCurrentTrack();
        if (!current) {
            document.getElementById('radioTitle').textContent = '无可用曲目';
            return;
        }

        this.audio.src = current.track.file;
        this.audio.load();
        this.audio.volume = document.getElementById('radioVolSlider').value / 100;

        try {
            await new Promise((resolve, reject) => {
                let resolved = false;

                const onCanPlay = () => {
                    if (resolved) return;
                    resolved = true;
                    this.audio.currentTime = current.offset;
                    cleanup();
                    resolve();
                };

                const onError = () => {
                    if (resolved) return;
                    resolved = true;
                    cleanup();
                    reject(new Error(`加载失败: code=${this.audio.error?.code}`));
                };

                const cleanup = () => {
                    this.audio.removeEventListener('canplay', onCanPlay);
                    this.audio.removeEventListener('error', onError);
                };

                this.audio.addEventListener('canplay', onCanPlay);
                this.audio.addEventListener('error', onError);

                setTimeout(() => {
                    if (resolved) return;
                    resolved = true;
                    cleanup();
                    reject(new Error('加载超时(30s)'));
                }, 30000);
            });

            await this.audio.play();
            this.isPlaying = true;
            this.updatePlayIcon();
            document.getElementById('radioTitle').textContent = current.track.title;
            document.getElementById('radioArtist').textContent = current.track.artist;

        } catch (e) {
            document.getElementById('radioTitle').textContent = '播放失败: ' + e.message;
            this.isPlaying = false;
            this.updatePlayIcon();
        }
    }

    nextTrack() {
        this.currentTrackIndex = (this.currentTrackIndex + 1) % this.config.tracks.length;
        const track = this.config.tracks[this.currentTrackIndex];
        this.audio.src = track.file;
        this.audio.load();
        this.audio.play().then(() => {
            document.getElementById('radioTitle').textContent = track.title;
            document.getElementById('radioArtist').textContent = track.artist;
            this.isPlaying = true;
            this.updatePlayIcon();
        }).catch(e => {
            this.isPlaying = false;
            this.updatePlayIcon();
        });
    }

    updatePlayIcon() {
        const btn = document.getElementById('radioPlayBtn');
        btn.innerHTML = this.isPlaying 
            ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
            : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    }

    stop() {
        this.audio.pause();
        this.audio.src = '';
        this.isPlaying = false;
        this.updatePlayIcon();
    }
}

let radioWidget = null;

function initAiAndRadio() {
    const aiBtn = document.getElementById('aiBtn');
    const radioBtn = document.getElementById('radioBtn');
    const aiClose = document.getElementById('aiClose');
    const radioClose = document.getElementById('radioClose');
    const aiOverlay = document.getElementById('aiOverlay');
    const aiInput = document.getElementById('aiInput');
    const aiSendBtn = document.getElementById('aiSendBtn');

    aiBtn.addEventListener('click', () => {
        openAiPanel();
    });

    aiClose.addEventListener('click', closeAiPanel);
    aiOverlay.addEventListener('click', closeAiPanel);

    aiInput.addEventListener('keydown', handleAiKeyDown);
    aiSendBtn.addEventListener('click', sendAiMessage);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && document.getElementById('aiPanel').classList.contains('active')) {
            closeAiPanel();
        }
    });

    radioBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const widget = document.getElementById('radioWidget');
        widget.classList.toggle('active');
        
        if (widget.classList.contains('active')) {
            if (!radioWidget) {
                radioWidget = new RadioWidget();
                window.radioWidget = radioWidget;
            }
        }
    });

    radioClose.addEventListener('click', () => {
        document.getElementById('radioWidget').classList.remove('active');
    });

    document.addEventListener('click', (e) => {
        const radioWidgetEl = document.getElementById('radioWidget');
        if (!radioWidgetEl.contains(e.target) && !radioBtn.contains(e.target)) {
            radioWidgetEl.classList.remove('active');
        }
    });
    
    initSearchModal();
}

function initSearchModal() {
    const searchOverlay = document.getElementById('searchOverlay');
    const searchModal = document.getElementById('searchModal');
    const searchInput = document.getElementById('searchModalInput');
    const searchHistoryBtn = document.getElementById('searchHistoryBtn');
    const searchAiBtn = document.getElementById('searchAiBtn');
    const searchRadioBtn = document.getElementById('searchRadioBtn');
    
    function openSearchModal() {
        searchOverlay.classList.add('active');
        searchModal.classList.add('active');
        setTimeout(() => searchInput.focus(), 100);
    }
    
    function closeSearchModal() {
        searchOverlay.classList.remove('active');
        searchModal.classList.remove('active');
        searchInput.value = '';
    }
    
    document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
            e.preventDefault();
            if (searchModal.classList.contains('active')) {
                closeSearchModal();
            } else {
                openSearchModal();
            }
        }
        
        if (e.key === 'Escape' && searchModal.classList.contains('active')) {
            closeSearchModal();
        }
    });
    
    searchOverlay.addEventListener('click', closeSearchModal);
    
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const value = searchInput.value.trim();
            if (value) {
                closeSearchModal();
                executeSearch(value);
            }
        }
    });
    
    searchHistoryBtn.addEventListener('click', () => {
        closeSearchModal();
        toggleHistoryWindow();
    });
    
    searchAiBtn.addEventListener('click', () => {
        closeSearchModal();
        openAiPanel();
    });
    
    searchRadioBtn.addEventListener('click', () => {
        closeSearchModal();
        const widget = document.getElementById('radioWidget');
        widget.classList.add('active');
        
        if (!radioWidget) {
            radioWidget = new RadioWidget();
            window.radioWidget = radioWidget;
        }
    });
}

// ============ 壁纸和主题 ============
const defaultWallpapers = [
    'https://zilingwj.github.io/background/1.jpg',
    'https://zilingwj.github.io/background/2.jpg',
    'https://zilingwj.github.io/background/3.jpg',
    'https://zilingwj.github.io/background/4.jpg',
    'https://zilingwj.github.io/background/5.jpg',
    'https://zilingwj.github.io/background/6.jpg'
];

function setThemeMode(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    localStorage.setItem('themeMode', mode);
}

function initThemeMode() {
    themeModeToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
            setThemeMode('dark');
        } else {
            setThemeMode('light');
        }
    });
}

function setWallpaper(url) {
    wallpaper.style.background = `url('${url}') no-repeat center center fixed`;
    wallpaper.style.backgroundSize = 'cover';
    localStorage.setItem('desktopWallpaperMac', url);
}

function renderWallpaperGrid() {
    if (!wallpaperGrid) return;
    
    wallpaperGrid.innerHTML = '';
    const currentWallpaper = localStorage.getItem('desktopWallpaperMac');
    
    defaultWallpapers.forEach((url, index) => {
        const item = document.createElement('div');
        item.className = `wallpaper-item${currentWallpaper === url ? ' active' : ''}`;
        item.dataset.url = url;
        
        item.innerHTML = `
            <img src="${url}" alt="壁纸 ${index + 1}">
            ${currentWallpaper === url ? '<div class="wallpaper-item-check"><svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg></div>' : ''}
        `;
        
        item.addEventListener('click', () => {
            setWallpaper(url);
            renderWallpaperGrid();
        });
        
        wallpaperGrid.appendChild(item);
    });
}

function initWallpaper() {
    const savedWallpaper = localStorage.getItem('desktopWallpaperMac');
    if (savedWallpaper) {
        setWallpaper(savedWallpaper);
    } else {
        setWallpaper('https://zilingwj.github.io/background/7.jpg');
    }
    
    const savedThemeMode = localStorage.getItem('themeMode');
    if (savedThemeMode === 'light') {
        setThemeMode('light');
        if (themeModeToggle) themeModeToggle.checked = false;
    } else {
        setThemeMode('dark');
        if (themeModeToggle) themeModeToggle.checked = true;
    }
    
    renderWallpaperGrid();
    initThemeMode();
}

function updateTime() {
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const timeDisplay = document.getElementById('timeDisplay');
    const taskbarTimeDisplay = document.getElementById('taskbarTimeDisplay');
    
    // Mac 风格：显示周几+日期+时间  (用换行显示在菜单栏)
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const weekday = weekdays[now.getDay()];
    const timeString = `${hours}:${minutes}`;
    const fullString = `${weekday} ${month}月${day}日 ${timeString}`;
    
    if (timeDisplay) {
        // Mac 风格：单行显示，紧凑布局符合 28px 菜单栏
        timeDisplay.textContent = `${weekday} ${month}月${day}日 ${timeString}`;
        timeDisplay.style.fontSize = '12px';
    }
    if (taskbarTimeDisplay) {
        taskbarTimeDisplay.textContent = fullString;
    }
}

// ============ 日历功能 ============
let calCurrentDate = new Date();

function renderCalendar() {
    const titleEl = document.getElementById('calTitle');
    const daysEl = document.getElementById('calDays');
    if (!titleEl || !daysEl) return;

    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();
    const today = new Date();

    // 更新标题
    titleEl.textContent = `${year}年${month + 1}月`;

    // 计算第一天是周几
    const firstDay = new Date(year, month, 1).getDay();
    // 当月天数
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // 上月天数
    const prevMonthDays = new Date(year, month, 0).getDate();

    let html = '';

    // 上月末尾日期填充
    for (let i = firstDay - 1; i >= 0; i--) {
        const d = prevMonthDays - i;
        const prevMonth = month === 0 ? 11 : month - 1;
        const weekday = new Date(year, prevMonth, d).getDay();
        const isWeekend = weekday === 0 || weekday === 6;
        html += `<div class="cal-day cal-other${isWeekend ? ' cal-weekend' : ''}">${d}</div>`;
    }

    // 当月日期
    for (let d = 1; d <= daysInMonth; d++) {
        const weekday = new Date(year, month, d).getDay();
        const isWeekend = weekday === 0 || weekday === 6;
        const isToday = year === today.getFullYear()
            && month === today.getMonth()
            && d === today.getDate();
        html += `<div class="cal-day${isToday ? ' cal-today' : ''}${isWeekend ? ' cal-weekend' : ''}">${d}</div>`;
    }

    // 下月开头日期填充（补满42格 6行）
    const totalCells = firstDay + daysInMonth;
    const remaining = (7 - (totalCells % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
        const nextMonth = month === 11 ? 0 : month + 1;
        const weekday = new Date(year, nextMonth, d).getDay();
        const isWeekend = weekday === 0 || weekday === 6;
        html += `<div class="cal-day cal-other${isWeekend ? ' cal-weekend' : ''}">${d}</div>`;
    }

    daysEl.innerHTML = html;
}

function toggleCalendar(e) {
    if (e) e.stopPropagation();
    const popup = document.getElementById('calendarPopup');
    if (!popup) return;
    
    if (popup.classList.contains('active')) {
        popup.classList.remove('active');
    } else {
        // 渲染日历（打开时以当前月份显示）
        calCurrentDate = new Date();
        renderCalendar();
        popup.classList.add('active');
    }
}

function initCalendar() {
    const timeDisplay = document.getElementById('timeDisplay');
    const popup = document.getElementById('calendarPopup');
    const prevBtn = document.getElementById('calPrevMonth');
    const nextBtn = document.getElementById('calNextMonth');

    if (timeDisplay) {
        timeDisplay.addEventListener('click', toggleCalendar);
    }

    if (prevBtn) {
        prevBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
            renderCalendar();
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
            renderCalendar();
        });
    }

    // 点击外部关闭日历
    document.addEventListener('click', (e) => {
        if (popup && popup.classList.contains('active')) {
            const clickedInsidePopup = popup.contains(e.target);
            const clickedOnTime = timeDisplay && (e.target === timeDisplay || timeDisplay.contains(e.target));
            if (!clickedInsidePopup && !clickedOnTime) {
                popup.classList.remove('active');
            }
        }
    });
}



// ============ 桌面图标和窗口管理 ============
function renderDesktopIcons() {
    log('renderDesktopIcons() 开始');
    
    if (!desktopIcons) {
        log('ERROR: desktopIcons 元素不存在');
        return;
    }
    
    if (!bookmarks || !Array.isArray(bookmarks)) {
        log('ERROR: bookmarks 不存在');
        return;
    }
    
    log('开始渲染 ' + bookmarks.length + ' 个图标');
    desktopIcons.innerHTML = '';
    bookmarks.forEach((bookmark, index) => {
        const icon = document.createElement('div');
        icon.className = 'desktop-icon';
        icon.dataset.title = bookmark.title;   // 用于坐标持久化（按标题存位置）

        icon.innerHTML = `
            <div class="desktop-icon-img">${bookmark.icon}</div>
            <div class="desktop-icon-title">${bookmark.title}</div>
        `;

        icon.addEventListener('click', () => {
            if (icon._dragged) return;   // 刚拖拽过，不触发打开
            log('点击了: ' + bookmark.title);
            openWindow(bookmark);
            if (window.desktopPet) window.desktopPet.cheer();
        });
        icon.addEventListener('contextmenu', (e) => showContextMenu(e, bookmark));

        // 鼠标悬停时桌宠转头注视该图标；移开时恢复
        icon.addEventListener('mouseenter', () => {
            if (window.desktopPet) {
                const r = icon.getBoundingClientRect();
                window.desktopPet.lookAt(r.left + r.width / 2);
            }
        });
        icon.addEventListener('mouseleave', () => {
            if (window.desktopPet) window.desktopPet.lookAt(null);
        });
        makeIconDraggable(icon);   // 允许用户拖动图标（宠物也能去挪）
        desktopIcons.appendChild(icon);
    });

    log('renderDesktopIcons() 完成，共 ' + desktopIcons.children.length + ' 个图标');

    // 将图标改为绝对定位并应用已保存的坐标，随后暴露给桌宠脚本
    // 延迟到下一帧，确保浏览器先完成 grid 布局，再读取正确坐标
    requestAnimationFrame(applyIconAbsolute);

    // 暴露给桌宠脚本：返回所有桌面图标中心 x 坐标（自动巡视用）
    window.getDesktopIconCenters = function () {
        const arr = [];
        desktopIcons.querySelectorAll('.desktop-icon').forEach(el => {
            const r = el.getBoundingClientRect();
            arr.push(r.left + r.width / 2);
        });
        return arr;
    };
}

// ===== 图标可拖拽 + 位置持久化 + 暴露给桌宠 =====
const ICON_POS_KEY = 'desktopIconPosMac';
const ICON_LAYOUT_VER = 3;   // 布局版本号：网格参数调整后 +1，旧存档自动失效重排

function saveIconPositions() {
    try {
        const pos = { _v: ICON_LAYOUT_VER };
        desktopIcons.querySelectorAll('.desktop-icon').forEach(function (el) {
            const t = el.dataset.title || '';
            pos[t] = { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0 };
        });
        localStorage.setItem(ICON_POS_KEY, JSON.stringify(pos));
    } catch (e) { /* 忽略 */ }
}

function loadIconPositions() {
    try { return JSON.parse(localStorage.getItem(ICON_POS_KEY) || 'null'); } catch (e) { return null; }
}

// 检查保存的图标位置是否可信（防止之前错误的存档把图标全挤在一起/越界）
function isIconPosValid(saved, icons, contRect) {
    if (!saved || typeof saved !== 'object' || !icons.length) return false;
    if (saved._v !== ICON_LAYOUT_VER) return false;   // 版本不匹配 → 用新网格重排
    const positions = [];
    for (let i = 0; i < icons.length; i++) {
        const t = icons[i].dataset.title || '';
        const p = saved[t];
        if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return false;
        // y 的界按视口算（容器 relative）：最后一行图标允许落在容器底边之下——
        // 容器 bottom:100px 是给 Dock 的预留，但图标列贴右侧、Dock 在左下，不冲突
        if (p.x < -10 || p.y < -10 || p.x > contRect.width - 40 || p.y > (window.innerHeight || contRect.height) - 150) return false;
        positions.push(p);
    }
    // 若所有图标都挤在 40px 以内，视为无效存档
    if (positions.length > 1) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        positions.forEach(function (p) {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        });
        if (maxX - minX < 40 && maxY - minY < 40) return false;
    }
    return true;
}

// 根据容器尺寸动态计算图标网格参数。
// 关键：行数 ROWS 随容器高度自适应，保证每行步进 ≥ 图标高+垂直间距，
// 这样即便浏览器窗口很小、高度不足，图标也只会【增加列数】而【不会上下重叠】。
function iconGridMetrics(contRect, count) {
    const ICON_W = 72, ICON_H = 92;          // 与 macos_css.css .desktop-icon 一致
    const GAP_X = 8, GAP_Y = 8;
    const PAD_TOP = 10, PAD_BOTTOM = 10, PAD_SIDE = 12;    // 顶部不留空：图标从菜单栏正下方开始排
    // 行数按【视口高度】而不是容器高度计算：容器 CSS 里 bottom:100px 给 Dock 预留了空间，
    // 但 Dock 悬浮在左下角、图标列贴右侧，底部右侧是空的，可以放心利用。
    const baseTop = 50 + PAD_TOP;   // 50 = 容器 CSS top:.desktop-icons { top: 50px }
    const availH = Math.max(ICON_H + GAP_Y, (window.innerHeight || contRect.height + 150) - baseTop - PAD_BOTTOM);
    // 行距保持紧凑不变（图标 92 + 间距 8 = 100px），不拉大图标之间的空隙。
    const stepY = ICON_H + GAP_Y;
    // 每竖排的图标数按可用高度自适应：尽量铺满屏幕高度，消除底部大片空白。
    // 上限 12 个，防止超高分辨率屏幕一排塞太多。
    const MAX_ROWS = 12;
    const ROWS = Math.max(1, Math.min(MAX_ROWS, Math.floor(availH / stepY)));
    const cols = Math.max(1, Math.ceil((count || 1) / ROWS));
    return { ICON_W, ICON_H, GAP_X, GAP_Y, PAD_TOP, PAD_BOTTOM, PAD_SIDE, ROWS: ROWS, cols: cols, stepX: ICON_W + GAP_X, stepY: stepY };
}

// 窗口尺寸变化时（小窗放大 / 缩小）防抖重排图标；否则只能刷新才恢复。
let _iconRelayoutTimer = null;
function relayoutIconsOnResize() {
    if (_iconRelayoutTimer) clearTimeout(_iconRelayoutTimer);
    _iconRelayoutTimer = setTimeout(function () {
        if (typeof applyIconAbsolute === 'function') applyIconAbsolute();
    }, 150);
}
window.addEventListener('resize', relayoutIconsOnResize);

// 把网格排布的图标转成绝对定位，并应用已保存的坐标（按标题记忆位置）
function applyIconAbsolute() {
    if (!desktopIcons) return;
    // 清掉之前可能错误固定住的宽高，让容器恢复自然拉伸
    desktopIcons.style.width = '';
    desktopIcons.style.height = '';
    // mac 桌面图标容器原本是 right:0 贴右、无 left，子元素转成 absolute 后会
    // 塌陷成一条竖条，导致 contRect.width 异常、图标 x 被算到屏幕外。
    // 这里无条件把容器拉成横跨全屏（left:0 + right:0），作为坐标基准最稳定；
    // 容器本身透明且 pointer-events:none，不会遮挡桌面交互，图标再单独恢复可点。
    desktopIcons.style.left = '0px';
    desktopIcons.style.right = '0px';
    desktopIcons.style.overflow = 'visible';   // 允许图标自由摆放，不被裁切
    desktopIcons.style.pointerEvents = 'none'; // 容器穿透，避免横跨全屏后挡住桌面
    // 强制回流后再读取容器尺寸，确保 contRect.width 已是全屏宽
    void desktopIcons.offsetWidth;
    const contRect = desktopIcons.getBoundingClientRect();
    let saved = loadIconPositions();
    const icons = Array.prototype.slice.call(desktopIcons.querySelectorAll('.desktop-icon'));
    if (!isIconPosValid(saved, icons, contRect)) saved = null;   // 不信任错误存档，按网格初始化

    // 不依赖浏览器布局时机：直接按索引推算每个图标的网格坐标，保证各自不同
    icons.forEach(function (el, idx) {
        const t = el.dataset.title;
        let x, y;
        if (saved && saved[t]) {
            x = saved[t].x; y = saved[t].y;
        } else {
            // mac 桌面图标：竖排（列优先），从右往左；行数随窗口高度自适应，永不重叠
            const m = iconGridMetrics(contRect, icons.length);
            const col = Math.floor(idx / m.ROWS);
            const row = idx % m.ROWS;
            const cellY = m.PAD_TOP + row * m.stepY;
            x = contRect.width - m.PAD_SIDE - m.ICON_W - col * m.stepX;   // 从右往左
            y = cellY + (m.stepY - m.ICON_H) / 2;                          // 行内垂直居中
        }
        el.style.transition = 'none';   // 切换定位时避免飞散动画
        el.style.position = 'absolute';
        el.style.pointerEvents = 'auto'; // 恢复图标可点（容器已设 none 穿透）
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        // 强制回流后再恢复 transition
        void el.offsetWidth;
        el.style.transition = '';
    });
}

// 允许用户用鼠标拖动桌面图标（区分点击/拖拽）
function makeIconDraggable(icon) {
    let dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    icon.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;   // 仅左键拖动
        dragging = true; moved = false;
        sx = e.clientX; sy = e.clientY;
        const r = icon.getBoundingClientRect();
        const cr = desktopIcons.getBoundingClientRect();
        ox = r.left - cr.left; oy = r.top - cr.top;
        icon.style.transition = 'none';
        try { icon.setPointerCapture(e.pointerId); } catch (_) {}
    });
    icon.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 5) moved = true;
        if (moved) {
            const cr = desktopIcons.getBoundingClientRect();
            const sz = icon.getBoundingClientRect();
            let nx = ox + (e.clientX - sx);
            let ny = oy + (e.clientY - sy);
            // 拖动边界放宽到整个视口，而不是限制在 container 内
            nx = Math.max(-cr.left, Math.min(nx, window.innerWidth - cr.left - sz.width));
            ny = Math.max(-cr.top, Math.min(ny, window.innerHeight - cr.top - sz.height));
            icon.style.left = nx + 'px';
            icon.style.top = ny + 'px';
        }
    });
    function end(e) {
        if (!dragging) return;
        dragging = false;
        try { icon.releasePointerCapture(e.pointerId); } catch (_) {}
        icon.style.transition = '';
        if (moved) {
            icon._dragged = true;
            saveIconPositions();
            setTimeout(function () { icon._dragged = false; }, 60);
        }
    }
    icon.addEventListener('pointerup', end);
    icon.addEventListener('pointercancel', end);
}

// 暴露给桌宠脚本：读取图标、设置位置、保存、容器尺寸
window.desktopIconAPI = {
    list: function () {
        return Array.prototype.map.call(desktopIcons.querySelectorAll('.desktop-icon'), function (el) {
            const img = el.querySelector('.desktop-icon-img');
            const r = el.getBoundingClientRect();
            const ir = img ? img.getBoundingClientRect() : r;
            return { el: el, vx: ir.left + ir.width / 2, vy: ir.top + ir.height / 2,
                     relX: parseFloat(el.style.left) || 0, relY: parseFloat(el.style.top) || 0 };
        });
    },
    setPos: function (el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; },
    save: saveIconPositions,
    contSize: function () { const r = desktopIcons.getBoundingClientRect(); return { w: r.width, h: r.height }; },
    iconSize: function () { const el = desktopIcons.querySelector('.desktop-icon'); const r = el ? el.getBoundingClientRect() : { width: 80, height: 80 }; return { w: r.width, h: r.height }; }
};

// 整理桌面图标：按书签顺序重新排成整齐网格并保存（右键桌宠菜单调用）
function arrangeIcons() {
    if (!desktopIcons) return;
    const contRect = desktopIcons.getBoundingClientRect();
    const icons = Array.prototype.slice.call(desktopIcons.querySelectorAll('.desktop-icon'));
    const m = iconGridMetrics(contRect, icons.length);
    icons.forEach(function (el, idx) {
        const col = Math.floor(idx / m.ROWS);
        const row = idx % m.ROWS;
        const cellY = m.PAD_TOP + row * m.stepY;
        const x = contRect.width - m.PAD_SIDE - m.ICON_W - col * m.stepX;   // 从右往左
        const y = cellY + (m.stepY - m.ICON_H) / 2;                          // 行内垂直居中
        el.style.position = 'absolute';
        el.style.left = x + 'px';
        el.style.top = y + 'px';
    });
    saveIconPositions();
}

function openWindow(bookmark) {
    log('openWindow: ' + bookmark.title);
    
    // 保存浏览历史
    saveBrowsingHistory(bookmark);
    
    if (bookmark.open === '1') {
        window.open(bookmark.url, '_blank');
        return;
    }

    const existingWindow = windows.find(w => w.title === bookmark.title);
    if (existingWindow) {
        existingWindow.element.classList.add('active');
        existingWindow.element.style.zIndex = zIndexCounter++;
        return;
    }

    const windowEl = document.createElement('div');
    windowEl.className = 'window active';
    windowEl.style.left = `${100 + (windows.length * 30)}px`;
    windowEl.style.top = `${100 + (windows.length * 30)}px`;
    windowEl.style.zIndex = zIndexCounter++;

    // 根据书签中的 winSize 设置初始窗口尺寸
    // 'max'  -> 打开即最大化；'WIDTHxHEIGHT'（如 '1024x680'）-> 指定宽高；其它/缺省 -> 默认 800x600
    const winSize = bookmark.winSize;
    if (winSize === 'max') {
        windowEl.classList.add('maximized');
    } else if (typeof winSize === 'string' && /^(\d+)x(\d+)$/i.test(winSize)) {
        const m = winSize.toLowerCase().match(/^(\d+)x(\d+)$/);
        windowEl.style.width = m[1] + 'px';
        windowEl.style.height = m[2] + 'px';
    }

    windowEl.innerHTML = `
        <div class="window-header" data-title="${bookmark.title}">
            <div class="window-title-bar">
                <div class="window-controls">
                    <div class="window-btn close" title="关闭">
                        <svg viewBox="0 0 24 24" width="10" height="10"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>
                    </div>
                    <div class="window-btn minimize" title="最小化">
                        <svg viewBox="0 0 24 24" width="10" height="10"><path d="M6 19h12v-2H6v2z"/></svg>
                    </div>
                    <div class="window-btn maximize" title="最大化">
                        <svg viewBox="0 0 24 24" width="10" height="10"><path d="M4 4h16v16H4V4z"/></svg>
                    </div>
                </div>
                <div class="window-title">
                    <div class="window-icon">${bookmark.icon}</div>
                    <span>${bookmark.title}</span>
                </div>
            </div>
            <div class="window-nav-bar">
                <div class="window-nav-btn window-back-btn" title="返回">
                    <svg viewBox="0 0 24 24"><path d="M12 4l1.41 1.41L7.83 11H20v2H7.83l5.58 5.59L12 20l-8-8 8-8z"/></svg>
                </div>
                <div class="window-nav-btn window-forward-btn" title="前进">
                    <svg viewBox="0 0 24 24"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8-8-8z"/></svg>
                </div>
                <div class="window-nav-btn window-refresh-btn" title="刷新">
                    <svg viewBox="0 0 24 24"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
                </div>
                <input type="text" class="window-address-bar" value="${bookmark.url}" readonly>
                <div class="window-nav-btn" title="新窗口打开" onclick="window.open('${bookmark.url}', '_blank')">
                    <svg viewBox="0 0 24 24"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>
                </div>
            </div>
        </div>
        <div class="window-content">
<iframe class="window-iframe" src="${bookmark.url}" allow="fullscreen; display-capture; microphone; camera; downloads"></iframe>
        </div>
        <div class="window-status-bar">${bookmark.desc}</div>
    `;

    windowsContainer.appendChild(windowEl);

    const header = windowEl.querySelector('.window-header');
    const titleBar = windowEl.querySelector('.window-title-bar');
    const minimizeBtn = windowEl.querySelector('.window-btn.minimize');
    const maximizeBtn = windowEl.querySelector('.window-btn.maximize');
    const closeBtn = windowEl.querySelector('.window-btn.close');
    const backBtn = windowEl.querySelector('.window-back-btn');
    const forwardBtn = windowEl.querySelector('.window-forward-btn');
    const refreshBtn = windowEl.querySelector('.window-refresh-btn');
    const iframe = windowEl.querySelector('.window-iframe');

    // 双击标题栏：最大化/还原（排除按钮区域）
    if (titleBar) {
        titleBar.addEventListener('dblclick', (e) => {
            if (e.target.closest('.window-controls')) return;
            windowEl.classList.toggle('maximized');
        });
    }

    let isDragging = false;
    let offsetX, offsetY;
    let requestId = null;

    header.addEventListener('mousedown', (e) => {
        if (windowEl.classList.contains('maximized')) return;
        isDragging = true;
        offsetX = e.clientX - windowEl.offsetLeft;
        offsetY = e.clientY - windowEl.offsetTop;
        windowEl.style.zIndex = zIndexCounter++;
        windowEl.classList.add('dragging');
        
        document.addEventListener('mousemove', onDrag);
        document.addEventListener('mouseup', onDragEnd);
        document.addEventListener('mouseleave', onDragEnd);
    });

    function onDrag(e) {
        if (!isDragging) return;
        
        if (requestId) {
            cancelAnimationFrame(requestId);
        }
        
        requestId = requestAnimationFrame(() => {
            windowEl.style.left = `${e.clientX - offsetX}px`;
            windowEl.style.top = `${e.clientY - offsetY}px`;
            requestId = null;
        });
    }

    function onDragEnd() {
        if (requestId) {
            cancelAnimationFrame(requestId);
            requestId = null;
        }
        isDragging = false;
        windowEl.classList.remove('dragging');
        document.removeEventListener('mousemove', onDrag);
        document.removeEventListener('mouseup', onDragEnd);
        document.removeEventListener('mouseleave', onDragEnd);
    }

    minimizeBtn.addEventListener('click', () => {
        windowEl.classList.remove('active');
        updateTaskbarWindows();
    });

    maximizeBtn.addEventListener('click', () => {
        windowEl.classList.toggle('maximized');
    });

    closeBtn.addEventListener('click', () => {
        windowEl.remove();
        windows = windows.filter(w => w.title !== bookmark.title);
        updateTaskbarWindows();
    });

    backBtn.addEventListener('click', () => {
        try {
            iframe.contentWindow.history.back();
        } catch (e) {
            console.log('Cannot go back:', e);
        }
    });

    forwardBtn.addEventListener('click', () => {
        try {
            iframe.contentWindow.history.forward();
        } catch (e) {
            console.log('Cannot go forward:', e);
        }
    });

    refreshBtn.addEventListener('click', () => {
        try {
            iframe.contentWindow.location.reload();
        } catch (e) {
            const currentSrc = iframe.src;
            iframe.src = '';
            setTimeout(() => {
                iframe.src = currentSrc;
            }, 50);
        }
    });

    windowEl.addEventListener('click', () => {
        windowEl.style.zIndex = zIndexCounter++;
        updateTaskbarWindows();
    });

    windowEl.addEventListener('mousedown', () => {
        windowEl.style.zIndex = zIndexCounter++;
        updateTaskbarWindows();
    });

    const newWindow = {
        title: bookmark.title,
        element: windowEl,
        icon: bookmark.icon,
        openedAt: Date.now()
    };
    windows.push(newWindow);
    updateTaskbarWindows();
}

function updateTaskbarWindows() {
    taskbarWindows.innerHTML = '';
    const separator = document.querySelector('.taskbar-separator');
    const visibleWindows = windows.filter(win => win.title !== '历史记录');
    
    // 根据是否有打开的窗口显示/隐藏分隔线和窗口区域
    if (separator) {
        if (visibleWindows.length > 0) {
            separator.classList.add('visible');
            taskbarWindows.classList.add('visible');
        } else {
            separator.classList.remove('visible');
            taskbarWindows.classList.remove('visible');
        }
    }
    
    const sortedWindows = [...visibleWindows].sort((a, b) => a.openedAt - b.openedAt);
    sortedWindows.forEach((win) => {
        const isActive = win.element.style.zIndex === String(zIndexCounter - 1);
        const taskbarItem = document.createElement('div');
        taskbarItem.className = `taskbar-window-item${isActive ? ' active' : ''}`;
        
        taskbarItem.innerHTML = `
            <div class="taskbar-window-icon">${win.icon}</div>
        `;
        
        taskbarItem.addEventListener('click', () => {
            const windowEl = win.element;
            
            if (!windowEl.classList.contains('active')) {
                windowEl.classList.add('active');
            } else {
                windowEl.classList.remove('active');
            }
            
            windowEl.style.zIndex = zIndexCounter++;
            updateTaskbarWindows();
        });
        
        taskbarWindows.appendChild(taskbarItem);
    });
}

function showContextMenu(e, bookmark) {
    e.preventDefault();
    contextMenu.style.left = `${e.clientX}px`;
    contextMenu.style.top = `${e.clientY}px`;
    contextMenu.classList.add('active');
    contextMenu.dataset.url = bookmark.url;
    contextMenu.dataset.title = bookmark.title;

    document.addEventListener('click', closeContextMenu);
}

function closeContextMenu() {
    contextMenu.classList.remove('active');
    document.removeEventListener('click', closeContextMenu);
}

function showDesktopContextMenu(e) {
    contextMenu.style.left = `${e.clientX}px`;
    contextMenu.style.top = `${e.clientY}px`;
    contextMenu.classList.add('active');
    contextMenu.dataset.url = '';
    contextMenu.dataset.title = '';
    document.addEventListener('click', closeContextMenu);
}

function renderStartMenuApps() {
    const aiApps = bookmarks.filter(b => b.category === 'ai');
    const musicApps = bookmarks.filter(b => b.category === 'music');
    const diskApps = bookmarks.filter(b => b.category === 'disk');

    document.getElementById('aiApps').innerHTML = aiApps.slice(0, 6).map(b => `
        <div class="app-item" data-id="${b.id}">
            <div class="app-item-icon">${b.icon}</div>
            <div class="app-item-title">${b.title}</div>
        </div>
    `).join('');

    document.getElementById('musicApps').innerHTML = musicApps.slice(0, 6).map(b => `
        <div class="app-item" data-id="${b.id}">
            <div class="app-item-icon">${b.icon}</div>
            <div class="app-item-title">${b.title}</div>
        </div>
    `).join('');

    document.getElementById('diskApps').innerHTML = diskApps.slice(0, 6).map(b => `
        <div class="app-item" data-id="${b.id}">
            <div class="app-item-icon">${b.icon}</div>
            <div class="app-item-title">${b.title}</div>
        </div>
    `).join('');

    // 为开始菜单中的应用添加点击事件
    document.querySelectorAll('.app-item').forEach(item => {
        item.addEventListener('click', () => {
            const title = item.querySelector('.app-item-title').textContent;
            const bookmark = bookmarks.find(b => b.title === title);
            if (bookmark) {
                openWindow(bookmark);
                startMenu.classList.remove('active');
            }
        });
    });
}

function initEventListeners() {
    log('initEventListeners() 开始');
    
    try {
        if (startBtn) {
            startBtn.addEventListener('click', () => {
                if (startMenu) startMenu.classList.toggle('active');
            });
        }
        
        if (startMenu) {
            document.querySelectorAll('.start-left .app-item').forEach(item => {
                item.addEventListener('click', () => {
                    const title = item.querySelector('.app-item-title').textContent;
                    const bookmark = bookmarks.find(b => b.title === title);
                    if (bookmark) {
                        openWindow(bookmark);
                        startMenu.classList.remove('active');
                    }
                });
            });
        }
        
        document.addEventListener('click', (e) => {
            if (startMenu && !startMenu.contains(e.target) && (!startBtn || !startBtn.contains(e.target))) {
                startMenu.classList.remove('active');
            }
            if (wallpaperPicker && !wallpaperPicker.contains(e.target) && (!contextSetWallpaper || !contextSetWallpaper.contains(e.target)) && (!contextSetTheme || !contextSetTheme.contains(e.target))) {
                wallpaperPicker.classList.remove('active');
            }
        });
        
        if (contextSetWallpaper) {
            contextSetWallpaper.addEventListener('click', () => {
                contextMenu.classList.remove('active');
                wallpaperPicker.classList.add('active');
            });
        }
        
        const contextClearCache = document.getElementById('contextClearCache');
        if (contextClearCache) {
            contextClearCache.addEventListener('click', () => {
                contextMenu.classList.remove('active');
                clearCache();
            });
        }
        
        if (wallpaperPickerClose) {
            wallpaperPickerClose.addEventListener('click', () => {
                wallpaperPicker.classList.remove('active');
            });
        }
        
        if (wallpaperCustomButton) {
            wallpaperCustomButton.addEventListener('click', () => {
                const url = wallpaperUrlInput.value.trim();
                if (url) {
                    setWallpaper(url);
                    renderWallpaperGrid();
                    wallpaperUrlInput.value = '';
                    wallpaperPicker.classList.remove('active');
                }
            });
        }
        
        if (wallpaperUploadButton) {
            wallpaperUploadButton.addEventListener('click', () => {
                if (wallpaperFileInput) {
                    wallpaperFileInput.click();
                }
            });
        }
        
        if (wallpaperFileInput) {
            wallpaperFileInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    compressAndSetWallpaper(file);
                }
            });
        }
        
        function compressAndSetWallpaper(file) {
            const maxWidth = 1920;
            const maxHeight = 1080;
            const quality = 0.7;
            
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;
                    
                    if (width > maxWidth || height > maxHeight) {
                        const ratio = Math.min(maxWidth / width, maxHeight / height);
                        width = Math.round(width * ratio);
                        height = Math.round(height * ratio);
                    }
                    
                    canvas.width = width;
                    canvas.height = height;
                    
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    
                    const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                    
                    setWallpaper(compressedDataUrl);
                    renderWallpaperGrid();
                    
                    const originalSize = (file.size / 1024 / 1024).toFixed(2);
                    const compressedSize = (compressedDataUrl.length / 1024 / 1024).toFixed(2);
                    console.log(`图片压缩成功: ${originalSize}MB -> ${compressedSize}MB`);
                    
                    wallpaperPicker.classList.remove('active');
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        }
        
        document.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            if (e.target.closest('.desktop-icon')) {
                const icon = e.target.closest('.desktop-icon');
                const title = icon.querySelector('.desktop-icon-title').textContent;
                const bookmark = bookmarks.find(b => b.title === title);
                if (bookmark) {
                    showContextMenu(e, bookmark);
                }
            } else {
                showDesktopContextMenu(e);
            }
            
            return false;
        });
        
        log('initEventListeners() 完成');
    } catch (e) {
        log('ERROR: initEventListeners - ' + e.message);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    log('=== DOMContentLoaded 开始 ===');
    
    try {
        initElements();
    } catch (e) {
        log('ERROR: initElements - ' + e.message);
    }
    
    try {
        initWallpaper();
    } catch (e) {
        log('ERROR: initWallpaper - ' + e.message);
    }
    
    try {
        renderDesktopIcons();
    } catch (e) {
        log('ERROR: renderDesktopIcons - ' + e.message);
    }
    
    try {
        renderStartMenuApps();
    } catch (e) {
        log('ERROR: renderStartMenuApps - ' + e.message);
    }
    
    try {
        initAppleMenu();
    } catch (e) {
        log('ERROR: initAppleMenu - ' + e.message);
    }
    
    try {
        initDockApps();
    } catch (e) {
        log('ERROR: initDockApps - ' + e.message);
    }
    
    try {
        initEventListeners();
    } catch (e) {
        log('ERROR: initEventListeners - ' + e.message);
    }
    
    try {
        initSearchBoxEvents();
    } catch (e) {
        log('ERROR: initSearchBoxEvents - ' + e.message);
    }
    
    try {
        initAiAndRadio();
    } catch (e) {
        log('ERROR: initAiAndRadio - ' + e.message);
    }
    
    try {
        initCalendar();
    } catch (e) {
        log('ERROR: initCalendar - ' + e.message);
    }
    
    try {
        setInterval(updateTime, 1000);
        updateTime();
    } catch (e) {
        log('ERROR: 定时器 - ' + e.message);
    }
    
    log('=== 初始化完成 ===');
    
    initDockMagnification();
});

function initDockMagnification() {
    const taskbarCenter = document.querySelector('.taskbar-center');
    if (!taskbarCenter) return;
    
    const dockApps = document.querySelectorAll('.dock-app');
    const windowItems = document.querySelectorAll('#taskbarWindows .taskbar-window-item');
    const allItems = [...dockApps, ...windowItems];
    
    taskbarCenter.addEventListener('mousemove', (e) => {
        allItems.forEach(item => {
            const rect = item.getBoundingClientRect();
            const itemCenterX = rect.left + rect.width / 2;
            const itemCenterY = rect.top + rect.height / 2;
            
            const distance = Math.sqrt(
                Math.pow(e.clientX - itemCenterX, 2) + 
                Math.pow(e.clientY - itemCenterY, 2)
            );
            
            const maxDistance = 150;
            const minScale = 1;
            const maxScale = 1.5;
            const minY = 0;
            const maxY = -24;
            
            if (distance < maxDistance) {
                const factor = 1 - (distance / maxDistance);
                const scale = minScale + (maxScale - minScale) * factor;
                const translateY = minY + (maxY - minY) * factor;
                
                item.style.transform = `scale(${scale}) translateY(${translateY}px)`;
                item.style.zIndex = Math.floor(1000 + factor * 100);
                item.style.boxShadow = `0 ${20 * factor}px ${50 * factor}px rgba(0, 0, 0, ${0.3 * factor})`;
            } else {
                item.style.transform = 'scale(1) translateY(0)';
                item.style.zIndex = '';
                item.style.boxShadow = '';
            }
        });
    });
    
    taskbarCenter.addEventListener('mouseleave', () => {
        allItems.forEach(item => {
            item.style.transform = 'scale(1) translateY(0)';
            item.style.zIndex = '';
            item.style.boxShadow = '';
        });
    });
}


// ==================== 鼠标跟随特效 ====================
const trailDots = [];
for (let i = 0; i < 12; i++) {
    const dot = document.createElement('div');
    dot.className = 'mouse-trail fade';
    document.body.appendChild(dot);
    trailDots.push({ el: dot, x: 0, y: 0 });
}

let mouseX = 0, mouseY = 0;
let lastMoveTime = Date.now();
const TRAIL_TIMEOUT = 140; // ms，超过该时间无移动则判定鼠标静止/进入iframe -> 淡出
document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    lastMoveTime = Date.now();
});

function animateTrail() {
    const idle = (Date.now() - lastMoveTime) > TRAIL_TIMEOUT;
    let x = mouseX, y = mouseY;
    trailDots.forEach((dot, i) => {
        const nextX = x, nextY = y;
        x = dot.x; y = dot.y;
        dot.x = nextX; dot.y = nextY;
        dot.el.style.left = nextX + 'px';
        dot.el.style.top = nextY + 'px';
        const hue = (i / trailDots.length) * 360;
        dot.el.style.backgroundColor = `hsl(${hue}, 100%, 50%)`;
        dot.el.style.boxShadow = `0 0 10px hsl(${hue}, 100%, 50%), 0 0 20px hsl(${hue}, 100%, 50%)`;
        if (idle) {
            dot.el.style.opacity = 0;
        } else {
            dot.el.classList.remove('fade');
            dot.el.style.opacity = 1 - i * 0.08;
        }
        dot.el.style.transform = `translate(-50%, -50%) scale(${1 - i * 0.07})`;
    });
    requestAnimationFrame(animateTrail);
}
animateTrail();

// ==================== 点击烟花特效 ====================
document.addEventListener('click', (e) => {
    const ripple = document.createElement('div');
    ripple.className = 'click-ripple';
    ripple.style.left = e.clientX + 'px';
    ripple.style.top = e.clientY + 'px';
    document.body.appendChild(ripple);
    setTimeout(() => ripple.remove(), 800);

    const colors = ['#00e5ff', '#ff00e5', '#ffe500', '#00ff6a', '#ff6a00'];
    const count = 18;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'firework-particle';
        const angle = (Math.PI * 2 * i) / count;
        const dist = 40 + Math.random() * 40;
        p.style.left = e.clientX + 'px';
        p.style.top = e.clientY + 'px';
        p.style.background = colors[i % colors.length];
        p.style.boxShadow = `0 0 8px ${colors[i % colors.length]}`;
        p.style.setProperty('--dx', (Math.cos(angle) * dist) + 'px');
        p.style.setProperty('--dy', (Math.sin(angle) * dist) + 'px');
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 1200);
    }
});
