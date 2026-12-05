// avatar-frame.js - 头像框渲染模块（纯 CSS 动态光效框）
// 与特效系统的"租用/装备"流程复用：avatar_frame 类型的特效装备后，
// 通过本模块把头像框真实绘制到头像周围（房间座位、大厅头像、悬停 tooltip 等）。
const AvatarFrame = (function () {
  // 颜色键 -> 十六进制
  const COLOR_MAP = {
    gold: '#FFD700', purple: '#A855F7', blue: '#3B82F6', green: '#22C55E',
    red: '#EF4444', pink: '#EC4899', cyan: '#06B6D4', orange: '#FB923C',
    white: '#FFFFFF'
  };

  // frameKey -> { color, style, badge, name }
  const registry = new Map();
  // 当前用户装备的头像框（来自 equipped_effects.avatar_frame）
  let myEquipped = {};

  function colorOf(frameKey) {
    const f = registry.get(frameKey);
    if (!f) return null;
    if (f.color === 'rainbow') return 'rainbow';
    return COLOR_MAP[f.color] || '#FFD700';
  }

  function styleOf(frameKey) {
    const f = registry.get(frameKey);
    return f ? (f.style || 'ring') : 'ring';
  }

  function badgeOf(frameKey) {
    const f = registry.get(frameKey);
    return f ? (f.badge || '') : '';
  }

  // 从后端加载 avatar_frame 类型的特效，构建注册表
  async function init() {
    try {
      const token = localStorage.getItem('skyToken');
      const res = await fetch('/sky/api/effects/list', {
        headers: token ? { 'Authorization': 'Bearer ' + token } : {}
      });
      const result = await res.json();
      if (result.code === 200 && result.data) {
        (result.data.items || []).forEach(function (it) {
          if (it.type !== 'avatar_frame') return;
          let cfg = {};
          if (it.template_config) {
            try { cfg = JSON.parse(it.template_config); } catch (e) {}
          }
          registry.set(it.effect_key, {
            color: it.color,
            style: cfg.style || 'ring',
            badge: cfg.badge || '',
            name: it.name
          });
        });
        if (result.data.equipped) myEquipped = result.data.equipped || {};
      }
    } catch (e) {
      console.error('[头像框] 加载失败:', e);
    }
    return registry;
  }

  // 已加载过则直接返回，避免重复请求
  function ensureInit() {
    if (registry.size > 0) return Promise.resolve(registry);
    return init();
  }

  function setMyEquipped(obj) { myEquipped = obj || {}; }
  function getMyFrameKey() { return myEquipped.avatar_frame || null; }
  function has(frameKey) { return registry.has(frameKey); }

  // 生成头像框 DOM 的 HTML 片段（绝对定位，覆盖在头像上）
  function frameElementHTML(frameKey) {
    if (!frameKey || !registry.has(frameKey)) return '';
    const color = colorOf(frameKey);
    const style = styleOf(frameKey);
    const badge = badgeOf(frameKey);
    const isRainbow = color === 'rainbow';
    const colorStyle = isRainbow ? '' : ('--frame-color:' + color + ';');
    const badgeHTML = badge
      ? '<span class="af-badge"' + (isRainbow ? '' : (' style="background:' + color + ';"')) + '>' + badge + '</span>'
      : '';
    return '<div class="avatar-frame style-' + style + (isRainbow ? ' rainbow' : '') + '" style="' + colorStyle + '"></div>' + badgeHTML;
  }

  // 把头像 innerHTML 包裹进带头像框的容器
  function wrap(innerHTML, frameKey) {
    const frame = frameElementHTML(frameKey);
    return '<div class="af-wrap">' + innerHTML + frame + '</div>';
  }

  // 运行时给已存在的头像容器应用/更新头像框
  function applyToContainer(container, frameKey) {
    if (!container) return;
    container.querySelectorAll('.avatar-frame, .af-badge').forEach(function (n) { n.remove(); });
    container.classList.add('af-wrap');
    const html = frameElementHTML(frameKey);
    if (html) container.insertAdjacentHTML('beforeend', html);
  }

  function injectStyles() {
    if (document.getElementById('avatarFrameStyles')) return;
    const style = document.createElement('style');
    style.id = 'avatarFrameStyles';
    style.textContent = `
      .af-wrap { position: relative; display: inline-flex; line-height: 0; border-radius: 50%; }
      /* 房间座位卡片：嵌套层须铺满 .avatar-inner（固定的 56x56），否则无尺寸导致边框塌缩错位 */
      .avatar-inner .af-wrap { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
      .avatar-frame {
        position: absolute; inset: 0; border-radius: 50%;
        pointer-events: none; box-sizing: border-box; z-index: 2;
      }
      /* 房间场景：把头像框向外探出到主题色光环(.avatar-glow::before, inset:-4px)之上，
         避免被主题色 conic 光环盖住视觉；同时抬高 z-index 保证在头像框层级之上 */
      .avatar-inner .af-wrap .avatar-frame { inset: -3px; z-index: 3; }
      /* 房间头像整体霓虹发光（仅座位卡片，不影响大厅） */
      .avatar-inner .af-wrap .seat-avatar-img {
        filter: drop-shadow(0 0 5px rgba(255,255,255,0.25)) saturate(1.1);
      }

      /* 实色描边环：旋转流光 + 呼吸外发光 */
      .avatar-frame.style-ring {
        border: 3px solid var(--frame-color, #FFD700);
        box-shadow: 0 0 10px var(--frame-color, #FFD700), inset 0 0 8px var(--frame-color, #FFD700);
        animation: af-pulse 2.4s ease-in-out infinite;
      }
      .avatar-frame.style-ring::before {
        content: ""; position: absolute; inset: -3px; border-radius: 50%;
        background: conic-gradient(from 0deg, transparent 0 68%, var(--frame-color, #FFD700) 84%, transparent 100%);
        -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
        mask: radial-gradient(closest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
        animation: af-spin 3s linear infinite;
      }

      /* 光晕：双圈霓虹呼吸 */
      .avatar-frame.style-glow {
        border: 2px solid transparent;
        box-shadow: 0 0 18px 3px var(--frame-color, #FFD700), inset 0 0 12px var(--frame-color, #FFD700);
        animation: af-pulse 2s ease-in-out infinite;
      }
      .avatar-frame.style-glow::after {
        content: ""; position: absolute; inset: -6px; border-radius: 50%;
        border: 1px solid var(--frame-color, #FFD700); opacity: 0.5;
        animation: af-pulse 2.6s ease-in-out infinite reverse;
      }

      /* 双环：外环旋转 + 内环脉冲 */
      .avatar-frame.style-double {
        border: 2px solid var(--frame-color, #FFD700);
        box-shadow: 0 0 0 4px rgba(255,255,255,0.18), 0 0 14px var(--frame-color, #FFD700);
        animation: af-pulse 2.2s ease-in-out infinite;
      }
      .avatar-frame.style-double::after {
        content: ""; position: absolute; inset: 4px; border-radius: 50%;
        border: 1px solid var(--frame-color, #FFD700); opacity: 0.6;
        animation: af-spin 6s linear infinite reverse;
      }

      /* 流光溢彩：旋转 + 亮度脉冲 */
      .avatar-frame.rainbow {
        border: none;
        background: conic-gradient(from 0deg, #ff5f6d, #ffc371, #47e0a0, #5b86e5, #b06ab3, #ff5f6d);
        -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 5px), #000 calc(100% - 4px));
        mask: radial-gradient(closest-side, transparent calc(100% - 5px), #000 calc(100% - 4px));
        animation: af-spin 4s linear infinite, af-pulse 2.5s ease-in-out infinite;
        box-shadow: 0 0 14px rgba(255,255,255,0.45);
      }

      /* 星轨环（新增）：虚线旋转 + 呼吸 */
      .avatar-frame.style-orbit {
        border: 2px solid var(--frame-color, #FFD700);
        box-shadow: 0 0 12px var(--frame-color, #FFD700);
        animation: af-pulse 2.4s ease-in-out infinite;
      }
      .avatar-frame.style-orbit::before {
        content: ""; position: absolute; inset: -2px; border-radius: 50%;
        border: 2px dashed var(--frame-color, #FFD700); opacity: 0.75;
        animation: af-spin 5s linear infinite;
      }

      /* 霓虹环（新增）：强弱脉冲呼吸 */
      .avatar-frame.style-neon {
        border: 3px solid var(--frame-color, #FFD700);
        animation: af-neon 1.6s ease-in-out infinite;
      }

      @keyframes af-spin { to { transform: rotate(360deg); } }
      @keyframes af-pulse { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.55); } }
      @keyframes af-neon {
        0%,100% { box-shadow: 0 0 6px var(--frame-color,#FFD700), 0 0 12px var(--frame-color,#FFD700), inset 0 0 6px var(--frame-color,#FFD700); }
        50% { box-shadow: 0 0 14px var(--frame-color,#FFD700), 0 0 30px var(--frame-color,#FFD700), inset 0 0 14px var(--frame-color,#FFD700); }
      }

      /* 角标（emoji 小徽章，带脉冲） */
      .af-badge {
        position: absolute; bottom: -5px; left: 50%; transform: translateX(-50%);
        width: 18px; height: 18px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 11px; line-height: 1; z-index: 3;
        box-shadow: 0 1px 3px rgba(0,0,0,0.4);
        border: 1px solid rgba(255,255,255,0.6);
        animation: af-pulse 2.5s ease-in-out infinite;
      }
      .af-badge:empty { display: none; }
      /* 防止座位卡片/头像容器裁剪掉外发光与角标 */
      .seat .avatar-glow, .seat .avatar-inner { overflow: visible !important; }
    `;
    document.head.appendChild(style);
  }

  // 立即注入样式
  if (typeof document !== 'undefined' && document.head) injectStyles();

  return {
    init: init,
    ensureInit: ensureInit,
    setMyEquipped: setMyEquipped,
    getMyFrameKey: getMyFrameKey,
    has: has,
    wrap: wrap,
    frameElementHTML: frameElementHTML,
    applyToContainer: applyToContainer,
    colorOf: colorOf,
    styleOf: styleOf,
    badgeOf: badgeOf,
    injectStyles: injectStyles,
    registry: registry
  };
})();

window.AvatarFrame = AvatarFrame;
