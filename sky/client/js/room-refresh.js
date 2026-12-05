/* ============================================================
   房间「刷新房间」通用模块（与 room.html 的软刷新一致）
   提供两部分能力：
     1) SkyRoomRefresh.showDialog(onChoose)  — 三选一弹窗（取消 / 深度重连 / 快速刷新）
     2) SkyRoomRefresh.run(mode, works, opts) — 进度遮罩 + 流程编排 + 失败自动降级
   各房间页只需提供 works.quick / works.deep 两个回调（内含自己的重连逻辑）：
     works.quick(setStep)  快速刷新：不重连 WebSocket，其他用户无感知
     works.deep(setStep)   深度重连：重连 WebSocket，其他用户会看到短暂离开/加入
   setStep(text) 返回 Promise，await 可保证进度文案可见。
   页面需暴露 window.showSoftRefreshDialog()（本模块会把它绑到 Ctrl+Shift+R）。
   ============================================================ */
(function () {
  'use strict';
  if (window.SkyRoomRefresh) return;

  var STEP_MIN_MS = 120; // 每步最短展示时间，避免进度文案一闪而过

  function toast(msg, type) {
    try {
      if (window.SkyToast) {
        if (type === 'success' && SkyToast.success) { SkyToast.success(msg); return; }
        if (SkyToast.show) { SkyToast.show(msg, type || 'info'); return; }
      }
    } catch (e) { /* ignore */ }
    console.log('[刷新房间]', msg);
  }

  /* ---------- 进度遮罩 ---------- */
  function createOverlay() {
    var overlay = document.createElement('div');
    overlay.id = 'softRefreshOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,0.5);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:16px;';
    overlay.innerHTML =
      '<div style="width:48px;height:48px;border:3px solid rgba(0,229,255,0.2);border-top-color:#00e5ff;border-radius:50%;animation:srSpin 0.8s linear infinite;"></div>' +
      '<div style="color:rgba(255,255,255,0.85);font-size:15px;letter-spacing:0.5px;">正在刷新房间…</div>' +
      '<div id="srStep" style="color:rgba(255,255,255,0.5);font-size:12px;">准备中</div>';

    var styleAnim = document.createElement('style');
    styleAnim.textContent = '@keyframes srSpin{to{transform:rotate(360deg)}}';
    document.head.appendChild(styleAnim);
    document.body.appendChild(overlay);

    var stepEl = overlay.querySelector('#srStep');

    function setStep(text) {
      if (stepEl && text) stepEl.textContent = text;
      return new Promise(function (r) { setTimeout(r, STEP_MIN_MS); });
    }

    function close() {
      overlay.style.transition = 'opacity 0.3s ease';
      overlay.style.opacity = '0';
      setTimeout(function () {
        if (overlay.parentNode) overlay.remove();
        if (styleAnim.parentNode) styleAnim.remove();
      }, 300);
    }

    return { setStep: setStep, close: close };
  }

  /* ---------- 刷新方式选择弹窗 ---------- */
  function showDialog(onChoose) {
    var overlay = document.createElement('div');
    overlay.className = 'sky-dialog-overlay';

    var box = document.createElement('div');
    box.className = 'sky-dialog-box';
    box.innerHTML =
      '<div class="sky-dialog-title">🔄 刷新房间</div>' +
      '<div class="sky-dialog-msg" style="white-space:pre-line;">遇到功能异常？选择刷新方式：\n\n<strong style="color:#00e5ff;">快速刷新</strong>：重建语音连接并刷新界面，其他用户无感知（推荐）\n\n<strong style="color:#fbbf24;">深度重连</strong>：重新连接服务器，其他用户会看到你短暂离开后重新加入</div>' +
      '<div class="sky-dialog-btns" style="flex-wrap:wrap;">' +
        '<button class="sky-dialog-btn sky-dialog-btn-cancel" id="srCancel">取消</button>' +
        '<button class="sky-dialog-btn" id="srDeep" style="background:linear-gradient(135deg,rgba(251,191,36,0.8),rgba(245,158,11,0.8));color:#fff;">深度重连</button>' +
        '<button class="sky-dialog-btn sky-dialog-btn-ok" id="srQuick">快速刷新</button>' +
      '</div>';

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('show'); });

    var resolved = false;
    function close(mode) {
      if (resolved) return;
      resolved = true;
      overlay.classList.remove('show');
      setTimeout(function () { overlay.remove(); }, 200);
      if (mode && onChoose) onChoose(mode);
    }

    box.querySelector('#srQuick').onclick = function () { close('quick'); };
    box.querySelector('#srDeep').onclick = function () { close('deep'); };
    box.querySelector('#srCancel').onclick = function () { close(null); };
    // 弹窗仅通过按钮关闭，不再支持点击遮罩关闭

    var escHandler = function (e) {
      if (e.key === 'Escape') {
        document.removeEventListener('keydown', escHandler);
        close(null);
      }
    };
    document.addEventListener('keydown', escHandler);
  }

  /* ---------- 流程编排 ---------- */
  async function run(mode, works, opts) {
    opts = opts || {};
    if (window._isSoftRefreshing) {
      toast('正在刷新中，请稍候…', 'info');
      return false;
    }
    var fn = works && works[mode];
    if (typeof fn !== 'function') {
      toast('该房间暂不支持此刷新方式', 'warning');
      return false;
    }

    window._isSoftRefreshing = true;
    var ui = createOverlay();
    try {
      await fn(ui.setStep);
      ui.close();
      toast(opts.successMsg || '房间已刷新，功能已恢复', 'success');
      window._isSoftRefreshing = false;
      return true;
    } catch (err) {
      console.error('[刷新房间] 失败:', err);
      ui.close();
      window._isSoftRefreshing = false;
      if (mode === 'quick' && typeof works.deep === 'function') {
        // 快速刷新失败 → 自动降级为深度重连
        toast('刷新遇到问题，正在尝试深度重连…', 'warning');
        setTimeout(function () { run('deep', works, opts); }, 1500);
      } else {
        toast('刷新失败，请刷新页面重试', 'warning');
      }
      return false;
    }
  }

  window.SkyRoomRefresh = { showDialog: showDialog, run: run };

  // Ctrl+Shift+R → 打开刷新房间弹窗（各房间页暴露 window.showSoftRefreshDialog）
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey && e.shiftKey && (e.key === 'R' || e.key === 'r')) {
      if (typeof window.showSoftRefreshDialog !== 'function') return;
      e.preventDefault();
      e.stopPropagation();
      window.showSoftRefreshDialog();
    }
  });
})();
