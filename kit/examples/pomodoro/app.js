(function () {
  'use strict';

  var duration = 25 * 60 * 1000;
  var timer = PomodoroTimer.create(duration, Date.now);
  var clock = document.getElementById('clock');
  var toggle = document.getElementById('toggle');
  var status = document.getElementById('status');
  var focus = document.getElementById('focus');
  var rest = document.getElementById('break');
  var page = R4AppShell.page();
  var previousSeconds = null;

  function render() {
    var state = timer.read();
    var seconds = Math.ceil(state.remaining / 1000);
    if (seconds !== previousSeconds) {
      clock.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':'
        + String(seconds % 60).padStart(2, '0');
      if (seconds === 0) R4AppShell.setStatus(status, '本段计时结束');
      previousSeconds = seconds;
    }
    toggle.textContent = state.running ? '暂停' : state.remaining === duration ? '开始' : '继续';
    toggle.disabled = seconds === 0;
  }

  function reset() {
    timer.reset(duration);
    R4AppShell.setStatus(status, '');
    render();
  }

  function select(button, minutes) {
    duration = minutes * 60 * 1000;
    focus.setAttribute('aria-pressed', String(button === focus));
    rest.setAttribute('aria-pressed', String(button === rest));
    reset();
  }

  page.listen(toggle, 'click', function () {
    if (timer.read().running) timer.pause();
    else timer.start();
    render();
  });
  page.listen(focus, 'click', function () { select(focus, 25); });
  page.listen(rest, 'click', function () { select(rest, 5); });
  page.listen(document.getElementById('reset'), 'click', reset);
  page.listen(document, 'visibilitychange', render);
  page.interval(render, 200);
  render();
}());
