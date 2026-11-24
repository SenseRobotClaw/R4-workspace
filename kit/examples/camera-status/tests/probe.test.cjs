const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {allows, replyStatus} = require('../capability-probe.js');

test('each example action requires its method to be available in the announcement', () => {
  const context = {window: {}};
  vm.runInNewContext(readFileSync('actions.js', 'utf8'), context);
  for (const method of Object.keys(context.window.ProbeActions)) {
    assert.equal(allows({capabilities: [{available: false, actions: [method]}]}, method), false);
    assert.equal(allows({capabilities: [{available: true, actions: [method]}]}, method), true);
  }
  assert.match(replyStatus('tts.speak', {completed: true}), /现场确认/);
  assert.match(replyStatus('tts.speak', {}), /未知/);
});
