/* 只运行模拟棋局。真机上仅使用 SDK 接收按键和返回 Launcher。 */
(function () {
  'use strict';

  var task = window.R4MoveTask;
  var board = R4Simulation.createBoard(task);
  var buttons = ['empty', 'occupied', 'move'].map(function (id) { return document.getElementById(id); });
  var status = document.getElementById('status');
  var view = document.getElementById('board');
  var busy = false;
  var selected = 0;
  var sdk;
  var results = {
    verified: '复核完成：起点为空，目标格为预期棋子。',
    occupied: '目标格已占用，棋面未改变。',
    'invalid-source': '起点缺少预期棋子，请重置场景。',
    'invalid-target': '目标格无效，请检查任务配置。',
    mismatch: '复核不一致，请重置模拟场景。',
    unknown: '模拟结果未知，请重置场景。'
  };

  function render() {
    var cells = board.observe().cells;
    view.textContent = '';
    for (var row = 1; row <= 4; row += 1) {
      'ABCDE'.split('').forEach(function (column) {
        var id = column + row;
        var cell = document.createElement('div');
        var label = document.createElement('small');
        var piece = document.createElement('strong');
        cell.className = 'cell';
        cell.dataset.cell = id;
        label.textContent = id;
        piece.textContent = cells[id] || '';
        cell.appendChild(label);
        cell.appendChild(piece);
        view.appendChild(cell);
      });
    }
  }

  function reset(occupied) {
    if (busy) return;
    board.reset(occupied);
    render();
    status.textContent = occupied ? '目标格已放入占位棋。' : '场景已重置。';
  }

  async function move() {
    if (busy) return;
    busy = true;
    buttons.forEach(function (button) { button.disabled = true; });
    try {
      var result = await R4BoardTask.moveAndVerify(board, task);
      render();
      status.textContent = results[result];
    } finally {
      busy = false;
      buttons.forEach(function (button) { button.disabled = false; });
      buttons[selected].focus();
    }
  }

  function handleKey(key) {
    if (busy) return false;
    if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'ArrowRight' || key === 'ArrowDown') {
      var step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
      selected = (selected + step + buttons.length) % buttons.length;
      buttons[selected].focus();
      return true;
    }
    if (key === 'Enter') {
      buttons[selected].click();
      return true;
    }
    if (key === 'Back' && sdk) {
      sdk.navigation.showLauncher().catch(function () { status.textContent = '无法返回应用桌面。'; });
      return true;
    }
    return false;
  }

  buttons[0].onclick = function () { reset(false); };
  buttons[1].onclick = function () { reset(true); };
  buttons[2].onclick = move;
  buttons.forEach(function (button, index) {
    button.addEventListener('focus', function () { selected = index; });
  });
  document.getElementById('plan').textContent = task.piece + '：' + task.from + ' → ' + task.to;
  reset(false);
  buttons[0].focus();

  if (window.qt && window.qt.webChannelTransport) {
    AppLifecycle.connect({onKey: handleKey}).then(function (connection) { sdk = connection; })
      .catch(function () { status.textContent = '设备按键连接失败。'; });
  } else {
    document.addEventListener('keydown', function (event) {
      if (event.target.tagName !== 'BUTTON' || event.key !== 'Enter') {
        if (handleKey(event.key)) event.preventDefault();
      }
    });
  }
}());
