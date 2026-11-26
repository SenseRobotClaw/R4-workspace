/* 对局状态机与棋钟所有者；依赖 core、clock、device，可注入时钟做主机事务测试。 */
(function (root, factory) {
  'use strict';
  var common = typeof module === 'object' && module.exports;
  var api = factory(common ? require('./core.js') : root.ChessCore,
    common ? require('./clock.js') : root.ChessClock);
  if (common) module.exports = api;
  root.ChessController = api;
}(typeof window !== 'undefined' ? window : global, function (C, Clock) {
  'use strict';
  function Controller(device, notify, now) {
    this.device = device;
    this.notify = notify || function () {};
    this.now = now;
    this.clock = new Clock(now);
    this.state = {page: 'games', phase: 'idle', config: null, position: null, turn: '',
      menu: false, dialog: '', error: null, busy: false, suspended: false,
      ply: 0, history: [], result: null, message: '请选择棋种', step: 0};
    this.plan = null;
    this.candidate = null;
    this.session = '';
    this.record = null;
    this.jobContext = '';
    this.engineOpening = null;
    this.engineOpened = null;
    this.engineOpenError = null;
    this.engineRevision = 0;
    this.undoResult = null;
    this.assistPause = 0;
    this.assistJobId = '';
  }
  Controller.prototype.stopAssistSpeech = function () {
    if (this.device && this.device.assistSpeech) this.device.assistSpeech.stop();
  };
  Controller.prototype.emit = function () {
    var empty = this.state.error && this.state.error.code === 'EMPTY_PICK_RETRY_REQUIRED';
    if (empty && this.device && this.device.assistSpeech) {
      void this.device.assistSpeech.update('move|' + this.state.gameId + '|' + this.emptyPickPause,
        this.state.error.message, !this.state.suspended && !this.state.busy && this.state.error.retry === true);
    } else if (this.state.phase !== 'job_paused' || this.state.error || this.state.suspended)
      this.stopAssistSpeech();
    this.notify(this.state);
  };
  Controller.prototype.closeRecordSession = async function (cleanup) {
    if (!this.session) return;
    var closed = await this.device.call('storage.closeSession', {sessionId:this.session}, cleanup === true);
    C.require(closed.closed === true, '棋谱未确认关闭');
    this.session = '';
  };
  Controller.prototype.checkpoint = function () {
    var s = this.state;
    return {schemaVersion: 1, gameId: s.gameId || '', config: s.config,
      phase: s.phase, position: s.position, turn: s.turn, ply: s.ply,
      clocks: this.clock.snapshot(), result: s.result, recordSessionId: this.session,
      pending: this.plan ? {kind: this.plan.move.kind, expectedPosition: this.plan.expectedPosition,
        executionStarted: this.executionStarted === true, motion: this.motion || null} : null,
      pendingRecord: this.record, candidate: this.candidate};
  };
  Controller.prototype.save = async function (cleanup) { await this.device.save(this.checkpoint(), cleanup); };
  Controller.prototype.begin = async function (config) {
    C.require(!this.state.busy && !this.device.engineId && !this.device.jobId && !this.device.unknown,
      '上一局仍未回收或结果未知', 'BUSY');
    C.opening(config);
    this.clock = new Clock(this.now);
    this.plan = null;
    this.record = null;
    this.executionStarted = false;
    this.motion = {};
    this.cancelJobId = '';
    this.engineOpening = null;
    this.engineOpened = null;
    this.engineOpenError = null;
    this.state = {page: 'clock', phase: 'new_record', config: C.clone(config),
      gameId: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      position: null, turn: '', menu: false, dialog: '', error: null, busy: false,
      suspended: false, ply: 0, history: [], result: null, message: '准备检查棋盘', step: 0};
    this.session = '';
    this.emit();
  };
  Controller.prototype.setPhase = function (phase, message) {
    this.state.phase = phase;
    if (message) this.state.message = message;
  };
  // 记录白名单校验摘要和分批格点差异；不输出会话令牌、图像或完整原生回包。
  Controller.prototype.rejectHumanMove = function (code, message, observed, checked) {
    var config = this.state.config;
    var before = C.board(this.state.position.value, config.profile.rows, config.profile.cols, config.game);
    var after = C.board(observed.value, config.profile.rows, config.profile.cols, config.game);
    var changes = [];
    before.forEach(function (row, y) {
      row.forEach(function (piece, x) {
        if (piece !== after[y][x]) changes.push({x:x, y:y, before:piece, after:after[y][x]});
      });
    });
    var reason = checked && typeof checked.reason === 'string' ? checked.reason.slice(0, 160).replace(/[\x00-\x1f\x7f]/g, ' ') : '';
    console.warn('PLAY_CHESS_HUMAN_REJECT ' + JSON.stringify({game:config.game, ply:this.state.ply,
      code:code, reason:reason || 'not-provided', changedCells:changes.length}));
    for (var i = 0; i < changes.length; i += 4) {
      console.warn('PLAY_CHESS_HUMAN_DIFF ' + JSON.stringify({game:config.game, ply:this.state.ply,
        offset:i, cells:changes.slice(i, i + 4)}));
    }
    this.checkToken = '';
    this.candidate = null;
    this.state.moveFeedback = {code:code, message:message};
    this.state.dialog = 'move-feedback';
    this.setPhase('human', message);
  };
  Controller.prototype.announce = async function (text) {
    try { await this.device.speak(text); return true; }
    catch (error) {
      console.warn('PLAY_CHESS_SPEECH_ERROR ' + JSON.stringify({text: text, code: error.code, message: error.message}));
      return false;
    }
  };
  Controller.prototype.startEngineOpen = function () {
    if (this.engineOpening || this.engineOpened) return this.engineOpening || Promise.resolve(this.engineOpened);
    var self = this;
    this.engineOpenError = null;
    this.engineOpening = this.device.openEngine(this.state.config, C.opening(this.state.config), true)
      .then(function (opened) { self.engineOpened = opened; return opened; })
      .catch(function (error) { self.engineOpenError = error; return null; });
    return this.engineOpening;
  };
  Controller.prototype.waitEngineOpen = async function () {
    await this.startEngineOpen();
    if (this.engineOpenError) {
      var error = this.engineOpenError;
      this.engineOpening = null;
      this.engineOpenError = null;
      throw error;
    }
    C.require(this.engineOpened, '引擎初始化未完成', 'INVALID_RESPONSE');
    return this.engineOpened;
  };
  Controller.prototype.canAdvance = function () {
    var s = this.state;
    if (s.busy || s.error || s.suspended) return false;
    if ((s.menu || s.dialog) && !this.device.jobId) return false;
    return ['idle', 'human', 'result', 'job_paused', 'confirm_paused'].indexOf(s.phase) < 0;
  };

  // 每步至多推进一个业务阶段；异步返回可记账，菜单/后台阻止下一阶段自动执行。
  Controller.prototype.step = async function () {
    if (!this.canAdvance()) return false;
    this.state.busy = true;
    this.emit();
    try {
      var action = this.steps[this.state.phase];
      C.require(typeof action === 'function', '未知对局阶段：' + this.state.phase);
      await action.call(this);
    } catch (error) {
      if (error.code === 'SUSPENDED') return false;
      this.clock.pause('fault');
      this.state.error = {code: error.code || 'INTERNAL', message: error.message || '请求失败'};
      if (error.code === 'EMPTY_PICK_RETRY_REQUIRED') {
        this.emptyPickPause = (this.emptyPickPause || 0) + 1;
        this.state.error.currentPieceClass = error.currentPieceClass;
      }
      if (error.code === 'OUTCOME_UNKNOWN' || (error.code === 'TIMEOUT' && this.state.phase !== 'write_move')) this.state.error.retry = false;
      else if (error.code === 'DEVICE_ERROR' && this.state.phase !== 'write_move') this.state.error.retry = false;
      else this.state.error.retry = !this.device.unknown && !this.device.cleanupFailure
        && !/^(human_commit|robot_confirm|init_engine|await_engine|robot_plan|new_record)$/.test(this.state.phase);
      var preparation = ['new_record','prepare_arm','check_board','locate_board','arrange_board','wait_prepare','init_engine','await_engine'].indexOf(this.state.phase) >= 0;
      if (preparation && !this.device.unknown && !this.device.cleanupFailure
        && !(this.state.phase === 'new_record' && error.code === 'TIMEOUT')) this.state.error.retry = true;
      // 动作前的明确失败，或已保存检查点且没有在途指令时，允许继续同一计划。
      if (this.state.phase === 'robot_execute' && error.code !== 'TIMEOUT' && error.code !== 'OUTCOME_UNKNOWN'
        && !this.device.unknown && !this.device.cleanupFailure && !this.motion.inFlight) this.state.error.retry = true;
    } finally {
      this.state.busy = false;
      this.emit();
    }
    return true;
  };
  Controller.prototype.finish = function (terminal, reason) {
    this.state.menu = false;
    this.state.dialog = '';
    this.state.result = {outcome: terminal.outcome, winnerSide: terminal.winnerSide || '', reason: reason || '规则终局'};
    this.clock.switchTo('');
    this.setPhase('finish_record', '本局结束');
  };
  Controller.prototype.acceptTerminal = function (result) {
    var terminal = C.terminal(result);
    if (!terminal) return false;
    this.device.engineId = '';
    this.finish(terminal);
    return true;
  };
  Controller.prototype.turn = function (side) {
    C.require(side === 'human' || side === 'robot', '引擎回合无效');
    this.state.turn = side;
    this.clock.switchTo(side);
    this.setPhase(side === 'human' ? 'human' : 'robot_plan', side === 'human' ? '轮到你了，走棋后按落子确定' : '机器人正在思考');
  };
  Controller.prototype.recordMove = function (position, move, turn, terminal) {
    C.validatePosition(position, this.state.config);
    this.record = {ply: this.state.ply + 1, side: this.state.turn, before: this.state.position,
      position: position, move: move, clocks: this.clock.snapshot(), nextTurn: turn, terminal: terminal || null};
    this.setPhase('write_move', '正在保存本步棋谱');
  };
  Controller.prototype.pollJob = async function () {
    var job = await this.device.status();
    C.require(job.gameType === this.state.config.profile.gameType && job.profile === this.state.config.profile.profile,
      '摆棋任务棋种身份不匹配');
    this.state.job = job;
    var paused = ['human-action-required', 'paused-rule', 'paused-obstruction'].indexOf(job.state) >= 0;
    if (paused) {
      if (this.state.phase !== 'job_paused' || this.assistJobId !== job.jobId) this.assistPause += 1;
      this.assistJobId = job.jobId;
      if (this.state.phase !== 'job_paused') this.waitPhase = this.state.phase;
      this.clock.pause('job');
      this.setPhase('job_paused', C.jobMessage(job));
      if (this.device.assistSpeech) {
        var action = job.requiredAction || {};
        var missing = ['inventory-missing','repeated-empty-pick'].indexOf(action.reason) >= 0
          || job.error && job.error.code === 'INVENTORY_MISSING';
        void this.device.assistSpeech.update(job.jobId + '|' + this.assistPause, this.state.message,
          !!missing && !this.state.suspended && !this.state.error && job.state !== 'paused-obstruction');
      }
      return;
    }
    C.require(['queued', 'ready', 'running', 'reobserve-required', 'completed'].indexOf(job.state) >= 0,
      job.error && job.error.message || '摆棋任务停止：' + job.state,
      job.state === 'outcome-unknown' ? 'OUTCOME_UNKNOWN' : 'TASK_FAILED');
    if (job.state !== 'completed') return;
    this.device.jobId = '';
    this.state.job = null;
    if (this.jobContext === 'restore') { this.clock.resume('restore'); this.setPhase('human', '已恢复最后确认局面'); }
    else if (this.jobContext === 'undo') this.setPhase('undo_verify', '正在复核悔棋后的实体棋盘');
    else this.setPhase('await_engine', '棋盘整理完成，正在确认开局');
  };

  Controller.prototype.steps = {
    new_record: async function () {
      var record = await this.device.call('storage.createSession', {});
      this.session = C.text(record.sessionId, '棋谱会话');
      this.setPhase('prepare_arm', '机械臂正在回到准备位置');
      await this.save();
    },
    prepare_arm: async function () {
      this.state.step = 0;
      await this.device.resetArm();
      this.setPhase('check_board', '机械臂已准备，正在检查棋盘类型');
    },
    check_board: async function () {
      this.state.step = 0;
      await this.device.classify(this.state.config);
      this.setPhase('locate_board', '类型正确，正在定位棋盘');
    },
    locate_board: async function () {
      this.state.step = 1;
      await Promise.all([this.announce('棋盘定位中'), this.device.locate(this.state.config)]);
      this.setPhase('arrange_board', '定位成功，正在摆棋或清空棋盘');
    },
    arrange_board: async function () {
      this.state.step = 2;
      await this.save();
      var clearing = ['go', 'gomoku'].indexOf(this.state.config.game) >= 0;
      var speech = this.announce(clearing ? '开始清理棋盘,请稍候' : '开始摆棋,请稍候');
      this.startEngineOpen();
      await this.device.submit(this.state.config, C.opening(this.state.config), 'opening');
      await speech;
      this.jobContext = 'opening';
      this.setPhase('wait_prepare', '机器人正在整理初始棋盘');
    },
    wait_prepare: async function () { await this.pollJob(); },
    await_engine: async function () {
      this.state.step = 3;
      await this.save();
      var opened = await this.waitEngineOpen();
      this.state.position = opened.position;
      this.engineRevision = opened.revision || 0;
      this.state.step = 4;
      await this.announce(['go', 'gomoku'].indexOf(this.state.config.game) >= 0 ? '清理完毕' : '摆棋结束');
      if (opened.nextTurn === 'human') {
        var side = this.state.config.humanSide;
        await this.announce(side === 'red' ? '执红先行' : side === 'white' ? '执白先行' : '执黑先行');
      }
      this.turn(opened.nextTurn);
      await this.save();
    },
    // 兼容旧检查点；新对局在摆棋期间已经启动引擎。
    init_engine: async function () { return this.steps.await_engine.call(this); },
    human_observe: async function () {
      var raw = await this.device.observe(this.state.config);
      var observed = C.observed(raw, this.state.position, this.state.config, this.pass === true);
      var same = C.sameBoard(observed, this.state.position, this.state.config);
      if ((this.pass && !same) || (!this.pass && same)) {
        this.rejectHumanMove(this.pass ? 'PASS_BOARD_CHANGED' : 'NO_CHANGE',
          this.pass ? '棋盘已变化，不能停一手，请先确认走法' : '未检测到有效落子，请走棋后再确认', observed);
        return;
      }
      this.candidate = observed;
      this.setPhase('human_check', '正在检查走法');
    },
    human_check: async function () {
      var checked = await this.device.engine('game.checkHumanMove', {position: this.candidate});
      if (this.acceptTerminal(checked)) return;
      C.require(typeof checked.legal === 'boolean', '走法检查回包无效');
      if (!checked.legal) {
        this.rejectHumanMove('ILLEGAL_MOVE', '识别到的棋盘变化未通过走法校验，请检查新落子及已有棋子的位置和颜色，再重新确认。', this.candidate, checked);
        return;
      }
      this.checkToken = C.text(checked.checkToken, '走法校验令牌');
      this.humanMove = C.validateMove(checked.move, this.state.config);
      this.setPhase('human_commit', '正在提交你的走法');
    },
    human_commit: async function () {
      await this.save();
      var result = await this.device.engine('game.commitHumanMove', {position: this.candidate, checkToken: this.checkToken});
      var terminal = C.terminal(result);
      C.validatePosition(result.position, this.state.config);
      C.require(C.sameBoard(result.position, this.candidate, this.state.config), '提交后局面不一致');
      if (!terminal) C.require(result.nextTurn === 'robot', '提交后回合不一致');
      if (terminal) this.device.engineId = '';
      this.checkToken = '';
      this.engineRevision = result.revision;
      this.recordMove(result.position, this.humanMove, result.nextTurn, terminal);
    },
    robot_plan: async function () {
      var result = await this.device.engine('game.planRobotMove', {});
      if (this.acceptTerminal(result)) return;
      C.text(result.planId, '机器人计划身份');
      C.validatePosition(result.basePosition, this.state.config);
      C.validatePosition(result.expectedPosition, this.state.config);
      C.require(C.sameBoard(result.basePosition, this.state.position, this.state.config), '机器人计划基准局面已过期');
      C.validateMove(result.move, this.state.config);
      C.require(result.move.kind === 'pass' || !C.sameBoard(result.expectedPosition, result.basePosition, this.state.config), '机器人计划没有局面变化');
      this.plan = result;
      this.executionStarted = false;
    this.motion = {};
      this.setPhase('robot_execute', '机器人准备执行走法');
      await this.save();
    },
    restore_board: async function () {
      await this.device.submit(this.state.config, this.state.position, 'restore');
      this.jobContext = 'restore';
      this.setPhase('wait_restore', '正在恢复最后确认的局面');
    },
    wait_restore: async function () { await this.pollJob(); },
    wait_undo: async function () { await this.pollJob(); },
    undo_verify: async function () {
      C.require(this.undoResult, '缺少悔棋事务', 'INTERNAL');
      var raw = await this.device.observe(this.state.config);
      var observed = C.observed(raw, this.undoResult.position, this.state.config, false);
      C.require(C.sameBoard(observed, this.undoResult.position, this.state.config),
        '实体棋盘未恢复到目标局面，请整理棋子后重试', 'BOARD_MISMATCH');
      this.state.position = this.undoResult.position;
      this.state.ply = this.undoResult.plies;
      while (this.state.history.length && this.state.history[this.state.history.length - 1].ply > this.state.ply) this.state.history.pop();
      await this.device.append(this.session, 'undo-' + this.engineRevision,
        {revision:this.engineRevision, plies:this.state.ply, position:this.state.position});
      var next = this.undoResult.nextTurn;
      this.undoResult = null;
      // 菜单和悔棋任务都已结束，两个暂停原因必须一并解除，才会重新计时。
      this.clock.resume('menu'); this.clock.resume('undo'); this.turn(next);
      void this.announce('悔棋完成，轮到你走棋');
      await this.save();
    },
    robot_execute: async function () {
      C.require(this.plan, '缺少机器人计划');
      var self = this;
      this.executionStarted = true;
      await this.device.executeMove(this.state.config, this.plan, this.motion, function () { return self.save(); });
      // 正常行棋采用原生动作完成回执；不拍照复核，不调用摆棋恢复目标。
      this.candidate = C.clone(this.plan.expectedPosition);
      this.setPhase('robot_confirm', '正在确认机器人走法');
    },
    robot_confirm: async function () {
      await this.save();
      var result = await this.device.engine('game.confirmRobotMove', {position: this.candidate, planId: this.plan.planId});
      if (result.confirmed === false) {
        this.clock.pause('verify');
        this.setPhase('confirm_paused', '引擎尚未确认，请重试确认；不会重做机械动作');
        return;
      }
      C.require(result.confirmed === true, '机器人确认结果无效');
      var terminal = C.terminal(result);
      C.validatePosition(result.position, this.state.config);
      C.require(C.sameBoard(result.position, this.plan.expectedPosition, this.state.config), '引擎确认棋盘不一致');
      if (!terminal) C.require(result.nextTurn === 'human', '机器人确认后回合不一致');
      if (terminal) this.device.engineId = '';
      this.engineRevision = result.revision;
      this.recordMove(result.position, this.plan.move, result.nextTurn, terminal);
    },
    write_move: async function () {
      C.require(this.record, '缺少待写入走法');
      await this.device.append(this.session, 'move-' + this.record.ply, this.record);
      var record = this.record;
      this.state.position = record.position;
      if (this.state.ply < record.ply) this.state.history.push(record);
      this.state.ply = record.ply;
      if (this.state.history.length > 10) this.state.history.shift();
      this.plan = null;
      // 检查点失败时保持 write_move 和相同 eventId，重试仅写存储，不重发引擎事务。
      await this.save();
      this.record = null;
      if (record.terminal) this.finish(record.terminal);
      else this.turn(record.nextTurn);
    },
    finish_record: async function () {
      await this.device.closeEngine();
      await this.device.closeVision();
      await this.save();
      await this.closeRecordSession();
      this.setPhase('result', '本局结束');
      this.state.menu = false;
    }
  };

  Controller.prototype.confirm = function (pass) {
    var s = this.state;
    if (s.phase !== 'human' || s.menu || s.dialog || s.error || s.busy || s.suspended) return false;
    s.moveFeedback = null;
    if (pass && s.config.game !== 'go') return false;
    this.pass = pass === true;
    this.setPhase('human_observe', '正在确认落子');
    this.emit();
    return true;
  };
  Controller.prototype.toggleMenu = function () {
    if (this.state.page !== 'clock' || this.state.phase === 'result') return;
    this.state.menu = !this.state.menu;
    if (this.state.menu) this.clock.pause('menu');
    else { this.clock.resume('menu'); this.analysisGeneration = (this.analysisGeneration || 0) + 1; }
    this.state.dialog = '';
    this.emit();
  };
  // 重试只重复当前阶段；已有摆棋任务先查询权威状态，不盲目重提机械动作。
  Controller.prototype.retry = async function () {
    var s = this.state;
    if (s.busy) return false;
    if (s.phase === 'job_paused' && (!s.error || s.error.retry) && !this.device.unknown && !this.device.cleanupFailure) {
      s.error = null;
      return this.resumeJob();
    }
    if (s.phase === 'confirm_paused' && !s.error) { this.reverify(); return true; }
    if (!s.error || !s.error.retry || this.device.unknown || this.device.cleanupFailure) return false;
    if (this.device.jobId) return this.retryTask();
    if (s.phase === 'robot_execute') this.motion.refreshRequired = true;
    s.error = null;
    this.clock.resume('fault');
    this.emit();
    return true;
  };
  Controller.prototype.retryTask = async function () {
    var s = this.state;
    s.busy = true;
    try {
      var job = await this.device.status();
      C.require(job.state !== 'outcome-unknown', '摆棋结果未知，不能重复动作', 'OUTCOME_UNKNOWN');
      if (['failed','cancelled'].indexOf(job.state) >= 0) {
        C.require(await this.cancelTask(), '正在结束旧任务，请稍后重试', 'BUSY');
        this.setPhase(this.jobContext === 'restore' ? 'restore_board' : 'arrange_board', '重新整理棋盘');
      } else {
        this.setPhase(this.jobContext === 'restore' ? 'wait_restore' : 'wait_prepare', '核对当前摆棋任务');
      }
      s.error = null;
      this.clock.resume('fault');
    } catch (error) {
      s.error = {code: error.code || 'INTERNAL', message: error.message,
        retry: !this.device.unknown && !this.device.cleanupFailure};
    } finally { s.busy = false; this.emit(); }
    return !s.error;
  };
  Controller.prototype.resumeJob = async function () {
    if (this.state.busy || this.state.phase !== 'job_paused') return;
    this.stopAssistSpeech();
    this.state.busy = true;
    try {
      var result = await this.device.call('piecePlacement.resume', {jobId: this.device.jobId});
      C.require(result.jobId === this.device.jobId, '恢复任务身份不匹配');
      this.setPhase(this.waitPhase, '任务继续中');
      this.clock.resume('job');
      this.state.menu = false;
      this.clock.resume('menu');
    } catch (error) { this.state.error = {code: error.code, message: error.message, retry: !this.device.unknown && !this.device.cleanupFailure}; }
    finally { this.state.busy = false; this.emit(); }
  };
  // 用户明确选择乱局恢复；不改变引擎历史、棋谱与回合，只恢复最后确认的实体局面。
  Controller.prototype.restoreBoard = function () {
    C.require(this.state.phase === 'human' && !this.state.busy && !this.device.jobId
      && !this.device.unknown && !!this.device.engineId, '当前不能恢复棋盘', 'BUSY');
    this.state.menu = false; this.state.dialog = ''; this.state.error = null;
    this.candidate = null; this.checkToken = ''; this.clock.resume('menu'); this.clock.pause('restore');
    this.jobContext = 'restore'; this.setPhase('restore_board', '恢复最后确认的局面'); this.emit();
  };
  Controller.prototype.reverify = function () {
    if (this.state.phase !== 'confirm_paused') return;
    this.clock.resume('verify');
    this.setPhase('robot_confirm', '重新确认引擎走法');
    this.emit();
  };
  Controller.prototype.analysis = async function (kind) {
    C.require(this.state.menu && !this.state.busy && this.state.config.game === 'go'
      && ['human', 'robot_plan'].indexOf(this.state.phase) >= 0, '当前阶段不能分析', 'BUSY');
    this.state.busy = true;
    var generation = this.analysisGeneration = (this.analysisGeneration || 0) + 1;
    this.emit();
    try {
      if (kind === 'score') {
        var raw = await this.device.observe(this.state.config);
        if (generation !== this.analysisGeneration) return;
        C.require(C.sameBoard(C.observed(raw, this.state.position, this.state.config, false), this.state.position, this.state.config),
          '棋盘有未确认的变化，请取消数子并确认落子后重试', 'BOARD_MISMATCH');
      }
      var result = await this.device.engine(kind === 'score' ? 'game.score' : 'game.analyze', {});
      if (generation !== this.analysisGeneration) return;
      if (kind === 'score') C.require(Number.isFinite(result.whiteArea) && Number.isFinite(result.blackArea)
        && result.boardSize === this.state.config.profile.cols, '计分结果格式或棋盘规格无效');
      else C.require(result.readOnly === true && result.historyScope === 'position-only', '分析结果缺少只读与历史边界');
      this.state.analysis = {kind: kind, value: result, ply: this.state.ply, position: C.stable(this.state.position)};
      if (kind === 'score') this.state.analysis.decision = C.scoreDecision(result, this.state.config);
      this.state.dialog = 'analysis';
    } catch (error) {
      this.state.analysis = {kind: kind, error: error.message};
      if (generation === this.analysisGeneration) this.state.dialog = 'analysis';
      if (this.device.unknown || error.code === 'DEVICE_ERROR') {
        this.clock.pause('fault');
        this.state.error = {code: error.code, message: '引擎分析会话异常，无法继续旧局，请结束后重新开局。', retry: false};
      }
    }
    finally { this.state.busy = false; this.emit(); }
  };
  // 取消数子关闭菜单暂停，确认才结束游戏；快照失配时拒绝使用旧数子结果。
  Controller.prototype.cancelAnalysis = function () {
    this.analysisGeneration = (this.analysisGeneration || 0) + 1;
    this.state.dialog = '';
    this.state.analysis = null;
    this.state.menu = false;
    this.clock.resume('menu');
    this.emit();
  };
  Controller.prototype.confirmScore = function () {
    var s = this.state;
    var analysis = s.analysis;
    C.require(!s.busy && !s.error && s.dialog === 'analysis' && analysis && analysis.kind === 'score'
      && !analysis.error && analysis.ply === s.ply && analysis.position === C.stable(s.position), '数子结果已失效', 'STALE_SCORE');
    var decision = C.scoreDecision(analysis.value, s.config);
    s.analysis = null;
    this.finish(decision, '数子确认：' + decision.text + '（中国规则，白贴 7.5 目）');
    this.emit();
  };
  Controller.prototype.undo = async function () {
    var s = this.state;
    C.require(s.menu && !s.busy && !s.error && !this.device.jobId && !!this.device.engineId
      && s.phase === 'human' && s.ply > 0, '当前不能悔棋', 'BUSY');
    var plies = s.ply >= 2 ? 2 : 1;
    s.menu = false; s.dialog = ''; s.busy = true; this.clock.pause('undo'); this.emit();
    // 播报只作为体验反馈，不能等待或影响已冻结的悔棋事务。
    void this.announce('正在悔棋，请稍候');
    try {
      // 先核对实体盘仍是当前已确认局面；否则不得让摆棋任务依据过期来源自动取放。
      var raw = await this.device.observe(s.config);
      var current = C.observed(raw, s.position, s.config, false);
      C.require(C.sameBoard(current, s.position, s.config),
        '实体棋盘与当前棋谱不一致，请先整理棋子后再悔棋', 'BOARD_MISMATCH');
      var result = await this.device.engine('game.undo', {expectedRevision:this.engineRevision, plies:plies});
      C.validatePosition(result.position, s.config);
      C.require(Number.isInteger(result.revision) && Number.isInteger(result.plies)
        && ['human','robot'].indexOf(result.nextTurn) >= 0, '悔棋回包无效');
      this.engineRevision = result.revision;
      this.undoResult = result;
      // piece-placement 的公开枚举没有 undo；恢复任意已确认目标局面应使用 restore。
      await this.device.submit(s.config, result.position, 'restore');
      this.jobContext = 'undo'; this.setPhase('wait_undo', '正在恢复悔棋前的实体局面');
    } catch (error) {
      this.clock.pause('fault');
      s.error = {code:error.code || 'INTERNAL', message:error.message || '悔棋失败', retry:false};
    } finally { s.busy = false; this.emit(); }
  };
  Controller.prototype.resign = function () {
    if (this.state.busy || this.device.jobId || !this.device.engineId || this.state.error) return;
    this.state.dialog = '';
    this.state.menu = false;
    this.finish({outcome: 'loss', winnerSide: C.other(this.state.config.game, this.state.config.humanSide)}, '人类认输');
    this.emit();
  };
  Controller.prototype.suspend = function () {
    this.analysisGeneration = (this.analysisGeneration || 0) + 1;
    this.state.suspended = true;
    this.device.active = false;
    this.clock.pause('background');
    this.emit();
  };
  Controller.prototype.resume = function () {
    // 原生会话未销毁的同页恢复也先保留暂停，由用户明确继续；新页面不自动重建历史。
    this.device.active = true;
    this.state.suspended = false;
    this.state.menu = this.state.page === 'clock';
    if (this.state.menu) this.clock.pause('menu');
    this.clock.resume('background');
    this.clock.resume('home');
    this.emit();
  };
  Controller.prototype.cancelTask = async function () {
    this.stopAssistSpeech();
    if (!this.device.jobId) return true;
    var jobId = this.device.jobId;
    var result = await this.device.status(true);
    if (['completed','cancelled','failed'].indexOf(result.state) < 0 && this.cancelJobId !== jobId) {
      this.cancelJobId = jobId;
      try { result = await this.device.call('piecePlacement.cancel', {jobId: jobId}, true); }
      catch (error) { if (!this.device.unknown) this.cancelJobId = ''; throw error; }
    }
    if (['completed','cancelled','failed'].indexOf(result.state) < 0) result = await this.device.status(true);
    if (['completed','cancelled','failed'].indexOf(result.state) < 0) return false;
    this.device.jobId = '';
    this.state.job = null;
    this.cancelJobId = '';
    return true;
  };
  Controller.prototype.exit = async function () {
    this.stopAssistSpeech();
    if (this.state.busy) return false;
    this.state.busy = true;
    try {
      C.require(await this.cancelTask(), '正在取消任务，请稍后再次退出', 'BUSY');
      if (this.engineOpening) await this.engineOpening;
      await this.device.closeEngine();
      await this.device.closeVision();
      this.clock.switchTo('');
      if (this.state.config && !this.state.result) this.state.result = {outcome: 'unknown', reason: '中途退出'};
      if (this.device.has('storage.putRecord')) await this.save(true);
      await this.closeRecordSession(true);
      this.state.page = 'games';
      this.state.phase = 'idle';
      this.state.menu = false;
      this.state.dialog = '';
      this.state.error = null;
      return true;
    } catch (error) {
      this.state.message = error.message;
      return false;
    } finally { this.state.busy = false; this.emit(); }
  };
  return Controller;
}));
