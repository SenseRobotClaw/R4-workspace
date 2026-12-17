const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('device OK shares the button path and a lost speech result prevents replay', async () => {
  const nodes = new Map();
  function element() { return {textContent:'',dataset:{},disabled:false,children:[],
    appendChild(child) { this.children.push(child); }, focus() {}, click() { return this.handler(); }}; }
  const document = {hidden:false,createElement:element,getElementById(id) {
    if (!nodes.has(id)) nodes.set(id,element()); return nodes.get(id);
  }};
  let onKey, resolveCall, rejectCall, calls=0;
  const page = {isDisposed:() => false,generation:() => 0,isCurrent:() => true,
    listen:(target,event,fn) => { target.handler=fn; }};
  const shell = {page:() => page, connect:async options => {
    onKey=options.onKey;
    return {device:{getCapabilities:async () => ({capabilities:[{available:true,actions:['tts.speak']}]})},
      invoke:async method => { assert.equal(method,'tts.speak'); calls++;
        return new Promise((resolve,reject) => { resolveCall=resolve;rejectCall=reject; }); }};
  },setStatus:(target,message,state) => {target.textContent=message;target.dataset.state=state;},
  showError:(target,error) => {target.textContent=error.message;}};
  const i18n = {text: zh => zh, set: (target, zh) => { target.textContent = zh; },
    mount() {}, handleKey() { return false; }, bindDevice: async () => {}};
  const window = {R4AppShell:shell,R4I18n:i18n,ProbeActions:{'tts.speak':['播报示例',{text:'你好，我是 R4。'}]}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../capability-probe.js'),'utf8'), {window,R4AppShell:shell,document});
  await new Promise(setImmediate);
  const button=document.getElementById('actions').children[0];
  onKey('Enter');onKey('Enter');
  assert.equal(calls,1); assert.equal(button.disabled,true);
  assert.match(document.getElementById('key-hint').textContent,/进行中/);
  resolveCall({completed:true}); await new Promise(setImmediate);
  assert.equal(button.disabled,false);
  onKey('Enter'); assert.equal(calls,2);
  rejectCall(new Error('TIMEOUT')); await new Promise(setImmediate);
  assert.equal(button.disabled,true);
  onKey('Enter'); assert.equal(calls,2);
  assert.match(document.getElementById('key-hint').textContent,/已禁用重播/);
});
