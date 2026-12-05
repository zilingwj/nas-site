// icons.js — 内联 SVG 图标库，替代 Unicode emoji，跨平台显示一致
//
// 【绘制规范 · Tabler 风格】新增/修改图标请遵守，否则控制栏会出现视觉重量不一致：
//   1. viewBox 固定 "0 0 24 24"
//   2. 线性图标：fill="none" stroke="currentColor" stroke-width="2"
//      stroke-linecap="round" stroke-linejoin="round"
//   3. 图形内容控制在 3 → 21 的方框内（留 3px 安全边），不要顶到 0 或 24
//   4. 不混用 fill 与 stroke（实心图标单独走 fill="currentColor" stroke="none"）
//   5. 圆角统一：小圆角 rx=2，大圆角 rx=3
(function() {

  // 所有 SVG 图标（viewBox 0 0 24 24）
  var ICONS = {
    // === 控制按钮 ===
    mic:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4a3 3 0 0 1 6 0v6a3 3 0 0 1 -6 0z"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',
    micOff:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M9 4a3 3 0 0 1 6 0v6a3 3 0 0 1 -.13 .874m-2 2a3 3 0 0 1 -3.87 -2.874v-1"/><path d="M5 11a7 7 0 0 0 10.846 5.85m2 -2a6.967 6.967 0 0 0 1.152 -3.85"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',
    volume:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5.5 5.5 0 0 1 0 7"/></svg>',
    volumeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    volumeLow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15 9v6"/></svg>',
    music:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    play:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="6 4 20 12 6 20"/></svg>',
    pause:     '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>',
    share:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
    stop:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
    wait:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    swap:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 16 3 12 7 8"/><polyline points="17 8 21 12 17 16"/><line x1="3" y1="12" x2="21" y2="12"/></svg>',
    door:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2"/><path d="M9 12h12l-3 -3"/><path d="M18 15l3 -3"/></svg>',
    monitor:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    camera:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-4 4V6a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5l4 4V7z"/></svg>',
    cameraFlip:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-4 4V6a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5l4 4V7z"/><circle cx="6" cy="11" r="1" fill="currentColor"/></svg>',
    video:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
    tts:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v4h3l4 4V6L5 10H2z"/><path d="M17 8a6 6 0 0 1 0 8"/></svg>',
    ttsOff:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v4h3l4 4V6L5 10H2z"/><path d="M17 8a6 6 0 0 1 0 8"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    caption:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><line x1="6" y1="10" x2="6" y2="14"/><line x1="10" y1="10" x2="10" y2="14"/><line x1="14" y1="10" x2="18" y2="14"/><line x1="18" y1="10" x2="14" y2="14"/></svg>',
    expand:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8v-2a2 2 0 0 1 2 -2h2"/><path d="M4 16v2a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M16 20h2a2 2 0 0 0 2 -2v-2"/></svg>',
    compress:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h4v-4"/><path d="M3 3l6 6"/><path d="M5 15h4v4"/><path d="M3 21l6 -6"/><path d="M19 9h-4v-4"/><path d="M15 9l6 -6"/><path d="M19 15h-4v4"/><path d="M15 15l6 6"/></svg>',

    // === 变声特效 ===
    voiceEffect:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><path d="M19 3l.8 1.7L21.5 5.5l-1.7.8L19 8l-.8-1.7L16.5 5.5l1.7-.8z" fill="currentColor" stroke="none"/></svg>',

    // === 通用状态图标 ===
    check:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    xmark:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    warning:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    person:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    lightbulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14A6 6 0 1 0 9 9a6 6 0 0 0 6.09 5z"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
    megaphone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    search:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',

    // === 工具栏（Tabler 风格统一套组，见文件顶部说明） ===
    emoji:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 10h.01"/><path d="M15 10h.01"/><path d="M9.5 14.5a3.5 3.5 0 0 0 5 0"/></svg>',
    gift:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0 -5a4.8 8 0 0 1 4.5 5a4.8 8 0 0 1 4.5 -5a2.5 2.5 0 0 1 0 5"/></svg>',
    friends:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/></svg>',
    history:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4l2 2"/><path d="M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5"/></svg>',
    image:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M15 8h.01"/><path d="M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5"/><path d="M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3"/></svg>',
    trash:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>',
    settings:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z"/><circle cx="12" cy="12" r="3"/></svg>',

    // === 头像 ===
    candle:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c-1 3-3 5-3 8a3 3 0 0 0 6 0c0-3-2-5-3-8z"/><rect x="10" y="18" width="4" height="4" rx="1"/></svg>',
    star:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26"/></svg>',
    butterfly: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7c-2-3-7-2-7 2s2 5 7 3c5 2 7 1 7-3s-5-5-7-2z"/><circle cx="12" cy="7" r="1.2" fill="currentColor"/></svg>',
    sparkle:   '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></svg>',

    // === 功能分组 ===
    accessibility: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
    audioControl:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="6" width="18" height="12" rx="2"/><circle cx="23" cy="12" r="2"/><circle cx="7" cy="12" r="2"/></svg>',
    entertainment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',

    // === 装饰 ===
    diamond:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 22 12 12 22 2 12"/></svg>',
    stars:     '<svg viewBox="0 0 32 32" fill="currentColor" stroke="none"><path d="M16 2l2 7 7 1-5 5 1 7-5-3-5 3 1-7-5-5 7-1z"/></svg>',
    refresh:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    gem:       '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 22 8 22 16 12 22 2 16 2 8"/></svg>',

    // === 特效类型图标 ===
    effectOnline:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path d="M12 8a4 4 0 0 1 4 4" fill="currentColor" fill-opacity="0.3"/></svg>',
    effectEnter:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M7 12l5-5 5 5-5 5-5-5"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
    effectMessage:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>',

    // === 特效风格图标 ===
    sparkle:        '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5z"/></svg>',
    fire:           '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 23c-3 0-5-2-5-5 0-2 1-4 3-6 0-2-1-3-2-4 2-1 4 0 5 2 1-2 3-3 5-2-1 1-2 2-2 4 2 2 3 4 3 6 0 3-2 5-5 5z"/></svg>',
    heart:          '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
    starBurst:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26"/></svg>',
    rainbow:        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12c0 4.5 2.5 8.5 6 10.5s7.5 1.5 10-2.5c2.5-4 2.5-8.5 0-11.5-2.5-3-6-3.5-10-2s-6 2-6 4.5z"/></svg>',
    snowflake:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="1"/><line x1="12" y1="2" x2="12" y2="7"/><line x1="12" y1="17" x2="12" y2="22"/><line x1="2" y1="12" x2="7" y2="12"/><line x1="17" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="8.48" y2="8.48"/><line x1="15.52" y1="15.52" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="15.52" y2="8.48"/><line x1="8.48" y1="15.52" x2="4.93" y2="19.07"/></svg>',
    lightning:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2L2 22h10L14 16h8L12 2z"/></svg>',
    bubble:         '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><circle cx="8" cy="10" r="2"/><circle cx="16" cy="10" r="2"/><path d="M8 14c3 0 6-2 6-4"/></svg>',
    petal:          '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2C8 2 4 6 4 12s4 10 8 10c4 0 8-4 8-10s-4-10-8-10z" opacity="0.6"/><path d="M12 4c3 0 6 2 6 6s-3 6-6 6-6-2-6-6 3-6 6-6z"/></svg>',
    musicNote:      '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',

    // === 在线 ===
    online:    '<svg viewBox="0 0 16 16" fill="currentColor" stroke="none"><circle cx="8" cy="8" r="6"/></svg>',

    // === 管理菜单图标 ===
    ban:       '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
    shield:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    crown:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20"/><path d="M3 8l4 4 5-6 5 6 4-4v8H3z" fill="currentColor" fill-opacity="0.2"/></svg>',
    musicOff:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    monitorOff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    cameraOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-4 4V6a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5l4 4V7z"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    transfer:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    chatOff:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
    userPlus:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>',
    userMinus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/></svg>',
    lock:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    clock:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    flag:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>'
  };

  // 暴露全局图标生成函数
  window.icon = function(name, opts) {
    var o = opts || {};
    var s = o.size || 20;
    var cls = o.class || '';
    var svg = ICONS[name];
    if (!svg) return '<span class="sky-icon">?</span>';
    // 注入 width/height 保证尺寸一致性
    svg = svg.replace('<svg ', '<svg width="' + s + '" height="' + s + '" ');
    return '<span class="sky-icon ' + cls + '" style="width:' + s + 'px;height:' + s + 'px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;vertical-align:middle;">' + svg + '</span>';
  };

  // 统一渲染 DOM 中所有 [data-icon] 元素
  // 用法：HTML 中写 <button data-icon="emoji"></button>，页面加载后自动注入 SVG
  window.renderIcons = function(root) {
    root = root || document;
    var els = root.querySelectorAll('[data-icon]');
    els.forEach(function(el) {
      var name = el.getAttribute('data-icon');
      if (!name) return;
      // data-icon 也被礼物列表等处用来存放业务数据（如 emoji），
      // 只处理图标库里真实存在的名称，避免把无关元素刷成 "?"。
      if (!ICONS[name]) return;
      var size = parseInt(el.getAttribute('data-icon-size') || '18', 10);
      var rendered = el.getAttribute('data-icon-rendered');
      if (rendered === name) return; // 已渲染且图标未变，避免重复覆盖
      el.innerHTML = window.icon(name, {size: size});
      el.setAttribute('data-icon-rendered', name);
    });
  };

  // 便捷常量：常用图标 HTML
  window.I = {};
  Object.keys(ICONS).forEach(function(k) {
    Object.defineProperty(window.I, k, {
      get: function() { return window.icon(k); },
      enumerable: true, configurable: true
    });
  });

  // Unicode emoji → SVG 图标映射（用于聊天消息中的通用 emoji）
  var UNICODE_ICON_MAP = [
    ['🎵', 'music', 16],
    ['🔄', 'refresh', 14],
    ['⏳', 'wait', 14],
    ['✅', 'check', 14],
    ['❌', 'xmark', 14],
    ['⚠️', 'warning', 14],
    ['💡', 'lightbulb', 14],
    ['👤', 'person', 14],
    ['📋', 'clipboard', 14],
    ['📢', 'megaphone', 14],
    ['🔍', 'search', 14]
  ];

  // 构建 Unicode emoji 替换正则
  var unicodeEmojiRegex = new RegExp(
    UNICODE_ICON_MAP.map(function(e) { return e[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'),
    'g'
  );

  // 将文本中的 Unicode emoji 替换为 SVG 图标
  window.replaceEmojiInText = function(text) {
    if (!text || typeof text !== 'string') return text || '';
    return text.replace(unicodeEmojiRegex, function(matched) {
      for (var i = 0; i < UNICODE_ICON_MAP.length; i++) {
        if (UNICODE_ICON_MAP[i][0] === matched) {
          return window.icon(UNICODE_ICON_MAP[i][1], {size: UNICODE_ICON_MAP[i][2]});
        }
      }
      return matched;
    });
  };

  // DOM 就绪后替换所有 Unicode emoji 为 SVG 图标
  document.addEventListener('DOMContentLoaded', function() {
    // 统一渲染所有带 data-icon 属性的元素（控制栏、工具栏按钮等）
    window.renderIcons(document);

    // 房间标题的 ✨
    var title = document.getElementById('roomTitle');
    if (title && title.textContent.indexOf('✨') !== -1) {
      title.innerHTML = title.innerHTML.replace('✨', window.icon('stars', {size:18}));
    }

    // TURN 状态 🔄
    var turnEl = document.getElementById('turnServerStatus');
    if (turnEl && turnEl.innerHTML.indexOf('🔄') !== -1) {
      turnEl.innerHTML = turnEl.innerHTML.replace('🔄', window.icon('refresh', {size:14}));
    }

    // 页签标题 🎵
    var paneTitles = document.querySelectorAll('.pane-title');
    paneTitles.forEach(function(el) {
      if (el.textContent.indexOf('🎵') !== -1) {
        el.innerHTML = el.innerHTML.replace('🎵', window.icon('music', {size:16}));
      }
    });

    // 点歌弹窗标题 🎵
    var modalTitle = document.querySelector('.modal-header h3');
    if (modalTitle && modalTitle.textContent.indexOf('🎵') !== -1) {
      modalTitle.innerHTML = modalTitle.innerHTML.replace('🎵', window.icon('music', {size:18}));
    }

    // 搜索中 🔄
    var searchLoading = document.querySelector('#mvSearchLoading span');
    if (searchLoading && searchLoading.textContent.indexOf('🔄') !== -1) {
      searchLoading.innerHTML = window.icon('refresh', {size:14});
    }
  });

})();