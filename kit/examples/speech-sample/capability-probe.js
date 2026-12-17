/* Capability examples show an SDK reply. Device effects require separate verification. */
(function (root) {
  'use strict';

  var i18n = root.R4I18n;
  var t = i18n ? i18n.text : function (zh) { return zh; };

  function allows(info, method) {
    return Array.isArray(info.capabilities) && info.capabilities.some(function (entry) {
      return entry && entry.available === true && Array.isArray(entry.actions)
        && entry.actions.indexOf(method) !== -1;
    });
  }

  function replyStatus(method, result) {
    if (method !== 'tts.speak') return t('已收到 SDK 回执', 'SDK reply received');
    return result && result.completed === true
      ? t('SDK 报告播报完成 · 实际声音需现场确认', 'SDK reports completion. Check the sound on the robot.')
      : t('播报结果未知，请现场确认', 'Speech result unknown. Check on the robot.');
  }

  async function mount() {
    var status = document.getElementById('status');
    var result = document.getElementById('result');
    var hint = document.getElementById('key-hint');
    var text = document.getElementById('speech-text');
    if (text) text.lang = 'zh-CN';
    if (text) text.textContent = (root.ProbeActions['tts.speak'] || ['', {}])[1].text || '';
    var buttons = [];
    var actions = document.getElementById('actions');
    var page = R4AppShell.page();
    i18n.mount();
    page.listen(document, 'keydown', function (event) {
      var primary = buttons.find(function (item) { return !item.disabled; });
      if (event.key !== 'Enter' && i18n.handleKey(event.key === 'Escape' ? 'Back' : event.key, primary)) event.preventDefault();
    });
    var sdk;
    var info;
    try {
      sdk = await R4AppShell.connect({lifecycle: page, onKey: function (key) {
        var active = buttons.find(function (item) { return !item.disabled; });
        if (i18n.handleKey(key, active)) return true;
        if (key !== 'Enter') return false;
        if (active && !document.hidden && !page.isDisposed()) active.click();
        return true;
      }});
      info = await sdk.device.getCapabilities();
    } catch {
      R4AppShell.setStatus(status, t('未连接 Runtime，浏览器可查看示例入口。', 'Runtime disconnected. You can preview the example in the browser.'), 'unavailable');
      if (hint) hint.textContent = t('连接不可用 · 请检查设备连接', 'No connection. Check the robot connection.');
      return;
    }
    if (page.isDisposed()) return;
    void i18n.bindDevice(sdk, info);
    var prefix = info.runtimeMode === 'mock' ? 'Mock · ' : '';
    var busy = false;
    buttons = Object.keys(root.ProbeActions).map(function (method) {
      var action = root.ProbeActions[method];
      var button = document.createElement('button');
      button.type = 'button';
      i18n.set(button, action[0], 'Play sample');
      button.disabled = !allows(info, method);
      actions.appendChild(button);
      page.listen(button, 'click', async function () {
        if (busy || document.hidden || page.isDisposed()) return;
        busy = true;
        button.disabled = true;
        result.textContent = '';
        R4AppShell.setStatus(status, prefix + t('正在播报，请稍候…', 'Speaking…'), 'running');
        if (hint) hint.textContent = prefix + t('播报进行中 · 请等待，不要重复提交', 'Speech in progress. Wait for the result.');
        var opened = page.generation();
        var unknown = method === 'tts.speak';
        try {
          var reply = await sdk.invoke(method, action[1]);
          if (!page.isCurrent(opened)) return;
          unknown = method === 'tts.speak' && (!reply || reply.completed !== true);
          R4AppShell.setStatus(status, prefix + replyStatus(method, reply), unknown ? 'unknown' : 'ready');
          result.textContent = unknown ? t('请核对本次声音，暂不重播。', 'Check the sound from this request before replaying.') : t('请现场确认是否听清播报内容。', 'Check whether you can hear the speech on the robot.');
        } catch (error) {
          if (page.isCurrent(opened)) {
            R4AppShell.showError(status, error, unknown);
            var code = error && typeof error.code === 'string' ? error.code : 'INTERNAL';
            i18n.set(status, prefix + code + (unknown ? ' · 结果未知，请核对状态' : ''),
              prefix + code + (unknown ? ' · Result unknown. Check the robot state.' : ''));
          }
        } finally {
          busy = false;
          button.disabled = unknown;
          if (hint) hint.textContent = prefix + (unknown ? t('播报结果未知 · 已禁用重播，请先核对状态', 'Speech result unknown. Replaying is disabled. Check the robot state.') : t('OK / Enter 再播一次 · 请确认声音清晰', 'OK / Enter: Play again · Check whether the sound is clear'));
          if (!unknown && !document.hidden && !page.isDisposed()) button.focus();
        }
      });
      return button;
    });
    var first = buttons.find(function (button) { return !button.disabled; });
    R4AppShell.setStatus(status, prefix + (first ? t('请选择操作', 'Select an action') : t('当前设备未公告本示例所需的能力', 'The device does not report the required speech capability.')));
    if (hint) hint.textContent = prefix + (first ? t('OK / Enter 播报一次', 'OK / Enter: Play once') : t('播报能力不可用 · 当前不能播报', 'Speech capability unavailable'));
    if (first) first.focus();
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {allows: allows, replyStatus: replyStatus};
  } else {
    void mount();
  }
}(typeof window === 'undefined' ? globalThis : window));
