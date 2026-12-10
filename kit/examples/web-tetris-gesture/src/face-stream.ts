/* 两种正式 Face 模式共用定频请求、原生结果游标和暂停屏障。 */
const tetrisFaceStreamMethod = 'vision.observeFaceStream';

// 采集回执到达后仍等待第一条识别结果，停止会话可取消等待。
function waitForTetrisFaceResult(tasks: Pick<PageTasks, 'timeout' | 'clearTimeout'>, onTimeout: () => void) {
    let finish = (_ready: boolean) => {};
    const result = new Promise<boolean>(resolve => {
        const timer = tasks.timeout(onTimeout, 8000);
        finish = ready => {
            tasks.clearTimeout(timer);
            resolve(ready);
        };
    });
    return {result, finish};
}

function createTetrisFaceStream(catalog: unknown, mode: InputMode) {
    const record = (value: unknown): value is Record<string, unknown> =>
        value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!record(catalog) || !Array.isArray(catalog.capabilities)) return null;
    const entry = catalog.capabilities.find(value => record(value) && value.available === true
        && value.permission === 'vision.observe' && typeof value.version === 'string' && /^1\.\d+$/.test(value.version)
        && Array.isArray(value.actions) && value.actions.includes(tetrisFaceStreamMethod));
    const options = entry?.options;
    if (!record(options) || !Array.isArray(options.modes) || !options.modes.includes(mode)
            || !Array.isArray(options.cameras) || !options.cameras.includes('face-front')
            || options.gestureClassifier !== '17' || options.periodUs !== 198000
            || options.releaseMethod !== 'vision.releaseGestureCamera') return null;

    let session = '';
    let submitted = 0;
    let delivered = 0;
    let ignoreThrough = 0;
    let reported = 0;
    let nextDue = 0;
    const periodMs = options.periodUs / 1000;
    return {
        get captureSessionId() { return session; },
        nextDelay(startedAt: number) {
            nextDue = (nextDue || startedAt) + periodMs;
            const now = performance.now();
            if (nextDue + periodMs <= now) nextDue += Math.floor((now - nextDue) / periodMs) * periodMs;
            return Math.max(0, Math.ceil(nextDue - now));
        },
        request(sdk: CameraSdk) {
            return sdk.invoke(tetrisFaceStreamMethod, {mode, afterFrameId: Math.max(delivered, ignoreThrough)});
        },
        // 游标和暂停屏障属于当前采集会话。会话变更后允许帧号从 1 重新开始。
        consume(value: unknown, obsolete: boolean): Record<string, unknown> | null {
            if (!record(value) || typeof value.captureSessionId !== 'string'
                    || !/^[a-f0-9]{32}$/.test(value.captureSessionId)
                    || typeof value.frameId !== 'number' || !Number.isSafeInteger(value.frameId)
                    || value.frameId <= 0 || value.periodUs !== options.periodUs) {
                throw new Error('Face 流采集回执无效');
            }
            if (session !== value.captureSessionId) {
                session = value.captureSessionId;
                submitted = delivered = ignoreThrough = 0;
                nextDue = 0;
            }
            if (value.frameId <= submitted) throw new Error('Face 流采集回执无效');
            submitted = value.frameId;
            if (obsolete) ignoreThrough = submitted;
            if (value.result === null) return null;
            const result = value.result;
            if (!record(result) || typeof result.frameId !== 'number' || !Number.isSafeInteger(result.frameId)
                    || result.frameId <= delivered || result.frameId > submitted || !record(result.observation)) {
                throw new Error('Face 流识别结果无效');
            }
            delivered = result.frameId;
            if (delivered <= ignoreThrough) return null;
            const observation = result.observation;
            const poseFrame = mode === 'pose' ? observation.frame : undefined;
            if (mode === 'pose' && (!record(poseFrame) || poseFrame.id !== delivered
                    || poseFrame.captureSessionId !== session)) {
                throw new Error('Face 流姿态帧与采集会话不一致');
            }
            if (reported < 40) {
                ++reported;
                console.info('TETRIS_FACE_STREAM_FRAME ' + JSON.stringify({
                    mode, session, frameId: delivered, submitted, receivedMs: performance.now(),
                    capturedAtMs: record(poseFrame) ? poseFrame.capturedAtMs : observation.capturedAtMs,
                    inferenceMs: observation.inferenceMs, replaced: value.replaced
                }));
            }
            return observation;
        },
        discard() {
            ignoreThrough = submitted;
            nextDue = 0;
        }
    };
}

type TetrisFaceStream = ReturnType<typeof createTetrisFaceStream>;
