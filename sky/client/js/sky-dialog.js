/**
 * Sky Dialog System
 * Replaces native alert/confirm/prompt with custom styled UI
 * Provides: SkyToast, SkyAlert, SkyConfirm, SkyPrompt
 */
(function() {
  'use strict';

  // === Inject CSS ===
  var css = `
  .sky-dialog-overlay {
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    z-index: 99999;
    display: flex; align-items: center; justify-content: center;
    opacity: 0; transition: opacity 0.2s ease;
  }
  .sky-dialog-overlay.show { opacity: 1; }
  .sky-dialog-box {
    background: rgba(30, 30, 50, 0.95);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 16px;
    padding: 24px 28px 20px;
    min-width: 340px; max-width: 480px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255,255,255,0.04);
    transform: scale(0.92) translateY(10px);
    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .sky-dialog-overlay.show .sky-dialog-box { transform: scale(1) translateY(0); }
  .sky-dialog-title {
    font-size: 15px; font-weight: 600; color: rgba(255,255,255,0.9);
    margin-bottom: 10px; display: flex; align-items: center; gap: 8px;
  }
  .sky-dialog-msg {
    font-size: 14px; color: rgba(255,255,255,0.75); line-height: 1.6;
    margin-bottom: 20px; word-break: break-word;
  }
  .sky-dialog-input {
    width: 100%; box-sizing: border-box;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.15);
    border-radius: 10px;
    padding: 10px 14px; font-size: 14px; color: #fff;
    outline: none; transition: border-color 0.2s;
    margin-bottom: 20px;
  }
  .sky-dialog-input:focus { border-color: rgba(0, 229, 255, 0.5); }
  .sky-dialog-btns { display: flex; justify-content: center; gap: 10px; }
  .sky-dialog-btn {
    padding: 8px 20px; border-radius: 10px; font-size: 13px;
    cursor: pointer; border: none; transition: all 0.2s;
    font-family: inherit;
  }
  .sky-dialog-btn-cancel {
    background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.6);
  }
  .sky-dialog-btn-cancel:hover { background: rgba(255,255,255,0.14); color: rgba(255,255,255,0.85); }
  .sky-dialog-btn-ok {
    background: linear-gradient(135deg, rgba(0,229,255,0.8), rgba(102,126,234,0.8));
    color: #fff;
  }
  .sky-dialog-btn-ok:hover { filter: brightness(1.15); box-shadow: 0 2px 12px rgba(0,229,255,0.3); }
  .sky-dialog-btn-ok.danger {
    background: linear-gradient(135deg, rgba(239,68,68,0.8), rgba(220,38,38,0.8));
  }

  /* Toast */
  .sky-toast-container {
    position: fixed; top: 60px; left: 50%; transform: translateX(-50%);
    z-index: 100000; display: flex; flex-direction: column; gap: 8px;
    pointer-events: none; align-items: center;
  }
  .sky-toast-item {
    padding: 10px 22px; border-radius: 12px; font-size: 14px;
    color: #fff; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
    animation: skyToastIn 0.3s ease, skyToastOut 0.3s ease 2.7s forwards;
    pointer-events: auto; max-width: 360px; text-align: center;
  }
  .sky-toast-item.info { background: rgba(30,30,50,0.9); border: 1px solid rgba(255,255,255,0.12); }
  .sky-toast-item.success { background: rgba(34,197,94,0.85); border: 1px solid rgba(34,197,94,0.4); }
  .sky-toast-item.error { background: rgba(220,38,38,0.85); border: 1px solid rgba(220,38,38,0.4); }
  .sky-toast-item.warning { background: rgba(245,158,11,0.85); border: 1px solid rgba(245,158,11,0.4); }
  @keyframes skyToastIn {
    from { opacity: 0; transform: translateY(-20px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes skyToastOut {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(-20px); }
  }
  `;
  var styleEl = document.createElement('style');
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  // === Toast ===
  var SkyToast = {
    show: function(message, type, duration) {
      type = type || 'info';
      var container = document.querySelector('.sky-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.className = 'sky-toast-container';
        document.body.appendChild(container);
      }
      var item = document.createElement('div');
      item.className = 'sky-toast-item ' + type;
      item.textContent = message;
      container.appendChild(item);
      var dur = duration || 3000;
      setTimeout(function() { item.remove(); }, dur);
    },
    info: function(msg) { this.show(msg, 'info'); },
    success: function(msg) { this.show(msg, 'success'); },
    error: function(msg) { this.show(msg, 'error'); },
    warning: function(msg) { this.show(msg, 'warning'); }
  };

  // === Core dialog function ===
  function createDialog(options) {
    return new Promise(function(resolve) {
      var overlay = document.createElement('div');
      overlay.className = 'sky-dialog-overlay';

      var box = document.createElement('div');
      box.className = 'sky-dialog-box';

      var titleHtml = options.title ? '<div class="sky-dialog-title">' + escapeHtml(options.title) + '</div>' : '';
      var msgHtml = options.message ? '<div class="sky-dialog-msg">' + (options.html ? options.message : escapeHtml(options.message)) + '</div>' : '';
      var inputHtml = options.input ? '<input class="sky-dialog-input" type="text" placeholder="' + escapeHtml(options.placeholder || '') + '" value="' + escapeHtml(options.defaultValue || '') + '" autocomplete="off">' : '';

      var btnsHtml = '<div class="sky-dialog-btns">';
      if (options.showCancel !== false) {
        btnsHtml += '<button class="sky-dialog-btn sky-dialog-btn-cancel">' + (options.cancelText || '取消') + '</button>';
      }
      btnsHtml += '<button class="sky-dialog-btn sky-dialog-btn-ok' + (options.danger ? ' danger' : '') + '">' + (options.okText || '确定') + '</button>';
      btnsHtml += '</div>';

      box.innerHTML = titleHtml + msgHtml + inputHtml + btnsHtml;
      overlay.appendChild(box);
      document.body.appendChild(overlay);

      // Animate in
      requestAnimationFrame(function() { overlay.classList.add('show'); });

      // Focus input
      var inputEl = box.querySelector('.sky-dialog-input');
      if (inputEl) {
        setTimeout(function() { inputEl.focus(); inputEl.select(); }, 100);
      }

      var resolved = false;
      function close(result) {
        if (resolved) return;
        resolved = true;
        overlay.classList.remove('show');
        setTimeout(function() { overlay.remove(); }, 200);
        resolve(result);
      }

      // Button events
      var okBtn = box.querySelector('.sky-dialog-btn-ok');
      var cancelBtn = box.querySelector('.sky-dialog-btn-cancel');

      okBtn.addEventListener('click', function() {
        if (inputEl) {
          close(inputEl.value);
        } else {
          close(true);
        }
      });

      if (cancelBtn) {
        cancelBtn.addEventListener('click', function() { close(options.input ? null : false); });
      }

      // Enter key for input
      if (inputEl) {
        inputEl.addEventListener('keydown', function(e) {
          if (e.key === 'Enter') {
            close(inputEl.value);
          } else if (e.key === 'Escape') {
            close(null);
          }
        });
      }

      // ESC to close
      document.addEventListener('keydown', function escHandler(e) {
        if (e.key === 'Escape') {
          document.removeEventListener('keydown', escHandler);
          close(options.input ? null : false);
        }
      });
    });
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // === SkyAlert ===
  var SkyAlert = {
    show: function(message, title) {
      return createDialog({
        title: title,
        message: message,
        showCancel: false,
        okText: '知道了'
      });
 }
  };

  // === SkyConfirm ===
  var SkyConfirm = {
    show: function(message, title, options) {
      options = options || {};
      return createDialog({
        title: title,
        message: message,
        okText: options.okText || '确定',
        cancelText: options.cancelText || '取消',
        danger: options.danger || false,
        html: options.html || false
      });
    }
  };

  // === SkyPrompt ===
  var SkyPrompt = {
    show: function(message, defaultValue, title) {
      return createDialog({
        title: title,
        message: message,
        input: true,
        defaultValue: defaultValue || '',
        placeholder: '',
        okText: '确定',
        cancelText: '取消'
      });
    }
  };

  // === Export ===
  window.SkyToast = SkyToast;
  window.SkyAlert = SkyAlert;
  window.SkyConfirm = SkyConfirm;
  window.SkyPrompt = SkyPrompt;
})();
