const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../timer.js');

test('pause preserves the remaining time and resume honors the new deadline', () => {
  let now = 0;
  const timer = globalThis.PomodoroTimer.create(2000, () => now);
  timer.start();
  now = 500;
  timer.pause();
  now = 3000;
  assert.deepEqual(timer.read(), {remaining: 1500, running: false});
  timer.start();
  now = 3200;
  assert.deepEqual(timer.read(), {remaining: 1300, running: true});
  now = 5000;
  assert.deepEqual(timer.read(), {remaining: 0, running: false});
  timer.reset(5000);
  assert.deepEqual(timer.read(), {remaining: 5000, running: false});
});
