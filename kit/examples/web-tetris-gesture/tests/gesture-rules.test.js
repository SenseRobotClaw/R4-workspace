/* 用确定性几何点验证手型判定和对比日志的边界。 */
'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');
const {runInThisContext} = require('node:vm');

const script = ['face-stream', 'gesture-rules', 'gesture']
    .map(name => readFileSync(require.resolve('../dist/' + name), 'utf8')).join('\n');
const {rules, gestures} = runInThisContext('(function () {\n' + script +
    '\nreturn {rules: TetrisGestureRules, gestures: TetrisGestures};\n}())');

function makeHand(shape) {
    const points = [[100, 160], [76, 143], [65, 129], [54, 118], [43, 112]];
    for (const [finger, x, y] of [[0, 72, 105], [1, 90, 100], [2, 108, 102], [3, 126, 108]]) {
        const curled = shape === 'fist' || (shape === 'ok' && finger === 0)
            || (shape === 'scissors' && finger >= 2);
        if (curled) points.push([x, y], [x, y - 15], [x + 6, y - 7], [x + 2, y + 6]);
        else points.push([x, y], [x, y - 15], [x, y - 27], [x, y - 38]);
    }
    if (shape === 'fist') points[4] = [66, 112];
    if (shape === 'ok') points[4] = [points[8][0] - 3, points[8][1] + 2];
    return points;
}

test('张掌、剪刀、OK、握拳在缩放、镜像和旋转后保留类别', () => {
    for (const shape of ['palm', 'scissors', 'ok', 'fist']) {
        const points = makeHand(shape);
        assert.equal(rules.classify(points).shape, shape);
        assert.equal(rules.classify(points.map(([x, y]) => [600 - y * 2, 900 - x * 2])).shape, shape);
    }
});

test('拇指和食指接触且另外手指弯曲时保持不确定，遮挡不产生类别', () => {
    const points = makeHand('ok');
    points.splice(13, 4, ...makeHand('fist').slice(13, 17));
    assert.equal(rules.classify(points).shape, null);
    points[8] = null;
    assert.equal(rules.classify(points).reason, 'missing-points');
});

test('拇指明显伸出时不判握拳，多手诊断按手拆分以避开 512 字节上限', () => {
    const points = makeHand('fist');
    points[4] = [40, 95];
    assert.equal(rules.classify(points).shape, null);
    const records = [];
    rules.createComparison(message => records.push(message)).observe({
        captureSessionId: 1, frameId: 3, capturedAtMs: 1000, handSkeletons: Array(4).fill(makeHand('ok'))
    }, Array(4).fill({label: 'grabbing', score: 0.99}));
    assert.equal(records.length, 4);
    assert.ok(records.every(message => Buffer.byteLength(message) < 512));
    assert.deepEqual(records.map(message => JSON.parse(message.split(' ', 2)[1]).handIndex), [0, 1, 2, 3]);
});

test('保留 SDK 原始抓握标签和动作输入，自定义 OK 只写入对比日志', async () => {
    const events = [], logs = [];
    const adapter = gestures.create({timeout: () => 1, clearTimeout() {}},
        event => events.push(event),
        message => logs.push(JSON.parse(message.slice('TETRIS_GESTURE_COMPARE '.length))));
    const recognize = 'vision.recognizeGestures', release = 'vision.releaseGestureCamera';
    const entries = [recognize, release].map(name => ({
        name, available: true, version: '1.5', permission: 'vision.observe', actions: [name],
        options: {cameras: ['face-front'], coordinateFrames: {'face-front': 'camera-pixel'}, maxHands: 4,
            classifiers: ['17'], gesturesByClassifier: {'17': ['rock', 'paper', 'scissors', 'ok', 'other', 'grabbing']},
            releaseMethod: release}
    }));
    await adapter.start({
        device: {getCapabilities: async () => ({runtimeMode: 'local', capabilities: entries})},
        invoke: async method => method === release ? {released: true} : {
            camera: 'face-front', classifier: '17', width: 640, height: 480, previewAvailable: false,
            coordinateFrame: 'camera-pixel', capturedAtMs: 1000, inferenceMs: 80,
            hands: [{valid: true, gesture: 'grabbing', handConfidence: 0.98, palmBox: [43, 74, 130, 160],
                landmarks: makeHand('ok')}]
        }
    });
    assert.equal(events.at(-1).detections[0].label, 'grabbing');
    assert.equal(logs[0].frame, events.at(-1).frameId);
    assert.equal(logs[0].hands[0].sdkLabel, 'grabbing');
    assert.equal(logs[0].hands[0].shape, 'ok');
    assert.equal(await adapter.stop(), true);
});
