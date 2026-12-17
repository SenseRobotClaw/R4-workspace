/* 应用入口：连接、设置路由、实体键与生命周期；对局由 controller 唯一推进。 */
(function () {
  'use strict';
  var C = window.ChessCore;
  var i18n = window.R4I18n;
  var t = i18n.text;
  var device = null;
  var mock = null;
  var timer = null;
  var pulse = null;
  var driving = false;
  var homeRequested = false;
  var homeBusy = false;
  var homeTimer = null;
  var domEnabled = !window.qt;
  var local = ['127.0.0.1', 'localhost', '[::1]'].indexOf(window.location.hostname) >= 0;
  var lastAudit = '';
  var ui = {catalog: [], config: null, loading: true, connection: t('连接中', 'Connecting'), failed: false,
    message: t('正在读取设备能力…', 'Reading device capabilities…'), allowMock: local && !window.qt, recovery: null, device: null};
  var controller = new ChessController(null, render);
  var view = new ChessView(document.getElementById('app'), dispatch);

  function render() {
    var state = controller.state;
    var audit = JSON.stringify({page: state.page, phase: state.phase, turn: state.turn,
      ply: state.ply, menu: state.menu, error: state.error && state.error.code});
    if (audit !== lastAudit) { console.info('PLAY_CHESS_STATE ' + audit); lastAudit = audit; }
    ui.device = device;
    view.clockSource = controller.clock;
    view.render(ui, controller.state, mock);

  }
  function message(text) { ui.message = text; controller.state.message = text; render(); }
  function stopPump() { if (timer) AppLifecycle.page().clearTimeout(timer); timer = null; }
  function schedule() {
    stopPump();
    if (!device || homeRequested || ui.exitPending || document.hidden || !controller.canAdvance()) return;
    timer = AppLifecycle.page().timeout(drive, device.jobId ? 500 : 20);
  }
  async function drive() {
    if (driving || homeRequested) return;
    driving = true;
    try { await controller.step(); }
    finally { driving = false; schedule(); }
  }
  async function initialize(preview) {
    stopPump();
    ui.loading = true;
    ui.failed = false;
    render();
    try {
      var sdk;
      if (preview) {
        C.require(ui.allowMock, '只有本机浏览器可以启用 Mock', 'NOT_SUPPORTED');
        mock = new ChessMock(window.localStorage);
        sdk = {invoke: mock.invoke.bind(mock), navigation: {showLauncher: function () { return Promise.resolve(false); }}};
      } else sdk = await AppLifecycle.connect({onKey: onKey, onState: onLifecycle});
      device = new ChessDevice(sdk);
      device.preview = !!mock;
      ui.catalog = await device.initialize();
      controller = new ChessController(device, render);
      ui.recovery = await device.load();
      if (!mock) void i18n.bindDevice(sdk);
      if (ui.recovery && (ui.recovery.schemaVersion !== 1 || !ui.recovery.config || ui.recovery.result)) ui.recovery = null;
      ui.connection = mock ? t('浏览器 Mock · 无真实规则 / 设备', 'Browser mock · No real rules or hardware') : device.runtimeMode === 'mock' ? 'Runtime Mock' : t('设备已连接', 'Device connected');
      ui.message = device.missing.length ? t('设备缺少必要能力：', 'Required capabilities unavailable: ') + device.missing.join('、') : t('请选择棋种，开始设置对局。', 'Choose a game to start.');
    } catch (error) {
      ui.connection = t('设备未就绪', 'Device unavailable');
      ui.message = (error.code || 'UNAVAILABLE') + ' · ' + (error.message || t('无法连接设备', 'Could not connect to the robot'));
      ui.failed = true;
    } finally { ui.loading = false; render(); }
  }
  function chooseGame(id) {
    if (ui.loading) return;
    var entry = ui.catalog.find(function (item) { return item.spec.id === id; });
    if (!entry || !entry.available) { ui.homeError = entry ? entry.reason : ui.message || t('设备能力尚未就绪', 'Device capabilities are not ready'); render(); return; }
    ui.homeError = '';
    ui.config = {game: id, profile: C.clone(entry.profiles[0]), level: entry.levels[0], humanSide: entry.spec.sides[0]};
    // 上局配置继续保存并按棋种复用，首页不再显示恢复提示横幅。
    var saved = ui.recovery && ui.recovery.config;
    if (saved && saved.game === id && saved.profile) {
      var profile = entry.profiles.find(function (p) { return p.profile === saved.profile.profile; });
      if (profile) ui.config.profile = C.clone(profile);
      if (entry.levels.indexOf(saved.level) >= 0) ui.config.level = saved.level;
      if (entry.spec.sides.indexOf(saved.humanSide) >= 0) ui.config.humanSide = saved.humanSide;
    }
    controller.state.page = id === 'go' ? 'go-size' : 'config';
    render();
  }
  async function start() {
    if (ui.loading || !ui.config) return;
    ui.loading = true;
    try {
      if (mock) mock.setConfig(ui.config);
      await controller.begin(ui.config);
      ui.recovery = null;
      schedule();
    } catch (error) { message(error.message); }
    finally { ui.loading = false; render(); }
  }
  function back() {
    var s = controller.state;
    if (ui.exitPending) return;
    if (s.dialog === 'analysis' || s.dialog === 'undo-unavailable') { controller.cancelAnalysis(); render(); schedule(); return; }
    if (s.page === 'games' && ui.homeError) { ui.homeError = ''; render(); return; }
    if (s.page === 'games') { goHome(); return; }
    if (s.page === 'go-size') s.page = 'games';
    else if (s.page === 'config') s.page = ui.config && ui.config.game === 'go' ? 'go-size' : 'games';
    else if (s.page === 'side') s.page = 'config';
    else if (s.phase === 'result') return;
    else if (s.dialog) {
      if (s.dialog === 'board') controller.clock.resume('board');
      s.dialog = '';
    }
    else controller.toggleMenu();
    render();
    schedule();
  }
  async function closeForHome() {
    if (!device || !controller.state.config) return;
    // 已有摆棋任务先请求取消并对账；不把 cancellation-requested 当完成。
    if (device.jobId && !(await controller.cancelTask())) return false;
    await controller.save(true);
    await device.closeEngine();
    await device.closeVision();
    await controller.closeRecordSession(true);
    if (controller.state.page === 'clock' && !controller.state.result) {
      controller.state.error = {code: 'SESSION_CLOSED', message: '本局已保存；当前无法恢复完整引擎历史，请退出后沿用配置重新开局。', retry: false};
    }
    return true;
  }
  async function goHome() {
    if (homeBusy) return;
    if (homeTimer) AppLifecycle.page().clearTimeout(homeTimer);
    homeTimer = null;
    if (!device) { message('当前未连接 Runtime，无法返回设备桌面。'); return; }
    homeRequested = true;
    stopPump();
    controller.suspend();
    homeBusy = true;
    var accepted = false;
    try {
      if (controller.state.busy || device.pending) {
        // 不等待只读请求返回才尝试导航；被 Runtime 拒绝后在阶段结清时再次完成清理。
        accepted = await device.sdk.navigation.showLauncher();
        if (!accepted) controller.state.message = '等待当前请求结清后返回桌面';
      } else {
        var cleaned = await closeForHome();
        if (cleaned === false) {
          controller.state.message = '正在取消棋盘任务，确认结束后返回桌面';
          homeTimer = AppLifecycle.page().timeout(goHome, 500);
          return;
        }
        accepted = await device.sdk.navigation.showLauncher();
        homeRequested = false;
        if (!accepted) {
          controller.resume();
          // 引擎已释放，不能继续旧回合；保留业务记录供重新开局。
          if (controller.state.config && controller.state.phase !== 'result') {
            controller.state.error = {code: 'SESSION_CLOSED', message: '引擎已关闭，无法恢复历史；请退出后沿用配置重新开局。', retry: false};
          }
          controller.state.message = mock ? 'Mock 没有设备桌面，已保留当前记录。' : 'Runtime 未接受桌面导航，请检查运行状态。';
          ui.navigationNote = controller.state.message;
        }
      }
      if (accepted) homeRequested = false;
    } catch (error) {
      homeRequested = false;
      controller.state.message = t('返回桌面失败：', 'Could not return to Launcher: ') + (error.code || 'INTERNAL');
      // 清理失败仍必须尝试导航，Runtime 可根据在途/未知状态拒绝。
      try { accepted = await device.sdk.navigation.showLauncher(); } catch (_) {}
      if (!accepted) controller.resume();
    } finally {
      homeBusy = false;
      if (homeRequested && !homeTimer) homeTimer = AppLifecycle.page().timeout(goHome, 250);
      render();
    }
  }

  // 用户退出只发一次取消请求；后续仅查询取消结果，确认完成才返回棋类页。
  async function exitGame() {
    if (ui.exiting) return;
    ui.exiting = true;
    ui.exitPending = true;
    stopPump();
    render();
    try {
      var done = await controller.exit();
      if (!done && device.jobId && controller.cancelJobId === device.jobId && !device.unknown) {
        AppLifecycle.page().timeout(function () { dispatch('exit'); }, 500);
      } else {
        ui.exitPending = false;
        if (!done) controller.state.error = {code: 'EXIT_FAILED', message: controller.state.message || t('退出失败，请重试退出', 'Exit failed. Try again.'), retry: false};
      }
    } finally { ui.exiting = false; render(); }
  }
  async function action(actionName) {
    var s = controller.state;
    if (actionName === 'language' && s.page === 'games' && !s.busy) {
      i18n.switchLanguage();
      return;
    }
    var parts = actionName.split(':');
    if (parts[0] === 'game') { chooseGame(parts[1]); return; }
    if (parts[0] === 'profile' && s.page === 'go-size') {
      var item = ui.catalog.find(function (entry) { return entry.spec.id === ui.config.game; });
      if (item.profiles[Number(parts[1])]) {
        ui.config.profile = C.clone(item.profiles[Number(parts[1])]);
        s.page = 'config';
      }
    } else if (parts[0] === 'level' && s.page === 'config') {
      var entry = ui.catalog.find(function (item) { return item.spec.id === ui.config.game; });
      if (entry.levels.indexOf(Number(parts[1])) >= 0) {
        ui.config.level = Number(parts[1]);
        s.page = 'side';
      }
    } else if (parts[0] === 'side' && s.page === 'side') {
      if (C.spec(ui.config.game).sides.indexOf(parts[1]) >= 0 && !ui.loading) {
        ui.config.humanSide = parts[1];
        await start();
      }
    } else if (parts[0] === 'cell' && mock && s.dialog === 'board' && s.phase === 'human') {
      mock.edit(Number(parts[1]), Number(parts[2]));
    } else if (actionName === 'next') s.page = 'side';
    else if (actionName === 'start') await start();
    else if (actionName === 'back') back();
    else if (actionName === 'home') await goHome();
    else if (actionName === 'dismiss-home-error') ui.homeError = '';
    else if (actionName === 'dismiss-move-feedback') { s.dialog = ''; s.moveFeedback = null; }
    else if (actionName === 'reload') window.location.reload();
    else if (actionName === 'mock') window.location.search = '?mock=1';
    else if (actionName === 'menu' || actionName === 'continue') controller.toggleMenu();
    else if (actionName === 'confirm') controller.confirm(false);
    else if (actionName === 'pass') { controller.toggleMenu(); controller.confirm(true); }
    else if (actionName === 'retry') { if (s.menu) controller.toggleMenu(); await controller.retry(); }
    else if (actionName === 'resume-job') await controller.resumeJob();
    else if (actionName === 'reverify') controller.reverify();
    else if (actionName === 'board' && s.position) {
      if (s.menu) controller.toggleMenu();
      controller.clock.pause('board'); s.dialog = 'board';
    }
    else if (actionName === 'board-close') { s.dialog = ''; controller.clock.resume('board'); }
    else if (actionName === 'mock-confirm') { s.dialog = ''; controller.clock.resume('board'); controller.confirm(false); }
    else if (actionName === 'resign') controller.resign();
    else if (actionName === 'exit') await exitGame();
    else if (actionName === 'undo') await controller.undo();
    else if (actionName === 'restore-board') controller.restoreBoard();
    else if (actionName === 'score-confirm') controller.confirmScore();
    else if (actionName === 'score-cancel') controller.cancelAnalysis();
    else if (actionName === 'dialog-back') controller.cancelAnalysis();
    else if (actionName === 'resign-confirm') controller.resign();
    else if (actionName === 'score' || actionName === 'analyze') await controller.analysis(actionName);
    else if (actionName === 'exit-confirm' || actionName === 'exit-result') await exitGame();
    else if (actionName === 'again' && !s.busy) { ui.config = C.clone(s.config); await controller.exit(); if (controller.state.page === 'games') await start(); }
    else if (actionName === 'reuse') reuse();
    else if (actionName === 'dismiss-recovery') ui.recovery = null;
  }
  function reuse() {
    var saved = ui.recovery && ui.recovery.config;
    if (!saved) return;
    chooseGame(saved.game);
    var item = ui.catalog.find(function (entry) { return entry.spec.id === saved.game; });
    if (!item || !item.available) return;
    var profile = item.profiles.find(function (p) { return p.profile === saved.profile.profile; });
    if (profile) ui.config.profile = C.clone(profile);
    if (item.levels.indexOf(saved.level) >= 0) ui.config.level = saved.level;
    if (item.spec.sides.indexOf(saved.humanSide) >= 0) ui.config.humanSide = saved.humanSide;
  }
  function dispatch(name) {
    // Home 和菜单在请求期间仍可用，其余状态由各业务入口校验。
    if (homeRequested && name !== 'home') return;
    Promise.resolve().then(function () { return action(name); }).catch(function (error) {
      message((error.code || 'INTERNAL') + ' · ' + error.message);
    }).then(function () { render(); schedule(); });
  }
  function onKey(key) {
    if (key === 'Home') { dispatch('home'); return; }
    if (key === 'Back') { back(); return; }
    if (key === 'PlaceConfirm') {
      if (controller.state.dialog === 'board' && mock) dispatch('mock-confirm');
      else if (!controller.state.dialog) dispatch('confirm');
      return;
    }
    view.key(key);
  }
  function onLifecycle(next) {
    if (next === 'background' || next === 'shutdown') {
      stopPump();
      controller.suspend();
      if (device) device.tail.then(function () { return closeForHome(); }).catch(function () {});
      if (pulse) AppLifecycle.page().clearInterval(pulse);
      pulse = null;
    } else if (next === 'active' || next === 'foreground') {
      controller.resume();
      startPulse();
      schedule();
    }
  }
  function startPulse() {
    if (pulse) AppLifecycle.page().clearInterval(pulse);
    pulse = AppLifecycle.page().interval(function () { view.tick(controller.state); }, 250);
  }
  AppLifecycle.page().listen.bind(null, window)('keydown', function (event) {
    var keys = {ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
      Enter: 'Enter', Escape: 'Back', Backspace: 'Back', Home: 'Home', ' ': 'PlaceConfirm'};
    if (!domEnabled) {
      // Qt 只消费 onKey；同时压住 DOM 默认按钮激活，避免一次 OK 引发两次 click。
      if (keys[event.key]) event.preventDefault();
      return;
    }
    if (event.key === 'Tab' && view.tab(event.shiftKey)) { event.preventDefault(); return; }
    if (!keys[event.key]) return;
    event.preventDefault();
    if (!event.repeat) onKey(keys[event.key]);
  });
  AppLifecycle.page().listen.bind(null, document)('visibilitychange', function () { onLifecycle(document.hidden ? 'background' : 'active'); });
  AppLifecycle.page().listen.bind(null, window)('pagehide', function () { onLifecycle('shutdown'); });
  view.preloadAssets().then(function () {
    i18n.mount({onChange: render});
    startPulse();
    return initialize(ui.allowMock && /(?:^|[?&])mock=1(?:&|$)/.test(window.location.search));
  }).catch(function (error) {
    ui.loading = false;
    ui.failed = true;
    ui.connection = t('界面资源未就绪', 'UI assets unavailable');
    ui.message = error.message || t('界面图片加载失败', 'Could not load UI images');
    render();
  });
}());
