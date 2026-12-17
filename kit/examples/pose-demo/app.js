/* 通过平台 SDK 串行读取姿态、同帧预览和 PC 诊断。动作规则在 App 内执行。 */
(function (root) {
  'use strict';
  const i18n = root.R4I18n;
  const t = i18n.text;
  const el = {};
  ['status', 'source', 'camera', 'example', 'back', 'result', 'empty', 'skeleton', 'skeleton-empty',
    'skeleton-count', 'time', 'keys', 'actions', 'candidate', 'confirmed', 'rejection', 'trace-status'].forEach(id => {
    el[id] = document.getElementById(id);
  });
  const pose = root.PoseDemo;
  const armActions = root.ArmActions;
  const actionName = id => t(armActions.names[id], {left: 'Move left', right: 'Move right',
    rotate: 'Rotate', drop: 'Drop'}[id]);
  const actionControl = armActions.create();
  const squatControl = root.SquatProbe.create();
  const lifecycle = root.AppLifecycle.page();
  const query = new URLSearchParams(root.location.search);
  const deviceRuntime = !!(root.qt || root.__WEB_LAUNCH_EMBEDDED__);
  const measure = deviceRuntime || query.get('perf') === '1';
  const resetCanvas = measure && query.get('canvas') === 'reset';
  const rewriteLabels = measure && query.get('labels') === 'rewrite';
  let sdk = null;
  let options = null;
  let trace = false;
  let leaving = false;
  let foreground = !document.hidden;
  let capturing = false;
  let generation = 0;
  let timer = null;
  let pending = null;
  let stopping = null;
  let releaseUnconfirmed = false;
  let lastFrame = null;
  let actionCount = 0;

  function status(text) {
    if (el.status.textContent !== text) el.status.textContent = text;
  }

  // 避免持续改写相同的文本节点，减少 Local 页面在 WebChannel 回包间的布局工作。
  function setLabel(element, value) {
    const text = String(value);
    if (rewriteLabels || element.textContent !== text) element.textContent = text;
  }

  function controls() {
    el.camera.disabled = !options || !!stopping || !foreground;
    el.camera.textContent = capturing ? t('停止摄像头', 'Stop camera')
      : options && options.source === 'replay' ? t('识别回放图片', 'Analyze replay image') : t('开始摄像头', 'Start camera');
  }

  function clearResult() {
    el.result.hidden = true;
    el.empty.hidden = false;
    el.skeleton.hidden = true;
    el['skeleton-empty'].hidden = false;
    setLabel(el['skeleton-empty'], t('等待姿态结果', 'Waiting for pose results'));
    ['skeleton-count', 'time', 'candidate', 'confirmed'].forEach(id => {
      el[id].textContent = '—';
    });
    actionControl.reset();
    squatControl.reset();
    lastFrame = null;
    actionCount = 0;
    el.rejection.textContent = t('等待输入', 'Waiting for input');
  }

  // 使迟到结果失效。读请求收尾后只释放自己的相机租约。
  function stop(message, keepResult) {
    if (stopping || !capturing) return stopping;
    capturing = false;
    generation += 1;
    if (timer !== null) lifecycle.clearTimeout(timer);
    timer = null;
    if (!keepResult) clearResult();
    if (message) status(t('正在释放相机', 'Releasing camera'));
    stopping = Promise.resolve(pending).catch(() => {}).then(async () => {
      const result = await sdk.invoke(options.releaseMethod, {});
      if (!result || result.released !== true) throw new Error(t('未确认相机释放', 'Camera release unconfirmed'));
      if (message && !lifecycle.isDisposed()) status(message);
    }).catch(error => {
      releaseUnconfirmed = true;
      if (!lifecycle.isDisposed()) {
        options = null;
        status(t('相机释放未确认 · ', 'Camera release unconfirmed · ') + error.message + t('。请重新打开页面。', '. Reopen the App.'));
      }
    }).then(() => {
      stopping = null;
      controls();
    });
    controls();
    return stopping;
  }

  // 页面显示、会话计数和动作事件按同一份实时帧结果更新。
  function confirmAction(action, frame) {
    el.confirmed.textContent = actionName(action) + t(' · 第 ', ' · #') + (++actionCount) + t(' 次', '');
    root.dispatchEvent(new root.CustomEvent('pose-action', {detail: {
      action, captureSessionId: frame.captureSessionId, frameId: frame.id
    }}));
  }

  function showActions(result, selection, elapsed, playerXDirection) {
    const frame = result.frame;
    if (lastFrame && frame.captureSessionId !== lastFrame.captureSessionId) {
      actionControl.reset();
      squatControl.reset();
    }
    lastFrame = frame;
    const player = selection.person ? [selection.person] : [];
    const candidate = armActions.classify(player, frame.width, playerXDirection);
    if (selection.reason) candidate.reason = selection.reason;
    const stale = frame.source === 'camera' && elapsed > 500;
    let candidateLabel = actionName(candidate.action) || '—';
    if (frame.source === 'replay') {
      setLabel(el.candidate, candidateLabel);
      el.rejection.textContent = candidate.reason
        ? candidate.reason + t(' · 单张回放不触发', ' · Replay does not trigger actions') : t('单张回放不触发动作', 'A still replay does not trigger an action');
      return null;
    }
    if (stale) {
      actionControl.reset();
      squatControl.interrupt();
      setLabel(el.candidate, '—');
      el.rejection.textContent = t('帧已过期，等待新画面', 'Frame is stale. Waiting for a new frame.');
      return {candidate: null, confirmed: null, reason: el.rejection.textContent};
    }
    const squat = squatControl.observe(frame, player);
    const decision = actionControl.observe(candidate, frame.capturedMonotonicMs);
    const actions = pose.confirmedActions(decision.confirmed, squat.confirmed);
    const confirmed = actions.length ? actions[actions.length - 1] : null;
    actions.forEach(action => confirmAction(action, frame));
    const currentCandidate = confirmed || (squat.down ? 'drop' : candidate.action);
    if (squat.confirmed || (squat.down && !confirmed)) candidateLabel = t('浅蹲', 'Shallow squat');
    else if (squat.trackingLost && !currentCandidate) candidateLabel = t('浅蹲（追踪中断）', 'Shallow squat (tracking lost)');
    setLabel(el.candidate, candidateLabel);
    setLabel(el.rejection, decision.reason || '—');
    const positions = squat.positions ? ' ' + squat.positions.map(y => Math.round(y * 100)).join('/') : '';
    const squatTrace = ' | 蹲 ' + squat.reason + positions;
    return {candidate: currentCandidate, confirmed,
      reason: decision.reason.slice(0, 96 - squatTrace.length) + squatTrace};
  }

  // 仅调用 PC 公告的诊断方法。日志跟随服务端采集会话，不上传图像。
  async function traceAction(result, decision, current) {
    const person = result.people.length === 1 ? result.people[0] : null;
    const wrist = index => person && person.keypoints[index] ? person.keypoints[index][2] : null;
    const reply = await sdk.invoke('visionLab.recordPoseAction', {
      session: result.frame.captureSessionId, frameId: result.frame.id, capturedAtMs: result.frame.capturedAtMs,
      people: result.people.length, leftWrist: wrist(9), rightWrist: wrist(10),
      candidate: decision.candidate, confirmed: decision.confirmed, reason: decision.reason
    });
    if (!reply || reply.recorded !== true) throw new Error(t('未确认动作日志写入', 'Action log write is unconfirmed'));
    if (generation === current) el['trace-status'].textContent = t('逐帧日志已记录 · 帧 ', 'Frame log written · Frame ') + result.frame.id;
  }

  // 展示预览的实际宽高；姿态关键点由原图像素缩放到该尺寸。
  function show(result, image, playerXDirection = 1) {
    const points = result.people.reduce((total, person) => total + person.keypoints.filter(pose.visible).length, 0);
    const drawStart = performance.now();
    pose.draw(el.result, image, result, image ? root.SquatProbe.squatLine : null, resetCanvas, playerXDirection);
    if (points) pose.drawSkeleton(el.skeleton, result, playerXDirection);
    const canvasEnd = performance.now();
    el.result.hidden = false;
    el.empty.hidden = true;
    el.skeleton.hidden = !points;
    el['skeleton-empty'].hidden = !!points;
    if (!points) setLabel(el['skeleton-empty'], t('未检测到可见关键点', 'No visible keypoints'));
    setLabel(el['skeleton-count'], result.people.length + t(' 人 · ', ' people · ') + points + t(' 点', ' points'));
    setLabel(el.time, image ? result.inferenceMs.toFixed(1) + ' ms' : '—');
    return canvasEnd - drawStart;
  }

  // 一次只请求一个观察，之后通过同一个观察 ID 取预览。
  async function readFrame(current, config) {
    const start = performance.now();
    const value = await sdk.invoke('vision.observePose', {
      camera: 'face-front', modelId: config.modelId, includeInputPreview: true
    });
    if (current !== generation) return;
    const observeMs = performance.now() - start;
    const result = pose.validate(value, config, lastFrame);
    const sample = measure && result.frame.id <= 60;
    const previewStart = performance.now();
    const previewSentAt = sample ? Date.now() : 0;
    const valuePreview = await sdk.invoke('vision.getObservationPreview', {
      observationId: result.observationId, mode: 'input-jpeg', maxDimension: config.previewSize
    });
    const previewRpcMs = performance.now() - previewStart;
    const previewReceivedAt = sample ? Date.now() : 0;
    if (current !== generation) return;
    const resource = pose.preview(valuePreview, result.frame, config.previewSize, root.DeviceSdk.isImageUri);
    const imageStart = performance.now();
    const image = await new Promise((resolve, reject) => {
      const preview = new Image();
      preview.onload = () => resolve(preview);
      preview.onerror = () => reject(new Error(t('同帧预览加载失败', 'Could not load same-frame preview')));
      preview.src = resource.uri;
    });
    const imageLoadMs = performance.now() - imageStart;
    if (current !== generation) return;
    if (image.naturalWidth !== resource.width || image.naturalHeight !== resource.height) {
      throw new Error(t('预览解码尺寸与同帧资源不一致', 'Preview dimensions do not match the frame resource'));
    }
    const selection = armActions.selectPlayer(result.people, result.frame.width);
    const canvasMs = show({...result, people: selection.people}, image, config.playerXDirection);
    const drawnAt = performance.now();
    const elapsed = drawnAt - start;
    if (sample) {
      console.info('[pose-ui-perf] frame=' + result.frame.id + ' observeMs=' + observeMs.toFixed(1) +
        ' inferenceMs=' + result.inferenceMs.toFixed(1) + ' drawMs=' + elapsed.toFixed(1) +
        ' previewRpcMs=' + previewRpcMs.toFixed(1) + ' imageLoadMs=' + imageLoadMs.toFixed(1) +
        ' canvasMs=' + canvasMs.toFixed(1) + ' observationId=' + result.observationId +
        ' previewSentAtMs=' + previewSentAt + ' previewReceivedAtMs=' + previewReceivedAt +
        ' labelMode=' + (rewriteLabels ? 'rewrite' : 'skip') +
        ' canvasMode=' + (resetCanvas ? 'reset' : 'reuse') +
        ' capturedMonoMs=' + result.frame.capturedMonotonicMs + ' drawnMonoMs=' + drawnAt.toFixed(1) +
        ' modelId=' + result.modelId);
    }
    const decision = showActions(result, selection, elapsed, config.playerXDirection);
    status(selection.people.length ? (result.frame.source === 'camera' ? t('连续识别中', 'Recognizing') : t('回放识别完成', 'Replay complete'))
      : selection.reason);
    if (trace && decision) await traceAction(result, decision, current);
  }

  async function capture(current, config) {
    if (current !== generation) return;
    const started = performance.now();
    const work = readFrame(current, config);
    pending = work;
    try {
      await work;
      if (current !== generation) return;
      if (config.source === 'replay') {
        stop(null, true);
      } else {
        const delay = Math.max(0, config.framePeriodMs - (performance.now() - started));
        timer = lifecycle.timeout(() => capture(current, config), delay);
      }
    } catch (error) {
      if (current === generation) stop(t('识别失败 · ', 'Recognition failed · ') + (error.code ? error.code + ' · ' : '') + error.message);
    } finally {
      if (pending === work) pending = null;
    }
  }

  function toggleCamera() {
    if (capturing) { stop(t('摄像头已停止', 'Camera stopped')); return; }
    if (!options || stopping || !foreground) return;
    clearResult();
    capturing = true;
    controls();
    status(t('等待 SDK 首帧', 'Waiting for the first SDK frame'));
    if (options.source === 'camera') el.rejection.textContent = t('请先自然放下双臂', 'Lower both arms naturally');
    capture(++generation, options);
  }

  function example() {
    const keypoints = [[320, 70], [332, 63], [309, 63], [343, 69], [297, 69],
      [367, 125], [273, 125], [421, 127], [235, 169], [473, 128], [211, 199],
      [344, 234], [296, 234], [354, 309], [278, 309], [373, 380], [256, 380]];
    show({frame: {width: 640, height: 420}, people: [{keypoints: keypoints.map(item => item.concat(1))}]}, null);
    status(t('合成骨架 · 示例数据', 'Synthetic skeleton · Demo data'));
  }

  async function back() {
    if (!sdk || leaving) return;
    leaving = true;
    try {
      await stop(null);
      if (releaseUnconfirmed) return;
      if (!await sdk.navigation.showLauncher()) status(t('未能返回桌面，请使用设备导航', 'Could not return to Launcher. Use the device controls.'));
    } catch (error) { status(t('返回桌面失败 · ', 'Could not return to Launcher · ') + error.message); }
    finally { leaving = false; }
  }

  function key(name) {
    if (['Home', 'Back', 'Escape', 'Backspace'].indexOf(name) >= 0) {
      if (deviceRuntime) back();
      else stop(t('已停止识别', 'Recognition stopped'));
      return;
    }
    const buttons = [el.camera, el.example, el.back, document.getElementById('language')].filter(button => !button.hidden && !button.disabled);
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement);
    if (name === 'Enter') buttons[Math.max(0, index)].click();
    else if (name.indexOf('Arrow') === 0) {
      const delta = name === 'ArrowLeft' || name === 'ArrowUp' ? -1 : 1;
      buttons[index < 0 ? 0 : (index + delta + buttons.length) % buttons.length].focus();
    }
  }

  async function connect() {
    try {
      sdk = await root.AppLifecycle.connect({onKey: key, orderlyHome: true});
      const directory = await sdk.device.getCapabilities();
      if (lifecycle.isDisposed()) return;
      void i18n.bindDevice(sdk, directory);
      if (deviceRuntime) {
        el.back.hidden = false;
        el.back.focus();
      }
      options = pose.capabilities(directory);
      if (!options) {
        status(t('当前 SDK 需要提供 YOLOv8n-pose 人体姿态、同帧预览和相机释放能力', 'The SDK must provide YOLOv8n-pose, same-frame preview, and camera release.'));
        return;
      }
      trace = !deviceRuntime && options.source === 'camera' && query.get('trace') === '1' && options.trace;
      el['trace-status'].hidden = !trace;
      if (query.get('trace') === '1' && !trace && options.source === 'camera') {
        status(t('SDK 未启用逐帧日志', 'SDK frame logging is disabled'));
      } else status(options.source === 'replay' ? t('可识别服务端回放图片', 'Server image replay is available') : t('姿态 SDK 已就绪', 'Pose SDK ready'));
      const sourceLabel = options.source === 'replay' ? t('PC SDK · 图片回放', 'PC SDK · Image replay')
        : directory.runtimeMode === 'mock' ? 'PC SDK' : t('设备 SDK', 'Device SDK');
      el.source.textContent = sourceLabel + ' · ' + options.modelId;
      el.camera.hidden = false;
      el.actions.hidden = false;
      controls();
      el.camera.focus();
    } catch (error) {
      if (lifecycle.isDisposed()) return;
      if (!deviceRuntime) {
        el.source.textContent = t('静态演示 · 非真实推理', 'Still demo · No live inference');
        el.example.hidden = false;
        el.example.focus();
        status(t('本页未连接视觉 SDK，可查看合成骨架', 'Vision SDK disconnected. You can view a synthetic skeleton.'));
      } else status(t('设备能力检查失败 · ', 'Device capability check failed · ') + error.message);
    }
  }

  lifecycle.listen(root, 'keydown', event => {
    if (!/^(Arrow(Left|Right|Up|Down)|Enter|Escape|Backspace|Home)$/.test(event.key)) return;
    event.preventDefault();
    if (!event.repeat) key(event.key);
  });
  lifecycle.onTransition((state, info) => {
    foreground = info.foreground;
    if (!foreground) stop(t('已停止识别，返回后可重新开始', 'Recognition stopped. Restart after returning.'));
    controls();
  });
  lifecycle.onDispose(() => stop(null));
  el.camera.onclick = toggleCamera;
  el.back.onclick = back;
  el.example.onclick = example;
  i18n.mount({onChange: controls});
  i18n.set(el.source, deviceRuntime ? '设备 · 平台能力检查' : 'PC · 平台能力检查',
    deviceRuntime ? 'Device · Capability check' : 'PC · Capability check');
  i18n.set(el.keys, deviceRuntime ? '方向键选择 · OK 确认 · Home / Back 返回桌面' : '方向键选择 · OK 确认 · Esc 停止识别',
    deviceRuntime ? 'Arrows: Select · OK: Confirm · Home / Back: Launcher' : 'Arrows: Select · OK: Confirm · Esc: Stop');
  connect();
}(window));
