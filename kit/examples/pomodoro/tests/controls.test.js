'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const controls = require('../controls.js');

function state(phase, confirmStopAt) {
  return {phase, confirmStopAt: confirmStopAt || 0};
}

function press(current, key, now) {
  return controls.handleKey(current, key, now);
}

test('空闲态方向键换档，OK 开始', () => {
  assert.deepEqual(press(state('idle'), 'ArrowLeft', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'step-back'});
  assert.deepEqual(press(state('idle'), 'ArrowUp', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'step-back'});
  assert.deepEqual(press(state('idle'), 'ArrowRight', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'step-forward'});
  assert.deepEqual(press(state('idle'), 'ArrowDown', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'step-forward'});
  assert.deepEqual(press(state('idle'), 'Enter', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'start'});
  assert.deepEqual(press(state('idle'), 'PlaceConfirm', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'start'});
  assert.deepEqual(press(state('idle'), 'Back', 1000),
    {phase: 'idle', confirmStopAt: 0, effect: 'ignore'});
});

test('计时中 OK 暂停，方向键不改变时长', () => {
  assert.deepEqual(press(state('running'), 'Enter', 1000),
    {phase: 'running', confirmStopAt: 0, effect: 'pause'});
  assert.deepEqual(press(state('running'), 'ArrowRight', 1000),
    {phase: 'running', confirmStopAt: 0, effect: 'ignore'});
});

test('计时中 Back 先进入结束确认窗口', () => {
  const armed = press(state('running'), 'Back', 1000);
  assert.equal(armed.effect, 'arm-stop');
  assert.equal(armed.confirmStopAt, 1000 + controls.STOP_CONFIRM_MS);
});

test('确认窗口内 OK 结束本轮，Back 撤销', () => {
  const armed = state('running', 4000);
  assert.deepEqual(press(armed, 'Enter', 2000),
    {phase: 'running', confirmStopAt: 0, effect: 'stop'});
  assert.deepEqual(press(armed, 'Back', 2000),
    {phase: 'running', confirmStopAt: 0, effect: 'dismiss-stop'});
  assert.deepEqual(press(armed, 'ArrowLeft', 2000),
    {phase: 'running', confirmStopAt: 4000, effect: 'ignore'});
});

test('确认窗口过期后回到常规按键含义', () => {
  const expired = press(state('running', 1500), 'Enter', 3000);
  assert.equal(expired.effect, 'pause');
  assert.equal(expired.confirmStopAt, 0);
});

test('暂停态 OK 继续，Back 同样需要确认', () => {
  assert.deepEqual(press(state('paused'), 'Enter', 1000),
    {phase: 'paused', confirmStopAt: 0, effect: 'resume'});
  assert.equal(press(state('paused'), 'Back', 1000).effect, 'arm-stop');
});

test('完成态 OK 再来一次，Back 返回空闲', () => {
  assert.deepEqual(press(state('finished'), 'Enter', 1000),
    {phase: 'finished', confirmStopAt: 0, effect: 'restart'});
  assert.deepEqual(press(state('finished'), 'Back', 1000),
    {phase: 'finished', confirmStopAt: 0, effect: 'back-to-idle'});
  assert.deepEqual(press(state('finished'), 'ArrowRight', 1000),
    {phase: 'finished', confirmStopAt: 0, effect: 'ignore'});
});

test('未知按键与空格键按 OK 处理', () => {
  assert.equal(press(state('running'), ' ', 1000).effect, 'pause');
  assert.equal(press(state('running'), 'Home', 1000).effect, 'ignore');
});
