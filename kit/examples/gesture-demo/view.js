/* 职责：保留上一张完整预览，解码新图后更新同帧结果；右栏只读，底栏显示提示。 */
(function (root) {
  'use strict';
  const G = root.Gestures;
  const t = root.R4I18n.text;
  function classifierName(id) {
    return t(G.classifierNames[id], {rps: 'Rock Paper Scissors', '17': '17 gesture rules',
      'chinese-number': 'Chinese number gestures'}[id]);
  }
  function create() {
    const ids = ['image-source','connection','continuous','face-continuous','classifier-rps','classifier-17','classifier-chinese-number','classifier-hint','label-coverage','supported-labels','source','frame-info','preview','viewport','empty','demo-badge','status','hands','count','inference','elapsed','skeleton','skeleton-clip','skeleton-lines'];
    const el = {};
    ids.forEach(id => { el[id] = document.getElementById(id); });
    let imageEpoch = 0;
    let lastResult;
    let lastState;
    function relabel() {
      relabelCoverage();
      if (lastResult) result.apply(null, lastResult);
      if (lastState) render(lastState);
    }
    function relabelCoverage() {
      el['supported-labels'].textContent = '';
      Object.entries(G.ruleLabels['17']).forEach(([label, name]) => {
        const value = name === label ? label : t(name + ' · ' + label, label.replace(/_/g, ' '));
        el['supported-labels'].appendChild(text('li', value));
      });
    }
    const overlayTiming = {frames:0,totalMs:0,maxMs:0,minHands:4,maxHands:0};
    function text(tag, value, className) {
      const node = document.createElement(tag);
      node.textContent = value;
      if (className) node.className = className;
      return node;
    }
    function cancelImage() { ++imageEpoch; }
    // 清空只用于初始化和重新连接；逐帧识别与相机切换保留上一张完整画面。
    function clear() {
      cancelImage();
      lastResult = null;
      el.preview.hidden = true;
      el.skeleton.setAttribute('hidden', '');
      el['skeleton-lines'].textContent = '';
      el.preview.removeAttribute('src');
      el.empty.hidden = false;
      el['demo-badge'].hidden = true;
      el.hands.textContent = '';
      el.hands.appendChild(text('p', t('等待识别结果', 'Waiting for results'), 'result-empty'));
      el.count.textContent = '—';
      el.inference.textContent = el.elapsed.textContent = '—';
      el['frame-info'].textContent = '';
    }
    function card(hand, index, classifier) {
      const article = text('article', '', 'hand-result');
      const title = text('div', '', 'hand-title');
      title.appendChild(text('strong', hand.valid ? t(G.ruleLabels[classifier][hand.gesture], hand.gesture.replace(/_/g, ' ')) : t('无效手', 'Invalid hand')));
      const number = text('span', t('手 ', 'Hand ') + (index + 1));
      number.style.color = G.colors[index % G.colors.length];
      title.appendChild(number);
      article.appendChild(title);
      if (hand.valid) article.appendChild(text('p', hand.gesture, 'raw-label'));
      article.appendChild(text('p', t('手部置信度 ', 'Hand confidence ') + (hand.handConfidence * 100).toFixed(1) + '%'));
      article.appendChild(text('p', t('手掌置信度 ', 'Palm confidence ') + (hand.palmConfidence * 100).toFixed(1) + '%'));
      const fingers = text('p', '', 'fingers');
      [t('拇指', 'Thumb'),t('食指', 'Index'),t('中指', 'Middle'),t('无名指', 'Ring'),t('小指', 'Pinky')].forEach((name, n) => {
        const value = hand.valid ? (hand.extendedFingers[n] ? ' ↑' : ' ·') : ' ?';
        fingers.appendChild(text('span', name + value));
      });
      article.appendChild(fingers);
      return article;
    }
    function result(value, elapsed, demo) {
      lastResult = [value, elapsed, demo];
      el['demo-badge'].hidden = !demo;
      const classifier = value.classifier || 'rps';
      el.source.textContent = demo ? t('演示数据', 'Demo data') : (value.camera === 'face-front' ? 'Face' : t('棋盘', 'Board')) + ' · ' + classifierName(classifier);
      el['frame-info'].textContent = (value.coordinateFrame === 'projected-pixel' ? t('投正图', 'Rectified image') : t('相机原图', 'Camera frame')) + ' · ' + value.width + ' × ' + value.height + ' · ' + new Date(value.capturedAtMs).toLocaleTimeString();
      el.count.textContent = value.hands.length + t(' 只手', ' hands');
      el.inference.textContent = value.inferenceMs.toFixed(1);
      el.elapsed.textContent = demo ? '—' : String(Math.round(elapsed));
      const content = document.createDocumentFragment();
      if (!value.hands.length) content.appendChild(text('p', t('本帧未检测到手', 'No hands detected'), 'result-empty'));
      value.hands.forEach((hand, index) => content.appendChild(card(hand, index, classifier)));
      el.hands.textContent = '';
      el.hands.appendChild(content);
    }
    // 只更新少量 SVG 连线；与新图片在同一回调提交，等待/失败时保留旧图和旧骨架。
    function skeleton(frame, resource) {
      const start = performance.now();
      const hands = G.skeleton(frame, resource);
      const content = document.createDocumentFragment();
      hands.forEach(hand => hand.lines.forEach(points => {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        line.setAttribute('points', points.map(p => p.map(v => Math.round(v * 100) / 100).join(',')).join(' '));
        line.setAttribute('stroke', hand.color);
        content.appendChild(line);
      }));
      el.skeleton.setAttribute('viewBox', '0 0 ' + resource.width + ' ' + resource.height);
      el['skeleton-clip'].setAttribute('width', resource.width);
      el['skeleton-clip'].setAttribute('height', resource.height);
      el['skeleton-lines'].textContent = '';
      el['skeleton-lines'].appendChild(content);
      if (hands.length) el.skeleton.removeAttribute('hidden');
      else el.skeleton.setAttribute('hidden', '');
      // 本轮性能验收只采启动后16帧，分两次输出，避免持续日志影响更新率。
      if (overlayTiming.frames < 16) {
        const elapsed = performance.now() - start;
        overlayTiming.frames++; overlayTiming.totalMs += elapsed;
        overlayTiming.maxMs = Math.max(overlayTiming.maxMs, elapsed);
        overlayTiming.minHands = Math.min(overlayTiming.minHands, hands.length);
        overlayTiming.maxHands = Math.max(overlayTiming.maxHands, hands.length);
        if (overlayTiming.frames % 8 === 0) console.info('[gesture-overlay] ' + JSON.stringify({
          frames:overlayTiming.frames,meanMs:overlayTiming.totalMs/overlayTiming.frames,
          maxMs:overlayTiming.maxMs,minHands:overlayTiming.minHands,maxHands:overlayTiming.maxHands}));
      }
    }
    // 离屏解码后直接替换已加载的 img；失败或代次失效时保留现有画面。
    function image(resource, nextFrame) {
      const epoch = ++imageEpoch;
      return new Promise((resolve, reject) => {
        const loader = new Image();
        const timer = AppLifecycle.page().timeout(() => finish(new Error(t('预览加载超时', 'Preview timed out'))), 8000);
        function finish(error) {
          AppLifecycle.page().clearTimeout(timer);
          loader.onload = loader.onerror = null;
          if (epoch !== imageEpoch) { resolve(); return; }
          if (error) { reject(error); return; }
          const expected = resource;
          if (loader.naturalWidth !== expected.width || loader.naturalHeight !== expected.height) {
            reject(new Error(t('预览尺寸与识别帧不一致', 'Preview dimensions do not match the recognition frame'))); return;
          }
          loader.id = 'preview';
          loader.alt = t('同帧相机预览', 'Preview from the same frame');
          el.preview.parentNode.replaceChild(loader, el.preview);
          el.preview = loader;
          el.empty.hidden = true;
          skeleton(nextFrame, resource);
          resolve();
        }
        loader.onload = () => finish();
        loader.onerror = () => finish(new Error(t('预览加载失败', 'Could not load the preview')));
        loader.src = resource.uri;
      });
    }
    function status(message, error) {
      el.status.textContent = message;
      el.status.className = error ? 'error' : '';
    }
    function render(state) {
      lastState = state;
      const focused = document.activeElement;
      el['label-coverage'].hidden = state.demo ||
        state.classifier !== '17' || !state.classifiers.includes('17');
      renderClassifiers(state);
      const board = state.camera === 'board-left';
      const sources = state.imageSources['board-left'];
      const canSwitch = board && sources.indexOf('raw') >= 0 && sources.indexOf('projected') >= 0;
      el['image-source'].disabled = !state.ready || !state.active || state.switching || !state.releaseCamera || !canSwitch;
      el['image-source'].textContent = t('识别图像：', 'Input image: ') + (board && state.boardSource === 'projected' ? t('棋盘投正图', 'Rectified board frame') : t('相机原图', 'Camera frame')) +
        (canSwitch ? t(' · 切换', ' · Switch') : board ? t('（设备不支持切换）', ' (switching unavailable)') : t('（固定）', ' (fixed)'));
      [['face-continuous','face-front',t('Face 相机', 'Face camera')],['continuous','board-left',t('棋盘相机', 'Board camera')]].forEach(item => {
        const button = el[item[0]];
        const running = state.continuous && state.camera === item[1];
        button.disabled = !state.active || state.switching || (!state.connected && !state.demo) ||
          (item[1] === 'face-front' && !state.face && !state.demo) || (item[1] === 'board-left' && !state.demo && !state.board);
        button.textContent = item[2] + (running ? t(' · 停止', ' · Stop') : t(' · 开始', ' · Start'));
        button.classList.toggle('primary', state.camera === item[1]);
        button.setAttribute('aria-pressed', String(running));
        button.setAttribute('aria-disabled', String(button.disabled || state.switching));
        button.setAttribute('aria-busy', String(state.switching));
      });
      el.connection.textContent = state.demo ? t('演示数据', 'Demo data') : state.ready ? t('已连接', 'Connected') : state.connected ? t('能力不可用', 'Capability unavailable') : t('连接中', 'Connecting');
      el.connection.className = !state.ready && !state.demo && state.connected ? 'error' : '';
      if (focused === document.body || (focused && (focused.disabled || focused.offsetParent === null))) {
        const fallback = [el['face-continuous'], el.continuous, el['classifier-rps'], el.status].filter(node => !node.disabled && node.offsetParent !== null)[0];
        if (fallback) fallback.focus();
      }
    }
    // 选中态与焦点分开；能力缺失时保留入口及原因，不静默回退分类器。
    function renderClassifiers(state) {
      const selected = state.classifier;
      [['classifier-rps','rps'],['classifier-17','17'],['classifier-chinese-number','chinese-number']].forEach(item => {
        const button = el[item[0]];
        const supported = state.classifiers.includes(item[1]);
        button.disabled = !state.active || !state.connected || state.demo || state.switching || !supported;
        button.setAttribute('aria-pressed', String(selected === item[1]));
        button.classList.toggle('selected', selected === item[1]);
        button.title = supported ? classifierName(item[1]) : t('设备未提供此分类器', 'Classifier unavailable on this device');
      });
      const limited = state.classifiers.length < 3;
      el['classifier-hint'].textContent = state.switching ? t('切换中 · 等待当前帧收尾', 'Switching · Waiting for current frame') :
        !state.connected ? t('连接后读取可用分类器', 'Available classifiers appear after connecting.') :
        t('规则分类器可使用 Face 或棋盘相机', 'Rule-based classifiers support the face or board camera') + (limited ? t('；灰色项暂不可用', '. Disabled options are unavailable.') : '');
    }
    return {el, clear, cancelImage, result, image, status, render, relabel};
  }
  root.GestureView = {create, classifierName};
}(this));
