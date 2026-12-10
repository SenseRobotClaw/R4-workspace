/* 校验姿态模型返回值，并在同一张输入图上绘制 COCO-17 关键点。 */
(function (root) {
  'use strict';
  const colors = {center: '#f2f6fa', left: '#53e6df', right: '#ffcf55'};
  const edges = [[0, 1], [0, 2], [1, 3], [2, 4], [5, 6], [5, 7], [7, 9], [6, 8],
    [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];
  const visibleScore = 0.35;

  function probability(value) { return Number.isFinite(value) && value >= 0 && value <= 1; }
  function point(value, width, height) {
    return Array.isArray(value) && value.length === 3 && Number.isFinite(value[0]) &&
      Number.isFinite(value[1]) && value[0] >= 0 && value[0] < width &&
      value[1] >= 0 && value[1] < height && probability(value[2]);
  }

  const uuid = /^[a-f0-9]{32}$/;
  const poseMethod = 'vision.observePose';
  const yoloModelId = 'yolov8n-pose';
  const rtmoModelId = 'rtmo-s';
  const poseModels = [rtmoModelId, yoloModelId];
  const previewMethod = 'vision.getObservationPreview';
  const releaseMethod = 'vision.releaseGestureCamera';

  function capabilities(directory) {
    if (!directory || !Array.isArray(directory.capabilities)) throw new Error('SDK 能力目录无效');
    const entries = directory.capabilities;
    function available(action) {
      return entries.find(entry => entry && entry.available === true && entry.permission === 'vision.observe' &&
        /^1\.\d+$/.test(entry.version) && Array.isArray(entry.actions) && entry.actions.indexOf(action) >= 0);
    }
    const observe = available(poseMethod);
    const preview = available(previewMethod);
    const options = observe && observe.options;
    const modes = preview && preview.options && preview.options.modes;
    const scale = preview && preview.options && preview.options.maxDimension;
    const isMock = directory.runtimeMode === 'mock';
    const previewSize = isMock ? 720 : 480;
    if (!options || !available(releaseMethod) || options.releaseMethod !== releaseMethod ||
        options.previewMethod !== previewMethod || options.inputPreviewAvailable !== true ||
        options.inputPreviewMode !== 'input-jpeg' || !Array.isArray(modes) || modes.indexOf('input-jpeg') < 0 ||
        !scale || !Array.isArray(scale.modes) || scale.modes.indexOf('input-jpeg') < 0 ||
        !(scale.minimum <= previewSize && scale.maximum >= previewSize) ||
        !Array.isArray(options.cameras) || options.cameras.indexOf('face-front') < 0 ||
        options.coordinateFrame !== 'camera-pixel' || options.keypointLayout !== 'coco-17' ||
        options.landmarkCount !== 17 || options.maxPeople !== 10 || !Array.isArray(options.modelIds)) return null;
    const deviceModelId = options.modelIds.includes(rtmoModelId) ? rtmoModelId : yoloModelId;
    const modelId = isMock ? options.defaultModelId : deviceModelId;
    if (!poseModels.includes(modelId) || !options.modelIds.includes(modelId)) return null;
    return {modelId, source: isMock && options.source === 'replay' ? 'replay' : 'camera',
      playerXDirection: isMock ? -1 : 1,
      previewSize, framePeriodMs: isMock ? 1000 / 30 : 0,
      releaseMethod, trace: isMock && !!available('visionLab.recordPoseAction')};
  }

  function frameValid(frame, previous) {
    return frame && typeof frame.captureSessionId === 'string' && uuid.test(frame.captureSessionId) &&
      Number.isSafeInteger(frame.id) && frame.id > 0 &&
      Number.isSafeInteger(frame.capturedAtMs) && frame.capturedAtMs >= 0 &&
      Number.isSafeInteger(frame.capturedMonotonicMs) && frame.capturedMonotonicMs >= 0 &&
      frame.coordinateFrame === 'camera-pixel' && frame.mirrored === false &&
      Number.isInteger(frame.width) && Number.isInteger(frame.height) &&
      frame.width > 0 && frame.height > 0 && Math.max(frame.width, frame.height) <= 8192 &&
      (!previous || previous.captureSessionId !== frame.captureSessionId ||
        (frame.id > previous.id && frame.capturedMonotonicMs >= previous.capturedMonotonicMs));
  }

  // 只接受当前能力和严格递增帧对应的结果；同帧预览由其观察 ID 标识。
  function validate(value, expected, previous) {
    const frame = value && value.frame;
    if (!frameValid(frame, previous) || value.camera !== 'face-front' ||
        value.modelId !== expected.modelId || frame.source !== expected.source ||
        value.previewAvailable !== true || typeof value.observationId !== 'string' || !uuid.test(value.observationId) ||
        !Number.isFinite(value.inferenceMs) || value.inferenceMs < 0 ||
        !Array.isArray(value.people) || value.people.length > 10 ||
        !value.people.every(person => person && probability(person.score) &&
          Array.isArray(person.keypoints) && person.keypoints.length === 17 &&
          person.keypoints.every(item => item === null || point(item, frame.width, frame.height)))) {
      throw new Error('姿态结果字段无效或帧已过期');
    }
    return value;
  }

  // 只接受 SDK 公告的同源 JPEG 与约定的缩放尺寸。
  function preview(value, frame, maxDimension, isImageUri) {
    const resource = value && value.resource;
    const side = Math.max(frame.width, frame.height);
    const limit = Math.min(side, maxDimension);
    if (!resource || typeof resource.id !== 'string' || !resource.id || resource.id.length > 128 ||
        resource.mimeType !== 'image/jpeg' || !Number.isInteger(resource.size) ||
        resource.size < 1 || resource.size > 8388608 || !isImageUri(resource.uri) ||
        resource.width !== Math.max(1, Math.floor(frame.width * limit / side)) ||
        resource.height !== Math.max(1, Math.floor(frame.height * limit / side))) {
      throw new Error('预览资源无效或尺寸与姿态帧不一致');
    }
    return resource;
  }

  function visible(point) { return point && point[2] >= visibleScore; }

  // 原图和骨架使用同一个水平变换，使画面方向和玩家横移一致。
  function draw(canvas, image, result, guide, resetCanvas = false, playerXDirection = 1) {
    const width = image ? image.naturalWidth : result.frame.width;
    const height = image ? image.naturalHeight : result.frame.height;
    if (resetCanvas || canvas.width !== width) canvas.width = width;
    if (resetCanvas || canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(playerXDirection, 0, 0, 1, playerXDirection < 0 ? width : 0, 0);
    if (image) ctx.drawImage(image, 0, 0);
    else {
      ctx.fillStyle = '#101d28';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const scale = Math.max(result.frame.width, result.frame.height) / 640;
    ctx.scale(canvas.width / result.frame.width, canvas.height / result.frame.height);
    if (Number.isFinite(guide)) {
      const y = result.frame.height * guide;
      ctx.strokeStyle = '#eef4fa';
      ctx.lineWidth = 4 * scale;
      ctx.lineCap = 'round';
      ctx.setLineDash([12 * scale, 8 * scale]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(result.frame.width, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawKeypoints(ctx, result.people, scale);
  }

  // 结果图按原图比例适配画布，关键点和连线保持与左侧预览一致。
  function drawSkeleton(canvas, result, playerXDirection = 1) {
    const ctx = canvas.getContext('2d');
    const {width, height} = canvas;
    const padding = 8;
    const scale = Math.min((width - 2 * padding) / result.frame.width,
      (height - 2 * padding) / result.frame.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(playerXDirection * scale, 0, 0, scale,
      (width - playerXDirection * scale * result.frame.width) / 2,
      (height - scale * result.frame.height) / 2);
    drawKeypoints(ctx, result.people, 0.58 / scale);
  }

  function drawKeypoints(ctx, people, scale) {
    ctx.lineWidth = 4 * scale;
    ctx.lineCap = 'round';
    people.forEach(person => {
      const points = person.keypoints;
      edges.forEach(([a, b]) => {
        if (!visible(points[a]) || !visible(points[b])) return;
        ctx.strokeStyle = colors.center;
        ctx.beginPath();
        ctx.moveTo(points[a][0], points[a][1]);
        ctx.lineTo(points[b][0], points[b][1]);
        ctx.stroke();
      });
      points.forEach((item, i) => {
        if (!visible(item)) return;
        ctx.fillStyle = i === 0 ? colors.center : i % 2 ? colors.left : colors.right;
        ctx.beginPath();
        ctx.arc(item[0], item[1], 5 * scale, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  // 合并同一帧的落底确认，保留同时确认的其他动作。
  function confirmedActions(armAction, squatConfirmed) {
    if (!squatConfirmed) return armAction ? [armAction] : [];
    return armAction && armAction !== 'drop' ? [armAction, 'drop'] : ['drop'];
  }

  const api = {capabilities, validate, preview, draw, drawSkeleton, visible, confirmedActions};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PoseDemo = api;
}(this));
