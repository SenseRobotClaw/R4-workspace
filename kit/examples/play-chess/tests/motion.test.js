/* 正常走法必须完整编译；禁止用整盘摆棋代替特殊动作，禁止半步执行。 */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const C=require('../core.js'), M=require('../chess-motion.js');
function config(game, side) {const n=game==='xiangqi'?9:game==='go'?9:8;
  return {game,humanSide:side||C.spec(game).first,profile:{cols:n,rows:game==='xiangqi'?10:n,boardMode:game==='xiangqi'?0:3}};}
function plan(c, entries, steps, attributes, expected) {
  const empty=()=>Array.from({length:c.profile.rows},()=>Array(c.profile.cols).fill(''));
  const a=empty(),b=empty();entries.forEach(([x,y,p])=>a[y][x]=p);expected.forEach(([x,y,p])=>b[y][x]=p);
  return {move:{kind:c.game==='go'?'placement':c.game==='draughts'?'path':'coordinate',steps,attributes:attributes||{}},
    basePosition:{value:C.encode(a)},expectedPosition:{value:C.encode(b)}};
}
test('中象执方映射与现有中象直接动作一致',()=>{
  assert.deepEqual(M.point({x:3,y:0},config('xiangqi','red')),{x:5,y:0});
  assert.deepEqual(M.point({x:3,y:0},config('xiangqi','black')),{x:3,y:9});
});
for (const game of ['go','gomoku']) {
  for (const side of ['black','white']) {
    test(`${game} 人执${side}：非中心落点与后续视觉 FEN 格点一致`,()=>{
      const c=config(game,side);
      c.profile.cols=15;c.profile.rows=15;
      const p=plan(c,[[7,7,side==='black'?'b':'w']],[{x:9,y:9}],{},
        [[7,7,side==='black'?'b':'w'],[9,9,side==='black'?'w':'b']]);
      p.move.kind='placement';
      const moves=M.transfers(c,p);
      const commands=M.commands(c,moves,{supplies:[{frame:'piece-box',side:C.other(game,side),x:-3.25,y:2.75}],discards:[]});
      assert.deepEqual(commands[0],{frame:'piece-box',x:-3.25,y:2.75,boardMode:c.profile.boardMode,action:'pick',speed:15});
      assert.equal(commands[1].x,9);assert.equal(commands[1].y,9);
      const observed=C.board(p.basePosition.value,15,15,game);
      observed[commands[1].y][commands[1].x]=side==='black'?'w':'b';
      assert.equal(C.encode(observed),p.expectedPosition.value);
      for(const cell of [{x:0,y:0},{x:14,y:14},{x:2,y:11}]) assert.deepEqual(M.point(cell,c),cell);
    });
  }
}
test('吃子先移除目标，再移动行棋棋子，资源不足时整段拒绝',()=>{
  const c=config('xiangqi'),p=plan(c,[[0,0,'r'],[0,3,'P']],[{x:0,y:0},{x:0,y:3}],{},[[0,3,'r']]);
  const moves=M.transfers(c,p);assert.equal(moves.length,2);
  assert.throws(()=>M.commands(c,moves),{code:'INVENTORY_MISSING'});
  const requests=M.commands(c,moves,{supplies:[],discards:[{frame:'piece-box',x:-2,y:3}]});
  assert.deepEqual(requests.map(p=>p.action),['pick','place','pick','place']);
  assert.equal(requests[1].frame,'piece-box');assert.equal(requests[3].y,3);
});
test('国象王车易位同时移动王和车，吃过路兵移除独立位置',()=>{
  const c=config('chess');
  const castle=plan(c,[[4,0,'k'],[7,0,'r']],[{x:4,y:0},{x:6,y:0}],{rookMove:{from:{x:7,y:0},to:{x:5,y:0}}},[[6,0,'k'],[5,0,'r']]);
  assert.equal(M.transfers(c,castle).length,2);
  const ep=plan(c,[[3,4,'p'],[4,4,'P']],[{x:3,y:4},{x:4,y:5}],{capturedAt:{x:4,y:4}},[[4,5,'p']]);
  assert.deepEqual(M.transfers(c,ep)[0].from.board,{x:4,y:4});
});
test('国跳连续跳吃保留所有落点与被吃子',()=>{
  const c=config('draughts'),p=plan(c,[[0,1,'p'],[1,2,'P'],[3,4,'P']],
    [{x:0,y:1},{x:2,y:3},{x:4,y:5}],{captures:[{x:1,y:2},{x:3,y:4}]},[[4,5,'p']]);
  const moves=M.transfers(c,p);assert.equal(moves.length,4);
  assert.deepEqual(moves[3].from.board,{x:2,y:3});
});
test('围棋从正确颜色棋盒供子，按目标局面完整提子',()=>{
  const c=config('go','white'),p=plan(c,[[1,1,'w']],[{x:2,y:1}],{},[[2,1,'b']]);
  const moves=M.transfers(c,p);assert.equal(moves.length,2);assert.equal(moves[0].from.supply,'black');
  const requests=M.commands(c,moves,{supplies:[{frame:'piece-box',x:-4,y:2,side:'black'}],discards:[{frame:'piece-box',x:14,y:2}]});
  assert.equal(requests.length,4);assert.equal(requests[0].frame,'piece-box');
});
test('不支持的实体升变和未解释的局面差异在运动前拒绝',()=>{
  const c=config('chess'),p=plan(c,[[0,1,'P']],[{x:0,y:1},{x:0,y:0}],{promotion:'q'},[[0,0,'Q']]);
  assert.throws(()=>M.transfers(c,p),{code:'NOT_SUPPORTED'});
  delete p.move.attributes.promotion;assert.throws(()=>M.transfers(c,p),/不一致/);
});

test('空吸类型绑定实际取子顺序，吃子先报被吃棋子而非主行棋子',()=>{
  const c=config('chess');
  const p=plan(c,[[0,0,'q'],[0,2,'N']],[{x:0,y:0},{x:0,y:2}],{},[[0,2,'q']]);
  const moves=M.transfers(c,p), positions=M.checkpoints(c,p,moves);
  assert.deepEqual(M.pickPieceClasses(c,moves,positions),[20,0,12,0]);
  const commands=M.commands(c,moves,{supplies:[],discards:[{frame:'piece-box',x:11,y:2}]});
  assert(commands.every(command=>!Object.prototype.hasOwnProperty.call(command,'currentPieceClass')));
});
test('易位的王和车、围棋供子和提子分别绑定来源类型',()=>{
  const c=config('chess');
  const p=plan(c,[[4,7,'K'],[7,7,'R']],[{x:4,y:7},{x:6,y:7}],
    {rookMove:{from:{x:7,y:7},to:{x:5,y:7}}},[[6,7,'K'],[5,7,'R']]);
  const moves=M.transfers(c,p);
  assert.deepEqual(M.pickPieceClasses(c,moves,M.checkpoints(c,p,moves)),[17,0,21,0]);
  const g=config('go','white');
  const placed=plan(g,[[0,0,'w']],[{x:3,y:3}],{},[[3,3,'b']]);
  const gm=M.transfers(g,placed);
  assert.deepEqual(M.pickPieceClasses(g,gm,M.checkpoints(g,placed,gm)),[1,0,2,0]);
});
test('类型映射覆盖五棋种，不接受多字符或未知符号',()=>{
  for(const [game,symbol,type] of [['xiangqi','a',32],['chess','Q',18],['go','b',1],
    ['gomoku','w',2],['draughts','P',39],['draughts','K',40],['draughts','p',41],['draughts','k',42]]) {
    assert.equal(C.pieceClass(game,symbol),type);
  }
  assert.equal(C.pieceClass('chess','QQ'),0);assert.equal(C.pieceClass('chess','A'),0);
});
