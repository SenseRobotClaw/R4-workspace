/* 由相机原图中线判定单人的头肩位置。游戏动作和落底锁由调用方管理。 */
function createTetrisSquat(maxFrameGapMs: number) {
    type State = 'standing' | 'pending' | 'down' | 'unknown';
    let lastAt = -1;
    let previous: State = 'unknown';
    let armed = false;

    function interrupt() {
        lastAt = -1;
        previous = 'unknown';
    }

    function reset() {
        armed = false;
        interrupt();
    }

    // 用采集时钟确认连续帧。返回各点相对原图高度的位置，供本地日志使用。
    function observe(frame: PoseObserved) {
        const at = frame.capturedMonotonicMs;
        if (at <= lastAt || at - lastAt >= maxFrameGapMs) interrupt();
        const people = TetrisArmActions.eligiblePeople(frame.people);
        const [nose, , , , , left, right] = people.length === 1 ? people[0].keypoints : [];
        const visible = TetrisArmActions.visible;
        if (!nose || !left || !right || !visible(nose) || !visible(left) || !visible(right)) {
            interrupt();
            return {state: 'unknown' as State, standing: false,
                reason: '浅蹲需单人正对相机，鼻尖与双肩入镜'};
        }
        lastAt = at;
        const head = nose[1] / frame.height;
        const leftShoulder = left[1] / frame.height;
        const rightShoulder = right[1] / frame.height;
        const shoulderWidth = Math.hypot(left[0] - right[0], left[1] - right[1]);
        const shoulderY = (left[1] + right[1]) / 2;
        let state: State = 'unknown';
        let reason = '浅蹲时让鼻尖和双肩都低于画面中线';
        if (shoulderWidth < 0.05 * frame.width || shoulderY - nose[1] < 0.20 * shoulderWidth) {
            reason = '请正对相机，保持抬头';
        } else if (head <= 0.47) {
            state = 'standing';
            if (previous === 'standing') armed = true;
            reason = armed ? '站姿已就绪 · 可以浅蹲' : '请站直片刻';
        } else if (!armed) {
            reason = '先站直，让鼻尖高于画面中线';
        } else if (Math.min(head, leftShoulder, rightShoulder) > 0.50) {
            state = previous === 'pending' || previous === 'down' ? 'down' : 'pending';
            reason = state === 'pending' ? '浅蹲候选 · 再保持片刻' : '浅蹲姿态已确认';
        }
        const standing = state === 'standing' && previous === 'standing';
        previous = state;
        return {state, standing, reason, head, leftShoulder, rightShoulder};
    }

    return {observe, interrupt, reset};
}
