/**
 * 番茄钟实体键路由：把方向键、OK 和 Back 归纳成与 DOM 无关的业务动作。
 * 依赖：无。运行边界：纯函数，调用方负责执行动作与设置确认窗口计时器。
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.PomodoroControls = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var STOP_CONFIRM_MS = 3000;
    var BACKWARD = ['ArrowLeft', 'ArrowUp'];
    var FORWARD = ['ArrowRight', 'ArrowDown'];
    var CONFIRM = ['Enter', 'PlaceConfirm', ' '];
    var BACK = ['Back', 'Backspace', 'Escape'];

    function phaseOf(state) {
        return state && typeof state.phase === 'string' ? state.phase : 'idle';
    }

    /** 生成返回值并保留调用方尚未消费的确认窗口。 */
    function result(phase, confirmStopAt, effect) {
        return {phase: phase, confirmStopAt: confirmStopAt, effect: effect};
    }

    /**
     * 处理一次按键。
     * state 为 {phase, confirmStopAt}；confirmStopAt 是结束确认窗口的截止时间。
     * 返回新的 {phase, confirmStopAt, effect}；effect 由调用方执行。
     */
    function handleKey(state, key, now) {
        var phase = phaseOf(state);
        var confirmStopAt = state && typeof state.confirmStopAt === 'number' ?
            state.confirmStopAt : 0;
        if (confirmStopAt && now >= confirmStopAt) confirmStopAt = 0;

        if (confirmStopAt) return handleConfirmKey(phase, key, confirmStopAt);

        if (CONFIRM.indexOf(key) >= 0) return confirmActionForPhase(phase, confirmStopAt);
        if (BACK.indexOf(key) >= 0) {
            if (phase === 'running' || phase === 'paused') {
                return result(phase, now + STOP_CONFIRM_MS, 'arm-stop');
            }
            return result(phase, confirmStopAt, phase === 'finished' ? 'back-to-idle' : 'ignore');
        }
        if (BACKWARD.indexOf(key) >= 0) {
            return result(phase, confirmStopAt, phase === 'idle' ? 'step-back' : 'ignore');
        }
        if (FORWARD.indexOf(key) >= 0) {
            return result(phase, confirmStopAt, phase === 'idle' ? 'step-forward' : 'ignore');
        }
        return result(phase, confirmStopAt, 'ignore');
    }

    /** 确认窗口内的按键：OK 结束本轮，Back 撤销，其他键忽略。 */
    function handleConfirmKey(phase, key, confirmStopAt) {
        if (CONFIRM.indexOf(key) >= 0) return result(phase, 0, 'stop');
        if (BACK.indexOf(key) >= 0) return result(phase, 0, 'dismiss-stop');
        return result(phase, confirmStopAt, 'ignore');
    }

    /** 无确认窗口时 OK 的含义由阶段决定。 */
    function confirmActionForPhase(phase, confirmStopAt) {
        if (phase === 'running') return result(phase, confirmStopAt, 'pause');
        if (phase === 'paused') return result(phase, confirmStopAt, 'resume');
        if (phase === 'finished') return result(phase, confirmStopAt, 'restart');
        return result(phase, confirmStopAt, 'start');
    }

    return {
        STOP_CONFIRM_MS: STOP_CONFIRM_MS,
        handleKey: handleKey
    };
}));
