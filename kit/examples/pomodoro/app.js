(function () {
  'use strict';

  // Change this list to adjust the demo presets. Keep 25 minutes selected by default.
  var minutes = [1, 5, 25];
  var selected = 2;
  var duration = minutes[selected] * 60000;
  var timer = PomodoroTimer.create(duration, Date.now);
  var page = AppLifecycle.page();
  var confirmation = 0;
  var started = false;
  var previousPhase = 'idle';
  var playFinishTone;
  var clock = document.getElementById('clock');
  var toggle = document.getElementById('toggle');
  var status = document.getElementById('status');
  var keyHint = document.getElementById('key-hint');
  var presets = document.getElementById('presets');
  var ring = document.getElementById('progress-ring');
  var circumference = 2 * Math.PI * 176;
  ring.setAttribute('stroke-dasharray', circumference + ' ' + circumference);

  var marks = document.getElementById('clock-marks');
  for (var tick = 0; tick < 60; tick += 1) {
    var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('class', tick % 5 === 0 ? 'tick-major' : 'tick');
    line.setAttribute('x1', 200);
    line.setAttribute('x2', 200);
    line.setAttribute('y1', 44);
    line.setAttribute('y2', tick % 5 === 0 ? 61 : 52);
    line.setAttribute('transform', 'rotate(' + tick * 6 + ' 200 200)');
    marks.appendChild(line);
  }

  function phase(state) {
    if (state.running) return 'running';
    if (state.remaining === 0) return 'finished';
    return started ? 'paused' : 'idle';
  }

  function render() {
    var state = timer.read();
    var current = phase(state);
    var justFinished = current === 'finished' && previousPhase !== 'finished';
    previousPhase = current;
    var seconds = Math.ceil(state.remaining / 1000);
    var ratio = state.remaining / duration;
    if (confirmation && Date.now() >= confirmation) confirmation = 0;
    clock.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':'
      + String(seconds % 60).padStart(2, '0');
    ring.setAttribute('stroke-dashoffset', circumference * (1 - ratio));
    ring.style.visibility = seconds === 0 ? 'hidden' : 'visible';
    document.getElementById('clock-hand').setAttribute('transform', 'rotate(' + 360 * (1 - ratio) + ' 200 200)');
    document.getElementById('second-hand').setAttribute('transform', 'rotate(' + 6 * ((60 - seconds % 60) % 60) + ' 200 200)');
    var label = confirmation ? '确认结束？OK 结束 · Back 取消' : {
      idle: '准备开始', running: '计时中', paused: '已暂停', finished: '本段结束，休息一下'
    }[current];
    if (status.textContent !== label) status.textContent = label;
    var hint = confirmation ? 'OK 结束本轮 · Back 取消' : {
      idle: '← → 选时长 · OK 开始',
      running: 'OK 暂停 · Back 结束 · 时长已锁定',
      paused: 'OK 继续 · Back 结束 · 时长已锁定',
      finished: 'OK 再来一次 · Back 重置'
    }[current];
    if (keyHint.textContent !== hint) keyHint.textContent = hint;
    toggle.textContent = confirmation ? '结束本轮' : {
      idle: '开始', running: '暂停', paused: '继续', finished: '再来一次'
    }[current];
    buttons.forEach(function (button, index) {
      button.disabled = current === 'running' || current === 'paused' || !!confirmation;
      button.setAttribute('aria-pressed', String(index === selected));
    });
    if (justFinished && playFinishTone && !document.hidden && !page.isDisposed()) playFinishTone();
  }

  function reset() {
    confirmation = 0;
    started = false;
    timer.reset(duration);
  }

  function select(index) {
    selected = (index + minutes.length) % minutes.length;
    duration = minutes[selected] * 60000;
    reset();
    render();
  }

  function handleKey(key) {
    var result = PomodoroControls.handleKey({
      phase: phase(timer.read()), confirmStopAt: confirmation
    }, key, Date.now());
    confirmation = result.confirmStopAt;
    switch (result.effect) {
      case 'step-back': select(selected - 1); break;
      case 'step-forward': select(selected + 1); break;
      case 'pause': timer.pause(); break;
      case 'restart': reset(); started = true; timer.start(); break;
      case 'start':
      case 'resume': started = true; timer.start(); break;
      case 'stop':
      case 'back-to-idle': reset(); break;
      default: break;
    }
    render();
  }

  var buttons = minutes.map(function (value, index) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = value + ' 分钟';
    page.listen(button, 'click', function () { select(index); });
    presets.appendChild(button);
    return button;
  });
  page.listen(toggle, 'click', function () { handleKey('Enter'); });
  page.listen(document.getElementById('reset'), 'click', function () { reset(); render(); });
  page.listen(document, 'visibilitychange', render);
  page.listen(document, 'keydown', function (event) {
    if (event.repeat || event.defaultPrevented) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'Backspace'].indexOf(event.key) < 0) return;
    event.preventDefault();
    handleKey(event.key);
  });
  page.interval(render, 200);
  render();
  toggle.focus();

  function prepareFinishTone(sdk) {
    return sdk.device.getCapabilities().then(function (catalog) {
      if (!catalog || !Array.isArray(catalog.capabilities)) return;
      var available = catalog.capabilities.some(function (item) {
        return item && item.name === 'audio.play' && item.available === true &&
          Array.isArray(item.actions) && item.actions.indexOf('audio.play') >= 0;
      });
      if (!available) return;
      playFinishTone = function () {
        // Keep the URI's App ID aligned with app.json when renaming the example.
        // The visual alert is already shown. A failed submission is not retried.
        sdk.invoke('audio.play', {uri: 'app:///apps/pomodoro/audio/finish.wav', volume: 0.8})
          .catch(function (failure) { console.warn('到点提示音提交失败', failure); });
      };
    });
  }

  if (window.qt || window.parent !== window) {
    AppLifecycle.connect({lifecycle: page, onKey: handleKey}).then(function (sdk) {
      return prepareFinishTone(sdk).catch(function (failure) {
        console.warn('到点提示音不可用', failure);
      });
    }).catch(function (failure) {
      console.warn('设备按键连接失败', failure);
    });
  }
}());
