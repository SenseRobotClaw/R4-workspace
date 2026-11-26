const runAppScript = require('./fixtures/run-app-script.cjs');
/* 需求 REQ-PC-006～020：插件事务、不重复动作、暂停、终局和恢复边界。 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
const Device = require('../device.js');
const Controller = require('../controller.js');
const Mock = require('../mock.js');
async function fixture(game='go', side) {
  const mock = new Mock();
  const calls = [];
  const sdk = {invoke: async (method, params) => { calls.push({method,params:C.clone(params)}); return mock.invoke(method,params); }};
  const device = new Device(sdk);
  const catalog = await device.initialize();
  await device.load();
  const item = catalog.find(item => item.spec.id === game);
  const config = {game,profile:item.profiles[0],level:item.levels[0],humanSide:side || item.spec.sides[0]};
  mock.setConfig(config);
  const controller = new Controller(device, null, () => 1000);
  await controller.begin(config);
  return {mock,device,controller,config,calls};
}
async function until(f, condition, limit=50) {
  for (let i=0;i<limit;i++) {
    if (condition(f.controller.state)) return;
    if (f.controller.state.error) throw new Error(JSON.stringify(f.controller.state.error));
    await f.controller.step();
  }
  assert.fail('状态机未到达预期状态：' + f.controller.state.phase);
}
function count(f,method) { return f.calls.filter(call=>call.method===method).length; }
async function ready(game,side) { const f=await fixture(game,side); await until(f,s=>s.phase==='human'); return f; }
function edit(f) {
  if (f.config.game==='go' || f.config.game==='gomoku') f.mock.edit(4,4);
  else if (f.config.game==='xiangqi') {f.mock.edit(0,6);f.mock.edit(0,5);}
  else if(f.config.game==='chess') {f.mock.edit(4,6);f.mock.edit(4,4);}
  else {const row=f.config.profile.rows-3;f.mock.edit(0,row);f.mock.edit(1,row-1);}
}
test('准备按检查、定位推进，引擎初始化与摆棋并行后共同确认开局', async () => {
  const f=await ready();
  const methods=f.calls.map(call=>call.method);
  assert(methods.indexOf('arm.resetJoint')<methods.indexOf('visionControl.initialize'));
  assert(methods.indexOf('visionControl.classify')<methods.indexOf('visionControl.locate'));
  assert(methods.indexOf('visionControl.locate')<methods.indexOf('piecePlacement.submit'));
  assert(methods.indexOf('visionControl.locate')<methods.indexOf('arm.setBoardMode'));
  assert.equal(count(f,'arm.resetJoint'),1);
  assert.equal(count(f,'arm.getStatus'),0);
  assert(methods.indexOf('game.open')<methods.indexOf('piecePlacement.submit'));
  assert(methods.indexOf('game.open')<methods.indexOf('piecePlacement.getStatus'));
  assert.deepEqual(f.calls.filter(call=>call.method==='tts.speak').map(call=>call.params.text),
    ['棋盘定位中','开始清理棋盘,请稍候','清理完毕','执黑先行']);
  assert.equal(f.controller.state.step,4);
});
test('引擎初始化未返回时摆棋任务仍可提交并完成，正式开局等待两者汇合', async () => {
  const f=await fixture();
  await until(f,s=>s.phase==='arrange_board');
  const invoke=f.mock.invoke.bind(f.mock);
  let release;
  f.mock.invoke=(method,params)=>method==='game.open'
    ? new Promise(resolve=>{release=()=>Promise.resolve(invoke(method,params)).then(resolve);})
    : invoke(method,params);
  await f.controller.step();
  assert.equal(f.controller.state.phase,'wait_prepare');
  assert.equal(count(f,'game.open'),1);
  assert.equal(count(f,'piecePlacement.submit'),1);
  await f.controller.step();
  assert.equal(f.controller.state.phase,'await_engine');
  release();
  await until(f,s=>s.phase==='human');
});
test('准备语音失败只记录提示，不阻断定位、摆棋或开局', async () => {
  const f=await fixture('chess','white');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(method,params)=>method==='tts.speak'
    ? Promise.reject(C.error('UNAVAILABLE','speaker busy')) : invoke(method,params);
  await until(f,s=>s.phase==='human');
  assert.equal(f.controller.state.error,null);
  assert.equal(f.controller.state.turn,'human');
  assert.equal(count(f,'tts.speak'),4);
});
test('并行引擎初始化明确失败时等待摆棋完成再提示，重试只重开引擎', async () => {
  const f=await fixture();
  await until(f,s=>s.phase==='arrange_board');
  const invoke=f.mock.invoke.bind(f.mock);
  let fail=true;
  f.mock.invoke=(method,params)=>{
    if(method==='game.open'&&fail){fail=false;throw C.error('INVALID_ARGUMENT','one-shot');}
    return invoke(method,params);
  };
  await until(f,s=>!!s.error);
  assert.equal(f.controller.state.phase,'await_engine');
  assert.equal(f.controller.state.error.retry,true);
  assert.equal(count(f,'piecePlacement.submit'),1);
  await f.controller.retry();
  await until(f,s=>s.phase==='human');
  assert.equal(count(f,'game.open'),2);
  assert.equal(count(f,'piecePlacement.submit'),1);
});
for(const game of ['xiangqi','go','gomoku','chess','draughts']) {
  test(`${game} 人步和机器人完整事务闭环`,async()=>{
    const f=await ready(game);
    const speech=f.calls.filter(c=>c.method==='tts.speak').map(c=>c.params.text);
    const clearing=['go','gomoku'].includes(game);
    assert(speech.includes(clearing?'开始清理棋盘,请稍候':'开始摆棋,请稍候'));
    assert(speech.includes(clearing?'清理完毕':'摆棋结束'));
    edit(f);
    assert(f.controller.confirm(false));
    await until(f,s=>s.phase==='human'&&s.ply===2);
    assert.equal(count(f,'game.commitHumanMove'),1);
    assert.equal(count(f,'game.planRobotMove'),1);
    assert.equal(count(f,'game.confirmRobotMove'),1);
    assert.equal(count(f,'piecePlacement.submit'),1);
    assert.equal(count(f,'visionControl.observe'),1);
    assert.equal(count(f,'visionControl.resolveCoordinates'),1);
    const precise=f.calls.find(call=>call.method==='visionControl.resolveCoordinates').params.queries;
    assert(precise.every(query=>/^q-[0-9]+$/.test(query.id)));
    assert.equal(count(f,'arm.moveTo'),2);
    assert(f.calls.filter(call=>call.method==='arm.moveTo' && call.params.frame==='board')
      .every(call=>!Number.isInteger(call.params.x) && !Number.isInteger(call.params.y)));
    const check=f.calls.find(call=>call.method==='game.checkHumanMove');
    const commit=f.calls.find(call=>call.method==='game.commitHumanMove');
    assert.deepEqual(commit.params.position, check.params.position);
    assert(commit.params.checkToken);
  });
}
test('人执后手时机器人先行，不能提前确认人步', async () => {
  const f=await fixture('go','white');
  assert.equal(f.controller.confirm(false),false);
  await until(f,s=>s.phase==='human');
  assert.equal(f.controller.state.ply,1);
  assert.equal(count(f,'game.planRobotMove'),1);
});
test('机器人棋盒无供子允许整理后重试同一计划，未提前动作或重新规划',async()=>{
  const f=await ready('gomoku');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);let missing=true;
  f.mock.invoke=(m,p)=>{
    if(m==='visionControl.moveResources'&&missing) throw Object.assign(C.error('INVENTORY_MISSING','库存不足'), {detail: {reason:'NO_SUPPLY_PIECE',operationOutcome:'not-started'}});
    return invoke(m,p);
  };
  const planId=f.controller.plan.planId;
  await f.controller.step();
  assert.equal(f.controller.state.error.code,'INVENTORY_MISSING');
  assert.equal(f.controller.state.error.retry,true);
  assert.equal(f.device.cleanupFailure,null);
  assert.equal(f.device.unknown,false);
  assert.equal(count(f,'arm.moveTo'),0);
  missing=false;
  const observations=count(f,'visionControl.observe');
  const classifications=count(f,'visionControl.classify'), locations=count(f,'visionControl.locate');
  const retryStart=f.calls.length;
  assert.equal(await f.controller.retry(),true);
  assert.equal(f.controller.plan.planId,planId);
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'game.planRobotMove'),1);
  assert.equal(count(f,'arm.moveTo'),2);
  assert.equal(count(f,'game.confirmRobotMove'),1);
  assert.equal(count(f,'visionControl.observe'),observations+1);
  assert.equal(count(f,'visionControl.classify'),classifications);
  assert.equal(count(f,'visionControl.locate'),locations);
  const methods=f.calls.slice(retryStart).map(c=>c.method);
  assert(methods.indexOf('arm.resetJoint')>=0);
  assert(methods.indexOf('arm.resetJoint')<methods.indexOf('visionControl.observe'));
  assert(methods.indexOf('visionControl.observe')<methods.indexOf('visionControl.moveResources'));
  assert(methods.indexOf('visionControl.resolveCoordinates')<methods.indexOf('arm.moveTo'));
});
test('连续吸空后重试使用新检测浮点坐标和棋盒位置，不复用旧命令',async()=>{
  const f=await ready('gomoku');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);let empties=2, fresh=false;
  f.mock.invoke=async(m,p)=>{
    if(m==='arm.moveTo'&&empties-- > 0){const e=C.error('DEVICE_ERROR','MCU_PICK_EMPTY: empty');e.nativeCode=26;e.detail={reason:"EMPTY_PICK",operationOutcome:"unknown"};throw e;}
    const result=await invoke(m,p);
    if(fresh&&m==='visionControl.resolveCoordinates') result.coordinates.forEach(c=>{c.x+=.05;c.y+=.07;});
    if(fresh&&m==='visionControl.moveResources') result.supplies.forEach(c=>{c.x+=.4;});
    return result;
  };
  await f.controller.step();assert.equal(f.controller.state.error.code,'EMPTY_PICK_RETRY_REQUIRED');
  const old=f.controller.motion.commands.map(c=>C.clone(c));
  fresh=true;
  await f.controller.retry();
  await until(f,s=>s.phase==='human'&&s.ply===2);
  const commands=f.calls.filter(c=>c.method==='arm.moveTo').slice(-2).map(c=>c.params);
  assert.equal(commands[0].x,old[0].x+.4);
  assert.equal(commands[1].x,old[1].x+.05);
  assert.equal(commands[1].y,old[1].y+.07);
  assert.equal(count(f,'game.planRobotMove'),1);
});
test('取子已完成后重试只重新解析放子，不再次取子或查询供子',async()=>{
  const f=await ready('gomoku');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);let fail=true;
  f.mock.invoke=(m,p)=>{
    if(fail&&m==='storage.putRecord'&&f.controller.motion.index===1&&!f.controller.motion.inFlight){
      fail=false;throw C.error('INVALID_ARGUMENT','checkpoint write failed');
    }
    return invoke(m,p);
  };
  await f.controller.step();assert.equal(f.controller.motion.index,1);
  assert.equal(count(f,'arm.moveTo'),1);
  const resources=count(f,'visionControl.moveResources'), observed=count(f,'visionControl.observe');
  const retryStart=f.calls.length;
  await f.controller.retry();await until(f,s=>s.phase==='human'&&s.ply===2);
  const methods=f.calls.slice(retryStart).map(c=>c.method);
  assert(methods.indexOf('arm.resetJoint')<methods.indexOf('visionControl.observe'));
  assert.equal(count(f,'visionControl.observe'),observed+1);
  assert.equal(count(f,'visionControl.moveResources'),resources);
  assert.deepEqual(f.calls.filter(c=>c.method==='arm.moveTo').map(c=>c.params.action),['pick','place']);
});
test('重试新照片检测到局面变化时阻止机械动作并保留原计划',async()=>{
  const f=await ready('gomoku');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);let missing=true;
  f.mock.invoke=(m,p)=>{if(missing&&m==='visionControl.moveResources')throw Object.assign(C.error('INVENTORY_MISSING','库存不足'), {detail: {reason:'NO_SUPPLY_PIECE',operationOutcome:'not-started'}});return invoke(m,p);};
  await f.controller.step();missing=false;
  const cells=C.board(f.mock.board,f.config.profile.rows,f.config.profile.cols,'gomoku');
  cells[3][3]='b';f.mock.board=C.encode(cells);
  await f.controller.retry();await f.controller.step();
  assert.equal(f.controller.state.error.code,'BOARD_MISMATCH');
  assert.equal(count(f,'arm.moveTo'),0);
  assert.equal(count(f,'game.planRobotMove'),1);
});
test('非棋盒缺子原因的视觉 UNAVAILABLE 仍保留会话故障，不盲目重试',async()=>{
  const f=await ready('gomoku');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='visionControl.moveResources')throw C.error('UNAVAILABLE','Unknown vision session');return invoke(m,p);};
  await f.controller.step();
  assert.equal(f.controller.state.error.retry,false);
  assert(f.device.cleanupFailure);
  assert.equal(await f.controller.retry(),false);
  assert.equal(count(f,'arm.moveTo'),0);
});
for (const game of ['go','gomoku']) for (const side of ['black','white']) {
  test(`${game} ${side} 精确查询不镜像非中心落点，机械指令使用原生浮点回包`,async()=>{
    const f=await fixture(game,side);
    f.mock.makeMove=function(){
      const position=C.clone(this.engine.position);
      const cells=C.board(position.value,f.config.profile.rows,f.config.profile.cols,game);
      const cell={x:f.config.profile.cols-3,y:f.config.profile.rows-2};
      cells[cell.y][cell.x]=side==='black'?'w':'b';
      position.value=C.encode(cells);
      return {position,move:{kind:'placement',steps:[cell],attributes:{}}};
    };
    let plan;
    const invoke=f.mock.invoke.bind(f.mock);
    f.mock.invoke=async(method,params)=>{
      const result=await invoke(method,params);
      if(method==='game.planRobotMove') plan=C.clone(result);
      return result;
    };
    if(side==='black') {
      await until(f,s=>s.phase==='human');edit(f);f.controller.confirm(false);
    }
    await until(f,s=>s.phase==='human'&&s.ply>0);
    const cell=plan.move.steps[0];
    const query=f.calls.find(c=>c.method==='visionControl.resolveCoordinates').params.queries[0];
    assert.deepEqual(query.cell,cell);
    const place=f.calls.find(c=>c.method==='arm.moveTo'&&c.params.frame==='board');
    assert.equal(place.params.x,cell.x+.13);
    assert.equal(place.params.y,cell.y+.21);
  });
}
test('重复确认、无变化确认不产生重复提交',async()=>{
  const f=await ready();
  f.controller.confirm(false);
  assert.equal(f.controller.confirm(false),false);
  await until(f,s=>s.phase==='human');
  assert.equal(count(f,'game.checkHumanMove'),0);
  assert.equal(f.controller.state.dialog,'move-feedback');
  assert.equal(f.controller.state.moveFeedback.code,'NO_CHANGE');
  assert.equal(f.controller.confirm(false),false);
  f.controller.state.dialog='';
  edit(f);f.controller.confirm(false);
  for(let i=0;i<5;i++)f.controller.confirm(false);
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'game.commitHumanMove'),1);
});
test('规则拒绝保持人类回合且不提交',async()=>{
  const f=await ready();
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='game.checkHumanMove'?{legal:false}:invoke(m,p);
  edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='human');
  assert.equal(count(f,'game.commitHumanMove'),0);
  assert.equal(f.controller.state.ply,0);
  assert.equal(f.controller.state.dialog,'move-feedback');
  assert.equal(f.controller.state.moveFeedback.code,'ILLEGAL_MOVE');
  assert.equal(f.controller.confirm(false),false);
  assert.equal(f.controller.candidate,null);
  f.controller.state.dialog='';
  f.mock.invoke=invoke;
  assert.equal(f.controller.confirm(false),true);
  await until(f,s=>s.phase==='human'&&s.ply===2);
});
test('五子棋校验拒绝记录棋盘差异且不泄漏令牌，弹窗提供可返回入口',async()=>{
  const f=await ready('gomoku');
  edit(f);
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='game.checkHumanMove'
    ? {legal:false,reason:'board mismatch',checkToken:'secret-token'} : invoke(m,p);
  const logs=[];
  const warn=console.warn;
  console.warn=(line)=>logs.push(line);
  try {
    f.controller.confirm(false);
    await until(f,s=>s.phase==='human');
  } finally { console.warn=warn; }
  const summary=JSON.parse(logs.find(line=>line.startsWith('PLAY_CHESS_HUMAN_REJECT ')).split(' ').slice(1).join(' '));
  assert.equal(summary.reason,'board mismatch');
  assert.equal(summary.changedCells,1);
  const diff=JSON.parse(logs.find(line=>line.startsWith('PLAY_CHESS_HUMAN_DIFF ')).split(' ').slice(1).join(' '));
  assert.deepEqual(diff.cells,[{x:4,y:4,before:'',after:'b'}]);
  assert(!logs.join('').includes('secret-token'));
  const vm=require('node:vm');
  const fs=require('node:fs');
  const context={window:{ChessCore:C}};
  runAppScript(fs.readFileSync(require.resolve('../view.js'),'utf8'),context);
  const html=context.window.ChessView.prototype.modal.call({}, {}, f.controller.state, false);
  assert(html.includes('落子未确认'));
  assert(html.includes('dismiss-move-feedback'));
  assert(html.includes('role="alert"'));
});
test('check 直接终局时不要求令牌或走法，也不执行后续提交',async()=>{
  const f=await ready();
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='game.checkHumanMove'?{terminal:{ended:true,outcome:'win',winnerSide:'black'}}:invoke(m,p);
  edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='result');
  assert.equal(count(f,'game.commitHumanMove'),0);
  assert.equal(f.controller.state.result.outcome,'win');
});
test('停一手用同一棋盘和 pass 元数据提交，人步不发摆棋',async()=>{
  const f=await ready();
  const before=count(f,'piecePlacement.submit');
  f.controller.confirm(true);
  await until(f,s=>s.phase==='robot_plan');
  const request=f.calls.find(call=>call.method==='game.commitHumanMove').params;
  assert.deepEqual(request.position.metadata,{pass:true});
  assert.equal(count(f,'piecePlacement.submit'),before);
});
test('复合棋盘动作按两点一批解析精确坐标，未发机械动作前完成全部解析',async()=>{
  const f=await ready('chess');
  const moves=[{from:{board:{x:0,y:0}},to:{board:{x:0,y:1}}},
    {from:{board:{x:1,y:0}},to:{board:{x:1,y:1}}}];
  const before=count(f,'visionControl.resolveCoordinates');
  const commands=await f.device.preciseBoardCommands(f.config,{basePosition:f.controller.state.position},moves,{});
  assert.equal(count(f,'visionControl.resolveCoordinates'),before+2);
  const batches=f.calls.filter(call=>call.method==='visionControl.resolveCoordinates').slice(-2);
  assert.deepEqual(batches.map(call=>call.params.queries.map(query=>query.id)), [['q-0','q-1'],['q-2','q-3']]);
  assert.equal(count(f,'arm.moveTo'),0);
  assert(commands.every(command=>command.frame==='board' && !Number.isInteger(command.x) && !Number.isInteger(command.y)));
});
test('正常机器人行棋不摆棋；动作前解析精确坐标，动作完成即确认保存并切到人方',async()=>{
  const f=await ready('xiangqi');edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const observed=count(f,'visionControl.observe'), submitted=count(f,'piecePlacement.submit');
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'visionControl.observe'),observed);
  assert.equal(count(f,'visionControl.resolveCoordinates'),1);
  assert.equal(count(f,'piecePlacement.submit'),submitted);
  assert.equal(count(f,'arm.moveTo'),2);assert.equal(count(f,'arm.resetJoint'),2);
  const methods=f.calls.map(c=>c.method);
  assert(methods.lastIndexOf('arm.resetJoint')<methods.indexOf('game.confirmRobotMove'));
});
test('明确吸空复位验盘后只重试失败取子，不重算计划或重放已确认动作',async()=>{
  const f=await ready('xiangqi'); edit(f); f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock); let empty=true;
  f.mock.invoke=async(m,p)=>{
    if(m==='arm.moveTo'&&empty){empty=false;const error=C.error('DEVICE_ERROR','MCU_PICK_EMPTY: pick completed with no piece; Home and re-observe before retry');error.nativeCode=26;error.detail={reason:"EMPTY_PICK",operationOutcome:"unknown"};throw error;}
    return invoke(m,p);
  };
  const plan=count(f,'game.planRobotMove'), observed=count(f,'visionControl.observe');
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'game.planRobotMove'),plan);
  assert.equal(count(f,'arm.moveTo'),3);
  assert.equal(count(f,'arm.recoverEmptyPick'),1);
  assert.equal(count(f,'visionControl.observe'),observed+1);
  assert.equal(f.device.unknown,false);
});
test('二次吸空暂停等待人工调整，重试先验盘且只继续失败指令',async()=>{
  const f=await ready('xiangqi'); edit(f); f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock); let empties=2;
  f.mock.invoke=async(m,p)=>{
    if(m==='arm.moveTo'&&empties-- > 0){const error=C.error('DEVICE_ERROR','MCU_PICK_EMPTY: pick completed with no piece; Home and re-observe before retry');error.nativeCode=26;error.detail={reason:"EMPTY_PICK",operationOutcome:"unknown"};throw error;}
    return invoke(m,p);
  };
  await f.controller.step();
  assert.equal(f.controller.state.error.code,'EMPTY_PICK_RETRY_REQUIRED');
  assert.equal(f.controller.state.error.retry,true);
  assert.equal(f.device.unknown,false);
  assert.equal(count(f,'arm.moveTo'),2);
  assert.equal(count(f,'arm.recoverEmptyPick'),2);
  assert.equal(await f.controller.retry(),true);
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'arm.moveTo'),4);
  assert.equal(count(f,'arm.recoverEmptyPick'),2);
});
test('confirm 返回 false 只重试引擎确认，不重新观察或运动',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_confirm');
  const invoke=f.mock.invoke.bind(f.mock);let first=true;
  f.mock.invoke=(m,p)=>{if(m==='game.confirmRobotMove'&&first){first=false;return{confirmed:false};}return invoke(m,p);};
  await f.controller.step();
  assert.equal(f.controller.state.phase,'confirm_paused');
  const submitted=count(f,'piecePlacement.submit');f.controller.reverify();
  await until(f,s=>s.phase==='human'&&s.ply===2);
  assert.equal(count(f,'piecePlacement.submit'),submitted);
});
test('机器人过期计划不会驱动机械臂',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_plan');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=async(m,p)=>{const result=await invoke(m,p);if(m==='game.planRobotMove')result.basePosition=C.opening(f.config);return result;};
  const submitted=count(f,'piecePlacement.submit');
  await f.controller.step();
  assert(f.controller.state.error);
  assert.equal(count(f,'piecePlacement.submit'),submitted);
});
test('机械任务提交超时禁止重试和新对局',async()=>{
  const f=await fixture();
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='piecePlacement.submit')throw C.error('TIMEOUT','lost');return invoke(m,p);};
  await until(f,s=>!!s.error);
  assert.equal(f.device.unknown,true);
  assert.equal(f.controller.state.error.retry,false);
  f.controller.retry();await f.controller.step();
  assert.equal(count(f,'piecePlacement.submit'),1);
  await assert.rejects(f.controller.begin(f.config));
});
test('菜单打开后暂停下一阶段，关闭才开始引擎计划',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='robot_plan');
  f.controller.toggleMenu();
  assert.equal(await f.controller.step(),false);
  assert.equal(count(f,'game.planRobotMove'),0);
  f.controller.toggleMenu();await f.controller.step();
  assert.equal(count(f,'game.planRobotMove'),1);
});
test('后台期间不提交已检查走法，前台仍由菜单暂停',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='human_commit');
  f.controller.suspend();assert.equal(await f.controller.step(),false);
  assert.equal(count(f,'game.commitHumanMove'),0);
  f.controller.resume();assert.equal(await f.controller.step(),false);
  f.controller.toggleMenu();await f.controller.step();
  assert.equal(count(f,'game.commitHumanMove'),1);
});
test('棋谱保存失败重试仅写存储，不重复走法或内存历史',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='write_move');
  const invoke=f.mock.invoke.bind(f.mock);let first=true;
  f.mock.invoke=(m,p)=>{if(m==='storage.putRecord'&&first){first=false;throw C.error('DEVICE_ERROR','disk');}return invoke(m,p);};
  await f.controller.step();
  assert(f.controller.state.error);
  // 存储错误没有使引擎事务失效，可显式重试写入。
  assert.equal(f.controller.state.error.retry,true);
  f.controller.retry();await f.controller.step();
  assert.equal(f.controller.state.ply,1);
  assert.equal(f.controller.state.history.length,1);
  assert.equal(count(f,'game.commitHumanMove'),1);
});
test('再来一局复用全部配置、关闭旧引擎、重新整理并获取新会话',async()=>{
  const f=await ready('go','white');
  const id=f.device.engineId;
  f.controller.resign();await until(f,s=>s.phase==='result');
  const config=C.clone(f.controller.state.config);
  assert(await f.controller.exit());
  await f.controller.begin(config);await until(f,s=>s.phase==='human');
  assert.deepEqual(f.controller.state.config,config);
  assert.notEqual(f.device.engineId,id);
  assert.equal(count(f,'game.open'),2);
  assert.equal(count(f,'piecePlacement.submit'),2);
});
test('分析和数子只读，不生成机器人计划',async()=>{
  const f=await ready();f.controller.toggleMenu();
  await f.controller.analysis('analyze');
  assert.equal(f.controller.state.analysis.value.historyScope,'position-only');
  await f.controller.analysis('score');
  assert.equal(f.controller.state.phase,'human');
  assert.equal(count(f,'game.planRobotMove'),0);
});
test('请求队列连同只读操作保持单请求互斥',async()=>{
  let active=0,max=0;
  const device=new Device({invoke:async()=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return{capabilities:[]};}});
  await Promise.all([device.call('device.getCapabilities',{}),device.call('device.getCapabilities',{})]);
  assert.equal(max,1);
});
test('明确视觉业务失败保留会话供当前步骤重试，退出时释放',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='visionControl.observe')throw C.error('DEVICE_ERROR','vision');return invoke(m,p);};
  const opened=count(f,'visionControl.initialize');
  await assert.rejects(f.device.observe(f.config));
  assert.equal(count(f,'visionControl.release'),0);
  f.mock.invoke=invoke; await f.device.observe(f.config);
  assert.equal(count(f,'visionControl.initialize'),opened);
  await f.device.closeVision(); assert.equal(count(f,'visionControl.release'),1);
});
test('提交回包缺失任务身份时禁止重发整理动作',async()=>{
  const f=await fixture();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=async(m,p)=>{const result=await invoke(m,p);return m==='piecePlacement.submit'?{accepted:true}:result;};
  await until(f,s=>!!s.error);
  assert.equal(f.device.unknown,true);
  assert.equal(f.controller.state.error.retry,false);
  assert.equal(count(f,'piecePlacement.submit'),1);
});
test('取消尚未完成时不能退出或关闭仍持有的引擎',async()=>{
  const f=await fixture();await until(f,s=>s.phase==='wait_prepare');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='piecePlacement.cancel'||m==='piecePlacement.getStatus'
    ?{jobId:f.device.jobId,state:'cancellation-requested',revision:2}:invoke(m,p);
  assert.equal(await f.controller.exit(),false);
  assert(f.device.jobId);
  assert.equal(count(f,'game.close'),0);
});
test('围棋分析 worker 故障后不会继续使用旧引擎',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='game.analyze')throw C.error('DEVICE_ERROR','worker');return invoke(m,p);};
  f.controller.toggleMenu();await f.controller.analysis('analyze');
  assert.equal(f.device.engineId,'');
  assert(f.controller.state.error);
  assert.equal(f.controller.state.error.retry,false);
});
test('存储写入丢包通过版本和内容对账，不覆盖新记录',async()=>{
  const f=await fixture();const invoke=f.mock.invoke.bind(f.mock);let first=true;
  f.mock.invoke=async(m,p)=>{const result=await invoke(m,p);if(m==='storage.putRecord'&&first){first=false;throw C.error('TIMEOUT','lost');}return result;};
  await f.device.save({test:'checkpoint'});
  assert.equal(f.device.recordRevision,1);
  assert.equal(count(f,'storage.putRecord'),1);
  assert.equal(count(f,'storage.getRecord'),2);
});
test('棋谱 append 丢包可以幂等重试而不再提交走法',async()=>{
  const f=await ready();edit(f);f.controller.confirm(false);
  await until(f,s=>s.phase==='write_move');
  const invoke=f.mock.invoke.bind(f.mock);let first=true;
  f.mock.invoke=async(m,p)=>{const result=await invoke(m,p);if(m==='storage.appendEvent'&&first){first=false;throw C.error('TIMEOUT','lost');}return result;};
  await f.controller.step();assert.equal(f.controller.state.error.retry,true);
  f.controller.retry();await f.controller.step();
  assert.equal(f.controller.state.ply,1);
  assert.equal(count(f,'game.commitHumanMove'),1);
});
test('重复观察复用原生会话并要求刷新定位，Web 不传递底层帧',async()=>{
  const f=await ready();const start=f.calls.length;
  await f.device.observe(f.config);await f.device.observe(f.config);
  const calls=f.calls.slice(start);
  const observations=calls.filter(c=>c.method==='visionControl.observe');
  assert.equal(observations.length,2);
  assert.equal(observations[0].params.sessionId,observations[1].params.sessionId);
  assert.equal(observations[0].params.refreshBoard,true);
  assert(!calls.some(c=>/^(camera|visionChess)\./.test(c.method)));
  assert.equal(count(f,'visionControl.initialize'),1);
});
test('视觉超时后禁止重新采集且保留清理故障',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='visionControl.observe')throw C.error('TIMEOUT','lost');return invoke(m,p);};
  await assert.rejects(f.device.observe(f.config));
  const before=count(f,'visionControl.observe');
  await assert.rejects(f.device.observe(f.config),{code:'OUTCOME_UNKNOWN'});
  assert.equal(count(f,'visionControl.observe'),before);
});

for (const [phase,method] of [['prepare_arm','arm.resetJoint'],['check_board','visionControl.classify'],['locate_board','visionControl.locate'],
  ['arrange_board','piecePlacement.submit']]) {
  test(`准备 ${phase} 失败后只重试当前动作`,async()=>{
    const f=await fixture();await until(f,s=>s.phase===phase);
    const invoke=f.mock.invoke.bind(f.mock);let fail=true;
    f.mock.invoke=(m,p)=>{if(m===method&&fail){fail=false;throw C.error('INVALID_ARGUMENT','one-shot');}return invoke(m,p);};
    const checked=count(f,'visionControl.classify');
    await f.controller.step();assert(f.controller.state.error);assert.equal(f.controller.state.phase,phase);
    assert.equal(f.controller.state.error.retry,true);
    await f.controller.retry();await until(f,s=>s.phase==='human');
    assert.equal(count(f,method),2);
    if(['prepare_arm','check_board'].indexOf(phase)<0)assert.equal(count(f,'visionControl.classify'),checked);
  });
}
test('摆棋暂停重试恢复同一任务，明确失败释放后重建目标任务',async()=>{
  const f=await fixture();await until(f,s=>s.phase==='wait_prepare');
  const original=f.device.jobId;f.mock.job.state='paused-obstruction';
  await f.controller.step();assert.equal(f.controller.state.phase,'job_paused');
  await f.controller.retry();assert.equal(f.device.jobId,original);assert.equal(count(f,'piecePlacement.submit'),1);
  f.mock.job.state='failed';await f.controller.step();assert.equal(f.controller.state.error.code,'TASK_FAILED');
  await f.controller.retry();assert.equal(f.controller.state.phase,'arrange_board');
  assert.equal(count(f,'piecePlacement.cancel'),0);
  await until(f,s=>s.phase==='human');assert.equal(count(f,'piecePlacement.submit'),2);
});
test('任务其实已完成时重试只对账，不重复摆棋',async()=>{
  const f=await fixture();await until(f,s=>s.phase==='wait_prepare');
  await f.mock.invoke('piecePlacement.getStatus',{jobId:f.device.jobId});
  f.controller.state.error={code:'READ_ERROR',message:'status read lost',retry:true};
  await f.controller.retry();await until(f,s=>s.phase==='human');
  assert.equal(count(f,'piecePlacement.submit'),1);
});
test('退出取消请求只发送一次，确认取消后才关闭引擎并返回棋种',async()=>{
  const f=await fixture();await until(f,s=>s.phase==='wait_prepare');
  const invoke=f.mock.invoke.bind(f.mock);let cancelling=false,completed=false;
  f.mock.invoke=(m,p)=>{
    if(m==='piecePlacement.cancel'){cancelling=true;return{jobId:f.device.jobId,state:'cancellation-requested',revision:2};}
    if(m==='piecePlacement.getStatus')return Object.assign({},f.mock.job,{state:cancelling?(completed?'cancelled':'cancellation-requested'):'running',revision:3});
    return invoke(m,p);
  };
  assert.equal(await f.controller.exit(),false);assert.equal(await f.controller.exit(),false);
  assert.equal(count(f,'piecePlacement.cancel'),1);assert.equal(count(f,'game.close'),0);
  completed=true;assert.equal(await f.controller.exit(),true);assert.equal(f.controller.state.page,'games');
  assert.equal(count(f,'game.close'),1);
});
test('数子取消保留引擎/局面/用时，确认才按执方判定胜负并关闭引擎',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='game.score'?{score:32.5,blackArea:60,whiteArea:20,boardSize:9,territory:[]}:invoke(m,p);
  const position=C.stable(f.controller.state.position);const id=f.device.engineId;
  f.controller.toggleMenu();await f.controller.analysis('score');f.controller.cancelAnalysis();
  assert.equal(f.device.engineId,id);assert.equal(C.stable(f.controller.state.position),position);
  assert.equal(f.controller.state.menu,false);assert(!f.controller.state.result);assert.equal(count(f,'game.close'),0);
  f.controller.toggleMenu();await f.controller.analysis('score');f.controller.confirmScore();
  assert.equal(f.controller.state.result.outcome,'win');assert.equal(f.controller.state.result.winnerSide,'black');
  await until(f,s=>s.phase==='result');assert.equal(count(f,'game.close'),1);
});
test('拒绝过期或非法数子结果，不结束对局',async()=>{
  const f=await ready();f.controller.toggleMenu();await f.controller.analysis('score');
  f.controller.state.ply+=1;assert.throws(()=>f.controller.confirmScore(),/数子结果已失效/);
  assert(!f.controller.state.result);assert.equal(count(f,'game.close'),0);
  assert.throws(()=>C.scoreDecision({blackArea:90,whiteArea:1,boardSize:9},f.config),/数子面积无效/);
  assert.equal(C.scoreDecision({blackArea:20,whiteArea:60,boardSize:9},f.config).outcome,'loss');
});
test('没有已确认棋步时拒绝悔棋，不发送实体摆棋',async()=>{
  const f=await ready();f.controller.toggleMenu();const submitted=count(f,'piecePlacement.submit');
  await assert.rejects(f.controller.undo(),/当前不能悔棋/);
  assert.equal(count(f,'piecePlacement.submit'),submitted);assert(f.device.engineId);
});
for (const game of ['xiangqi','go','gomoku','chess','draughts']) {
  test(`${game} 悔棋重放规则历史并复核实体棋盘`, async()=>{
    const f=await ready(game); edit(f); f.controller.confirm(false);
    await until(f,s=>s.phase==='human'&&s.ply===2);
    const before=count(f,'piecePlacement.submit');
    f.controller.toggleMenu(); await f.controller.undo();
    await until(f,s=>s.phase==='human'&&s.ply===0);
    assert.equal(count(f,'game.undo'),1);
    assert.equal(count(f,'piecePlacement.submit'),before+1);
    assert.equal(f.calls.filter(c=>c.method==='piecePlacement.submit').at(-1).params.scenario,'restore');
    assert.equal(f.controller.state.turn,'human');
    assert(f.calls.filter(c=>c.method==='tts.speak').some(c=>c.params.text==='正在悔棋，请稍候'));
    assert(f.calls.filter(c=>c.method==='tts.speak').some(c=>c.params.text==='悔棋完成，轮到你走棋'));
    assert.deepEqual(f.controller.clock.reasons,{});
  });
}

test('放子超时不重放已成功取子，不确认引擎或切换人方',async()=>{
  const f=await ready('xiangqi');edit(f);f.controller.confirm(false);await until(f,s=>s.phase==='robot_execute');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>{if(m==='arm.moveTo'&&p.action==='place')throw C.error('TIMEOUT','lost');return invoke(m,p);};
  await f.controller.step();
  assert(f.device.unknown);assert.equal(f.controller.motion.index,1);assert(f.controller.motion.inFlight);
  assert.equal(await f.controller.retry(),false);
  assert.equal(count(f,'arm.moveTo'),2);assert.equal(count(f,'game.confirmRobotMove'),0);
  assert.equal(count(f,'piecePlacement.submit'),1);assert.equal(f.controller.state.turn,'robot');
});
test('数子先核验真实棋盘，未确认变化不调用计分引擎',async()=>{
  const f=await ready();edit(f);f.controller.toggleMenu();await f.controller.analysis('score');
  assert.match(f.controller.state.analysis.error,/未确认/);assert.equal(count(f,'game.score'),0);
  f.controller.cancelAnalysis();assert(!f.controller.state.result);assert(f.device.engineId);
});
test('取消在途数子时丢弃迟到的观察结果，不重新弹窗或请求计分',async()=>{
  const f=await ready();let release;
  f.device.observe=()=>new Promise(resolve=>{release=resolve;});
  f.controller.toggleMenu();const pending=f.controller.analysis('score');
  f.controller.toggleMenu();release(f.mock.board);await pending;
  assert.equal(f.controller.state.dialog,'');assert.equal(f.controller.state.menu,false);
  assert.equal(count(f,'game.score'),0);assert(!f.controller.state.result);
});

test('视觉返回其他会话的局面时拒绝继续采集',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=async(m,p)=>{const value=await invoke(m,p);if(m==='visionControl.observe')value.sessionId='foreign';return value;};
  await assert.rejects(f.device.observe(f.config),{code:'INVALID_RESPONSE'});
  await assert.rejects(f.device.observe(f.config),{code:'OUTCOME_UNKNOWN'});
});
test('Home 与终局以外的直接退出同样显式释放视觉会话',async()=>{
  const f=await ready();await f.controller.exit();
  assert.equal(count(f,'visionControl.release'),1);
  assert.equal(f.device.visionSession,null);
  await f.device.closeVision();assert.equal(count(f,'visionControl.release'),1);
});

test('明确释放失败后保留会话，显式清理成功才允许新局',async()=>{
  const f=await ready();const invoke=f.mock.invoke.bind(f.mock);let fail=true;
  f.mock.invoke=(m,p)=>{if(m==='visionControl.release'&&fail)throw C.error('DEVICE_ERROR','close');return invoke(m,p);};
  await assert.rejects(f.device.closeVision());assert(f.device.visionSession);assert(f.device.cleanupFailure);
  fail=false;await f.device.closeVision();assert.equal(f.device.cleanupFailure,null);
  await f.device.classify(f.config);assert.equal(count(f,'visionControl.initialize'),2);
});

test('乱局恢复只摆回最后确认局面，不提交引擎走法或改变棋谱',async()=>{
  const f=await ready('xiangqi'),position=C.clone(f.controller.state.position);
  edit(f);f.controller.toggleMenu();f.controller.restoreBoard();
  await until(f,s=>s.phase==='human');
  assert.equal(f.controller.state.ply,0);assert.deepEqual(f.controller.state.position,position);
  const last=f.calls.filter(c=>c.method==='piecePlacement.submit').pop();
  assert.equal(last.params.scenario,'restore');
  assert.equal(count(f,'game.commitHumanMove'),0);assert.equal(count(f,'game.planRobotMove'),0);
});


for (const game of ['xiangqi','chess','draughts','go','gomoku']) {
  test(`${game} 显式行棋重试先回 ready，再观察和解析剩余坐标`,async()=>{
    const f=await ready(game);edit(f);f.controller.confirm(false);
    await until(f,s=>s.phase==='robot_execute');
    const invoke=f.mock.invoke.bind(f.mock);let fail=true;
    f.mock.invoke=(m,p)=>{
      if(m==='visionControl.resolveCoordinates'&&fail){fail=false;throw C.error('DEVICE_ERROR','coordinate unavailable');}
      return invoke(m,p);
    };
    await f.controller.step();assert.equal(f.controller.state.error.retry,true);
    const before=f.calls.length, planId=f.controller.plan.planId;
    await f.controller.retry();await until(f,s=>s.phase==='human'&&s.ply===2);
    const methods=f.calls.slice(before).map(c=>c.method);
    assert(methods.indexOf('arm.resetJoint')>=0);
    assert(methods.indexOf('arm.resetJoint')<methods.indexOf('visionControl.observe'));
    assert(methods.indexOf('visionControl.observe')<methods.indexOf('visionControl.resolveCoordinates'));
    assert(methods.indexOf('visionControl.resolveCoordinates')<methods.indexOf('arm.moveTo'));
    assert.equal(methods.filter(m=>m==='visionControl.classify'||m==='visionControl.locate').length,0);
    assert.equal(count(f,'game.planRobotMove'),1);
    assert.equal(f.calls.find(c=>c.method==='game.confirmRobotMove').params.planId,planId);
  });
}

for (const failure of ['TIMEOUT','DEVICE_ERROR','not-ready']) {
  test(`重试复位 ${failure} 时禁止采图和取放并保持锁止`,async()=>{
    const f=await ready('gomoku');edit(f);f.controller.confirm(false);
    await until(f,s=>s.phase==='robot_execute');
    const invoke=f.mock.invoke.bind(f.mock);let retry=false;
    f.mock.invoke=(m,p)=>{
      if(!retry&&m==='visionControl.resolveCoordinates')throw C.error('DEVICE_ERROR','coordinate unavailable');
      if(retry&&m==='arm.resetJoint'){
        if(failure==='not-ready')return {completed:true,state:'idle'};
        throw C.error(failure,'reset failed');
      }
      return invoke(m,p);
    };
    await f.controller.step();assert.equal(f.controller.state.error.retry,true);
    retry=true;const before=f.calls.length;
    await f.controller.retry();await f.controller.step();
    const methods=f.calls.slice(before).map(c=>c.method);
    assert.equal(methods.filter(m=>m==='arm.resetJoint').length,1);
    assert.equal(methods.filter(m=>m.startsWith('visionControl.')||m==='arm.moveTo').length,0);
    assert.equal(f.device.unknown,true);
    assert.equal(f.controller.motion.inFlight,true);
    assert.equal(f.controller.motion.refreshRequired,true);
    assert.equal(f.controller.state.error.retry,false);
    assert.equal(await f.controller.retry(),false);
    assert.equal(count(f,'game.confirmRobotMove'),0);
  });
}

// 对弈应用的真实摆棋暂停路径：显式类型、屏幕同文案与单次TTS。
for (const [game, type, name] of [['chess',18,'白后'],['chess',14,'黑马'],
    ['xiangqi',32,'黑士'],['go',1,'黑子'],['gomoku',2,'白子'],['chess','18','棋子']]) {
  test('缺子求助用于play-chess：' + game + '/' + type, async () => {
    const f = await fixture(game);
    await until(f,s=>s.phase==='wait_prepare');
    const before = count(f,'tts.speak');
    Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',
      inventoryPieceClass:type,missingChess:[18],to:[0,0]}});
    await f.controller.step();
    await new Promise(resolve=>setImmediate(resolve));
    const text='要抓的'+name+'找不到';
    assert.equal(f.controller.state.phase,'job_paused');
    assert.equal(f.controller.state.message,text);
    assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,text);
    const vm=require('node:vm'),fs=require('node:fs');
    const context={window:{ChessCore:C}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../view.js'),'utf8'),context);
    const view=context.window.ChessView.prototype;
    assert.equal(view.jobMessage(f.controller.state.job),text);
    assert(view.clockIssue.call(view,f.controller.state).includes(text));
    f.mock.job.revision+=1;
    await f.controller.pollJob();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count(f,'tts.speak'),before+1);
    assert.equal(f.controller.waitPhase,'wait_prepare');
    const jobId=f.device.jobId;
    await f.controller.resumeJob();
    assert.equal(f.device.jobId,jobId);
    f.mock.job.state='human-action-required';
    f.mock.job.revision+=1;
    await f.controller.step();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count(f,'tts.speak'),before+2);
    assert.equal(count(f,'piecePlacement.submit'),1);
  });
}

test('缺子类型不跨棋类、不从缺失列表猜；阻挡/未知/无进展优先',()=>{
  for(const type of [32,0,23,1,1.5,null,[18],NaN]) {
    assert.equal(C.jobMessage({gameType:'chess',requiredAction:{reason:'inventory-missing',
      inventoryPieceClass:type,missingChess:[18],to:[0,0]}}),'要抓的棋子找不到');
  }
  const job={gameType:'chess',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18,currentPieceClass:14}};
  assert.equal(C.jobMessage(job),'要抓的黑马找不到');
  assert.match(C.jobMessage(Object.assign({},job,{state:'paused-obstruction'})),/阻挡/);
  assert.match(C.jobMessage(Object.assign({},job,{state:'outcome-unknown'})),/结果未知/);
  assert.match(C.jobMessage(Object.assign({},job,{error:{code:'NO_PROGRESS'}})),/无进展/);
});

test('后台丢弃迟到的求助能力回包，不发旧TTS',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  const before=count(f,'tts.speak'),invoke=f.mock.invoke.bind(f.mock);
  let release;
  f.mock.invoke=(method,params)=>method==='device.getCapabilities'
    ?new Promise(resolve=>{release=()=>resolve(invoke(method,params));}):invoke(method,params);
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof release,'function');
  f.controller.suspend();release();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(count(f,'tts.speak'),before);
});

test('恢复前请求一次stop，原speak未收尾不与普通播报重叠',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  const invoke=f.mock.invoke.bind(f.mock);let finish;
  f.mock.invoke=(m,p)=>m==='tts.speak'?new Promise(resolve=>{finish=resolve;}):invoke(m,p);
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof finish,'function');
  await f.controller.resumeJob();f.controller.stopAssistSpeech();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(count(f,'tts.stop'),1);
  await assert.rejects(f.device.speak('下一段'),error=>error.code==='BUSY');
  finish({cancelled:true});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.device.assistSpeech.busy(),false);
});

test('缺少TTSstop能力仍显示具名提示，且不阻止同任务继续',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  const before=count(f,'tts.speak'),invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=async(m,p)=>{
    const result=await invoke(m,p);
    if(m==='device.getCapabilities')result.capabilities=result.capabilities.filter(c=>c.name!=='tts.stop');
    return result;
  };
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.controller.state.message,'要抓的白后找不到');
  assert.equal(count(f,'tts.speak'),before);
  await f.controller.resumeJob();assert.equal(f.controller.state.phase,'wait_prepare');
});

test('求助等待在途开场语音收尾，不能漏播或重叠',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  const invoke=f.mock.invoke.bind(f.mock);let finish,first=true;
  f.mock.invoke=(m,p)=>{
    if(m==='tts.speak'&&first){first=false;return new Promise(resolve=>{finish=resolve;});}
    return invoke(m,p);
  };
  const pending=f.device.speak('前一段播报');
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,'前一段播报');
  finish({completed:true});await pending;await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,'要抓的白后找不到');
});

test('求助TTS断网不成为对局错误，不阻止恢复',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  const invoke=f.mock.invoke.bind(f.mock);
  f.mock.invoke=(m,p)=>m==='tts.speak'?Promise.reject(C.error('UNAVAILABLE','offline')):invoke(m,p);
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',inventoryPieceClass:18}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.controller.state.message,'要抓的白后找不到');assert.equal(f.controller.state.error,null);
  await f.controller.resumeJob();assert.equal(f.controller.state.phase,'wait_prepare');
});

for(const game of ['xiangqi','chess','go','gomoku','draughts']) {
  test('正常行棋二次空吸具名同文案求助：'+game,async()=>{
    const f=await ready(game);edit(f);f.controller.confirm(false);
    await until(f,s=>s.phase==='robot_execute');
    const invoke=f.mock.invoke.bind(f.mock);let empties=2;
    f.mock.invoke=async(m,p)=>{
      if(m==='arm.moveTo'&&p.action==='pick'&&empties-- > 0){
        const error = C.error('DEVICE_ERROR', 'MCU_PICK_EMPTY: tilted source');
        error.nativeCode = 26;
        error.detail = {reason: 'EMPTY_PICK', operationOutcome: 'unknown'};
        throw error;
      }
      return invoke(m,p);
    };
    await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
    const error=f.controller.state.error;
    assert.equal(error.code,'EMPTY_PICK_RETRY_REQUIRED');
    assert.match(error.message,/^要抓的(红帅|红仕|红相|红马|红车|红炮|红兵|黑将|黑士|黑象|黑马|黑车|黑炮|黑卒|白王|白后|白象|白马|白车|白兵|黑王|黑后|黑兵|黑子|白子)吸不上$/);
    assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,error.message);
    assert.equal(f.controller.motion.failedPick.currentPieceClass,error.currentPieceClass);
    assert.equal(f.controller.motion.failedPick.index,f.controller.motion.index);
    assert(f.calls.filter(c=>c.method==='arm.moveTo').every(c=>!('currentPieceClass' in c.params)));
    const vm=require('node:vm'),fs=require('node:fs'),context={window:{ChessCore:C}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../view.js'),'utf8'),context);
    const view=context.window.ChessView.prototype,html=view.clockIssue.call(view,f.controller.state);
    assert(html.includes(error.message));assert(!html.includes('EMPTY_PICK_RETRY_REQUIRED'));
    const countBefore=count(f,'tts.speak');f.controller.emit();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(count(f,'tts.speak'),countBefore);
    await f.controller.retry();await until(f,s=>s.phase==='human'&&s.ply===2);
    assert.equal(count(f,'arm.recoverEmptyPick'),2);
    assert.equal(f.controller.motion.failedPick,null);
  });
}

test('摆棋重复空吸只消费当前动作类型，不冒用库存类型',async()=>{
  const f=await fixture('chess');await until(f,s=>s.phase==='wait_prepare');
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'repeated-empty-pick',
    currentPieceClass:18,inventoryPieceClass:14}});
  await f.controller.step();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.controller.state.message,'要抓的白后吸不上');
  assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,'要抓的白后吸不上');
  assert.equal(C.jobMessage({gameType:'chess',requiredAction:{reason:'repeated-empty-pick',inventoryPieceClass:18}}),
    '要抓的棋子吸不上');
});

test('多种缺子的屏幕和语音同时列出黑马、黑炮，重复类型去重', async () => {
  const f = await fixture('xiangqi');
  await until(f,s=>s.phase==='wait_prepare');
  Object.assign(f.mock.job,{state:'human-action-required',requiredAction:{reason:'inventory-missing',
    inventoryPieceClasses:[34,36,34]}});
  await f.controller.step();
  await new Promise(resolve=>setImmediate(resolve));
  const text='要抓的黑马、黑炮找不到';
  assert.equal(f.controller.state.message,text);
  assert.equal(f.calls.filter(c=>c.method==='tts.speak').at(-1).params.text,text);
  for (const types of [[34,'36'],[34,14],[]]) {
    assert.equal(C.jobMessage({gameType:'chinese-chess',requiredAction:{reason:'inventory-missing',
      inventoryPieceClasses:types}}),'要抓的棋子找不到');
  }
  assert.equal(C.jobMessage({gameType:'chess',requiredAction:{reason:'inventory-missing',
    inventoryPieceClasses:[14,15]}}),'要抓的黑马、黑车找不到');
});
