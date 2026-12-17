(function () {
  'use strict';

  const i18n = window.R4I18n;
  const t = i18n.text;
  const life = AppLifecycle.page();
  const boardView = document.getElementById('board');
  const button = document.getElementById('run');
  const scenario = document.getElementById('scenario');
  const status = document.getElementById('status');
  const mode = document.getElementById('mode');
  const local = Boolean(window.qt && window.qt.webChannelTransport);
  let sdk, board, busy = false, locked = false, sim = false, round = 0;

  const hint = document.getElementById('key-hint');
  function updateHint(state) {
    const hints = {
      preparing: ['正在准备，请等待 · 请移开手', 'Preparing. Keep hands clear.'],
      ready: ['OK / Enter 开始 · 请移开手', 'OK / Enter: Start · Keep hands clear.'],
      running: ['正在执行，请等待 · 请勿触碰机械臂和棋盘', 'Transfer in progress. Keep hands clear of the arm and board.'],
      verified: ['已完成复核 · OK / Enter 重新观察', 'Verified · OK / Enter: Observe again'],
      occupied: ['目标已占用 · 调整字母块后按 OK 重新观察', 'Target occupied. Adjust the tile, then press OK to observe again.'],
      blocked: ['已暂停 · 查看右侧提示，处理后按 OK 重新观察', 'Paused. Follow the status message before pressing OK to observe again.'],
      unknown: ['结果待确认 · 已禁用重试，请先检查设备状态', 'Result unknown. Retry disabled. Check the device state.'],
      failed: ['准备未完成 · 查看右侧提示，请先检查设备状态', 'Setup incomplete. Read the status message and check the device.']
    };
    const message = hints[state] || hints.ready;
    i18n.set(hint, message[0], message[1]);
  }

  function point(cell, kind, text) {
    const el = document.createElement('span');
    el.className = 'point ' + kind;
    el.style.left = (cell[0] * 100 / 12) + '%';
    el.style.top = (cell[1] * 100 / 12) + '%';
    el.textContent = text || '';
    return el;
  }

  function render(observation) {
    boardView.textContent = '';
    for (const x of [3, 6, 9]) for (const y of [3, 6, 9]) boardView.appendChild(point([x, y], 'star'));
    boardView.appendChild(point(LetterTask.target, 'target'));
    for (const tile of observation.tiles) {
      const el = point(tile.cell, 'tile', tile.letter);
      el.dataset.cell = tile.cell.join(',');
      boardView.appendChild(el);
    }
  }

  async function run() {
    if (button.disabled || busy || locked || document.hidden) return;
    busy = true;
    button.disabled = true;
    scenario.disabled = true;
    updateHint('running');
    status.dataset.state = 'running';
    i18n.set(status, '正在观察棋面并检查目标…', 'Observing the board and checking the target…');
    const generation = life.generation();
    const guard = () => {
      if (!life.isCurrent(generation) || document.hidden) throw new Error(t('页面已离开前台。', 'The page left the foreground.'));
    };
    let result;
    try {
      guard();
      if (board.reset && (!sim || scenario.value === 'empty')) {
        await board.reset(scenario.value === 'occupied');
      }
      guard();
      result = await LetterTask.run(board, guard, render);
    } catch (error) {
      result = {state: 'blocked', message: error.message};
    }
    locked = locked || result.state === 'unknown';
    status.dataset.state = result.state;
    i18n.set(status, result.message, result.message);
    console.warn('R4_TASK_RESULT ' + JSON.stringify(Object.assign({round: ++round}, result)));
    busy = false;
    button.disabled = locked;
    scenario.disabled = locked;
    updateHint(locked ? 'unknown' : result.state);
    i18n.set(button, '再来一次', 'Observe again');
    if (!locked && !document.hidden) button.focus();
  }

  function key(name) {
    if (!busy && i18n.handleKey(name, button)) return true;
    if (name === 'Enter') { run(); return true; }
    if ((name === 'Back' || name === 'Home') && local && sdk) {
      if (!busy && !locked) sdk.navigation.showLauncher().then(ok => {
        if (!ok) i18n.set(status, '未能返回桌面。', 'Could not return to Launcher.');
      }).catch(() => { i18n.set(status, '未能返回桌面。', 'Could not return to Launcher.'); });
      return true;
    }
    return false;
  }

  async function start() {
    let readyState = 'ready';
    document.getElementById('destination').textContent = LetterTask.targetLabel;
    render({tiles: []});
    if (local) {
      busy = true;
      const generation = life.generation();
      const guard = () => {
        if (!life.isCurrent(generation) || document.hidden) throw new Error(t('页面已离开前台。', 'The page left the foreground.'));
      };
      i18n.set(mode, '机器人 · 围棋', 'Robot · Go');
      i18n.set(status, '机械臂正在准备归位，请移开手。', 'Arm homing is about to begin. Keep hands clear.');
      sdk = await AppLifecycle.connect({onKey: key});
      const info = await sdk.device.getCapabilities();
      void i18n.bindDevice(sdk, info);
      guard();
      board = LetterDevice.create(sdk, info);
      for (const method of ['arm.home', 'arm.getStatus']) {
        if (!info.capabilities.some(item => item.available === true && Array.isArray(item.actions)
            && item.actions.includes(method))) throw new Error(t('设备未公告 ', 'The device does not report ') + method + '。');
      }
      const arm = await sdk.invoke('arm.getStatus', {});
      guard();
      if (!arm || arm.connected !== true || !['idle', 'unknown'].includes(arm.state)) {
        throw new Error(t('机械臂当前状态不允许归位。', 'The arm state does not permit homing.'));
      }
      locked = true;
      const home = await sdk.invoke('arm.home', {});
      guard();
      if (!home || home.completed !== true) throw new Error(t('启动归位未确认。', 'Startup homing was not confirmed.'));
      console.warn('R4_STARTUP_HOME ' + JSON.stringify(home));
      await LetterBoardSetup.prepare(sdk, guard, message => { status.textContent = message; });
      guard();
      i18n.set(status, '正在检测棋面和目标交点…', 'Checking the board and target intersection…');
      let observation;
      try {
        observation = await board.observe(guard);
      } catch (error) {
        guard();
        readyState = 'blocked';
        status.textContent = t('已归位并定位棋盘。', 'The arm is home and the board is located. ') + error.message + t(' 按 OK 重新观察。', ' Press OK to observe again.');
        console.warn('R4_STARTUP_BOARD ' + JSON.stringify({state: 'observation-blocked', message: error.message}));
      }
      if (observation) {
        guard();
        render(observation);
        readyState = observation.occupied ? 'occupied' : 'ready';
        status.textContent = observation.occupied ? t('目标已占用。按 OK 重新观察。', 'The target is occupied. Press OK to observe again.') : t('已检测棋面。移开手后按 OK 开始。', 'The board is ready. Keep hands clear and press OK to start.');
        console.warn('R4_STARTUP_BOARD ' + JSON.stringify({state: 'observed', id: observation.id,
          occupied: observation.occupied, tiles: observation.tiles.length}));
      }
      locked = false;
      busy = false;
    } else {
      const response = await fetch('/sim/state', {cache: 'no-store'});
      sim = response.ok;
      if (sim) {
        sdk = await AppLifecycle.connect();
        const info = await sdk.device.getCapabilities();
        if (info.runtimeMode !== 'sim') throw new Error(t('无法确认 PC 仿真连接。', 'Could not confirm the PC simulation connection.'));
        const session = await fetch('/session').then(reply => reply.json());
        board = LetterSimulation.physics(sdk, session.token);
        i18n.set(scenario.options[1], '保留现场检查占用', 'Keep scene and check occupancy');
      } else {
        board = LetterSimulation.preview();
        await board.reset(false);
      }
      i18n.set(mode, sim ? 'PC 仿真 · MuJoCo' : '浏览器预览', sim ? 'PC simulation · MuJoCo' : 'Browser preview');
      render(await board.observe());
      document.getElementById('scenarios').hidden = false;
      i18n.set(status, '选择场景，再按 OK。', 'Choose a scenario, then press OK.');
    }
    button.disabled = false;
    updateHint(readyState);
    button.focus();
  }

  scenario.addEventListener('change', async () => {
    if (busy || locked || sim || !board) return;
    await board.reset(scenario.value === 'occupied');
    if (!busy) render(await board.observe());
  });
  button.addEventListener('click', run);
  life.listen(document, 'keydown', event => {
    if (event.target === scenario) return;
    if (event.key !== 'Enter') {
      if (!busy && i18n.handleKey(event.key === 'Escape' ? 'Back' : event.key, button)) event.preventDefault();
      return;
    }
    if (event.target.id === 'language') return;
    event.preventDefault();
    if (!event.repeat) key('Enter');
  });
  i18n.mount();
  start().catch(error => {
    i18n.set(status, error.message, error.message);
    i18n.set(mode, '准备失败', 'Setup failed');
    updateHint(locked ? 'unknown' : 'failed');
    console.warn('R4_STARTUP_FAILED ' + error.message);
  });
}());
