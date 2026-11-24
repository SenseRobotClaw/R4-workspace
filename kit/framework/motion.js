/* App-owned motion sequencing. Runtime remains the authority for physical safety. */
(function (root) {
  'use strict';

  function failure(code, message, step, cause) {
    var error = new Error(message);
    error.code = code;
    error.step = step;
    error.cause = cause;
    return error;
  }

  function capability(info, method) {
    var capabilities = info && info.capabilities;
    if (!Array.isArray(capabilities)) return undefined;
    return capabilities.find(function (item) {
      return item && item.available === true && Array.isArray(item.actions)
        && item.actions.indexOf(method) !== -1;
    });
  }

  function create(sdk, policy) {
    if (!policy || typeof policy.canStart !== 'function' || typeof policy.validateMove !== 'function') {
      throw new TypeError('Motion requires a policy for current device and workspace');
    }
    var running = false;
    var unknown = false;

    async function sequence(steps, signal) {
      if (running || unknown) throw failure('BUSY', '已有动作或未确认的动作结果');
      if (!Array.isArray(steps) || steps.length === 0) throw new TypeError('Expected motion steps');
      var plan = steps.map(function (step) {
        if (!step || (step.method !== 'arm.home' && step.method !== 'arm.moveTo')) {
          throw new TypeError('Unsupported motion method');
        }
        var params = JSON.parse(JSON.stringify(step.params === undefined ? {} : step.params));
        if (!params || typeof params !== 'object' || Array.isArray(params)) {
          throw new TypeError('Expected a motion parameter object');
        }
        if (step.method === 'arm.home' && Object.keys(params).length) {
          throw new TypeError('The home helper accepts no motion parameters');
        }
        return {method: step.method, params: params};
      });
      running = true;
      try {
        var receipts = [];
        for (var index = 0; index < plan.length; index++) {
          var step = plan[index];
          if (signal && signal.aborted) throw failure('CANCELLED', '已停止发送后续动作', index);
          var info = await sdk.device.getCapabilities();
          var announced = capability(info, step.method);
          if (!announced || !capability(info, 'arm.getStatus')) {
            throw failure('NOT_SUPPORTED', '当前设备未公告本步动作和状态查询', index);
          }
          var status = await sdk.arm.getStatus();
          if (policy.canStart(status) !== true ||
              (step.method === 'arm.moveTo' && policy.validateMove(step.params, status, announced) !== true)) {
            throw failure('INVALID_ARGUMENT', '设备状态或动作参数未通过本步守卫', index);
          }
          if (signal && signal.aborted) throw failure('CANCELLED', '已停止发送后续动作', index);
          try {
            var receipt = await sdk.invoke(step.method, step.params);
            if (!receipt || receipt.completed !== true) throw new Error('缺少动作完成回执');
            receipts.push(receipt);
          } catch (error) {
            unknown = true;
            throw failure('OUTCOME_UNKNOWN', '动作结果未知，须按设备恢复流程核对', index, error);
          }
        }
        return receipts;
      } finally {
        running = false;
      }
    }

    return {
      sequence: sequence,
      play: sequence,
      home: function (signal) { return sequence([{method: 'arm.home'}], signal); },
      safeReturn: function (steps, signal) { return sequence(steps, signal); }
    };
  }

  var motion = {create: create};
  if (typeof module === 'object' && module.exports) module.exports = motion;
  else root.R4Motion = motion;
}(typeof window === 'undefined' ? globalThis : window));
