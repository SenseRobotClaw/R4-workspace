/* 需求 REQ-PC-002/003/010/011：棋种适配、规格交集、局面与棋钟边界。 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
const Clock = require('../clock.js');
const Mock = require('../mock.js');
const Device = require('../device.js');
function config(game, size) {
  return {game, level: 1, humanSide: C.spec(game).sides[0],
    profile: Mock.profiles().find(p => p.gameType === C.spec(game).type && p.cols === size)};
}
for (const [game, size] of [['xiangqi',9],['go',9],['go',13],['go',19],['gomoku',15],['gomoku',19],['chess',8],['draughts',8],['draughts',10]]) {
  test(`${game} ${size} 开局与摆棋目标尺寸一致`, () => {
    const c = config(game, size);
    const position = C.opening(c);
    const cells = C.board(position.value, c.profile.rows, c.profile.cols, game);
    const target = C.placement(c, position, 'opening');
    assert.equal(target.targetFen, C.encode(cells));
    assert.equal(target.humanType, c.humanSide);
    assert.equal(target.scenario, 'opening');
    if (game === 'draughts') assert.equal(cells.flat().filter(Boolean).length, size === 10 ? 40 : 24);
  });
}
test('拒绝异常行数、超宽游程、控制字符及未知棋子', () => {
  for (const value of ['8/8','0/8/8/8/8/8/8/8','99/8/8/8/8/8/8/8','8/8/8/8/8/8/8/7z','8\n/8/8/8/8/8/8/8']) {
    assert.throws(() => C.board(value,8,8,'chess'));
  }
});
test('动态棋种目录仅显示引擎与摆棋共同支持的规格与产品固定规格', async () => {
  const mock = new Mock();
  const device = new Device({invoke: mock.invoke.bind(mock)});
  const catalog = await device.initialize();
  assert.equal(catalog.length, 5);
  assert(catalog.every(item => item.available));
  assert.deepEqual(catalog.find(item => item.spec.id === 'gomoku').profiles.map(p => p.cols), [15]);
  assert.deepEqual(catalog.find(item => item.spec.id === 'draughts').profiles.map(p => p.cols), [10]);
  assert.deepEqual(catalog.find(item => item.spec.id === 'go').profiles.map(p => p.cols), [9,13,19]);
  mock.invoke = async method => method === 'device.getCapabilities' ? {capabilities: []} : assert.fail('缺失能力时不能调用插件');
  const missing = await new Device({invoke: mock.invoke}).initialize();
  assert(missing.every(item => !item.available));
});
test('围棋路数按9、13、19展示，不随原生公告顺序变化', async () => {
  const mock = new Mock();
  const device = new Device({invoke: async (method, params) => {
    const result = await mock.invoke(method, params);
    if (method === 'piecePlacement.getProfiles') result.profiles.reverse();
    return result;
  }});
  const catalog = await device.initialize();
  assert.deepEqual(catalog.find(item => item.spec.id === 'go').profiles.map(p => p.cols), [9,13,19]);
});
test('同一棋盘的引擎字段变化不伪造实物走棋', () => {
  const c = config('chess',8);
  const initial = C.opening(c);
  const observed = C.observed(initial.value, initial, c);
  assert(C.sameBoard(initial, observed, c));
});
test('国际象棋双步兵正确更新行棋方、过路兵和回合计数', () => {
  const c = config('chess',8);
  const initial = C.opening(c);
  const cells = C.board(initial.value,8,8,'chess');
  cells[4][4] = cells[6][4]; cells[6][4] = '';
  assert.equal(C.observed(C.encode(cells),initial,c).value,
    'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
});
test('王移位和角车丢失使对应易位权失效', () => {
  const c = config('chess',8);
  const previous = {format:'fen', value:'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 6 8',metadata:{}};
  const cells = C.board(previous.value,8,8,'chess');
  cells[7][5] = 'K'; cells[7][4] = ''; cells[0][0] = '';
  const result = C.observed(C.encode(cells), previous, c);
  assert.equal(result.value.split(' ')[2], 'k');
  assert.equal(result.value.split(' ')[4], '7');
});
test('围棋 pass 元数据明确且棋盘不改变', () => {
  const c = config('go',9);
  const initial = C.opening(c);
  const result = C.observed(initial.value, initial, c, true);
  assert.deepEqual(result.metadata, {pass:true});
  assert(C.sameBoard(initial, result, c));
});
test('棋钟按差值累计，嵌套暂停互不解除，切换方不产生跳时', () => {
  let time = 0;
  const clock = new Clock(() => time);
  clock.switchTo('human'); time = 1500;
  clock.pause('menu'); time = 8000;
  clock.pause('fault'); clock.resume('menu'); time = 10000;
  assert.equal(clock.snapshot().human,1500);
  clock.resume('fault'); time = 11000;
  clock.switchTo('robot'); time = 13500;
  assert.deepEqual(clock.snapshot(), {human:2500,robot:2500});
  assert.equal(C.time(3723000), '01:02:03');
});
test('存储对账比较忽略对象顺序并遵循 JSON 的 undefined 处理', () => {
  const value={b:1,unused:undefined,a:{z:3,x:2},items:[undefined,1]};
  assert.equal(C.stable(value), C.stable(JSON.parse(JSON.stringify(value))));
  assert.equal(C.stable({a:2,b:1}),C.stable({b:1,a:2}));
});

test('非正方形引擎 width/height 尺寸匹配象棋行列，拒绝颠倒和不匹配尺寸', async () => {
  const mock = new Mock();
  const games = await mock.invoke('game.list', {});
  const profiles = await mock.invoke('piecePlacement.getProfiles', {});
  const map = C.capabilities(await mock.invoke('device.getCapabilities', {}));
  const engine = games.games.find(game => game.game === 'xiangqi');
  engine.boardSizes = [{width:9,height:10}];
  let item = C.catalog(games,profiles,map).find(game => game.spec.id === 'xiangqi');
  assert.equal(item.available,true);
  assert.equal(item.profiles[0].profile,'chinese-chess');
  for (const size of [{width:10,height:9},{width:9,height:9},{width:'9',height:10}]) {
    engine.boardSizes=[size];
    item=C.catalog(games,profiles,map).find(game=>game.spec.id==='xiangqi');
    assert.equal(item.available,false);
    assert.match(item.reason,/没有匹配的棋盘规格/);
  }
});

test('视觉未公告的规格不会进入可选目录',async()=>{
  const mock=new Mock();const invoke=mock.invoke.bind(mock);
  const device=new Device({invoke:async(m,p)=>{
    const value=await invoke(m,p);
    if(m==='device.getCapabilities')value.capabilities.find(v=>v.name==='visionControl.initialize').options.profiles=
      Mock.profiles().filter(v=>v.profile!=='go-19');
    return value;
  }});
  const catalog=await device.initialize();
  assert.deepEqual(catalog.find(v=>v.spec.id==='go').profiles.map(v=>v.cols),[9,13]);
});

test('中国象棋开局与视觉提交使用纯棋盘 xfen，拒绝附加国象字段',()=>{
  const c=config('xiangqi',9);const initial=C.opening(c);
  assert(!/\s/.test(initial.value));
  assert.deepEqual(C.observed(initial.value,initial,c,false),initial);
  assert.throws(()=>C.validatePosition({format:'xfen',value:initial.value+' w - - 0 1',metadata:{}},c),{code:'INVALID_RESPONSE'});
});
