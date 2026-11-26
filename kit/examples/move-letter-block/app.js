(function () {
  'use strict';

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
      preparing: '正在准备，请等待 · 请移开手',
      ready: 'OK / Enter 开始 · 请移开手',
      running: '正在执行，请等待 · 请勿触碰机械臂和棋盘',
      verified: '已完成复核 · OK / Enter 重新观察',
      occupied: '目标已占用 · 调整字母块后按 OK 重新观察',
      blocked: '已暂停 · 查看右侧提示，处理后按 OK 重新观察',
      unknown: '结果待确认 · 已禁用重试，请先检查设备状态',
      failed: '准备未完成 · 查看右侧提示，请先检查设备状态'
    };
    hint.textContent = hints[state] || hints.ready;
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
    status.textContent = '正在观察棋面并检查目标…';
    const generation = life.generation();
    const guard = () => {
      if (!life.isCurrent(generation) || document.hidden) throw new Error('页面已离开前台。');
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
    status.textContent = result.message;
    console.warn('R4_TASK_RESULT ' + JSON.stringify(Object.assign({round: ++round}, result)));
    busy = false;
    button.disabled = locked;
    scenario.disabled = locked;
    updateHint(locked ? 'unknown' : result.state);
    button.textContent = '再来一次';
    if (!locked && !document.hidden) button.focus();
  }

  function key(name) {
    if (name === 'Enter') { run(); return true; }
    if ((name === 'Back' || name === 'Home') && local && sdk) {
      if (!busy && !locked) sdk.navigation.showLauncher().then(ok => {
        if (!ok) status.textContent = '未能返回桌面。';
      }).catch(() => { status.textContent = '未能返回桌面。'; });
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
        if (!life.isCurrent(generation) || document.hidden) throw new Error('页面已离开前台。');
      };
      mode.textContent = '机器人 · 围棋';
      status.textContent = '机械臂正在准备归位，请移开手。';
      sdk = await AppLifecycle.connect({onKey: key});
      const info = await sdk.device.getCapabilities();
      guard();
      board = LetterDevice.create(sdk, info);
      for (const method of ['arm.home', 'arm.getStatus']) {
        if (!info.capabilities.some(item => item.available === true && Array.isArray(item.actions)
            && item.actions.includes(method))) throw new Error('设备未公告 ' + method + '。');
      }
      const arm = await sdk.invoke('arm.getStatus', {});
      guard();
      if (!arm || arm.connected !== true || !['idle', 'unknown'].includes(arm.state)) {
        throw new Error('机械臂当前状态不允许归位。');
      }
      locked = true;
      const home = await sdk.invoke('arm.home', {});
      guard();
      if (!home || home.completed !== true) throw new Error('启动归位未确认。');
      console.warn('R4_STARTUP_HOME ' + JSON.stringify(home));
      await LetterBoardSetup.prepare(sdk, guard, message => { status.textContent = message; });
      guard();
      status.textContent = '正在检测棋面和目标交点…';
      let observation;
      try {
        observation = await board.observe(guard);
      } catch (error) {
        guard();
        readyState = 'blocked';
        status.textContent = '已归位并定位棋盘。' + error.message + ' 按 OK 重新观察。';
        console.warn('R4_STARTUP_BOARD ' + JSON.stringify({state: 'observation-blocked', message: error.message}));
      }
      if (observation) {
        guard();
        render(observation);
        readyState = observation.occupied ? 'occupied' : 'ready';
        status.textContent = observation.occupied ? '目标已占用。按 OK 重新观察。' : '已检测棋面。移开手后按 OK 开始。';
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
        if (info.runtimeMode !== 'sim') throw new Error('无法确认 PC 仿真连接。');
        const session = await fetch('/session').then(reply => reply.json());
        board = LetterSimulation.physics(sdk, session.token);
        scenario.options[1].textContent = '保留现场检查占用';
      } else {
        board = LetterSimulation.preview();
        await board.reset(false);
      }
      mode.textContent = sim ? 'PC 仿真 · MuJoCo' : '浏览器预览';
      render(await board.observe());
      document.getElementById('scenarios').hidden = false;
      status.textContent = '选择场景，再按 OK。';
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
    if (event.key !== 'Enter' || event.target === scenario) return;
    event.preventDefault();
    if (!event.repeat) key('Enter');
  });
  start().catch(error => {
    status.textContent = error.message;
    mode.textContent = '准备失败';
    updateHint(locked ? 'unknown' : 'failed');
    console.warn('R4_STARTUP_FAILED ' + error.message);
  });
}());
