// effects-player.js - 统一特效播放器（Canvas全局单例 + fixed定位）
// 支持3种场景：online（上线）、enter_room（进场）、send_message（消息）

const EffectsPlayer = (function () {
  // === 特效屏蔽设置 ===
  const EFFECTS_SETTINGS_KEY = 'sky_effects_settings';
  let settings = loadSettings();

  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(EFFECTS_SETTINGS_KEY) || '{}');
      return {
        enabled: s.enabled !== false,           // 全局开关（默认开）
        blockOnline: s.blockOnline || false,    // 屏蔽上线特效
        blockEnter: s.blockEnter || false,      // 屏蔽进场特效
        blockMessage: s.blockMessage || false,  // 屏蔽消息特效
        blockGift: s.blockGift || false         // 屏蔽礼物特效
      };
    } catch (e) {
      return { enabled: true, blockOnline: false, blockEnter: false, blockMessage: false, blockGift: false };
    }
  }

  function saveSettings() {
    localStorage.setItem(EFFECTS_SETTINGS_KEY, JSON.stringify(settings));
  }

  function getSettings() { return { ...settings }; }

  function updateSettings(newSettings) {
    settings = { ...settings, ...newSettings };
    saveSettings();
  }

  // 检查特效是否被屏蔽
  function isBlocked(type) {
    if (!settings.enabled) return true;
    if (type === 'online' && settings.blockOnline) return true;
    if (type === 'enter_room' && settings.blockEnter) return true;
    if (type === 'send_message' && settings.blockMessage) return true;
    if (type === 'gift' && settings.blockGift) return true;        // 屏蔽礼物特效
    return false;
  }

  // 7色配置
  const COLOR_MAP = {
    gold:   { name: '金光', rgba: 'rgba(255, 215, 0, ',  rgb: '255, 215, 0',  glow: 'rgba(255, 215, 0, 0.8)' },
    purple: { name: '紫魅', rgba: 'rgba(168, 85, 247, ', rgb: '168, 85, 247', glow: 'rgba(168, 85, 247, 0.8)' },
    blue:   { name: '蔚蓝', rgba: 'rgba(59, 130, 246, ',  rgb: '59, 130, 246',  glow: 'rgba(59, 130, 246, 0.8)' },
    green:  { name: '翠绿', rgba: 'rgba(34, 197, 94, ',   rgb: '34, 197, 94',   glow: 'rgba(34, 197, 94, 0.8)' },
    red:    { name: '烈焰', rgba: 'rgba(239, 68, 68, ',   rgb: '239, 68, 68',   glow: 'rgba(239, 68, 68, 0.8)' },
    pink:   { name: '樱粉', rgba: 'rgba(236, 72, 153, ',  rgb: '236, 72, 153',  glow: 'rgba(236, 72, 153, 0.8)' },
    cyan:   { name: '星青', rgba: 'rgba(6, 182, 212, ',   rgb: '6, 182, 212',   glow: 'rgba(6, 182, 212, 0.8)' },
    orange: { name: '暖橙', rgba: 'rgba(251, 146, 60, ',  rgb: '251, 146, 60',  glow: 'rgba(251, 146, 60, 0.8)' },
    white:  { name: '纯白', rgba: 'rgba(255, 255, 255, ', rgb: '255, 255, 255', glow: 'rgba(255, 255, 255, 0.8)' }
  };

  // 从 effectKey 解析颜色（如 'gold_enter_room' → 'gold'）
  function parseColor(effectKey) {
    if (!effectKey) return COLOR_MAP.gold;
    const colorKey = effectKey.split('_')[0];
    return COLOR_MAP[colorKey] || COLOR_MAP.gold;
  }

  // === Canvas 全局单例 ===
  let canvas = null;
  let ctx = null;
  let animId = null;
  let activeEffects = []; // 正在播放的特效列表

  function initCanvas() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:99998;pointer-events:none;';
    canvas.id = 'effectsPlayerCanvas';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
  }

  function resizeCanvas() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function ensureAnimating() {
    if (animId) return;
    // 安全防护：如果没有 Canvas 则跳过
    if (!canvas || !ctx) {
      animId = null;
      return;
    }
    function loop() {
      if (activeEffects.length === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        animId = null;
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const now = Date.now();
      for (let i = activeEffects.length - 1; i >= 0; i--) {
        const eff = activeEffects[i];
        if (now - eff.startTime > eff.duration) {
          activeEffects.splice(i, 1);
          continue;
        }
        renderEffect(eff, now);
      }
      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);
  }

  // === 绘制单个特效 ===
  function renderEffect(eff, now) {
    const elapsed = now - eff.startTime;
    const color = eff.color;
    const cx = eff.cx, cy = eff.cy;

    // 1. 粒子（爆发 / 流星 / 爱心 / 螺旋）
    for (let i = eff.particles.length - 1; i >= 0; i--) {
      const p = eff.particles[i];

      // 特殊运动：螺旋轨道
      if (p.orbitRadius) {
        p.orbitAngle += p.orbitSpeed * 0.02;
        p.x = cx + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.vy = -p.riseSpeed;
      }

      // 特殊运动：爱心摇摆
      if (p.heart) {
        p.x += Math.sin(p.swayPhase + now * 0.002) * p.swayAmp;
      }

      // 特殊运动：金币旋转上升
      if (p.coin) {
        p.rotation += p.rotSpeed;
        // 金币左右摇摆
        p.x += Math.sin(now * 0.003 + p.swayPhase) * 0.5;
      }

      // 彩色粒子：使用自身颜色覆盖
      const pColor = p._rainbow ? { rgba: p._colorRgba, rgb: p._colorRgb } : color;

      p.trail.push({ x: p.x, y: p.y });
      // 支持自定义拖尾长度，默认6
      const maxTrail = p.tailLen || 6;
      if (p.trail.length > maxTrail) p.trail.shift();
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.99;
      p.life -= p.decay;

      // 烟花火箭：升空后二次爆炸
      if (p.boom && !p.boomed && p.life <= p.boomAt) {
        p.boomed = true;
        const extra = createBurst(p.x, p.y, p.boomColor, p.boomCount, p.boomScale);
        for (let k = 0; k < extra.length; k++) {
          extra[k]._rainbow = true;
          extra[k]._colorRgba = p.boomColor.rgba;
          extra[k]._colorRgb = p.boomColor.rgb;
          eff.particles.push(extra[k]);
        }
        p.life = 0; p.vx = 0; p.vy = 0;
      }

      if (p.life <= 0) { eff.particles.splice(i, 1); continue; }

      // 绘制拖尾（流星拖尾渐细渐淡）
      const trailLen = p.trail.length;
      for (let k = 0; k < trailLen; k++) {
        const t = p.trail[k];
        const ratio = k / trailLen;
        const ta = ratio * p.life * 0.4;
        const tailSize = p.size * ratio * 0.6;
        ctx.fillStyle = pColor.rgba + ta + ')';
        if (p.heart) {
          drawHeart(t.x, t.y, Math.max(tailSize * 1.5, 1), ta, pColor.rgba);
        } else if (p.coin) {
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.rotate(p.rotation);
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(tailSize, 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(t.x, t.y, Math.max(tailSize, 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 主体
      ctx.save();
      if (p.heart) {
        ctx.shadowBlur = 12;
        ctx.shadowColor = pColor.rgba + '1)';
        drawHeart(p.x, p.y, p.size * 2, p.life, pColor.rgba);
        ctx.shadowBlur = 6;
        ctx.shadowColor = 'rgba(255,255,255,0.8)';
        drawHeart(p.x, p.y, p.size * 1.2, p.life * 0.6, 'rgba(255,255,255,');
      } else if (p.coin) {
        // 金币：旋转的圆形 + 内部高光
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.shadowBlur = 12;
        ctx.shadowColor = pColor.rgba + '1)';
        // 外圈金边
        ctx.fillStyle = pColor.rgba + p.life + ')';
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        // 内部高光
        ctx.fillStyle = 'rgba(255,255,255,' + (p.life * 0.7) + ')';
        ctx.beginPath();
        ctx.arc(-p.size * 0.25, -p.size * 0.25, p.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
        // ¥ 符号（大金币）
        if (p.size > 4) {
          ctx.fillStyle = 'rgba(255,215,0,' + (p.life * 0.9) + ')';
          ctx.font = 'bold ' + Math.max(p.size, 8) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('¥', 0, 1);
        }
      } else {
        ctx.shadowBlur = 15;
        ctx.shadowColor = pColor.rgba + '1)';
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 8;
        ctx.shadowColor = pColor.rgba + '0.8)';
        ctx.fillStyle = pColor.rgba + p.life + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. 飘落星光
    for (let i = eff.sparkles.length - 1; i >= 0; i--) {
      const s = eff.sparkles[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.02;
      s.rotation += s.rotSpeed;
      s.life -= s.decay;
      if (s.life <= 0) { eff.sparkles.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.shadowBlur = 6;
      ctx.shadowColor = color.rgba + '1)';
      drawStar(0, 0, s.size, s.life, color.rgba);
      ctx.restore();
    }

    // 3. CSS DOM 层（光环、光柱等）- 通过 eff.domElements 管理
    // CSS 动画由 DOM 自身控制，无需每帧绘制
  }

  function drawStar(x, y, size, alpha, colorRgba) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = colorRgba + alpha + ')';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? size : size * 0.4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // === 绘制爱心形状 ===
  function drawHeart(x, y, size, alpha, colorRgba) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 15, size / 15);
    ctx.fillStyle = colorRgba + alpha + ')';
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-8, -6, -16, 0, 0, 12);
    ctx.bezierCurveTo(16, 0, 8, -6, 0, 3);
    ctx.fill();
    ctx.restore();
  }

  // === 创建爆发粒子 ===
  function createBurst(cx, cy, color, count, scale) {
    scale = scale || 1;
    count = count || 50;
    const particles = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (2 + Math.random() * 6) * scale;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        size: (1.5 + Math.random() * 3) * scale,
        life: 1,
        decay: 0.01 + Math.random() * 0.015,
        gravity: 0.06 + Math.random() * 0.04,
        trail: []
      });
    }
    return particles;
  }

  // === 创建飘落星光 ===
  function createSparkles(cx, cy, color, width, count) {
    count = count || 15;
    const sparkles = [];
    for (let i = 0; i < count; i++) {
      sparkles.push({
        x: cx + (Math.random() - 0.5) * (width || 100) * 2,
        y: cy - 30 - Math.random() * 50,
        vx: (Math.random() - 0.5) * 1.2,
        vy: 1 + Math.random() * 2,
        size: 1 + Math.random() * 2.5,
        life: 1,
        decay: 0.005 + Math.random() * 0.008,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.06
      });
    }
    return sparkles;
  }

  // === 创建 CSS DOM 层（光环、光柱、文字）===
  function createDomLayer(cx, cy, color, options) {
    options = options || {};
    const layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;transform:translate(-50%,-50%);pointer-events:none;z-index:99999;';

    const rgb = color.rgb;

    // 光环（3层）
    if (options.rings !== false) {
      const ringConfigs = [
        { size: 100, border: '3px solid rgba(' + rgb + ',0.9)', shadow: '0 0 30px rgba(' + rgb + ',0.6)', delay: 0, dur: '1.5s' },
        { size: 70, border: '2px solid rgba(255,255,255,0.8)', shadow: '0 0 20px rgba(' + rgb + ',0.5)', delay: '0.15s', dur: '1.5s' },
        { size: 130, border: '1px solid rgba(' + rgb + ',0.5)', shadow: '0 0 40px rgba(' + rgb + ',0.4)', delay: '0.08s', dur: '1.8s' }
      ];
      ringConfigs.forEach(rc => {
        const ring = document.createElement('div');
        ring.style.cssText = 'position:absolute;left:50%;top:50%;width:' + rc.size + 'px;height:' + rc.size + 'px;border-radius:50%;border:' + rc.border + ';box-shadow:' + rc.shadow + ';transform:translate(-50%,-50%) scale(0);opacity:0;animation:epRingExpand ' + rc.dur + ' ease-out ' + rc.delay + ' forwards;';
        layer.appendChild(ring);
      });
    }

    // 中心闪光
    if (options.flash !== false) {
      const flash = document.createElement('div');
      flash.style.cssText = 'position:absolute;left:50%;top:50%;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,0.95) 0%,rgba(' + rgb + ',0.5) 40%,transparent 70%);transform:translate(-50%,-50%) scale(0);animation:epFlash 0.5s ease-out forwards;';
      layer.appendChild(flash);
    }

    // 光柱
    if (options.pillar !== false) {
      const pillar = document.createElement('div');
      const pillarH = options.pillarHeight || 200;
      pillar.style.cssText = 'position:absolute;left:50%;bottom:50%;width:80px;height:' + pillarH + 'px;background:linear-gradient(to top,rgba(' + rgb + ',0.4) 0%,rgba(' + rgb + ',0.15) 50%,transparent 100%);filter:blur(6px);transform:translateX(-50%) scaleY(0);transform-origin:bottom center;animation:epPillar 1.5s ease-out forwards;';
      layer.appendChild(pillar);
    }

    // 文字标签
    if (options.label) {
      const label = document.createElement('div');
      label.textContent = options.label;
      label.style.cssText = 'position:absolute;left:50%;top:-40px;transform:translateX(-50%) scale(0);font-size:' + (options.labelSize || '14px') + ';font-weight:700;color:rgb(' + rgb + ');text-shadow:0 0 8px rgba(' + rgb + ',0.8),0 0 4px rgba(' + rgb + ',0.6);white-space:nowrap;letter-spacing:2px;animation:epLabel 2s ease-out 0.2s forwards;';
      layer.appendChild(label);
    }

    document.body.appendChild(layer);
    return layer;
  }

  // 注入 CSS 动画关键帧（只注入一次）
  let cssInjected = false;
  function injectCss() {
    if (cssInjected) return;
    cssInjected = true;
    const style = document.createElement('style');
    style.textContent = `
      @keyframes epRingExpand {
        0% { transform: translate(-50%,-50%) scale(0); opacity: 1; }
        60% { opacity: 0.8; }
        100% { transform: translate(-50%,-50%) scale(5); opacity: 0; }
      }
      @keyframes epFlash {
        0% { transform: translate(-50%,-50%) scale(0); opacity: 1; }
        50% { transform: translate(-50%,-50%) scale(1.2); opacity: 1; }
        100% { transform: translate(-50%,-50%) scale(2.5); opacity: 0; }
      }
      @keyframes epPillar {
        0% { transform: translateX(-50%) scaleY(0); opacity: 0; }
        20% { transform: translateX(-50%) scaleY(1); opacity: 1; }
        80% { transform: translateX(-50%) scaleY(1); opacity: 0.6; }
        100% { transform: translateX(-50%) scaleY(1); opacity: 0; }
      }
      @keyframes epLabel {
        0% { transform: translateX(-50%) scale(0); opacity: 0; }
        30% { transform: translateX(-50%) scale(1.2); opacity: 1; }
        50% { transform: translateX(-50%) scale(1); }
        80% { transform: translateX(-50%) scale(1); opacity: 1; }
        100% { transform: translateX(-50%) scale(1); opacity: 0; }
      }
      @keyframes epSeatGlow {
        0%, 100% { box-shadow: 0 0 0 rgba(255,215,0,0); }
        20% { box-shadow: 0 0 30px VAR(--ep-glow), inset 0 0 20px VAR(--ep-glow); }
        60% { box-shadow: 0 0 50px VAR(--ep-glow); }
        100% { box-shadow: 0 0 0 rgba(255,215,0,0); }
      }
      @keyframes epAvatarIn {
        0% { opacity: 0; transform: scale(0) rotate(-180deg); }
        60% { opacity: 1; transform: scale(1.15) rotate(10deg); }
        80% { transform: scale(0.95) rotate(-3deg); }
        100% { opacity: 1; transform: scale(1) rotate(0); }
      }
      @keyframes epNameIn {
        0% { opacity: 0; transform: translateY(10px); }
        100% { opacity: 1; transform: translateY(0); }
      }
      @keyframes epMsgGlow {
        0% { box-shadow: 0 0 0 0 var(--ep-msg-glow); border-left: 3px solid var(--ep-msg-color); }
        20% { box-shadow: 0 0 15px 2px var(--ep-msg-glow); border-left: 3px solid var(--ep-msg-color); transform: translateX(2px); }
        100% { box-shadow: 0 0 0 0 transparent; border-left: 3px solid transparent; transform: translateX(0); }
      }
      .ep-msg-active {
        animation: epMsgGlow 2s ease-out forwards !important;
      }
      @keyframes epOnlinePillar {
        0% { opacity: 0; transform: translateX(-50%) scaleY(0); }
        15% { opacity: 1; transform: translateX(-50%) scaleY(1); }
        80% { opacity: 0.7; transform: translateX(-50%) scaleY(1); }
        100% { opacity: 0; transform: translateX(-50%) scaleY(1); }
      }
      @keyframes epOnlineRays {
        0% { opacity: 0; transform: scale(0) rotate(0deg); }
        30% { opacity: 0.8; transform: scale(1) rotate(15deg); }
        80% { opacity: 0.4; transform: scale(1.5) rotate(30deg); }
        100% { opacity: 0; transform: scale(2) rotate(45deg); }
      }
      @keyframes epRotate {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes epPulse {
        0%, 100% { transform: scale(1); opacity: 0.5; }
        50% { transform: scale(1.15); opacity: 0.8; }
      }
      @keyframes epNameShimmer {
        0%, 100% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
      }
      @keyframes epBottomGlow {
        0% { opacity: 0; }
        30% { opacity: 1; }
        80% { opacity: 0.5; }
        100% { opacity: 0; }
      }
      @keyframes epEnterGlow {
        0%, 100% { opacity: 0.6; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.05); }
      }
      @keyframes epEnterAvatarPulse {
        0%, 100% { opacity: 0.6; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.15); }
      }
      @keyframes epEnterShimmer {
        0% { background-position: -200% 0; }
        100% { background-position: 200% 0; }
      }
      @keyframes epEnterStreamLine {
        0% { width: 0; opacity: 0; }
        50% { width: 100px; opacity: 1; }
        100% { width: 0; opacity: 0; }
      }
      @keyframes epEnterStreamLineRight {
        0% { width: 0; opacity: 0; }
        50% { width: 100px; opacity: 1; }
        100% { width: 0; opacity: 0; }
      }
      @keyframes epEnterTrail {
        0% { transform: translateY(-50%) translateX(0) scaleX(1); opacity: 0.8; }
        50% { opacity: 0.5; }
        100% { transform: translateY(-50%) translateX(-150%) scaleX(0.5); opacity: 0; }
      }
      @keyframes epEnterTrailSparkle {
        0% { transform: translateX(0) scale(1); opacity: 1; }
        50% { opacity: 0.6; }
        100% { transform: translateX(-200px) scale(0); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  }

  // === 获取元素中心坐标 ===
  function getElementCenter(el) {
    const rect = el.getBoundingClientRect();
    return { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, rect: rect };
  }

  // ============================================================
  //  ★ 特效模板系统 ★
  //  不懂代码也能快速创建新特效！
  //  用法：在 _templateConfigs 中添加一条配置即可
  // ============================================================

  // --- 定义模板（每个模板是一种动画模式）---
  const EFFECT_TEMPLATES = {
    // 粒子爆发模板：中心向四周喷射粒子 + 飘落星光
    particle_burst: function(cx, cy, color, config) {
      const count = config.particleCount || 50;
      const scale = config.scale || 1;
      const particles = createBurst(cx, cy, color, count, scale);

      const sparkleCount = config.sparkleCount || 15;
      const sparkleWidth = config.sparkleWidth || 200;
      const sparkles = createSparkles(cx, cy, color, sparkleWidth, sparkleCount);

      const effect = {
        startTime: Date.now(),
        duration: config.duration || 3000,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: sparkles,
        domLayer: null
      };

      // 多波爆发
      if (config.multiBurst) {
        const burstCount = config.multiBurstCount || 2;
        for (let i = 1; i <= burstCount; i++) {
          const delay = (config.multiBurstInterval || 700) * i;
          const ratio = 1 - i * 0.15;
          setTimeout(() => {
            effect.particles.push(...createBurst(cx, cy, color, Math.floor(count * 0.7 * ratio), scale * ratio));
          }, delay);
        }
      }

      // 持续星光
      if (config.continuousSparkle !== false) {
        const sparkleInterval = setInterval(() => {
          effect.sparkles.push(...createSparkles(cx, cy, color, sparkleWidth, 3));
        }, 300);
        setTimeout(() => clearInterval(sparkleInterval), effect.duration - 500);
      }

      // DOM 层（光环、闪光、光柱、文字）
      const domConfig = {};
      if (config.showRings !== false) domConfig.rings = config.showRings;
      if (config.showFlash !== false) domConfig.flash = config.showFlash;
      if (config.showPillar) domConfig.pillar = true;
      if (config.pillarHeight) domConfig.pillarHeight = config.pillarHeight;
      if (config.label) { domConfig.label = config.label; domConfig.labelSize = config.labelSize; }

      const hasDom = domConfig.rings || domConfig.flash || domConfig.pillar || domConfig.label;
      if (hasDom) {
        effect.domLayer = createDomLayer(cx, cy, color, domConfig);
      }

      activeEffects.push(effect);
      ensureAnimating();

      // 清理 DOM 层
      if (hasDom && effect.domLayer) {
        setTimeout(() => {
          if (effect.domLayer.parentNode) effect.domLayer.parentNode.removeChild(effect.domLayer);
        }, effect.duration + 500);
      }

      return effect;
    },

    // 流星雨模板：从右上向左下坠落粒子
    meteor: function(cx, cy, color, config) {
      const rgb = color.rgb, rgba = color.rgba;
      const width = window.innerWidth;
      const count = config.meteorCount || 40;
      const duration = config.duration || 4000;

      const particles = [];
      for (let i = 0; i < count; i++) {
        const startX = cx + (Math.random() - 0.5) * width * 1.0;
        const startY = -50 - Math.random() * 150;
        particles.push({
          x: startX, y: startY,
          vx: -(3 + Math.random() * 5) * (config.speed || 1),
          vy: (3 + Math.random() * 5) * (config.speed || 1),
          size: 1.5 + Math.random() * 3,
          life: 1,
          decay: 0.008 + Math.random() * 0.01,
          gravity: 0,
          trail: [],
          tailLen: 8 + Math.floor(Math.random() * 12)
        });
      }

      const effect = {
        startTime: Date.now(),
        duration: duration,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: []
      };

      // 持续补充流星
      if (config.continuous !== false) {
        const interval = setInterval(() => {
          for (let i = 0; i < (config.continuousRate || 4); i++) {
            effect.particles.push({
              x: cx + (Math.random() - 0.5) * width * 1.0,
              y: -50 - Math.random() * 100,
              vx: -(3 + Math.random() * 5) * (config.speed || 1),
              vy: (3 + Math.random() * 5) * (config.speed || 1),
              size: 1.5 + Math.random() * 3,
              life: 1,
              decay: 0.008 + Math.random() * 0.01,
              gravity: 0,
              trail: [],
              tailLen: 8 + Math.floor(Math.random() * 12)
            });
          }
        }, 200);
        setTimeout(() => clearInterval(interval), duration - 1000);
      }

      activeEffects.push(effect);
      ensureAnimating();

      return effect;
    },

    // DOM光环模板：纯CSS光环扩散，不需要Canvas
    ring_dom: function(cx, cy, color, config) {
      injectCss();
      const rgb = color.rgb, rgba = color.rgba;
      const ringCount = config.ringCount || 3;
      const maxSize = config.maxSize || 200;
      const duration = config.duration || 2000;

      const ringConfigs = [];
      for (let i = 0; i < ringCount; i++) {
        const size = maxSize * (0.4 + i * 0.3);
        ringConfigs.push({
          size: Math.round(size),
          border: (i === 1 ? '2px solid rgba(255,255,255,0.8)' : (config.borderWidth || 2) + 'px solid ' + rgba + '0.9)'),
          shadow: '0 0 ' + (15 + i * 10) + 'px ' + rgba + (0.6 - i * 0.1) + ')',
          delay: (i * 0.12) + 's',
          dur: (1.2 + i * 0.3) + 's'
        });
      }

      const layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;transform:translate(-50%,-50%);pointer-events:none;z-index:99999;';

      ringConfigs.forEach(rc => {
        const ring = document.createElement('div');
        ring.style.cssText = 'position:absolute;left:50%;top:50%;width:' + rc.size + 'px;height:' + rc.size + 'px;border-radius:50%;border:' + rc.border + ';box-shadow:' + rc.shadow + ';transform:translate(-50%,-50%) scale(0);opacity:0;animation:epRingExpand ' + rc.dur + ' ease-out ' + rc.delay + ' forwards;';
        layer.appendChild(ring);
      });

      // 中心闪光
      if (config.showFlash !== false) {
        const flash = document.createElement('div');
        flash.style.cssText = 'position:absolute;left:50%;top:50%;width:100px;height:100px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,0.95) 0%,' + rgba + '0.5) 40%,transparent 70%);transform:translate(-50%,-50%) scale(0);animation:epFlash 0.5s ease-out forwards;';
        layer.appendChild(flash);
      }

      // 光柱
      if (config.showPillar) {
        const pillar = document.createElement('div');
        const pillarH = config.pillarHeight || 200;
        pillar.style.cssText = 'position:absolute;left:50%;bottom:50%;width:60px;height:' + pillarH + 'px;background:linear-gradient(to top,' + rgba + '0.4) 0%,' + rgba + '0.15) 50%,transparent 100%);filter:blur(6px);transform:translateX(-50%) scaleY(0);transform-origin:bottom center;animation:epPillar ' + (duration/1000) + 's ease-out forwards;';
        layer.appendChild(pillar);
      }

      document.body.appendChild(layer);

      setTimeout(() => {
        if (layer.parentNode) layer.parentNode.removeChild(layer);
      }, duration + 500);
    },

    // 文字飘入模板：文字从右侧滑入
    text_scrollin: function(cx, cy, color, config) {
      injectCss();
      const rgb = color.rgb;
      const text = config.text || '✨';
      const fontSize = config.fontSize || '24px';

      const el = document.createElement('div');
      el.textContent = text;
      el.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(0);font-size:' + fontSize + ';font-weight:700;color:rgb(' + rgb + ');text-shadow:0 0 20px rgba(' + rgb + ',0.8),0 0 40px rgba(' + rgb + ',0.4);pointer-events:none;z-index:99999;animation:epLabel ' + ((config.duration || 3000)/1000) + 's ease-out forwards;';
      document.body.appendChild(el);
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, (config.duration || 3000) + 200);
    },

    // 烟花模板：中心喷发多条彩色轨迹，带二次爆炸
    firework: function(cx, cy, color, config, userInfo) {
      const rgb = color.rgb;
      const burstCount = config.burstCount || 5;
      const duration = config.duration || 4000;
      const allParticles = [];
      const allSparkles = [];

      // 主爆发：多个方向喷射粒子
      for (let b = 0; b < burstCount; b++) {
        const angle = (Math.PI * 2 / burstCount) * b + (Math.random() - 0.5) * 0.3;
        const speed = 3 + Math.random() * 4;
        const count = 8 + Math.floor(Math.random() * 6);
        for (let i = 0; i < count; i++) {
          const a = angle + (Math.random() - 0.5) * 0.4;
          const sp = speed * (0.6 + Math.random() * 0.5);
          allParticles.push({
            x: cx + (Math.random() - 0.5) * 10,
            y: cy + (Math.random() - 0.5) * 10,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            size: 2 + Math.random() * 3,
            life: 1,
            decay: 0.01 + Math.random() * 0.008,
            gravity: 0.03,
            trail: [],
            tailLen: 6 + Math.floor(Math.random() * 4)
          });
        }
      }

      // 延时二次爆炸
      setTimeout(() => {
        for (let b = 0; b < 8; b++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2 + Math.random() * 3;
          const count = 4 + Math.floor(Math.random() * 4);
          const x2 = cx + (Math.random() - 0.5) * 80;
          const y2 = cy + (Math.random() - 0.5) * 80;
          for (let i = 0; i < count; i++) {
            const a = angle + (Math.random() - 0.5) * 0.5;
            const sp = speed * (0.5 + Math.random() * 0.6);
            allParticles.push({
              x: x2, y: y2,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              size: 1.5 + Math.random() * 2,
              life: 1,
              decay: 0.015 + Math.random() * 0.01,
              gravity: 0.04,
              trail: [],
              tailLen: 4 + Math.floor(Math.random() * 4)
            });
          }
        }
      }, 600);

      // 闪烁星光
      for (let i = 0; i < 10; i++) {
        allSparkles.push({
          x: cx + (Math.random() - 0.5) * 150,
          y: cy + (Math.random() - 0.5) * 150 + 30,
          vx: (Math.random() - 0.5) * 0.5,
          vy: 0.3 + Math.random() * 0.5,
          size: 1 + Math.random() * 2,
          life: 1,
          decay: 0.005 + Math.random() * 0.005,
          twinkleSpeed: 0.02 + Math.random() * 0.03,
          phase: Math.random() * Math.PI * 2
        });
      }

      activeEffects.push({
        startTime: Date.now(),
        duration: duration,
        color: color,
        cx: cx, cy: cy,
        particles: allParticles,
        sparkles: allSparkles,
        domLayer: null
      });
      ensureAnimating();
    },

    // 彩纸喷涌模板：从底部向上喷发彩色粒子
    confetti: function(cx, cy, color, config, userInfo) {
      const rgb = color.rgb;
      const count = config.particleCount || 60;
      const duration = config.duration || 4000;
      const particles = [];

      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * window.innerWidth * 0.8;
        particles.push({
          x: cx + spread,
          y: window.innerHeight + 20,
          vx: (Math.random() - 0.5) * 3,
          vy: -(8 + Math.random() * 8),
          size: 2 + Math.random() * 4,
          life: 1,
          decay: 0.008 + Math.random() * 0.006,
          gravity: 0.15 + Math.random() * 0.1,
          trail: [],
          tailLen: 3
        });
      }

      // 持续补充
      const interval = setInterval(() => {
        for (let i = 0; i < 4; i++) {
          const spread = (Math.random() - 0.5) * window.innerWidth * 0.6;
          particles.push({
            x: cx + spread,
            y: window.innerHeight + 10,
            vx: (Math.random() - 0.5) * 2.5,
            vy: -(6 + Math.random() * 6),
            size: 2 + Math.random() * 3,
            life: 1,
            decay: 0.01 + Math.random() * 0.008,
            gravity: 0.12 + Math.random() * 0.08,
            trail: [],
            tailLen: 3
          });
        }
      }, 200);
      setTimeout(() => clearInterval(interval), duration - 1200);

      activeEffects.push({
        startTime: Date.now(),
        duration: duration,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: [],
        domLayer: null
      });
      ensureAnimating();
    },

    // 爱心雨模板：爱心从顶部飘落
    heart_rain: function(cx, cy, color, config, userInfo) {
      const rgb = color.rgb;
      const count = config.heartCount || 30;
      const duration = config.duration || 5000;
      const particles = [];

      for (let i = 0; i < count; i++) {
        const x = Math.random() * window.innerWidth;
        particles.push({
          x: x,
          y: -20 - Math.random() * 200,
          vx: (Math.random() - 0.5) * 0.8,
          vy: 1 + Math.random() * 1.5,
          size: 2 + Math.random() * 3,
          life: 1,
          decay: 0.004 + Math.random() * 0.003,
          gravity: 0.02,
          trail: [],
          tailLen: 0,
          heart: true,
          swayPhase: Math.random() * Math.PI * 2,
          swayAmp: 0.3 + Math.random() * 0.5
        });
      }

      // 持续补充
      const interval = setInterval(() => {
        for (let i = 0; i < 3; i++) {
          particles.push({
            x: Math.random() * window.innerWidth,
            y: -20,
            vx: (Math.random() - 0.5) * 0.8,
            vy: 1 + Math.random() * 1.5,
            size: 2 + Math.random() * 3,
            life: 1,
            decay: 0.005 + Math.random() * 0.003,
            gravity: 0.02,
            trail: [],
            tailLen: 0,
            heart: true,
            swayPhase: Math.random() * Math.PI * 2,
            swayAmp: 0.3 + Math.random() * 0.5
          });
        }
      }, 400);
      setTimeout(() => clearInterval(interval), duration - 1500);

      activeEffects.push({
        startTime: Date.now(),
        duration: duration,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: [],
        domLayer: null
      });
      ensureAnimating();
    },

    // 螺旋上升模板：粒子螺旋上升旋转
    spiral: function(cx, cy, color, config, userInfo) {
      const rgb = color.rgb;
      const count = config.particleCount || 50;
      const duration = config.duration || 4000;
      const radius = config.radius || 150;
      const particles = [];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i;
        const r = radius * (0.3 + Math.random() * 0.7);
        particles.push({
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
          vx: 0,
          vy: -1.5 - Math.random() * 1,
          size: 1.5 + Math.random() * 2.5,
          life: 1,
          decay: 0.006 + Math.random() * 0.004,
          gravity: 0,
          trail: [],
          tailLen: 5 + Math.floor(Math.random() * 5),
          orbitAngle: angle,
          orbitRadius: r,
          orbitSpeed: 1.5 + Math.random() * 1.5,
          riseSpeed: 0.8 + Math.random() * 0.8
        });
      }

      // 持续补充
      const interval = setInterval(() => {
        for (let i = 0; i < 8; i++) {
          const angle = Math.random() * Math.PI * 2;
          const r = radius * (0.2 + Math.random() * 0.6);
          particles.push({
            x: cx + Math.cos(angle) * r,
            y: cy,
            vx: 0,
            vy: -(1 + Math.random() * 1.5),
            size: 1.5 + Math.random() * 2,
            life: 1,
            decay: 0.008 + Math.random() * 0.005,
            gravity: 0,
            trail: [],
            tailLen: 4 + Math.floor(Math.random() * 4),
            orbitAngle: angle,
            orbitRadius: r,
            orbitSpeed: 1.5 + Math.random() * 1.5,
            riseSpeed: 0.6 + Math.random() * 0.8
          });
        }
      }, 300);
      setTimeout(() => clearInterval(interval), duration - 1000);

      activeEffects.push({
        startTime: Date.now(),
        duration: duration,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: [],
        domLayer: null
      });
      ensureAnimating();
    }
  };

  // 动态模板注册表（从数据库加载，优先级高于 EFFECT_TEMPLATES）
  let _templateRegistry = {};
  // 记录已注入的 CSS 来源
  const _injectedCssSources = {};

  // --- 特效模板配置注册表 ---
  // ★ 小白只需在这里添加配置，就能创建一个新特效 ★
  //
  // 格式：
  //   'effectKey': {
  //     template: '模板名',     // 下面 EFFECT_TEMPLATES 中定义的模板
  //     type: 'online',        // 特效类型（online/enter_room/send_message）
  //     config: { ... }        // 传给模板的参数
  //   }
  //
  // 可用的模板（共8种）：
  //
  // 1. particle_burst（粒子爆发）- 中心爆炸喷射粒子
  //    particleCount: 粒子数（默认50） scale: 扩散规模（默认1）
  //    duration: 持续时间ms（默认3000）
  //    multiBurst: true 是否多波爆发  multiBurstCount: 波数
  //    showRings/showFlash/showPillar: 光环/闪光/光柱
  //    label: "文字"
  //
  // 2. meteor（流星雨）- 流星从天空划过
  //    meteorCount: 流星数量（默认40） speed: 速度倍率（默认1）
  //    duration: 持续时间ms（默认4000） continuous: 是否持续补充（默认true）
  //
  // 3. ring_dom（光环扩散）- 纯CSS光环，不用Canvas
  //    ringCount: 光环数量（默认3） maxSize: 最大尺寸px（默认200）
  //    showFlash: 是否闪光  showPillar: 是否光柱  duration: 持续时间ms
  //
  // 4. text_scrollin（文字飘入）
  //    text: 显示文字  fontSize: 字号  duration: 持续时间ms
  //
  // 5. firework（烟花）- 彩色烟花喷射+二次爆炸
  //    burstCount: 喷射方向数（默认5） duration: 持续时间ms（默认4000）
  //
  // 6. confetti（彩纸喷涌）- 底部向上喷发彩色粒子
  //    particleCount: 粒子数（默认60） duration: 持续时间ms（默认4000）
  //
  // 7. heart_rain（爱心雨）- 爱心从顶部飘落
  //    heartCount: 爱心数量（默认30） duration: 持续时间ms（默认5000）
  //
  // 8. spiral（螺旋上升）- 粒子螺旋上升旋转
  //    particleCount: 粒子数（默认50） radius: 旋转半径（默认150）
  //    duration: 持续时间ms（默认4000）
  //
  // 注意：模板配置现在存储在数据库中，应用启动时自动加载。
  // 如需在代码中临时添加配置，可使用 EffectsPlayer.registerTemplateConfig(effectKey, config)
  let _templateConfigs = {};

  // --- 根据模板配置播放特效 ---
  function playTemplateEffect(templateKey, effectKey, userInfo, targetEl) {
    const tplCfg = _templateConfigs[effectKey];
    if (!tplCfg) return false;

    const templateFn = _templateRegistry[tplCfg.template] || EFFECT_TEMPLATES[tplCfg.template];
    if (!templateFn) return false;

    // 粒子类模板需要 Canvas - detect whether template is a built-in canvas template
    // or a DB template (DB templates handle their own canvas via utils.initCanvasIfNeeded)
    if (tplCfg.template === 'particle_burst' || tplCfg.template === 'meteor' ||
        tplCfg.template === 'firework' || tplCfg.template === 'confetti' ||
        tplCfg.template === 'heart_rain' || tplCfg.template === 'spiral') {
      initCanvas();
    }

    // 颜色优先级：数据库中的 color → effectKey 前缀解析
    let color;
    if (tplCfg.color && COLOR_MAP[tplCfg.color]) {
      color = COLOR_MAP[tplCfg.color];
    } else {
      color = parseColor(effectKey);
    }
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    // Built-in templates use (cx, cy, color, config, userInfo) signature
    // Database templates use (effectKey, config, color, userInfo, targetEl) signature
    // Detect based on whether it's in registry or EFFECT_TEMPLATES
    if (_templateRegistry[tplCfg.template]) {
      try {
        templateFn(effectKey, tplCfg.config || {}, color, userInfo, targetEl);
      } catch(e) {
        console.warn('[EffectsPlayer] 模板执行出错:', e);
      }
    } else {
      try {
        templateFn(cx, cy, color, tplCfg.config || {}, userInfo);
      } catch(e) {
        console.warn('[EffectsPlayer] 模板执行出错:', e);
      }
    }

    // 显示头像+昵称（除了消息特效以外的类型）
    if (templateKey !== 'send_message' && userInfo) {
      showUserInfo(effectKey, userInfo, templateKey, tplCfg.config || {}, color);
    }
    return true;
  }

  // === 显示用户头像+昵称层 ===
  function showUserInfo(effectKey, userInfo, type, config, color) {
    const nickname = userInfo.nickname || '';
    if (!nickname) return;

    // 如果外部传入了 color 则直接用，否则解析
    if (!color) color = parseColor(effectKey);
    const rgb = color.rgb;
    const rgba = color.rgba;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    // 头像 URL
    let avatarUrl = '';
    if (userInfo.avatar) {
      if (window.getAvatarUrl) avatarUrl = window.getAvatarUrl(userInfo.avatar);
      else avatarUrl = '/sky/face/' + userInfo.avatar + '.bmp';
    }

    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + (type === 'online' ? '50%' : '40%') + ';transform:translate(-50%,-50%);z-index:99999;pointer-events:none;text-align:center;';

    // 头像
    const avatarWrap = document.createElement('div');
    const avatarSize = type === 'online' ? 80 : 56;
    avatarWrap.style.cssText = 'width:' + avatarSize + 'px;height:' + avatarSize + 'px;margin:0 auto 10px;border-radius:50%;overflow:hidden;border:3px solid rgb(' + rgb + ');box-shadow:0 0 30px ' + rgba + '0.9),0 0 60px ' + rgba + '0.5);opacity:0;transform:scale(0) rotate(-180deg);animation:epAvatarIn 0.8s cubic-bezier(0.34,1.56,0.64,1) 0.2s forwards;';

    if (avatarUrl) {
      avatarWrap.innerHTML = '<img src="' + avatarUrl + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
    } else {
      avatarWrap.innerHTML = '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:28px;background:' + rgba + '0.2);">✨</div>';
    }
    container.appendChild(avatarWrap);

    // 昵称
    const fontSize = type === 'online' ? 24 : 18;
    const nameEl = document.createElement('div');
    nameEl.textContent = nickname;
    nameEl.style.cssText = 'font-size:' + fontSize + 'px;font-weight:700;color:rgb(' + rgb + ');text-shadow:0 0 20px ' + rgba + '0.8),0 0 40px ' + rgba + '0.4);opacity:0;transform:translateY(10px);animation:epNameIn 0.6s ease-out 0.5s forwards;';
    container.appendChild(nameEl);

    // 上线特效加副标题
    if (type === 'online') {
      const subEl = document.createElement('div');
      subEl.textContent = '✦ 上线了 ✦';
      subEl.style.cssText = 'font-size:14px;color:' + rgba + '0.8);margin-top:4px;letter-spacing:6px;opacity:0;transform:translateY(8px);animation:epNameIn 0.5s ease-out 0.7s forwards;text-shadow:0 0 10px ' + rgba + '0.6);';
      container.appendChild(subEl);
    }

    document.body.appendChild(container);

    // 淡出清理
    const delay = (config.showUserDuration || (type === 'online' ? 3500 : 3000));
    setTimeout(() => {
      container.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
      container.style.opacity = '0';
      container.style.transform = 'translate(-50%,-50%) scale(1.1)';
    }, delay);
    setTimeout(() => { if (container.parentNode) container.parentNode.removeChild(container); }, delay + 700);
  }

  // === 公开 API ===

  // 播放进场特效（流光飘过）
  function playEnterEffect(effectKey, targetEl, userInfo) {
    if (isBlocked('enter_room')) return;

    // 检查是否是模板配置特效
    if (_templateConfigs[effectKey]) {
      playTemplateEffect('enter_room', effectKey, userInfo, targetEl);
      return;
    }

    injectCss();
    const color = parseColor(effectKey);
    const rgb = color.rgb;
    const rgba = color.rgba;

    const screenHeight = window.innerHeight;
    const centerY = screenHeight * 0.45;
    const contentWidth = 360;

    const trailContainer = document.createElement('div');
    trailContainer.style.cssText = 'position:fixed;top:' + centerY + 'px;right:-' + contentWidth + 'px;transform:translateY(-50%);pointer-events:none;z-index:99998;';

    for (let i = 0; i < 12; i++) {
      const trail = document.createElement('div');
      const delay = i * 0.08;
      const size = 40 + i * 8;
      const alpha = 1 - (i * 0.07);
      trail.style.cssText = 'position:absolute;top:50%;right:0;width:' + size + 'px;height:' + (12 + i * 1.5) + 'px;border-radius:50% 0 0 50%;background:linear-gradient(90deg,rgba(' + rgb + ',' + alpha + ') 0%,rgba(' + rgb + ',' + (alpha * 0.4) + ') 50%,rgba(' + rgb + ',0) 100%);filter:blur(' + (3 + i * 0.5) + 'px);transform:translateY(-50%);animation:epEnterTrail ' + (0.6 + i * 0.05) + 's ease-out ' + delay + 's infinite;';
      trailContainer.appendChild(trail);
    }

    for (let i = 0; i < 8; i++) {
      const sparkle = document.createElement('div');
      sparkle.style.cssText = 'position:absolute;top:' + (20 + Math.random() * 30) + 'px;right:0;width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,0.9);box-shadow:0 0 10px rgba(' + rgb + ',0.8),0 0 20px rgba(' + rgb + ',0.5);animation:epEnterTrailSparkle 1s ease-out ' + (i * 0.1) + 's infinite;';
      trailContainer.appendChild(sparkle);
    }

    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;top:' + centerY + 'px;right:-' + contentWidth + 'px;transform:translateY(-50%);pointer-events:none;z-index:99999;width:' + contentWidth + 'px;display:flex;align-items:center;gap:16px;';

    const glowBg = document.createElement('div');
    glowBg.style.cssText = 'position:absolute;inset:-10px;border-radius:24px;background:linear-gradient(90deg,rgba(' + rgb + ',0.05) 0%,rgba(' + rgb + ',0.1) 30%,rgba(' + rgb + ',0.3) 70%,rgba(' + rgb + ',0.1) 100%);filter:blur(15px);animation:epEnterGlow 3s ease-in-out infinite;';
    container.appendChild(glowBg);

    const avatarWrap = document.createElement('div');
    avatarWrap.style.cssText = 'position:relative;flex-shrink:0;';

    const avatar = document.createElement('div');
    avatar.style.cssText = 'width:56px;height:56px;border-radius:50%;border:3px solid rgba(' + rgb + ',0.8);box-shadow:0 0 20px rgba(' + rgb + ',0.6),0 0 40px rgba(' + rgb + ',0.3);background-size:cover;background-position:center;background-color:rgba(' + rgb + ',0.2);overflow:hidden;';

    let avatarUrl = '';
    if (userInfo && userInfo.avatar) {
      if (window.getAvatarUrl) {
        avatarUrl = window.getAvatarUrl(userInfo.avatar);
      } else {
        avatarUrl = '/sky/face/' + userInfo.avatar + '.bmp';
      }
    }
    if (avatarUrl) {
      // === 1. 全屏遮罩 ===
      avatar.style.backgroundImage = 'url(' + avatarUrl + ')';
    }

    const avatarGlow = document.createElement('div');
    avatarGlow.style.cssText = 'position:absolute;inset:-4px;border-radius:50%;border:2px solid rgba(255,255,255,0.6);animation:epEnterAvatarPulse 1.5s ease-in-out infinite;';
    avatarWrap.appendChild(avatarGlow);
    avatarWrap.appendChild(avatar);
    container.appendChild(avatarWrap);

    const textWrap = document.createElement('div');
    textWrap.style.cssText = 'flex:1;display:flex;flex-direction:column;gap:4px;';

    const title = document.createElement('div');
    title.textContent = '欢迎';
    title.style.cssText = 'font-size:14px;color:rgba(' + rgb + ',0.9);text-shadow:0 0 10px rgba(' + rgb + ',0.5);letter-spacing:4px;font-weight:600;';
    textWrap.appendChild(title);

    const nickname = document.createElement('div');
    const userName = (userInfo && userInfo.nickname) ? userInfo.nickname : '光之子';
    nickname.textContent = userName;
    nickname.style.cssText = 'font-size:22px;font-weight:700;background:linear-gradient(90deg,#fff,rgba(' + rgb + ',0.9),#fff);background-size:200% 100%;-webkit-background-clip:text;-webkit-text-fill-color:transparent;animation:epEnterShimmer 2s linear infinite;letter-spacing:2px;';
    textWrap.appendChild(nickname);

    const subtitle = document.createElement('div');
    subtitle.textContent = '大驾光临';
    subtitle.style.cssText = 'font-size:16px;color:rgba(' + rgb + ',0.8);text-shadow:0 0 8px rgba(' + rgb + ',0.4);letter-spacing:6px;font-weight:500;';
    textWrap.appendChild(subtitle);

    container.appendChild(textWrap);

    const streamLine = document.createElement('div');
    streamLine.style.cssText = 'position:absolute;top:50%;right:-20px;width:100px;height:2px;background:linear-gradient(90deg,rgba(' + rgb + ',0.6),rgba(' + rgb + ',0.8),transparent);transform:translateY(-50%);animation:epEnterStreamLineRight 0.5s ease-out infinite;';
    container.appendChild(streamLine);

    document.body.appendChild(trailContainer);
    document.body.appendChild(container);

    setTimeout(() => {
      container.style.transition = 'right 6.5s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
      container.style.right = (window.innerWidth + contentWidth + 50) + 'px';
      trailContainer.style.transition = 'right 6.5s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
      trailContainer.style.right = (window.innerWidth + contentWidth + 50) + 'px';
    }, 50);

    setTimeout(() => {
      // 依次独立移除两个节点：必须用各自自己的 parentNode，
      // 否则上一行移除 container 后 container.parentNode 为 null，
      // 会导致这里抛异常、trailContainer（流光尾巴）残留 DOM 永不消失。
      if (container && container.parentNode) container.parentNode.removeChild(container);
      if (trailContainer && trailContainer.parentNode) trailContainer.parentNode.removeChild(trailContainer);
    }, 7000);
  }

  // 播放上线特效（全屏华丽展示头像+昵称）
  function playOnlineEffect(effectKey, userInfo) {
    if (isBlocked('online')) return;

    // 检查是否是模板配置特效
    if (_templateConfigs[effectKey]) {
      playTemplateEffect('online', effectKey, userInfo, null);
      return;
    }
    initCanvas();
    injectCss();
    const color = parseColor(effectKey);

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const rgb = color.rgb;
    const rgba = color.rgba;

    // 构建头像URL
    let avatarUrl = '';
    if (userInfo && userInfo.avatar) {
      if (window.getAvatarUrl) {
        avatarUrl = window.getAvatarUrl(userInfo.avatar);
      } else {
        avatarUrl = '/sky/face/' + userInfo.avatar + '.bmp';
      }
    }
    const nickname = (userInfo && userInfo.nickname) ? userInfo.nickname : '';

    // === 1. 全屏遮罩 ===
    const mask = document.createElement('div');
    mask.style.cssText = 'position:fixed;inset:0;z-index:99997;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0.5) 0%,rgba(0,0,0,0.75) 100%);opacity:0;transition:opacity 0.4s ease;';
    document.body.appendChild(mask);
    requestAnimationFrame(() => { mask.style.opacity = '1'; });

    // === 2. 光柱（从天而降）===
    const pillar = document.createElement('div');
    pillar.style.cssText = 'position:fixed;top:-100%;left:' + cx + 'px;transform:translateX(-50%);width:200px;height:300%;background:linear-gradient(to bottom,transparent 0%,' + rgba + '0.05) 20%,' + rgba + '0.2) 42%,' + rgba + '0.35) 50%,' + rgba + '0.2) 58%,' + rgba + '0.05) 80%,transparent 100%);filter:blur(10px);z-index:99998;pointer-events:none;opacity:0;animation:epOnlinePillar 4s ease-out forwards;';
    document.body.appendChild(pillar);

    // 第二层光柱（更宽更模糊）
    const pillar2 = document.createElement('div');
    pillar2.style.cssText = 'position:fixed;top:-100%;left:' + cx + 'px;transform:translateX(-50%);width:400px;height:300%;background:linear-gradient(to bottom,transparent 0%,' + rgba + '0.03) 30%,' + rgba + '0.12) 50%,' + rgba + '0.03) 70%,transparent 100%);filter:blur(20px);z-index:99998;pointer-events:none;opacity:0;animation:epOnlinePillar 4.5s ease-out 0.2s forwards;';
    document.body.appendChild(pillar2);

    // === 3. 射线（从中心向外）===
    const rays = document.createElement('div');
    rays.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;width:1px;height:1px;z-index:99998;pointer-events:none;opacity:0;animation:epOnlineRays 3s ease-out 0.3s forwards;';
    for (let i = 0; i < 12; i++) {
      const ray = document.createElement('div');
      const angle = (i * 30);
      ray.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:300px;background:linear-gradient(to top,' + rgba + '0.6),transparent);transform-origin:bottom center;transform:translate(-50%,-100%) rotate(' + angle + 'deg);';
      rays.appendChild(ray);
    }
    document.body.appendChild(rays);

    // === 4. 5层光环扩散 ===
    const ringConfigs = [
      { size: 120, border: '3px solid ' + rgba + '0.9)', shadow: '0 0 40px ' + rgba + '0.6)', delay: 0, dur: '2s' },
      { size: 160, border: '2px solid rgba(255,255,255,0.7)', shadow: '0 0 25px ' + rgba + '0.4)', delay: '0.15s', dur: '2.2s' },
      { size: 200, border: '1px solid ' + rgba + '0.5)', shadow: '0 0 50px ' + rgba + '0.3)', delay: '0.08s', dur: '2.5s' },
      { size: 80, border: '4px solid ' + rgba + '1)', shadow: '0 0 30px ' + rgba + '0.8)', delay: '0.3s', dur: '1.8s' },
      { size: 260, border: '1px solid ' + rgba + '0.3)', shadow: '0 0 60px ' + rgba + '0.2)', delay: '0.2s', dur: '3s' }
    ];
    ringConfigs.forEach(rc => {
      const ring = document.createElement('div');
      ring.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;width:' + rc.size + 'px;height:' + rc.size + 'px;border-radius:50%;border:' + rc.border + ';box-shadow:' + rc.shadow + ';transform:translate(-50%,-50%) scale(0);opacity:0;z-index:99998;animation:epRingExpand ' + rc.dur + ' ease-out ' + rc.delay + ' forwards;';
      document.body.appendChild(ring);
      setTimeout(() => { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 3500);
    });

    // === 5. 中心闪光（两层）===
    const flash1 = document.createElement('div');
    flash1.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;width:200px;height:200px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,0.95) 0%,' + rgba + '0.5) 35%,transparent 70%);transform:translate(-50%,-50%) scale(0);z-index:99998;animation:epFlash 0.7s ease-out forwards;';
    document.body.appendChild(flash1);
    setTimeout(() => { if (flash1.parentNode) flash1.parentNode.removeChild(flash1); }, 800);

    const flash2 = document.createElement('div');
    flash2.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;width:300px;height:300px;border-radius:50%;background:radial-gradient(circle,' + rgba + '0.4) 0%,transparent 60%);transform:translate(-50%,-50%) scale(0);z-index:99998;animation:epFlash 1s ease-out 0.15s forwards;';
    document.body.appendChild(flash2);
    setTimeout(() => { if (flash2.parentNode) flash2.parentNode.removeChild(flash2); }, 1200);

    // === 6. 主展示层（头像+昵称）===
    const mainLayer = document.createElement('div');
    mainLayer.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;transform:translate(-50%,-50%);z-index:99999;pointer-events:none;text-align:center;';

    // 头像外层发光环
    const avatarGlow = document.createElement('div');
    avatarGlow.style.cssText = 'width:110px;height:110px;margin:0 auto 16px;position:relative;border-radius:50%;opacity:0;transform:scale(0) rotate(-180deg);animation:epAvatarIn 0.8s cubic-bezier(0.34,1.56,0.64,1) 0.2s forwards;';

    // 旋转发光环（外圈）
    const rotatingRing = document.createElement('div');
    rotatingRing.style.cssText = 'position:absolute;inset:-8px;border-radius:50%;border:2px dashed ' + rgba + '0.6);animation:epRotate 4s linear infinite;';
    avatarGlow.appendChild(rotatingRing);

    // 头像容器
    const avatarWrap = document.createElement('div');
    avatarWrap.style.cssText = 'position:absolute;inset:0;border-radius:50%;overflow:hidden;border:3px solid rgb(' + rgb + ');box-shadow:0 0 30px ' + rgba + '0.9),0 0 60px ' + rgba + '0.5),inset 0 0 20px ' + rgba + '0.2);';

    if (avatarUrl) {
      avatarWrap.innerHTML = '<img src="' + avatarUrl + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
    } else {
      avatarWrap.innerHTML = '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:40px;background:' + rgba + '0.2);">✨</div>';
    }
    avatarGlow.appendChild(avatarWrap);

    // 头像脉冲发光（第二层动画）
    const avatarPulse = document.createElement('div');
    avatarPulse.style.cssText = 'position:absolute;inset:-5px;border-radius:50%;border:2px solid ' + rgba + '0.5);animation:epPulse 1.5s ease-in-out 1s infinite;';
    avatarGlow.appendChild(avatarPulse);

    mainLayer.appendChild(avatarGlow);

    // 昵称（渐变文字+流光）
    if (nickname) {
      const nameEl = document.createElement('div');
      nameEl.textContent = nickname;
      nameEl.style.cssText = 'font-size:28px;font-weight:900;letter-spacing:3px;white-space:nowrap;opacity:0;transform:translateY(15px);animation:epNameIn 0.6s ease-out 0.5s forwards;background:linear-gradient(135deg,rgb(' + rgb + ') 0%,#ffffff 30%,rgb(' + rgb + ') 60%,#ffffff 100%);background-size:200% 200%;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;text-shadow:0 0 20px ' + rgba + '0.5);animation:epNameIn 0.6s ease-out 0.5s forwards,epNameShimmer 2s ease-in-out 1s infinite;';
      mainLayer.appendChild(nameEl);

      // 副标题
      const subEl = document.createElement('div');
      subEl.textContent = '✦ 上线了 ✦';
      subEl.style.cssText = 'font-size:14px;color:' + rgba + '0.8);margin-top:6px;letter-spacing:6px;opacity:0;transform:translateY(10px);animation:epNameIn 0.5s ease-out 0.7s forwards;text-shadow:0 0 10px ' + rgba + '0.6);';
      mainLayer.appendChild(subEl);
    }

    document.body.appendChild(mainLayer);

    // === 7. 底部光晕 ===
    const bottomGlow = document.createElement('div');
    bottomGlow.style.cssText = 'position:fixed;bottom:-80px;left:' + cx + 'px;transform:translateX(-50%);width:500px;height:150px;background:radial-gradient(ellipse at center,' + rgba + '0.3) 0%,transparent 70%);filter:blur(20px);z-index:99998;pointer-events:none;opacity:0;animation:epBottomGlow 3.5s ease-out 0.5s forwards;';
    document.body.appendChild(bottomGlow);

    // === 8. Canvas 粒子系统（大规模）===
    const particles = createBurst(cx, cy, color, 80, 1.8);
    const sparkles = createSparkles(cx, cy, color, 300, 30);

    const effect = {
      startTime: Date.now(),
      duration: 4500,
      color: color,
      cx: cx, cy: cy,
      particles: particles,
      sparkles: sparkles,
      domLayer: null
    };

    // 多波爆发
    setTimeout(() => { effect.particles.push(...createBurst(cx, cy, color, 60, 1.5)); }, 500);
    setTimeout(() => { effect.particles.push(...createBurst(cx, cy, color, 50, 1.2)); }, 1200);

    // 持续星光
    const sparkleInterval = setInterval(() => {
      effect.sparkles.push(...createSparkles(cx, cy, color, 300, 6));
    }, 300);
    setTimeout(() => clearInterval(sparkleInterval), 3000);

    activeEffects.push(effect);
    ensureAnimating();

    // === 9. 淡出清理 ===
    setTimeout(() => {
      mask.style.opacity = '0';
      mainLayer.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
      mainLayer.style.opacity = '0';
      mainLayer.style.transform = 'translate(-50%,-50%) scale(1.2)';
      pillar.style.opacity = '0';
      pillar2.style.opacity = '0';
      rays.style.opacity = '0';
      bottomGlow.style.opacity = '0';
    }, 3500);

    setTimeout(() => {
      [mask, pillar, pillar2, rays, bottomGlow, mainLayer].forEach(el => {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      });
    }, 4200);
  }

  // 播放消息特效（轻量 CSS 边框发光，不用 Canvas）
  function playMessageEffect(effectKey, targetEl) {
    if (isBlocked('send_message')) return;

    // 检查是否是模板配置特效
    if (_templateConfigs[effectKey]) {
      playTemplateEffect('send_message', effectKey, null, targetEl);
      return;
    }

    injectCss();
    const color = parseColor(effectKey);

    if (!targetEl) return;

    // 设置 CSS 变量并添加动画 class
    targetEl.style.setProperty('--ep-msg-color', 'rgb(' + color.rgb + ')');
    targetEl.style.setProperty('--ep-msg-glow', 'rgba(' + color.rgb + ',0.8)');

    // 移除旧动画（如果存在），并清除此前冻结动画的内联样式
    targetEl.classList.remove('ep-msg-active');
    targetEl.style.animation = '';
    void targetEl.offsetWidth; // 强制 reflow
    targetEl.classList.add('ep-msg-active');

    // 动画结束后移除 class；同时冻结 animation，
    // 防止移除 class 后 .chat-message 自带的 danmaku-float 进场动画被重新触发（表现为消息闪一下）
    setTimeout(() => {
      targetEl.classList.remove('ep-msg-active');
      targetEl.style.animation = 'none';
    }, 2000);
  }

  // 通过 userId 找到座位元素
  function findSeatByUserId(userId) {
    if (!userId) return null;
    return document.querySelector('.seat[data-user-id="' + userId + '"]');
  }

  // === 模板注册系统 ===
  // 注册单个模板函数
  function registerTemplateFn(templateName, fn) {
    if (typeof fn === 'function') {
      _templateRegistry[templateName] = fn;
      return true;
    }
    return false;
  }

  // 从数据库加载模板（批量）
  function loadTemplatesFromDB(templates) {
    if (!templates) return;
    Object.keys(templates).forEach(function(templateName) {
      const tpl = templates[templateName];
      if (tpl.js_code) {
        try {
          // 用 Function 构造函数安全创建函数
          const fn = new Function('effectKey', 'config', 'color', 'userInfo', 'targetEl', tpl.js_code);
          _templateRegistry[templateName] = fn;
        } catch(e) {
          console.warn('[EffectsPlayer] 模板注册失败:', templateName, e);
        }
      }
      // 注入 CSS
      if (tpl.css_code && !_injectedCssSources[templateName]) {
        const styleEl = document.createElement('style');
        styleEl.textContent = tpl.css_code;
        styleEl.setAttribute('data-template', templateName);
        document.head.appendChild(styleEl);
        _injectedCssSources[templateName] = true;
      }
    });
  }

  // ============================================================
  //  ★ 礼物特效系统 ★
  //  根据礼物数量播放不同等级的视觉特效
  //  预设数量: 1, 6, 66, 88, 99, 520, 999, 1314
  // ============================================================

  // 礼物特效配置表：每个预设数量对应不同的视觉效果（华丽升级版）
  const GIFT_EFFECT_CONFIGS = {
    1:   { name: '微光',    color: 'gold',   scale: 0.55, particleCount: 26,  sparkleCount: 8,  duration: 1500, rings: 2, label: '✨',          labelSize: 16, rays: false, wash: false, emojis: [],            shake: 0,  fireworks: 0,  hearts: false, coins: false, bigHeart: false, crown: false, rainbow: false },
    6:   { name: '顺心',    color: 'gold',   scale: 0.75, particleCount: 44,  sparkleCount: 14, duration: 1900, rings: 2, label: '✨ ×6',       labelSize: 18, rays: false, wash: false, emojis: ['✨'],       shake: 0,  fireworks: 0,  hearts: false, coins: false, bigHeart: false, crown: false, rainbow: false },
    66:  { name: '六六顺',  color: 'green',  scale: 1.05, particleCount: 72,  sparkleCount: 26, duration: 2700, rings: 3, label: '🍀 六六大顺',  labelSize: 22, rays: true,  wash: true,  emojis: ['🍀','✨','💚'], shake: 0,  fireworks: 4,  hearts: true,  coins: false, bigHeart: false, crown: false, rainbow: false },
    88:  { name: '发发',    color: 'gold',   scale: 1.25, particleCount: 92,  sparkleCount: 32, duration: 3100, rings: 3, label: '💰 恭喜发财',  labelSize: 24, rays: true,  wash: true,  emojis: ['💰','🪙','✨'], shake: 0,  fireworks: 5,  hearts: false, coins: true,  bigHeart: false, crown: false, rainbow: false },
    99:  { name: '久久',    color: 'pink',   scale: 1.4,  particleCount: 112, sparkleCount: 38, duration: 3300, rings: 4, label: '💕 长长久久',  labelSize: 26, rays: true,  wash: true,  emojis: ['💕','💖','🌸'], shake: 0,  fireworks: 6,  hearts: true,  coins: false, bigHeart: false, crown: false, rainbow: false },
    520: { name: '我爱你',  color: 'red',    scale: 1.65, particleCount: 150, sparkleCount: 52, duration: 3900, rings: 4, label: '❤️ 我爱你',   labelSize: 30, rays: true,  wash: true,  emojis: ['❤️','💕','🌹','✨'], shake: 6,  fireworks: 8,  hearts: true,  coins: false, bigHeart: true,  crown: false, rainbow: false },
    999: { name: '长长久久', color: 'gold',  scale: 1.95, particleCount: 190, sparkleCount: 62, duration: 4500, rings: 5, label: '👑 天长地久',  labelSize: 32, rays: true,  wash: true,  emojis: ['👑','💎','✨','🌟'], shake: 9,  fireworks: 10, hearts: false, coins: true,  bigHeart: false, crown: true,  rainbow: false },
    1314:{ name: '一生一世', color: 'purple',scale: 2.3,  particleCount: 240, sparkleCount: 84, duration: 5400, rings: 6, label: '💍 一生一世',  labelSize: 36, rays: true,  wash: true,  emojis: ['💍','💎','🌈','✨','💖'], shake: 13, fireworks: 14, hearts: false, coins: false, bigHeart: false, crown: false, rainbow: true }
  };

  // 彩虹色板（供烟花/粒子使用）
  const GIFT_RAINBOW = [
    { rgb: '255, 0, 0',    rgba: 'rgba(255, 0, 0,' },
    { rgb: '255, 127, 0',  rgba: 'rgba(255, 127, 0,' },
    { rgb: '255, 255, 0',  rgba: 'rgba(255, 255, 0,' },
    { rgb: '0, 255, 0',    rgba: 'rgba(0, 255, 0,' },
    { rgb: '0, 200, 255',  rgba: 'rgba(0, 200, 255,' },
    { rgb: '75, 0, 220',   rgba: 'rgba(75, 0, 220,' },
    { rgb: '255, 0, 200',  rgba: 'rgba(255, 0, 200,' }
  ];
  function pickRainbowColor() { return GIFT_RAINBOW[Math.floor(Math.random() * GIFT_RAINBOW.length)]; }

  // 获取最接近的预设配置（用于非精确匹配的数量）
  function getGiftEffectConfig(qty) {
    if (GIFT_EFFECT_CONFIGS[qty]) return GIFT_EFFECT_CONFIGS[qty];
    // 根据数量范围自动匹配最近的特效等级
    if (qty >= 1314) return { ...GIFT_EFFECT_CONFIGS[1314], label: '×' + qty };
    if (qty >= 999)  return { ...GIFT_EFFECT_CONFIGS[999], label: '×' + qty };
    if (qty >= 520)  return { ...GIFT_EFFECT_CONFIGS[520], label: '×' + qty };
    if (qty >= 99)   return { ...GIFT_EFFECT_CONFIGS[99], label: '×' + qty };
    if (qty >= 88)   return { ...GIFT_EFFECT_CONFIGS[88], label: '×' + qty };
    if (qty >= 66)   return { ...GIFT_EFFECT_CONFIGS[66], label: '×' + qty };
    if (qty >= 6)    return { ...GIFT_EFFECT_CONFIGS[6], label: '×' + qty };
    return { ...GIFT_EFFECT_CONFIGS[1], label: '×' + qty };
  }

  // 创建爱心粒子
  function createHeartParticles(cx, cy, color, count, scale) {
    scale = scale || 1;
    const particles = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = (1.5 + Math.random() * 4) * scale;
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: (2 + Math.random() * 3) * scale,
        life: 1,
        decay: 0.008 + Math.random() * 0.01,
        gravity: 0.03 + Math.random() * 0.02,
        heart: true,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 0.8 + Math.random() * 1.5,
        trail: [],
        tailLen: 4
      });
    }
    return particles;
  }

  // 创建金币粒子（圆形带旋转）
  function createCoinParticles(cx, cy, color, count, scale) {
    scale = scale || 1;
    const particles = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = (3 + Math.random() * 5) * scale;
      const r = 20 + Math.random() * 30;
      particles.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r * 0.6,
        vx: Math.cos(angle) * speed * 0.3,
        vy: -3 - Math.random() * 4,
        size: (3 + Math.random() * 4) * scale,
        life: 1,
        decay: 0.006 + Math.random() * 0.008,
        gravity: 0.04,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.15,
        coin: true,
        trail: [],
        tailLen: 3
      });
    }
    return particles;
  }

  // 创建彩虹粒子
  function createRainbowParticles(cx, cy, count, scale) {
    scale = scale || 1;
    const rainbowColors = [
      { rgb: '255, 0, 0',     rgba: 'rgba(255, 0, 0,' },
      { rgb: '255, 127, 0',   rgba: 'rgba(255, 127, 0,' },
      { rgb: '255, 255, 0',   rgba: 'rgba(255, 255, 0,' },
      { rgb: '0, 255, 0',     rgba: 'rgba(0, 255, 0,' },
      { rgb: '0, 0, 255',     rgba: 'rgba(0, 0, 255,' },
      { rgb: '75, 0, 130',    rgba: 'rgba(75, 0, 130,' },
      { rgb: '148, 0, 211',   rgba: 'rgba(148, 0, 211,' }
    ];
    const particles = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = (2 + Math.random() * 7) * scale;
      const rc = rainbowColors[i % rainbowColors.length];
      particles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: (2 + Math.random() * 3.5) * scale,
        life: 1,
        decay: 0.007 + Math.random() * 0.012,
        gravity: 0.05 + Math.random() * 0.03,
        trail: [],
        tailLen: 5,
        // 彩色属性覆盖
        _colorRgba: rc.rgba,
        _colorRgb: rc.rgb,
        _rainbow: true
      });
    }
    return particles;
  }

  // 播放礼物特效主函数（华丽升级版）
  function playGiftEffect(qty, options) {
    options = options || {};
    try {
      // ★ 礼物特效开关：偏好设置关闭后，任何人送礼都不播放（聊天消息仍正常显示）
      if (isBlocked('gift') && !options.force) return;

      initCanvas();
      injectCss();
      injectGiftCss();

      const config = getGiftEffectConfig(qty);
      const color = COLOR_MAP[config.color] || COLOR_MAP.gold;

      // 特效中心位置（屏幕中央偏上，更具冲击力）
      const cx = options.x || window.innerWidth * 0.5;
      const cy = options.y || window.innerHeight * 0.46;

      // === Canvas 粒子层 ===
      let particles = [];
      let sparkles = [];

      // 1) 底层：密集爆发（每个等级都有）
      particles = particles.concat(createBurst(cx, cy, color, config.particleCount, config.scale));
      sparkles = sparkles.concat(createSparkles(cx, cy, color, 280, config.sparkleCount));

      // 2) 类型专属粒子
      if (config.rainbow) {
        particles = particles.concat(createRainbowParticles(cx, cy, Math.floor(config.particleCount * 0.85), config.scale));
      }
      if (config.hearts) {
        particles = particles.concat(createHeartParticles(cx, cy, color, Math.floor(config.particleCount * 0.7), config.scale));
      }
      if (config.coins) {
        particles = particles.concat(createCoinParticles(cx, cy, color, Math.floor(config.particleCount * 0.7), config.scale));
      }
      if (config.bigHeart) {
        const bigs = createHeartParticles(cx, cy, color, 14, config.scale * 2.6);
        bigs.forEach(function(h) { h.size *= 2.2; h.decay *= 0.5; });
        particles = particles.concat(bigs);
        particles = particles.concat(createHeartParticles(cx, cy, color, Math.floor(config.particleCount * 0.5), config.scale));
      }

      // 3) 烟花火箭（升空后在空中二次爆炸）
      const fwCount = config.fireworks || 0;
      for (let i = 0; i < fwCount; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
        const speed = 6 + Math.random() * 5;
        const boomColor = config.rainbow ? pickRainbowColor() : (Math.random() < 0.4 ? pickRainbowColor() : color);
        particles.push({
          x: cx + (Math.random() - 0.5) * 80,
          y: cy + 20,
          vx: Math.cos(angle) * speed * 0.45,
          vy: Math.sin(angle) * speed - 5,
          size: 2.6 * config.scale,
          life: 1,
          decay: 0.006,
          gravity: 0.05,
          trail: [],
          tailLen: 6,
          boom: true,
          boomed: false,
          boomAt: 0.5 + Math.random() * 0.25,
          boomColor: boomColor,
          boomCount: 24 + Math.floor(Math.random() * 18),
          boomScale: 0.75 * config.scale
        });
      }

      // 注册到活跃特效
      const eff = {
        startTime: Date.now(),
        duration: config.duration,
        color: color,
        cx: cx, cy: cy,
        particles: particles,
        sparkles: sparkles,
        domElements: [],
        isGiftEffect: true
      };
      activeEffects.push(eff);
      ensureAnimating();

      // === DOM 层特效（光环 / 光芒 / 全屏光晕 / 漂浮 emoji / 文字 / 震动）===
      playGiftDomEffects(cx, cy, color, config, qty);

      // 屏幕震动（大额礼物）
      if (config.shake) doScreenShake(config.shake);

    } catch(e) {
      console.error('[EffectsPlayer] 礼物特效播放失败:', e);
    }
  }

  // 礼物 DOM 层特效（旋转光芒 / 全屏光晕 / 光球 / 飘字 / 皇冠 / 大爱心 / 连击 / emoji雨）
  function playGiftDomEffects(cx, cy, color, config, qty) {
    const layer = document.createElement('div');
    layer.className = 'gift-effect-layer';
    layer.style.cssText = 'position:fixed;left:' + cx + 'px;top:' + cy + 'px;transform:translate(-50%,-50%);pointer-events:none;z-index:99999;';
    const rgb = color.rgb;

    // 1) 旋转光芒（sunburst）—— 外层缩放淡入，内层旋转，避免 transform 冲突
    if (config.rays) {
      const raysWrap = document.createElement('div');
      raysWrap.style.cssText = 'position:absolute;left:50%;top:50%;width:680px;height:680px;transform:translate(-50%,-50%) scale(0);animation:giftRaysIn 0.7s ease-out forwards;opacity:0;';
      const rays = document.createElement('div');
      rays.style.cssText = 'width:100%;height:100%;border-radius:50%;background:repeating-conic-gradient(rgba(' + rgb + ',0.28) 0deg 7deg, transparent 7deg 17deg);-webkit-mask-image:radial-gradient(circle, #000 0%, transparent 68%);mask-image:radial-gradient(circle, #000 0%, transparent 68%);animation:giftRaysRotate 7s linear infinite;';
      raysWrap.appendChild(rays);
      layer.appendChild(raysWrap);
    }

    // 2) 同心光环（多层、错峰扩散）
    const ringCount = config.rings || 2;
    for (let i = 0; i < ringCount; i++) {
      const ringSize = 90 + i * 46;
      const ring = document.createElement('div');
      ring.className = 'gift-ring';
      ring.style.cssText = 'position:absolute;left:50%;top:50%;width:' + ringSize + 'px;height:' + ringSize + 'px;border-radius:50%;border:2px solid rgba(' + rgb + ',0.9);box-shadow:0 0 ' + (16 + i * 12) + 'px rgba(' + rgb + ',0.6), inset 0 0 18px rgba(' + rgb + ',0.25);transform:translate(-50%,-50%) scale(0);animation:giftRingExpand ' + (1.5 + i * 0.35) + 's cubic-bezier(0.16,1,0.3,1) ' + (i * 0.12) + 's forwards;';
      layer.appendChild(ring);
    }

    // 3) 全屏光晕（radial wash + 混合模式）
    if (config.wash) {
      const wash = document.createElement('div');
      wash.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle at ' + cx + 'px ' + cy + 'px, rgba(' + rgb + ',0.30) 0%, rgba(' + rgb + ',0.08) 35%, transparent 65%);animation:giftWashPulse 1.5s ease-out 2 forwards, giftWashFade 0.7s ease-in 1.5s forwards;pointer-events:none;mix-blend-mode:screen;';
      layer.appendChild(wash);
    }

    // 4) 中心光球（orb）
    const orb = document.createElement('div');
    orb.style.cssText = 'position:absolute;left:50%;top:50%;width:42px;height:42px;border-radius:50%;transform:translate(-50%,-50%) scale(0);background:radial-gradient(circle,#fff 0%,rgba(' + rgb + ',0.95) 38%,transparent 72%);box-shadow:0 0 50px rgba(' + rgb + ',0.95);animation:giftOrbPop 0.55s cubic-bezier(0.16,1,0.3,1) forwards, giftOrbPulse 2.2s ease-in-out 0.55s infinite;';
    layer.appendChild(orb);

    // 5) 飘字横幅（渐变发光 + 微光扫过）
    if (config.label) {
      const label = document.createElement('div');
      label.className = 'gift-label';
      label.textContent = config.label;
      const fs = config.labelSize || 18;
      label.style.cssText = 'position:absolute;left:50%;top:-64px;transform:translateX(-50%) scale(0);font-size:' + fs + 'px;font-weight:900;color:#fff;background:linear-gradient(90deg, transparent, rgba(' + rgb + ',0.28), transparent);padding:9px 30px;border-radius:30px;text-shadow:0 0 12px rgba(' + rgb + ',1),0 2px 6px rgba(0,0,0,0.6),0 0 40px rgba(' + rgb + ',0.7);white-space:nowrap;letter-spacing:4px;animation:giftLabelIn 0.6s cubic-bezier(0.16,1,0.3,1) 0.15s forwards, giftLabelShimmer 2.6s ease-in-out 0.8s infinite;z-index:20;';
      layer.appendChild(label);
    }

    // 6) 皇冠 (999)
    if (config.crown) {
      const crown = document.createElement('div');
      crown.className = 'gift-crown';
      crown.innerHTML = '👑';
      crown.style.cssText = 'position:absolute;left:50%;top:-100px;transform:translateX(-50%) scale(0) rotate(-15deg);font-size:56px;animation:giftCrownBounce 2.2s ease-out 0.2s forwards;filter:drop-shadow(0 0 18px rgba(255,215,0,0.9));z-index:21;';
      layer.appendChild(crown);
    }

    // 7) 大爱心 (520)
    if (config.bigHeart) {
      const bigHeart = document.createElement('div');
      bigHeart.className = 'gift-big-heart';
      bigHeart.innerHTML = '❤️';
      bigHeart.style.cssText = 'position:absolute;left:50%;top:-30px;transform:translateX(-50%) scale(0);font-size:74px;animation:giftBigHeartBeat 2.2s ease-out 0.3s forwards;filter:drop-shadow(0 0 22px rgba(239,68,68,0.95));z-index:21;';
      layer.appendChild(bigHeart);
    }

    // 8) 连击大数字（数量多时显示）
    if (qty >= 66) {
      const combo = document.createElement('div');
      combo.className = 'gift-combo';
      combo.innerHTML = '<span class="combo-num">' + qty + '</span><span class="combo-text">连击!</span>';
      combo.style.cssText = 'position:absolute;right:6px;top:50%;transform:translateY(-50%) scale(0);display:flex;flex-direction:column;align-items:center;gap:2px;animation:giftComboPop 0.6s cubic-bezier(0.16,1,0.3,1) 0.4s forwards, giftComboFloat 2.2s ease-in-out 1s infinite;z-index:25;';
      layer.appendChild(combo);
    }

    // 9) 漂浮 emoji 雨
    if (config.emojis && config.emojis.length) {
      const rainCount = Math.min(44, 16 + Math.floor(qty / 28));
      createEmojiRain(layer, config.emojis, rainCount);
    }

    document.body.appendChild(layer);

    // 自动清理 DOM
    setTimeout(function() {
      if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    }, config.duration + 800);
  }

  // 漂浮 emoji 雨
  function createEmojiRain(layer, emojis, count) {
    for (let i = 0; i < count; i++) {
      const e = document.createElement('div');
      e.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      const startX = (Math.random() - 0.5) * (window.innerWidth * 0.72);
      const size = 18 + Math.random() * 24;
      const dur = 2.4 + Math.random() * 2.2;
      const delay = Math.random() * 0.9;
      const drift = (Math.random() - 0.5) * 80;
      e.style.cssText = 'position:absolute;left:50%;top:-50px;font-size:' + size + 'px;transform:translateX(' + startX + 'px);opacity:0;animation:giftEmojiFall ' + dur + 's ease-in ' + (delay + 0.25) + 's forwards, giftEmojiSpin ' + (1.4 + Math.random() * 1.4) + 's linear infinite;filter:drop-shadow(0 0 6px rgba(255,255,255,0.45));z-index:6;--drift:' + drift + 'px;';
      e.style.setProperty('--ex', startX + 'px');
      layer.appendChild(e);
    }
  }

  // 屏幕震动
  function doScreenShake(intensity) {
    const el = document.querySelector('.page-container') || document.body;
    el.classList.remove('gift-shake');
    void el.offsetWidth; // 强制 reflow
    el.classList.add('gift-shake');
    el.style.setProperty('--gift-shake', String(intensity));
    setTimeout(function() { el.classList.remove('gift-shake'); }, 650);
  }

  // 注入礼物专用 CSS（只注入一次）
  let giftCssInjected = false;
  function injectGiftCss() {
    if (giftCssInjected) return;
    giftCssInjected = true;
    const style = document.createElement('style');
    style.setAttribute('data-gift-effects', '');
    style.textContent = `
      /* ---- 光环 ---- */
      @keyframes giftRingExpand {
        0%   { transform: translate(-50%,-50%) scale(0); opacity: 1; }
        60%  { opacity: 0.75; }
        100% { transform: translate(-50%,-50%) scale(6.5); opacity: 0; }
      }
      /* ---- 旋转光芒 ---- */
      @keyframes giftRaysIn {
        0%   { transform: translate(-50%,-50%) scale(0) rotate(0deg); opacity: 0; }
        100% { transform: translate(-50%,-50%) scale(1) rotate(0deg); opacity: 0.9; }
      }
      @keyframes giftRaysRotate {
        0%   { transform: translate(-50%,-50%) rotate(0deg); }
        100% { transform: translate(-50%,-50%) rotate(360deg); }
      }
      /* ---- 全屏光晕 ---- */
      @keyframes giftWashPulse {
        0%   { opacity: 0; transform: scale(0.6); }
        40%  { opacity: 1; transform: scale(1); }
        100% { opacity: 0.75; transform: scale(1.05); }
      }
      @keyframes giftWashFade {
        0%   { opacity: 0.75; }
        100% { opacity: 0; }
      }
      /* ---- 中心光球 ---- */
      @keyframes giftOrbPop {
        0%   { transform: translate(-50%,-50%) scale(0); opacity: 0; }
        60%  { transform: translate(-50%,-50%) scale(1.3); opacity: 1; }
        100% { transform: translate(-50%,-50%) scale(1); opacity: 1; }
      }
      @keyframes giftOrbPulse {
        0%, 100% { box-shadow: 0 0 40px rgba(255,255,255,0.6); }
        50%      { box-shadow: 0 0 70px rgba(255,255,255,0.95); }
      }
      /* ---- 飘字横幅 ---- */
      @keyframes giftLabelIn {
        0%   { transform: translateX(-50%) scale(0) translateY(10px); opacity: 0; }
        60%  { transform: translateX(-50%) scale(1.12) translateY(0); opacity: 1; }
        100% { transform: translateX(-50%) scale(1) translateY(0); opacity: 1; }
      }
      @keyframes giftLabelShimmer {
        0%, 100% { filter: brightness(1); }
        50%      { filter: brightness(1.5); }
      }
      /* ---- 皇冠 ---- */
      @keyframes giftCrownBounce {
        0%   { transform: translateX(-50%) scale(0) rotate(-18deg); opacity: 0; }
        40%  { transform: translateX(-50%) scale(1.45) rotate(6deg); opacity: 1; }
        60%  { transform: translateX(-50%) scale(1) rotate(-4deg); }
        80%  { transform: translateX(-50%) scale(1.06) rotate(2deg); opacity: 1; }
        100% { transform: translateX(-50%) scale(1) rotate(0deg); opacity: 0; }
      }
      /* ---- 大爱心 ---- */
      @keyframes giftBigHeartBeat {
        0%   { transform: translateX(-50%) scale(0); opacity: 0; }
        25%  { transform: translateX(-50%) scale(1.6); opacity: 1; }
        35%  { transform: translateX(-50%) scale(1.2); }
        50%  { transform: translateX(-50%) scale(1.7); }
        65%  { transform: translateX(-50%) scale(1.3); }
        80%  { transform: translateX(-50%) scale(1.5); opacity: 1; }
        100% { transform: translateX(-50%) scale(1.35) translateY(-34px); opacity: 0; }
      }
      /* ---- 连击大数字 ---- */
      @keyframes giftComboPop {
        0%   { transform: translateY(-50%) scale(0) rotate(-20deg); opacity: 0; }
        60%  { transform: translateY(-50%) scale(1.3) rotate(6deg); opacity: 1; }
        100% { transform: translateY(-50%) scale(1) rotate(0deg); opacity: 1; }
      }
      @keyframes giftComboFloat {
        0%, 100% { transform: translateY(-50%) scale(1); }
        50%      { transform: translateY(-50%) scale(1.08); }
      }
      /* ---- emoji 雨 ---- */
      @keyframes giftEmojiFall {
        0%   { transform: translateX(var(--ex, 0px)) translateY(-50px); opacity: 0; }
        12%  { opacity: 1; }
        100% { transform: translateX(calc(var(--ex, 0px) + var(--drift, 0px))) translateY(105vh); opacity: 0; }
      }
      @keyframes giftEmojiSpin {
        0%   { rotate: 0deg; }
        100% { rotate: 360deg; }
      }
      /* ---- 屏幕震动 ---- */
      @keyframes giftShake {
        0%, 100% { transform: translate(0, 0); }
        15% { transform: translate(calc(var(--gift-shake, 0) * -0.6px), calc(var(--gift-shake, 0) * 0.4px)); }
        30% { transform: translate(calc(var(--gift-shake, 0) * 0.7px), calc(var(--gift-shake, 0) * -0.5px)); }
        45% { transform: translate(calc(var(--gift-shake, 0) * -0.5px), calc(var(--gift-shake, 0) * 0.6px)); }
        60% { transform: translate(calc(var(--gift-shake, 0) * 0.5px), calc(var(--gift-shake, 0) * -0.3px)); }
        75% { transform: translate(calc(var(--gift-shake, 0) * -0.3px), calc(var(--gift-shake, 0) * 0.3px)); }
      }
      .gift-shake { animation: giftShake 0.55s ease-in-out; }
      /* ---- 连击文字 ---- */
      .combo-num {
        font-size: 26px;
        font-weight: 900;
        color: #fbbf24;
        text-shadow: 0 0 10px rgba(251,191,36,0.9), 0 0 22px rgba(251,191,36,0.5), 0 2px 4px rgba(0,0,0,0.6);
      }
      .combo-text {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 2px;
        color: #fff;
        text-shadow: 0 1px 3px rgba(0,0,0,0.6);
      }
    `;
    document.head.appendChild(style);
  }

  return {
    playEnterEffect: playEnterEffect,
    playOnlineEffect: playOnlineEffect,
    playMessageEffect: playMessageEffect,
    playGiftEffect: playGiftEffect,
    // 预览/测试：在控制台调用 EffectsPlayer.testGift(520) 即可查看对应特效
    testGift: function(qty) {
      qty = parseInt(qty) || 66;
      // force 穿透开关，保证控制台预览始终可见
      this.playGiftEffect(qty, { from: '测试用户', to: '主播', icon: '', force: true });
    },
    findSeatByUserId: findSeatByUserId,
    parseColor: parseColor,
    COLOR_MAP: COLOR_MAP,
    getSettings: getSettings,
    updateSettings: updateSettings,
    isBlocked: isBlocked,
    // 从数据库加载模板配置（全量替换）
    setTemplateConfigs: function(configs) {
      _templateConfigs = configs || {};
    },
    // 单个注册模板配置（用于测试/动态添加）
    registerTemplateConfig: function(effectKey, cfg) {
      _templateConfigs[effectKey] = cfg;
    },
    // 新增：模板注册系统
    loadTemplatesFromDB: loadTemplatesFromDB,
    registerTemplateFn: registerTemplateFn,

    // 新增：工具函数（供数据库中的模板代码调用）
    utils: {
      getWidth: function() { return window.innerWidth; },
      getHeight: function() { return window.innerHeight; },
      initCanvasIfNeeded: function() { initCanvas(); injectCss(); },
      createBurst: function(cx, cy, color, count, scale) { return createBurst(cx, cy, color, count, scale); },
      createSparkles: function(cx, cy, color, count, radius) { return createSparkles(cx, cy, color, count, radius); },
      startEffect: function(effectData) {
        var idx = activeEffects.length;
        activeEffects.push(effectData);
        ensureAnimating();
        return idx;
      },
      removeEffect: function(idx) {
        if (idx >= 0 && idx < activeEffects.length) activeEffects.splice(idx, 1);
      },
      coloredGlowFilter: function(ctx) { return coloredGlowFilter(ctx); },
      random: function(min, max) { return Math.random() * (max - min) + min; },
      randomInt: function(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; },
      now: function() { return Date.now(); }
    },

    // 后台管理预览用：临时注册模板并播放
    _testTemplate: function(effectKey, templateName, type, config) {
      var original = _templateConfigs[effectKey];
      // 从 effectKey 前缀解析颜色，确保预览时颜色正确
      var colorKey = effectKey.split('_')[0];
      var hasColor = COLOR_MAP[colorKey] ? colorKey : null;
      _templateConfigs[effectKey] = {
        template: templateName,
        type: type,
        config: config || {},
        color: hasColor
      };
      var userInfo = { nickname: '预览' };
      if (type === 'online') {
        playOnlineEffect(effectKey, userInfo);
      } else if (type === 'enter_room') {
        playEnterEffect(effectKey, null, userInfo);
      } else if (type === 'send_message') {
        playMessageEffect(effectKey, null);
      }
      // 预览完后不清理，让正式注册的配置也能生效
    }
  };
})();

window.EffectsPlayer = EffectsPlayer;
