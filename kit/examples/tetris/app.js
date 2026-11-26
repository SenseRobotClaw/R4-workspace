(function () {
  'use strict';

  const dropMs = 800;
  const page = AppLifecycle.page();
  const game = new TetrisGame(10, 20);
  const board = document.getElementById('board');
  const context = board.getContext('2d');
  const status = document.getElementById('status');
  const toggle = document.getElementById('run');
  const restart = document.getElementById('reset');
  const colors = {I:'#55cddd', J:'#729ef2', L:'#f5a65f', O:'#f8d66e', S:'#72d69f', T:'#bb92ef', Z:'#f48491'};

  function cell(x, y, type) {
    if (!type || y < 0) return;
    context.fillStyle = colors[type];
    context.fillRect(x * 20 + 1, y * 20 + 1, 18, 18);
  }

  function render() {
    context.clearRect(0, 0, board.width, board.height);
    game.board.forEach((row, y) => row.forEach((type, x) => cell(x, y, type)));
    const piece = game.current;
    piece.matrix.forEach((row, y) => row.forEach((filled, x) => {
      if (filled) cell(piece.x + x, piece.y + y, piece.type);
    }));
    status.dataset.state = game.phase;
    document.getElementById('key-hint').textContent = {
      ready:'OK / Enter 开始 · ← → 移动 · ↑ 旋转 · ↓ 下落',
      running:'← → 移动 · ↑ 旋转 · ↓ 下落 · OK / Back 暂停',
      paused:'已暂停 · OK / Enter 继续 · 点击重开可开始新局',
      gameover:'本局结束 · OK / Enter 再来一局'
    }[game.phase];
    status.textContent = {ready:'准备开始', running:'进行中', paused:'已暂停', gameover:'本局结束'}[game.phase];
    toggle.textContent = {ready:'开始', running:'暂停', paused:'继续', gameover:'再来一局'}[game.phase];
    document.getElementById('lines').textContent = String(game.lines);
  }

  function key(name) {
    if (name === 'Enter') game.toggle();
    else if (name === 'Back' || name === 'Escape') game.pause();
    else {
      if (game.phase !== 'running') return false;
      switch (name) {
        case 'ArrowLeft': game.move(-1, 0); break;
        case 'ArrowRight': game.move(1, 0); break;
        case 'ArrowUp': game.rotate(); break;
        case 'ArrowDown': game.step(); break;
        case ' ': game.hardDrop(); break;
        default: return false;
      }
    }
    render();
    return true;
  }

  page.listen(toggle, 'click', () => key('Enter'));
  page.listen(restart, 'click', () => {game.reset(); render(); toggle.focus();});
  page.listen(document, 'keydown', event => {
    if (event.key === 'Enter' && event.target.tagName === 'BUTTON') return;
    if (event.key === ' ' && event.target === restart) return;
    if (key(event.key)) event.preventDefault();
  });
  page.onTransition((state, context) => {
    if (!context.foreground) {game.pause(); render();}
  });
  page.interval(() => {if (game.step()) render();}, dropMs);
  render();
  toggle.focus();
  if ((window.qt && window.qt.webChannelTransport) || window.parent !== window) {
    AppLifecycle.connect({lifecycle: page, onKey: key})
      .catch(() => {document.getElementById('input-status').textContent = '设备按键未连接';});
  }
}());
