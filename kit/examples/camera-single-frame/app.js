// Device Local uses the SDK. Explicit PC fixture mode exercises the same flow with synthetic input.
(function () {
  'use strict';

  var i18n = window.R4I18n;
  var t = i18n.text;
  var lifecycle = AppLifecycle.page();
  var fixture = new URLSearchParams(location.search).get('fixture');
  var pc = fixture === 'frame' || fixture === 'unavailable';
  var status = document.getElementById('status');
  var frame = document.getElementById('frame');
  var button = document.getElementById('read');
  var connection;
  var pending = false;
  var blocked = false;
  var generation = 0;

  function fixtureSdk() {
    var methods = {
      'camera.getStatus': 'camera.status',
      'camera.open': 'camera.open',
      'camera.startPreview': 'camera.previewStart',
      'camera.getPreviewFrame': 'camera.previewFrame',
      'camera.close': 'camera.close'
    };
    return {
      invoke: function (method) {
        var canvas;
        switch (method) {
          case 'device.getCapabilities':
            return {capabilities: Object.keys(methods).map(function (action) {
              return {name: methods[action], actions: [action], available: fixture === 'frame',
                options: {cameras: ['fixture'], transport: 'jpeg-poll', maxWaitMs: 500}};
            })};
          case 'camera.getStatus': return {sessionActive: false};
          case 'camera.open': return {sessionId: 'fixture', state: 'opened'};
          case 'camera.startPreview': return {state: 'previewing', previewing: true};
          case 'camera.getPreviewFrame':
            canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 180;
            var context = canvas.getContext('2d');
            context.fillStyle = '#10486c';
            context.fillRect(0, 0, 320, 180);
            context.fillStyle = '#fff';
            context.font = '21px sans-serif';
            context.fillText('PC FIXTURE · 320 × 180', 29, 95);
            return {resource: {uri: canvas.toDataURL('image/jpeg'), mimeType: 'image/jpeg',
              width: 320, height: 180}};
          case 'camera.close': return {state: 'closed'};
          default: throw new Error('Unexpected fixture call');
        }
      }
    };
  }

  function decode(resource) {
    var uri = new URL(resource.uri, location.href);
    if ((!pc && (!/^https?:$/.test(uri.protocol) || uri.origin !== location.origin ||
        uri.username || uri.password || /[\x00-\x20\x7f]/.test(resource.uri))) ||
        (pc && !/^data:image\/jpeg;base64,/.test(resource.uri))) {
      throw new Error(t('预览资源地址无效', 'Invalid preview URL'));
    }
    return new Promise(function (resolve, reject) {
      var image = new Image();
      var timer = window.setTimeout(function () { reject(new Error(t('图片解码超时', 'Image decode timed out'))); }, 3000);
      image.onload = function () {
        window.clearTimeout(timer);
        if (image.naturalWidth === resource.width && image.naturalHeight === resource.height) {
          resolve(uri.href);
        } else {
          reject(new Error(t('图像尺寸不符', 'Image dimensions do not match')));
        }
      };
      image.onerror = function () {
        window.clearTimeout(timer);
        reject(new Error(t('图片解码失败', 'Image decode failed')));
      };
      image.src = uri.href;
    });
  }

  function invalidate() {
    generation += 1;
    frame.hidden = true;
    frame.removeAttribute('src');
    if (!blocked) i18n.set(status, '已暂停，返回页面后可重新读取', 'Paused. Return to the App to read another frame.');
  }

  async function capture() {
    if (pending || blocked || document.hidden || lifecycle.isDisposed()) return;
    pending = true;
    button.disabled = true;
    frame.hidden = true;
    frame.removeAttribute('src');
    i18n.set(status, '正在读取…', 'Reading…');
    var request = generation;
    var active = function () {
      return request === generation && !document.hidden && !lifecycle.isDisposed();
    };
    try {
      if (!connection) connect();
      var sdk = await connection;
      if (!active()) return;
      var uri = await CameraSingleFrame.read(sdk, decode, active);
      if (!active()) return;
      frame.src = uri;
      frame.hidden = false;
      if (pc) i18n.set(status, 'PC 测试图已显示，会话已关闭', 'PC fixture displayed. Session closed.');
      else i18n.set(status, '预览帧已显示，会话已关闭', 'Frame displayed. Session closed.');
    } catch (failure) {
      var code = failure && failure.code;
      blocked = code === 'CLOSE_UNKNOWN' || code === 'OPEN_UNKNOWN';
      if (blocked) i18n.set(status, '会话状态未确认，请退出应用后检查相机占用', 'Camera session state is unknown. Exit the App and check camera use.');
      else if (active()) {
        var message = {
          UNAVAILABLE: ['相机预览能力不可用', 'Camera preview is unavailable'],
          BUSY: ['相机已被占用', 'Camera is in use'],
          TIMEOUT: ['本次未读到预览帧', 'No frame arrived']
        }[code] || ['读取失败，请检查连接或帧数据', 'Read failed. Check the connection or frame data.'];
        i18n.set(status, message[0], message[1]);
      }
    } finally {
      pending = false;
      button.disabled = blocked;
      if (active() && !blocked) button.focus();
    }
  }

  function connect() {
    connection = pc ? Promise.resolve(fixtureSdk()) : AppLifecycle.connect({
      lifecycle: lifecycle, onKey: onKey
    });
    if (!pc) void connection.then(i18n.bindDevice, function () {});
    connection.catch(function () {
      connection = null;
      if (!pending && !lifecycle.isDisposed()) i18n.set(status, '未连接 Runtime，请检查连接', 'Runtime disconnected. Check the connection.');
    });
  }

  function onKey(key) {
    if (i18n.handleKey(key, button)) return;
    if (key === 'Enter') capture();
  }

  i18n.mount();
  button.addEventListener('click', capture);
  lifecycle.listen(document, 'keydown', function (event) {
    if (event.key !== 'Enter' && i18n.handleKey(event.key === 'Escape' ? 'Back' : event.key, button)) event.preventDefault();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) invalidate();
  });
  lifecycle.onTransition(function (state) {
    if (state === 'background') invalidate();
  });
  lifecycle.onDispose(invalidate);
  if (pc) i18n.set(status, 'PC 测试模式', 'PC fixture mode');
  else i18n.set(status, '按 OK 或点击读取一帧', 'Press OK or select Read one frame.');
  button.focus();
  connect();
}());
