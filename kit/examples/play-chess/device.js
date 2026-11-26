/* 插件适配器：公共 SDK 请求串行、短期视觉资源、摆棋任务及私有记录；不直连原生设备。 */
(function (root, factory) {
  'use strict';
  var common = typeof module === 'object' && module.exports;
  var api = factory(common ? require('./core.js') : root.ChessCore,
    common ? require('./chess-motion.js') : root.ChessMotion,
    common ? require('./assist-speech.js') : root.ChessAssistSpeech);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessDevice = api;
}(typeof window !== 'undefined' ? window : global, function (C, Motion, AssistSpeech) {
  'use strict';
  var methods = {
    'piecePlacement.getProfiles': 'piecePlacement.profiles', 'piecePlacement.getActiveJob': 'piecePlacement.activeJob',
    'piecePlacement.getStatus': 'piecePlacement.status',
    'arm.getStatus': 'arm.status', 'arm.setBoardMode': 'arm.boardMode',
    'arm.moveTo': 'arm.move', 'arm.resetJoint': 'arm.jointReset', 'arm.recoverEmptyPick': 'arm.emptyPickRecovery',
    'storage.getRecord': 'storage.recordRead', 'storage.putRecord': 'storage.recordWrite',
    'storage.createSession': 'storage.sessionCreate', 'storage.appendEvent': 'storage.sessionAppend',
    'storage.closeSession': 'storage.sessionClose'
  };
  var needed = ['game.list', 'game.open', 'game.checkHumanMove', 'game.commitHumanMove',
    'game.planRobotMove', 'game.confirmRobotMove', 'game.undo', 'game.close', 'piecePlacement.getProfiles',
    'piecePlacement.getActiveJob', 'piecePlacement.submit', 'piecePlacement.getStatus',
    'piecePlacement.resume', 'piecePlacement.cancel', 'visionControl.initialize',
    'visionControl.classify', 'visionControl.locate', 'visionControl.observe', 'visionControl.resolveCoordinates', 'visionControl.release',
    'arm.setBoardMode', 'arm.moveTo', 'arm.resetJoint', 'arm.recoverEmptyPick', 'storage.getRecord', 'storage.putRecord',
    'storage.createSession', 'storage.appendEvent', 'storage.closeSession'];

  function Device(sdk) {
    this.sdk = sdk;
    this.map = {};
    this.tail = Promise.resolve();
    this.pending = null;
    this.active = true;
    this.unknown = false;
    this.jobId = '';
    this.engineId = '';
    this.visionSession = null;
    this.preciseObservation = null;
    this.recordRevision = 0;
    this.cleanupFailure = null;
    this.preview = false;
    this.speechPending = false;
    this.speechTask = null;
    this.speechUncertain = false;
    var self = this;
    this.assistSpeech = AssistSpeech.create({sdk: sdk, waitReady: function () {
      return self.speechTask ? self.speechTask.catch(function () {}) : Promise.resolve();
    }, canSpeak: function () {
      return self.active && !self.preview && !self.speechPending && !self.speechUncertain;
    }});
  }
  Device.prototype.has = function (method) { return C.available(this.map, methods[method] || method, method); };

  // 默认请求排入同一队列；仅开局引擎初始化和不影响业务结果的语音允许显式并发。
  Device.prototype.call = function (method, params, cleanup, concurrent) {
    var self = this;
    var execute = async function () {
      if (!cleanup) C.require(self.active, '页面已暂停', 'SUSPENDED');
      if (method !== 'device.getCapabilities') C.required(self.map, methods[method] || method, method);
      var request = {method: method, mutation: /^(game\.(?!list)|piecePlacement\.(submit|resume|cancel)|arm\.(setBoardMode|moveTo|resetJoint))/.test(method)};
      if (!concurrent) self.pending = request;
      try { return C.object(await self.sdk.invoke(method, params || {}), method); }
      catch (error) {
        // 原生资源查询明确无供子/弃子点时未发送机械动作，会话仍有效，可整理棋盒后重试。
        if (method === 'visionControl.moveResources' && error.code === 'INVENTORY_MISSING'
          && error.detail && error.detail.reason === 'NO_SUPPLY_PIECE') {
          error = C.error('INVENTORY_MISSING', '未找到可用供子或弃子位置，请补充或整理棋盒后重试');
          error.detail = {reason: 'NO_SUPPLY_PIECE', operationOutcome: 'not-started', recoverable: true};
        }
        console.error('PLAY_CHESS_REQUEST_ERROR ' + JSON.stringify({method: method, code: error.code, message: error.message}));
        if (/^visionControl\./.test(method) && ['TIMEOUT', 'UNAVAILABLE', 'INVALID_RESPONSE', 'INTERNAL'].indexOf(error.code) >= 0) self.cleanupFailure = error;
        if (/^game\./.test(method) && error.code === 'DEVICE_ERROR') self.engineId = '';
        if (request.mutation && ['TIMEOUT', 'UNAVAILABLE', 'INVALID_RESPONSE', 'INTERNAL'].indexOf(error.code) >= 0) self.unknown = true;
        throw error;
      } finally { if (!concurrent && self.pending === request) self.pending = null; }
    };
    if (concurrent) return execute();
    var task = this.tail.then(execute);
    this.tail = task.catch(function () {});
    return task;
  };
  Device.prototype.speak = async function (text) {
    C.text(text, '语音内容');
    C.require(!this.speechPending && !this.speechUncertain && !this.assistSpeech.busy(),
      '已有播报在途或结果未知', 'BUSY');
    this.speechPending = true;
    try {
      this.speechTask = this.call('tts.speak', {text: text, language: 'zh-CN'}, false, true);
      var result = await this.speechTask;
      if (result.completed !== true) this.speechUncertain = true;
      C.require(result.completed === true, '语音播报未完成', 'INVALID_RESPONSE');
    } catch (error) {
      if (['TIMEOUT', 'DISCONNECTED', 'INVALID_RESPONSE'].indexOf(error.code) >= 0)
        this.speechUncertain = true;
      throw error;
    } finally { this.speechPending = false; this.speechTask = null; }
  };
  Device.prototype.initialize = async function () {
    var result = await this.call('device.getCapabilities', {});
    this.map = C.capabilities(result);
    this.runtimeMode = result.runtimeMode || 'device';
    this.missing = needed.filter(function (name) { return !this.has(name); }, this);
    var games = this.has('game.list') ? await this.call('game.list', {}) : {games: []};
    var profiles = this.has('piecePlacement.getProfiles') ? await this.call('piecePlacement.getProfiles', {}) : {profiles: []};
    var catalog = C.catalog(games, profiles, this.map);
    if (this.missing.length) catalog.forEach(function (item) {
      item.available = false;
      item.reason = '缺少能力：' + this.missing.join('、');
    }, this);
    // 每棋种单独记录白名单摘要，避免 Runtime 单行截断遗漏象棋与棋盘规格。
    console.info('PLAY_CHESS_MISSING ' + JSON.stringify(this.missing));
    catalog.forEach(function (entry) {
      var engine = entry.engine || {};
      console.info('PLAY_CHESS_GAME ' + JSON.stringify({game: entry.spec.id, available: entry.available,
        reason: entry.reason, boardSizes: engine.boardSizes, levels: entry.levels,
        positionFormats: engine.positionFormats, sideVocabulary: engine.sideVocabulary,
        profiles: entry.profiles.map(function (p) { return {profile: p.profile, rows: p.rows, cols: p.cols}; })}));
    });
    return catalog;
  };

  // 一局一份原生观察会话；Web 只传配置/会话身份，不接收帧或视觉引擎句柄。
  Device.prototype.openVision = async function (config) {
    var p = config.profile;
    C.require(!this.cleanupFailure, '视觉资源结果待核对', 'OUTCOME_UNKNOWN');
    if (this.visionSession) {
      C.require(this.visionSession.gameType === p.gameType && this.visionSession.profile === p.profile,
        '请先释放上一局视觉会话', 'BUSY');
      return this.visionSession;
    }
    var result = await this.call('visionControl.initialize', {gameType: p.gameType, profile: p.profile});
    try {
      C.text(result.sessionId, '观察会话');
      this.visionSession = result; // 保留可释放的身份；异常回包不能触发再次初始化。
      this.preciseObservation = null;
      C.require(result.ready === true && result.gameType === p.gameType && result.profile === p.profile
        && result.rows === p.rows && result.cols === p.cols, '观察会话身份不匹配');
    } catch (error) { this.cleanupFailure = error; throw error; }
    return result;
  };
  Device.prototype.closeVision = async function () {
    if (!this.visionSession) return;
    try {
      var result = await this.call('visionControl.release', {sessionId: this.visionSession.sessionId}, true);
      C.require(result.released === true && result.sessionId === this.visionSession.sessionId, '观察资源未确认释放');
      this.visionSession = null;
      this.preciseObservation = null;
      this.cleanupFailure = null; // 原生已确认全部释放；机械/引擎 unknown 仍独立保留。
    } catch (error) { this.cleanupFailure = error; throw error; }
  };
  Device.prototype.vision = async function (config, method, options) {
    var session = await this.openVision(config);
    var result = await this.call('visionControl.' + method, Object.assign({sessionId: session.sessionId}, options || {}));
    try {
      C.require(result.sessionId === session.sessionId, '观察结果不属于当前会话');
      if (method !== 'classify') C.require(result.gameType === session.gameType && result.profile === session.profile, '视觉规格不匹配');
    } catch (error) { this.cleanupFailure = error; throw error; }
    return result;
  };
  Device.prototype.classify = async function (config) {
    var result = await this.vision(config, 'classify');
    var p = config.profile;
    C.require(result.detected === true, '未检测到棋盘', 'BOARD_NOT_DETECTED');
    var sharedCheckers = config.game === 'draughts' && p.rows === 8 && result.gameType === 'chess';
    var sharedStones = ['go', 'gomoku'].indexOf(config.game) >= 0 && ['go', 'gomoku'].indexOf(result.gameType) >= 0;
    C.require((result.gameType === p.gameType || sharedCheckers || sharedStones)
      && result.rows === p.rows && result.cols === p.cols, '棋盘类型或规格与所选配置不符', 'BOARD_MISMATCH');
    return result;
  };
  Device.prototype.locate = async function (config) {
    var result = await this.vision(config, 'locate');
    C.require(Array.isArray(result.corners) && result.corners.length === 8 && result.corners.every(function (p) {
      return Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
    }), '棋盘定位坐标无效');
    return result;
  };
  // 读取并校验观察回包；图像和检测只留在原生会话，Web 仅短暂保留其 FEN 摘要。
  Device.prototype.observeResult = async function (config) {
    var result = await this.vision(config, 'observe', {humanType: config.humanSide, refreshBoard: true});
    C.require(result.rows === config.profile.rows && result.cols === config.profile.cols, '观察棋盘尺寸不匹配');
    var cells = C.board(result.nativeFen, result.rows, result.cols, config.game);
    var count = cells.reduce(function (sum, row) { return sum + row.filter(Boolean).length; }, 0);
    C.require(Number.isInteger(result.count) && result.count === count, '观察棋子数量与局面不一致');
    var observed = {nativeFen: result.nativeFen, board: C.encode(cells)};
    this.preciseObservation = observed;
    return observed;
  };
  Device.prototype.observe = async function (config) {
    return (await this.observeResult(config)).board;
  };
  // 所有棋类动作前使用人步观察留下的原生快照取得精确格点；首手机器人没有快照时仅观察一次。
  Device.prototype.preciseBoardCommands = async function (config, plan, moves, resources, pendingCommands) {
    var cap = C.required(this.map, 'visionControl.resolveCoordinates');
    C.require(cap.options && cap.options.preciseCoordinates === true && cap.options.integerFallback === false,
      '设备未公告精确坐标能力', 'NOT_SUPPORTED');
    var observed = this.preciseObservation;
    if (!observed) observed = await this.observeResult(config);
    var actual = C.observed(observed.nativeFen, plan.basePosition, config, false);
    C.require(C.sameBoard(actual, plan.basePosition, config), '精确坐标前棋盘局面已变化', 'BOARD_MISMATCH');
    var commands = pendingCommands || Motion.commands(config, moves, resources);
    var queries = commands.reduce(function (all, command, index) {
      if (command.frame === 'board') all.push({id: 'q-' + String(index), action: command.action,
        cell: {x: command.x, y: command.y}});
      return all;
    }, []);
    var coordinates = {};
    // 接口每次最多解析两点；复合吃子、易位、连续跳吃保持同一 FEN，按批次解析后再开始首个动作。
    for (var offset = 0; offset < queries.length; offset += 2) {
      var batch = queries.slice(offset, offset + 2);
      var resolved = await this.vision(config, 'resolveCoordinates', {humanType: config.humanSide, frame: 'board',
        expectedNativeFen: observed.nativeFen, queries: batch});
      C.require(resolved.frame === 'board' && resolved.rows === config.profile.rows && resolved.cols === config.profile.cols
        && Array.isArray(resolved.coordinates) && resolved.coordinates.length === batch.length, '精确坐标回包无效');
      resolved.coordinates.forEach(function (value) {
        C.require(value && typeof value.id === 'string' && (value.action === 'pick' || value.action === 'place')
          && value.frame === 'board' && value.unit === 'grid' && value.cell
          && Number.isInteger(value.cell.x) && Number.isInteger(value.cell.y)
          && Number.isFinite(value.x) && Number.isFinite(value.y), '精确坐标项无效');
        C.require(!coordinates[value.id], '精确坐标项重复', 'INVALID_RESPONSE');
        coordinates[value.id] = value;
      });
    }
    return commands.map(function (command, index) {
      if (command.frame !== 'board') return command;
      var value = coordinates['q-' + String(index)];
      C.require(value && value.action === command.action && value.cell.x === command.x && value.cell.y === command.y,
        '精确坐标与动作格点不匹配', 'INVALID_RESPONSE');
      return Object.assign({}, command, {x: value.x, y: value.y});
    });
  };
  // 重试重新观察当前检查点、检测棋盒，并仅重建未完成指令的精确坐标。
  Device.prototype.refreshMotionCommands = async function (config, plan, progress, recoveryObserved) {
    C.require(!progress.inFlight, '动作结果尚未确认', 'OUTCOME_UNKNOWN');
    if (!recoveryObserved) {
      this.preciseObservation = null;
      await this.observeResult(config);
    }
    var expected = progress.index < progress.commands.length
      ? progress.checkpoints[progress.index] : plan.expectedPosition;
    var actual = C.observed(this.preciseObservation.nativeFen, expected, config, false);
    C.require(C.sameBoard(actual, expected, config), '重试检测到棋盘局面已变化，请恢复当前局面后重试', 'BOARD_MISMATCH');
    var endpoints = [];
    Motion.transfers(config, plan).forEach(function (move) { endpoints.push(move.from, move.to); });
    endpoints = endpoints.slice(progress.index);
    var supply = endpoints.filter(function (p) { return p.supply; });
    var discard = endpoints.filter(function (p) { return p.discard; });
    var resources = {supplies:[], discards:[]};
    if (supply.length || discard.length) resources = await this.vision(config, 'moveResources', {
      supplySide:supply.length ? supply[0].supply : '', discardCount:discard.length});
    var supplied = 0, discarded = 0;
    var pending = endpoints.map(function (p, i) {
      var target;
      if (p.board) target = Object.assign({frame:'board'}, Motion.point(p.board, config));
      else {
        var value = p.supply ? resources.supplies[supplied++] : resources.discards[discarded++];
        C.require(value && value.frame === 'piece-box' && Number.isFinite(value.x) && Number.isFinite(value.y)
          && (!p.supply || value.side === p.supply), '棋盒资源不足或坐标无效', 'INVENTORY_MISSING');
        target = {frame:value.frame, x:value.x, y:value.y};
      }
      return Object.assign({}, progress.commands[progress.index + i], target);
    });
    var resolved = await this.preciseBoardCommands(config, {basePosition:expected}, null, null, pending);
    progress.commands = progress.commands.slice(0, progress.index).concat(resolved);
    progress.refreshRequired = false;
  };
  Device.prototype.resetArm = async function () {
    C.require(!this.cleanupFailure && !this.unknown, '设备结果待核对，禁止机械臂恢复', 'OUTCOME_UNKNOWN');
    var result = await this.call('arm.resetJoint', {});
    C.require(result.completed === true && result.state === 'ready', '机械臂未确认进入准备状态', 'INVALID_RESPONSE');
    return result;
  };
  Device.prototype.boardMode = async function (config) {
    C.require(!this.cleanupFailure && !this.unknown, '设备结果待核对，禁止继续动作', 'OUTCOME_UNKNOWN');
    var cap = C.required(this.map, 'arm.boardMode', 'arm.setBoardMode');
    C.require(cap.options && Array.isArray(cap.options.modes) && cap.options.modes.indexOf(config.profile.boardMode) >= 0, '未公告目标棋盘模式', 'NOT_SUPPORTED');
    var result = await this.call('arm.setBoardMode', {boardMode: config.profile.boardMode, confirm: true});
    C.require(result.completed === true && result.board && result.board.mode === config.profile.boardMode, '棋盘模式未确认切换');
  };

  function emptyPick(error) {
    return error && error.code === 'DEVICE_ERROR' && error.detail
      && error.detail.reason === 'EMPTY_PICK';
  }
  Device.prototype.verifyMotionPosition = async function (config, expected) {
    var observed = C.observed(await this.observe(config), expected, config, false);
    C.require(C.sameBoard(expected, observed, config), '吸空恢复后棋盘局面已变化，请恢复棋盘后继续', 'BOARD_MISMATCH');
  };
  // 原生码 26 明确本次没有取到棋子，可安全复位、观察并重试同一条取子；
  // 其他动作错误没有这种结论，仍由调用方保留结果未知锁止。
  Device.prototype.recoverEmptyPick = async function (config, expected) {
    var cap = C.required(this.map, 'arm.emptyPickRecovery', 'arm.recoverEmptyPick');
    C.require(cap.options && cap.options.nativeCode === 26 && cap.options.resetsJoint === true
      && cap.options.verification === 'native-empty-pick-code', '吸空恢复能力公告无效', 'NOT_SUPPORTED');
    var ready = await this.call('arm.recoverEmptyPick', {});
    C.require(ready.completed === true && ready.state === 'ready'
      && ready.verification === 'native-empty-pick-code', '吸空复位未确认完成', 'INVALID_RESPONSE');
    await this.verifyMotionPosition(config, expected);
  };

  // 显式行棋重试先回 ready；保留动作索引，复位未确认时锁止且不采图。
  Device.prototype.prepareMotionRetry = async function (progress, persist) {
    C.require(!progress.inFlight, '动作结果尚未确认', 'OUTCOME_UNKNOWN');
    this.preciseObservation = null;
    progress.inFlight = true;
    await persist();
    try {
      await this.resetArm();
    } catch (error) {
      this.unknown = true;
      throw error;
    }
    progress.inFlight = false;
    await persist();
  };

  // 全部动作先编译、校验并取齐棋盒资源；成功动作不重发，失败保留下一动作索引。
  Device.prototype.executeMove = async function (config, plan, progress, persist) {
    C.require(!this.unknown && !this.jobId && !this.cleanupFailure, '设备状态待核对', 'OUTCOME_UNKNOWN');
    if (progress.refreshRequired) await this.prepareMotionRetry(progress, persist);
    if (!progress.commands) {
      if (progress.refreshRequired) {
        this.preciseObservation = null;
        await this.observeResult(config);
      }
      var moves = Motion.transfers(config, plan), resources;
      var supply = moves.filter(function (m) { return m.from.supply; });
      var count = moves.filter(function (m) { return m.to.discard; }).length;
      if (supply.length || count) resources = await this.vision(config, 'moveResources', {
        supplySide: supply.length ? supply[0].from.supply : '', discardCount: count});
      var commands = await this.preciseBoardCommands(config, plan, moves, resources);
      if (commands.length) await this.boardMode(config);
      var cap = C.required(this.map, 'arm.move', 'arm.moveTo');
      C.require(cap.options && Array.isArray(cap.options.frames) && commands.every(function (p) {
        return cap.options.frames.indexOf(p.frame) >= 0;
      }), '机械臂不支持当前动作坐标帧', 'NOT_SUPPORTED');
      progress.commands = commands; progress.checkpoints = Motion.checkpoints(config, plan, moves); progress.index = 0;
      progress.pickPieceClasses = Motion.pickPieceClasses(config, moves, progress.checkpoints);
      progress.refreshRequired = false;
      await persist();
    }
    while (progress.index < progress.commands.length) {
      var refreshed = progress.refreshRequired === true;
      if (refreshed) { await this.refreshMotionCommands(config, plan, progress); await persist(); }
      var request = progress.commands[progress.index];
      var expected = progress.checkpoints && progress.checkpoints[progress.index];
      C.validatePosition(expected, config);
      // 二次吸空后用户调整来源棋子再点重试；先重新观察，确认没有改变已完成的动作。
      if (progress.emptyPickPause === progress.index) {
        if (!refreshed) await this.verifyMotionPosition(config, expected);
        progress.emptyPickPause = -1; progress.emptyPickAttempts = 0;
        await persist();
      }
      // 发送前持久化在途标志；TIMEOUT/无效回包不能重放整步或从头执行。
      progress.inFlight = true; await persist();
      var failedPick = request.action === 'pick' ? {index:progress.index,
        currentPieceClass:progress.pickPieceClasses && progress.pickPieceClasses[progress.index] || 0,
        source:{frame:request.frame,x:request.x,y:request.y}} : null;
      var result;
      try {
        // 首个实体动作会改变快照对应的棋盘；后续恢复必须重新观察，绝不复用旧 FEN。
        this.preciseObservation = null;
        result = await this.call('arm.moveTo', request);
        C.require(result.completed === true, '机械动作未确认完成', 'INVALID_RESPONSE');
      } catch (error) {
        if (request.action !== 'pick' || !emptyPick(error)) { this.unknown = true; throw error; }
        progress.inFlight = false;
        progress.failedPick = failedPick;
        await this.recoverEmptyPick(config, expected);
        progress.emptyPickAttempts = (progress.emptyPickAttempts || 0) + 1;
        if (progress.emptyPickAttempts >= 2) {
          progress.emptyPickPause = progress.index;
          await persist();
          var action = {reason:'repeated-empty-pick',currentPieceClass:failedPick.currentPieceClass};
          var paused = C.error('EMPTY_PICK_RETRY_REQUIRED', C.jobMessage({gameType:config.profile.gameType,
            requiredAction:action}));
          paused.currentPieceClass = failedPick.currentPieceClass;
          throw paused;
        }
        await this.refreshMotionCommands(config, plan, progress, true);
        await persist();
        continue;
      }
      progress.failedPick = null;
      progress.index += 1; progress.inFlight = false; progress.emptyPickAttempts = 0; progress.emptyPickPause = -1;
      await persist();
    }
    if (progress.commands.length && !progress.ready) {
      if (progress.refreshRequired) { await this.refreshMotionCommands(config, plan, progress); await persist(); }
      progress.inFlight = true; await persist();
      try {
        var ready = await this.call('arm.resetJoint', {});
        C.require(ready.completed === true && ready.state === 'ready', '机械臂未确认回 ready', 'INVALID_RESPONSE');
      } catch (error) { this.unknown = true; throw error; }
      progress.ready = true; progress.inFlight = false; await persist();
    }
    return {completed: true};
  };

  Device.prototype.submit = async function (config, position, scenario) {
    C.require(!this.unknown && !this.cleanupFailure && !this.jobId, '已有任务或结果未知', 'BUSY');
    var previous = await this.call('piecePlacement.getActiveJob', {});
    C.require(previous.active === false, '存在未结束的摆棋任务，须先处理原任务', 'BUSY');
    await this.boardMode(config);
    var result = await this.call('piecePlacement.submit', C.placement(config, position, scenario));
    if (typeof result.jobId === 'string' && result.jobId) this.jobId = result.jobId;
    if (result.accepted !== true || !this.jobId) {
      this.unknown = true;
      throw C.error('OUTCOME_UNKNOWN', '摆棋提交未返回有效任务身份，不可重复提交');
    }
    return this.jobId;
  };
  Device.prototype.status = async function (cleanup) {
    C.text(this.jobId, '摆棋任务');
    var result = await this.call('piecePlacement.getStatus', {jobId: this.jobId}, cleanup);
    C.require(result.jobId === this.jobId && typeof result.state === 'string' && Number.isInteger(result.revision), '摆棋状态身份无效');
    if (result.state === 'outcome-unknown') this.unknown = true;
    return result;
  };
  Device.prototype.closeEngine = async function () {
    if (!this.engineId) return;
    var result = await this.call('game.close', {sessionId: this.engineId}, true);
    C.require(result.released === true, '引擎未确认关闭');
    this.engineId = '';
  };
  Device.prototype.openEngine = async function (config, position, concurrent) {
    C.require(!this.engineId && !this.unknown, '引擎会话未回收或状态未知', 'BUSY');
    var options = config.game === 'xiangqi' ? {} : {boardSize: config.profile.cols};
    if (config.game === 'go') Object.assign(options, {ruleSet: 'chinese', komi: 7.5, handicap: 0, twoPassEnds: true});
    if (config.game === 'gomoku') options.forbiddenMoveRule = 'none';
    var result = await this.call('game.open', {game: config.game, position: position,
      humanSide: config.humanSide, firstSide: C.spec(config.game).first, level: config.level, options: options}, false, concurrent === true);
    if (typeof result.sessionId === 'string' && result.sessionId) this.engineId = result.sessionId;
    C.require(this.engineId && ['human', 'robot'].indexOf(result.nextTurn) >= 0, '引擎开局回包无效');
    C.validatePosition(result.position, config);
    C.require(C.sameBoard(result.position, position, config), '引擎初始棋盘不一致');
    return result;
  };
  Device.prototype.engine = function (method, params) {
    C.text(this.engineId, '引擎会话');
    return this.call(method, Object.assign({sessionId: this.engineId}, params || {}));
  };

  Device.prototype.load = async function () {
    if (!this.has('storage.getRecord')) return null;
    var result = await this.call('storage.getRecord', {key: 'active-game'});
    C.require(Number.isInteger(result.revision) && result.revision >= 0 && typeof result.found === 'boolean', '存储记录无效');
    this.recordRevision = result.revision;
    return result.found ? C.object(result.value, '检查点') : null;
  };
  Device.prototype.save = async function (checkpoint, cleanup) {
    var result;
    try {
      result = await this.call('storage.putRecord', {key: 'active-game', expectedRevision: this.recordRevision, value: checkpoint}, cleanup);
    } catch (error) {
      if (error.code !== 'TIMEOUT' && error.code !== 'BUSY') throw error;
      // 写入可能已经成功，只读核对同一版本和内容；不覆盖其他写入者。
      var current = await this.call('storage.getRecord', {key: 'active-game'}, cleanup);
      if (current.found === true && current.revision === this.recordRevision + 1
          && C.stable(current.value) === C.stable(checkpoint)) {
        this.recordRevision = current.revision;
        return;
      }
      throw error;
    }
    C.require(Number.isInteger(result.revision) && result.revision === this.recordRevision + 1, '检查点写入未确认');
    this.recordRevision = result.revision;
  };
  Device.prototype.append = async function (sessionId, eventId, payload) {
    var value = JSON.stringify(payload);
    // JSONL 单事件最多 2 KiB；分片最多 400 字符，即使全为非 ASCII 仍低于容量。
    for (var offset = 0, index = 0; offset < value.length; offset += 400, index += 1) {
      var result = await this.call('storage.appendEvent', {sessionId: sessionId,
        eventId: eventId + '-' + index, type: 'move-part',
        payload: {part: index, total: Math.ceil(value.length / 400), text: value.slice(offset, offset + 400)}});
      C.require(result.appended === true || result.duplicate === true, '棋谱写入未确认');
    }
  };
  Device.needed = needed;
  Device.methods = methods;
  return Device;
}));
