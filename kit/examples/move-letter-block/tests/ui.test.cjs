const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('footer follows task state and never offers retry after an unknown outcome', async () => {
  const elements = new Map();
  function element() { return {textContent:'', dataset:{}, style:{}, disabled:false,
    addEventListener(name, fn) { this[name] = fn; }, appendChild() {}, focus() {}}; }
  const doc = {hidden:false, getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }, createElement:element};
  let release;
  let next = 'verified';
  const board = {reset:async () => {}, observe:async () => ({tiles:[]})};
  const i18n = {text: zh => zh, set: (target, zh) => { target.textContent = zh; },
    mount() {}, handleKey() { return false; }};
  const context = {document:doc, window:{R4I18n:i18n}, console:{warn() {}},
    fetch:async () => ({ok:false}),
    AppLifecycle:{page:() => ({generation:() => 0, isCurrent:() => true, listen() {}})},
    LetterSimulation:{preview:() => board},
    LetterTask:{target:[6,6],targetLabel:'(6,6)',run:() => new Promise(resolve => {
      release = () => resolve({state:next,message:next});
    })}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../app.js'),'utf8'), context);
  await new Promise(setImmediate);
  const hint = doc.getElementById('key-hint'), button = doc.getElementById('run');
  assert.match(hint.textContent, /开始/);
  for (const state of ['verified','occupied','blocked','unknown']) {
    next = state;
    const running = button.click();
    assert.match(hint.textContent, /正在执行/);
    assert.equal(button.disabled,true);
    await new Promise(setImmediate);
    release(); await running;
    assert.match(hint.textContent, new RegExp({verified:'已完成复核',occupied:'目标已占用',blocked:'已暂停',unknown:'已禁用重试'}[state]));
  }
  assert.equal(button.disabled,true);
  assert.equal(doc.getElementById('scenario').disabled,true);
  await button.click();
  assert.match(hint.textContent,/已禁用重试/);
});
