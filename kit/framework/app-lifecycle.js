/*
 * 职责：无构建 Web App 的页面生命周期协调器。
 * 依赖：浏览器事件、普通计时器；不依赖 DeviceSdk，也不管理设备资源或取消原生调用。
 * 边界：页面仅用它登记本地事件/计时器与请求代次；硬件会话仍由 App 显式关闭，
 *       已发出的副作用请求仍须按 Service 回执或结果未知规则处理。
 */
(function (root) {
  'use strict';

  function create(options) {
    options = options || {};
    var target = options.target || root;
    var documentRef = options.document || (target && target.document);
    var timerHost = typeof globalThis !== 'undefined' ? globalThis : root;
    var setTimeoutFn = options.setTimeout || timerHost.setTimeout || root.setTimeout || setTimeout;
    var clearTimeoutFn = options.clearTimeout || timerHost.clearTimeout || root.clearTimeout || clearTimeout;
    var setIntervalFn = options.setInterval || timerHost.setInterval || root.setInterval || setInterval;
    var clearIntervalFn = options.clearInterval || timerHost.clearInterval || root.clearInterval || clearInterval;
    var generation = 0;
    var disposed = false;
    var foreground = !documentRef || !documentRef.hidden;
    var timeouts = [];
    var intervals = [];
    var frames = [];
    var removers = [];
    var transitionHandlers = [];
    var disposeHandlers = [];
    var terminalHandlers = [];

    function report(error) {
      if (typeof options.onError === 'function') {
        try { options.onError(error); } catch (_) {}
      } else if (root.console && typeof root.console.error === 'function') root.console.error(error);
    }

    function safely(callback) {
      try { return callback(); } catch (error) { report(error); return undefined; }
    }

    function removeValue(values, value) {
      var index = values.indexOf(value);
      if (index >= 0) values.splice(index, 1);
    }

    function track(cancel) {
      if (typeof cancel !== 'function') return function () {};
      if (disposed) { safely(cancel); return function () {}; }
      var active = true;
      var remove = function () {
        if (!active) return;
        active = false;
        safely(cancel);
        removeValue(removers, remove);
      };
      removers.push(remove);
      return remove;
    }

    function listen(node, event, handler, listenerOptions) {
      if (!node || typeof node.addEventListener !== 'function') return function () {};
      if (disposed) return function () {};
      // 核心 pagehide 先到达；业务退出回调必须在移除事件订阅前执行一次。
      if (node === target && event === 'pagehide') {
        terminalHandlers.push(handler);
        return function () { removeValue(terminalHandlers, handler); };
      }
      node.addEventListener(event, handler, listenerOptions);
      return track(function () {
        if (typeof node.removeEventListener === 'function')
          node.removeEventListener(event, handler, listenerOptions);
      });
    }

    function timeout(callback, delay) {
      if (disposed || typeof callback !== 'function') return 0;
      var args = Array.prototype.slice.call(arguments, 2);
      var completed = false;
      var invoke = function () {
        completed = true;
        removeValue(timeouts, id);
        if (disposed) return;
        safely(function () { return callback.apply(undefined, args); });
      };
      // 保留回调名称，便于调用链诊断，也兼容同步测试调度器。
      try { Object.defineProperty(invoke, 'name', {value: callback.name}); } catch (_) {}
      var id = setTimeoutFn(invoke, delay);
      if (!completed) timeouts.push(id);
      return id;
    }

    function clearTimeoutTracked(id) {
      clearTimeoutFn(id);
      removeValue(timeouts, id);
    }

    function interval(callback, delay) {
      if (disposed || typeof callback !== 'function') return 0;
      var args = Array.prototype.slice.call(arguments, 2);
      var id = setIntervalFn(function () {
        if (!disposed) safely(function () { return callback.apply(undefined, args); });
      }, delay);
      intervals.push(id);
      return id;
    }

    function clearIntervalTracked(id) {
      clearIntervalFn(id);
      removeValue(intervals, id);
    }

    function animationFrame(callback) {
      if (disposed) return 0;
      if (!target.requestAnimationFrame) return timeout(function () { callback(Date.now()); }, 16);
      var id = target.requestAnimationFrame(function (timestamp) {
        removeValue(frames, id);
        if (!disposed) safely(function () { callback(timestamp); });
      });
      frames.push(id);
      return id;
    }

    function cancelFrame(id) {
      if (target.cancelAnimationFrame) target.cancelAnimationFrame(id);
      else clearTimeoutTracked(id);
      removeValue(frames, id);
    }

    function nextGeneration() {
      generation += 1;
      return generation;
    }

    function transition(state) {
      if (disposed) return {foreground: foreground, changed: false, generation: generation};
      var nextForeground = foreground;
      if (state === 'foreground' || state === 'active') nextForeground = true;
      if (state === 'background' || state === 'inactive' || state === 'stopping'
          || state === 'stopped' || state === 'shutdown') nextForeground = false;
      var changed = nextForeground !== foreground;
      foreground = nextForeground;
      if (changed || state === 'stopping' || state === 'stopped' || state === 'shutdown')
        nextGeneration();
      transitionHandlers.slice().forEach(function (handler) {
        safely(function () { handler(state, {foreground: foreground, changed: changed, generation: generation}); });
      });
      if (state === 'shutdown' || state === 'stopped') dispose(state);
      return {foreground: foreground, changed: changed, generation: generation};
    }

    function dispose(reason, event) {
      if (disposed) return;
      disposed = true;
      nextGeneration();
      while (timeouts.length) clearTimeoutFn(timeouts.pop());
      while (intervals.length) clearIntervalFn(intervals.pop());
      while (frames.length) cancelFrame(frames.pop());
      terminalHandlers.splice(0).forEach(function (handler) {
        safely(function () { handler.call(target, event || {type: 'pagehide', target: target}); });
      });
      while (removers.length) removers.pop()();
      disposeHandlers.splice(0).forEach(function (handler) {
        safely(function () { handler(reason || 'pagehide'); });
      });
      transitionHandlers.length = 0;
    }

    var api = {
      listen: listen,
      track: track,
      subscribe: function (start) {
        if (disposed || typeof start !== 'function') return function () {};
        return track(safely(start));
      },
      timeout: timeout,
      clearTimeout: clearTimeoutTracked,
      interval: interval,
      animationFrame: animationFrame,
      cancelAnimationFrame: cancelFrame,
      clearInterval: clearIntervalTracked,
      nextGeneration: nextGeneration,
      generation: function () { return generation; },
      isCurrent: function (value) { return !disposed && value === generation; },
      isDisposed: function () { return disposed; },
      onTransition: function (handler) {
        if (!disposed && typeof handler === 'function') transitionHandlers.push(handler);
        return function () { removeValue(transitionHandlers, handler); };
      },
      onDispose: function (handler) {
        if (!disposed && typeof handler === 'function') disposeHandlers.push(handler);
        else if (disposed && typeof handler === 'function') safely(function () { handler('disposed'); });
        return function () { removeValue(disposeHandlers, handler); };
      },
      transition: transition,
      dispose: dispose
    };

    if (documentRef) listen(documentRef, 'visibilitychange', function () {
      transition(documentRef.hidden ? 'background' : 'foreground');
    });
    if (target && typeof target.addEventListener === 'function') {
      var hide = function (event) { dispose('pagehide', event); };
      target.addEventListener('pagehide', hide);
      track(function () {
        if (typeof target.removeEventListener === 'function') target.removeEventListener('pagehide', hide);
      });
    }
    return api;
  }

  // 在业务脚本运行前安装页面级适配：统一接收 SDK 前后台通知，并登记后续创建的
  // 本地计时器。它不拦截 RPC、不会取消已发送的设备调用，也不替换 App 的 onState。
  function install(options) {
    options = options || {};
    var target = options.target || root;
    if (!target) return null;
    if (target.__appLifecyclePage) return target.__appLifecyclePage;
    var lifecycle = create({target: target, document: options.document || target.document});
    var nativeSetTimeout = target.setTimeout;
    var nativeSetInterval = target.setInterval;
    var nativeClearTimeout = target.clearTimeout;
    var nativeClearInterval = target.clearInterval;

    if (typeof nativeSetTimeout === 'function' && typeof nativeClearTimeout === 'function') {
      target.setTimeout = function (callback, delay) {
        var args = [callback, delay].concat(Array.prototype.slice.call(arguments, 2));
        return lifecycle.timeout.apply(undefined, args);
      };
      target.clearTimeout = function (id) { lifecycle.clearTimeout(id); };
    }
    if (typeof nativeSetInterval === 'function' && typeof nativeClearInterval === 'function') {
      target.setInterval = function (callback, delay) {
        var args = [callback, delay].concat(Array.prototype.slice.call(arguments, 2));
        return lifecycle.interval.apply(undefined, args);
      };
      target.clearInterval = function (id) { lifecycle.clearInterval(id); };
    }

    var sdk = target.DeviceSdk;
    if (sdk && typeof sdk.connect === 'function' && !sdk.__appLifecycleWrapped) {
      var connect = sdk.connect;
      sdk.connect = function (connectOptions) {
        var originalOptions = connectOptions || {};
        var originalState = originalOptions.onState;
        var wrappedOptions = {};
        Object.keys(originalOptions).forEach(function (key) { wrappedOptions[key] = originalOptions[key]; });
        wrappedOptions.onState = function (state) {
          lifecycle.transition(state);
          if (typeof originalState === 'function') return originalState(state);
          return undefined;
        };
        return connect.call(this, wrappedOptions);
      };
      sdk.__appLifecycleWrapped = true;
    }
    target.__appLifecyclePage = lifecycle;
    return lifecycle;
  }

  root.AppLifecycle = {
    create: create,
    // 显式调用的页面任务域；不修改浏览器或 DeviceSdk 的全局方法。
    page: function () {
      if (!root.__appLifecyclePage) root.__appLifecyclePage = create();
      return root.__appLifecyclePage;
    },
    connect: function (options) {
      var settings = {};
      Object.keys(options || {}).forEach(function (key) { settings[key] = options[key]; });
      settings.lifecycle = settings.lifecycle || root.AppLifecycle.page();
      return root.AppLifecycle.createApp(settings).then(function (app) { return app.sdk; });
    },
    install: install,
    notify: function (state) {
      if (root.__appLifecyclePage) root.__appLifecyclePage.transition(state);
    },
    // 新 App 显式获取生命周期与任务域；旧 App 仍可使用 install() 兼容层。
    createApp: function (options) {
      options = options || {};
      if (!root.DeviceSdk || typeof root.DeviceSdk.connect !== 'function')
        return Promise.reject(new Error('DeviceSdk is unavailable'));
      var lifecycle = options.lifecycle || create();
      if (lifecycle.isDisposed()) return Promise.reject(new Error('App lifecycle is disposed'));
      var connectOptions = {};
      Object.keys(options).forEach(function (key) {
        if (key !== 'onLifecycle' && key !== 'lifecycle') connectOptions[key] = options[key];
      });
      var previous = connectOptions.onState;
      connectOptions.onState = function (state) {
        lifecycle.transition(state);
        if (typeof options.onLifecycle === 'function') options.onLifecycle(state, lifecycle);
        if (typeof previous === 'function') return previous(state);
        return undefined;
      };
      return Promise.resolve().then(function () {
        return root.DeviceSdk.connect(connectOptions);
      }).then(function (sdk) {
        if (lifecycle.isDisposed()) throw new Error('App lifecycle closed during connection');
        // 旧 SDK 没有方法目录时保留其公开对象；产品构建门禁保证新版分发目录完整。
        if (!sdk.contracts) return {sdk: sdk, lifecycle: lifecycle, tasks: lifecycle};
        var facade = {};
        Object.keys(sdk).forEach(function (key) { facade[key] = sdk[key]; });
        facade.invoke = function (method, params) {
          var contract = sdk.contracts[method] || {};
          var kind = contract.operation;
          if (lifecycle.isDisposed() && !contract.persistentData && kind !== 'release' && kind !== 'control') {
            var error = new Error('App lifecycle is closed');
            error.code = 'UNAVAILABLE';
            error.retryable = false;
            error.detail = {reason: 'APP_SCOPE_CLOSED', operationOutcome: 'not-started'};
            return Promise.reject(error);
          }
          return sdk.invoke(method, params);
        };
        Object.keys(sdk.contracts || {}).forEach(function (method) {
          var parts = method.split('.');
          var target = facade;
          parts.slice(0, -1).forEach(function (part) {
            var copy = {};
            Object.keys(target[part] || {}).forEach(function (key) { copy[key] = target[part][key]; });
            target[part] = copy;
            target = copy;
          });
          target[parts[parts.length - 1]] = function (params) { return facade.invoke(method, params || {}); };
        });
        return {sdk: facade, lifecycle: lifecycle, tasks: lifecycle};
      }).catch(function (error) {
        if (!options.lifecycle) lifecycle.dispose('connect-failed');
        throw error;
      });
    }
  };
  // 核心脚本默认无全局副作用。只有打包器明确标记的旧页面启用兼容包装。
  var script = root.document && root.document.currentScript;
  if (script && script.getAttribute('data-lifecycle') === 'legacy') install();
}(typeof window !== 'undefined' ? window : this));
