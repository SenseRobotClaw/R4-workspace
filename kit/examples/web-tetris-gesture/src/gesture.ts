/* 职责：采集固定 17 类识别结果，转换为游戏观测，按顺序启动及释放 Face 相机会话。 */
function gestureErrorField(error: unknown, field: 'code' | 'message'): unknown {
    return error && typeof error === 'object' ? (error as Record<string, unknown>)[field] : undefined;
}

const TetrisGestures = (function () {
    'use strict';

    const detectMethod = 'vision.recognizeGestures';
    const releaseMethod = 'vision.releaseGestureCamera';
    const classifier = '17';
    const sampleIntervalMs = 120;
    const gameLabels: Readonly<Partial<Record<string, string>>> = {
        rock: 'fist', paper: 'palm', stop: 'palm', four: 'palm', scissors: 'peace', thumb_up: 'like'
    };
    type GestureSource = {labels: Set<string>; reverseX: boolean};

    function isRecord(value: unknown): value is Record<string, unknown> {
        return value !== null && typeof value === 'object';
    }

    function supports(entry: unknown, name: string): entry is {version: string; options?: unknown} {
        return isRecord(entry) && entry.available === true && typeof entry.version === 'string'
            && /^1\.\d+$/.test(entry.version)
            && entry.permission === 'vision.observe' && Array.isArray(entry.actions)
            && entry.actions.includes(name);
    }

    // 校验 App 使用的能力选项。预览能力无需公告。
    function readSource(catalog: unknown): GestureSource {
        if (!isRecord(catalog) || !Array.isArray(catalog.capabilities)) throw new Error('设备能力目录无效');
        const entries: unknown[] = catalog.capabilities;
        const detect = entries.find(entry => isRecord(entry) && entry.name === detectMethod);
        const release = entries.find(entry => isRecord(entry) && entry.name === releaseMethod);
        if (!supports(detect, detectMethod) || Number(detect.version.split('.')[1]) < 5
                || !supports(release, releaseMethod) || !isRecord(detect.options)) {
            throw new Error('设备未提供兼容的 Face 手势识别');
        }
        const options = detect.options;
        if (!Array.isArray(options.cameras) || !options.cameras.includes('face-front')
                || !isRecord(options.coordinateFrames) || options.coordinateFrames['face-front'] !== 'camera-pixel'
                || !Array.isArray(options.classifiers) || !options.classifiers.includes(classifier)
                || options.maxHands !== 4 || options.releaseMethod !== releaseMethod) {
            throw new Error('设备未提供兼容的 Face 手势识别');
        }
        const labels = isRecord(options.gesturesByClassifier) && options.gesturesByClassifier[classifier];
        if (!Array.isArray(labels) || !labels.every(isLabel)
                || !['rock', 'paper', 'scissors', 'ok', 'other'].every(label => labels.includes(label))) {
            throw new Error('设备手势标签不兼容');
        }
        // PC 视觉服务公告 mock，输出未镜像的帧。R4 的 Local 和 Remote 输入沿玩家方向递增。
        return {labels: new Set(labels), reverseX: catalog.runtimeMode === 'mock'};
    }

    function isLabel(value: unknown): value is string {
        return typeof value === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(value);
    }

    function isDimension(value: unknown): value is number {
        return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 8192;
    }

    // 保留原图检测框供重叠计算。横坐标从玩家左侧向右侧递增。
    function readHand(hand: unknown, source: GestureSource, width: number, height: number): DetectedHand {
        if (!isRecord(hand)) throw new Error('手势识别结果无效');
        const {valid, gesture, handConfidence, palmBox} = hand;
        if (typeof valid !== 'boolean'
                || (valid ? typeof gesture !== 'string' || !source.labels.has(gesture) : gesture !== null)
                || typeof handConfidence !== 'number' || !Number.isFinite(handConfidence)
                || handConfidence < 0 || handConfidence > 1
                || !Array.isArray(palmBox) || palmBox.length !== 4 || !palmBox.every(Number.isFinite)) {
            throw new Error('手势识别结果无效');
        }
        const [left, top, right, bottom] = palmBox;
        const box: PalmBox = [Math.max(0, left), Math.max(0, top), Math.min(width, right), Math.min(height, bottom)];
        if (typeof gesture !== 'string' || gesture === 'other' || box[0] >= box[2] || box[1] >= box[3]) {
            return {label: null, score: 0, box: null, playerX: null};
        }
        const twiceWidth = 2 * width;
        const twiceCenter = box[0] + box[2];
        return {
            label: Object.prototype.hasOwnProperty.call(gameLabels, gesture) ? gameLabels[gesture] || gesture : gesture,
            score: handConfidence,
            box,
            playerX: (source.reverseX ? twiceWidth - twiceCenter : twiceCenter) / twiceWidth
        };
    }

    // 绘制数据与动作候选独立，关键点缺失时仍按原规则处理手势。
    function readHandSkeleton(hand: unknown) {
        if (!isRecord(hand) || hand.valid !== true || typeof hand.handConfidence !== 'number'
                || hand.handConfidence < 0.70 || !Array.isArray(hand.landmarks) || hand.landmarks.length !== 21) return [];
        return hand.landmarks.map((point: unknown): HandPoint | null => {
            if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)
                    || point.some(value => Math.abs(value) > 1000000)) return null;
            return [point[0], point[1]];
        });
    }

    // 校验设备回包后再构造游戏事件所需的观测字段。
    function readFrame(frame: unknown, source: GestureSource) {
        if (!isRecord(frame)) throw new Error('识别帧不符合 17 类手势契约');
        const {width, height, capturedAtMs, inferenceMs, hands} = frame;
        if (frame.camera !== 'face-front' || frame.classifier !== classifier
                || frame.coordinateFrame !== 'camera-pixel' || !isDimension(width) || !isDimension(height)
                || typeof capturedAtMs !== 'number' || !Number.isSafeInteger(capturedAtMs) || capturedAtMs < 0
                || typeof inferenceMs !== 'number' || !Number.isFinite(inferenceMs) || inferenceMs < 0
                || frame.previewAvailable !== false || frame.observationId !== undefined
                || !Array.isArray(hands) || hands.length > 4) {
            throw new Error('识别帧不符合 17 类手势契约');
        }
        // 同时排序检测框与骨架，确保 App 选中的手能找到对应关键点。
        const candidates = hands.map(hand => ({
            detection: readHand(hand, source, width, height),
            skeleton: readHandSkeleton(hand),
            raw: hand as {gesture: string | null; handConfidence: number}
        })).sort((first, second) => second.detection.score - first.detection.score);
        const detections = candidates.map(item => item.detection);
        const handSkeletons = candidates.map(item => item.skeleton);
        const sdkHands = candidates.map(({raw}) => ({label: raw.gesture, score: raw.handConfidence}));
        return {capturedAtMs, detections, handSkeletons, sdkHands, width, height, inferenceMs,
            playerXDirection: source.reverseX ? -1 as const : 1 as const};
    }

    function errorMessage(error: unknown): string {
        if (!isRecord(error)) return String(error || '未知错误');
        const {code, message} = error;
        return (code ? String(code) + ' · ' : '') + String(message || '设备请求失败');
    }

    // 相机会话各自有独立的采样节奏，始终只有一个 RPC 在途。
    function create(tasks: Pick<PageTasks, 'timeout' | 'clearTimeout'>, emit: (event: CameraEvent) => void,
        writeComparison = (message: string) => console.info(message)) {
        const comparison = TetrisGestureRules.createComparison(writeComparison);
        let generation = 0;
        let requested = false;
        let sdkWithLease: CameraSdk | null = null;
        let pending: Promise<unknown> | null = null;
        let draining: Promise<boolean> | null = null;
        let pollTimer: number | null = null;
        let frameId = 0;
        let captureSessionId = 0;
        let streamSession = '';
        let scanAgain: (() => Promise<boolean>) | null = null;
        let suspended = false;
        let observationEpoch = 0;
        let stream: TetrisFaceStream = null;
        let streamStartup: ReturnType<typeof waitForTetrisFaceResult> | null = null;

        async function stop(message?: string | null, retryRelease?: boolean) {
            const wasRequested = requested;
            requested = false;
            ++generation;
            tasks.clearTimeout(pollTimer);
            pollTimer = null;
            scanAgain = null;
            stream = null;
            streamStartup?.finish(false);
            streamStartup = null;
            suspended = false;
            if (draining) return draining;
            if (message && (wasRequested || !sdkWithLease || retryRelease)) {
                emit({type: 'CameraFault', message});
            }
            if (sdkWithLease && !wasRequested && !retryRelease) return false;

            // 探测请求会借用相机。即使检测失败，也要尝试确认释放。
            const inFlight = pending;
            draining = Promise.resolve().then(async function () {
                if (inFlight) await inFlight;
                if (!sdkWithLease) return true;
                try {
                    const result = await sdkWithLease.invoke(releaseMethod, {});
                    if (!isRecord(result) || result.released !== true) throw new Error('设备未确认释放');
                    sdkWithLease = null;
                    return true;
                } catch (error) {
                    emit({type: 'CameraFault', message: '相机释放待确认 · ' + errorMessage(error)});
                    return false;
                }
            }).finally(function () { draining = null; });
            return draining;
        }

        // 将拒绝转成值，确保停止流程能等待当前 RPC 结束。
        async function request<T>(action: () => Promise<T>): Promise<T> {
            const flight = action().then(
                value => ({value}), error => ({failed: true, error})
            );
            pending = flight;
            const result = await flight;
            if (pending === flight) pending = null;
            if ('failed' in result) throw result.error;
            return result.value;
        }

        async function scan(sdk: CameraSdk, source: GestureSource, current: number) {
            if (!requested || current !== generation || suspended) return false;
            sdkWithLease = sdk;
            const startedAt = performance.now();
            const epoch = observationEpoch;
            try {
                const activeStream = stream;
                const reply = await request(() => activeStream ? activeStream.request(sdk) : sdk.invoke(detectMethod, {
                    camera: 'face-front',
                    classifier,
                    includeInputPreview: false,
                    includeVisualization: false
                }));
                if (current !== generation) return false;
                const obsolete = suspended || epoch !== observationEpoch;
                const frame = activeStream ? activeStream.consume(reply, obsolete) : reply;
                if (!obsolete && (!activeStream || frame !== null)) {
                    const {sdkHands, ...observed} = readFrame(frame, source);
                    if (activeStream && streamSession !== activeStream.captureSessionId) {
                        if (streamSession) {
                            ++captureSessionId;
                            frameId = 0;
                        }
                        streamSession = activeStream.captureSessionId;
                    }
                    const event: GestureObserved = {
                        type: 'GestureObserved',
                        captureSessionId,
                        frameId: ++frameId,
                        ...observed,
                        rpcMs: Math.round(performance.now() - startedAt)
                    };
                    emit(event);
                    comparison.observe(event, sdkHands);
                    streamStartup?.finish(true);
                    streamStartup = null;
                }
            } catch (error) {
                if (current === generation) await stop('识别停止 · ' + errorMessage(error));
                return false;
            }
            if (current !== generation) return false;
            if (!suspended) {
                const delay = stream ? stream.nextDelay(startedAt)
                    : Math.max(0, sampleIntervalMs - (performance.now() - startedAt));
                pollTimer = tasks.timeout(() => {
                    pollTimer = null;
                    scanAgain?.();
                }, delay);
            }
            return true;
        }

        async function start(sdk: CameraSdk | null) {
            if (requested) return false;
            // 先排空上一个会话。停止或退出可以取消此次开始。
            const cleaned = draining || (sdkWithLease && stop(null, true));
            const current = ++generation;
            if (cleaned && !(await cleaned)) return false;
            if (current !== generation) return false;
            if (!sdk) {
                emit({type: 'CameraFault', message: '相机不可用'});
                return false;
            }

            requested = true;
            frameId = 0;
            ++captureSessionId;
            streamSession = '';
            emit({type: 'CameraProgress', message: '正在检查相机能力'});
            try {
                const catalog = await request(() => sdk.device.getCapabilities());
                if (current !== generation) return false;
                const source = readSource(catalog);
                emit({type: 'CameraProgress', message: '正在启动手势识别'});
                stream = createTetrisFaceStream(catalog, 'gesture');
                const startup = stream ? waitForTetrisFaceResult(tasks, () => {
                    void stop('识别停止 · 等待首个手势结果超时');
                }) : null;
                streamStartup = startup;
                scanAgain = () => scan(sdk, source, current);
                if (!startup) return await scanAgain();
                void scanAgain();
                return await startup.result;
            } catch (error) {
                if (current === generation) await stop('相机不可用 · ' + errorMessage(error));
                return false;
            }
        }

        function suspend() {
            if (!scanAgain || suspended) return;
            suspended = true;
            stream?.discard();
            ++observationEpoch;
            tasks.clearTimeout(pollTimer);
            pollTimer = null;
        }

        function resume() {
            if (!suspended) return;
            suspended = false;
            // 旧请求回包后会安排下一次采样，保持单请求在途。
            if (!pending) scanAgain?.();
        }

        return {start, stop, suspend, resume};
    }

    return {create};
}());
