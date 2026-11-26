/* 正常行棋动作编译：引擎规范坐标转 MCU 棋盘格；不观察棋盘、不调用摆棋。 */
(function (root, factory) {
  'use strict';
  var api = factory(typeof module === 'object' && module.exports ? require('./core.js') : root.ChessCore);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessMotion = api;
}(typeof window !== 'undefined' ? window : global, function (C) {
  'use strict';
  function point(p, config) {
    C.require(p && Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0
      && p.x < config.profile.cols && p.y < config.profile.rows, '动作坐标越界');
    // 黑白子棋种的引擎局面直接沿用 observe 的原生 FEN 格点；
    // resolveCoordinates 查询同一格点，原生浮点回包直接用于机械臂，不能再次按执方镜像。
    if (config.game === 'go' || config.game === 'gomoku') return {x:p.x, y:p.y};
    // 其他棋种保留各自已接入的 MCU 板格朝向转换。
    return config.humanSide === C.spec(config.game).first
      ? {x: config.profile.cols - 1 - p.x, y: p.y}
      : {x: p.x, y: config.profile.rows - 1 - p.y};
  }
  function board(position, c) { return C.board(position.value.split(' ')[0], c.profile.rows, c.profile.cols, c.game); }
  // 先完整编译逻辑取放，拒绝不支持的实体升变；不得执行一半才发现特殊走法缺失。
  function transfers(config, plan) {
    C.validateMove(plan.move, config);
    var m = plan.move, a = m.attributes || {}, steps = m.steps || [], moves = [];
    var before = board(plan.basePosition, config), after = board(plan.expectedPosition, config);
    C.require(!a.promotion, '实体升变/升王尚无换子动作契约', 'NOT_SUPPORTED');
    function transfer(from, to) { moves.push({from: from, to: to}); }
    function at(p) { point(p, config); return before[p.y][p.x]; }
    function remove(p) { C.require(at(p), '待移除位置没有棋子'); transfer({board: p}, {discard: true}); before[p.y][p.x] = ''; }
    if (m.kind === 'pass') { C.require(C.encode(before) === C.encode(after), '停一手不能改变棋盘'); return moves; }
    if (m.kind === 'placement') {
      C.require(['go', 'gomoku'].indexOf(config.game) >= 0 && steps.length === 1, '放子走法无效');
      C.require(!at(steps[0]), '落点已占用');
      var side = C.other(config.game, config.humanSide), stone = side === 'black' ? 'b' : 'w';
      transfer({supply: side}, {board: steps[0]}); before[steps[0].y][steps[0].x] = stone;
      // 依据引擎目标局面编译提子，不能丢失围棋复合 effects。
      before.forEach(function (row, y) { row.forEach(function (piece, x) {
        if (piece && !after[y][x]) remove({x: x, y: y});
      }); });
    } else {
      C.require(steps.length >= 2 && (m.kind === 'path' || steps.length === 2), '移动路径无效');
      var from = steps[0], to = steps[steps.length - 1], piece = at(from);
      C.require(piece, '行棋来源没有棋子');
      if (a.capturedAt) remove(a.capturedAt);
      else if ((to.x !== from.x || to.y !== from.y) && at(to)) remove(to);
      (a.captures || []).forEach(remove);
      for (var i = 1; i < steps.length; i += 1) transfer({board: steps[i - 1]}, {board: steps[i]});
      before[from.y][from.x] = ''; before[to.y][to.x] = piece;
      if (a.rookMove) {
        var rook = at(a.rookMove.from); C.require(rook && /r/i.test(rook) && !at(a.rookMove.to), '易位车坐标无效');
        transfer({board: a.rookMove.from}, {board: a.rookMove.to});
        before[a.rookMove.from.y][a.rookMove.from.x] = ''; before[a.rookMove.to.y][a.rookMove.to.x] = rook;
      }
    }
    C.require(C.encode(before) === C.encode(after), '走法动作与引擎目标局面不一致');
    return moves;
  }
  // 在第一条运动前验证整段资源；棋盒坐标来自原生视觉，不猜测供子点或弃子点。
  function commands(config, moves, resources) {
    resources = resources || {supplies: [], discards: []};
    var discarded = 0, supplied = 0, requests = [];
    function target(p) {
      if (p.board) return Object.assign({frame: 'board'}, point(p.board, config));
      var value = p.supply ? resources.supplies[supplied++] : resources.discards[discarded++];
      C.require(value && value.frame === 'piece-box' && Number.isFinite(value.x) && Number.isFinite(value.y)
        && (!p.supply || value.side === p.supply), '棋盒资源不足或坐标无效', 'INVENTORY_MISSING');
      return {frame: value.frame, x: value.x, y: value.y};
    }
    moves.forEach(function (move) {
      requests.push(Object.assign(target(move.from), {boardMode: config.profile.boardMode, action: 'pick', speed: 15}));
      requests.push(Object.assign(target(move.to), {boardMode: config.profile.boardMode, action: 'place', speed: 15}));
    });
    return requests;
  }
  // 为每条取、放指令保存实物棋盘应有的中间局面。吸空恢复只核验失败
  // 指令之前的局面，因而不重放已确认的吃子、取子或放子。
  function checkpoints(config, plan, moves) {
    var current = board(plan.basePosition, config), target = board(plan.expectedPosition, config), result = [];
    // 中间局面只改变棋盘首段；国际象棋/跳棋仍须携带原局面的 FEN 附加字段，
    // 否则验盘前的格式校验会把可恢复的吸空误判为无效局面。
    var first = plan.basePosition.value.split(/\s+/)[0];
    var suffix = plan.basePosition.value.slice(first.length);
    function position() { return {format: plan.basePosition.format, value: C.encode(current) + suffix, metadata: {}}; }
    moves.forEach(function (move) {
      result.push(position());
      var piece = move.from.board ? current[move.from.board.y][move.from.board.x] : '';
      if (move.from.board) current[move.from.board.y][move.from.board.x] = '';
      result.push(position());
      if (move.to.board) current[move.to.board.y][move.to.board.x] = piece || target[move.to.board.y][move.to.board.x];
    });
    return result;
  }
  // 每条pick绑定已验证检查点中的来源；捕获、易位及连续跳吃按实际取子顺序区分。
  // 返回值与命令数组一一对应，place为0；元数据不加入arm.moveTo请求。
  function pickPieceClasses(config, moves, positions) {
    var result = [];
    moves.forEach(function (move, index) {
      var piece = '';
      if (move.from.board) {
        var cells = board(positions[index * 2], config);
        piece = cells[move.from.board.y][move.from.board.x];
      } else if (['go','gomoku'].indexOf(config.game) >= 0) {
        piece = move.from.supply === 'black' ? 'b' : move.from.supply === 'white' ? 'w' : '';
      }
      result.push(C.pieceClass(config.game, piece), 0);
    });
    return result;
  }
  return {pickPieceClasses: pickPieceClasses, transfers: transfers, commands: commands, checkpoints: checkpoints, point: point};
}));
