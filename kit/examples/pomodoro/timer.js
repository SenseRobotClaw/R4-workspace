(function (root) {
  'use strict';

  function createTimer(duration, now) {
    var remaining = duration;
    var deadline = null;

    function read() {
      if (deadline !== null) {
        remaining = Math.max(0, deadline - now());
        if (remaining === 0) deadline = null;
      }
      return {remaining: remaining, running: deadline !== null};
    }

    return {
      read: read,
      start: function () {
        var state = read();
        if (!state.running && state.remaining > 0) deadline = now() + remaining;
      },
      pause: function () {
        read();
        deadline = null;
      },
      reset: function (next) {
        remaining = next;
        deadline = null;
      }
    };
  }

  root.PomodoroTimer = {create: createTimer};
}(typeof window === 'undefined' ? globalThis : window));
