const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const Game = require('../game.js');

test('footer tracks gameplay and background pause without changing the game controls', () => {
  const elements = new Map();
  function element() { return {textContent:'',dataset:{},width:200,height:400,focus() {},
    getContext:() => ({clearRect() {},fillRect() {}})}; }
  const document = {querySelector: () => element(), getElementById(id) {
    if (!elements.has(id)) elements.set(id,element()); return elements.get(id);
  }};
  let game, transition, key;
  class CapturedGame extends Game { constructor(...args) { super(...args); game=this; } }
  const page = {listen:(target,event,fn) => {target[event]=fn;}, interval() {},
    onTransition:fn => {transition=fn;}};
  const i18n = {text: zh => zh, mount: options => options.onChange(),
    handleKey: () => false, bindDevice: async () => {}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../app.js'),'utf8'), {
    TetrisGame:CapturedGame,document,window:{R4I18n:i18n,qt:{webChannelTransport:{}}},
    AppLifecycle:{page:() => page,connect:options => {key=options.onKey;return Promise.resolve({});}}
  });
  const hint=document.getElementById('key-hint'), button=document.getElementById('run');
  assert.match(hint.textContent,/开始/);
  key('Enter');assert.equal(game.phase,'running');assert.match(hint.textContent,/旋转/);
  transition('background',{foreground:false});
  assert.equal(game.phase,'paused');assert.match(hint.textContent,/继续/);
  button.click();assert.equal(game.phase,'running');
  key('Back');assert.equal(game.phase,'paused');
  game.phase='gameover';key('Back');assert.match(hint.textContent,/再来一局/);
  key('Enter');assert.equal(game.phase,'running');
  document.getElementById('reset').click();
  assert.equal(game.phase,'ready');assert.equal(game.lines,0);assert.match(hint.textContent,/开始/);
});
