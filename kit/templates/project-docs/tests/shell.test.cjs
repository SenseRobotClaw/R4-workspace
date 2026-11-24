const {test} = require('node:test');
const assert = require('node:assert/strict');
const {existsSync, readFileSync} = require('node:fs');
const vm = require('node:vm');

test('the shell preserves the reported safe area and labels unknown outcomes', () => {
  const mode = existsSync('app-shell.js') ? 'app-shell.js' : 'public/app-shell.js';
  const context = {console: {warn() {}}};
  vm.runInNewContext(readFileSync(mode, 'utf8'), context);
  const values = {};
  context.R4AppShell.setSafeArea({safeArea: {top: 12, left: -5}}, {
    setProperty(key, value) { values[key] = value; },
  });
  assert.equal(values['--safe-top'], '12px');
  assert.equal(values['--safe-left'], '0px');
  const status = {dataset: {}};
  context.R4AppShell.showError(status, {code: 'TIMEOUT'}, true);
  assert.equal(status.dataset.state, 'unknown');
  assert.match(status.textContent, /结果未知/);
});
