export default [{
  files: [
    'kit/framework/app-shell.js',
    'kit/framework/motion.js',
    'kit/examples/speech-sample/capability-probe.js',
    'kit/examples/pomodoro/*.js',
  ],
  languageOptions: {
    sourceType: 'script',
    globals: {
      window: 'readonly', document: 'readonly', module: 'readonly',
      R4AppShell: 'readonly', PomodoroTimer: 'readonly',
      AppLifecycle: 'readonly', PomodoroControls: 'readonly', console: 'readonly',
    },
  },
  rules: {'no-undef': 'error', 'no-unused-vars': 'error'},
}];
