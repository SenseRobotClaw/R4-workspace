/* 职责：校验公开手势契约、资源及能力目录；提供显式演示数据，不访问设备。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    // 套件示例直接使用套件 SDK，复制出的独立 App 使用随项目同步的 SDK。
    const fs = require('node:fs');
    const sdk = fs.existsSync(__dirname + '/sdk.js') ? './sdk.js' : '../../sdk/sdk.js';
    module.exports = factory(require(sdk));
  }
  else root.Gestures = factory(root.DeviceSdk);
}(this, function (Sdk) {
  'use strict';
  const labels = {Rock: '石头', Paper: '布', Scissors: '剪刀', Other: '其他'};
  const classifierNames = {rps:'猜拳', '17':'17 类规则', 'chinese-number':'中国数字'};
  // 展示名称保留原始标签的区分；设备公告必须包含本页可解释的标签集合。
  const ruleLabels = {
    rps: labels,
    '17': {call:'打电话', rock:'握拳', four:'四指', thumb_up:'点赞',
      ok:'OK', one:'一指', paper:'张掌', scissors:'剪刀', rock_horns:'摇滚手势',
      stop:'停止', three:'三指', three2:'拇食中三指', two_up:'并拢两指', grabbing:'抓取',
      pinkie:'小指', mid_finger:'中指', thumb_down:'拇指向下', other:'其他'},
    'chinese-number': {one:'一',two:'二',three1:'三 · 手型 1',three2:'三 · 手型 2',three3:'三 · 手型 3',
      four:'四',five:'五',six:'六',seven:'七',eight:'八',nine:'九',ten:'十',other:'其他'}
  };
  const fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const colors = ['#58e1d1', '#ff91c6', '#88baff', '#ffd078'];
  const bones = [[0,1,2,3,4],[0,5,6,7,8],[0,9,10,11,12],[0,13,14,15,16],[0,17,18,19,20],[5,9,13,17]];
  function need(ok, message) { if (!ok) throw new Error(message); }
  function finite(value, min, max) { return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max; }
  function probability(value) { return finite(value, 0, 1); }
  function compatibleVersion(value, major, minimumMinor) {
    const match = typeof value === 'string' && /^(\d+)\.(\d+)$/.exec(value);
    return !!match && Number(match[1]) === major && Number(match[2]) >= minimumMinor;
  }
  function item(catalog, name, action) {
    const entry = catalog.find(value => value && value.name === name);
    need(entry, '设备未提供接口：' + name + '，请检查插件安装及应用权限');
    need(entry.available === true, '设备能力当前不可用：' + name + '，请检查插件运行状态和 Service 日志');
    need(entry.permission === 'vision.observe' && Array.isArray(entry.actions) && entry.actions.indexOf(action) >= 0, '设备能力权限或方法声明不兼容：' + name);
    return entry;
  }
  // 拒绝不兼容目录；仅接受投正图像契约 1.2；旧原图契约须先升级插件。
  function capabilities(value) {
    need(value && Array.isArray(value.capabilities), '设备能力目录无效');
    const gesture = item(value.capabilities, 'vision.recognizeGestures', 'vision.recognizeGestures');
    need(compatibleVersion(gesture.version, 1, 2), '手势契约版本不兼容');
    const opts = gesture.options || {};
    need(Array.isArray(opts.cameras) && opts.landmarkCount === 21 && opts.maxHands === 4, '手势参数或坐标系不兼容');
    const board = opts.cameras.includes('board-left') && opts.coordinateFrame === 'projected-pixel';
    need(JSON.stringify(opts.fingerOrder) === JSON.stringify(fingers), '手指顺序不兼容');
    need(Array.isArray(opts.gestures) && Object.keys(labels).every(key => opts.gestures.indexOf(key) >= 0), '手势标签不兼容');
    const preview = value.capabilities.find(entry => entry && entry.name === 'vision.observationPreview');
    const previewOptions = preview && preview.options || {};
    const supportsAnnotated = !Array.isArray(previewOptions.modes) || previewOptions.modes.indexOf('annotated') >= 0;
    const release = value.capabilities.find(entry => entry && entry.name === 'vision.releaseGestureCamera');
    const releaseCamera = !!(release && release.available === true && compatibleVersion(release.version, 1, 0) && release.permission === 'vision.observe' && Array.isArray(release.actions) && release.actions.indexOf('vision.releaseGestureCamera') >= 0);
    const face = compatibleVersion(gesture.version, 1, 3) && opts.cameras.indexOf('face-front') >= 0 && opts.coordinateFrames && opts.coordinateFrames['face-front'] === 'camera-pixel' && opts.releaseMethod === 'vision.releaseGestureCamera' && releaseCamera;
    need(board || face, '手势参数或坐标系不兼容');
    const classifierEcho = compatibleVersion(gesture.version, 1, 5);
    if (classifierEcho) need(opts.defaultClassifier === 'rps', '默认分类器不兼容');
    const classifiers = ['rps'];
    ['17', 'chinese-number'].forEach(name => {
      const advertised = opts.gesturesByClassifier && opts.gesturesByClassifier[name];
      const expected = Object.keys(ruleLabels[name]);
      if (releaseCamera && compatibleVersion(gesture.version, 1, name === '17' ? 5 : 6) &&
          Array.isArray(opts.classifiers) && opts.classifiers.indexOf(name) >= 0 &&
          Array.isArray(advertised) && advertised.length === expected.length &&
          new Set(advertised).size === expected.length && expected.every(label => advertised.indexOf(label) >= 0)) classifiers.push(name);
    });
    const sourceExplicit = compatibleVersion(gesture.version, 1, 7);
    const imageSources = {};
    ['board-left','face-front'].forEach(camera => {
      const advertised = opts.imageSources && opts.imageSources[camera];
      const frames = opts.coordinateFramesByImageSource || {};
      imageSources[camera] = sourceExplicit ? (Array.isArray(advertised) ? advertised : []).filter(source =>
        (source === 'raw' && frames[source] === 'camera-pixel') ||
        (camera === 'board-left' && source === 'projected' && frames[source] === 'projected-pixel')) :
        [camera === 'board-left' ? 'projected' : 'raw'];
    });
    return {board,sourceExplicit,imageSources,face:!!face,releaseCamera,classifiers,classifierEcho,inputPreview:!!(compatibleVersion(gesture.version,1,4) && opts.inputPreviewAvailable && preview && compatibleVersion(preview.version,1,3) && Array.isArray(previewOptions.modes) && previewOptions.modes.indexOf('input-jpeg')>=0),scaledPreview:!!(preview && compatibleVersion(preview.version,1,2) && previewOptions.maxDimension && previewOptions.maxDimension.minimum <= 960 && previewOptions.maxDimension.maximum >= 960),visualization: opts.visualizationAvailable === true && opts.previewMethod === 'vision.getObservationPreview' && !!(preview && preview.available === true && preview.permission === 'vision.observe' && compatibleVersion(preview.version, 1, 0) && supportsAnnotated && Array.isArray(preview.actions) && preview.actions.indexOf(opts.previewMethod) >= 0)};
  }
  function hand(value, classifier) {
    need(value && typeof value.valid === 'boolean', '手部有效性无效');
    need(Array.isArray(value.palmBox) && value.palmBox.length === 4 && value.palmBox.every(v => finite(v, -1000000, 1000000)) && value.palmBox[2] > value.palmBox[0] && value.palmBox[3] > value.palmBox[1], '手掌框无效');
    need(probability(value.palmConfidence) && probability(value.handConfidence) && probability(value.rightHandProbability) && finite(value.rotationDegrees, -360, 360), '手部分数无效');
    need(Array.isArray(value.landmarks) && value.landmarks.length === 21 && value.landmarks.every(p => Array.isArray(p) && p.length === 2 && p.every(v => finite(v, -1000000, 1000000))), '关键点无效');
    if (!value.valid) {
      need(value.gesture === null && value.extendedFingers === null && value.extendedCount === null, '无效手不能带规则分类');
      return;
    }
    need(Object.prototype.hasOwnProperty.call(ruleLabels[classifier], value.gesture), '标签与分类器不一致');
    need(Array.isArray(value.extendedFingers) && value.extendedFingers.length === 5 && value.extendedFingers.every(v => typeof v === 'boolean'), '手指状态无效');
    need(value.extendedCount === value.extendedFingers.filter(Boolean).length, '手指数量不一致');
  }
  function frameMetadata(value, source) {
    need(value && ['board-left','face-front'].indexOf(value.camera) >= 0, '结果来源无效');
    const expected = source || (value.camera === 'board-left' ? 'projected' : 'raw');
    need(['raw','projected'].indexOf(expected) >= 0 && (value.camera !== 'face-front' || expected === 'raw') &&
      value.coordinateFrame === (expected === 'raw' ? 'camera-pixel' : 'projected-pixel'), '结果来源或坐标系无效');
    if (source || value.imageSource !== undefined) need(value.imageSource === expected, '识别图像模式不匹配');
    need(Number.isInteger(value.width) && finite(value.width, 1, 8192) && Number.isInteger(value.height) && finite(value.height, 1, 8192), '图像尺寸无效');
    need(finite(value.capturedAtMs, 0, Number.MAX_SAFE_INTEGER) && finite(value.inferenceMs, 0, Number.MAX_SAFE_INTEGER), '结果时间无效');
    if (value.previewAvailable !== undefined) need(typeof value.previewAvailable === 'boolean', '预览标志无效');
    if (value.previewAvailable) need(typeof value.observationId === 'string' && /^[a-f0-9]{32}$/.test(value.observationId), '预览快照 ID 无效');
  }
  function result(value, classifier, requireEcho, source) {
    frameMetadata(value, source);
    classifier = classifier || 'rps';
    need(Object.prototype.hasOwnProperty.call(ruleLabels, classifier), '未知分类器');
    need(value.classifier === classifier || (!requireEcho && classifier === 'rps' && value.classifier === undefined), '识别结果与所选分类器不一致');
    need(Array.isArray(value.hands) && value.hands.length <= 4, '手部数量无效');
    value.hands.forEach(value => hand(value, classifier));
    return value;
  }
  // 资源只能取自 SDK 受控临时目录，或 PC 适配器提供的同源资源地址。
  function resource(value, frame, maxDimension) {
    const r = value && value.resource;
    need(r && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 128 && r.mimeType === 'image/jpeg', '预览资源类型无效');
    const side = Math.max(frame.width,frame.height);
    const limit = maxDimension ? Math.min(side,maxDimension) : side;
    const width = Math.max(1,Math.floor(frame.width * limit / side));
    const height = Math.max(1,Math.floor(frame.height * limit / side));
    need(Number.isInteger(r.size) && finite(r.size, 1, 8388608) && r.width === width && r.height === height && r.width <= 4096 && r.height <= 4096, '预览资源尺寸与识别帧不一致');
    need(Sdk && Sdk.isImageUri(r.uri), '预览资源地址无效');
    return r;
  }
  // 输入已通过结果/资源校验；按预览实际宽高映射，兼容 JPEG 缩放后的整数取整。
  function skeleton(frame, resource) {
    return frame.hands.reduce((hands, hand, index) => {
      if (hand.valid) hands.push({index, color:colors[index % colors.length], lines:bones.map(chain =>
        chain.map(n => [hand.landmarks[n][0] * resource.width / frame.width,
                        hand.landmarks[n][1] * resource.height / frame.height]))});
      return hands;
    }, []);
  }
  function demo(index) {
    const gesture = Object.keys(labels)[index % 4];
    const points = [[380,505],[325,450],[280,380],[245,320],[210,285],[345,365],[332,265],[326,195],[323,140],[390,350],[390,235],[391,160],[394,105],[435,365],[449,270],[460,210],[467,165],[475,400],[500,330],[516,280],[530,240]];
    const extended = gesture === 'Paper' ? [true,true,true,true,true] : gesture === 'Scissors' ? [false,true,true,false,false] : [false,false,false,false,false];
    const landmarks = points.map((p, n) => n && !extended[Math.floor((n - 1) / 4)] ? [p[0], Math.max(p[1], 385 + ((n - 1) % 4) * 20)] : p);
    return {camera:'board-left',coordinateFrame:'projected-pixel',width:960,height:640,capturedAtMs:Date.now(),inferenceMs:36.8,previewAvailable:false,hands:[{palmBox:[185,85,550,540],palmConfidence:0.97,handConfidence:0.95,rightHandProbability:0.89,rotationDegrees:-4.5,valid:true,gesture,extendedFingers:extended,extendedCount:extended.filter(Boolean).length,landmarks}]};
  }
  return {labels, ruleLabels, classifierNames, fingers, colors, bones, capabilities, result, resource, skeleton, demo};
}));
