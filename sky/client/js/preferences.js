// ===================== 房间偏好设置 (Room Preferences) =====================
// 统一管理房间内的个人偏好开关，并持久化到 localStorage。
// 目前包含 5 个开关（默认全部开启）：
//   1. tts           —— 语音朗读（消息朗读）
//   2. subtitle      —— 实时字幕
//   3. enterEffect   —— 进场特效
//   4. messageEffect —— 消息特效
//   5. giftEffect    —— 礼物特效（他人送礼时播放的全屏粒子/动画特效）
// 前两项原先在底部控制栏「辅助功能」下拉里，现统一迁移到本弹窗中。

window.RoomPrefs = (function () {
  'use strict';

  var STORAGE_KEY = 'sky_room_prefs';

  var DEFAULTS = {
    tts: true,
    subtitle: true,
    enterEffect: true,
    messageEffect: true,
    giftEffect: true
  };

  var prefs = load();
  var isOpen = false;
  var applied = false;

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        tts: raw.tts !== false,
        subtitle: raw.subtitle !== false,
        enterEffect: raw.enterEffect !== false,
        messageEffect: raw.messageEffect !== false,
        giftEffect: raw.giftEffect !== false
      };
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
  }

  function get(key) {
    return key ? prefs[key] !== false : Object.assign({}, prefs);
  }

  // ---------- 把偏好应用到各个功能模块 ----------

  function applyTts() {
    if (window.TTS) {
      window.TTS.chatEnabled = !!prefs.tts;
      if (!prefs.tts && typeof window.TTS.skipChat === 'function') {
        try { window.TTS.skipChat(); } catch (e) {}
      }
    }
  }

  function applySubtitle(interactive) {
    if (!window.Subtitle || window.Subtitle.supported === false) return;
    var wantOn = !!prefs.subtitle;
    if (wantOn && !window.Subtitle.enabled) {
      // 静音状态下不强行开麦识别，等取消静音后由 room.js 的 resume 逻辑接管
      if (typeof isMuted === 'undefined' || !isMuted) {
        try { window.Subtitle.start(window.nickname || '我', window.myId); } catch (e) {}
      }
      window.Subtitle._started = true;
    } else if (!wantOn && window.Subtitle.enabled) {
      try { window.Subtitle.stop(); } catch (e) {}
    }
    if (interactive && window.TTS && window.TTS.play) {
      window.TTS.play(wantOn ? '已开启实时字幕' : '已关闭实时字幕');
    }
  }

  // 特效以 EffectsPlayer 的设置为准（商城设置面板也会改同一份数据），
  // 打开弹窗 / 初始化时从中反向同步一次，避免两处状态不一致。
  function syncFromEffects() {
    if (!window.EffectsPlayer || !window.EffectsPlayer.getSettings) return;
    try {
      var s = window.EffectsPlayer.getSettings();
      var globalOn = s.enabled !== false;
      prefs.enterEffect = globalOn && !s.blockEnter;
      prefs.messageEffect = globalOn && !s.blockMessage;
      prefs.giftEffect = globalOn && !s.blockGift;
    } catch (e) {}
  }

  function applyEffects() {
    if (!window.EffectsPlayer || !window.EffectsPlayer.updateSettings) return;
    var patch = {
      blockEnter: !prefs.enterEffect,
      blockMessage: !prefs.messageEffect,
      blockGift: !prefs.giftEffect
    };
    // 任一特效被打开时，确保全局特效开关不是关闭状态，否则开关会「点了没反应」
    if (prefs.enterEffect || prefs.messageEffect || prefs.giftEffect) patch.enabled = true;
    window.EffectsPlayer.updateSettings(patch);
  }

  // 首次进入房间 / 模块加载完成后统一应用一次
  function applyAll(opts) {
    opts = opts || {};
    applyTts();
    applyEffects();
    if (opts.withSubtitle !== false) applySubtitle(false);
    applied = true;
    refreshUI();
    if (typeof renderControlsBar === 'function') {
      try { renderControlsBar(); } catch (e) {}
    }
  }

  // ---------- 开关切换 ----------

  function set(key, value) {
    if (!(key in prefs)) return;
    prefs[key] = !!value;
    save();

    switch (key) {
      case 'tts':
        applyTts();
        if (window.TTS && window.TTS.play && prefs.tts) window.TTS.play('已开启消息朗读');
        break;
      case 'subtitle':
        applySubtitle(true);
        break;
      case 'enterEffect':
      case 'messageEffect':
      case 'giftEffect':
        applyEffects();
        break;
    }

    refreshUI();
    if (typeof renderControlsBar === 'function') {
      try { renderControlsBar(); } catch (e) {}
    }
  }

  function toggle(key) {
    set(key, !get(key));
  }

  // ---------- 弹窗 ----------

  var ITEMS = [
    {
      key: 'tts',
      icon: '🔊',
      title: '语音朗读',
      desc: '自动朗读聊天区收到的新消息',
      group: '辅助功能'
    },
    {
      key: 'subtitle',
      icon: '💬',
      title: '实时字幕',
      desc: '把麦克风说话内容实时转成文字字幕',
      group: '辅助功能'
    },
    {
      key: 'enterEffect',
      icon: '✨',
      title: '进场特效',
      desc: '进入房间时播放的全屏特效动画',
      group: '特效显示'
    },
    {
      key: 'messageEffect',
      icon: '💫',
      title: '消息特效',
      desc: '聊天消息附带的气泡发光特效',
      group: '特效显示'
    },
    {
      key: 'giftEffect',
      icon: '🎁',
      title: '礼物特效',
      desc: '他人送礼时播放的全屏粒子 / 动画特效',
      group: '特效显示'
    }
  ];

  // 分组底部说明
  var GROUP_NOTES = {
    '特效显示': '仅影响你自己的画面。关闭后你不再看到这些特效，房间里其他人依然能正常看到（包括你佩戴的特效）。'
  };

  function itemDisabled(key) {
    if (key === 'subtitle') return !!(window.Subtitle && window.Subtitle.supported === false);
    return false;
  }

  function renderBody() {
    var body = document.getElementById('prefsBody');
    if (!body) return;

    var groups = {};
    var order = [];
    ITEMS.forEach(function (it) {
      if (!groups[it.group]) { groups[it.group] = []; order.push(it.group); }
      groups[it.group].push(it);
    });

    body.innerHTML = order.map(function (g) {
      return '' +
        '<div class="prefs-group">' +
          '<div class="prefs-group-title">' + g + '</div>' +
          groups[g].map(function (it) {
            var disabled = itemDisabled(it.key);
            var on = !disabled && get(it.key);
            return '' +
              '<div class="prefs-row' + (disabled ? ' prefs-row--disabled' : '') + '" data-key="' + it.key + '">' +
                '<span class="prefs-row-icon">' + it.icon + '</span>' +
                '<span class="prefs-row-text">' +
                  '<span class="prefs-row-title">' + it.title + (disabled ? '（当前浏览器不支持）' : '') + '</span>' +
                  '<span class="prefs-row-desc">' + it.desc + '</span>' +
                '</span>' +
                '<button type="button" class="prefs-switch' + (on ? ' is-on' : '') + '"' +
                  (disabled ? ' disabled' : '') +
                  ' role="switch" aria-checked="' + (on ? 'true' : 'false') + '"' +
                  ' aria-label="' + it.title + '"' +
                  ' onclick="RoomPrefs.toggle(\'' + it.key + '\')">' +
                  '<span class="prefs-switch-dot"></span>' +
                '</button>' +
              '</div>';
          }).join('') +
          (GROUP_NOTES[g] ? '<div class="prefs-group-note">' + GROUP_NOTES[g] + '</div>' : '') +
        '</div>';
    }).join('');
  }

  function refreshUI() {
    if (isOpen) renderBody();
  }

  function open() {
    var modal = document.getElementById('prefsModal');
    if (!modal) return;
    isOpen = true;
    syncFromEffects();
    renderBody();
    modal.classList.add('active');
  }

  function close() {
    var modal = document.getElementById('prefsModal');
    isOpen = false;
    if (modal) modal.classList.remove('active');
  }

  function toggleModal() {
    if (isOpen) close(); else open();
  }

  // ---------- 初始化：等 TTS / Subtitle / EffectsPlayer 就绪后应用 ----------
  function init() {
    applyTts();
    syncFromEffects();
    applyEffects();
    save();
    // 字幕由 room.js 在加入房间成功后触发（需要 nickname / myId），这里只保证特效与朗读
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  // 兜底：脚本加载顺序差异时再应用一次
  setTimeout(init, 500);
  setTimeout(init, 1500);

  return {
    get: get,
    set: set,
    toggle: toggle,
    applyAll: applyAll,
    applySubtitle: applySubtitle,
    open: open,
    close: close,
    toggleModal: toggleModal,
    isApplied: function () { return applied; }
  };
})();

// 全局快捷入口（供 HTML onclick / 控制栏按钮调用）
function togglePreferencesModal() {
  window.RoomPrefs && window.RoomPrefs.toggleModal();
}
function closePreferencesModal() {
  window.RoomPrefs && window.RoomPrefs.close();
}
