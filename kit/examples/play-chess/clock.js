/* 双方棋钟；依赖可注入的单调时钟，只计算时间差，不依赖界面刷新频率。 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessClock = api;
}(typeof window !== 'undefined' ? window : global, function () {
  'use strict';
  function Clock(now) {
    this.now = now || function () { return performance.now(); };
    this.elapsed = {human: 0, robot: 0};
    this.side = '';
    this.started = 0;
    this.reasons = {};
  }
  Clock.prototype.settle = function () {
    var current = this.now();
    if (this.side && !Object.keys(this.reasons).length) {
      this.elapsed[this.side] += Math.max(0, current - this.started);
    }
    this.started = current;
  };
  Clock.prototype.switchTo = function (side) {
    this.settle();
    this.side = side;
  };
  Clock.prototype.pause = function (reason) {
    this.settle();
    this.reasons[reason] = true;
  };
  Clock.prototype.resume = function (reason) {
    this.settle();
    delete this.reasons[reason];
  };
  Clock.prototype.snapshot = function () {
    this.settle();
    return {human: this.elapsed.human, robot: this.elapsed.robot};
  };
  return Clock;
}));
