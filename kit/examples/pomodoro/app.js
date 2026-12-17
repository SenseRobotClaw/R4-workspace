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
  var resetButton = document.getElementById('reset');
  var languageButton = document.getElementById('language');
  var languageStatus = document.getElementById('language-status');
  var browserLanguageKey = 'r4.pomodoro.language';
  var deviceLanguageKey = 'language-preference';
  var deviceMode = window.qt || window.parent !== window;
  var localization = window.PomodoroLocalization;
  var browser = window.navigator;
  var languageChanged = false;
  var deviceStorage;
  var deviceSettingsReady = false;
  var pendingPreference = Promise.resolve();
  var savedLanguage;
  try {
    if (!deviceMode) savedLanguage = window.localStorage.getItem(browserLanguageKey);
  } catch {
    // The timer can run in a view with storage disabled.
  }
  var language = localization.initialLanguage(savedLanguage,
    [document.documentElement.dataset.r4Language || ''].concat(browser.languages || [browser.language || '']));
  var copy;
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
    var label = confirmation ? copy.confirmStop : copy.status[current];
    if (status.textContent !== label) status.textContent = label;
    var hint = confirmation ? copy.confirmStop : copy.hint[current] + ' · ' + copy.languageHint;
    if (!confirmation && document.activeElement === languageButton) hint = copy.languageFocused;
    if (keyHint.textContent !== hint) keyHint.textContent = hint;
    toggle.textContent = confirmation ? copy.stop : copy.action[current];
    languageButton.disabled = !!confirmation;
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

  function handleTimerKey(key) {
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

  function updateLanguage() {
    copy = localization.messages[language];
    document.documentElement.lang = language;
    document.title = copy.title;
    document.getElementById('title').textContent = copy.title;
    document.getElementById('intro').textContent = copy.intro;
    document.getElementById('clock-panel').setAttribute('aria-label', copy.clockPanel);
    document.getElementById('dial').setAttribute('aria-label', copy.dial);
    clock.setAttribute('aria-label', copy.remaining);
    presets.setAttribute('aria-label', copy.presets);
    resetButton.textContent = copy.reset;
    languageButton.lang = language === 'en' ? 'zh-CN' : 'en';
    languageButton.textContent = language === 'en' ? '简体中文' : 'English';
    languageStatus.textContent = copy.languageSaveFailed;
    buttons.forEach(function (button, index) {
      button.textContent = copy.minutes.replace('{value}', minutes[index]);
    });
    render();
  }

  function showSaveFailure(error) {
    languageStatus.hidden = false;
    console.warn('Could not save Pomodoro language: ' + (error.code || error.message || error));
  }

  function saveDeviceLanguage(selectedLanguage) {
    if (!deviceStorage) {
      showSaveFailure('App storage unavailable');
      return;
    }
    pendingPreference = pendingPreference.then(function () {
      return deviceStorage.invoke('storage.getRecord', {key: deviceLanguageKey}).then(function (record) {
        var value = record.value;
        if (record.found && (!value || value.version !== 1)) {
          throw new Error('Unsupported language record');
        }
        if (value && value.language === selectedLanguage) return;
        return deviceStorage.invoke('storage.putRecord', {
          key: deviceLanguageKey,
          expectedRevision: record.revision,
          value: {version: 1, language: selectedLanguage}
        }).then(function (saved) {
          if (saved.revision !== record.revision + 1) throw new Error('Unexpected language record revision');
        }).catch(function (error) {
          // A timeout may hide a successful write. Read back before reporting failure.
          return deviceStorage.invoke('storage.getRecord', {key: deviceLanguageKey}).then(function (current) {
            if (!current.found || !current.value || current.value.version !== 1 ||
                current.value.language !== selectedLanguage) throw error;
          });
        });
      });
    }).then(function () {
      if (language === selectedLanguage && !page.isDisposed()) languageStatus.hidden = true;
    }).catch(function (error) {
      if (language === selectedLanguage && !page.isDisposed()) showSaveFailure(error);
    });
  }

  function switchLanguage() {
    language = language === 'en' ? 'zh-CN' : 'en';
    languageChanged = true;
    languageStatus.hidden = true;
    if (deviceMode) {
      if (deviceSettingsReady) saveDeviceLanguage(language);
    } else {
      try {
        window.localStorage.setItem(browserLanguageKey, language);
      } catch (error) {
        showSaveFailure(error);
      }
    }
    updateLanguage();
  }

  function handleKey(key) {
    if (confirmation && Date.now() < confirmation) {
      handleTimerKey(key);
      return;
    }
    if (document.activeElement === languageButton) {
      if (['Enter', 'PlaceConfirm', ' '].indexOf(key) >= 0) switchLanguage();
      if (['ArrowDown', 'Back', 'Backspace', 'Escape'].indexOf(key) >= 0) toggle.focus();
      return;
    }
    if (key === 'ArrowUp' && !languageButton.disabled) {
      languageButton.focus();
      return;
    }
    handleTimerKey(key);
  }

  var buttons = minutes.map(function (value, index) {
    var button = document.createElement('button');
    button.type = 'button';
    page.listen(button, 'click', function () { select(index); });
    presets.appendChild(button);
    return button;
  });
  page.listen(toggle, 'click', function () { handleTimerKey('Enter'); });
  page.listen(resetButton, 'click', function () { reset(); render(); });
  page.listen(languageButton, 'click', switchLanguage);
  page.listen(document, 'focusin', render);
  page.listen(document, 'visibilitychange', render);
  page.listen(document, 'keydown', function (event) {
    if (event.repeat || event.defaultPrevented) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'Backspace'].indexOf(event.key) < 0) return;
    event.preventDefault();
    handleKey(event.key);
  });
  updateLanguage();
  toggle.focus();
  page.interval(render, 200);

  function hasAction(catalog, capability, action) {
    return catalog && Array.isArray(catalog.capabilities) && catalog.capabilities.some(function (item) {
      return item && item.name === capability && item.available === true &&
        Array.isArray(item.actions) && item.actions.indexOf(action) >= 0;
    });
  }

  function prepareDeviceSettings(sdk, catalog) {
    if (!hasAction(catalog, 'storage.recordRead', 'storage.getRecord') ||
        !hasAction(catalog, 'storage.recordWrite', 'storage.putRecord')) return Promise.resolve();
    deviceStorage = sdk;
    return deviceStorage.invoke('storage.getRecord', {key: deviceLanguageKey}).then(function (record) {
      if (!languageChanged && !page.isDisposed() && record.found && record.value && record.value.version === 1) {
        language = localization.initialLanguage(record.value.language, [language]);
        updateLanguage();
      }
    });
  }

  function prepareFinishTone(sdk) {
    playFinishTone = function () {
      // Keep the URI's App ID aligned with app.json when renaming the example.
      sdk.invoke('audio.play', {uri: 'app:///apps/pomodoro/audio/finish.wav', volume: 0.8})
        .catch(function (failure) { console.warn('Could not play Pomodoro finish tone', failure); });
    };
  }

  if (deviceMode) {
    AppLifecycle.connect({lifecycle: page, onKey: handleKey}).then(function (sdk) {
      return sdk.device.getCapabilities().then(function (catalog) {
        if (hasAction(catalog, 'audio.play', 'audio.play')) prepareFinishTone(sdk);
        return prepareDeviceSettings(sdk, catalog);
      });
    }).catch(function (failure) {
      console.warn('Could not load Pomodoro device preferences: ' + (failure.code || failure.message));
    }).then(function () {
      deviceSettingsReady = true;
      if (languageChanged && !page.isDisposed()) saveDeviceLanguage(language);
    });
  }
}());
