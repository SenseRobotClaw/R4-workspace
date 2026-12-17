// 职责：用真实公开契约样例和可控异步 transport 验证参数、串行请求及生命周期。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gesture.js');
const App = require('../app.js');
const fs = require('node:fs');
const path = require('node:path');
const methods = require('./fixtures/gesture-methods.json');
const clone = value => JSON.parse(JSON.stringify(value));
function catalog(visualization = true) {
  const value = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/capabilities.json')));
  value.capabilities = value.capabilities.filter(item => visualization || item.name !== 'vision.observationPreview');
  return value;
}
function fixture(invoke, caps = catalog()) {
  const calls = [];
  const displays = [];
  const statuses = [];
  const jobs = new Map();
  const delays = [];
  let connections = 0;
  let nextJob = 0;
  let imageFailure = null;
  let imagePending = null;
  const sdk = {device:{getCapabilities:async () => caps},navigation:{showLauncher:async () => true},invoke:async (method, params) => {
    calls.push({method,params}); return invoke(method,params);
  }};
  const view = {render:() => {},clear:() => displays.push('clear'),result:value => displays.push(value),status:(message,error) => statuses.push({message,error}),image:async r => { if (imageFailure) throw imageFailure; if (imagePending) await imagePending; displays.push(r); }};
  const app = App.create({view,connect:async () => { connections++; return sdk; },visualize:() => true,schedule:(fn,delay) => { delays.push(delay); jobs.set(++nextJob,fn); return nextJob; },cancel:id => jobs.delete(id)});
  return {app,calls,displays,statuses,jobs,delays,connections:() => connections,imageFailure:error => { imageFailure = error; },imageDelay:promise => { imagePending = promise; }};
}
const frame = () => G.demo(0);
const visual = () => Object.assign(frame(), {previewAvailable:true,observationId:'a'.repeat(32)});
const resource = () => ({resource:{id:'resource-1',uri:'/_sdk/images/fixture-resource-1.jpg',mimeType:'image/jpeg',width:960,height:640,size:1024}});

test('真实能力目录、公开响应样例及四类演示手势通过校验', () => {
  assert.equal(G.capabilities(catalog()).visualization, true);
  assert.equal(G.capabilities(catalog(false)).visualization, false);
  const example = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/gestures.json')));
  assert.equal(G.result(example), example);
  for (let i = 0; i < 4; i++) assert.equal(G.result(G.demo(i)).hands[0].gesture, Object.keys(G.labels)[i]);
  const blank = frame(); blank.hands = []; assert.deepEqual(G.result(blank).hands, []);
  const invalid = frame().hands[0]; invalid.valid = false; invalid.gesture = invalid.extendedCount = invalid.extendedFingers = null;
  const value = frame(); value.hands = [invalid]; assert.equal(G.result(value), value);
});
test('预览契约 1.1 启用标注图，并兼容同主版本的 1.0 默认 JPEG', () => {
  assert.equal(G.capabilities(catalog()).visualization, true);
  const legacy = catalog();
  const legacyPreview = legacy.capabilities.find(value => value.name === 'vision.observationPreview');
  legacyPreview.version = '1.0'; legacyPreview.options = {};
  assert.equal(G.capabilities(legacy).visualization, true);
  const incompatible = catalog();
  incompatible.capabilities.find(value => value.name === 'vision.observationPreview').version = '2.0';
  assert.equal(G.capabilities(incompatible).visualization, false);
  const noAnnotated = catalog();
  noAnnotated.capabilities.find(value => value.name === 'vision.observationPreview').options.modes = ['input'];
  assert.equal(G.capabilities(noAnnotated).visualization, false);
});
test('拒绝不可用能力、不兼容坐标和畸形结果', () => {
  for (const mutate of [v => v.capabilities[3].available = false,v => v.capabilities[3].version = '2.0',v => v.capabilities[3].options.coordinateFrame = 'normalized',v => v.capabilities[3].options.fingerOrder.reverse()]) {
    const c = catalog(); mutate(c); assert.throws(() => G.capabilities(c));
  }
  for (const mutate of [v => v.hands[0].landmarks.pop(),v => v.hands[0].landmarks[0][0] = NaN,v => v.hands[0].handConfidence = 2,v => v.hands[0].gesture = 'unknown',v => v.hands[0].extendedCount = 6,v => v.width = 0,v => v.hands = Array(5).fill(v.hands[0]),v => v.previewAvailable = 1]) {
    const f = frame(); mutate(f); assert.throws(() => G.result(f));
  }
});
test('接口未提供与运行不可用分别提示，均禁止采集', async () => {
  const missing = catalog();
  missing.capabilities = missing.capabilities.filter(v => v.name !== 'vision.recognizeGestures');
  const unavailable = catalog(); unavailable.capabilities[3].available = false;
  for (const [caps, expected] of [[missing, /设备未提供接口/], [unavailable, /设备能力当前不可用/]]) {
    const f = fixture(() => frame(), caps);
    await f.app.connect(); await f.app.recognize(true);
    assert.equal(f.calls.length, 0);
    assert.equal(f.app.state.ready, false);
    assert.match(f.statuses[f.statuses.length - 1].message, expected);
  }
});
test('投正图越界坐标保留；资源类型、尺寸、地址必须可信', () => {
  const f = visual(); f.hands[0].landmarks[0] = [-1,700]; assert.equal(G.result(f), f);
  assert.equal(G.resource(resource(), f).width, 960);
  for (const mutate of [r => r.uri = 'file:///etc/passwd',r => r.uri = 'https://example.com/x.jpg',r => r.width = 961,r => r.mimeType = 'image/svg+xml',r => r.size = 8388609]) {
    const r = resource(); mutate(r.resource); assert.throws(() => G.resource(r, f));
  }
});
test('只连接一次，启动时不推理，关闭可视化只调用一个方法', async () => {
  const f = fixture(() => frame());
  await Promise.all([f.app.connect(),f.app.connect()]);
  assert.equal(f.connections(),1); assert.equal(f.calls.length,0);
  await f.app.recognize(false);
  assert.deepEqual(f.calls,[{method:'vision.recognizeGestures',params:{camera:'board-left',includeVisualization:false}}]);
});
test('可视化按同一 observationId 串行读取；不会另拍相机帧', async () => {
  const f = fixture(method => method === 'vision.recognizeGestures' ? visual() : resource());
  await f.app.connect(); await f.app.recognize(true);
  assert.deepEqual(f.calls,[{method:'vision.recognizeGestures',params:{camera:'board-left',includeVisualization:true}},{method:'vision.getObservationPreview',params:{observationId:'a'.repeat(32)}}]);
  assert.equal(f.displays[f.displays.length-2].mimeType,'image/jpeg');
  assert.ok(f.displays[f.displays.length-1].hands);
});
test('在途请求阻止重复点击和刷新；连续模式完成后才排下一次', async () => {
  let finish;
  const f = fixture(method => method === 'vision.getObservationPreview' ? resource() : new Promise(resolve => { finish = resolve; }));
  await f.app.connect(); const pending = f.app.continuous();
  await f.app.recognize(true); await f.app.refresh();
  assert.equal(f.calls.length,1); assert.equal(f.jobs.size,0);
  finish(visual());
  await pending;
  assert.equal(f.jobs.size,1); f.app.stop(); assert.equal(f.jobs.size,0);
});
test('后台时丢弃迟到回复和预览，不恢复连续识别', async () => {
  let finish;
  const f = fixture(() => new Promise(resolve => { finish = resolve; }), catalog(false));
  await f.app.connect(); const pending = f.app.recognize(true);
  f.app.lifecycle('background'); finish(visual()); await pending;
  assert.equal(f.calls.length,1); assert.equal(f.displays.filter(v => v && v.hands).length,0);
  f.app.lifecycle('foreground'); assert.equal(f.app.state.ready,false); assert.equal(f.jobs.size,0);
});
test('超时后停止连续模式、无重试；必须手动刷新能力', async () => {
  const f = fixture(() => { const e = new Error('lost'); e.code = 'TIMEOUT'; throw e; });
  await f.app.connect(); await f.app.continuous();
  assert.equal(f.calls.length,1); assert.equal(f.jobs.size,0); assert.equal(f.app.state.ready,false); assert.equal(f.app.state.continuous,false);
  await f.app.recognize(true); assert.equal(f.calls.length,1);
});
test('标注图失败保留上一帧画面和结果，不重拍；演示数据只能显式进入', async () => {
  const f = fixture(method => method === 'vision.recognizeGestures' ? visual() : resource());
  await f.app.connect(); await f.app.recognize(true);
  const previous = f.displays[f.displays.length - 1];
  f.imageFailure(new Error('decode failed'));
  await f.app.recognize(true);
  assert.equal(f.calls.length,4); assert.equal(f.displays.filter(v => v && v.hands).length,1);
  assert.equal(f.displays[f.displays.length - 1],previous);
  assert.equal(f.app.state.demo,false); assert.equal(f.app.state.ready,false);
  f.app.demo(); assert.equal(f.app.state.demo,true); assert.equal(f.calls.length,4);
});
test('旧原图契约和不可用能力均禁止采集', async () => {
  const old = catalog(); old.capabilities[3].version = '1.1'; old.capabilities[3].options.coordinateFrame = 'image-pixel';
  const f = fixture(() => frame(),old); await f.app.connect(); await f.app.recognize(true);
  assert.equal(f.calls.length,0);
  const bad = catalog(); bad.capabilities[3].available = false;
  const g = fixture(() => frame(),bad); await g.app.connect(); await g.app.recognize(true); assert.equal(g.calls.length,0);
});

test('单按钮开始连续识别，停止在途帧后不再安排下一帧', async () => {
  let finish;
  const f = fixture(() => new Promise(resolve => { finish = resolve; }), catalog(false));
  await f.app.connect();
  const pending = f.app.toggle();
  assert.equal(f.app.state.continuous, true);
  await f.app.toggle();
  finish(frame());
  await pending;
  assert.equal(f.app.state.continuous, false);
  assert.equal(f.jobs.size, 0);
});

test('请求中返回桌面会停止连续并等待当前帧完成后导航一次', async () => {
  let finish;
  const f = fixture(() => new Promise(resolve => { finish = resolve; }), catalog(false));
  await f.app.connect();
  const pending = f.app.toggle();
  await f.app.back();
  assert.equal(f.app.state.continuous, false);
  assert.equal(f.app.state.active, true);
  finish(frame());
  await pending;
  assert.equal(f.app.state.active, false);
  assert.equal(f.jobs.size, 0);
});

function faceCatalog() {
  const value = catalog(false);
  const gesture = value.capabilities.find(item => item.name === 'vision.recognizeGestures');
  gesture.version = '1.3';
  Object.assign(gesture.options, {cameras:['board-left','face-front'],coordinateFrames:{'board-left':'projected-pixel','face-front':'camera-pixel'},releaseMethod:'vision.releaseGestureCamera'});
  value.capabilities.push({name:'vision.releaseGestureCamera',available:true,permission:'vision.observe',version:'1.0',actions:['vision.releaseGestureCamera']});
  return value;
}
test('Face切换等待在途帧与释放确认，始终串行', async () => {
  let finishFrame, finishRelease;
  const f = fixture((method, params) => {
    if (method === 'vision.releaseGestureCamera') return new Promise(resolve => { finishRelease = resolve; });
    if (params.camera === 'board-left') return new Promise(resolve => { finishFrame = resolve; });
    return Object.assign(frame(), {camera:'face-front',coordinateFrame:'camera-pixel'});
  }, faceCatalog());
  await f.app.connect();
  f.app.state.camera = 'board-left';
  const pending = f.app.continuous();
  await f.app.toggle('face-front');
  assert.equal(f.calls.length, 1);
  finishFrame(frame());
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.calls.map(call => call.method), ['vision.recognizeGestures','vision.releaseGestureCamera']);
  finishRelease({released:true});
  await pending;
  assert.equal(f.calls[2].params.camera, 'face-front');
  assert.equal(f.app.state.camera, 'face-front');
  assert.equal(f.jobs.size, 1);
});
test('释放失败阻止Face打开并停止循环', async () => {
  const f = fixture(method => {
    if (method === 'vision.releaseGestureCamera') throw new Error('close failed');
    return frame();
  }, faceCatalog());
  await f.app.connect(); f.app.state.camera = 'board-left'; await f.app.continuous();
  await f.app.toggle('face-front');
  assert.equal(f.calls.filter(call => call.method === 'vision.recognizeGestures').length, 1);
  assert.equal(f.app.state.ready, false);
  assert.equal(f.app.state.continuous, false);
  assert.equal(f.jobs.size, 0);
});
test('停止与后台退出释放当前相机', async () => {
  const f = fixture((method,params) => method === 'vision.releaseGestureCamera' ? {released:true} : Object.assign(frame(), {camera:params.camera,coordinateFrame:params.camera === 'face-front' ? 'camera-pixel' : 'projected-pixel'}), faceCatalog());
  await f.app.connect(); await f.app.continuous(); await f.app.toggle('face-front');
  assert.equal(f.calls.at(-1).method, 'vision.releaseGestureCamera');
  await f.app.continuous(); f.app.lifecycle('hidden');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.at(-1).method, 'vision.releaseGestureCamera');
  assert.equal(f.jobs.size, 0);
});

test('支持前置能力时默认 Face，相机按钮未指定参数时操作当前相机', async () => {
  const f = fixture((method,params) => method === 'vision.releaseGestureCamera' ? {released:true} : Object.assign(frame(),{camera:params.camera,coordinateFrame:'camera-pixel'}),faceCatalog());
  await f.app.connect();
  assert.equal(f.app.state.camera,'face-front');
  await f.app.toggle();
  assert.equal(f.calls.find(call=>call.method==='vision.recognizeGestures').params.camera,'face-front');
  await f.app.toggle();
  assert.equal(f.app.state.continuous,false);
});
test('连续更新等待新预览解码，期间保留上一帧且不清空', async () => {
  const f = fixture(method => method === 'vision.recognizeGestures' ? visual() : resource());
  await f.app.connect(); await f.app.recognize(true);
  const displayed = f.displays[f.displays.length - 1];
  const clearCount = f.displays.filter(value=>value==='clear').length;
  let decode;
  f.imageDelay(new Promise(resolve=>{decode=resolve;}));
  const pending = f.app.recognize(true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.displays[f.displays.length - 1],displayed);
  assert.equal(f.displays.filter(value=>value==='clear').length,clearCount);
  decode(); await pending;
  assert.equal(f.displays.filter(value=>value && value.hands).length,2);
  assert.equal(f.displays.filter(value=>value==='clear').length,clearCount);
});

// 通过实际启动入口验证 Home 接管配置，避免只测 back() 而漏掉 SDK 订阅。
test('启动入口启用有序 Home 回调', async () => {
  const vm = require('node:vm');
  let options;
  const view = {el:{continuous:{},'image-source':{},'classifier-rps':{},'classifier-17':{},'classifier-chinese-number':{},'face-continuous':{focus:()=>{}},empty:{textContent:''}},clear:()=>{},render:()=>{}};
  const context = {Gestures:G,GestureView:{create:()=>view},location:{search:''},document:{},
    R4I18n:{mount:()=>{},text:zh=>zh},setTimeout,clearTimeout,AppLifecycle:{page:()=>({listen:()=>{}}),connect:value=>{options=value;return new Promise(()=>{});}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(options.orderlyHome,true);
  assert.equal(typeof options.onKey,'function');
});
test('Face 在途帧按 Home 后先释放相机再导航，且不再排帧', async () => {
  let finish;
  const sequence = [];
  const f = fixture(method => {
    sequence.push(method);
    if (method === 'vision.releaseGestureCamera') return {released:true};
    return new Promise(resolve=>{finish=resolve;});
  },faceCatalog());
  await f.app.connect();
  const pending = f.app.continuous();
  await f.app.back();
  finish(Object.assign(frame(),{camera:'face-front',coordinateFrame:'camera-pixel'}));
  await pending;
  assert.deepEqual(sequence,['vision.recognizeGestures','vision.releaseGestureCamera']);
  assert.equal(f.app.state.active,false);
  assert.equal(f.jobs.size,0);
});

test('连续帧无固定休眠，完成后只排一个零延迟任务', async () => {
  const f = fixture(()=>frame(),catalog(false));
  await f.app.connect();await f.app.continuous();
  assert.deepEqual(f.delays,[0]);assert.equal(f.jobs.size,1);
  await f.app.back();assert.equal(f.jobs.size,0);
});
test('缩略图须由能力声明启用，按比例校验且保留源图坐标', async () => {
  const caps = catalog();const preview=caps.capabilities.find(v=>v.name==='vision.observationPreview');
  preview.version='1.2';preview.options={modes:['annotated','input'],maxDimension:{minimum:320,maximum:1920}};
  assert.equal(G.capabilities(caps).scaledPreview,true);
  const source=Object.assign(visual(),{width:1088,height:1920});
  const small={resource:Object.assign(resource().resource,{width:408,height:720})};
  assert.equal(G.resource(small,source,720).width,408);
  assert.throws(()=>G.resource(small,source));
  assert.throws(()=>G.resource({resource:Object.assign(small.resource,{width:409})},source,720));
  const f=fixture(method=>method==='vision.recognizeGestures'?source:small,caps);
  await f.app.connect();await f.app.recognize(true);
  assert.equal(f.calls[1].params.maxDimension,720);
  assert.equal(source.width,1088);assert.equal(source.height,1920);
  preview.version='1.1';assert.equal(G.capabilities(caps).scaledPreview,false);
});

test('结果模式不请求标注图或预览，不等待图像解码', async () => {
  const calls=[];const view={render:()=>{},clear:()=>{},status:()=>{},image:()=>{throw new Error('must not decode');},result:()=>{}};
  const app=App.create({view,visualize:()=>false,connect:async()=>({device:{getCapabilities:async()=>catalog()},invoke:async(method,params)=>{calls.push({method,params});return frame();}})});
  await app.connect();await app.recognize(false);
  assert.deepEqual(calls,[{method:'vision.recognizeGestures',params:{camera:'board-left',includeVisualization:false}}]);
});

test('原始预览模式请求同帧输入JPEG，禁止SDK标注', async () => {
  const caps=catalog();const g=caps.capabilities.find(v=>v.name==='vision.recognizeGestures');
  g.version='1.4';g.options.inputPreviewAvailable=true;
  const preview=caps.capabilities.find(v=>v.name==='vision.observationPreview');
  preview.version='1.3';preview.options={modes:['annotated','input','input-jpeg'],maxDimension:{minimum:320,maximum:1920}};
  const calls=[];let images=0;
  const view={render:()=>{},clear:()=>{},status:()=>{},image:async()=>{images++;},result:()=>{}};
  const app=App.create({view,rawPreview:true,visualize:()=>true,connect:async()=>({device:{getCapabilities:async()=>caps},invoke:async(method,params)=>{calls.push({method,params});return method==='vision.recognizeGestures'?visual():{resource:Object.assign(resource().resource,{width:720,height:480})};}})});
  await app.connect();await app.recognize(true);
  assert.equal(images,1);assert.deepEqual(calls[0].params,{camera:'board-left',includeVisualization:false,includeInputPreview:true});
  assert.deepEqual(calls[1].params,{observationId:'a'.repeat(32),mode:'input-jpeg',maxDimension:720});
});


test('骨架按实际预览尺寸映射，只绘制有效手，颜色与结果索引对应', () => {
  const value=frame();value.hands.push(clone(value.hands[0]),clone(value.hands[0]));
  value.hands[1].valid=false;
  const before=clone(value);const lines=G.skeleton(value,{width:720,height:480});
  assert.equal(lines.length,2);assert.deepEqual(lines.map(h=>h.index),[0,2]);
  assert.equal(lines[0].lines.length,6);assert.equal(lines[1].lines.length,6);
  assert.notEqual(lines[0].color,lines[1].color);
  assert.deepEqual(lines[0].lines[0][0],[285,378.75]);
  assert.deepEqual(value,before);
  value.width=1846;value.height=1384;value.hands[0].landmarks[0]=[1846,1384];
  assert.deepEqual(G.skeleton(value,{width:720,height:539})[0].lines[0][0],[720,539]);
  value.hands=[];assert.deepEqual(G.skeleton(value,{width:408,height:720}),[]);
});


function classifierCatalog() {
  const value = faceCatalog();
  value.capabilities.push(clone(catalog().capabilities.find(item => item.name === 'vision.observationPreview')));
  const method = methods['vision.recognizeGestures'];
  const entry = value.capabilities.find(item => item.name === method.name);
  entry.version = method.contractVersion;
  entry.options = clone(method.options);
  return value;
}
function classifiedFrame(classifier, camera = 'face-front', preview = false) {
  const value = Object.assign(frame(), {classifier, camera, imageSource:camera === 'face-front' ? 'raw' : 'projected',
    coordinateFrame:camera === 'face-front' ? 'camera-pixel' : 'projected-pixel',
    previewAvailable:preview});
  value.hands[0].gesture = classifier === 'rps' ? 'Rock' : classifier === '17' ? 'call' : 'three2';
  if (preview) value.observationId = 'a'.repeat(32);
  return value;
}
test('分类器按设备版本、标签及释放能力启用，旧设备仅猜拳', () => {
  assert.deepEqual(G.capabilities(catalog()).classifiers, ['rps']);
  assert.deepEqual(G.capabilities(classifierCatalog()).classifiers, ['rps','17','chinese-number']);
  const old = classifierCatalog();
  old.capabilities.find(item => item.name === 'vision.recognizeGestures').version = '1.5';
  assert.deepEqual(G.capabilities(old).classifiers, ['rps','17']);
  const broken = classifierCatalog();
  broken.capabilities.find(item => item.name === 'vision.recognizeGestures').options.gesturesByClassifier['17'][0] = 'other';
  assert.deepEqual(G.capabilities(broken).classifiers, ['rps','chinese-number']);
  broken.capabilities.find(item => item.name === 'vision.releaseGestureCamera').available = false;
  assert.deepEqual(G.capabilities(broken).classifiers, ['rps']);
});
test('仅公告 Face 时默认使用 17 类规则并禁用棋盘请求', async () => {
  const caps = classifierCatalog();
  const gesture = caps.capabilities.find(item => item.name === 'vision.recognizeGestures');
  gesture.options.cameras = ['face-front'];
  delete gesture.options.coordinateFrame;
  const f = fixture((method, params) => ({
    ...classifiedFrame(params.classifier, params.camera), imageSource: params.imageSource
  }), caps);
  await f.app.connect();
  assert.equal(f.app.state.ready, true);
  assert.equal(f.app.state.board, false);
  assert.equal(f.app.state.classifier, '17');
  await f.app.toggle('board-left');
  assert.equal(f.calls.length, 0);
  await f.app.recognize(false);
  assert.deepEqual(f.calls[0].params, {camera:'face-front', classifier:'17', imageSource:'raw', includeVisualization:false});
});
test('规则结果绑定分类器并保留中国数字三的三种标签，拒绝错配及缺少回显', () => {
  for (const classifier of ['rps','17','chinese-number']) {
    for (const label of Object.keys(G.ruleLabels[classifier])) {
      const value = classifiedFrame(classifier); value.hands[0].gesture = label;
      assert.equal(G.result(value,classifier,true),value);
    }
    const value = classifiedFrame(classifier);
    delete value.classifier;
    assert.throws(() => G.result(value,classifier,true));
  }
  const legacy = frame(); assert.equal(G.result(legacy),legacy);
  assert.throws(() => G.result(classifiedFrame('17'),'chinese-number',true));
  const wrong = classifiedFrame('chinese-number'); wrong.hands[0].gesture = 'three';
  assert.throws(() => G.result(wrong,'chinese-number',true));
  const invalid = classifiedFrame('chinese-number');
  Object.assign(invalid.hands[0],{valid:false,gesture:null,extendedFingers:null,extendedCount:null});
  assert.equal(G.result(invalid,'chinese-number',true),invalid);
});
test('停止时选择分类器不启动识别，启动后两种相机透传所选规则', async () => {
  const f = fixture((method,params) => method === 'vision.releaseGestureCamera' ? {released:true} :
    classifiedFrame(params.classifier || 'rps',params.camera), classifierCatalog());
  await f.app.connect();
  for (const classifier of ['17','chinese-number','rps']) {
    await f.app.selectClassifier(classifier);
    assert.equal(f.app.state.classifier,classifier);
    assert.equal(f.app.state.continuous,false);
    const before = f.calls.length;
    for (const camera of ['face-front','board-left']) {
      f.app.state.camera = camera;
      await f.app.recognize(false);
      assert.equal(f.calls.at(-1).params.classifier,classifier === 'rps' ? undefined : classifier);
      assert.equal(f.calls.at(-1).params.camera,camera);
    }
    assert.equal(f.calls.length,before+2);
    assert.equal(f.app.state.ready,true);
  }
});
test('连续切换分类器等待旧图解码和释放，重复选择不会交叉请求', async () => {
  let decoded;
  const f = fixture((method,params) => {
    if (method === 'vision.releaseGestureCamera') return {released:true};
    if (method === 'vision.getObservationPreview') return resource();
    return classifiedFrame(params.classifier || 'rps',params.camera,true);
  },classifierCatalog());
  await f.app.connect();
  f.imageDelay(new Promise(resolve => { decoded = resolve; }));
  const pending = f.app.continuous();
  await new Promise(resolve => setImmediate(resolve));
  await f.app.selectClassifier('chinese-number');
  await f.app.selectClassifier('17');
  assert.equal(f.app.state.classifier,'17');
  assert.equal(f.app.state.switching,true);
  assert.deepEqual(f.calls.map(item => item.method),['vision.recognizeGestures','vision.getObservationPreview']);
  decoded(); await pending;
  assert.deepEqual(f.calls.map(item => item.method),['vision.recognizeGestures','vision.getObservationPreview',
    'vision.releaseGestureCamera','vision.recognizeGestures','vision.getObservationPreview']);
  assert.equal(f.calls[3].params.classifier,'chinese-number');
  assert.equal(f.app.state.classifier,'chinese-number');
  assert.equal(f.app.state.continuous,true);
  assert.equal(f.jobs.size,1);
});
test('释放失败、响应错配与退场均阻止新分类器继续识别', async () => {
  const failed = fixture(() => { throw new Error('release failed'); },classifierCatalog());
  await failed.app.connect(); await failed.app.selectClassifier('chinese-number');
  assert.equal(failed.app.state.classifier,'17');
  assert.equal(failed.app.state.ready,false);
  assert.deepEqual(failed.calls.map(item => item.method),['vision.releaseGestureCamera']);
  const mismatch = fixture(method => method === 'vision.releaseGestureCamera' ? {released:true} : classifiedFrame('rps'),classifierCatalog());
  await mismatch.app.connect(); await mismatch.app.recognize(false);
  assert.equal(mismatch.app.state.ready,false);
  assert.ok(mismatch.statuses.some(value => value.error && value.message.includes('分类器不一致')));
  let finish;
  const hidden = fixture(method => method === 'vision.releaseGestureCamera' ? {released:true} :
    new Promise(resolve => { finish = resolve; }),classifierCatalog());
  await hidden.app.connect(); const pending = hidden.app.recognize(false);
  await hidden.app.selectClassifier('chinese-number'); hidden.app.lifecycle('hidden');
  finish(classifiedFrame('17')); await pending;
  assert.equal(hidden.app.state.classifier,'17');
  assert.equal(hidden.calls.filter(item => item.method === 'vision.recognizeGestures').length,1);
  assert.equal(hidden.jobs.size,0);
});
test('不可用分类器不发请求，能力刷新不得把已选数字模式静默改回猜拳', async () => {
  const legacy = fixture(() => { throw new Error('unexpected request'); });
  await legacy.app.connect(); await legacy.app.selectClassifier('17');
  assert.equal(legacy.calls.length,0);
  const caps = classifierCatalog();
  const f = fixture(() => ({released:true}),caps);
  await f.app.connect(); await f.app.selectClassifier('chinese-number');
  caps.capabilities.find(item => item.name === 'vision.recognizeGestures').options.classifiers = ['rps'];
  await f.app.refresh();
  assert.equal(f.app.state.classifier,'chinese-number');
  assert.equal(f.app.state.ready,false);
});

test('默认猜拳使用新版能力目录和带分类器回显的 RPS 响应，仍省略 classifier', async () => {
  const method = methods['vision.recognizeGestures'];
  const caps = catalog();
  const gesture = caps.capabilities.find(value => value.name === method.name);
  gesture.version = method.contractVersion;
  gesture.options = clone(method.options);
  const response = Object.assign(frame(), {classifier: 'rps', imageSource:'projected'});
  const f = fixture(() => response, caps);
  await f.app.connect();
  assert.equal(f.app.state.ready, true);
  await f.app.recognize(false);
  assert.deepEqual(f.calls, [{method: 'vision.recognizeGestures', params: {camera: 'board-left', imageSource:'projected', includeVisualization: false}}]);
  assert.ok(f.displays.some(value => value && value.hands && value.classifier === 'rps'));
});


test('切换释放失败后重试当前相机，不应用失败的分类器选择', async () => {
  let rejectRelease = true;
  const f = fixture((method, params) => {
    if (method === 'vision.releaseGestureCamera') {
      if (rejectRelease) throw new Error('release failed');
      return {released:true};
    }
    if (method === 'vision.getObservationPreview') return resource();
    return classifiedFrame(params.classifier || 'rps',params.camera,true);
  },classifierCatalog());
  await f.app.connect(); await f.app.selectClassifier('chinese-number');
  rejectRelease = false;
  await f.app.toggle('face-front');
  assert.equal(f.app.state.classifier,'17');
  assert.equal(f.calls.filter(call => call.method === 'vision.recognizeGestures').at(-1).params.classifier,'17');
  assert.equal(f.app.state.ready,true);
});

test('棋盘原图绑定回显和坐标，能力缺失或旧版不允许切换', async () => {
  const value=classifiedFrame('17','board-left');value.imageSource='raw';value.coordinateFrame='camera-pixel';
  assert.equal(G.result(value,'17',true,'raw'),value);
  assert.throws(()=>G.result({...value,imageSource:undefined},'17',true,'raw'),/图像模式/);
  assert.throws(()=>G.result(value,'17',true,'projected'),/坐标系/);
  const old=classifierCatalog();old.capabilities.find(x=>x.name==='vision.recognizeGestures').version='1.6';
  const f=fixture(()=>{throw Error('must not call');},old);await f.app.connect();f.app.state.camera='board-left';
  await f.app.selectSource('raw');assert.equal(f.calls.length,0);assert.equal(f.app.state.boardSource,'projected');
  const broken=classifierCatalog();delete broken.capabilities.find(x=>x.name==='vision.recognizeGestures').options.imageSources;
  assert.deepEqual(G.capabilities(broken).imageSources['board-left'],[]);
});
test('在途图像切换丢弃旧帧，确认释放后使用新输入，停止态切换不采集', async () => {
  let resolveFrame;let first=true;
  const f=fixture((method,params)=>{
    if(method==='vision.releaseGestureCamera')return {released:true};
    if(method==='vision.getObservationPreview')return resource();
    if(first){first=false;return new Promise(resolve=>{resolveFrame=resolve;});}
    return {...classifiedFrame(params.classifier || 'rps',params.camera,true),imageSource:params.imageSource,
      coordinateFrame:params.imageSource==='raw'?'camera-pixel':'projected-pixel'};
  },classifierCatalog());
  await f.app.connect();f.app.state.camera='board-left';const pending=f.app.continuous();
  await f.app.selectSource('raw');await f.app.selectSource('projected');
  assert.equal(f.calls.length,1);assert.equal(f.app.state.boardSource,'projected');
  resolveFrame({...classifiedFrame('17','board-left',true),imageSource:'projected'});await pending;
  assert.deepEqual(f.calls.slice(0,3).map(x=>x.method),['vision.recognizeGestures','vision.releaseGestureCamera','vision.recognizeGestures']);
  assert.equal(f.calls[2].params.imageSource,'raw');
  assert.ok(f.displays.filter(x=>x&&x.hands).every(x=>x.imageSource==='raw'));
  await f.app.toggle('board-left');const count=f.calls.length;
  await f.app.selectSource('projected');assert.equal(f.app.state.boardSource,'projected');
  assert.deepEqual(f.calls.slice(count).map(x=>x.method),['vision.releaseGestureCamera']);
  assert.equal(f.app.state.continuous,false);
});
test('图像切换释放失败或页面退场不应用新输入，不自动继续', async () => {
  for(const leaving of [false,true]) {
    let release;
    const f=fixture(()=>new Promise(resolve=>{release=resolve;}),classifierCatalog());
    await f.app.connect();f.app.state.camera='board-left';const pending=f.app.selectSource('raw');
    if(leaving)f.app.lifecycle('background');
    release({released:leaving});await pending;
    assert.equal(f.app.state.boardSource,'projected');assert.equal(f.app.state.continuous,false);
    assert.equal(f.calls.filter(x=>x.method==='vision.recognizeGestures').length,0);
  }
});
