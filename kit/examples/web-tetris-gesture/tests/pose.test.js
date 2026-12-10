/* 验证实时姿势契约及其到方块操作的转换。测试不访问设备。 */
'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');
const {runInNewContext} = require('node:vm');
const TetrisGame = require('../tetris');

function builtScript(name) {
    return readFileSync(require.resolve('../dist/' + name), 'utf8');
}

const controlScripts = ['arm-actions', 'squat', 'pose-control'].map(builtScript).join('\n');
const scripts = controlScripts + '\n' + builtScript('face-stream') + '\n' + builtScript('pose');

function keypoints(action) {
    const arms = {
        neutral: [[350, 250], [250, 250], [350, 262], [250, 262]],
        left: [[409, 160], [250, 250], [472, 163], [250, 262]],
        right: [[350, 250], [191, 160], [350, 262], [128, 163]],
        rotate: [[380, 98], [220, 98], [411, 50], [189, 50]],
        drop: [[355, 230], [243, 222], [326, 207], [276, 199]]
    };
    return [[300, 106], [310, 90], [290, 90], [319, 100], [281, 100], [350, 160], [250, 160], ...arms[action]]
        .map(([x, y]) => [x, y, 0.9]).concat(Array(6).fill(null));
}

function controller() {
    let now = 0;
    let frameId = 0;
    const confirmed = [];
    const dropSources = [];
    const game = new TetrisGame(10, 20, () => 0);
    game.toggle();
    const ports = {
        render() {}, isShowing: () => false, hasTimer: () => false, scheduleTimer() {}, cancelTimer() {},
        apply(label, frame, source) {
            confirmed.push(label);
            if (label === 'left') return game.move(-1, 0);
            if (label === 'right') return game.move(1, 0);
            if (label === 'rotate') return game.rotate();
            if (label === 'drop') {
                dropSources.push(source);
                return game.hardDrop();
            }
        }
    };
    const control = runInNewContext(scripts + '\ncreateTetrisPoseControl(ports)', {ports, performance: {now: () => now}, Date: {now: () => now}});
    function send(action, elapsed, {running = true, duplicate = false,
        people = [{score: 0.9, keypoints: keypoints(action)}], capturedAt = elapsed, playerXDirection = -1} = {}) {
        now = elapsed;
        if (!duplicate) frameId += 1;
        control.observe({type: 'PoseObserved', captureSessionId: 'a'.repeat(32), frameId,
            capturedMonotonicMs: capturedAt, capturedAtMs: capturedAt, width: 640, height: 480,
            rpcMs: now - capturedAt, playerXDirection,
            people}, running);
    }
    return {send, control, confirmed, dropSources, game, advance(at) { now = at; }};
}

function sendUpperBody(send, at, move, action = 'neutral') {
    const points = keypoints(action).map((point, index) => point && move(point, index));
    send(action, at, {people: [{score: 0.9, keypoints: points}]});
}

test('腿和腕出画时浅蹲单发，蹲住抱拳不重复，连续站直后可再次落底', () => {
    const {send, confirmed, dropSources} = controller();
    const lower = ([x, y, score]) => [300 + 0.5 * (x - 300), y + 150, score];
    const stand = at => send('neutral', at);
    for (const at of [0, 120, 240]) stand(at);
    const squat = at => sendUpperBody(send, at, (point, index) => index >= 7 ? null : lower(point));
    squat(360);
    assert.deepEqual(confirmed, []);
    squat(480);
    squat(1100);
    sendUpperBody(send, 1220, lower, 'drop');
    stand(1340);
    sendUpperBody(send, 1460, (point, index) => index === 0 ? null : point);
    stand(1580);
    squat(1700);
    squat(1820);
    assert.deepEqual(dropSources, ['squat']);
    stand(1940);
    stand(2060);
    squat(2180);
    squat(2300);
    assert.deepEqual(dropSources, ['squat', 'squat']);
    stand(2420);
    stand(2540);
    send('drop', 2900);
    assert.deepEqual(dropSources, ['squat', 'squat', 'clasp']);
});

test('浅蹲和胸前合拢同帧命中时只锁进一块，持续保持也不重复', () => {
    const {send, confirmed, game} = controller();
    const lower = ([x, y, score]) => [x, y + 150, score];
    const classify = runInNewContext(controlScripts + '\nTetrisArmActions.classify');
    const both = keypoints('drop').map(point => point && lower(point));
    assert.equal(classify([{score: 0.9, keypoints: both}], 640, -1).action, 'drop');
    send('neutral', 0);
    send('neutral', 120);
    sendUpperBody(send, 240, lower);
    assert.deepEqual(confirmed, []);
    send('drop', 360, {people: [{score: 0.9, keypoints: both}]});
    send('drop', 960, {people: [{score: 0.9, keypoints: both}]});
    assert.deepEqual(confirmed, ['drop']);
    assert.equal(game.board.flat().filter(Boolean).length, 4);
});

test('鼻尖压线、仅低头、未先站直和不连续的下沉帧不能落底', () => {
    const {send, confirmed} = controller();
    const lower = ([x, y, score]) => [x, y + 150, score];
    sendUpperBody(send, 0, lower);
    sendUpperBody(send, 120, lower);
    assert.deepEqual(confirmed, []);
    send('neutral', 240);
    send('neutral', 360);
    for (const at of [480, 600]) {
        sendUpperBody(send, at, ([x, y, score], index) => [x, y + (index === 0 ? 150 : 0), score]);
    }
    for (const at of [720, 840]) {
        sendUpperBody(send, at, ([x, y, score]) => [x, y + 134, score]);
    }
    for (const at of [880, 920]) {
        sendUpperBody(send, at, ([x, y, score], index) => [x, index === 5 ? 240 : y + 150, score]);
    }
    const crouched = {score: 0.9, keypoints: keypoints('neutral').map(point => point && lower(point))};
    sendUpperBody(send, 960, lower);
    send('neutral', 1000, {people: [crouched, crouched]});
    sendUpperBody(send, 1080, lower);
    sendUpperBody(send, 1900, lower);
    send('neutral', 2020, {people: []});
    sendUpperBody(send, 2140, lower);
    assert.deepEqual(confirmed, []);
});

test('首个有效帧立即执行，平举和举 V 每种动作各有 500 ms 冷却', () => {
    const {send, control, advance, confirmed, game} = controller();
    const startX = game.current.x;
    send('left', 0);
    assert.equal(game.current.x, startX - 1);
    send('right', 100);
    assert.equal(game.current.x, startX);
    const matrix = game.current.matrix;
    send('rotate', 200);
    assert.notDeepEqual(game.current.matrix, matrix);
    send('left', 499);
    send('left', 500);
    send('rotate', 699);
    advance(700);
    control.endCooldown();
    assert.deepEqual(confirmed, ['left', 'right', 'rotate', 'left']);
    send('rotate', 700);
    assert.deepEqual(confirmed, ['left', 'right', 'rotate', 'left', 'rotate']);
});

test('落底单发，暂停不解锁，低分人体打断连续空姿态', () => {
    const {send, control, confirmed, game} = controller();
    send('drop', 0);
    assert.ok(game.score > 0);
    send('drop', 500);
    control.stop();
    control.begin();
    send('drop', 600);
    send('neutral', 700);
    send('neutral', 800, {people: [{score: 0.7, keypoints: keypoints('neutral')}]});
    send('neutral', 900);
    send('drop', 1000);
    assert.deepEqual(confirmed, ['drop']);
    send('neutral', 1100);
    send('neutral', 1200);
    send('drop', 1300);
    send('left', 1400);
    send('drop', 1799);
    send('drop', 1800);
    assert.deepEqual(confirmed, ['drop', 'drop', 'left', 'drop']);
});

test('空帧、重复帧、过期帧和按键优先均不会驱动方块', () => {
    const {send, control, confirmed} = controller();
    send('left', 100, {running: false});
    send('left', 200, {duplicate: true});
    send('left', 250, {people: []});
    send('right', 1300, {capturedAt: 500});
    control.prioritizeKeyboard(1300);
    send('right', 1799);
    assert.deepEqual(confirmed, []);
    send('right', 1800);
    assert.deepEqual(confirmed, ['right']);
});

test('机器人 Face 沿图像横坐标移动，PC 使用相反的取景方向', () => {
    const {send, confirmed, game} = controller();
    const startX = game.current.x;
    send('right', 0, {playerXDirection: 1});
    assert.equal(game.current.x, startX - 1);
    send('left', 100, {playerXDirection: 1});
    assert.equal(game.current.x, startX);
    const imageLeft = keypoints('left').map(point => point && [639 - point[0], point[1], point[2]]);
    send('left', 500, {people: [{score: 0.9, keypoints: imageLeft}], playerXDirection: 1});
    send('left', 1000, {playerXDirection: -1});
    assert.deepEqual(confirmed, ['left', 'right', 'left', 'left']);
});

test('两人做相反动作时只使用双肩在画面中更宽的人', () => {
    const {send, confirmed, game} = controller();
    const startX = game.current.x;
    const bystander = {score: 0.95, keypoints: keypoints('right').map(point => point &&
        [point[0] * 0.5 + 300, point[1] * 0.5, point[2]])};
    function together(action, at) {
        send(action, at, {people: [bystander, {score: 0.9, keypoints: keypoints(action)}]});
    }
    together('left', 0);
    assert.deepEqual(confirmed, ['left']);
    assert.equal(game.current.x, startX - 1);
});

test('人体检测分数必须严格大于 0.70，低分候选即使更大也不参与比较', () => {
    const classify = runInNewContext(scripts + '\nTetrisArmActions.classify');
    const left = {score: 0.7, keypoints: keypoints('left')};
    assert.equal(classify([left], 640, -1).action, null);
    const right = {score: 0.7001, keypoints: keypoints('right').map(point => point &&
        [point[0] * 0.5 + 300, point[1] * 0.5, point[2]])};
    assert.equal(classify([left, right], 640, -1).action, 'right');
});

test('SDK 相机只请求姿态，暂停保留租约，退出确认释放', async () => {
    let scheduled;
    const calls = [];
    const events = [];
    const clock = {timeout(fn) { scheduled = fn; return 1; }, clearTimeout() { scheduled = null; }};
    const emit = event => events.push(event);
    const poses = runInNewContext(scripts + '\nTetrisPoses.create(clock, emit)', {
        clock, emit, performance: {now: () => 100}
    });
    const observe = 'vision.observePose';
    const release = 'vision.releaseGestureCamera';
    const capability = name => ({available: true, permission: 'vision.observe', version: '1.0', actions: [name]});
    let id = 0;
    let runtimeMode = 'local';
    let defaultModelId = 'yolov8n-pose';
    let modelIds = ['yolov8n-pose'];
    let returnedModelId = 'yolov8n-pose';
    let requestedModelId = 'yolov8n-pose';
    const sdk = {
        device: {getCapabilities: async () => ({runtimeMode, capabilities: [
            {...capability(observe), version: '1.1',
                options: {cameras: ['face-front'], modelIds, defaultModelId,
                coordinateFrame: 'camera-pixel', keypointLayout: 'coco-17', landmarkCount: 17, maxPeople: 10,
                releaseMethod: release}},
            capability(release)
        ]})},
        async invoke(method, params) {
            calls.push(method);
            if (method === release) return {released: true};
            assert.equal(params.modelId, requestedModelId);
            assert.equal(params.includeInputPreview, false);
            return {camera: 'face-front', modelId: returnedModelId, inferenceMs: 70, previewAvailable: false,
                people: [{score: 0.95, keypoints: keypoints('neutral')}],
                frame: {captureSessionId: 'a'.repeat(32), id: ++id, source: 'camera', coordinateFrame: 'camera-pixel',
                    mirrored: false, width: 640, height: 480, capturedAtMs: id * 120, capturedMonotonicMs: id * 120}};
        }
    };
    assert.equal(await poses.start(sdk), true);
    assert.equal(events.at(-1).type, 'PoseObserved');
    assert.equal(events.at(-1).height, 480);
    assert.equal(events.at(-1).playerXDirection, 1);
    assert.equal(typeof scheduled, 'function');
    poses.suspend();
    assert.equal(scheduled, null);
    assert.deepEqual(calls, [observe]);
    poses.resume();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(events.at(-1).frameId, 2);
    assert.equal(await poses.stop(), true);
    assert.deepEqual(calls, [observe, observe, release]);

    defaultModelId = 'rtmo-s';
    modelIds = ['rtmo-s', 'yolov8n-pose'];
    requestedModelId = returnedModelId = 'rtmo-s';
    assert.equal(await poses.start(sdk), true);
    assert.equal(events.at(-1).type, 'PoseObserved');
    assert.equal(await poses.stop(), true);

    returnedModelId = 'yolov8n-pose';
    assert.equal(await poses.start(sdk), false);
    assert.equal(events.at(-1).type, 'CameraFault');
    assert.deepEqual(calls.slice(-2), [observe, release]);

    const previousCallCount = calls.length;
    for (const other of ['rtmo-t']) {
        defaultModelId = other;
        modelIds = [other];
        assert.equal(await poses.start(sdk), false);
        assert.equal(events.at(-1).type, 'CameraFault');
    }
    assert.equal(calls.length, previousCallCount);

    runtimeMode = 'remote';
    modelIds = ['rtmo-s'];
    defaultModelId = returnedModelId = 'rtmo-s';
    assert.equal(await poses.start(sdk), true);
    assert.equal(events.at(-1).playerXDirection, 1);
    assert.equal(await poses.stop(), true);

    runtimeMode = 'mock';
    modelIds = ['rtmo-s'];
    defaultModelId = requestedModelId = returnedModelId = 'rtmo-s';
    assert.equal(await poses.start(sdk), true);
    assert.equal(events.at(-1).type, 'PoseObserved');
    assert.equal(events.at(-1).playerXDirection, -1);
    assert.equal(await poses.stop(), true);
    returnedModelId = 'yolov8n-pose';
    assert.equal(await poses.start(sdk), false);
    assert.deepEqual(calls.slice(-2), [observe, release]);
});
