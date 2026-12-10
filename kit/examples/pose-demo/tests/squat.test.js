'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const squatProbe = require('../squat.js');

function frame(control, capturedMonotonicMs, ys, extra = []) {
  const keypoints = Array(17).fill(null);
  if (ys) {
    ys.forEach((y, i) => {
      if (y !== null) keypoints[i + 1] = [280 + 15 * i, y, 0.95];
    });
  }
  return control.observe({width: 640, height: 480, capturedMonotonicMs}, [{score: 0.95, keypoints}, ...extra]);
}

test('眼耳点低于 50% 中线才单发，站直两帧后再次落底，鼻尖和肩点可缺失', () => {
  const control = squatProbe.create();
  const standing = [216, 221, 225];
  const down = [248, 251];
  assert.equal(frame(control, 0, down).confirmed, false);
  assert.equal(frame(control, 120, down).confirmed, false);
  assert.equal(frame(control, 240, standing).rearmed, false);
  assert.equal(frame(control, 360, standing).rearmed, true);
  assert.equal(frame(control, 480, [240, 251, 255]).confirmed, false);
  assert.equal(frame(control, 600, [240, 251, 255]).confirmed, false);
  assert.equal(frame(control, 720, [248, 232, 255]).confirmed, false);
  const firstDown = frame(control, 840, down);
  assert.equal(firstDown.down, true);
  assert.equal(firstDown.confirmed, false);
  assert.equal(frame(control, 960, down).confirmed, true);
  const holding = frame(control, 1080, down);
  assert.equal(holding.down, true);
  assert.equal(holding.confirmed, false);
  const standingAgain = frame(control, 1200, standing);
  assert.equal(standingAgain.down, false);
  assert.equal(standingAgain.rearmed, false);
  assert.equal(frame(control, 1320, null).rearmed, false);
  assert.equal(frame(control, 1440, standing).rearmed, false);
  assert.equal(frame(control, 1560, standing).rearmed, true);
  assert.equal(frame(control, 1680, down).confirmed, false);
  assert.equal(frame(control, 1800, down).confirmed, true);
});

test('过期或不连续帧打断浅蹲确认', () => {
  const control = squatProbe.create();
  frame(control, 0, [216, 221, 225]);
  frame(control, 120, [216, 221, 225]);
  frame(control, 240, [248, 251, 255]);
  control.interrupt();
  assert.equal(frame(control, 360, [248, 251, 255]).confirmed, false);
  assert.equal(frame(control, 1160, [248, 251, 255]).confirmed, false);
  assert.equal(frame(control, 1280, [248, 251, 255]).confirmed, true);
});

test('第二个人体即使分数较低也中断浅蹲确认', () => {
  const control = squatProbe.create();
  const standing = [216, 221, 225];
  const down = [248, 251, 255];
  const crowd = [{score: 0.55, keypoints: Array(17).fill(null)}];
  frame(control, 0, standing);
  assert.equal(frame(control, 120, standing).rearmed, true);
  assert.equal(frame(control, 240, down).confirmed, false);
  assert.equal(frame(control, 360, down, crowd).confirmed, false);
  assert.equal(frame(control, 480, down, crowd).confirmed, false);
  assert.equal(frame(control, 600, down).confirmed, false);
  assert.equal(frame(control, 720, down).confirmed, true);
});

test('确认浅蹲后头部点不足只提示追踪中断，起身后清除提示', () => {
  const control = squatProbe.create();
  const standing = [216, 221, 225];
  const down = [248, 251, 255];
  frame(control, 0, standing);
  frame(control, 120, standing);
  assert.equal(frame(control, 240, [253, null, null]).trackingLost, false);
  frame(control, 360, down);
  assert.equal(frame(control, 480, down).confirmed, true);
  assert.equal(frame(control, 600, down).reason, '浅蹲保持中');
  for (const [at, ys] of [[720, [268, null, null]], [840, null]]) {
    const lost = frame(control, at, ys);
    assert.equal(lost.trackingLost, true);
    assert.equal(lost.confirmed, false);
  }
  assert.equal(frame(control, 960, [216, null, null]).trackingLost, false);
  assert.equal(frame(control, 1080, null).trackingLost, false);
});
