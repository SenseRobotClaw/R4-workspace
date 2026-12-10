/* 职责：根据识别帧选择手势动作，管理观测时效、按键优先、动作去重及 OK 锁。 */

/** 通过回调显示反馈、执行动作和登记到时事件。 */
function createTetrisGestureControl(ports: GestureControlPorts) {
    'use strict';

    var {render, isShowing, apply, hasTimer, scheduleTimer, cancelTimer} = ports;
    var keyboardUntil = 0;
    var observationLifetimeMs = 800;
    var movementCooldownMs = 400;
    var okCooldownMs = 500;
    var keyboardPriorityMs = 500;
    var minGestureScore = 0.70;
    var captureSessionId = -1;
    var frameId = 0;
    var lastCapture = -1;
    var lastOkDiagnosticAt: Record<string, number | undefined> = Object.create(null);
    var lastReleaseCapture: number | null = null;
    var dropLocked = false;
    var okLockedText = 'OK · 请先收手';
    var okCooldownText = 'OK · 去重中';
    var expiresAt: number | null = null;
    var gestureCooldownUntil: Partial<Record<GestureAction, number>> = Object.create(null);
    var lastLeftAttemptAt: number | null = null;

    // 仅在 PC 排查时启用。无手的帧也要记录，避免把未检测到误判为去重。
    function traceFrame(event: GestureObserved, reason: string, candidate?: GestureAction | null) {
        if (!ports.traceLeft) return;
        const now = performance.now();
        console.info('TETRIS_GESTURE_LEFT_TRACE ' + JSON.stringify({
            captureSessionId: event.captureSessionId, frame: event.frameId, reason, candidate,
            capturedAtMs: event.capturedAtMs, ageMs: Date.now() - event.capturedAtMs,
            leftSinceAttemptMs: lastLeftAttemptAt === null ? null : Math.round(now - lastLeftAttemptAt),
            leftCooldownMs: Math.max(0, Math.ceil((gestureCooldownUntil.left ?? now) - now)),
            hands: event.detections.map(({label, score, playerX}) => ({
                label, score: Math.round(score * 1000) / 1000,
                x: playerX === null ? null : Math.round(playerX * 1000) / 1000
            }))
        }));
    }

    function controlPose(detection: ClassifiedHand | null): GestureAction | null {
        if (!detection) return null;
        if (detection.label === 'peace' || detection.label === 'ok') return detection.label;
        if (detection.label !== 'palm') return null;
        if (detection.playerX < 0.45) return 'left';
        if (detection.playerX > 0.55) return 'right';
        return null;
    }

    function reportOkObservation(event: GestureObserved, reason: string, age: number) {
        var now = performance.now();
        var lastReported = lastOkDiagnosticAt[reason];
        if (lastReported !== undefined && now - lastReported < 1000) return;
        var detections = event.detections;
        var ok = detections.find(function (item) { return item.label === 'ok'; });
        if (!ok) return;
        lastOkDiagnosticAt[reason] = now;
        logOkIssue({
            reason: reason, captureSessionId: event.captureSessionId, frame: event.frameId,
            ageMs: age, score: ok.score, count: detections.length,
            detections: detections.length > 1 ? detections : undefined
        });
    }

    function updateDropLock(detection: ClassifiedHand | null, event: GestureObserved) {
        if (!dropLocked) return false;
        // 较大的另一只手可以控制方向，但仍有效的 OK 手必须保留落底锁。
        if (event.detections.some(hand => hand.label === 'ok' && hand.score >= minGestureScore)) {
            lastReleaseCapture = null;
            return false;
        }
        var releasedBy = detection && detection.label !== 'ok' ? detection.label : null;
        var empty = event.detections.length === 0;
        var confirmedEmpty = empty && lastReleaseCapture !== null &&
            event.capturedAtMs - lastReleaseCapture < observationLifetimeMs;
        if (releasedBy !== null || confirmedEmpty) {
            dropLocked = false;
            lastReleaseCapture = null;
            logOkIssue({
                reason: 'rearmed', source: releasedBy === null ? 'empty' : releasedBy,
                captureSessionId: event.captureSessionId, frame: event.frameId
            });
            return true;
        }
        lastReleaseCapture = empty ? event.capturedAtMs : null;
        return false;
    }

    function clearObservation() {
        cancelTimer('GestureExpired');
        expiresAt = null;
    }

    function showWaitingGesture(label?: GestureAction, message = '等待手势 · OK 可落底') {
        var until = gestureCooldownUntil.ok;
        if (dropLocked) render(okLockedText, label);
        else if (until !== undefined && performance.now() < until) render(okCooldownText, label);
        else render(message);
    }

    // 更新会话和帧序号。仅记录每个会话的前 36 帧。
    function trackFrame(event: GestureObserved): number | null {
        if (event.captureSessionId < captureSessionId) return null;
        if (event.captureSessionId !== captureSessionId) {
            captureSessionId = event.captureSessionId;
            frameId = 0;
            lastCapture = -1;
            lastReleaseCapture = null;
            lastOkDiagnosticAt = Object.create(null);
            clearObservation();
        }
        if (event.frameId <= frameId) return null;
        frameId = event.frameId;

        var age = Date.now() - event.capturedAtMs;
        var detections = event.detections;
        var candidate = detections[0];
        if (frameId <= 36) {
            logFrameTiming({
                frame: frameId, width: event.width, height: event.height,
                capturedAtMs: event.capturedAtMs, inferenceMs: event.inferenceMs,
                rpcMs: event.rpcMs, captureToReplyMs: age, count: detections.length,
                topLabel: candidate && candidate.label, topScore: candidate && candidate.score
            });
        }
        return age;
    }

    // 每个新鲜帧独立选最大合格手框。等面积时沿用分数排序。
    function selectCandidate(detections: DetectedHand[]) {
        let selected: ClassifiedHand | null = null;
        let largestArea = 0;
        for (const hand of detections) {
            if (hand.label === null || hand.score < minGestureScore) continue;
            const [left, top, right, bottom] = hand.box;
            const area = (right - left) * (bottom - top);
            if (area > largestArea || (area === largestArea && selected && hand.score > selected.score)) {
                selected = hand;
                largestArea = area;
            }
        }
        return selected;
    }

    // 按帧龄、按键优先和动作锁决定本帧是否能执行。
    function observe(event: GestureObserved, running: boolean) {
        var age = trackFrame(event);
        if (age === null || !running || event.capturedAtMs === lastCapture) {
            traceFrame(event, !running ? 'game-inactive' : age === null ? 'frame-order' : 'duplicate-capture');
            return;
        }
        var stale = age < 0 || age >= observationLifetimeMs || event.capturedAtMs < lastCapture;
        const detection = stale ? null : selectCandidate(event.detections);
        if (event.detections.length && (stale || !detection)) {
            reportOkObservation(event, stale ? 'stale' : 'low-score', age);
        }
        if (stale) {
            traceFrame(event, 'stale-frame');
            clearObservation();
            lastReleaseCapture = null;
            ports.renderSkeleton?.(null);
            render('等待新鲜手势结果');
            return;
        }
        lastCapture = event.capturedAtMs;
        const skeleton = detection && event.handSkeletons[event.detections.indexOf(detection)];
        ports.renderSkeleton?.(skeleton?.length ? {...event, handSkeletons: [skeleton]} : null,
            observationLifetimeMs - age);
        // 低分候选不参与动作选择，但有低分候选的帧仍不算空帧。
        var rearmed = updateDropLock(detection, event);
        var label = controlPose(detection);
        var now = performance.now();
        if (!label || now < keyboardUntil) {
            const reason = label ? 'keyboard-priority' : !event.detections.length ? 'no-hand'
                : !detection ? 'no-qualified-hand'
                : detection.label === 'palm' ? 'center-band' : 'unbound-label';
            traceFrame(event, reason, label);
            clearObservation();
            if (label && !rearmed) render('按键控制中');
            else {
                const palmAtCenter = !label && detection?.label === 'palm';
                showWaitingGesture(undefined, palmAtCenter ? '张掌在中线 · 向你的左侧或右侧移动' : undefined);
            }
            return;
        }

        var input = {
            label: label, capturedAtMs: event.capturedAtMs, captureSessionId: event.captureSessionId,
            frame: event.frameId, mergedOkPair: false
        };
        expiresAt = now + observationLifetimeMs - age;
        if (!hasTimer('GestureExpired')) scheduleTimer('GestureExpired', observationLifetimeMs - age);
        if (label === 'ok' && dropLocked) {
            traceFrame(event, 'drop-lock', label);
            if (!isShowing(okLockedText)) reportOkObservation(event, 'locked', age);
            showWaitingGesture(label);
            return;
        }
        acceptIfCooled(input, now, rearmed, event);
    }

    function acceptIfCooled(input: GestureInput, now: number, rearmed: boolean, event: GestureObserved) {
        var label = input.label;
        const until = gestureCooldownUntil[label];
        if (until !== undefined && now < until) {
            traceFrame(event, 'cooldown', label);
            // 只记录切回仍在去重期的动作，避免持续手势刷屏。
            if (Object.values(gestureCooldownUntil).some(function (deadline) {
                return deadline !== undefined && deadline > until;
            })) {
                console.info('TETRIS_GESTURE_COOLDOWN ' + JSON.stringify({
                    label: label, captureSessionId: input.captureSessionId,
                    frame: input.frame, remainingMs: Math.ceil(until - now)
                }));
            }
            if (label === 'ok' || rearmed) showWaitingGesture(label === 'ok' ? label : undefined);
            return;
        }
        traceFrame(event, 'dispatch', label);
        if (ports.traceLeft && label === 'left') lastLeftAttemptAt = now;
        if (label === 'ok') dropLocked = true;
        const cooldownMs = label === 'ok' ? okCooldownMs : movementCooldownMs;
        gestureCooldownUntil[label] = now + cooldownMs;
        if (!hasTimer('GestureCooldownDue')) {
            scheduleTimer('GestureCooldownDue', cooldownMs);
        }
        apply(input);
    }

    function endGestureCooldown() {
        var now = performance.now();
        var nextDeadline = Infinity;
        (Object.keys(gestureCooldownUntil) as GestureAction[]).forEach(function (label) {
            var until = gestureCooldownUntil[label];
            if (until === undefined || until <= now) delete gestureCooldownUntil[label];
            else nextDeadline = Math.min(nextDeadline, until);
        });
        if (nextDeadline < Infinity) scheduleTimer('GestureCooldownDue', Math.ceil(nextDeadline - now));
        if (isShowing(okCooldownText) && gestureCooldownUntil.ok === undefined) showWaitingGesture();
    }

    function expireGesture() {
        if (expiresAt === null) return;
        var remaining = expiresAt - performance.now();
        if (remaining > 0) scheduleTimer('GestureExpired', Math.ceil(remaining));
        else {
            clearObservation();
            lastReleaseCapture = null;
            showWaitingGesture();
        }
    }

    function logFrameTiming(sample: object) {
        console.info('TETRIS_GESTURE_FRAME ' + JSON.stringify(sample));
    }

    function logOkIssue(details: object) {
        console.info('TETRIS_GESTURE_OK ' + JSON.stringify(details));
    }

    function clearFrame() {
        clearObservation();
        lastReleaseCapture = null;
    }

    function begin() {
        keyboardUntil = 0;
        clearFrame();
        showWaitingGesture();
    }

    function prioritizeKeyboard(now: number) {
        keyboardUntil = now + keyboardPriorityMs;
        clearFrame();
    }

    // 暂停和重开取消计时，保留尚未解除的 OK 锁。
    function stop() {
        cancelTimer('GestureCooldownDue');
        gestureCooldownUntil = Object.create(null);
        lastLeftAttemptAt = null;
        clearObservation();
    }

    return {observe, begin, prioritizeKeyboard, clearFrame, stop, endGestureCooldown, expireGesture};
}
