/* 职责：串行编排能力检查、单帧/连续识别及同帧预览；生命周期失效时丢弃迟到结果。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gesture.js'));
  else { root.GestureApp = factory(root.Gestures); root.GestureApp.bootstrap(root); }
}(this, function (G) {
  'use strict';
  function create(options) {
    const t = options.translate || ((zh) => zh);
    const classifierName = options.classifierName || ((id) => G.classifierNames[id]);
    const view = options.view;
    const schedule = options.schedule || setTimeout;
    const cancel = options.cancel || clearTimeout;
    const clock = options.clock || Date.now;
    const state = {connected:false,ready:false,busy:false,active:true,continuous:false,visualization:false,inputPreview:false,previewMaxDimension:0,demo:false,camera:'face-front',face:false,board:false,releaseCamera:false,switching:false,classifier:'rps',classifiers:['rps'],classifierEcho:false,boardSource:'projected',sourceExplicit:false,imageSources:{'board-left':['projected'],'face-front':['raw']}};
    let sdk = null;
    let connection = null;
    let epoch = 0;
    let timer = null;
    let demoIndex = 0;
    let exitRequested = false;
    let pendingCamera = null;
    let pendingClassifier = null;
    let pendingSource = null;
    let resumeAfterSwitch = false;
    let initialMode = true;
    let releaseRequested = false;
    function render() { view.render(state); }
    function stop() { state.continuous = false; if (timer !== null) cancel(timer); timer = null; render(); }
    function fail(error, message) {
      stop(); state.ready = false;
      view.status((message || t('请求失败', 'Request failed')) + t('：', ': ') + (error.code ? error.code + ' · ' : '') + error.message + (sdk ? t('。请检查设备后按开始重新检查能力。', '. Check the device, then select Start to check capabilities.') : t('。请重新打开页面连接设备。', '. Reopen the App to connect.')), true);
    }
    async function refresh() {
      if (!sdk || state.busy || !state.active) return;
      stop(); state.busy = true; state.ready = false; state.demo = false;
      const current = ++epoch;
      view.clear(); view.status(t('正在检查设备能力…', 'Checking device capabilities…')); render();
      try {
        const catalog = await sdk.device.getCapabilities();
        if (options.bindLanguage) void options.bindLanguage(sdk, catalog);
        if (current !== epoch || !state.active) return;
        const caps = G.capabilities(catalog);
        state.ready = true; state.visualization = caps.visualization;
        if (options.rawPreview && !caps.inputPreview) throw new Error(t('设备未提供同帧无标注预览，请升级视觉插件', 'Same-frame preview without annotations is unavailable. Update the vision plugin.'));
        state.inputPreview = !!options.rawPreview && caps.inputPreview; state.previewMaxDimension = caps.scaledPreview ? 720 : 0;
        state.face = caps.face; state.board = caps.board; state.releaseCamera = caps.releaseCamera;
        state.classifiers = caps.classifiers; state.classifierEcho = caps.classifierEcho;
        state.imageSources = caps.imageSources; state.sourceExplicit = caps.sourceExplicit;
        if (initialMode) {
          if (state.classifiers.includes('17')) state.classifier = '17';
          initialMode = false;
        }
        if (!state.classifiers.includes(state.classifier)) {
          throw new Error(t('设备不再支持已选分类器，请选择可用分类器', 'The selected classifier is unavailable. Select an available classifier.'));
        }
        if (!state.face) state.camera = 'board-left';
        else if (!state.board) state.camera = 'face-front';
        view.status(caps.visualization ? t('设备就绪 · 标注图来自同一次 SDK 识别', 'Ready · Preview and results share the same SDK observation.') : t('设备就绪 · 当前设备未提供图像预览', 'Ready · Device preview unavailable.'));
      } catch (error) { if (current === epoch) fail(error, t('能力检查失败', 'Capability check failed')); }
      finally { state.busy = false; render(); if (exitRequested) await back(); }
    }
    // 一页只连接一次；连接失败不会自行回退到模拟设备。
    function connect(callbacks) {
      if (connection) return connection;
      connection = Promise.resolve().then(() => options.connect(callbacks || {})).then(async value => {
        sdk = value; state.connected = true; await refresh();
      }).catch(error => { fail(error, t('设备连接失败', 'Device connection failed')); render(); });
      return connection;
    }
    async function preview(result, current, raw) {
      if (!result.previewAvailable) throw new Error(t('设备未返回请求的同帧标注快照', 'The device did not return the same-frame annotated snapshot.'));
      const params = {observationId:result.observationId};
      if (raw) params.mode = 'input-jpeg';
      if (state.previewMaxDimension) params.maxDimension = state.previewMaxDimension;
      const value = await sdk.invoke('vision.getObservationPreview', params);
      if (current !== epoch || !state.active) return;
      await view.image(G.resource(value, result, state.previewMaxDimension), result);
    }
    // 请求完成（含图片解码）后才安排下一帧；失败停止，禁止自动重试。
    async function recognize(includeVisualization) {
      if (!state.ready || state.busy || !state.active) return;
      state.busy = true; state.demo = false;
      const current = ++epoch;
      const start = clock();
      const classifier = state.classifier;
      const include = !!includeVisualization && state.visualization;
      const progress = (state.camera === 'face-front' ? 'Face' : t('棋盘', 'Board')) + ' · ' + classifierName(classifier) + t(' · 识别中', ' · Recognizing');
      view.status(progress); render();
      try {
        const params = {camera:state.camera};
        if (state.sourceExplicit) params.imageSource = state.camera === 'board-left' ? state.boardSource : 'raw';
        if (state.imageSources[state.camera].indexOf(state.camera === 'board-left' ? state.boardSource : 'raw') < 0) throw new Error(t('设备不支持所选图像模式', 'Image mode unavailable'));
        if (classifier !== 'rps') params.classifier = classifier;
        if (state.visualization) params.includeVisualization = state.inputPreview ? false : include;
        if (state.inputPreview && include) params.includeInputPreview = true;
        const value = await sdk.invoke('vision.recognizeGestures', params);
        const result = G.result(value, classifier, state.classifierEcho, params.imageSource);
        if (result.camera !== params.camera) throw new Error(t('识别结果与所选相机不一致', 'Recognition used a different camera'));
        if (current !== epoch || !state.active) return;
        if (include) await preview(result, current, state.inputPreview);
        if (current !== epoch || !state.active) return;
        view.result(result, clock() - start, false);
        if (!releaseRequested) {
          const summary = result.hands.length ? t('识别完成 · ', 'Complete · ') + result.hands.length + t(' 只手', ' hands') : t('识别完成 · 本帧未检测到手', 'Complete · No hands detected');
          view.status(state.continuous ? progress : summary);
        }
      } catch (error) {
        if (current === epoch) {
          pendingCamera = null; pendingClassifier = null; pendingSource = null; resumeAfterSwitch = false; releaseRequested = state.releaseCamera;
          fail(error, t('识别或标注图获取失败', 'Recognition or preview request failed'));
        }
      }
      finally {
        state.busy = false; render();
        if (releaseRequested) { await finishSwitch(); return; }
        if (exitRequested) { await back(); return; }
        if (state.continuous && state.ready && state.active && current === epoch) timer = schedule(() => { timer = null; recognize(options.visualize()); }, 0);
      }
    }
    function continuous() {
      if (state.continuous) { stop(); return; }
      if (!state.ready || state.busy || !state.active) return;
      state.continuous = true;
      return recognize(options.visualize());
    }
    // 切换只排队一次，当前帧与图片解码结束后确认释放，再启动目标相机。
    async function finishSwitch() {
      if (state.busy || !releaseRequested) return;
      state.busy = true; state.switching = true; render();
      try {
        if (state.releaseCamera) {
          const result = await sdk.invoke('vision.releaseGestureCamera', {});
          if (!result || result.released !== true) throw new Error(t('相机会话释放未确认', 'Camera session release is unconfirmed'));
        }
        releaseRequested = false;
        const target = pendingCamera;
        const classifier = pendingClassifier;
        const source = pendingSource;
        const resume = resumeAfterSwitch;
        pendingCamera = null;
        pendingClassifier = null; pendingSource = null; resumeAfterSwitch = false;
        if (target && state.active && !exitRequested) {
          state.camera = target;
          if (classifier) state.classifier = classifier;
          if (source) { state.boardSource = source; view.clear(); }
        }
        state.busy = false; state.switching = false; render();
        if (exitRequested) { await back(); return; }
        if (target && resume && state.ready && state.active) return continuous();
        if (state.ready) view.status(target ? t('已选择 ', 'Selected ') + classifierName(state.classifier) + t(' · 按相机按钮开始', ' · Select a camera to start') : t('已停止 · 相机会话已释放', 'Stopped · Camera session released'));
      } catch (error) {
        pendingCamera = null; pendingClassifier = null; pendingSource = null; resumeAfterSwitch = false; releaseRequested = false;
        state.busy = false; state.switching = false;
        fail(error, t('释放相机失败', 'Could not release the camera')); render();
      }
    }
    async function toggle(camera) {
      const selected = state.camera;
      camera = typeof camera === 'string' ? camera : selected;
      if (!state.demo && ((camera === 'face-front' && !state.face) ||
          (camera === 'board-left' && !state.board))) return;
      if (!state.active || state.switching || releaseRequested || (state.busy && !state.ready)) return;
      if (state.continuous || state.busy) {
        pendingCamera = camera === selected ? null : camera;
        resumeAfterSwitch = !!pendingCamera;
        stop(); releaseRequested = true;
        view.status(pendingCamera ? t('正在切换 · 等待当前帧与预览完成', 'Switching · Waiting for current frame and preview') : t('正在停止 · 等待当前帧完成', 'Stopping · Waiting for current frame'));
        return finishSwitch();
      }
      if (state.demo) { demo(); return; }
      if (!state.ready) await refresh();
      if (!state.ready || !state.active) return;
      pendingCamera = camera; resumeAfterSwitch = true; releaseRequested = true;
      return finishSwitch();
    }
    // 分类器切换与相机切换共用释放队列；停止时仅选择，运行时串行续帧。
    async function selectClassifier(classifier) {
      if (!state.active || state.switching || releaseRequested || state.demo || (state.busy && !state.ready)) return;
      if (!state.classifiers.includes(classifier)) return;
      if (classifier === state.classifier) return;
      pendingClassifier = classifier;
      pendingCamera = state.camera === 'face-front' && !state.face ? 'board-left' : state.camera;
      resumeAfterSwitch = state.continuous;
      stop(); releaseRequested = true; state.switching = true;
      view.status(t('正在切换到 ', 'Switching to ') + classifierName(classifier) + t(' · 等待当前帧和预览完成', ' · Waiting for current frame and preview')); render();
      return finishSwitch();
    }
    // 图像模式与相机共用串行释放队列；在途旧帧失效，停止态只选择不采集。
    async function selectSource(source) {
      if (!state.active || !state.ready || state.switching || releaseRequested || state.demo ||
          state.camera !== 'board-left' || !state.releaseCamera ||
          state.imageSources['board-left'].indexOf(source) < 0 || source === state.boardSource) return;
      pendingCamera = state.camera; pendingSource = source; resumeAfterSwitch = state.continuous;
      ++epoch;
      if (view.cancelImage) view.cancelImage();
      stop(); releaseRequested = true; state.switching = true;
      view.status(t('正在切换识别图像 · 等待当前帧释放', 'Switching input image · Waiting for current frame release')); render();
      return finishSwitch();
    }
    function demo() {
      if (state.busy || !state.active) return;
      stop(); ++epoch; state.demo = true; view.clear();
      view.result(G.demo(demoIndex++), 0, true);
      view.status(t('演示数据 · 非真实识别 · 再次点击切换示例手势', 'Demo data · no live recognition · Select again for another gesture')); render();
    }
    function lifecycle(value) {
      if (['background','stopping','stopped','shutdown','hidden'].indexOf(value) >= 0) {
        ++epoch; state.active = false; state.ready = false; state.demo = false;
        if (view.cancelImage) view.cancelImage();
        pendingCamera = null; pendingClassifier = null; pendingSource = null; resumeAfterSwitch = false; releaseRequested = true;
        stop(); finishSwitch(); view.status(t('页面已暂停 · 返回后按开始继续', 'App paused · Select Start when you return'));
      } else if (value === 'foreground' || value === 'visible') {
        state.active = true;
      }
      render();
    }
    async function back() {
      stop(); pendingCamera = null; pendingClassifier = null; pendingSource = null; resumeAfterSwitch = false;
      if (state.busy) { exitRequested = true; view.status(t('正在返回桌面 · 等待当前帧完成', 'Returning to Launcher · Waiting for current frame')); return; }
      if (state.releaseCamera && state.active) {
        exitRequested = true; releaseRequested = true; state.active = false;
        await finishSwitch(); return;
      }
      exitRequested = false; ++epoch; state.active = false; state.ready = false; render();
      try {
        if (!sdk || !(await sdk.navigation.showLauncher())) view.status(t('请使用设备返回键退出，或关闭当前浏览器页面', 'Use the device Back key to exit, or close this browser page.'));
      } catch (error) { view.status(t('返回桌面失败：', 'Could not return to Launcher: ') + error.message, true); }
    }
    render();
    return {connect,refresh,recognize,continuous,toggle,selectClassifier,selectSource,stop,demo,lifecycle,back,state};
  }
  // 实体键和 DOM 键复用按钮动作，去除同一次按键的双通道重复。
  function bindKeys(root, app, view) {
    let lastKey = '';
    let lastAt = 0;
    function key(value) {
      const normalized = {Escape:'Back',Backspace:'Back',' ':'Enter',OK:'Enter'}[value] || value;
      const now = Date.now();
      if (normalized === lastKey && now - lastAt < 150) return;
      lastKey = normalized; lastAt = now;
      if (normalized === 'Back' || normalized === 'Home') { app.back(); return; }
      const buttons = Array.from(document.querySelectorAll('button,input,summary,[tabindex="0"]')).filter(el => !el.disabled && el.offsetParent !== null);
      const current = buttons.indexOf(document.activeElement);
      if (/^Arrow/.test(normalized)) {
        // 长状态与 JSON 先逐屏内滚动，到达边缘后继续焦点导航。
        const focused = document.activeElement;
        if (focused && (focused.id === 'status' || focused.classList.contains('result-scroll'))) {
          const step = normalized === 'ArrowDown' ? 60 : normalized === 'ArrowUp' ? -60 : 0;
          const canScroll = step > 0 ? focused.scrollTop + focused.clientHeight < focused.scrollHeight : focused.scrollTop > 0;
          if (step && canScroll) { focused.scrollTop += step; return; }
        }
        const delta = normalized === 'ArrowLeft' || normalized === 'ArrowUp' ? -1 : 1;
        if (buttons.length) buttons[(current + delta + buttons.length) % buttons.length].focus();
      } else if (normalized === 'Enter') {
        if (current >= 0) buttons[current].click(); else view.el['face-continuous'].click();
      }
    }
    AppLifecycle.page().listen.bind(null, root)('keydown', event => {
      if (/^Arrow/.test(event.key) || ['Enter',' ','Escape','Backspace','Home'].indexOf(event.key) >= 0) {
        event.preventDefault(); if (!event.repeat) key(event.key);
      }
    });
    return key;
  }
  function bootstrap(root) {
    const view = root.GestureView.create();
    const i18n = root.R4I18n;
    i18n.mount({onChange: view.relabel});
    const app = create({view, connect: options => AppLifecycle.connect(options), visualize: () => true,
      rawPreview: true, translate: i18n.text, classifierName: root.GestureView.classifierName,
      bindLanguage: i18n.bindDevice});
    [['classifier-rps','rps'],['classifier-17','17'],['classifier-chinese-number','chinese-number']].forEach(item => {
      view.el[item[0]].onclick = () => app.selectClassifier(item[1]);
    });
    view.el['image-source'].onclick = () => app.selectSource(app.state.boardSource === 'raw' ? 'projected' : 'raw');
    view.el.continuous.onclick = () => app.toggle('board-left');
    view.el['face-continuous'].onclick = () => app.toggle('face-front');
    const key = bindKeys(root, app, view);
    AppLifecycle.page().listen.bind(null, document)('visibilitychange', () => app.lifecycle(document.hidden ? 'hidden' : 'visible'));
    AppLifecycle.page().listen.bind(null, root)('pagehide', () => app.lifecycle('shutdown'));
    view.clear();
    view.el['face-continuous'].focus();
    if (/(?:\?|&)demo=1(?:&|$)/.test(root.location.search)) app.demo();
    else app.connect({onKey:key,onState:app.lifecycle,orderlyHome:true}).then(() => {
      if (app.state.ready && app.state.active) app.continuous();
    });
  }
  return {create,bootstrap};
}));
