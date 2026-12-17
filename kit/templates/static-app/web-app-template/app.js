(function () {
  'use strict';

  var i18n = window.R4I18n;
  var lastResult;
  var state = {
    sdk: null,
    capabilities: [],
    display: null,
    busy: false,
    selectedIndex: 0,
    browserMock: false
  };

  var elements = {
    connection: document.getElementById('connection'),
    connectionLabel: document.getElementById('connection-label'),
    capabilityCount: document.getElementById('capability-count'),
    capabilityNote: document.getElementById('capability-note'),
    displaySize: document.getElementById('display-size'),
    displayNote: document.getElementById('display-note'),
    lifecycleState: document.getElementById('lifecycle-state'),
    resultCard: document.getElementById('result-card'),
    resultText: document.getElementById('result-text'),
    buttons: Array.prototype.slice.call(document.querySelectorAll('[data-action]'))
  };

  function setConnection(kind, zh, en) {
    elements.connection.classList.remove('is-connecting', 'is-error');
    if (kind === 'connecting') elements.connection.classList.add('is-connecting');
    if (kind === 'error') elements.connection.classList.add('is-error');
    i18n.set(elements.connectionLabel, zh, en);
  }

  function setResult(message, isError) {
    elements.resultCard.classList.toggle('is-error', isError === true);
    lastResult = message;
    renderResult();
  }

  function renderResult() {
    if (lastResult) elements.resultText.textContent = typeof lastResult === 'function' ? lastResult() : lastResult;
  }

  function errorLabel(error) {
    var code = error && typeof error.code === 'string' ? error.code : 'INTERNAL';
    var messages = {
      PERMISSION_DENIED: i18n.text('权限不足，请核对 app.json 与设备策略', 'Permission denied. Check app.json and device policy.'),
      NOT_SUPPORTED: i18n.text('当前设备不支持此操作', 'This device does not support the action.'),
      UNAVAILABLE: i18n.text('设备服务或能力当前不可用', 'Device service or capability unavailable.'),
      BUSY: i18n.text('设备正忙，请稍后再试', 'Device busy. Try again later.'),
      INVALID_ARGUMENT: i18n.text('请求参数无效', 'Invalid request parameters.'),
      INVALID_RESPONSE: i18n.text('设备返回的数据格式无效', 'Invalid device response.'),
      TIMEOUT: i18n.text('等待设备响应超时，操作结果未知', 'Device response timed out. The result is unknown.'),
      INTERNAL: i18n.text('设备请求失败', 'Device request failed.')
    };
    return code + ' · ' + (messages[code] || messages.INTERNAL);
  }

  function requireObject(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      var error = new Error(label + ' 返回格式无效');
      error.code = 'INVALID_RESPONSE';
      throw error;
    }
    return value;
  }

  function parseCapabilities(value) {
    var result = requireObject(value, '能力目录');
    if (!Array.isArray(result.capabilities)) {
      var error = new Error('能力目录缺少 capabilities 数组');
      error.code = 'INVALID_RESPONSE';
      throw error;
    }
    return result.capabilities.filter(function (item) {
      return item && typeof item.name === 'string';
    });
  }

  function parseDisplay(value) {
    var result = requireObject(value, '显示信息');
    if (!Number.isInteger(result.logicalWidth) || !Number.isInteger(result.logicalHeight)) {
      var error = new Error('显示信息缺少逻辑分辨率');
      error.code = 'INVALID_RESPONSE';
      throw error;
    }
    return result;
  }

  function renderSummary() {
    var available = state.capabilities.filter(function (item) {
      return item.available === true;
    }).length;
    elements.capabilityCount.textContent = String(available);
    i18n.set(elements.capabilityNote, state.capabilities.length + ' 项可见，' + available + ' 项可用',
      state.capabilities.length + ' listed, ' + available + ' available');

    if (state.display) {
      elements.displaySize.textContent = state.display.logicalWidth + '×' + state.display.logicalHeight;
      elements.displayNote.textContent = state.display.orientation || 'landscape';
    }
  }

  function setBusy(busy) {
    state.busy = busy;
    elements.buttons.forEach(function (button) { button.disabled = busy; });
  }

  async function refreshDeviceInfo() {
    if (!state.sdk || state.busy) return;
    setBusy(true);
    setResult(function () { return i18n.text('正在串行读取能力目录与显示信息…', 'Reading capabilities and display info in order…'); }, false);
    try {
      var catalog = await state.sdk.device.getCapabilities();
      state.capabilities = parseCapabilities(catalog);
      if (!state.browserMock && !state.preferencesBound) {
        state.preferencesBound = true;
        void i18n.bindDevice(state.sdk, catalog);
      }
      state.display = parseDisplay(await state.sdk.display.getInfo());
      R4AppShell.setSafeArea(state.display, document.documentElement.style);
      renderSummary();
      setResult(function () { return state.browserMock
        ? i18n.text('浏览器 Mock 已刷新；真机结果必须在目标 Runtime 中验证。', 'Browser mock refreshed. Verify device results in the target Runtime.')
        : i18n.text('设备信息已刷新，SDK 请求按顺序完成。', 'Device info refreshed. SDK requests completed in order.'); }, false);
    } catch (error) {
      setResult(function () { return errorLabel(error); }, true);
    } finally {
      setBusy(false);
    }
  }

  function showCapabilities() {
    if (state.busy) return;
    if (!state.capabilities.length) {
      setResult(function () { return i18n.text('尚未获得能力目录，请先执行“刷新设备信息”。', 'Refresh device info to load the capability catalog.'); }, true);
      return;
    }
    var availableNames = state.capabilities.filter(function (item) {
      return item.available === true;
    }).slice(0, 4).map(function (item) {
      var actions = Array.isArray(item.actions) ? item.actions.length : 0;
      return item.name + '（' + actions + ' actions）';
    });
    setResult(function () {
      return i18n.text('当前可用：', 'Available: ') + (availableNames.length
        ? availableNames.join(i18n.text('、', ', ')) : i18n.text('无', 'None'))
        + (state.capabilities.length > 4 ? '…' : '');
    }, false);
  }

  async function showLauncher() {
    if (!state.sdk || state.busy) return;
    setBusy(true);
    try {
      var accepted = state.sdk.navigation
        && typeof state.sdk.navigation.showLauncher === 'function'
        && await state.sdk.navigation.showLauncher();
      if (!accepted) setResult(function () { return i18n.text('当前为独立运行或浏览器预览，Launcher 导航不可用。', 'Launcher navigation is unavailable in this session.'); }, false);
    } catch (error) {
      setResult(function () { return errorLabel(error); }, true);
    } finally {
      setBusy(false);
    }
  }

  function runAction(action) {
    if (action === 'refresh') return refreshDeviceInfo();
    if (action === 'capabilities') return showCapabilities();
    if (action === 'launcher') return showLauncher();
    if (action === 'language') document.getElementById('language').click();
  }

  function selectButton(index, focus) {
    if (!elements.buttons.length) return;
    state.selectedIndex = (index + elements.buttons.length) % elements.buttons.length;
    elements.buttons.forEach(function (button, buttonIndex) {
      var selected = buttonIndex === state.selectedIndex;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    });
  }

  function handleKey(key) {
    if (state.busy) return;
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      selectButton(state.selectedIndex - 1, true);
    } else if (key === 'ArrowRight' || key === 'ArrowDown') {
      selectButton(state.selectedIndex + 1, true);
    } else if (key === 'Enter') {
      runAction(elements.buttons[state.selectedIndex].getAttribute('data-action'));
    } else if (key === 'Back') {
      showLauncher();
    }
    // PlaceConfirm 是独立业务键；模板不把它映射为 Enter。
  }

  function createBrowserMock() {
    return DeviceSdk.createDeviceSdk({
      invoke: function (method) {
        if (method === 'device.getCapabilities') {
          return {
            capabilities: [
              {name: 'device.info', available: true, actions: ['device.getCapabilities']},
              {name: 'display.info', available: true, actions: ['display.getInfo']},
              {name: 'camera.photo', available: false, actions: ['camera.takePhoto']}
            ]
          };
        }
        if (method === 'display.getInfo') {
          return {logicalWidth: 1280, logicalHeight: 720, orientation: 'landscape'};
        }
        var error = new Error('Browser mock does not implement ' + method);
        error.code = 'NOT_SUPPORTED';
        throw error;
      }
    });
  }

  function onLifecycle(next) {
    if (typeof next !== 'string') return;
    elements.lifecycleState.textContent = next.toUpperCase();
    if (next === 'background' || next === 'shutdown') {
      setResult(function () {
        return i18n.text('页面已进入 ' + next + '；此处应停止轮询并释放业务会话。',
          'Page state is ' + next + '. Pause polling and release App sessions.');
      }, false);
    }
  }

  elements.buttons.forEach(function (button, index) {
    AppLifecycle.page().listen.bind(null, button)('focus', function () { selectButton(index, false); });
    if (button.id === 'language') return;
    AppLifecycle.page().listen.bind(null, button)('click', function () {
      selectButton(index, false);
      runAction(button.getAttribute('data-action'));
    });
  });

  AppLifecycle.page().listen.bind(null, window)('keydown', function (event) {
    var mapping = {
      ArrowLeft: 'ArrowLeft',
      ArrowRight: 'ArrowRight',
      ArrowUp: 'ArrowUp',
      ArrowDown: 'ArrowDown',
      Enter: 'Enter',
      Escape: 'Back',
      Backspace: 'Back'
    };
    var key = mapping[event.key];
    if (!key) return;
    event.preventDefault();
    if (!event.repeat) handleKey(key);
  });

  AppLifecycle.page().listen.bind(null, document)('visibilitychange', function () {
    onLifecycle(document.hidden ? 'background' : 'active');
  });

  i18n.mount({onChange: renderResult});
  R4AppShell.connect({onKey: handleKey, onState: onLifecycle}).then(function (sdk) {
    state.sdk = sdk;
    setConnection('ready', 'Runtime 已连接', 'Runtime connected');
    refreshDeviceInfo();
  }).catch(function (error) {
    var localPreview = !window.qt
      && (window.location.hostname === '127.0.0.1'
        || window.location.hostname === 'localhost'
        || window.location.hostname === '[::1]');
    if (localPreview) {
      state.browserMock = true;
      state.sdk = createBrowserMock();
      setConnection('connecting', '浏览器 Mock 模式', 'Browser mock mode');
      refreshDeviceInfo();
      return;
    }
    setConnection('error', 'Runtime 连接失败', 'Runtime connection failed');
    setResult(function () { return errorLabel(error); }, true);
  });

  selectButton(0, false);
}());
