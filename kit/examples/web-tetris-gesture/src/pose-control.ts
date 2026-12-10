/* 沿用手势版的动作时效、键盘优先、独立冷却和落底锁。 */
function createTetrisPoseControl(ports: {
    render(message: string, label?: PoseAction): void;
    renderSkeleton?(frame: PoseObserved | null, remainingMs?: number): void;
    isShowing(message: string): boolean;
    apply(label: PoseAction, frame: PoseObserved, source?: PoseDropSource): boolean;
    trace?(frame: PoseObserved, arm: ReturnType<typeof TetrisArmActions.classify>,
        squat: ReturnType<ReturnType<typeof createTetrisSquat>['observe']>,
        candidate: PoseAction | null, confirmed: PoseAction | null, reason: string): void;
    hasTimer(type: PoseTimer): boolean;
    scheduleTimer(type: PoseTimer, delay: number): void;
    cancelTimer(type: PoseTimer): void;
}) {
    'use strict';
    const {render, isShowing, apply, trace, hasTimer, scheduleTimer, cancelTimer} = ports;
    const observationLifetimeMs = 800;
    const squatDetector = createTetrisSquat(observationLifetimeMs);
    const cooldownMs = 500;
    const keyboardPriorityMs = 500;
    const dropLockedText = '落底 · 请放下双臂';
    const dropCooldownText = '落底 · 去重中';
    let keyboardUntil = 0;
    let captureSessionId: string | null = null;
    let frameId = 0;
    let lastCapture = -1;
    let lastReleaseCapture: number | null = null;
    let dropLock: PoseDropSource | null = null;
    let expiresAt: number | null = null;
    let cooldownUntil: Partial<Record<PoseAction, number>> = Object.create(null);

    function clearObservation() {
        cancelTimer('PoseExpired');
        expiresAt = null;
    }

    function showWaiting(label?: PoseAction, message = '等待姿势 · OK 可落底') {
        const until = cooldownUntil.drop;
        if (dropLock === 'squat') render('落底已锁定 · 请站直', label);
        else if (dropLock) render(dropLockedText, label);
        else if (until !== undefined && performance.now() < until) render(dropCooldownText, label);
        else render(message);
    }

    // 浅蹲锁只接受站直。抱拳锁仍接受其他动作或连续空帧。
    function updateDropLock(label: PoseAction | null, empty: boolean, capturedAtMs: number,
        squat: ReturnType<ReturnType<typeof createTetrisSquat>['observe']>) {
        if (!dropLock) return false;
        if (squat.state === 'down') dropLock = 'squat';
        if (dropLock === 'squat') {
            if (!squat.standing || label === 'drop') return false;
            dropLock = null;
            lastReleaseCapture = null;
            return true;
        }
        const otherPose = label !== null && label !== 'drop';
        const confirmedEmpty = empty && lastReleaseCapture !== null &&
            capturedAtMs - lastReleaseCapture < observationLifetimeMs;
        if (otherPose || confirmedEmpty) {
            dropLock = null;
            lastReleaseCapture = null;
            return true;
        }
        lastReleaseCapture = empty ? capturedAtMs : null;
        return false;
    }

    // 标记重复或过期的观测。相机适配器负责丢弃旧请求代次的响应。
    function trackFrame(frame: PoseObserved) {
        if (frame.captureSessionId !== captureSessionId) {
            captureSessionId = frame.captureSessionId;
            frameId = 0;
            lastCapture = -1;
            clearFrame();
            squatDetector.reset();
        }
        if (frame.frameId <= frameId) return null;
        frameId = frame.frameId;
        return Date.now() - frame.capturedAtMs;
    }

    function observe(frame: PoseObserved, running: boolean) {
        const age = trackFrame(frame);
        if (age === null || !running || frame.capturedAtMs === lastCapture) return;
        if (age < 0 || age >= observationLifetimeMs || frame.capturedAtMs < lastCapture) {
            clearFrame();
            ports.renderSkeleton?.(null);
            render('等待新鲜姿势结果');
            return;
        }
        lastCapture = frame.capturedAtMs;
        ports.renderSkeleton?.(frame, observationLifetimeMs - age);

        const pose = TetrisArmActions.classify(frame.people, frame.width, frame.playerXDirection);
        const squat = squatDetector.observe(frame);
        const label = squat.state === 'down' ? 'drop' : pose.action;
        const source = squat.state === 'down' ? 'squat' : label === 'drop' ? 'clasp' : undefined;
        const empty = pose.empty && squat.state !== 'pending' && squat.state !== 'down';
        const rearmed = updateDropLock(label, empty, frame.capturedAtMs, squat);
        const now = performance.now();
        const showSquat = pose.empty || !pose.armsVisible || squat.state === 'pending';
        const reason = showSquat ? squat.reason : pose.reason;
        if (!label || now < keyboardUntil) {
            clearObservation();
            if (label && !rearmed) render('按键控制中');
            else showWaiting(undefined, reason || undefined);
            trace?.(frame, pose, squat, label, null, label ? '按键控制中' : reason);
            return;
        }

        expiresAt = now + observationLifetimeMs - age;
        if (!hasTimer('PoseExpired')) scheduleTimer('PoseExpired', observationLifetimeMs - age);
        if (label === 'drop' && dropLock) {
            showWaiting(label);
            trace?.(frame, pose, squat, label, null, dropLock === 'squat' ? '等待站直' : '等待收手');
            return;
        }
        const outcome = acceptIfCooled(label, frame, now, rearmed, source);
        trace?.(frame, pose, squat, label, outcome === 'applied' ? label : null,
            outcome === 'cooldown' ? '冷却中' : outcome === 'blocked' ? '棋盘未执行该动作' : '');
    }

    function acceptIfCooled(label: PoseAction, frame: PoseObserved, now: number, rearmed: boolean,
        source?: PoseDropSource) {
        const until = cooldownUntil[label];
        if (until !== undefined && now < until) {
            if (label === 'drop' || rearmed) showWaiting(label === 'drop' ? label : undefined);
            return 'cooldown';
        }
        if (source) dropLock = source;
        cooldownUntil[label] = now + cooldownMs;
        if (!hasTimer('PoseCooldownDue')) scheduleTimer('PoseCooldownDue', cooldownMs);
        return apply(label, frame, source) ? 'applied' : 'blocked';
    }

    function endCooldown() {
        const now = performance.now();
        let nextDeadline = Infinity;
        for (const label of Object.keys(cooldownUntil) as PoseAction[]) {
            const until = cooldownUntil[label];
            if (until === undefined || until <= now) delete cooldownUntil[label];
            else nextDeadline = Math.min(nextDeadline, until);
        }
        if (nextDeadline < Infinity) scheduleTimer('PoseCooldownDue', Math.ceil(nextDeadline - now));
        if (isShowing(dropCooldownText) && cooldownUntil.drop === undefined) showWaiting();
    }

    function expire() {
        if (expiresAt === null) return;
        const remaining = expiresAt - performance.now();
        if (remaining > 0) scheduleTimer('PoseExpired', Math.ceil(remaining));
        else {
            clearFrame();
            showWaiting();
        }
    }

    function clearFrame() {
        clearObservation();
        lastReleaseCapture = null;
        squatDetector.interrupt();
    }

    function begin() {
        keyboardUntil = 0;
        clearFrame();
        squatDetector.reset();
        showWaiting();
    }

    function prioritizeKeyboard(now: number) {
        keyboardUntil = now + keyboardPriorityMs;
        clearFrame();
    }

    // 暂停或重开时取消计时。尚未解除的落底锁继续有效。
    function stop() {
        cancelTimer('PoseCooldownDue');
        cooldownUntil = Object.create(null);
        clearObservation();
    }

    return {observe, begin, prioritizeKeyboard, clearFrame, stop, endCooldown, expire};
}
