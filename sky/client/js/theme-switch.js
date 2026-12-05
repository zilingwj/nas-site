// ==================== 主题切换 ====================
// 支持原三套 + 彩虹七色 + 光遇六界，通过替换 <link id="themeCss"> href 实现
// 新架构：主题变量文件 + 公共样式文件分离
// 选择持久化到 localStorage 和数据库，刷新不丢失
var THEME_ORDER = ['game', 'sky', 'skyDawn', 'skyPrairie', 'skyForest', 'skyValley', 'skyWasteland', 'skyVault'];

(function () {
  const THEME_CSS_ID = 'themeCss';
  const THEME_KEY = 'skyroom_theme';
  const API_BASE = '/sky/api';

  // 主题定义: { name, 主题变量文件路径 }
  // 公共样式文件固定为 style-common.css 或 room-common.css
  var cssDir = '/sky/css/';
  var themes = {
    game:         { label: '🎨 默认',   file: cssDir + 'themes/theme-game.css' },
    sky:          { label: '🎨 光遇',   file: cssDir + 'themes/theme-sky.css' },
    skyDawn:      { label: '🏝️ 晨岛',  file: cssDir + 'themes/theme-sky-dawn.css' },
    skyPrairie:   { label: '🌿 云野',  file: cssDir + 'themes/theme-sky-prairie.css' },
    skyForest:    { label: '🌧️ 雨林',  file: cssDir + 'themes/theme-sky-forest.css' },
    skyValley:    { label: '🌅 霞谷',  file: cssDir + 'themes/theme-sky-valley.css' },
    skyWasteland: { label: '💀 暮土',  file: cssDir + 'themes/theme-sky-wasteland.css' },
    skyVault:     { label: '🌌 禁阁',  file: cssDir + 'themes/theme-sky-vault.css' }
  };

  function getCurrentTheme() {
    return localStorage.getItem(THEME_KEY) || 'game';
  }

  async function saveUserSetting(key, value) {
    const token = localStorage.getItem('skyToken');
    const isGuest = localStorage.getItem('skyIsGuest') === 'true';
    
    if (!token) return;

    try {
      const currentNickname = localStorage.getItem('skyNickname');
      const currentAvatar = localStorage.getItem('skyAvatar');
      const currentTheme = localStorage.getItem(THEME_KEY);

      const data = {
        nickname: currentNickname || '',
        avatar: currentAvatar || '',
        theme: currentTheme || 'game'
      };

      await fetch(`${API_BASE}/auth/update-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify(data)
      });
    } catch (error) {
      console.error('保存用户设置失败:', error);
    }
  }

  function applyTheme(themeName) {
    var link = document.getElementById(THEME_CSS_ID);
    if (!link) return;
    var file = themes[themeName] ? themes[themeName].file : themes.game.file;
    link.href = file;
    localStorage.setItem(THEME_KEY, themeName);
    updateToggleButton(themeName);
    saveUserSetting('theme', themeName);
  }

  function updateToggleButton(themeName) {
    var btn = document.getElementById('themeToggleBtn');
    var label = document.getElementById('currentThemeLabel');
    if (!btn && !label) return;
    var current = themes[themeName];
    if (!current) return;

    // 更新旧的主题切换按钮
    if (btn) {
      btn.textContent = current.label;
      btn.title = '当前：' + current.label + ' | 点击切换';
    }
    
    // 更新用户设置面板中的主题标签
    if (label) {
      label.textContent = current.label.replace('🎨 ', '').replace('🏝️ ', '').replace('🌿 ', '').replace('🌧️ ', '').replace('🌅 ', '').replace('💀 ', '').replace('🌌 ', '');
    }
  }

  window.toggleTheme = function () {
    var current = getCurrentTheme();
    var idx = THEME_ORDER.indexOf(current);
    var next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    applyTheme(next);
  };

  var saved = getCurrentTheme();
  if (saved !== 'game' && themes[saved]) {
    applyTheme(saved);
  } else {
    updateToggleButton('game');
  }
})();