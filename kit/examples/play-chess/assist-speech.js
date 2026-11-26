// 对弈摆棋求助单次语音：能力校验、迟到响应失效、本域取消；不执行摆棋动作。
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessAssistSpeech = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create(options) {
    var generation = 0;
    var active = null;
    var uncertain = false;
    var pauseKey = '';
    var seenTexts = [];

    // stop 回执不证明已出声停止；原 speak 收尾前不启动其他播报。
    function stop() {
      generation += 1;
      var speech = active;
      if (!speech || !speech.started || speech.stopping) return;
      speech.stopping = true;
      Promise.resolve().then(function () {
        return options.sdk.invoke('tts.stop', {});
      }).catch(function () {});
    }

    // 每个暂停身份最多尝试一次；能力缺失和失败不影响页面，不排队重播。
    async function update(key, text, enabled) {
      if (!enabled || !key) { stop(); return; }
      if (key !== pauseKey) { pauseKey = key; seenTexts = []; }
      if (seenTexts.indexOf(text) >= 0) return;
      seenTexts.push(text);
      stop();
      if (options.mock || uncertain || active) return;
      var epoch = generation;
      var speech = {started: false, stopping: false};
      active = speech;
      try {
        if (options.waitReady) await options.waitReady();
        if (epoch !== generation || options.canSpeak && !options.canSpeak()) return;
        var result = await options.sdk.invoke('device.getCapabilities', {});
        var capabilities = result && result.capabilities;
        var supported = Array.isArray(capabilities) && ['tts.speak', 'tts.stop'].every(function (method) {
          return capabilities.some(function (item) {
            return item && item.available === true && Array.isArray(item.actions)
              && item.actions.indexOf(method) >= 0;
          });
        });
        if (!supported || epoch !== generation) return;
        speech.started = true;
        var played = await options.sdk.invoke('tts.speak', {text: text, language: 'zh-CN'});
        if (!played || (played.completed !== true && played.cancelled !== true)) uncertain = true;
      } catch (error) {
        if (speech.started && error && (error.code === 'TIMEOUT' || error.code === 'DISCONNECTED'))
          uncertain = true;
      } finally {
        if (active === speech) active = null;
      }
    }
    return {update: update, stop: stop, busy: function () { return !!active || uncertain; }};
  }
  return {create: create};
}));
