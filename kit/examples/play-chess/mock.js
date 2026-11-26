/* 显式浏览器 Mock：只验证页面和事务，不实现真实棋类规则、搜索或任何设备调用。 */
(function (root, factory) {
  'use strict';
  var api = factory(typeof module === 'object' && module.exports ? require('./core.js') : root.ChessCore,
    typeof module === 'object' && module.exports ? require('./device.js') : root.ChessDevice);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessMock = api;
}(typeof window !== 'undefined' ? window : global, function (C, Device) {
  'use strict';
  function profiles() {
    var list = [];
    [['xiangqi', [9]], ['go', [9, 13, 19]], ['gomoku', [15, 19]], ['chess', [8]], ['draughts', [8, 10]]].forEach(function (entry) {
      entry[1].forEach(function (size) {
        var s = C.spec(entry[0]);
        var name = s.id === 'xiangqi' ? 'chinese-chess' : s.id === 'chess' ? 'chess'
          : (s.id === 'draughts' ? 'draughts' : s.id) + '-' + size;
        var modes = {'chinese-chess': 0, 'go-9': 2, 'go-13': 1, 'go-19': 6,
          'gomoku-15': 9, 'gomoku-19': 6, chess: 3, 'draughts-8': 4, 'draughts-10': 5};
        list.push({gameType: s.type, profile: name,
          fenDialect: {xiangqi: 'xiangqi-fen', go: 'go-position-fen-v1', gomoku: 'gomoku-position-fen-v1', chess: 'chess-fen', draughts: 'draughts-fen'}[s.id],
          boardMode: modes[name], rows: s.id === 'xiangqi' ? 10 : size, cols: size});
      });
    });
    return list;
  }
  function Mock(storage) {
    this.config = null;
    this.board = '';
    this.engine = null;
    this.job = null;
    this.sequence = 0;
    this.token = '';
    this.plan = null;
    this.moveCount = 0;
    this.storage = storage;
    this.records = {};
    this.events = {};
    this.mode = 0;
  }
  Mock.prototype.setConfig = function (config) { this.config = config; };
  Mock.prototype.edit = function (x, y) {
    if (!this.config || !this.engine || this.engine.turn !== 'human') return;
    var cells = C.board(this.board, this.config.profile.rows, this.config.profile.cols, this.config.game);
    if (this.config.game === 'go' || this.config.game === 'gomoku') {
      cells[y][x] = cells[y][x] ? '' : this.config.humanSide === 'black' ? 'b' : 'w';
    } else if (this.selected) {
      cells[y][x] = cells[this.selected.y][this.selected.x];
      cells[this.selected.y][this.selected.x] = '';
      this.selected = null;
    } else if (cells[y][x]) this.selected = {x: x, y: y};
    this.board = C.encode(cells);
  };
  Mock.prototype.readRecord = function (key) {
    if (this.storage) {
      try { return JSON.parse(this.storage.getItem('play-chess-mock-' + key) || 'null'); } catch (_) {}
    }
    return this.records[key] || null;
  };
  Mock.prototype.makeMove = function () {
    var c = this.config;
    var cells = C.board(this.board, c.profile.rows, c.profile.cols, c.game);
    var side = C.other(c.game, c.humanSide);
    var steps = [];
    if (c.game === 'go' || c.game === 'gomoku') {
      for (var y = 0; y < cells.length && !steps.length; y += 1) {
        for (var x = 0; x < cells[y].length; x += 1) {
          if (!cells[y][x]) { cells[y][x] = side === 'black' ? 'b' : 'w'; steps = [{x: x, y: y}]; break; }
        }
      }
    } else {
      var upper = side === 'red' || side === 'white';
      var dy = upper ? -1 : 1;
      for (var r = 0; r < cells.length && !steps.length; r += 1) {
        for (var col = 0; col < cells[r].length; col += 1) {
          var piece = cells[r][col];
          var destX = c.game === 'draughts' ? col + 1 : col;
          if (piece && /[pP]/.test(piece) && (piece === piece.toUpperCase()) === upper
              && cells[r + dy] && destX < c.profile.cols && !cells[r + dy][destX]) {
            cells[r + dy][destX] = piece; cells[r][col] = '';
            steps = [{x: col, y: r}, {x: destX, y: r + dy}]; break;
          }
        }
      }
    }
    C.require(steps.length, 'Mock 无可演示走法', 'NOT_SUPPORTED');
    var position = C.observed(C.encode(cells), this.engine.position,
      Object.assign({}, c, {humanSide: side}), false);
    return {move: {kind: steps.length === 1 ? 'placement' : c.game === 'draughts' ? 'path' : 'coordinate',
      steps: steps, notation: 'Mock-' + (this.moveCount + 1), attributes: {}}, position: position};
  };
  Mock.prototype.reply = function (position, nextTurn) {
    var result = {position: C.clone(position), nextTurn: nextTurn,
      terminal: {ended: this.moveCount >= 6, outcome: this.moveCount >= 6 ? 'draw' : 'ongoing', winnerSide: ''}};
    if (result.terminal.ended) this.engine = null;
    return result;
  };
  Mock.prototype.invoke = async function (method, p) {
    p = p || {};
    if (method === 'device.getCapabilities') {
      return {runtimeMode: 'browser-mock', capabilities: Device.needed.concat(['game.analyze', 'game.score', 'visionControl.moveResources', 'tts.speak', 'tts.stop']).map(function (name) {
        return {name: Device.methods[name] || name, available: true, actions: [name],
          options: name === 'arm.setBoardMode' ? {modes: [0,1,2,3,4,5,6,7,8,9]}
            : name === 'arm.moveTo' ? {frames: ['board', 'piece-box']}
            : name === 'arm.recoverEmptyPick' ? {nativeCode:26, verification:'native-empty-pick-code', resetsJoint:true}
            : name === 'visionControl.initialize' ? {profiles: profiles()}
            : name === 'visionControl.resolveCoordinates' ? {preciseCoordinates:true, integerFallback:false} : {}};
      })};
    }
    if (method === 'visionControl.moveResources') return {sessionId:p.sessionId,
      gameType:this.config.profile.gameType, profile:this.config.profile.profile,
      supplies:p.supplySide ? [{frame:'piece-box',x:-3,y:1,side:p.supplySide}] : [],
      discards:Array.from({length:p.discardCount}, function (_, i) {return {frame:'piece-box',x:-3,y:i};})};
    if (method === 'arm.moveTo') {
      // Mock 演示计划只有一次搬运；放子完成才更新局面，关节复位不代表落子。
      if (this.plan && p.action === 'place') this.board = this.plan.expectedPosition.value.split(' ')[0];
      return {completed:true};
    }
    if (method === 'tts.speak') return {completed:true};
    if (method === 'tts.stop') return {accepted:true};
    if (method === 'arm.recoverEmptyPick') return {completed:true,state:'ready',verification:'native-empty-pick-code'};
    if (method === 'arm.resetJoint') {
      return {completed:true,state:'ready',recovered:false};
    }
    if (method === 'game.list') return {games: C.games.map(function (s) {
      return {game: s.id, available: true, levels: Array.from({length: s.id === 'xiangqi' ? 9 : s.id === 'go' ? 5 : 10}, function (_, i) { return i + 1; }), positionFormats: [s.format],
        boardSizes: s.id === 'xiangqi' ? [{width:9,height:10}] : s.id === 'chess' ? [8] : s.id === 'draughts' ? [8,10] : [9,13,15,19],
        sideVocabulary: s.sides, supportsAnalysis: s.id === 'go', supportsScoring: s.id === 'go'};
    })};
    if (method === 'piecePlacement.getProfiles') return {profiles: profiles()};
    if (method === 'arm.getStatus') return {connected: true, board: {mode: this.mode}};
    if (method === 'arm.setBoardMode') { this.mode = p.boardMode; return {completed: true, board: {mode: this.mode}}; }
    if (method === 'visionControl.initialize') {
      this.visionSession = {sessionId: 'mock-observer-' + (++this.sequence), gameType: p.gameType,
        profile: p.profile, rows: this.config.profile.rows, cols: this.config.profile.cols, ready: true};
      return C.clone(this.visionSession);
    }
    if (method.indexOf('visionControl.') === 0) {
      C.require(this.visionSession && this.visionSession.sessionId === p.sessionId, '观察会话不存在', 'INVALID_ARGUMENT');
      var identity = C.clone(this.visionSession);
      if (method === 'visionControl.release') { this.visionSession = null; return {released: true, sessionId: p.sessionId}; }
      if (method === 'visionControl.classify') return Object.assign(identity, {detected: true, nativeType: this.mode});
      if (method === 'visionControl.locate') return Object.assign(identity,
        {corners: [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,0],[1,0,0],[1,1,0],[0,1,0]]});
      if (method === 'visionControl.observe') {
        var cells = C.board(this.board, this.config.profile.rows, this.config.profile.cols, this.config.game);
        return Object.assign(identity, {nativeFen: this.board,
          count: cells.reduce(function (n, row) { return n + row.filter(Boolean).length; }, 0)});
      }
      if (method === 'visionControl.resolveCoordinates') {
        C.require(p.frame === 'board' && p.expectedNativeFen === this.board && Array.isArray(p.queries)
          && p.queries.length >= 1 && p.queries.length <= 2, '精确坐标请求无效');
        var ids = {};
        p.queries.forEach(function (query) {
          C.require(query && /^[a-zA-Z][a-zA-Z0-9-]{0,31}$/.test(query.id)
            && !ids[query.id] && (query.action === 'pick' || query.action === 'place') && query.cell
            && Number.isInteger(query.cell.x) && Number.isInteger(query.cell.y), '精确坐标查询无效');
          ids[query.id] = true;
        });
        return Object.assign(identity, {frame:'board', coordinates:p.queries.map(function (query) {
          return {id:query.id, action:query.action, cell:C.clone(query.cell), frame:'board', unit:'grid',
            x:query.cell.x + .13, y:query.cell.y + .21};
        })});
      }
    }
    if (method.indexOf('piecePlacement.') === 0) return this.placement(method, p);
    if (method.indexOf('storage.') === 0) return this.store(method, p);
    if (method.indexOf('game.') === 0) return this.game(method, p);
    throw C.error('NOT_SUPPORTED', 'Mock 未实现 ' + method);
  };
  Mock.prototype.placement = function (method, p) {
    if (method === 'piecePlacement.getActiveJob') return this.job && this.job.state !== 'completed'
      && this.job.state !== 'cancelled' && this.job.state !== 'failed' ? Object.assign({active: true}, this.job) : {active: false};
    if (method === 'piecePlacement.submit') {
      this.job = {jobId: 'mock-job-' + (++this.sequence), gameType: p.gameType, profile: p.profile,
        state: 'running', revision: 1, target: p.targetFen, attemptedActions: 0, completedActions: 0};
      return {accepted: true, jobId: this.job.jobId, revision: 1};
    }
    C.require(this.job && p.jobId === this.job.jobId, 'Mock 任务不存在', 'INVALID_ARGUMENT');
    if (method === 'piecePlacement.cancel') this.job.state = 'cancelled';
    else if (method === 'piecePlacement.resume') { this.job.state = 'running'; this.job.revision += 1; }
    else if (method === 'piecePlacement.getStatus' && this.job.state === 'running') {
      this.board = this.job.target;
      this.job.state = 'completed';
      this.job.revision += 1;
    }
    return C.clone(this.job);
  };
  Mock.prototype.store = function (method, p) {
    if (method === 'storage.getRecord') {
      var found = this.readRecord(p.key);
      return found ? {found: true, revision: found.revision, value: found.value} : {found: false, revision: 0};
    }
    if (method === 'storage.putRecord') {
      var previous = this.readRecord(p.key);
      C.require(p.expectedRevision === (previous ? previous.revision : 0), 'Mock 存储版本冲突', 'BUSY');
      var record = {revision: p.expectedRevision + 1, value: C.clone(p.value)};
      this.records[p.key] = record;
      if (this.storage) this.storage.setItem('play-chess-mock-' + p.key, JSON.stringify(record));
      return {revision: record.revision};
    }
    if (method === 'storage.createSession') return {sessionId: 'mock-record-' + (++this.sequence)};
    if (method === 'storage.closeSession') return {closed: true};
    if (method === 'storage.appendEvent') {
      var key = p.sessionId + ':' + p.eventId;
      if (this.events[key]) return {duplicate: true};
      this.events[key] = p.payload;
      return {appended: true};
    }
    throw C.error('NOT_SUPPORTED', method);
  };
  Mock.prototype.game = function (method, p) {
    if (method === 'game.open') {
      C.require(!this.engine, 'Mock 上一局尚未结束', 'BUSY');
      this.engine = {sessionId: 'mock-engine-' + (++this.sequence), position: C.clone(p.position),
        turn: p.humanSide === p.firstSide ? 'human' : 'robot', revision: 0, history: []};
      this.moveCount = 0;
      return Object.assign(C.clone(this.engine), {nextTurn: this.engine.turn});
    }
    if (method === 'game.close') { this.engine = null; this.plan = null; return {released: true}; }
    C.require(this.engine && p.sessionId === this.engine.sessionId, 'Mock 会话不匹配', 'INVALID_ARGUMENT');
    if (method === 'game.checkHumanMove') {
      C.require(this.engine.turn === 'human', 'Mock 回合错误', 'BUSY');
      this.token = 'check-' + (++this.sequence);
      this.checked = C.clone(p.position);
      return {legal: true, checkToken: this.token, move: {kind: p.position.metadata.pass ? 'pass' : 'coordinate',
        steps: [{x: 0, y: 0}, {x: 0, y: 1}], notation: 'Mock 人类落子', attributes: {}}};
    }
    if (method === 'game.commitHumanMove') {
      C.require(p.checkToken === this.token && JSON.stringify(p.position) === JSON.stringify(this.checked), 'Mock 令牌无效', 'BUSY');
      this.token = '';
      this.engine.position = C.clone(p.position);
      this.engine.turn = 'robot';
      this.engine.history.push({position:C.clone(p.position), turn:'robot'}); this.engine.revision += 1;
      this.moveCount += 1;
      return Object.assign(this.reply(this.engine.position, 'robot'), {revision:this.engine.revision, plies:this.engine.history.length});
    }
    if (method === 'game.planRobotMove') {
      C.require(!this.plan && this.engine.turn === 'robot', 'Mock 已有计划或回合错误', 'BUSY');
      var generated = this.makeMove();
      this.plan = {planId: 'plan-' + (++this.sequence), basePosition: this.engine.position,
        expectedPosition: generated.position, move: generated.move};
      return C.clone(this.plan);
    }
    if (method === 'game.confirmRobotMove') {
      C.require(this.plan && this.plan.planId === p.planId, 'Mock 计划无效', 'BUSY');
      if (!C.sameBoard(p.position, this.plan.expectedPosition, this.config)) return {confirmed: false};
      this.engine.position = C.clone(p.position);
      this.engine.turn = 'human';
      this.engine.history.push({position:C.clone(p.position), turn:'human'}); this.engine.revision += 1;
      this.plan = null;
      this.moveCount += 1;
      return Object.assign({confirmed: true}, this.reply(p.position, 'human'), {revision:this.engine.revision, plies:this.engine.history.length});
    }
    if (method === 'game.undo') {
      C.require(p.expectedRevision === this.engine.revision && p.plies >= 1 && p.plies <= this.engine.history.length,
        'Mock 悔棋版本或范围无效', 'INVALID_ARGUMENT');
      this.engine.history.splice(this.engine.history.length - p.plies, p.plies);
      var current = this.engine.history[this.engine.history.length - 1];
      this.engine.position = current ? C.clone(current.position) : C.opening(this.config);
      this.engine.turn = current ? current.turn : (this.config.humanSide === C.spec(this.config.game).first ? 'human' : 'robot');
      this.engine.revision += 1;
      return {position:C.clone(this.engine.position), nextTurn:this.engine.turn,
        revision:this.engine.revision, plies:this.engine.history.length};
    }
    if (method === 'game.analyze') return {suggestion: {message: 'Mock：此处展示引擎建议'}, readOnly: true, historyScope: 'position-only'};
    if (method === 'game.score') return {score: 0, whiteArea: 0, blackArea: 0, territory: [], boardSize: this.config.profile.cols};
    throw C.error('NOT_SUPPORTED', method);
  };
  Mock.profiles = profiles;
  return Mock;
}));
