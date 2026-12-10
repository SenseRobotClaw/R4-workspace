/* 上半身动作回归。使用确定的 COCO-17 坐标和采集时间。 */
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {classify, create, selectPlayer} = require('../arm-actions.js');

const arms = {
  neutral: [[350, 250], [250, 250], [350, 262], [250, 262]],
  left: [[409, 160], [250, 250], [472, 163], [250, 262]],
  right: [[350, 250], [191, 160], [350, 262], [128, 163]],
  rotate: [[380, 98], [220, 98], [411, 50], [189, 50]],
  drop: [[355, 230], [243, 222], [326, 207], [276, 199]],
  handsHigh: [[355, 188], [243, 191], [326, 160], [276, 153]],
  handsLow: [[355, 288], [243, 292], [326, 271], [276, 282]],
  handsClose: [[355, 230], [243, 222], [304, 207], [296, 199]],
  handsWide: [[365, 230], [237, 222], [343, 207], [257, 199]],
  elbowsIn: [[331, 230], [268, 222], [326, 207], [276, 199]],
  crossed: [[355, 230], [243, 222], [274, 207], [326, 199]],
  rotateLowering: [[375, 194], [224, 196], [362, 209], [234, 201]],
  leftLowering: [[404, 198], [250, 250], [357, 221], [250, 262]],
  rightLowering: [[350, 250], [196, 198], [350, 262], [243, 221]],
  tee: [[409, 160], [191, 160], [472, 163], [128, 163]],
  bent: [[408, 195], [250, 250], [452, 161], [250, 262]],
  oneUp: [[380, 98], [250, 250], [411, 50], [250, 262]]
};

function person(pose, mirrored = false) {
  const coords = [
    [300, 106], [310, 90], [290, 90], [319, 100], [281, 100], [350, 160], [250, 160],
    ...arms[pose]
  ];
  return {score: 0.95, keypoints: coords.map(([x, y]) => [mirrored ? 640 - x : x, y, 0.9])
    .concat(Array(6).fill(null))};
}

test('严格按人体分数筛选，再按可见肩宽选主人体', () => {
  const small = person('left');
  const large = {...person('right'), score: 0.71};
  large.keypoints[5][0] += 20;
  const threshold = {...person('rotate'), score: 0.70};
  threshold.keypoints[5][0] += 80;
  const selection = selectPlayer([small, large, threshold], 640);
  assert.deepEqual(selection.people, [small, large]);
  assert.equal(selection.person, large);
  assert.equal(selectPlayer([threshold], 640).person, null);
  assert.equal(selectPlayer([small, person('right')], 640).person, small);
  large.keypoints[5][2] = 0.40;
  assert.equal(selectPlayer([small, large], 640).person, small);
  small.keypoints[5] = null;
  assert.equal(selectPlayer([small, large], 640).person, null);
});

function observed(action) { return classify([person(action)], 640, -1); }

function arm(controller, start) {
  controller.observe(observed('neutral'), start);
  controller.observe(observed('neutral'), start + 120);
}

test('PC 与 R4 使用各自的画面方向映射左右平伸，旋转和落底保持一致', () => {
  for (const action of ['left', 'right', 'rotate', 'drop']) {
    assert.equal(observed(action).action, action);
    assert.equal(classify([person(action, true)], 640, 1).action, action);
    const reversed = action === 'left' ? 'right' : action === 'right' ? 'left' : action;
    assert.equal(classify([person(action)], 640, 1).action, reversed);
  }
  assert.equal(observed('neutral').neutral, true);
});

test('T 形、单手举高、弯肘、多人及低分手腕均被拒绝', () => {
  assert.match(observed('tee').reason, /放下另一只/);
  assert.equal(observed('oneUp').action, null);
  assert.match(observed('bent').reason, /左肘尚未伸直/);
  assert.match(classify([person('left'), person('drop')], 640, -1).reason, /多人/);
  const occluded = person('drop');
  occluded.keypoints[9][2] = 0.2;
  assert.match(classify([occluded], 640, -1).reason, /未看清左腕/);
});

test('先放下双臂才允许触发，平伸后按采集时间连发', () => {
  const control = create();
  const left = observed('left');
  assert.equal(control.observe(left, 20).confirmed, null);
  arm(control, 30);
  assert.equal(control.observe(left, 200).confirmed, null);
  assert.equal(control.observe(left, 349).confirmed, null);
  assert.equal(control.observe(left, 350).confirmed, 'left');
  assert.equal(control.observe(left, 620).confirmed, null);
  assert.equal(control.observe(left, 670).confirmed, 'left');
  assert.equal(control.observe(left, 850).confirmed, 'left');
});

test('平伸过渡到 V 时清除横移，不把举起或放下双手当作落底', () => {
  const control = create();
  arm(control, 0);
  assert.equal(control.observe(observed('left'), 150).confirmed, null);
  assert.equal(control.observe(observed('tee'), 240).confirmed, null);
  assert.equal(control.observe(observed('rotate'), 330).confirmed, null);
  assert.equal(control.observe(observed('rotate'), 550).confirmed, 'rotate');
  assert.equal(control.observe(observed('tee'), 625).confirmed, null);
  assert.equal(control.observe(observed('neutral'), 700).confirmed, null);
  assert.equal(control.observe(observed('neutral'), 825).confirmed, null);
});

test('V 和胸前合拢单次确认，持续保持或短暂失去关键点均不会解锁', () => {
  for (const action of ['rotate', 'drop']) {
    const control = create();
    arm(control, 0);
    const pose = observed(action);
    assert.equal(control.observe(pose, 200).confirmed, null);
    const hold = action === 'drop' ? 250 : 220;
    assert.equal(control.observe(pose, 199 + hold).confirmed, null);
    assert.equal(control.observe(pose, 200 + hold).confirmed, action);
    assert.equal(control.observe(pose, 650).confirmed, null);
    assert.equal(control.observe(classify([], 640, -1), 750).confirmed, null);
    assert.equal(control.observe(pose, 890).confirmed, null);
    arm(control, 1000);
    assert.equal(control.observe(pose, 1150).confirmed, null);
    assert.equal(control.observe(pose, 1150 + hold).confirmed, action);
  }
});

test('中断或停止清除旧候选，恢复后先放下双臂', () => {
  const control = create();
  arm(control, 0);
  const right = observed('right');
  assert.equal(control.observe(right, 200).confirmed, null);
  assert.match(control.observe(right, 600).reason, /先放下双臂/);
  arm(control, 700);
  assert.equal(control.observe(right, 850).confirmed, null);
  assert.equal(control.observe(right, 1000).confirmed, 'right');
  control.reset();
  assert.match(control.observe(right, 1100).reason, /先放下双臂/);
});

test('胸前合拢分别报告高度、间距和向内收拢不足，交叉不能落底', () => {
  for (const [pose, reason] of Object.entries({
    handsHigh: /手太高/, handsLow: /手太低/, handsClose: /太近/,
    handsWide: /太远/, elbowsIn: /向内收拢/, crossed: /太近/
  })) {
    assert.equal(observed(pose).action, null);
    assert.match(observed(pose).reason, reason);
  }
});

test('旋转后放手和单臂平伸后收手不产生落底候选', () => {
  for (const [from, lowering, hold] of [['rotate', 'rotateLowering', 220], ['left', 'leftLowering', 150],
    ['right', 'rightLowering', 150]]) {
    const control = create();
    arm(control, 0);
    control.observe(observed(from), 150);
    assert.equal(control.observe(observed(from), 150 + hold).confirmed, from);
    assert.notEqual(observed(lowering).action, 'drop');
    assert.equal(control.observe(observed(lowering), 450).confirmed, null);
    assert.equal(control.observe(observed(lowering), 710).confirmed, null);
    assert.equal(control.observe(observed('neutral'), 800).confirmed, null);
    assert.equal(control.observe(observed('neutral'), 930).confirmed, null);
  }
});

function wristGap(pose = 'drop', both = false) {
  const sample = person(pose);
  sample.keypoints[9] = null;
  if (both) sample.keypoints[10][2] = 0.42;
  return classify([sample], 640, -1);
}

test('复位后 200 ms 内丢腕保留资格，恢复双腕后重新完整保持 250 ms', () => {
  const control = create();
  arm(control, 0);
  const drop = observed('drop');
  control.observe(drop, 150);
  control.observe(drop, 260);
  const gap = wristGap('drop', true);
  assert.equal(gap.action, null);
  assert.match(control.observe(gap, 300).reason, /暂时保留复位/);
  assert.equal(control.observe(gap, 400).confirmed, null);
  assert.match(control.observe(drop, 500).reason, /保持双手合拢/);
  assert.equal(control.observe(drop, 749).confirmed, null);
  assert.equal(control.observe(drop, 750).confirmed, 'drop');
  assert.equal(control.observe(drop, 1000).confirmed, null);
});

test('丢腕超出 200 ms 后即使直接恢复也须重新复位', () => {
  const control = create();
  arm(control, 0);
  const drop = observed('drop');
  control.observe(wristGap(), 150);
  assert.match(control.observe(drop, 351).reason, /请先放下双臂/);
  assert.equal(control.observe(drop, 601).confirmed, null);
  arm(control, 650);
  control.observe(drop, 800);
  assert.equal(control.observe(drop, 1050).confirmed, 'drop');
});

test('丢腕不能代替初次复位或解除已触发的落底锁', () => {
  const control = create();
  const drop = observed('drop');
  assert.doesNotMatch(control.observe(wristGap('neutral'), 0).reason, /保留复位/);
  assert.match(control.observe(drop, 200).reason, /先放下双臂/);
  arm(control, 250);
  control.observe(drop, 400);
  assert.equal(control.observe(drop, 650).confirmed, 'drop');
  assert.doesNotMatch(control.observe(wristGap('neutral'), 710).reason, /保留复位/);
  assert.match(control.observe(drop, 800).reason, /已触发一次/);
  assert.equal(control.observe(drop, 1050).confirmed, null);
});

test('肘点丢失或多人入镜立即取消资格，恢复后须放下双臂', () => {
  const missingElbow = person('drop');
  missingElbow.keypoints[7] = null;
  missingElbow.keypoints[9] = null;
  for (const invalid of [classify([missingElbow], 640, -1),
    classify([person('drop'), person('neutral')], 640, -1), classify([], 640, -1)]) {
    const control = create();
    arm(control, 0);
    assert.doesNotMatch(control.observe(invalid, 150).reason, /保留复位/);
    assert.match(control.observe(observed('drop'), 200).reason, /先放下双臂/);
  }
});
