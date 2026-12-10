/* 职责：用锁定契约和受控响应验证识别结果过滤与相机收尾。 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInThisContext} = require('node:vm');
const script = ['face-stream', 'gesture-rules', 'gesture', 'pose']
    .map(name => readFileSync(require.resolve('../dist/' + name), 'utf8')).join('\n');
const {create, createPose, createStream} = runInThisContext('(function () {\n' + script
    + '\nreturn {create: TetrisGestures.create, createPose: TetrisPoses.create, createStream: createTetrisFaceStream};\n}())');
const detect = 'vision.recognizeGestures';
const release = 'vision.releaseGestureCamera';
// 模拟 R4 能力目录中的 17 类手势及 other 回退标签。
const labels = [
    'call', 'rock', 'four', 'thumb_up', 'ok', 'one', 'paper', 'scissors', 'rock_horns',
    'stop', 'three', 'three2', 'two_up', 'grabbing', 'pinkie', 'mid_finger', 'thumb_down', 'other',
];

function capability(name, options) {
    return {name, version: name === detect ? '1.5' : '1.0', available: true, permission: 'vision.observe', actions: [name], options};
}

test('Face 手势和 Pose 共用定频 RPC，空回执与暂停期间结果不触发游戏', async () => {
    const streamMethod = 'vision.observeFaceStream';
    const camera = {capabilities: [capability(streamMethod, {
        cameras: ['face-front'], modes: ['gesture', 'pose'], periodUs: 198000,
        gestureClassifier: '17', releaseMethod: release
    })]};
    const captureSessionId = 'c'.repeat(32);
    for (const mode of ['gesture', 'pose']) {
        const observation = mode === 'pose' ? {camera: 'face-front', frame: {id:3, captureSessionId}} : {camera:'face-front'};
        const stream = createStream(camera, mode);
        const request = afterFrameId => stream.request({invoke: async (method, params) => {
            assert.equal(method, streamMethod);
            assert.deepEqual(params, {mode, afterFrameId});
        }});
        await request(0);
        assert.equal(stream.consume({captureSessionId, periodUs:198000, frameId:1, result:null}, false), null);
        stream.discard();
        await request(1);
        assert.equal(stream.consume({captureSessionId, periodUs:198000, frameId:2, result:null}, true), null);
        await request(2);
        assert.equal(stream.consume({captureSessionId, periodUs:198000, frameId:3,
            result:{frameId:3, observation}}, false), observation);
        await request(3);
        assert.throws(() => stream.consume({captureSessionId, periodUs:198000, frameId:4,
            result:{frameId:3, observation}}, false), /结果无效/);
        stream.discard();
        await request(4);
        const nextSession = 'd'.repeat(32);
        assert.equal(stream.consume({captureSessionId: nextSession, periodUs:198000, frameId:1, result:null}, false), null);
        await request(0);
        const first = mode === 'pose' ? {camera:'face-front', frame:{id:1, captureSessionId:nextSession}} : observation;
        assert.equal(stream.consume({captureSessionId: nextSession, periodUs:198000, frameId:2,
            result:{frameId:1, observation:first}}, false), first);
        await request(1);
        assert.throws(() => stream.consume({captureSessionId: nextSession, periodUs:198000, frameId:2,
            result:null}, false), /采集回执无效/);
    }
});

const catalog = {capabilities: [
    capability(detect, {
        cameras: ['face-front'], coordinateFrames: {'face-front': 'camera-pixel'},
        maxHands: 4, classifiers: ['17'], gesturesByClassifier: {'17': labels}, releaseMethod: release
    }),
    capability(release)
]};

test('手势和姿态控制器等待首个识别结果，允许有效空场并保留继续屏障', async () => {
    const method = 'vision.observeFaceStream';
    const captureSessionId = 'c'.repeat(32);
    const directory = {capabilities: [...catalog.capabilities,
        capability(method, {cameras: ['face-front'], modes: ['gesture', 'pose'], periodUs: 198000,
            gestureClassifier: '17', releaseMethod: release}),
        capability('vision.observePose', {cameras: ['face-front'], modelIds: ['rtmo-s'],
            coordinateFrame: 'camera-pixel', keypointLayout: 'coco-17', landmarkCount: 17, maxPeople: 10,
            releaseMethod: release})
    ]};
    const flush = () => new Promise(resolve => setImmediate(resolve));
    for (const [mode, make] of [['gesture', create], ['pose', createPose]]) {
        const timers = new Map(), observations = [], requests = [];
        const eventType = mode === 'gesture' ? 'GestureObserved' : 'PoseObserved';
        const adapter = make({
            timeout(fn, delay) { const id = Symbol(); timers.set(id, {fn, delay}); return id; },
            clearTimeout(id) { timers.delete(id); }
        }, event => { if (event.type === eventType) observations.push(event); }, () => {});
        const observation = id => mode === 'gesture' ? frame([]) : {
            camera: 'face-front', modelId: 'rtmo-s', previewAvailable: false, people: [], inferenceMs: 10,
            frame: {source: 'camera', coordinateFrame: 'camera-pixel', mirrored: false, captureSessionId, id,
                width: 640, height: 480, capturedAtMs: 1000 + id, capturedMonotonicMs: id}
        };
        let frameId = 0, released = false, ready;
        const starting = adapter.start({
            device: {getCapabilities: async () => directory},
            invoke: async (name, params) => {
                if (name === release) { released = true; return {released: true}; }
                assert.equal(name, method);
                requests.push(params);
                const id = ++frameId;
                return {captureSessionId, periodUs: 198000, frameId: id,
                    result: id % 2 ? null : {frameId: id - 1, observation: observation(id - 1)}};
            }
        }).then(value => { ready = value; });
        await flush();
        assert.equal(ready, undefined);
        assert.equal(observations.length, 0);
        const tickPoll = async () => {
            const [id, timer] = [...timers].find(([, pending]) => pending.delay < 8000);
            timers.delete(id);
            timer.fn();
            await flush();
        };
        await tickPoll();
        await starting;
        assert.equal(ready, true);
        assert.equal(observations.length, 1);
        assert.deepEqual(observations[0][mode === 'gesture' ? 'detections' : 'people'], []);
        assert.ok([...timers.values()].every(timer => timer.delay < 8000));
        adapter.suspend();
        assert.equal(timers.size, 0);
        adapter.resume();
        await flush();
        assert.equal(observations.length, 1);
        assert.deepEqual(requests.at(-1), {mode, afterFrameId: 2});
        await tickPoll();
        assert.equal(observations.length, 2);
        assert.equal(await adapter.stop(), true);
        assert.equal(timers.size, 0);
        assert.equal(released, true);
    }
});

test('Face 流首个识别结果超时后结束等待，并在在途请求完成后释放相机', async () => {
    const timers = new Map(), events = [];
    const reply = deferred();
    const adapter = create({
        timeout(fn, delay) { const id = Symbol(); timers.set(id, {fn, delay}); return id; },
        clearTimeout(id) { timers.delete(id); }
    }, event => events.push(event), () => {});
    let released = false;
    const starting = adapter.start({
        device: {getCapabilities: async () => ({capabilities: [...catalog.capabilities,
            capability('vision.observeFaceStream', {cameras: ['face-front'], modes: ['gesture'], periodUs: 198000,
                gestureClassifier: '17', releaseMethod: release})]})},
        invoke: async name => {
            if (name === release) { released = true; return {released: true}; }
            return reply.promise;
        }
    });
    await new Promise(resolve => setImmediate(resolve));
    [...timers.values()].find(timer => timer.delay === 8000).fn();
    assert.equal(await starting, false);
    assert.match(events.at(-1).message, /等待首个手势结果超时/);
    assert.equal(released, false);
    reply.resolve({captureSessionId: 'd'.repeat(32), frameId: 1, periodUs: 198000, result: null});
    assert.equal(await adapter.stop(), true);
    assert.equal(released, true);
    assert.equal(timers.size, 0);
});

test('手势和姿态控制器在采集会话重建后继续报告识别结果', async () => {
    const method = 'vision.observeFaceStream';
    const directory = {capabilities: [...catalog.capabilities,
        capability(method, {cameras: ['face-front'], modes: ['gesture', 'pose'], periodUs: 198000,
            gestureClassifier: '17', releaseMethod: release}),
        capability('vision.observePose', {cameras: ['face-front'], modelIds: ['rtmo-s'],
            coordinateFrame: 'camera-pixel', keypointLayout: 'coco-17', landmarkCount: 17, maxPeople: 10,
            releaseMethod: release})
    ]};
    const previous = 'c'.repeat(32), replacement = 'd'.repeat(32);
    for (const [mode, make] of [['gesture', create], ['pose', createPose]]) {
        const timers = new Map(), observations = [], requests = [];
        const eventType = mode === 'gesture' ? 'GestureObserved' : 'PoseObserved';
        const adapter = make({
            timeout(fn) { const id = Symbol(); timers.set(id, fn); return id; },
            clearTimeout(id) { timers.delete(id); }
        }, event => { if (event.type === eventType) observations.push(event); }, () => {});
        const observation = (captureSessionId, id) => mode === 'gesture' ? frame([]) : {
            camera: 'face-front', modelId: 'rtmo-s', previewAvailable: false, people: [], inferenceMs: 10,
            frame: {source: 'camera', coordinateFrame: 'camera-pixel', mirrored: false, captureSessionId, id,
                width: 640, height: 480, capturedAtMs: 1000 + id, capturedMonotonicMs: id}
        };
        const receipt = (captureSessionId, frameId, resultId) => ({
            captureSessionId, frameId, periodUs: 198000,
            result: resultId ? {frameId: resultId, observation: observation(captureSessionId, resultId)} : null
        });
        const replies = [receipt(previous, 8, 7), receipt(replacement, 1, null), receipt(replacement, 2, 1)];
        const sdk = {
            device: {getCapabilities: async () => directory},
            invoke: async (name, params) => {
                if (name === release) return {released: true};
                assert.equal(name, method);
                requests.push(params);
                return replies.shift();
            }
        };
        const tick = async () => {
            const [[id, handler]] = timers;
            timers.delete(id);
            handler();
            await new Promise(resolve => setImmediate(resolve));
        };
        assert.equal(await adapter.start(sdk), true);
        assert.equal(observations.length, 1);
        await tick();
        assert.equal(observations.length, 1);
        await tick();
        assert.deepEqual(requests, [0, 7, 0].map(afterFrameId => ({mode, afterFrameId})));
        assert.equal(observations.length, 2);
        assert.notEqual(observations[1].captureSessionId, observations[0].captureSessionId);
        assert.equal(observations[1].frameId, 1);
        assert.equal(await adapter.stop(), true);
        assert.equal(timers.size, 0);
    }
});

function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return {resolve, promise};
}

function frame(hands, capturedAtMs = Date.now()) {
    return {
        camera: 'face-front', classifier: '17', coordinateFrame: 'camera-pixel',
        width: 640, height: 480, capturedAtMs, inferenceMs: 70,
        hands, previewAvailable: false
    };
}

function pose(gesture, handConfidence = 0.9, x = 0) {
    return {valid: gesture !== null, gesture, handConfidence, palmBox: [x, 0, x + 40, 60]};
}

function fixture(runtimeMode = 'local') {
    const timers = new Map();
    const requests = [];
    const events = [];
    const responses = [];
    const leases = [];
    let timerId = 0;
    const controller = create({
        timeout(callback, delay) {
            timers.set(++timerId, {callback, delay});
            return timerId;
        },
        clearTimeout(id) { timers.delete(id); }
    }, event => events.push(event), () => {});
    const sdk = {
        device: {getCapabilities: async () => ({...catalog, runtimeMode})},
        async invoke(name, params) {
            requests.push(name);
            if (name === release) return leases.length ? leases.shift() : {released: true};
            assert.equal(name, detect);
            assert.deepEqual(params, {
                camera: 'face-front', classifier: '17', includeInputPreview: false, includeVisualization: false
            });
            assert.ok(responses.length, 'each detection has a response');
            return responses.shift();
        }
    };
    const flush = () => new Promise(resolve => setImmediate(resolve));
    async function tick() {
        const next = timers.entries().next().value;
        assert.ok(next, 'next sample was scheduled');
        const [id, scheduled] = next;
        timers.delete(id);
        scheduled.callback();
        await flush();
    }
    const observations = () => events.filter(event => event.type === 'GestureObserved');
    return {controller, sdk, events, observations, requests, responses, leases, flush, tick, timers};
}

test('归一化标签、检测框和手部置信度，空场景也发送观测事件', async () => {
    const f = fixture();
    const capturedAt = Date.now();
    f.responses.push(
        frame([pose('rock', 0.6, 500), pose('ok', 0.64, 80)], capturedAt),
        frame([pose('paper', 0.95, 300)], capturedAt + 120),
        frame([], capturedAt + 240)
    );
    assert.equal(await f.controller.start(f.sdk), true);
    await f.tick();
    await f.tick();
    const events = f.observations();
    assert.deepEqual(events.map(event => event.frameId), [1, 2, 3]);
    assert.equal(events[0].capturedAtMs, capturedAt);
    assert.equal(events[0].captureSessionId, events[2].captureSessionId);
    assert.deepEqual(events.map(event => event.detections), [
        [{label: 'ok', score: 0.64, box: [80, 0, 120, 60], playerX: 100 / 640},
            {label: 'fist', score: 0.6, box: [500, 0, 540, 60], playerX: 520 / 640}],
        [{label: 'palm', score: 0.95, box: [300, 0, 340, 60], playerX: 0.5}],
        []
    ]);
    assert.equal(await f.controller.stop(), true);
    assert.equal(f.timers.size, 0);
});

test('R4 的 paper、stop 和 four 产生同一种 palm 观测并保留横坐标', async () => {
    const f = fixture();
    const capturedAt = Date.now();
    f.responses.push(
        frame([pose('paper', 0.9, 450)], capturedAt),
        frame([pose('stop', 0.95, 300)], capturedAt + 120),
        frame([pose('four', 0.96, 100)], capturedAt + 240)
    );
    assert.equal(await f.controller.start(f.sdk), true);
    await f.tick();
    await f.tick();
    assert.deepEqual(f.observations().map(event => event.detections[0]), [
        {label: 'palm', score: 0.9, box: [450, 0, 490, 60], playerX: 470 / 640},
        {label: 'palm', score: 0.95, box: [300, 0, 340, 60], playerX: 0.5},
        {label: 'palm', score: 0.96, box: [100, 0, 140, 60], playerX: 120 / 640}
    ]);
    assert.equal(await f.controller.stop(), true);
});

test('手部骨架使用有效的 21 点，过滤低分手及坏坐标，保留业务观测', async () => {
    const f = fixture('mock');
    const landmarks = Array.from({length: 21}, (_, index) => [index * 2, index * 3]);
    const partial = [...landmarks];
    partial[4] = ['invalid', 4];
    f.responses.push(frame([
        {...pose('paper', 0.95, 120), landmarks: partial},
        {...pose('ok', 0.69, 360), landmarks},
        {...pose('other', 0.9, 400), landmarks}
    ]));
    assert.equal(await f.controller.start(f.sdk), true);
    const [event] = f.observations();
    assert.equal(event.playerXDirection, -1);
    assert.deepEqual(event.handSkeletons, [partial.map((point, i) => i === 4 ? null : point), [], landmarks]);
    assert.deepEqual(event.detections.map(item => item.label), ['palm', 'ok', null]);
    assert.equal(await f.controller.stop(), true);
});

test('PC、R4 Local 和 R4 Remote 的玩家左、右及中线边界使用相同坐标', async () => {
    const scenarios = [
        {runtimeMode: 'mock', starts: [460, 140, 332, 268]},
        {runtimeMode: 'local', starts: [140, 460, 268, 332]},
        {runtimeMode: 'remote', starts: [140, 460, 268, 332]}
    ];
    for (const {runtimeMode, starts} of scenarios) {
        const f = fixture(runtimeMode);
        f.responses.push(frame(starts.map(x => pose('paper', 0.95, x))));
        assert.equal(await f.controller.start(f.sdk), true, runtimeMode);
        const hands = f.observations()[0].detections;
        assert.deepEqual(hands.map(hand => hand.playerX), [0.25, 0.75, 0.45, 0.55], runtimeMode);
        assert.deepEqual(hands.map(hand => hand.box[0]), starts, runtimeMode);
        assert.equal(await f.controller.stop(), true);
    }
});

test('格式合法的旧帧保留时间戳，交给执行端判断时效', async () => {
    const f = fixture();
    const old = Date.now() - 900;
    f.responses.push(frame([pose('ok')], old));
    assert.equal(await f.controller.start(f.sdk), true);
    assert.equal(f.observations()[0].capturedAtMs, old);
    assert.equal(f.observations()[0].detections[0].label, 'ok');
    await f.controller.stop();
});

test('画面边缘手框按画面尺寸截取，无有效分类的手与空帧分开上报', async () => {
    const f = fixture();
    f.responses.push(frame([pose('other'), pose('paper', 0.96, -20), pose(null), pose('ok', 0.99, 650)]));
    assert.equal(await f.controller.start(f.sdk), true);
    const neutral = {label: null, score: 0, box: null, playerX: null};
    assert.deepEqual(f.observations()[0].detections, [
        {label: 'palm', score: 0.96, box: [0, 0, 20, 60], playerX: 10 / 640},
        neutral, neutral, neutral
    ]);
    await f.controller.stop();
});

test('上一请求在途时不排入下一次采样，停止后丢弃迟到结果并只释放一次', async () => {
    const f = fixture();
    const late = deferred();
    f.responses.push(late.promise);
    const starting = f.controller.start(f.sdk);
    await f.flush();
    assert.equal(f.timers.size, 0);
    const stopping = f.controller.stop();
    const alsoStopping = f.controller.stop();
    await f.flush();
    assert.deepEqual(f.requests, [detect]);
    late.resolve(frame([pose('thumb_up')]));
    assert.equal(await starting, false);
    assert.equal(await stopping, true);
    assert.equal(await alsoStopping, true);
    assert.deepEqual(f.requests, [detect, release]);
    assert.deepEqual(f.observations(), []);
    assert.equal(f.timers.size, 0);
});

test('能力不足时报告故障，兼容能力无需声明预览', async () => {
    const f = fixture();
    f.sdk.device.getCapabilities = async () => ({capabilities: [catalog.capabilities[0]]});
    assert.equal(await f.controller.start(f.sdk), false);
    assert.deepEqual(f.requests, []);
    assert.equal(f.events.at(-1).type, 'CameraFault');
    assert.match(f.events.at(-1).message, /相机不可用/);
});

test('设备只公告 RPS 时停止准备，不切换分类器', async () => {
    const f = fixture();
    const [recognize, releaseCapability] = catalog.capabilities;
    f.sdk.device.getCapabilities = async () => ({
        capabilities: [{...recognize, options: {...recognize.options, classifiers: ['rps']}}, releaseCapability]
    });
    assert.equal(await f.controller.start(f.sdk), false);
    assert.deepEqual(f.requests, []);
});

test('无效响应停止，释放失败后显式继续先释放，再开始新的采样会话', async () => {
    const f = fixture();
    f.responses.push({...frame([]), classifier: 'rps'});
    f.leases.push({released: false});
    assert.equal(await f.controller.start(f.sdk), false);
    assert.match(f.events.at(-1).message, /释放待确认/);
    assert.deepEqual(f.requests, [detect, release]);
    assert.equal(await f.controller.stop('后台'), false);
    assert.deepEqual(f.requests, [detect, release]);

    f.responses.push(frame([pose('scissors')]));
    assert.equal(await f.controller.start(f.sdk), true);
    const first = f.observations()[0];
    assert.equal(first.detections[0].label, 'peace');
    assert.deepEqual(f.requests, [detect, release, release, detect]);
    assert.equal(await f.controller.stop(), true);

    f.responses.push(frame([]));
    assert.equal(await f.controller.start(f.sdk), true);
    const next = f.observations()[1];
    assert.ok(next.captureSessionId > first.captureSessionId);
    assert.equal(next.frameId, 1);
    assert.equal(await f.controller.stop(), true);
});

test('首个合法响应才完成准备，空场景也可以就绪', async () => {
    const f = fixture();
    const first = deferred();
    f.responses.push(first.promise);
    let ready = false;
    const starting = f.controller.start(f.sdk).then(result => { ready = result; });
    await f.flush();
    assert.equal(ready, false);
    assert.deepEqual(f.requests, [detect]);
    first.resolve(frame([]));
    await starting;
    assert.equal(ready, true);
    assert.deepEqual(f.observations()[0].detections, []);
    assert.equal(await f.controller.stop(), true);
});

test('暂停保留会话并丢弃在途帧，继续后只上报新帧，退出释放一次', async () => {
    const f = fixture();
    const late = deferred();
    f.responses.push(frame([]), late.promise, frame([pose('paper')]));
    assert.equal(await f.controller.start(f.sdk), true);
    await f.tick();
    f.controller.suspend();
    assert.equal(f.timers.size, 0);
    f.controller.resume();
    assert.deepEqual(f.requests, [detect, detect]);
    late.resolve(frame([pose('ok')]));
    await f.flush();
    assert.equal(f.observations().length, 1);
    await f.tick();
    assert.equal(f.observations()[1].captureSessionId, f.observations()[0].captureSessionId);
    assert.equal(f.observations()[1].detections[0].label, 'palm');
    f.controller.suspend();
    assert.equal(f.timers.size, 0);
    assert.deepEqual(f.requests, [detect, detect, detect]);
    assert.equal(await f.controller.stop(), true);
    assert.deepEqual(f.requests, [detect, detect, detect, release]);
});
