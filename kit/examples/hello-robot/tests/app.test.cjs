const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');

test('an unavailable simulation capability leaves the home control disabled', async () => {
  const home = {disabled: true};
  const status = {};
  const sdk = {device: {getCapabilities: async () => ({runtimeMode: 'sim', capabilities: []})}};
  vm.runInNewContext(readFileSync('app.js', 'utf8'), {
    document: {getElementById: (id) => id === 'home' ? home : status},
    AppLifecycle: {connect: async () => sdk},
  });
  await new Promise(setImmediate);
  assert.equal(home.disabled, true);
  assert.match(status.textContent, /未公告/);
});
