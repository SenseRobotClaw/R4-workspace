/* Capability examples show an SDK reply. Device effects require separate verification. */
(function (root) {
  'use strict';

  function allows(info, method) {
    return Array.isArray(info.capabilities) && info.capabilities.some(function (entry) {
      return entry && entry.available === true && Array.isArray(entry.actions)
        && entry.actions.indexOf(method) !== -1;
    });
  }

  function replyStatus(method, result) {
    if (method !== 'tts.speak') return '已收到 SDK 回执';
    return result && result.completed === true
      ? 'SDK 报告播报完成 · 实际声音需现场确认'
      : '播报结果未知，请现场确认';
  }

  async function mount() {
    var status = document.getElementById('status');
    var result = document.getElementById('result');
    var actions = document.getElementById('actions');
    var page = R4AppShell.page();
    var sdk;
    var info;
    try {
      sdk = await R4AppShell.connect();
      info = await sdk.device.getCapabilities();
    } catch {
      R4AppShell.setStatus(status, '未连接 Runtime，浏览器可查看示例入口。', 'unavailable');
      return;
    }
    if (page.isDisposed()) return;
    var prefix = info.runtimeMode === 'mock' ? 'Mock · ' : '';
    var busy = false;
    var buttons = Object.keys(root.ProbeActions).map(function (method) {
      var action = root.ProbeActions[method];
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = action[0];
      button.disabled = !allows(info, method);
      actions.appendChild(button);
      page.listen(button, 'click', async function () {
        if (busy || document.hidden || page.isDisposed()) return;
        busy = true;
        button.disabled = true;
        result.textContent = '';
        var opened = page.generation();
        var unknown = method === 'tts.speak';
        try {
          var reply = await sdk.invoke(method, action[1]);
          if (!page.isCurrent(opened)) return;
          unknown = method === 'tts.speak' && (!reply || reply.completed !== true);
          R4AppShell.setStatus(status, prefix + replyStatus(method, reply), unknown ? 'unknown' : 'ready');
          result.textContent = JSON.stringify(reply, null, 2);
        } catch (error) {
          if (page.isCurrent(opened)) {
            R4AppShell.showError(status, error, unknown);
            status.textContent = prefix + status.textContent;
          }
        } finally {
          busy = false;
          button.disabled = unknown;
        }
      });
      return button;
    });
    var first = buttons.find(function (button) { return !button.disabled; });
    R4AppShell.setStatus(status, prefix + (first ? '请选择操作' : '当前设备未公告本示例所需的能力'));
    if (first) first.focus();
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {allows: allows, replyStatus: replyStatus};
  } else {
    void mount();
  }
}(typeof window === 'undefined' ? globalThis : window));
