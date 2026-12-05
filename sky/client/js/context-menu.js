/* 全局右键菜单
 * 1) 屏蔽所有页面的浏览器系统右键菜单；
 * 2) 在需要「复制 / 剪切 / 粘贴 / 全选」的区域（输入框、可编辑区、选中文本处）弹出我们自己的菜单。
 * 页面自身已有的右键菜单（聊天消息、麦位、房间卡片等）优先显示，本脚本会自动让位。
 */
(function () {
  'use strict';

  if (window.__skyContextMenu) return;

  var MENU_ID = 'skyGlobalContextMenu';
  var menu = null;
  var ctx = { el: null, editable: false, selection: '' };

  var CSS =
    '#' + MENU_ID + '{position:fixed;z-index:2147483000;min-width:132px;padding:6px 0;' +
    'background:rgba(15,23,42,.96);border:1px solid rgba(0,229,255,.25);border-radius:12px;' +
    'box-shadow:0 8px 32px rgba(0,0,0,.5);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);' +
    'display:none;font-size:14px;color:rgba(255,255,255,.9);user-select:none;-webkit-user-select:none;}' +
    '#' + MENU_ID + ' .sky-ctx-item{padding:9px 16px;cursor:pointer;white-space:nowrap;transition:background .15s;}' +
    '#' + MENU_ID + ' .sky-ctx-item:hover{background:rgba(255,255,255,.08);}' +
    '#' + MENU_ID + ' .sky-ctx-item.is-disabled{opacity:.35;cursor:default;pointer-events:none;}' +
    '#' + MENU_ID + ' .sky-ctx-sep{height:1px;background:rgba(255,255,255,.08);margin:4px 0;}';

  function injectCss() {
    if (document.getElementById(MENU_ID + '-style')) return;
    var style = document.createElement('style');
    style.id = MENU_ID + '-style';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildMenu() {
    injectCss();
    menu = document.createElement('div');
    menu.id = MENU_ID;
    menu.setAttribute('role', 'menu');
    // 在菜单上按下鼠标时不夺走输入框焦点与选区，保证复制/粘贴可用
    menu.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
    menu.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    menu.addEventListener('click', onMenuItemClick);
    document.body.appendChild(menu);
    return menu;
  }

  function hideMenu() {
    if (menu) menu.style.display = 'none';
  }

  function isEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (tag === 'INPUT') {
      var type = (el.getAttribute('type') || 'text').toLowerCase();
      var ok = ['text', 'search', 'url', 'tel', 'email', 'password', 'number'].indexOf(type) !== -1;
      return ok && !el.disabled && !el.readOnly;
    }
    return false;
  }

  function findEditable(el) {
    while (el && el.nodeType === 1) {
      if (isEditable(el)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function currentSelection(el, editable) {
    if (editable && el && !el.isContentEditable && typeof el.selectionStart === 'number') {
      var s = el.selectionStart, e = el.selectionEnd;
      if (typeof e === 'number' && e > s) return el.value.slice(s, e);
    }
    try { return String(window.getSelection ? window.getSelection() : ''); } catch (err) { return ''; }
  }

  // 页面自身菜单是否已弹出（命中则本次不显示全局菜单）
  function otherMenuVisible() {
    var nodes = document.querySelectorAll(
      '[id*="ContextMenu"],[id*="context-menu"],[class*="context-menu"],[class*="ContextMenu"],[class*="ctx-menu"]'
    );
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n === menu || n.id === MENU_ID) continue;
      var cs = window.getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      if (n.offsetWidth > 0 || n.offsetHeight > 0) return true;
    }
    return false;
  }

  function item(act, label, disabled) {
    return '<div class="sky-ctx-item' + (disabled ? ' is-disabled' : '') +
      '" data-act="' + act + '">' + label + '</div>';
  }

  function showMenu(x, y, data) {
    if (!menu) buildMenu();
    ctx = data;

    var hasSel = !!data.selection;
    var html = '';
    if (data.editable) {
      html += item('cut', '剪切', !hasSel);
      html += item('copy', '复制', !hasSel);
      html += item('paste', '粘贴', false);
      html += '<div class="sky-ctx-sep"></div>';
      html += item('selectall', '全选', false);
    } else {
      html += item('copy', '复制', !hasSel);
      html += '<div class="sky-ctx-sep"></div>';
      html += item('selectall', '全选', false);
    }
    menu.innerHTML = html;
    menu.style.display = 'block';

    var mw = menu.offsetWidth || 140;
    var mh = menu.offsetHeight || 160;
    if (x + mw > window.innerWidth - 8) x = window.innerWidth - mw - 8;
    if (y + mh > window.innerHeight - 8) y = window.innerHeight - mh - 8;
    if (x < 8) x = 8;
    if (y < 8) y = 8;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
  }

  function execCopy() {
    try { return document.execCommand('copy'); } catch (err) { return false; }
  }

  function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
  }

  function deleteSelection(el) {
    if (!el) return;
    if (el.isContentEditable) { try { document.execCommand('delete'); } catch (err) {} return; }
    if (typeof el.selectionStart === 'number' && el.selectionEnd > el.selectionStart) {
      var s = el.selectionStart, e = el.selectionEnd;
      el.value = el.value.slice(0, s) + el.value.slice(e);
      try { el.setSelectionRange(s, s); } catch (err) {}
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function doCopy(el, editable) {
    var text = currentSelection(el, editable);
    if (!text) return;
    if (!execCopy()) writeClipboard(text);
  }

  function doCut(el, editable) {
    if (!editable || !el) return;
    var text = currentSelection(el, editable);
    var ok = false;
    try { ok = document.execCommand('cut'); } catch (err) { ok = false; }
    if (!ok && text) { writeClipboard(text); deleteSelection(el); }
  }

  function insertText(el, text) {
    if (!text || !el) return;
    if (el.isContentEditable) {
      el.focus();
      try { document.execCommand('insertText', false, text); } catch (err) {}
      return;
    }
    var s = el.selectionStart, e = el.selectionEnd;
    if (typeof s === 'number' && typeof e === 'number') {
      el.value = el.value.slice(0, s) + text + el.value.slice(e);
      var pos = s + text.length;
      try { el.setSelectionRange(pos, pos); } catch (err) {}
    } else {
      el.value += text;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function fallbackPaste(el) {
    if (el.focus) el.focus();
    var ok = false;
    try { ok = document.execCommand('paste'); } catch (err) { ok = false; }
    if (ok) return;
    if (window.SkyToast && window.SkyToast.info) window.SkyToast.info('请按 Ctrl+V 粘贴');
    else if (window.SkyToast && window.SkyToast.show) window.SkyToast.show('请按 Ctrl+V 粘贴', 'info');
  }

  function doPaste(el, editable) {
    if (!editable || !el) return;
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (text) {
        insertText(el, text);
      }).catch(function () { fallbackPaste(el); });
    } else {
      fallbackPaste(el);
    }
  }

  function doSelectAll(el, editable) {
    if (!el) return;
    if (editable) {
      if (el.isContentEditable) {
        el.focus();
        try { document.execCommand('selectAll'); } catch (err) {}
      } else if (typeof el.select === 'function') {
        el.focus();
        el.select();
      }
      return;
    }
    var box = (el.closest && (el.closest('.lobby-msg, li, p, article, section') || el)) || el;
    try {
      var range = document.createRange();
      range.selectNodeContents(box);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(range); }
    } catch (err) {}
  }

  function onMenuItemClick(e) {
    var node = e.target.closest ? e.target.closest('.sky-ctx-item') : null;
    if (!node || node.classList.contains('is-disabled')) return;
    var act = node.getAttribute('data-act');
    var el = ctx.el;
    var editable = ctx.editable;
    hideMenu();
    if (act === 'copy') doCopy(el, editable);
    else if (act === 'cut') doCut(el, editable);
    else if (act === 'paste') doPaste(el, editable);
    else if (act === 'selectall') doSelectAll(el, editable);
  }

  function onContextMenu(e) {
    // 1) 屏蔽所有页面的系统右键菜单
    e.preventDefault();

    var editableEl = findEditable(e.target);
    var selection = currentSelection(editableEl || e.target, !!editableEl);
    var x = e.clientX, y = e.clientY;
    var target = e.target;

    hideMenu();

    // 2) 让页面自身的菜单优先：等本轮事件派发结束后再判断是否弹出全局菜单
    window.setTimeout(function () {
      if (otherMenuVisible()) return;
      if (editableEl) {
        showMenu(x, y, { el: editableEl, editable: true, selection: selection });
      } else if (selection && selection.replace(/\s/g, '')) {
        showMenu(x, y, { el: target, editable: false, selection: selection });
      }
    }, 0);
  }

  function install() {
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('mousedown', function (e) {
      if (menu && menu.style.display === 'block' && !menu.contains(e.target)) hideMenu();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hideMenu();
    }, true);
    window.addEventListener('scroll', hideMenu, true);
    window.addEventListener('resize', hideMenu);
    window.addEventListener('blur', hideMenu);
    window.__skyContextMenu = { hide: hideMenu };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else {
    install();
  }
})();
