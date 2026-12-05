/**
 * room-layouts.js
 * Tab switching, panel collapse, and layout utilities for room1/room2/room3.
 * Loaded after all other room scripts. Does NOT modify existing JS — only
 * adds new behavior via event listeners and MutationObservers.
 */

(function () {
  'use strict';

  // ========== Tab Switching (Screen Share / MV Player) ==========

  function switchVideoTab(targetPaneId) {
    var tabs = document.querySelectorAll('.video-tab');
    var panes = document.querySelectorAll('.video-pane');
    tabs.forEach(function (tab) {
      var isActive = tab.getAttribute('data-target') === targetPaneId;
      tab.classList.toggle('active', isActive);
    });
    panes.forEach(function (pane) {
      pane.classList.toggle('active', pane.id === targetPaneId);
    });
  }

  function initTabSwitching() {
    var tabs = document.querySelectorAll('.video-tab');
    if (!tabs.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var target = tab.getAttribute('data-target');
        if (target) switchVideoTab(target);
      });
    });

    // Auto-switch tab when a video element becomes visible
    var videoIds = ['mainScreenVideo', 'mvVideoPlayer'];
    videoIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
          if (m.attributeName !== 'style') return;
          var display = el.style.display;
          if (display && display !== 'none') {
            var pane = el.closest('.video-pane');
            if (pane && !pane.classList.contains('active')) {
              switchVideoTab(pane.id);
            }
          }
        });
      });
      observer.observe(el, { attributes: true, attributeFilter: ['style'] });
    });
  }

  // ========== Panel Collapse / Expand (Floating Mode) ==========

  function initPanelCollapse() {
    var toggles = document.querySelectorAll('.float-panel-toggle');
    if (!toggles.length) return;

    toggles.forEach(function (toggle) {
      toggle.addEventListener('click', function () {
        var panel = toggle.closest('.float-panel');
        if (!panel) return;
        panel.classList.toggle('collapsed');
        var label = toggle.getAttribute('data-label') || '';
        toggle.textContent = panel.classList.contains('collapsed')
          ? (label + ' +')
          : (label + ' -');
      });
    });
  }

  // ========== Layout Switcher (for future use) ==========

  window.switchRoomLayout = function (layoutNum) {
    var layouts = { 1: 'room1.html', 2: 'room2.html', 3: 'room3.html' };
    var url = layouts[layoutNum];
    if (url) {
      try { localStorage.setItem('roomLayout', layoutNum); } catch (e) {}
      window.location.href = url;
    }
  };

  window.getCurrentRoomLayout = function () {
    var path = window.location.pathname;
    if (path.indexOf('room1') !== -1) return 1;
    if (path.indexOf('room2') !== -1) return 2;
    if (path.indexOf('room3') !== -1) return 3;
    return 0;
  };

  // ========== Init ==========

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initTabSwitching();
      initPanelCollapse();
    });
  } else {
    initTabSwitching();
    initPanelCollapse();
  }

})();
