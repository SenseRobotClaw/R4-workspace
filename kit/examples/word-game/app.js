(function () {
  'use strict';

  // Edit the answer, clue and available letters together for a different round.
  var puzzle = {answer: 'CAT', clue: '猫', letters: ['T', 'A', 'C']};
  var game = WordGame.create(puzzle.answer);
  var page = AppLifecycle.page();
  var letters = document.getElementById('letters');
  var guess = document.getElementById('guess');
  var status = document.getElementById('status');
  var submit = document.getElementById('submit');
  var reset = document.getElementById('reset');
  document.getElementById('clue').textContent = '提示：' + puzzle.clue;

  var letterButtons = puzzle.letters.map(function (letter) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = letter;
    page.listen(button, 'click', function () { game.add(letter); render(); });
    letters.appendChild(button);
    return button;
  });
  var buttons = letterButtons.concat([submit, reset]);

  function render() {
    var round = game.read();
    var full = round.guess.length === puzzle.answer.length;
    guess.textContent = round.guess.padEnd(puzzle.answer.length, '_');
    status.textContent = {
      playing: full ? '可以提交了' : '按顺序选择字母',
      correct: '拼对了！',
      incorrect: '这次没拼对，按「重来」再试'
    }[round.result];
    letterButtons.forEach(function (button) { button.disabled = full; });
    submit.disabled = !full || round.result !== 'playing';
    if (round.result !== 'playing') reset.focus();
    else if (full) submit.focus();
  }

  function restart() {
    game.reset();
    render();
    letterButtons[0].focus();
  }

  function onKey(key) {
    var available = buttons.filter(function (button) { return !button.disabled; });
    var index = available.indexOf(document.activeElement);
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      var step = key === 'ArrowLeft' ? -1 : 1;
      available[index < 0 ? 0 : (index + step + available.length) % available.length].focus();
    } else if (key === 'Enter' && index >= 0) {
      available[index].click();
    } else if (key === 'Back' || key === 'Escape') {
      restart();
    } else {
      return false;
    }
    return true;
  }

  page.listen(submit, 'click', function () { game.submit(); render(); });
  page.listen(reset, 'click', restart);
  page.listen(document, 'keydown', function (event) {
    if (event.key !== 'Enter' && onKey(event.key)) event.preventDefault();
  });
  restart();
  if ((window.qt && window.qt.webChannelTransport) || window.parent !== window) {
    AppLifecycle.connect({lifecycle: page, onKey: onKey}).catch(function (error) {
      console.warn('设备按键连接失败', error);
    });
  }
}());
