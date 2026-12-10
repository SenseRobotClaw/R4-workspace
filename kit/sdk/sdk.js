// DeviceSdk 唯一源码：通用传输、导航、事件与错误信封；由 tools/sync-sdk.py 分发。
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(root);
    } else {
        root.DeviceSdk = factory(root);
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';
    const defaults = /* SDK_DEFAULTS */ {};
    const methodCatalog = /* SDK_METHOD_CATALOG */ {};

    function sdkError(code, message) {
        const error = new Error(message);
        error.code = code;
        error.retryable = false;
        return error;
    }


    // 接受 Runtime、JSON-RPC 与 Parent 转发的结构化错误信封。
    function remoteError(value) {
        const data = value.data && typeof value.data === 'object' ? value.data : {};
        const error = sdkError(typeof value.code === 'string' ? value.code : (data.sdkCode || 'INTERNAL'), value.message);
        error.retryable = value.retryable === true || data.retryable === true;
        const native = Number.isInteger(value.nativeCode) ? value.nativeCode : data.nativeCode;
        if (Number.isInteger(native)) error.nativeCode = native;
        const detail = value.detail || value.data;
        if (detail && typeof detail === 'object' && !Array.isArray(detail)) error.detail = detail;
        return error;
    }

    function createDeviceSdk(transport) {
        if (!transport || typeof transport.invoke !== 'function') {
            throw new TypeError('SDK transport must implement invoke');
        }
        function call(method, params) {
            return Promise.resolve().then(() => transport.invoke(method, params));
        }
        function showLauncher() {
            if (typeof transport.showLauncher !== 'function') return Promise.resolve(false);
            return Promise.resolve().then(() => transport.showLauncher());
        }
        const sdk = {
            invoke: (method, params = {}) => call(method, params),
            navigation: { showLauncher },
            contracts: methodCatalog.methods || {},
            errorReasons: Object.freeze(methodCatalog.errorReasons || [])
        };
        const names = Object.keys(methodCatalog.methods || {});
        ['device.getCapabilities', 'display.getInfo'].forEach(name => { if (!names.includes(name)) names.push(name); });
        names.forEach(name => {
            const parts = name.split('.');
            let group = sdk;
            parts.slice(0, -1).forEach(part => { group = group[part] || (group[part] = {}); });
            group[parts[parts.length - 1]] = (params = {}) => call(name, params);
        });
        return sdk;
    }

    function createWebChannelTransport(bridge) {
        let nextId = 1;
        const clientId = 'sdk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        const pending = new Map();
        bridge.response.connect((id, json) => {
            const task = pending.get(id);
            if (!task) return;
            pending.delete(id);
            clearTimeout(task.timer);
            try {
                const reply = JSON.parse(json);
                if (!reply || typeof reply !== 'object'
                    || Object.prototype.hasOwnProperty.call(reply, 'result')
                        === Object.prototype.hasOwnProperty.call(reply, 'error')) {
                    throw new Error('Invalid bridge response');
                }
                if (reply.error) {
                    const error = remoteError(reply.error);
                    error.retryable = reply.error.retryable === true;
                    if (Number.isInteger(reply.error.nativeCode)) {
                        error.nativeCode = reply.error.nativeCode;
                    }
                    task.reject(error);
                } else {
                    task.resolve(reply.result);
                }
            } catch (error) {
                task.reject(sdkError('INTERNAL', error.message));
            }
        });
        return {
            showLauncher() {
                return new Promise(resolve => {
                    if (typeof bridge.showLauncher !== 'function') {
                        resolve(false);
                        return;
                    }
                    let finished = false;
                    const timer = setTimeout(() => {
                        if (!finished) {
                            finished = true;
                            resolve(false);
                        }
                    }, 2000);
                    try {
                        bridge.showLauncher(accepted => {
                            if (finished) return;
                            finished = true;
                            clearTimeout(timer);
                            resolve(accepted === true);
                        });
                    } catch (_) {
                        clearTimeout(timer);
                        resolve(false);
                    }
                });
            },
            invoke(method, params) {
                return new Promise((resolve, reject) => {
                    if (!params || typeof params !== 'object' || Array.isArray(params)) {
                        reject(sdkError('INVALID_ARGUMENT', 'Parameters must be an object'));
                        return;
                    }
                    let json;
                    try {
                        json = JSON.stringify(params);
                    } catch (error) {
                        reject(sdkError('INVALID_ARGUMENT', error.message));
                        return;
                    }
                    const id = clientId + '-' + String(nextId++);
                    // 超时只结束等待，不代表机械臂已停止，也不自动重发。
                    const timer = setTimeout(() => {
                        pending.delete(id);
                        reject(sdkError('TIMEOUT', 'Bridge timeout; operation outcome is unknown'));
                    }, 90000);
                    pending.set(id, { resolve, reject, timer });
                    try {
                        bridge.request(id, method, json);
                    } catch (error) {
                        pending.delete(id);
                        clearTimeout(timer);
                        reject(sdkError('UNAVAILABLE', error.message));
                    }
                });
            }
        };
    }

    function createParentTransport(options) {
        let nextId = 1;
        const pending = new Map();
        const receive = event => {
            if (event.source !== root.parent || !event.data
                    || event.data.channel !== 'web-launch-sdk') return;
            const message = event.data;
            if (message.type === 'key' && options.onKey) {
                options.onKey(message.key);
                return;
            }
            if (message.type === 'state' && options.onState) {
                options.onState(message.state);
                return;
            }
            if (message.type !== 'response') return;
            const task = pending.get(message.id);
            if (!task) return;
            pending.delete(message.id);
            clearTimeout(task.timer);
            if (message.error) {
                const error = remoteError(message.error);
                error.retryable = message.error.retryable === true;
                if (Number.isInteger(message.error.nativeCode)) error.nativeCode = message.error.nativeCode;
                task.reject(error);
            } else {
                task.resolve(message.result);
            }
        };
        root.addEventListener('message', receive);
        root.addEventListener('unload', () => {
            root.removeEventListener('message', receive);
            pending.forEach(task => {
                clearTimeout(task.timer);
                task.reject(sdkError('UNAVAILABLE', 'Embedded App was closed'));
            });
            pending.clear();
        });
        root.parent.postMessage({channel: 'web-launch-sdk', type: 'ready'}, '*');
        return {
            runtimeMode: 'embedded',
            invoke(method, params) {
                return new Promise((resolve, reject) => {
                    if (!params || typeof params !== 'object' || Array.isArray(params)) {
                        reject(sdkError('INVALID_ARGUMENT', 'Parameters must be an object'));
                        return;
                    }
                    const id = String(nextId++);
                    const timer = setTimeout(() => {
                        pending.delete(id);
                        reject(sdkError('TIMEOUT', 'Parent bridge timeout; operation outcome is unknown'));
                    }, 90000);
                    pending.set(id, {resolve, reject, timer});
                    try {
                        root.parent.postMessage({
                            channel: 'web-launch-sdk', type: 'request', id, method, params
                        }, '*');
                    } catch (error) {
                        pending.delete(id);
                        clearTimeout(timer);
                        reject(sdkError('UNAVAILABLE', error.message));
                    }
                });
            }
        };
    }

    async function createHttpTransport() {
        let session;
        try {
            const response = await fetch('/session', { cache: 'no-store', credentials: 'omit' });
            if (!response.ok) throw new Error('PC runtime is unavailable');
            session = await response.json();
            if (!session || typeof session.token !== 'string' || session.token.length < 32
                || !['mock', 'remote'].includes(session.runtimeMode)) {
                throw new Error('Invalid PC runtime session');
            }
        } catch (error) {
            throw sdkError('UNAVAILABLE', error.message);
        }
        return {
            runtimeMode: session.runtimeMode,
            showLauncher() { return Promise.resolve(false); },
            async invoke(method, params) {
                if (!params || typeof params !== 'object' || Array.isArray(params)) {
                    throw sdkError('INVALID_ARGUMENT', 'Parameters must be an object');
                }
                let body;
                try {
                    body = JSON.stringify({ method, params });
                } catch (error) {
                    throw sdkError('INVALID_ARGUMENT', error.message);
                }
                const controller = new AbortController();
                // 只连接同源本地调试服务；超时不重发，也不宣称底层动作已停止。
                const timer = setTimeout(() => controller.abort(), 90000);
                try {
                    const response = await fetch('/rpc', {
                        method: 'POST', cache: 'no-store', credentials: 'omit',
                        headers: { 'Content-Type': 'application/json', 'X-SDK-Token': session.token },
                        body, signal: controller.signal
                    });
                    const reply = await response.json();
                    if (!reply || typeof reply !== 'object'
                        || Object.prototype.hasOwnProperty.call(reply, 'result')
                            === Object.prototype.hasOwnProperty.call(reply, 'error')) {
                        throw sdkError('INTERNAL', 'Invalid PC runtime response');
                    }
                    if (reply.error) {
                        const error = remoteError(reply.error);
                        if (Number.isInteger(reply.error.nativeCode)) error.nativeCode = reply.error.nativeCode;
                        throw error;
                    }
                    if (!response.ok) throw sdkError('UNAVAILABLE', 'PC runtime request failed');
                    return reply.result;
                } catch (error) {
                    if (error.code && typeof error.code === 'string') throw error;
                    throw sdkError(error.name === 'AbortError' ? 'TIMEOUT' : 'UNAVAILABLE',
                        'PC response lost; operation outcome may be unknown; no automatic retry');
                } finally {
                    clearTimeout(timer);
                }
            }
        };
    }


    async function connect(options) {
        options = Object.assign({}, defaults, options || {});
        if (options.onKey !== undefined && typeof options.onKey !== 'function') {
            throw sdkError('INVALID_ARGUMENT', 'onKey must be a function');
        }
        if (options.onState !== undefined && typeof options.onState !== 'function') {
            throw sdkError('INVALID_ARGUMENT', 'onState must be a function');
        }
        if (options.onEvent !== undefined && typeof options.onEvent !== 'function') {
            throw sdkError('INVALID_ARGUMENT', 'onEvent must be a function');
        }
        if (root.__WEB_LAUNCH_EMBEDDED__ === true || ((!root.qt || !root.qt.webChannelTransport)
                && root.parent && root.parent !== root)) {
            return createDeviceSdk(createParentTransport(options));
        }
        if (!root.qt || !root.qt.webChannelTransport) {
            return createDeviceSdk(await createHttpTransport());
        }
        // 每个页面只初始化一次；设备连接失败不回退成 PC 或 Mock。
        return new Promise((resolve, reject) => {
            let finished = false;
            const finish = (error, sdk) => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                if (error) reject(error); else resolve(sdk);
            };
            const timer = setTimeout(() => finish(sdkError('TIMEOUT', 'WebChannel initialization timed out')), 10000);
            const initialize = () => {
                if (finished) return;
                try {
                    if (typeof root.QWebChannel !== 'function') throw new Error('QWebChannel is unavailable');
                    new root.QWebChannel(root.qt.webChannelTransport, channel => {
                        if (finished) return;
                        try {
                            const bridge = channel.objects.sdkBridge;
                            const inputBridge = channel.objects.inputBridge || bridge;
                            if (!bridge || typeof bridge.webReady !== 'function') throw new Error('SDK bridge is unavailable');
                            const sdk = createDeviceSdk(createWebChannelTransport(bridge));
                            if (options.onKey) inputBridge.keyChanged.connect(options.onKey);
                            if (typeof inputBridge.useKeyHandler === 'function') inputBridge.useKeyHandler(!!options.onKey);
                            if (typeof inputBridge.useOrderlyHomeHandler === 'function')
                                inputBridge.useOrderlyHomeHandler(options.orderlyHome === true && !!options.onKey);
                            if (options.onState && bridge.lifecycleChanged) bridge.lifecycleChanged.connect(options.onState);
                            if (options.onEvent && bridge.eventReceived) {
                                bridge.eventReceived.connect((topic, json) => {
                                    try { options.onEvent(topic, JSON.parse(json)); } catch (_) {}
                                });
                            }
                            bridge.webReady();
                            finish(null, sdk);
                        } catch (error) {
                            finish(sdkError('UNAVAILABLE', error.message));
                        }
                    });
                } catch (error) {
                    finish(sdkError('UNAVAILABLE', error.message));
                }
            };
            if (typeof root.QWebChannel === 'function') {
                initialize();
            } else {
                try {
                    const script = root.document.createElement('script');
                    script.src = 'qrc:///qtwebchannel/qwebchannel.js';
                    script.onload = initialize;
                    script.onerror = () => finish(sdkError('UNAVAILABLE', 'Cannot load Qt WebChannel'));
                    root.document.head.appendChild(script);
                } catch (error) {
                    finish(sdkError('UNAVAILABLE', error.message));
                }
            }
        });
    }
    // 平台图片 URI 是不透明 Web 地址；只验证协议与来源，不推断文件路径或资源 ID。
    function isImageUri(uri, baseUri) {
        if (typeof uri !== 'string' || !uri || uri.length > 4096
                || /[\x00-\x20\\]/.test(uri) || uri.indexOf('//') === 0) return false;
        if (uri.charAt(0) === '/' && uri.charAt(1) !== '/') return uri.indexOf('#') < 0;
        const base = baseUri || (root.location && root.location.href);
        if (!base) return false;
        try {
            const origin = new URL(base);
            const target = new URL(uri, origin);
            return /^(https?:)$/.test(target.protocol) && target.origin === origin.origin
                && !target.username && !target.password && !target.hash;
        } catch (_) { return false; }
    }

    return { version: "2.2.0", isImageUri, createDeviceSdk, createWebChannelTransport, createParentTransport, createHttpTransport, connect };
}));
