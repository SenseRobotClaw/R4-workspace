(function (root) {
  'use strict';

  var messages = {
    en: {
      title: 'Pomodoro',
      intro: 'Choose a duration and start focusing.',
      clockPanel: 'Countdown dial',
      dial: 'Countdown and progress',
      remaining: 'Time remaining',
      presets: 'Available durations',
      minutes: '{value} min',
      reset: 'Reset',
      stop: 'End',
      confirmStop: 'End this session? OK to end · Back to cancel',
      languageHint: '↑ Language',
      languageSaveFailed: 'Language changed. Could not save it for next time.',
      languageFocused: 'OK to switch language · ↓ Back to timer',
      status: {idle: 'Ready to start', running: 'Timer running', paused: 'Paused', finished: 'Time for a break'},
      hint: {
        idle: '← → Duration · OK Start',
        running: 'OK Pause · Back End',
        paused: 'OK Resume · Back End',
        finished: 'OK Restart · Back Reset'
      },
      action: {idle: 'Start', running: 'Pause', paused: 'Resume', finished: 'Restart'}
    },
    'zh-CN': {
      title: '番茄钟',
      intro: '选好时长，专注这一段。',
      clockPanel: '倒计时表盘',
      dial: '倒计时与剩余进度',
      remaining: '剩余时间',
      presets: '可选时长',
      minutes: '{value} 分钟',
      reset: '重置',
      stop: '结束本轮',
      confirmStop: '确认结束？OK 结束 · Back 取消',
      languageHint: '↑ 语言',
      languageSaveFailed: '语言已切换，本次设置未能保存。',
      languageFocused: 'OK 切换语言 · ↓ 返回计时',
      status: {idle: '准备开始', running: '计时中', paused: '已暂停', finished: '本段结束，休息一下'},
      hint: {
        idle: '← → 选时长 · OK 开始',
        running: 'OK 暂停 · Back 结束 · 时长已锁定',
        paused: 'OK 继续 · Back 结束 · 时长已锁定',
        finished: 'OK 再来一次 · Back 重置'
      },
      action: {idle: '开始', running: '暂停', paused: '继续', finished: '再来一次'}
    }
  };

  function initialLanguage(saved, browserLanguages) {
    if (saved === 'en' || saved === 'zh-CN') return saved;
    for (var i = 0; i < browserLanguages.length; i += 1) {
      var primary = browserLanguages[i].toLowerCase().split('-')[0];
      if (primary === 'zh') return 'zh-CN';
      if (primary === 'en') return 'en';
    }
    return 'en';
  }

  var localization = {messages: messages, initialLanguage: initialLanguage};
  if (typeof module === 'object' && module.exports) module.exports = localization;
  else root.PomodoroLocalization = localization;
}(typeof globalThis !== 'undefined' ? globalThis : this));
