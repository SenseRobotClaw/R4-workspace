/* Offline UI text and an App-scoped language preference. The App owns key routing. */
(function (root) {
  'use strict';

  var html = document.documentElement;
  var key = 'language-preference';
  var browserKey = 'r4.language.' + location.pathname;
  var device = Boolean(root.qt) || root.parent !== root;
  var language = html.dataset.r4Language === 'en' ? 'en' : 'zh-CN';
  var changed = false;
  var sdk;
  var ready = false;
  var queue = Promise.resolve();
  var bindings = new Map();
  var titleAndLabels;
  var button;
  var warning;
  var onChange;

  if (!device) {
    try {
      var saved = root.localStorage.getItem(browserKey);
      if (saved === 'en' || saved === 'zh-CN') language = saved;
    } catch (error) { /* The current session still has a usable language. */ }
  }

  function text(zh, en) { return language === 'en' ? en : zh; }

  function set(element, zh, en) {
    if (element) {
      bindings.set(element, [zh, en]);
      element.textContent = text(zh, en);
    }
  }

  function render() {
    html.lang = language;
    titleAndLabels.forEach(function (entry) {
      var value = text(entry.zh, entry.en);
      if (entry.attribute) entry.element.setAttribute(entry.attribute, value);
      else entry.element.textContent = value;
    });
    bindings.forEach(function (pair, element) {
      if (element.isConnected) element.textContent = text(pair[0], pair[1]);
      else bindings.delete(element);
    });
    if (button) {
      button.lang = text('en', 'zh-CN');
      var label = button.querySelector('[data-r4-language-label]') || button;
      label.textContent = text('English', '简体中文');
    }
    if (warning) warning.textContent = text('语言已切换，本次设置未能保存。', 'Language changed. Could not save it for next time.');
    if (onChange) onChange();
  }

  function getRecord() { return sdk.invoke('storage.getRecord', {key: key}); }

  function save(selected) {
    if (!sdk) {
      if (warning) warning.hidden = false;
      return;
    }
    queue = queue.then(function () {
      return getRecord().then(function (record) {
        if (record.found && (!record.value || record.value.version !== 1)) {
          throw new Error('Unsupported language record');
        }
        if (record.value && record.value.language === selected) return;
        return sdk.invoke('storage.putRecord', {
          key: key, expectedRevision: record.revision, value: {version: 1, language: selected}
        }).then(function (result) {
          if (result.revision !== record.revision + 1) throw new Error('Unexpected language record revision');
        }).catch(function (error) {
          return getRecord().then(function (current) {
            if (!current.found || !current.value || current.value.version !== 1 ||
                current.value.language !== selected) throw error;
          });
        });
      });
    }).then(function () {
      if (warning && language === selected) warning.hidden = true;
    }).catch(function (error) {
      if (warning && language === selected) warning.hidden = false;
      console.warn('Could not save App language: ' + (error.code || error.message));
    });
  }

  function switchLanguage() {
    language = text('en', 'zh-CN');
    changed = true;
    if (warning) warning.hidden = true;
    if (device) {
      if (ready) save(language);
    } else {
      try { root.localStorage.setItem(browserKey, language); }
      catch (error) { if (warning) warning.hidden = false; }
    }
    render();
  }

  function mount(options) {
    var attributes = {'data-r4-en': null, 'data-r4-en-label': 'aria-label', 'data-r4-en-alt': 'alt'};
    titleAndLabels = [];
    Object.keys(attributes).forEach(function (marker) {
      var attribute = attributes[marker];
      Array.prototype.forEach.call(document.querySelectorAll('[' + marker + ']'), function (element) {
        titleAndLabels.push({element: element, attribute: attribute,
          en: element.getAttribute(marker), zh: attribute ? element.getAttribute(attribute) : element.textContent});
      });
    });
    button = document.getElementById('language');
    warning = document.getElementById('language-status');
    onChange = options && options.onChange;
    if (button) button.addEventListener('click', switchLanguage);
    render();
  }

  function bindDevice(connection, catalog) {
    if (!device) return Promise.resolve();
    var info = catalog ? Promise.resolve(catalog) : connection.device.getCapabilities();
    return info.then(function (capabilities) {
      var entries = capabilities && capabilities.capabilities;
      var allows = function (method) {
        return Array.isArray(entries) && entries.some(function (item) {
          return item.available === true && Array.isArray(item.actions) && item.actions.indexOf(method) >= 0;
        });
      };
      if (!allows('storage.getRecord') || !allows('storage.putRecord')) return;
      sdk = connection;
      return getRecord().then(function (record) {
        var value = record.found && record.value;
        if (!changed && value && value.version === 1 &&
            (value.language === 'en' || value.language === 'zh-CN')) {
          language = value.language;
          render();
        }
      });
    }).catch(function (error) {
      console.warn('Could not load App language: ' + (error.code || error.message));
    }).then(function () {
      ready = true;
      if (changed) save(language);
    });
  }

  // Optional two-control navigation, called only when the App can spare Up/Down.
  function handleKey(name, primary) {
    if (!button || button.disabled) return false;
    if (document.activeElement === button) {
      if (name === 'Enter') button.click();
      else if (name === 'ArrowDown' || name === 'Back') {
        if (primary && !primary.disabled) primary.focus();
      } else return false;
      return true;
    }
    if (name === 'ArrowUp') {
      button.focus();
      return true;
    }
    return false;
  }

  root.R4I18n = {mount: mount, text: text, set: set, bindDevice: bindDevice, handleKey: handleKey, switchLanguage: switchLanguage};
}(window));
