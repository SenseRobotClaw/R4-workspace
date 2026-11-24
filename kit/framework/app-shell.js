/* Optional page chrome. The App owns business state and all device operations. */
(function (root) {
  'use strict';

  function setSafeArea(display, style) {
    var area = display && display.safeArea;
    ['top', 'right', 'bottom', 'left'].forEach(function (edge) {
      var value = area && area[edge];
      style.setProperty('--safe-' + edge, (Number.isFinite(value) && value >= 0 ? value : 0) + 'px');
    });
  }

  function setStatus(element, message, state) {
    element.textContent = message;
    element.dataset.state = state || 'ready';
  }

  function showError(element, error, outcomeUnknown) {
    var code = error && typeof error.code === 'string' ? error.code : 'INTERNAL';
    setStatus(element, outcomeUnknown ? code + ' · 结果未知，请核对状态' : code,
      outcomeUnknown ? 'unknown' : 'error');
    if (root.console) root.console.warn('R4_APP_STATUS', outcomeUnknown ? 'unknown' : 'error');
  }

  root.R4AppShell = {
    connect: function (options) { return root.AppLifecycle.connect(options); },
    page: function () { return root.AppLifecycle.page(); },
    setSafeArea: setSafeArea,
    setStatus: setStatus,
    showError: showError
  };
}(typeof window === 'undefined' ? globalThis : window));
