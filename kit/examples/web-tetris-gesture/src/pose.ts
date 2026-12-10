/* 职责：采集 COCO-17 人体姿态，转换为游戏观测，按顺序启动及释放 Face 相机会话。 */
function poseErrorField(error: unknown, field: 'code' | 'message'): unknown {
    return error && typeof error === 'object' ? (error as Record<string, unknown>)[field] : undefined;
}

const TetrisPoses = (function () {
    'use strict';

    const detectMethod = 'vision.observePose';
    const releaseMethod = 'vision.releaseGestureCamera';
    const yoloModelId = 'yolov8n-pose';
    const rtmoModelId = 'rtmo-s';
    const poseModels = [rtmoModelId, yoloModelId];
    const sampleIntervalMs = 120;
    function isRecord(value: unknown): value is Record<string, unknown> {
        return value !== null && typeof value === 'object';
    }

    function supports(entry: unknown, name: string): entry is {version: string; options?: unknown} {
        return isRecord(entry) && entry.available === true && typeof entry.version === 'string'
            && /^1\.\d+$/.test(entry.version)
            && entry.permission === 'vision.observe' && Array.isArray(entry.actions)
            && entry.actions.includes(name);
    }

    // 从能力公告选择模型，骨架和游戏都消费同一个无预览姿态结果。
    function readPoseOptions(catalog: unknown): {modelId: string; playerXDirection: PlayerXDirection} {
        if (!isRecord(catalog) || !Array.isArray(catalog.capabilities)) throw new Error('设备能力目录无效');
        const detect = catalog.capabilities.find(entry => supports(entry, detectMethod));
        const release = catalog.capabilities.find(entry => supports(entry, releaseMethod));
        const options = detect && detect.options;
        const isMock = catalog.runtimeMode === 'mock';
        const modelIds = isRecord(options) && Array.isArray(options.modelIds) ? options.modelIds : [];
        const modelId = isMock && isRecord(options) ? options.defaultModelId
            : poseModels.find(model => modelIds.includes(model));
        if (!release || !isRecord(options) || options.source === 'replay'
                || !Array.isArray(options.cameras) || !options.cameras.includes('face-front')
                || options.coordinateFrame !== 'camera-pixel' || options.keypointLayout !== 'coco-17'
                || options.landmarkCount !== 17 || options.maxPeople !== 10 || options.releaseMethod !== releaseMethod
                || typeof modelId !== 'string' || !poseModels.includes(modelId) || !modelIds.includes(modelId)) {
            throw new Error('SDK 未提供当前环境所需的 Face 人体姿态识别');
        }
        // 沿用手势版约定：机器人原图横坐标沿玩家左到右递增。
        return {modelId, playerXDirection: isMock ? -1 : 1};
    }

    function isDimension(value: unknown): value is number {
        return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 8192;
    }

    function isTimestamp(value: unknown): value is number {
        return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    }

    function isProbability(value: unknown): value is number {
        return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
    }

    function readPerson(value: unknown, width: number, height: number): PosePerson {
        if (!isRecord(value) || !isProbability(value.score)
                || !Array.isArray(value.keypoints) || value.keypoints.length !== 17) {
            throw new Error('人体关键点无效');
        }
        const keypoints = value.keypoints.map((point: unknown): PosePoint | null => {
            if (point === null) return null;
            if (!Array.isArray(point) || point.length !== 3 || !Number.isFinite(point[0])
                    || !Number.isFinite(point[1]) || point[0] < 0 || point[0] >= width
                    || point[1] < 0 || point[1] >= height || !isProbability(point[2])) {
                throw new Error('人体关键点超出坐标或置信度范围');
            }
            return [point[0], point[1], point[2]];
        });
        return {score: value.score, keypoints};
    }

    // 校验采集标识、时间和原图关键点后才发布游戏观测。
    function readFrame(value: unknown, modelId: string) {
        if (!isRecord(value) || !isRecord(value.frame)) throw new Error('姿态识别帧无效');
        const {frame, people, inferenceMs} = value;
        const {captureSessionId, id, width, height, capturedAtMs, capturedMonotonicMs} = frame;
        if (value.camera !== 'face-front' || value.modelId !== modelId || value.previewAvailable !== false
                || frame.source !== 'camera' || frame.coordinateFrame !== 'camera-pixel' || frame.mirrored !== false
                || typeof captureSessionId !== 'string' || !/^[a-f0-9]{32}$/.test(captureSessionId)
                || !isTimestamp(id) || id < 1 || !isTimestamp(capturedAtMs) || !isTimestamp(capturedMonotonicMs)
                || !isDimension(width) || !isDimension(height) || !Array.isArray(people) || people.length > 10
                || typeof inferenceMs !== 'number' || !Number.isFinite(inferenceMs) || inferenceMs < 0) {
            throw new Error('姿态识别帧不符合 Face COCO-17 契约');
        }
        return {captureSessionId, frameId: id, capturedAtMs, capturedMonotonicMs, width, height,
            people: people.map(person => readPerson(person, width, height))};
    }

    function errorMessage(error: unknown): string {
        if (!isRecord(error)) return String(error || '未知错误');
        const {code, message} = error;
        return (code ? String(code) + ' · ' : '') + String(message || '设备请求失败');
    }

    // 相机会话各自有独立的采样节奏，始终只有一个 RPC 在途。
    function create(tasks: Pick<PageTasks, 'timeout' | 'clearTimeout'>, emit: (event: CameraEvent) => void) {
        let generation = 0;
        let requested = false;
        let sdkWithLease: CameraSdk | null = null;
        let pending: Promise<unknown> | null = null;
        let draining: Promise<boolean> | null = null;
        let pollTimer: number | null = null;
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

        async function scan(sdk: CameraSdk, current: number, modelId: string, playerXDirection: PlayerXDirection) {
            if (!requested || current !== generation || suspended) return false;
            sdkWithLease = sdk;
            const startedAt = performance.now();
            const epoch = observationEpoch;
            try {
                const activeStream = stream;
                const reply = await request(() => activeStream ? activeStream.request(sdk) : sdk.invoke(detectMethod, {
                    camera: 'face-front',
                    modelId,
                    includeInputPreview: false
                }));
                if (current !== generation) return false;
                const obsolete = suspended || epoch !== observationEpoch;
                const frame = activeStream ? activeStream.consume(reply, obsolete) : reply;
                if (!obsolete && (!activeStream || frame !== null)) {
                    emit({
                        type: 'PoseObserved',
                        playerXDirection,
                        ...readFrame(frame, modelId),
                        rpcMs: Math.round(performance.now() - startedAt)
                    });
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
            emit({type: 'CameraProgress', message: '正在检查相机能力'});
            try {
                const catalog = await request(() => sdk.device.getCapabilities());
                if (current !== generation) return false;
                const {modelId, playerXDirection} = readPoseOptions(catalog);
                emit({type: 'CameraProgress', message: '正在启动姿态识别'});
                stream = createTetrisFaceStream(catalog, 'pose');
                const startup = stream ? waitForTetrisFaceResult(tasks, () => {
                    void stop('识别停止 · 等待首个人体姿态结果超时');
                }) : null;
                streamStartup = startup;
                scanAgain = () => scan(sdk, current, modelId, playerXDirection);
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
