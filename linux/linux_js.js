// 1. 禁止右键
document.oncontextmenu = function(){
    return false;
};

// 2. 禁止选中文字（可选）
document.onselectstart = function(){
    return false;
};

function showConfirmDialog(callback) {
    const overlay = document.getElementById('confirmDialogOverlay');
    const cancelBtn = document.getElementById('confirmDialogCancel');
    const confirmBtn = document.getElementById('confirmDialogConfirm');
    
    if (!overlay) { console.error('[clearCache] confirmDialogOverlay not found'); return; }
    
    overlay.classList.add('active');
    overlay.style.display = 'flex';
    
    const closeDialog = () => {
        overlay.classList.remove('active');
        overlay.style.display = '';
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
            'theme',
            'colorTheme',
            'customColor',
            'customColorSafe',
            'colorThemeMode',
            'lingyun_search_history',
            'bookmarkOrder',
            'categoryOrder'
        ];
        
        keys.forEach(key => {
            localStorage.removeItem(key);
        });
        
        location.reload();
    });
}


// ==================== 书签工具箱代码 ====================

// 分类配置（顺序即显示顺序，id 对应 bookmarks 中的 category）
// 特殊分类：'ai-assistant' 为 AI助手，不对应书签数据，点击打开AI面板
const defaultCategoryConfig = [
    { id: 'all', name: '全部' },
    { id: 'disk', name: '存储服务' },
    { id: 'music', name: '音乐工具' },
    { id: 'pic', name: '图片工具' },
    { id: 'ai', name: 'AI工具' },
    { id: 'soft', name: '常用软件' },
    { id: 'ai-assistant', name: 'AI助手', isSpecial: true }
];

// 从 localStorage 加载分类顺序，如果没有则使用默认配置
function loadCategoryOrder() {
    try {
        const saved = localStorage.getItem('categoryOrder');
        if (saved) {
            const savedIds = JSON.parse(saved);
            // 根据保存的顺序重新排列分类
            const ordered = [];
            savedIds.forEach(id => {
                const category = defaultCategoryConfig.find(c => c.id === id);
                if (category) ordered.push(category);
            });
            // 添加可能新增的分类
            defaultCategoryConfig.forEach(c => {
                if (!savedIds.includes(c.id)) {
                    ordered.push(c);
                }
            });
            return ordered;
        }
    } catch (e) {
        console.error('加载分类顺序失败:', e);
    }
    return [...defaultCategoryConfig];
}

// 保存分类顺序到 localStorage
function saveCategoryOrder(order) {
    try {
        const ids = order.map(c => c.id);
        localStorage.setItem('categoryOrder', JSON.stringify(ids));
    } catch (e) {
        console.error('保存分类顺序失败:', e);
    }
}

let categoryConfig = loadCategoryOrder();

// 当前搜索关键词
let currentSearchKeyword = '';

// 当前搜索结果是否为空
let isSearchEmpty = false;

// 渲染分类标签（自动计数）
function renderCategories() {
    const container = document.getElementById('categories');
    container.innerHTML = '';
    
    categoryConfig.forEach((cat, index) => {
        const count = cat.isSpecial ? '' : (cat.id === 'all' 
            ? bookmarks.length 
            : bookmarks.filter(b => b.category === cat.id).length);
        
        const tag = document.createElement('div');
        tag.className = `category-tag ${cat.isSpecial ? 'ai-tag' : ''} ${index === 0 ? 'active' : ''}`;
        tag.dataset.category = cat.id;
        tag.dataset.special = cat.isSpecial ? 'true' : 'false';
        tag.draggable = !cat.isSpecial; // AI助手标签不可拖动
        tag.innerHTML = `${cat.name}${count !== '' ? `<span class="count">${count}</span>` : '<span class="count">AI</span>'}`;
        
        // 添加拖动事件
        tag.addEventListener('dragstart', handleDragStart);
        tag.addEventListener('dragover', handleDragOver);
        tag.addEventListener('drop', handleDrop);
        
        container.appendChild(tag);
    });
}

// 拖动排序相关变量
let draggedTag = null;

// 拖动开始
function handleDragStart(e) {
    draggedTag = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
}

// 拖动经过
function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    const tag = e.target.closest('.category-tag');
    if (tag && tag !== draggedTag && tag.dataset.special !== 'true') {
        tag.classList.add('drag-over');
    }
}

// 放置
function handleDrop(e) {
    e.preventDefault();
    
    const targetTag = e.target.closest('.category-tag');
    if (targetTag && targetTag !== draggedTag && targetTag.dataset.special !== 'true') {
        const container = document.getElementById('categories');
        const tags = Array.from(container.querySelectorAll('.category-tag'));
        
        // 获取拖动标签和目标标签的索引
        const draggedIndex = tags.indexOf(draggedTag);
        const targetIndex = tags.indexOf(targetTag);
        
        // 更新分类配置顺序
        const draggedCat = categoryConfig[draggedIndex];
        categoryConfig.splice(draggedIndex, 1);
        categoryConfig.splice(targetIndex, 0, draggedCat);
        
        // 保存到 localStorage
        saveCategoryOrder(categoryConfig);
        
        // 重新渲染
        const activeCategory = document.querySelector('.category-tag.active')?.dataset.category;
        renderCategories();
        
        // 保持选中状态
        if (activeCategory) {
            const newActiveTag = document.querySelector(`.category-tag[data-category="${activeCategory}"]`);
            if (newActiveTag) {
                newActiveTag.classList.add('active');
            }
        }
    }
    
    // 清理样式
    document.querySelectorAll('.category-tag').forEach(tag => {
        tag.classList.remove('dragging', 'drag-over');
    });
    draggedTag = null;
}

// 更新分类计数
function updateCategoryCounts() {
    document.querySelectorAll('.category-tag').forEach(tag => {
        if (tag.dataset.special === 'true') return;
        const cat = tag.dataset.category;
        const count = cat === 'all' 
            ? bookmarks.length 
            : bookmarks.filter(b => b.category === cat).length;
        const countEl = tag.querySelector('.count');
        if (countEl) countEl.textContent = count;
    });
}

// 生成粒子
function createParticles() {
    const container = document.getElementById('particles');
    for (let i = 0; i < 30; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.style.left = Math.random() * 100 + '%';
        particle.style.animationDelay = Math.random() * 8 + 's';
        particle.style.animationDuration = (6 + Math.random() * 4) + 's';
        container.appendChild(particle);
    }
}

// 跳转到百度搜索
function goToBaidu(keyword) {
    const encodedKeyword = encodeURIComponent(keyword);
    window.open(`https://www.baidu.com/s?wd=${encodedKeyword}`, '_blank');
}

// 渲染搜索为空提示
function renderEmptyHint(keyword) {
    return `
        <div class="search-empty">
            <div class="search-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></div>
            <div class="search-empty-title">未找到相关工具</div>
            <div class="search-empty-desc">
                工具箱中暂无 "<span style="color: var(--accent-cyan);">${keyword}</span>" 相关结果
            </div>
            <div class="search-empty-hint">
                按 <kbd>Enter</kbd> 键前往百度搜索
            </div>
        </div>
    `;
}

// 渲染书签卡片
function renderBookmarks(filter = 'all', search = '') {
    const grid = document.getElementById('bookmarksGrid');
    let filtered = bookmarks;

    // 保存当前搜索关键词
    currentSearchKeyword = search;

    // 分类过滤（跳过特殊分类）
    if (filter !== 'all' && filter !== 'ai-assistant') {
        filtered = filtered.filter(b => b.category === filter);
    }

    // 搜索过滤
    if (search) {
        const lower = search.toLowerCase();
        filtered = filtered.filter(b => 
            b.title.toLowerCase().includes(lower) ||
            b.desc.toLowerCase().includes(lower) ||
            b.tags.some(t => t.toLowerCase().includes(lower))
        );
    }

    // 清空并重新渲染
    grid.innerHTML = '';

    // 标记搜索结果是否为空
    isSearchEmpty = search && filtered.length === 0;

    // 搜索结果为空且有关键词时，显示提示
    if (isSearchEmpty) {
        grid.innerHTML = renderEmptyHint(search);
        document.getElementById('bookmarkCount').textContent = 0;
        return;
    }

    filtered.forEach((bookmark, index) => {
        const card = document.createElement('div');
        card.className = 'bookmark-card';
        card.style.animationDelay = index * 0.05 + 's';
        card.draggable = true;
        card.dataset.bookmarkId = bookmark.id;
        card.dataset.bookmarkIndex = index;
        
        card.innerHTML = `
            <div class="shine"></div>
            <div class="card-corner"></div>
            <div class="card-header">
                <div class="favicon">${bookmark.icon}</div>
                <div class="card-title-group">
                    <div class="card-title">${bookmark.title}</div>
                    <div class="card-url">${bookmark.url}</div>
                </div>
            </div>
            <div class="card-desc">${bookmark.desc}</div>
            <div class="card-footer">
                <div class="card-tags">
                    ${bookmark.tags.map(tag => `<span class="card-tag">${tag}</span>`).join('')}
                </div>

                </div>
            </div>
        `;

        card.addEventListener('click', (e) => {
            if (!e.target.closest('.card-actions')) {
                window.open(`${bookmark.url}`, '_blank');
            }
        });

        // 添加拖动事件
        card.addEventListener('dragstart', handleCardDragStart);
        card.addEventListener('dragover', handleCardDragOver);
        card.addEventListener('drop', handleCardDrop);

        grid.appendChild(card);
    });

    // 更新计数
    document.getElementById('bookmarkCount').textContent = filtered.length;
}

// 卡片拖动排序相关变量
let draggedCard = null;
let currentFilter = 'all';

// 卡片拖动开始
function handleCardDragStart(e) {
    draggedCard = e.target;
    e.target.classList.add('card-dragging');
    e.dataTransfer.effectAllowed = 'move';
}

// 卡片拖动经过
function handleCardDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    const card = e.target.closest('.bookmark-card');
    if (card && card !== draggedCard) {
        card.classList.add('card-drag-over');
    }
}

// 卡片放置
function handleCardDrop(e) {
    e.preventDefault();
    
    const targetCard = e.target.closest('.bookmark-card');
    if (targetCard && targetCard !== draggedCard) {
        const grid = document.getElementById('bookmarksGrid');
        const cards = Array.from(grid.querySelectorAll('.bookmark-card'));
        
        // 获取拖动卡片和目标卡片的索引
        const draggedIndex = cards.indexOf(draggedCard);
        const targetIndex = cards.indexOf(targetCard);
        
        // 获取当前筛选条件
        const activeTag = document.querySelector('.category-tag.active');
        currentFilter = activeTag?.dataset.category || 'all';
        
        // 根据当前筛选获取过滤后的书签列表
        let filtered = bookmarks;
        if (currentFilter !== 'all' && currentFilter !== 'ai-assistant') {
            filtered = filtered.filter(b => b.category === currentFilter);
        }
        
        // 更新原始书签数组的顺序
        const draggedBookmark = filtered[draggedIndex];
        const targetBookmark = filtered[targetIndex];
        
        // 在原始数组中找到对应的索引
        const originalDraggedIndex = bookmarks.findIndex(b => 
            b.title === draggedBookmark.title && b.url === draggedBookmark.url
        );
        const originalTargetIndex = bookmarks.findIndex(b => 
            b.title === targetBookmark.title && b.url === targetBookmark.url
        );
        
        // 如果找到了有效的索引，更新顺序
        if (originalDraggedIndex !== -1 && originalTargetIndex !== -1) {
            bookmarks.splice(originalDraggedIndex, 1);
            bookmarks.splice(originalTargetIndex, 0, draggedBookmark);
            
            // 保存到 localStorage
            saveBookmarkOrder();
            
            // 重新渲染
            renderBookmarks(currentFilter, currentSearchKeyword);
        }
    }
    
    // 清理样式
    document.querySelectorAll('.bookmark-card').forEach(card => {
        card.classList.remove('card-dragging', 'card-drag-over');
    });
    draggedCard = null;
}

// 保存书签顺序到 localStorage
function saveBookmarkOrder() {
    try {
        localStorage.setItem('bookmarkOrder', JSON.stringify(bookmarks));
    } catch (e) {
        console.error('保存书签顺序失败:', e);
    }
}

// 从 localStorage 加载书签顺序
function loadBookmarkOrder() {
    try {
        const saved = localStorage.getItem('bookmarkOrder');
        if (saved) {
            const savedBookmarks = JSON.parse(saved);
            // 合并保存的书签顺序和默认书签数据
            const merged = [];
            const savedIds = new Set(savedBookmarks.map(b => b.url));
            
            // 先添加保存的书签
            savedBookmarks.forEach(savedBookmark => {
                const existing = bookmarks.find(b => b.url === savedBookmark.url);
                if (existing) {
                    merged.push(existing);
                }
            });
            
            // 添加未保存的新书签
            bookmarks.forEach(bookmark => {
                if (!savedIds.has(bookmark.url)) {
                    merged.push(bookmark);
                }
            });
            
            return merged;
        }
    } catch (e) {
        console.error('加载书签顺序失败:', e);
    }
    return [...bookmarks];
}

// 分类切换
document.getElementById('categories').addEventListener('click', (e) => {
    const tag = e.target.closest('.category-tag');
    if (!tag) return;

    // 检查是否是AI助手特殊分类
    if (tag.dataset.special === 'true') {
        // 打开AI面板
        openAiPanel();
        return;
    }

    // 普通分类切换
    document.querySelectorAll('.category-tag').forEach(t => t.classList.remove('active'));
    tag.classList.add('active');

    const category = tag.dataset.category;
    const search = document.getElementById('searchInput').value;
    renderBookmarks(category, search);
});

// 搜索输入
const searchInput = document.getElementById('searchInput');
let searchHistorySaveTimer = null;

searchInput.addEventListener('input', (e) => {
    const activeCategory = document.querySelector('.category-tag.active');
    if (activeCategory && activeCategory.dataset.special === 'true') {
        // 如果当前是AI助手分类，切回全部
        document.querySelectorAll('.category-tag').forEach(t => t.classList.remove('active'));
        document.querySelector('.category-tag[data-category="all"]').classList.add('active');
    }
    const category = document.querySelector('.category-tag.active')?.dataset.category || 'all';
    renderBookmarks(category, e.target.value);
    
    // 防抖保存搜索历史（输入完成后 1 秒保存，避免频繁保存）
    clearTimeout(searchHistorySaveTimer);
    const value = e.target.value.trim();
    if (value) {
        searchHistorySaveTimer = setTimeout(() => {
            addToSearchHistory(value);
        }, 1000);
    }
});

// 回车键搜索（已修改：按回车直接百度）
searchInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;

    const value = searchInput.value.trim();

    // AI 查询检测
    if (isAiQuery(value)) {
        e.preventDefault();
        const question = extractAiQuestion(value);
        searchInput.value = '';
        openAiPanel(question);
        return;
    }

    // 只要输入内容，按回车直接百度搜索
    if (value) {
        e.preventDefault();
        clearTimeout(searchHistorySaveTimer); // 清除防抖定时器
        addToSearchHistory(value); // 立即保存
        goToBaidu(value);
    }
});

// ========== 搜索历史功能 ==========
const STORAGE_KEY = 'lingyun_search_history';
const MAX_HISTORY = 20;

// 获取搜索历史
function getSearchHistory() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : [];
    } catch (e) {
        console.error('获取搜索历史失败:', e);
        return [];
    }
}

// 保存搜索历史
function saveSearchHistory(history) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
        console.error('保存搜索历史失败:', e);
    }
}

// 添加到搜索历史
function addToSearchHistory(keyword) {
    if (!keyword.trim()) return;
    
    let history = getSearchHistory();
    
    // 移除重复的
    history = history.filter(item => item !== keyword.trim());
    
    // 添加到开头
    history.unshift(keyword.trim());
    
    // 限制数量
    if (history.length > MAX_HISTORY) {
        history = history.slice(0, MAX_HISTORY);
    }
    
    saveSearchHistory(history);
}

// 清空搜索历史
function clearSearchHistory() {
    localStorage.removeItem(STORAGE_KEY);
    renderHistory();
}

// 删除单条历史
function deleteHistoryItem(index) {
    const history = getSearchHistory();
    history.splice(index, 1);
    saveSearchHistory(history);
    renderHistory();
}

// 渲染搜索历史
function renderHistory() {
    const historyList = document.getElementById('historyList');
    const history = getSearchHistory();
    
    if (history.length === 0) {
        historyList.innerHTML = '<div class="history-empty">暂无搜索历史</div>';
        return;
    }
    
    historyList.innerHTML = history.map((item, index) => `
        <div class="history-item" data-keyword="${escapeHtml(item)}">
            <span class="history-item-text">${escapeHtml(item)}</span>
            <button class="history-item-delete" data-index="${index}">×</button>
        </div>
    `).join('');
}

// 使用事件委托处理历史项点击
document.getElementById('historyList').addEventListener('click', (e) => {
    const deleteBtn = e.target.closest('.history-item-delete');
    if (deleteBtn) {
        e.stopPropagation();
        const index = parseInt(deleteBtn.dataset.index);
        deleteHistoryItem(index);
        return;
    }
    
    const historyItem = e.target.closest('.history-item');
    if (historyItem) {
        const keyword = historyItem.dataset.keyword;
        searchInput.value = keyword;
        hideHistory();
        
        // 直接跳转到百度搜索
        goToBaidu(keyword);
    }
});

// 显示历史记录
function showHistory() {
    const dropdown = document.getElementById('historyDropdown');
    dropdown.classList.remove('hidden');
    renderHistory();
}

// 隐藏历史记录
function hideHistory() {
    const dropdown = document.getElementById('historyDropdown');
    dropdown.classList.add('hidden');
}

// 切换历史记录显示
function toggleHistory() {
    const dropdown = document.getElementById('historyDropdown');
    if (dropdown.classList.contains('hidden')) {
        showHistory();
    } else {
        hideHistory();
    }
}

// 简单的 HTML 转义
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 绑定历史记录相关事件
document.getElementById('historyBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleHistory();
});

document.getElementById('clearHistory').addEventListener('click', (e) => {
    e.stopPropagation();
    clearSearchHistory();
});

// 点击外部关闭历史记录
document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-bar')) {
        hideHistory();
    }
});

// ==================== AI 功能 ====================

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

function openAiPanel(presetQuestion = '') {
    document.getElementById('aiPanel').classList.add('active');
    document.getElementById('aiOverlay').classList.add('active');
    document.body.style.overflow = 'hidden';

    if (presetQuestion) {
        document.getElementById('aiInput').value = presetQuestion;
        setTimeout(sendAiMessage, 100);
    }

    setTimeout(() => document.getElementById('aiInput').focus(), 300);
}

function closeAiPanel() {
    document.getElementById('aiPanel').classList.remove('active');
    document.getElementById('aiOverlay').classList.remove('active');
    document.body.style.overflow = '';
}

function showAiWelcome() {
    document.getElementById('aiMessages').innerHTML = '';
    addAiMessage('你好！我是灵云AI，输入问题开始对话吧。', 'bot');
}

function addAiMessage(text, sender, isStreaming = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `ai-message ${sender}`;

    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar';
    avatar.innerHTML = sender === 'user' ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1"/></svg>';

    const bubble = document.createElement('div');
    bubble.className = `ai-bubble ${isStreaming ? 'streaming' : ''}`;
    bubble.textContent = text;

    msgDiv.appendChild(avatar);
    msgDiv.appendChild(bubble);
    document.getElementById('aiMessages').appendChild(msgDiv);
    document.getElementById('aiMessages').scrollTop = document.getElementById('aiMessages').scrollHeight;

    if (sender === 'bot') {
        aiHandler.currentBotBubble = bubble;
    }

    return bubble;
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
    addAiMessage('', 'bot', true);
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

// 点击遮罩关闭
document.getElementById('aiOverlay').addEventListener('click', closeAiPanel);

// ESC 关闭
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('aiPanel').classList.contains('active')) {
        closeAiPanel();
    }
});

// ==================== 电台悬浮窗代码 ====================

class RadioWidget {
    constructor() {
        this.audio = document.getElementById('radioAudio');
        this.audioCtx = null;
        this.analyser = null;
        this.source = null;
        this.animId = null;
        this.isPlaying = false;
        this.config = null;
        this.isCollapsed = true;
        this.currentTrackIndex = 0;
        this.trackStartTime = 0;
        this.basePath = 'https://zilingwj.github.io/player/computer/';

        this.initUI();
        this.loadConfig();
    }

    resolvePath(filePath) {
        if (!filePath) return filePath;
        if (filePath.startsWith('http://') || filePath.startsWith('https://') || filePath.startsWith('/')) {
            return filePath;
        }
        return this.basePath + filePath;
    }

    log(msg) {
        console.log('[Radio]', msg);
        const debug = document.getElementById('radioDebug');
        const line = document.createElement('div');
        line.textContent = `${new Date().toLocaleTimeString()} ${msg}`;
        debug.appendChild(line);
        debug.scrollTop = debug.scrollHeight;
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
        this.audio.addEventListener('error', () => {
            this.log(`音频错误: ${this.audio.error?.code} ${this.audio.error?.message || ''}`);
        });
        this.audio.addEventListener('canplay', () => this.log('可以播放'));
        this.audio.addEventListener('playing', () => this.log('开始播放'));
        this.audio.addEventListener('pause', () => this.log('暂停事件'));
        this.audio.addEventListener('waiting', () => this.log('缓冲中...'));
        this.audio.addEventListener('stalled', () => this.log('停滞，检查网络'));

        this.log('UI 初始化完成');
    }

    updateVolIcon() {
        const icon = document.getElementById('radioVolIcon');
        if (this.audio.muted || this.audio.volume === 0) {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
        } else if (this.audio.volume < 0.5) {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
        } else {
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
        }
    }



    async loadConfig() {
        try {
            this.log('加载配置...');
            const res = await fetch('https://zilingwj.github.io/player/computer/config.json?_=' + Date.now());
            if (!res.ok) throw new Error('HTTP ' + res.status);
            this.config = await res.json();
            this.log(`配置加载成功，${this.config.tracks?.length || 0} 首曲目`);

            if (this.config.tracks) {
                this.config.tracks = this.config.tracks.map(t => ({
                    ...t,
                    file: this.resolvePath(t.file)
                }));
                this.log('路径已处理: ' + this.config.tracks.map(t => t.file).join(', '));
            }
        } catch (e) {
            this.log('配置加载失败: ' + e.message);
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

    // 每次都重新从头遍历，不依赖缓存变量
    let trackStart = 0;
    const tracks = this.config.tracks;

    // 第一轮：正常顺序播放
    for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        const trackEnd = trackStart + track.duration;
        if (elapsed >= trackStart && elapsed < trackEnd) {
            // 只更新序号，不锁死 trackStartTime
            this.currentTrackIndex = i;
            return { track, offset: elapsed - trackStart, index: i };
        }
        trackStart = trackEnd;
    }

    // 第二轮：循环播放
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

    // ========== 已修复：不播放也自动随时间更新节目名称 ==========
    updateStatus() {
        const s = this.getStatus();
        const dot = document.getElementById('radioDot');
        const statusText = document.getElementById('radioStatusText');
        const btn = document.getElementById('radioPlayBtn');

        if (s.state === 'before') {
            dot.classList.add('offline');
            statusText.textContent = '等待开播 ' + this.fmtTime(s.wait / 1000);
            statusText.className = '';
            btn.disabled = true;
            document.getElementById('radioTitle').textContent = '即将开播';
            document.getElementById('radioArtist').textContent = this.fmtTime(s.wait / 1000);
        } else if (s.state === 'after') {
            dot.classList.add('offline');
            statusText.textContent = '直播结束';
            statusText.className = 'offline';
            btn.disabled = true;
            this.stop();
        } else {
            dot.classList.remove('offline');
            statusText.textContent = '● LIVE';
            statusText.className = 'live';
            btn.disabled = false;

            // 核心修改：无论是否播放，每秒自动刷新当前对应时间的节目信息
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
        if (!this.config) {
            this.log('配置未加载');
            return;
        }

        if (this.isPlaying) {
            this.audio.pause();
            this.isPlaying = false;
            this.updatePlayIcon();
            this.log('暂停');
            return;
        }

        const current = this.getCurrentTrack();
        if (!current) {
            this.log('无可用曲目');
            document.getElementById('radioTitle').textContent = '无可用曲目';
            return;
        }

        this.log(`准备播放: ${current.track.file}`);
        this.log(`当前状态: readyState=${this.audio.readyState}, paused=${this.audio.paused}, src=${this.audio.src}`);

        this.audio.src = current.track.file;
        this.audio.load();
        this.audio.volume = document.getElementById('radioVolSlider').value / 100;

        try {
            await new Promise((resolve, reject) => {
                let resolved = false;

                const onCanPlay = () => {
                    if (resolved) return;
                    resolved = true;
                    this.log(`可以播放，时长: ${this.audio.duration.toFixed(1)}s`);
                    this.audio.currentTime = current.offset;
                    this.log(`跳转至: ${current.offset}s`);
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

            this.log('调用 play()...');
            await this.audio.play();
            this.isPlaying = true;
            this.updatePlayIcon();
            this.initSpectrum();
            document.getElementById('radioTitle').textContent = current.track.title;
            document.getElementById('radioArtist').textContent = current.track.artist;
            this.log('播放成功');

        } catch (e) {
            this.log('播放失败: ' + e.message);
            document.getElementById('radioTitle').textContent = '播放失败: ' + e.message;
            this.isPlaying = false;
            this.updatePlayIcon();
        }
    }

    nextTrack() {
        this.currentTrackIndex = (this.currentTrackIndex + 1) % this.config.tracks.length;
        const track = this.config.tracks[this.currentTrackIndex];
        this.log(`下一首: ${track.title}`);
        this.audio.src = track.file;
        this.audio.load();
        this.audio.play().then(() => {
            document.getElementById('radioTitle').textContent = track.title;
            document.getElementById('radioArtist').textContent = track.artist;
            this.isPlaying = true;
            this.updatePlayIcon();
        }).catch(e => {
            this.log('下一首失败: ' + e.message);
            this.isPlaying = false;
            this.updatePlayIcon();
        });
    }

    updatePlayIcon() {
        document.getElementById('radioPlayIcon').style.display = this.isPlaying ? 'none' : 'block';
        document.getElementById('radioPauseIcon').style.display = this.isPlaying ? 'block' : 'none';
    }

    stop() {
        this.audio.pause();
        this.audio.src = '';
        this.isPlaying = false;
        this.updatePlayIcon();
        if (this.animId) cancelAnimationFrame(this.animId);
    }

    initSpectrum() {
        if (this.source) {
            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume();
                this.log('音频上下文恢复');
            }
            return;
        }

        try {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioCtx.createAnalyser();
            this.analyser.fftSize = 64;
            this.source = this.audioCtx.createMediaElementSource(this.audio);
            this.source.connect(this.analyser);
            this.analyser.connect(this.audioCtx.destination);
            this.log('音频上下文创建成功');
            this.drawSpectrum();
        } catch (e) {
            this.log('频谱初始化失败: ' + e.message);
        }
    }

    drawSpectrum() {
        const canvas = document.getElementById('radioSpectrum');
        if (!canvas) { this.log('频谱canvas不存在，跳过可视化'); return; }
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();

        const data = new Uint8Array(this.analyser.frequencyBinCount);

        const draw = () => {
            this.animId = requestAnimationFrame(draw);
            resize();

            const w = canvas.width / dpr, h = canvas.height / dpr;
            ctx.clearRect(0, 0, w, h);

            const isAudioPlaying = this.audio && !this.audio.paused && this.audio.readyState >= 3;
            if (!isAudioPlaying) {
                const time = Date.now() * 0.003;
                for (let i = 0; i < 20; i++) {
                    const height = (Math.sin(time + i * 0.5) * 0.5 + 0.5) * h * 0.6;
                    ctx.fillStyle = 'rgba(0, 102, 204, 0.3)';
                    ctx.fillRect(i * (w / 20) + 2, h - height, (w / 20) - 4, height);
                }
                return;
            }

            this.analyser.getByteFrequencyData(data);
            const bars = 20;
            const barW = w / bars;

            for (let i = 0; i < bars; i++) {
                const idx = Math.floor(i / bars * data.length);
                const val = data[idx] || 0;
                const barHeight = (val / 255) * h * 0.9;
                const hue = 200 + (i / bars) * 60;
                ctx.fillStyle = `hsla(${hue}, 80%, 55%, 0.85)`;
                ctx.fillRect(i * barW + 2, h - barHeight, barW - 4, barHeight);
            }
        };

        draw();
    }
}

// ==================== 主题切换 ====================
function getCurrentTheme() {
    return localStorage.getItem('theme') || 'dark';
}

function setTheme(theme) {
    localStorage.setItem('theme', theme);
    document.body.classList.toggle('light-theme', theme === 'light');
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
        toggleBtn.innerHTML = theme === 'light' ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
    
    // 重新应用当前颜色主题以适配新模式
    const savedColorTheme = localStorage.getItem('colorTheme') || 'default';
    if (savedColorTheme === 'custom') {
        const customColor = localStorage.getItem('customColor') || '#00d4ff';
        setCustomColor(customColor);
        const safeColor = localStorage.getItem('customColorSafe') || customColor;
        const picker = document.getElementById('customColorPicker');
        if (picker) picker.value = safeColor;
    } else {
        setColorTheme(savedColorTheme);
    }
}

function toggleTheme() {
    const current = getCurrentTheme();
    const newTheme = current === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
}

document.addEventListener('DOMContentLoaded', () => {
    setTheme(getCurrentTheme());
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', toggleTheme);
    }

    const controlPanel = document.getElementById('controlPanel');
    const controlPanelToggle = document.getElementById('controlPanelToggle');
    if (controlPanelToggle && controlPanel) {
        controlPanelToggle.addEventListener('click', () => {
            controlPanel.classList.toggle('hidden');
        });
    }
    
    // 绑定清除缓存按钮
    const clearCacheBtn = document.getElementById('clearCacheBtn');
    if (clearCacheBtn) {
        clearCacheBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            clearCache();
        });
    }
    
    document.addEventListener('click', (e) => {
        const clearCacheBtnEl = document.getElementById('clearCacheBtn');
        if (!controlPanel.contains(e.target) && !controlPanelToggle.contains(e.target) && 
            !(clearCacheBtnEl && clearCacheBtnEl.contains(e.target))) {
            controlPanel.classList.add('hidden');
        }
    });

    

    // 移动端顶部按钮折叠
    const topControlToggle = document.getElementById('topControlToggle');
    const topControlItems = document.getElementById('topControlItems');
    if (topControlToggle && topControlItems) {
        topControlToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            topControlItems.classList.toggle('active');
        });

        document.addEventListener('click', (e) => {
            if (!topControlItems.contains(e.target) && !topControlToggle.contains(e.target)) {
                topControlItems.classList.remove('active');
            }
        });
    }
});

// ==================== 鼠标跟随特效 ====================
const trailDots = [];
for (let i = 0; i < 12; i++) {
    const dot = document.createElement('div');
    dot.className = 'mouse-trail fade';
    document.body.appendChild(dot);
    trailDots.push({ el: dot, x: 0, y: 0 });
}

let mouseX = 0, mouseY = 0;
document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

function animateTrail() {
    let x = mouseX, y = mouseY;
    trailDots.forEach((dot, i) => {
        const nextX = x, nextY = y;
        x = dot.x; y = dot.y;
        dot.x = nextX; dot.y = nextY;
        dot.el.style.left = nextX + 'px';
        dot.el.style.top = nextY + 'px';
        dot.el.classList.remove('fade');
        dot.el.style.opacity = 1 - i * 0.08;
        dot.el.style.transform = `translate(-50%, -50%) scale(${1 - i * 0.07})`;
        const hue = (i / trailDots.length) * 360;
        dot.el.style.backgroundColor = `hsl(${hue}, 100%, 50%)`;
        dot.el.style.boxShadow = `0 0 10px hsl(${hue}, 100%, 50%), 0 0 20px hsl(${hue}, 100%, 50%)`;
    });
    requestAnimationFrame(animateTrail);
}
animateTrail();

// ==================== 点击烟花特效 ====================
const fireworkColors = ['#00d4ff', '#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181', '#a8e6cf'];

document.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
    
    const ripple = document.createElement('div');
    ripple.className = 'click-ripple';
    ripple.style.left = e.clientX + 'px';
    ripple.style.top = e.clientY + 'px';
    document.body.appendChild(ripple);
    setTimeout(() => ripple.remove(), 800);

    for (let i = 0; i < 16; i++) {
        const particle = document.createElement('div');
        particle.className = 'firework-particle';
        const color = fireworkColors[Math.floor(Math.random() * fireworkColors.length)];
        particle.style.background = color;
        particle.style.boxShadow = `0 0 6px ${color}`;
        particle.style.left = e.clientX + 'px';
        particle.style.top = e.clientY + 'px';
        
        const angle = (i / 16) * Math.PI * 2;
        const distance = 50 + Math.random() * 50;
        const tx = Math.cos(angle) * distance;
        const ty = Math.sin(angle) * distance;
        
        particle.animate([
            { transform: 'translate(-50%, -50%)', opacity: 1 },
            { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px))`, opacity: 0 }
        ], { duration: 600 + Math.random() * 400, easing: 'ease-out' });
        
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 1200);
    }
});

// ==================== 主题颜色配置 ====================
const colorThemes = {
    default: { 
        accent: '#00d4ff', 
        blue: '#0066ff',
        lightAccent: '#0ea5e9',
        lightBlue: '#0284c7'
    },
    sunset: { 
        accent: '#ff6b35', 
        blue: '#ff4500',
        lightAccent: '#f97316',
        lightBlue: '#ea580c'
    },
    forest: { 
        accent: '#22c55e', 
        blue: '#16a34a',
        lightAccent: '#22c55e',
        lightBlue: '#16a34a'
    },
    purple: { 
        accent: '#a855f7', 
        blue: '#9333ea',
        lightAccent: '#a855f7',
        lightBlue: '#9333ea'
    },
    pink: { 
        accent: '#ec4899', 
        blue: '#db2777',
        lightAccent: '#ec4899',
        lightBlue: '#db2777'
    },
    gold: { 
        accent: '#f59e0b', 
        blue: '#d97706',
        lightAccent: '#f59e0b',
        lightBlue: '#d97706'
    },
    ocean: { 
        accent: '#06b6d4', 
        blue: '#0891b2',
        lightAccent: '#06b6d4',
        lightBlue: '#0891b2'
    },
    rose: { 
        accent: '#ef4444', 
        blue: '#dc2626',
        lightAccent: '#ef4444',
        lightBlue: '#dc2626'
    },
    indigo: { 
        accent: '#6366f1', 
        blue: '#4f46e5',
        lightAccent: '#6366f1',
        lightBlue: '#4f46e5'
    },
    teal: { 
        accent: '#14b8a6', 
        blue: '#0d9488',
        lightAccent: '#14b8a6',
        lightBlue: '#0d9488'
    },
    orange: { 
        accent: '#f97316', 
        blue: '#ea580c',
        lightAccent: '#f97316',
        lightBlue: '#ea580c'
    },
    lime: { 
        accent: '#84cc16', 
        blue: '#65a30d',
        lightAccent: '#84cc16',
        lightBlue: '#65a30d'
    },
    sky: { 
        accent: '#0ea5e9', 
        blue: '#0284c7',
        lightAccent: '#0ea5e9',
        lightBlue: '#0284c7'
    },
    mono: { 
        accent: '#6b7280', 
        blue: '#4b5563',
        lightAccent: '#64748b',
        lightBlue: '#475569'
    }
};

function setColorTheme(themeName) {
    const theme = colorThemes[themeName] || colorThemes.default;
    const isLight = document.body.classList.contains('light-theme');
    
    // 根据当前主题选择对应的颜色
    const accent = isLight ? (theme.lightAccent || theme.accent) : theme.accent;
    const blue = isLight ? (theme.lightBlue || theme.blue) : theme.blue;
    
    // 直接设置到 body 上，覆盖选择器中的默认值
    document.body.style.setProperty('--accent-cyan', accent);
    document.body.style.setProperty('--accent-blue', blue);
    localStorage.setItem('colorTheme', themeName);
    
    // 保存当前是明亮还是暗黑，用于主题切换时恢复
    localStorage.setItem('colorThemeMode', isLight ? 'light' : 'dark');
    
    document.querySelectorAll('.theme-color').forEach(el => {
        el.classList.toggle('active', el.dataset.theme === themeName);
    });
}

function extractDominantColor(imageData) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const size = 50;
            canvas.width = size;
            canvas.height = size;
            ctx.drawImage(img, 0, 0, size, size);
            
            const imageData = ctx.getImageData(0, 0, size, size);
            const data = imageData.data;
            let r = 0, g = 0, b = 0, count = 0;
            
            for (let i = 0; i < data.length; i += 4) {
                const alpha = data[i + 3];
                if (alpha > 128) {
                    r += data[i];
                    g += data[i + 1];
                    b += data[i + 2];
                    count++;
                }
            }
            
            if (count > 0) {
                r = Math.floor(r / count);
                g = Math.floor(g / count);
                b = Math.floor(b / count);
            }
            
            const hex = '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
            resolve(hex);
        };
        img.onerror = () => resolve('#00d4ff');
        img.src = imageData;
    });
}

function adjustBrightness(hex, amount) {
    const r = Math.min(255, Math.max(0, parseInt(hex.slice(1, 3), 16) + amount));
    const g = Math.min(255, Math.max(0, parseInt(hex.slice(3, 5), 16) + amount));
    const b = Math.min(255, Math.max(0, parseInt(hex.slice(5, 7), 16) + amount));
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

// 计算颜色的相对亮度 (0-255)
function getLuminance(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    
    const sRGB = [r, g, b].map(val => 
        val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4)
    );
    
    return 0.2126 * sRGB[0] + 0.7152 * sRGB[1] + 0.0722 * sRGB[2];
}

// 计算两种颜色之间的对比度
function getContrast(color1, color2) {
    const lum1 = getLuminance(color1);
    const lum2 = getLuminance(color2);
    const lighter = Math.max(lum1, lum2);
    const darker = Math.min(lum1, lum2);
    return (lighter + 0.05) / (darker + 0.05);
}

// 根据背景色获取合适的文字颜色（确保对比度 >= 4.5:1）
function getContrastTextColor(bgColor) {
    const whiteContrast = getContrast(bgColor, '#ffffff');
    const blackContrast = getContrast(bgColor, '#000000');
    
    if (whiteContrast >= 4.5) return '#ffffff';
    if (blackContrast >= 4.5) return '#000000';
    
    // 如果对比度都不够，调整颜色亮度
    const luminance = getLuminance(bgColor);
    return luminance > 0.5 ? '#000000' : '#ffffff';
}

// 确保颜色有足够的对比度
function ensureContrast(color, minContrast = 4.5) {
    const whiteContrast = getContrast(color, '#ffffff');
    const blackContrast = getContrast(color, '#000000');
    
    if (whiteContrast >= minContrast || blackContrast >= minContrast) {
        return color;
    }
    
    // 调整颜色使其具有更好的对比度
    const luminance = getLuminance(color);
    if (luminance > 0.5) {
        // 颜色太亮，使其更亮
        return adjustBrightness(color, 50);
    } else {
        // 颜色太暗，使其更暗
        return adjustBrightness(color, -50);
    }
}

function setCustomColor(hex) {
    const isLight = document.body.classList.contains('light-theme');
    
    // 确保提取的颜色有足够的对比度
    const safeAccent = ensureContrast(hex);
    const blue = adjustBrightness(safeAccent, -20);
    
    document.body.style.setProperty('--accent-cyan', safeAccent);
    document.body.style.setProperty('--accent-blue', blue);
    localStorage.setItem('colorTheme', 'custom');
    localStorage.setItem('customColor', hex);
    localStorage.setItem('customColorSafe', safeAccent);
    localStorage.setItem('colorThemeMode', isLight ? 'light' : 'dark');
    
    document.querySelectorAll('.theme-color').forEach(el => {
        el.classList.toggle('active', false);
    });
}

function initColorHandlers() {
    document.querySelectorAll('.theme-color[data-theme]').forEach(el => {
        el.addEventListener('click', () => setColorTheme(el.dataset.theme));
    });
    
    const autoBtn = document.getElementById('autoColorBtn');
    if (autoBtn) {
        autoBtn.addEventListener('click', async () => {
            const savedWallpaper = localStorage.getItem('wallpaper');
            if (savedWallpaper) {
                const btn = autoBtn;
                const originalText = btn.textContent;
                btn.textContent = '⏳';
                const dominantColor = await extractDominantColor(savedWallpaper);
                setCustomColor(dominantColor);
                const safeColor = localStorage.getItem('customColorSafe') || dominantColor;
                document.getElementById('customColorPicker').value = safeColor;
                btn.textContent = originalText;
            } else {
                alert('请先设置自定义壁纸');
            }
        });
    }
    
    const customPicker = document.getElementById('customColorPicker');
    if (customPicker) {
        customPicker.addEventListener('input', (e) => {
            setCustomColor(e.target.value);
        });
    }
}

document.addEventListener('DOMContentLoaded', initColorHandlers);

// ==================== 自定义壁纸 (带图片压缩) ====================

const wallpaperBtn = document.getElementById('wallpaperBtn');
const wallpaperInput = document.getElementById('wallpaperInput');
const customWallpaper = document.getElementById('customWallpaper');

const MAX_WIDTH = 1920;   // 最大宽度
const MAX_HEIGHT = 1080;  // 最大高度
const QUALITY = 0.8;      // JPEG 质量 0-1

// 压缩图片
function compressImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // 计算缩放后尺寸
                let { width, height } = img;
                if (width > MAX_WIDTH || height > MAX_HEIGHT) {
                    const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
                    width *= ratio;
                    height *= ratio;
                }

                // 绘制到 canvas
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // 输出压缩后的 base64
                const compressed = canvas.toDataURL('image/jpeg', QUALITY);
                resolve(compressed);
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function setWallpaper(imageData) {
    if (imageData) {
        customWallpaper.style.backgroundImage = `url(${imageData})`;
        customWallpaper.classList.add('active');
        document.body.classList.add('wallpaper-active');
        localStorage.setItem('wallpaper', imageData);
    } else {
        customWallpaper.style.backgroundImage = '';
        customWallpaper.classList.remove('active');
        document.body.classList.remove('wallpaper-active');
        localStorage.removeItem('wallpaper');
    }
}

wallpaperBtn.querySelector('button').addEventListener('click', () => {
    wallpaperInput.click();
});

wallpaperInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
        // 显示加载提示
        const btn = wallpaperBtn.querySelector('button');
        const originalText = btn.textContent;
        btn.textContent = '⏳';

        const compressed = await compressImage(file);
        setWallpaper(compressed);

        btn.textContent = originalText;
    } catch (err) {
        alert('图片处理失败: ' + err.message);
    }

    wallpaperInput.value = '';
});

//==================返回系统选择====================
const backBtn = document.getElementById('back');
// 为按钮添加点击事件监听器
if (backBtn) {
    backBtn.addEventListener('click', function() {
        // 使用 window.location.href 进行页面跳转
        window.location.href = 'https://zilingwj.github.io/index.html?c';
        
        // 或者，如果你希望替换当前历史记录条目（用户无法通过后退按钮返回）：
        // window.location.replace('https://zilingwj.github.io/index.html?c');
    });
}
// ==================== 便签笔记 ====================
let noteZIndex = 1000;

function createNote(content = '', x = null, y = null) {
    const note = document.createElement('div');
    note.className = 'sticky-note';
    note.innerHTML = `
        <div class="sticky-note-header">
            <span class="sticky-note-title"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2" x2="12" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg> 便签</span>
            <button class="sticky-note-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
        <textarea placeholder="写点什么...">${content}</textarea>
    `;
    
    if (x === null) x = window.innerWidth / 2 - 110 + Math.random() * 100 - 50;
    if (y === null) y = 150 + Math.random() * 100;
    note.style.left = x + 'px';
    note.style.top = y + 'px';
    note.style.zIndex = ++noteZIndex;
    
    note.querySelector('.sticky-note-close').addEventListener('click', (e) => {
        e.stopPropagation();
        note.remove();
        saveNotes();
    });
    
    note.querySelector('textarea').addEventListener('input', saveNotes);
    
    note.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA') return;
        note.style.zIndex = ++noteZIndex;
        const rect = note.getBoundingClientRect();
        const ox = e.clientX - rect.left, oy = e.clientY - rect.top;
        const move = (ev) => {
            note.style.left = (ev.clientX - ox) + 'px';
            note.style.top = (ev.clientY - oy) + 'px';
        };
        const up = () => {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', up);
            saveNotes();
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
    });
    
    document.body.appendChild(note);
    return note;
}

function saveNotes() {
    const notes = [];
    document.querySelectorAll('.sticky-note').forEach(note => {
        notes.push({
            content: note.querySelector('textarea').value,
            x: parseInt(note.style.left),
            y: parseInt(note.style.top)
        });
    });
    localStorage.setItem('stickyNotes', JSON.stringify(notes));
}

function loadNotes() {
    try {
        const notes = JSON.parse(localStorage.getItem('stickyNotes') || '[]');
        notes.forEach(n => createNote(n.content, n.x, n.y));
    } catch(e) {}
}

document.getElementById('addNoteBtn').addEventListener('click', () => {
    createNote();
    saveNotes();
});

// ==================== 键盘快捷键 ====================
document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Escape') e.target.blur();
        return;
    }
    
    switch(e.key.toLowerCase()) {
        case '/':
            e.preventDefault();
            document.getElementById('searchInput').focus();
            break;
        case 't':
            toggleTheme();
            break;
    }
});

// ==================== 初始化 ====================
// 电台独立初始化，不依赖任何外部脚本或数据——务必最先创建
const radioWidget = new RadioWidget();

createParticles();

// 以下依赖外部 bookmarks.js，安全跳过
try {
    if (typeof bookmarks !== 'undefined' && Array.isArray(bookmarks)) {
        renderCategories();
        const savedBookmarks = loadBookmarkOrder();
        if (savedBookmarks.length > 0) {
            bookmarks.length = 0;
            bookmarks.push(...savedBookmarks);
        }
        renderBookmarks();
    }
} catch (e) {
    console.warn('书签初始化失败:', e.message);
}
showAiWelcome();
loadNotes();

const savedColorTheme = localStorage.getItem('colorTheme') || 'default';
if (savedColorTheme === 'custom') {
    const customColor = localStorage.getItem('customColor') || '#00d4ff';
    setCustomColor(customColor);
    const safeColor = localStorage.getItem('customColorSafe') || customColor;
    document.getElementById('customColorPicker').value = safeColor;
} else {
    setColorTheme(savedColorTheme);
}

const savedWallpaper = localStorage.getItem('wallpaper');
if (savedWallpaper) {
    setWallpaper(savedWallpaper);
} else {
    setWallpaper('https://zilingwj.github.io/background/2.jpg');
}

// ========== 服务器监测 stop.json 强制锁死停播 ==========
let radioCtrlTimer = null;
const ctrlFile = 'player/computer/stop.json';
let isRadioLocked = false;

// 保存原始的播放方法，用于强制锁定
const originalTogglePlay = radioWidget.togglePlay.bind(radioWidget);

// 强制彻底停播 + 永久锁定（用户点烂都没用）
function forceFullStopRadio() {
    const audio = document.getElementById('radioAudio');
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
        audio.load();
    }

    radioWidget.stop();
    radioWidget.isPlaying = false;

    if (radioWidget.animId) {
        cancelAnimationFrame(radioWidget.animId);
        radioWidget.animId = null;
    }

    radioWidget.updatePlayIcon();
    document.getElementById('radioTitle').textContent = '已远程停播';
    document.getElementById('radioArtist').textContent = '';

    // 禁用按钮
    document.getElementById('radioPlayBtn').disabled = true;
    isRadioLocked = true;

    // 核心：直接覆盖播放方法 = 锁死！
    radioWidget.togglePlay = function() {
        radioWidget.log('【锁定】已远程停播，无法手动播放');
        return false;
    };

    radioWidget.log('【远程控制】已强制停播并永久锁定');
}

// 解锁并自动播放（只有后台能解锁）
function unlockAndAutoPlay() {
    // 恢复原始播放方法
    radioWidget.togglePlay = originalTogglePlay;

    document.getElementById('radioPlayBtn').disabled = false;
    isRadioLocked = false;

    document.getElementById('radioTitle').textContent = '已解锁，自动播放中';
    document.getElementById('radioArtist').textContent = '恢复直播';
    radioWidget.log('【远程控制】已解锁，恢复正常播放');

    setTimeout(() => {
        if (!radioWidget.isPlaying) {
            radioWidget.togglePlay();
        }
    }, 300);
}

// 监测逻辑
function startRadioCtrlMonitor() {
    radioCtrlTimer = setInterval(async () => {
        try {
            const res = await fetch(`${ctrlFile}?t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) return;

            const jsonData = await res.json();
            const tingbo = jsonData.tingbo;

            // 锁定
            if (tingbo === 1 && !isRadioLocked) {
                forceFullStopRadio();
            }

            // 解锁
            if (tingbo === 0 && isRadioLocked) {
                unlockAndAutoPlay();
            }

        } catch (e) {}
    }, 3000);
}

startRadioCtrlMonitor();