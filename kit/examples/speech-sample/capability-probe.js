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
    var hint = document.getElementById('key-hint');
    var text = document.getElementById('speech-text');
    if (text) text.textContent = (root.ProbeActions['tts.speak'] || ['', {}])[1].text || '';
    var buttons = [];
    var actions = document.getElementById('actions');
    var page = R4AppShell.page();
    var sdk;
    var info;
    try {
      sdk = await R4AppShell.connect({lifecycle: page, onKey: function (key) {
        if (key !== 'Enter') return false;
        var active = buttons.find(function (item) { return !item.disabled; });
        if (active && !document.hidden && !page.isDisposed()) active.click();
        return true;
      }});
      info = await sdk.device.getCapabilities();
    } catch {
      R4AppShell.setStatus(status, '未连接 Runtime，浏览器可查看示例入口。', 'unavailable');
      if (hint) hint.textContent = '连接不可用 · 请检查设备连接';
      return;
    }
    if (page.isDisposed()) return;
    var prefix = info.runtimeMode === 'mock' ? 'Mock · ' : '';
    var busy = false;
    buttons = Object.keys(root.ProbeActions).map(function (method) {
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
        R4AppShell.setStatus(status, prefix + '正在播报，请稍候…', 'running');
        if (hint) hint.textContent = prefix + '播报进行中 · 请等待，不要重复提交';
        var opened = page.generation();
        var unknown = method === 'tts.speak';
        try {
          var reply = await sdk.invoke(method, action[1]);
          if (!page.isCurrent(opened)) return;
          unknown = method === 'tts.speak' && (!reply || reply.completed !== true);
          R4AppShell.setStatus(status, prefix + replyStatus(method, reply), unknown ? 'unknown' : 'ready');
          result.textContent = unknown ? '请核对本次声音，暂不重播。' : '请现场确认是否听清播报内容。';
        } catch (error) {
          if (page.isCurrent(opened)) {
            R4AppShell.showError(status, error, unknown);
            status.textContent = prefix + status.textContent;
          }
        } finally {
          busy = false;
          button.disabled = unknown;
          if (hint) hint.textContent = prefix + (unknown ? '播报结果未知 · 已禁用重播，请先核对状态' : 'OK / Enter 再播一次 · 请确认声音清晰');
          if (!unknown && !document.hidden && !page.isDisposed()) button.focus();
        }
      });
      return button;
    });
    var first = buttons.find(function (button) { return !button.disabled; });
    R4AppShell.setStatus(status, prefix + (first ? '请选择操作' : '当前设备未公告本示例所需的能力'));
    if (hint) hint.textContent = prefix + (first ? 'OK / Enter 播报一次' : '播报能力不可用 · 当前不能播报');
    if (first) first.focus();
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {allows: allows, replyStatus: replyStatus};
  } else {
    void mount();
  }
}(typeof window === 'undefined' ? globalThis : window));
