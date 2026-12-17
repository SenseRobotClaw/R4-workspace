const assert = require('node:assert/strict');
const test = require('node:test');
const {initialLanguage, messages} = require('../messages.js');

test('a saved locale wins over browser preferences, with English as the fallback', () => {
  assert.equal(initialLanguage('zh-CN', ['en-US']), 'zh-CN');
  assert.equal(initialLanguage('en', ['zh-Hans-CN']), 'en');
  assert.equal(initialLanguage('invalid', ['fr-FR', 'zh-Hans-CN', 'en-US']), 'zh-CN');
  assert.equal(initialLanguage(null, ['fr-FR', 'en-GB', 'zh-CN']), 'en');
  assert.equal(initialLanguage(null, ['de-DE']), 'en');
});

test('both languages cover every static string and timer state', () => {
  function keys(dictionary) {
    return Object.keys(dictionary).sort().flatMap(key =>
      typeof dictionary[key] === 'object'
        ? keys(dictionary[key]).map(child => key + '.' + child)
        : [key]);
  }
  assert.deepEqual(keys(messages.en), keys(messages['zh-CN']));
  for (const dictionary of Object.values(messages)) {
    assert.match(dictionary.minutes, /\{value\}/);
    for (const phase of ['idle', 'running', 'paused', 'finished']) {
      assert(dictionary.status[phase]);
      assert(dictionary.hint[phase]);
      assert(dictionary.action[phase]);
    }
  }
});
