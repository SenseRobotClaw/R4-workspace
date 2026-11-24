/* 查询公开能力，用户按键后才发送一次回零请求。 */
(function () {
  'use strict';

  var home = document.getElementById('home');
  var status = document.getElementById('status');
  var sdk;
  var mode;

  function onKey(key) {
    if (key === 'Enter' && !home.disabled) {
      home.click();
      return true;
    }
    return false;
  }

  async function runHome() {
    home.disabled = true;
    var sent = false;
    try {
      var arm = await sdk.arm.getStatus();
      if (!arm || arm.connected !== true || arm.state !== 'idle') {
        status.textContent = '未执行回零：机械臂状态不可用。';
        return;
      }
      status.textContent = '正在回零';
      sent = true;
      var result = await sdk.arm.home();
      status.textContent = result && result.completed === true
        ? '回零完成 · ' + mode
        : '回零结果未知，请复核设备状态。';
    } catch (error) {
      status.textContent = (sent ? '回零结果待确认' : '未发送回零请求') + ' · ' + (error.code || error.message);
    }
  }

  async function connect() {
    sdk = await AppLifecycle.connect({onKey: onKey});
    var info = await sdk.device.getCapabilities();
    mode = info.runtimeMode || sdk.runtimeMode;
    if (mode !== 'sim' && mode !== 'embedded') {
      status.textContent = '该示例需要 MuJoCo 或设备本地连接。';
      return;
    }
    var capabilities = Array.isArray(info.capabilities) ? info.capabilities : [];
    var actions = capabilities.filter(function (item) {
      return item && item.available === true && Array.isArray(item.actions);
    }).reduce(function (all, item) { return all.concat(item.actions); }, []);
    if (actions.indexOf('arm.home') === -1 || actions.indexOf('arm.getStatus') === -1) {
      status.textContent = '当前连接未公告回零或机械臂状态能力。';
      return;
    }
    status.textContent = '已连接 ' + mode + '，可以执行一次回零。';
    home.disabled = false;
    home.focus();
  }

  home.onclick = runHome;
  connect().catch(function (error) { status.textContent = '连接不可用 · ' + error.message; });
}());
