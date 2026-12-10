/* 固定 SDK 姿态能力、帧身份和同帧预览的消费行为。 */
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {capabilities, validate, preview, visible, confirmedActions, draw, drawSkeleton} = require('../pose.js');
const {squatLine} = require('../squat.js');

const expected = {modelId: 'yolov8n-pose', source: 'camera'};
const observe = 'vision.observePose';
const release = 'vision.releaseGestureCamera';
const getPreview = 'vision.getObservationPreview';
const trace = 'visionLab.recordPoseAction';
const id = 'a'.repeat(32);

test('浅蹲和合拢确认同一落底动作，同帧合并且保留其他确认', () => {
  assert.deepEqual(confirmedActions(null, false), []);
  assert.deepEqual(confirmedActions(null, true), ['drop']);
  assert.deepEqual(confirmedActions('drop', false), ['drop']);
  assert.deepEqual(confirmedActions('drop', true), ['drop']);
  assert.deepEqual(confirmedActions('rotate', false), ['rotate']);
  assert.deepEqual(confirmedActions('left', true), ['left', 'drop']);
});

test('等尺寸预览复用画布并重置变换，尺寸变化或对照模式才写入尺寸', () => {
  const writes = [];
  const transforms = [];
  const canvas = {
    get width() { return this.w; },
    set width(value) { this.w = value; writes.push(['width', value]); },
    get height() { return this.h; },
    set height(value) { this.h = value; writes.push(['height', value]); },
    getContext: () => ({
      setTransform: (...values) => transforms.push(values),
      drawImage() {}, scale() {}
    })
  };
  const result = {frame: {width: 1088, height: 1920}, people: []};
  const image = {naturalWidth: 272, naturalHeight: 480};
  draw(canvas, image, result);
  draw(canvas, image, result);
  assert.deepEqual(writes, [['width', 272], ['height', 480]]);
  assert.deepEqual(transforms, Array.from({length: 2}, () => [1, 0, 0, 1, 0, 0]));
  draw(canvas, {...image, naturalHeight: 360}, result);
  draw(canvas, image, result, null, true);
  assert.deepEqual(writes.slice(2), [['height', 360], ['width', 272], ['height', 480]]);
});

test('预览和骨架使用各采集端的同一个玩家横向变换', () => {
  const positions = [];
  let origin;
  let xScale;
  const canvas = {getContext: () => ({
    setTransform(a, b, c, d, x) { xScale = a; origin = x; },
    drawImage(image) { positions.push(origin + image.markerX * xScale); },
    scale(x) { xScale *= x; },
    beginPath() {}, fill() {},
    arc(x) { positions.push(origin + x * xScale); }
  })};
  const cap = directory();
  for (const [mode, x] of [['mock', 40], ['local', 600], ['remote', 600]]) {
    cap.runtimeMode = mode;
    const image = {naturalWidth: 64, naturalHeight: 48, markerX: x / 10};
    const result = {frame: {width: 640, height: 480},
      people: [{keypoints: [[x, 35, 0.9], ...Array(16).fill(null)]}]};
    draw(canvas, image, result, null, false, capabilities(cap).playerXDirection);
  }
  assert.deepEqual(positions, [60, 60, 60, 60, 60, 60]);
});

test('骨架结果图保持原图比例和左右方向，只连接可见关键点并清除上一帧', () => {
  const transforms = [];
  const strokes = [];
  const points = [];
  const ctx = {
    setTransform: (...values) => transforms.push(values),
    clearRect: (...values) => strokes.push(values),
    beginPath() {}, fill() {}, stroke() {},
    moveTo: (...values) => strokes.push(values),
    lineTo: (...values) => strokes.push(values),
    arc: (x, y) => points.push([x, y])
  };
  const canvas = {width: 360, height: 216, getContext: () => ctx};
  const result = {frame: {width: 100, height: 200},
    people: [{keypoints: [[20, 40, 0.8], [30, 30, 0.9], [10, 30, 0.2], ...Array(14).fill(null)]}]};
  drawSkeleton(canvas, result, -1);
  assert.deepEqual(transforms, [[1, 0, 0, 1, 0, 0], [-1, 0, 0, 1, 230, 8]]);
  assert.deepEqual(strokes, [[0, 0, 360, 216], [20, 40], [30, 30]]);
  assert.deepEqual(points, [[20, 40], [30, 30]]);

  drawSkeleton(canvas, {...result, people: []});
  assert.deepEqual(strokes.at(-1), [0, 0, 360, 216]);
  assert.equal(points.length, 2);
});

function capability(name, options = {}) {
  return {name, available: true, permission: 'vision.observe', version: '1.0', actions: [name], options};
}

test('竖屏原图缩放为预览后，浅蹲线经过画面正中', () => {
  const positions = [];
  const canvas = {getContext: () => ({
    setTransform() {}, drawImage() {}, scale() {}, setLineDash() {}, beginPath() {}, stroke() {},
    moveTo: (x, y) => positions.push([x, y]), lineTo: (x, y) => positions.push([x, y])
  })};
  draw(canvas, {naturalWidth: 272, naturalHeight: 480},
    {frame: {width: 1088, height: 1920}, people: []}, squatLine);
  assert.deepEqual(positions, [[0, 960], [1088, 960]]);
});

function directory() {
  return {runtimeMode: 'mock', capabilities: [
    capability(observe, {
      cameras: ['face-front'], coordinateFrame: 'camera-pixel', keypointLayout: 'coco-17',
      landmarkCount: 17, maxPeople: 10, modelIds: [expected.modelId], defaultModelId: expected.modelId,
      inputPreviewAvailable: true, inputPreviewMode: 'input-jpeg', previewMethod: getPreview, releaseMethod: release
    }),
    capability(getPreview, {modes: ['input-jpeg'], maxDimension: {minimum: 320, maximum: 1920, modes: ['input-jpeg']}}),
    capability(release),
    capability(trace)
  ]};
}

function frame() {
  return {
    camera: 'face-front', modelId: expected.modelId, inferenceMs: 25,
    frame: {id: 7, captureSessionId: id, capturedAtMs: 1000, capturedMonotonicMs: 5000,
      width: 1280, height: 960, coordinateFrame: 'camera-pixel', mirrored: false, source: expected.source},
    previewAvailable: true, observationId: id,
    people: [{score: 0.8, keypoints: Array.from({length: 17}, () => [10, 20, 0.9])}]
  };
}

test('从 SDK 公告的姿态、预览和释放能力选择配置，诊断仅在 PC Mock 生效', () => {
  assert.deepEqual(capabilities(directory()), {...expected, playerXDirection: -1, previewSize: 720, framePeriodMs: 1000 / 30,
    releaseMethod: release, trace: true});
  const cap = directory();
  cap.capabilities[0].options.source = 'replay';
  assert.equal(capabilities(cap).source, 'replay');
  cap.capabilities[1].options.maxDimension.maximum = 480;
  assert.equal(capabilities(cap), null);
  for (const mode of ['local', 'remote']) {
    cap.runtimeMode = mode;
    assert.deepEqual(capabilities(cap), {...expected, playerXDirection: 1, previewSize: 480, framePeriodMs: 0,
      releaseMethod: release, trace: false});
  }
  cap.capabilities[2].available = false;
  assert.equal(capabilities(cap), null);
});

test('PC 使用公告的默认模型，设备优先使用 RTMO-s', () => {
  const cap = directory();
  const options = cap.capabilities[0].options;
  options.defaultModelId = 'rtmo-s';
  options.modelIds = ['rtmo-s', 'yolov8n-pose'];
  const config = capabilities(cap);
  assert.equal(config.modelId, 'rtmo-s');
  const result = {...frame(), modelId: 'rtmo-s'};
  assert.equal(validate(result, config), result);
  assert.throws(() => validate(frame(), config));
  options.modelIds = ['rtmo-s'];
  assert.equal(capabilities(cap).modelId, 'rtmo-s');
  options.defaultModelId = 'rtmo-t';
  assert.equal(capabilities(cap), null);
  options.defaultModelId = 'rtmo-s';
  for (const mode of ['local', 'remote']) {
    cap.runtimeMode = mode;
    options.modelIds = ['rtmo-s', expected.modelId];
    assert.equal(capabilities(cap).modelId, 'rtmo-s');
    options.modelIds = ['rtmo-s'];
    assert.equal(capabilities(cap).modelId, 'rtmo-s');
    options.modelIds = [expected.modelId];
    assert.equal(capabilities(cap).modelId, expected.modelId);
  }
});

test('同帧结果接受 17 个关键点槽位、缺失点和无人帧', () => {
  const result = frame();
  result.people[0].keypoints[3] = null;
  result.people[0].keypoints[4][2] = 0.1;
  assert.equal(validate(result, expected), result);
  assert.equal(result.people[0].keypoints.filter(visible).length, 15);
  result.people = [];
  assert.deepEqual(validate(result, expected).people, []);
});

test('按会话和单调时间丢弃乱序帧，并接受新会话首帧', () => {
  const result = frame();
  assert.throws(() => validate(result, expected, {...result.frame}));
  assert.throws(() => validate(result, expected, {...result.frame, id: 6, capturedMonotonicMs: 5001}));
  assert.equal(validate(result, expected, {...result.frame, captureSessionId: 'b'.repeat(32), id: 100}), result);
  assert.throws(() => validate({...result, frame: {...result.frame, mirrored: true}}, expected));
  assert.throws(() => validate({...result, modelId: 'other'}, expected));
  assert.throws(() => validate({...result, observationId: 'bad'}, expected));
});

test('拒绝越界、非有限、错误置信度和错误槽位数', () => {
  for (const invalid of [[1280, 0, 0.8], [0, -1, 0.8], [NaN, 0, 0.8], [0, 0, 1.1], [0, 0]]) {
    const result = frame();
    result.people[0].keypoints[0] = invalid;
    assert.throws(() => validate(result, expected));
  }
  const result = frame();
  result.people[0].keypoints.pop();
  assert.throws(() => validate(result, expected));
});

test('同帧预览接受 SDK 的缩放 JPEG，拒绝异源和错尺寸结果', () => {
  const allowedUri = uri => uri === '/sdk/image.jpg';
  const resource = {id, uri: '/sdk/image.jpg', mimeType: 'image/jpeg', size: 1200, width: 720, height: 540};
  assert.equal(preview({resource}, frame().frame, 720, allowedUri), resource);
  assert.throws(() => preview({resource: {...resource, height: 539}}, frame().frame, 720, allowedUri));
  assert.throws(() => preview({resource: {...resource, uri: 'https://example.net/image.jpg'}},
    frame().frame, 720, allowedUri));
});
