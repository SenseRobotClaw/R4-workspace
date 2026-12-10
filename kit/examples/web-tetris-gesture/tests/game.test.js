/* 在 Node VM 中运行游戏脚本，用模拟时钟、DOM 和相机事件验证执行状态机。 */
'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');
const {runInNewContext} = require('node:vm');
const TetrisGame = require('../tetris');

const scripts = ['gesture-control', 'arm-actions', 'squat', 'pose-control', 'pose-skeleton', 'game'].map(name =>
    readFileSync(require.resolve('../dist/' + name), 'utf8')).join('\n');
const noop = () => {};

async function fixture({cameraReady = true, poseReady = true, releaseReady = true,
    launcherReady = true, autoStart = true, traceLeft = false} = {}) {
    let now = 0;
    let frame = 0;
    let observe;
    let observePose;
    let sendKey;
    const cameraCalls = [];
    const timers = new Map();
    const actions = [];
    const poseActions = [];
    const blocked = [];
    const traces = [];
    const drawing = new Proxy({}, {get: () => noop});
    const elements = new Map();
    const modeClicks = new Map();
    const tasks = {
        listen(target, event, listener) {
            if (target.id && (target.id.startsWith('mode-') || target.id === 'reset') && event === 'click') {
                modeClicks.set(target.id, listener);
            }
        },
        timeout(callback, delay) {
            const handle = Symbol();
            timers.set(handle, {callback, at: now + delay});
            return handle;
        },
        clearTimeout(handle) { timers.delete(handle); }
    };
    class Game extends TetrisGame {
        constructor(columns, rows) { super(columns, rows, () => 0); }
    }
    runInNewContext(scripts, {
        TetrisGame: Game,
        TetrisGestures: {create(_tasks, dispatch) {
            observe = dispatch;
            return {
                start: async () => { cameraCalls.push('start'); return cameraReady; },
                stop: async () => { cameraCalls.push('stop'); return releaseReady; },
                suspend: () => cameraCalls.push('suspend'),
                resume: () => cameraCalls.push('resume')
            };
        }},
        TetrisPoses: {create(_tasks, dispatch) {
            observePose = dispatch;
            return {
                start: async () => { cameraCalls.push('pose-start'); return poseReady; },
                stop: async () => { cameraCalls.push('pose-stop'); return true; },
                suspend: () => cameraCalls.push('pose-suspend'),
                resume: () => cameraCalls.push('pose-resume')
            };
        }},
        AppLifecycle: {page: () => tasks, connect: async ({onKey}) => {
            sendKey = onKey;
            return {navigation: {showLauncher: async () => {
                cameraCalls.push('launcher');
                return launcherReady;
            }}};
        }},
        document: {
            getElementById(id) {
                if (!elements.has(id)) {
                    elements.set(id, {
                        id, style: {}, classList: {toggle: noop},
                        clientHeight: 600, clientWidth: 400, width: 360, height: 142,
                        getContext: () => drawing,
                        focus() { if (!this.disabled) this.focusCount = (this.focusCount || 0) + 1; },
                        setAttribute: noop
                    });
                }
                return elements.get(id);
            },
            querySelectorAll: () => []
        },
        window: {location: {search: traceLeft ? '?gestureTrace=left' : ''}},
        Path2D: class {},
        Date: {now: () => now},
        performance: {now: () => now},
        console: {info(message) {
            const [kind, payload] = message.split(' ');
            if (kind === 'TETRIS_GESTURE_FEEDBACK') actions.push(JSON.parse(payload));
            if (kind === 'TETRIS_POSE_FEEDBACK') poseActions.push(JSON.parse(payload));
            if (kind === 'TETRIS_GESTURE_COOLDOWN') blocked.push(JSON.parse(payload));
            if (kind === 'TETRIS_GESTURE_LEFT_TRACE') traces.push(JSON.parse(payload));
        }}
    });
    await new Promise(resolve => setImmediate(resolve));
    if (autoStart) modeClicks.get('mode-gesture')();

    function advance(at) {
        // 执行到期回调，让重力和去重定时器通过实际事件入口更新。
        while (timers.size) {
            const [handle, timer] = Array.from(timers).sort((a, b) => a[1].at - b[1].at)[0];
            if (timer.at > at) break;
            timers.delete(handle);
            now = timer.at;
            timer.callback();
        }
        now = at;
    }
    function sendFrame(at, detections, handSkeletons = []) {
        advance(at);
        observe({
            type: 'GestureObserved', captureSessionId: 1, frameId: ++frame, capturedAtMs: now,
            detections, handSkeletons, playerXDirection: 1, width: 640, height: 480, inferenceMs: 10, rpcMs: 15
        });
    }
    function send(at, label, playerX = 0.5) {
        sendFrame(at, [{label, playerX, score: 0.99, box: [30, 40, 80, 90]}]);
    }
    function sendPose(at, xOffset = 0, yOffset = 0, score = 0.9) {
        advance(at);
        const keypoints = [[300,106], [310,90], [290,90], null, null,
            [350,160], [250,160], [408,160], [250,250], [470,160], [250,262]]
            .map(point => point && [point[0] + xOffset, point[1] + yOffset, 0.9]).concat(Array(6).fill(null));
        observePose({type: 'PoseObserved', frameId: ++frame, captureSessionId: 'a'.repeat(32),
            capturedAtMs: now, capturedMonotonicMs: now, width: 640, height: 480, rpcMs: 15,
            people: [{score, keypoints}], playerXDirection: -1});
    }
    const select = mode => modeClicks.get('mode-' + mode)();
    const reset = () => modeClicks.get('reset')();
    return {advance, send, sendFrame, sendPose, select, reset, sendKey, actions, poseActions, blocked, traces, observe, elements, cameraCalls};
}

const settled = () => new Promise(resolve => setImmediate(resolve));

test('相机释放失败或 Launcher 拒绝返回时恢复三个按钮和当前模式焦点', async () => {
    for (const releaseReady of [false, true]) {
        const f = await fixture({releaseReady, launcherReady: false});
        const input = f.elements.get('mode-gesture');
        const focusCount = input.focusCount;
        f.sendKey('Home');
        assert.equal(input.disabled, true);
        await settled();
        for (const id of ['mode-gesture', 'mode-pose', 'reset']) assert.equal(f.elements.get(id).disabled, false);
        assert.equal(input.focusCount, focusCount + 1);
        assert.equal(f.cameraCalls.includes('launcher'), releaseReady);
        assert.match(f.elements.get('gesture-status').textContent,
            releaseReady ? /返回桌面未确认/ : /相机释放未确认/);
    }
});

test('较大的第二只手不能解除仍在画面里的 OK 锁，收手后可再次落底', async () => {
    const f = await fixture();
    const ok = {label: 'ok', score: 0.98, box: [30, 30, 100, 100], playerX: 0.3};
    const fist = {label: 'fist', score: 0.99, box: [150, 20, 260, 120], playerX: 0.7};
    f.sendFrame(0, [ok]);
    f.sendFrame(220, [fist, ok]);
    f.sendFrame(430, [ok, {...fist, label: 'one'}]);
    f.sendFrame(650, [ok]);
    assert.deepEqual(f.actions.map(action => action.label), ['ok']);
    f.sendFrame(860, []);
    f.sendFrame(1060, []);
    f.sendFrame(1260, [ok]);
    assert.deepEqual(f.actions.map(action => action.label), ['ok', 'ok']);
});

test('姿态模式显示有效玩家的关键点，低分、过期和暂停都会清空骨架', async () => {
    const f = await fixture();
    const title = f.elements.get('skeleton-title');
    const canvas = f.elements.get('pose-skeleton');
    const count = f.elements.get('pose-skeleton-count');
    assert.equal(title.textContent, '手部关键点');
    f.select('pose');
    await settled();
    assert.equal(title.textContent, '关键点骨架');
    f.sendPose(100);
    assert.equal(canvas.hidden, false);
    assert.equal(count.textContent, '1 人 · 9 点');
    f.sendPose(200, 0, 0, 0.7);
    assert.equal(canvas.hidden, true);
    f.sendPose(300);
    f.advance(1100);
    assert.equal(canvas.hidden, true);
    f.sendPose(1200);
    assert.equal(canvas.hidden, false);
    f.select('pose');
    assert.equal(canvas.hidden, true);
});

test('手势面板只绘制所选手的关键点并在空场、过期和切换时清空', async () => {
    const f = await fixture();
    const panel = f.elements.get('pose-skeleton');
    const count = f.elements.get('pose-skeleton-count');
    const hand = Array.from({length: 21}, (_, index) => [index * 2, index * 3]);
    const large = {label: 'fist', score: 0.8, box: [20, 20, 80, 80], playerX: 0.2};
    const small = {label: 'fist', score: 0.95, box: [100, 20, 130, 50], playerX: 0.8};
    f.sendFrame(100, [small, large], [[], hand]);
    assert.equal(panel.hidden, false);
    assert.equal(count.textContent, '1 手 · 21 点');
    f.sendFrame(200, []);
    assert.equal(panel.hidden, true);
    f.sendFrame(300, [small, large], [hand, hand]);
    assert.equal(count.textContent, '1 手 · 21 点');
    f.advance(1100);
    assert.equal(panel.hidden, true);
    f.sendFrame(1200, [large], [hand]);
    f.select('pose');
    await settled();
    assert.equal(panel.hidden, true);
    assert.equal(f.elements.get('skeleton-title').textContent, '关键点骨架');
});

test('手势切到人体姿态时等待相机释放，保留分数并忽略两种模式的迟到帧', async () => {
    let release;
    const releaseReady = new Promise(resolve => { release = resolve; });
    const f = await fixture({releaseReady});
    f.send(0, 'ok');
    const score = f.elements.get('score').textContent;
    f.select('pose');
    assert.equal(f.elements.get('state').textContent, '已暂停');
    assert.equal(f.elements.get('mode-pose').disabled, true);
    f.send(20, 'palm', 0.2);
    f.sendPose(30);
    assert.equal(f.actions.length, 1);
    assert.equal(f.cameraCalls.at(-1), 'stop');
    release(true);
    await settled();
    assert.deepEqual(f.cameraCalls.slice(-4), ['stop', 'pose-start', 'pose-suspend', 'pose-resume']);
    assert.equal(f.elements.get('score').textContent, score);
    assert.equal(f.elements.get('state').textContent, '游戏中');
    assert.equal(f.elements.get('pose-guide').hidden, false);
    f.send(100, 'palm', 0.8);
    f.sendPose(130);
    assert.equal(f.actions.length, 1);
    assert.equal(f.poseActions[0].label, 'left');
    assert.equal(f.poseActions[0].changed, true);
    f.select('gesture');
    await settled();
    f.sendPose(200);
    assert.equal(f.poseActions.length, 1);
    f.send(210, 'palm', 0.8);
    assert.equal(f.actions.at(-1).label, 'right');
});

test('旧相机未确认释放时保留当前模式，新模式不可用时可切回手势', async () => {
    const blocked = await fixture({releaseReady: false});
    blocked.select('pose');
    await settled();
    assert.equal(blocked.cameraCalls.includes('pose-start'), false);
    assert.equal(blocked.elements.get('pose-guide').hidden, true);
    assert.match(blocked.elements.get('gesture-status').textContent, /释放未确认/);

    const unsupported = await fixture({poseReady: false, autoStart: false});
    unsupported.select('pose');
    await settled();
    assert.equal(unsupported.elements.get('state').textContent, '准备');
    assert.match(unsupported.elements.get('overlay-hint').textContent, /重试/);
    unsupported.select('gesture');
    await settled();
    assert.equal(unsupported.elements.get('state').textContent, '游戏中');
});

test('人体姿态模式保留浅蹲落底和单发锁，重新开始仍使用人体姿态', async () => {
    const f = await fixture({autoStart: false});
    f.select('pose');
    await settled();
    assert.equal(f.elements.get('state').textContent, '游戏中');
    f.sendPose(0);
    f.sendPose(130);
    f.sendPose(260, 0, 150);
    f.sendPose(390, 0, 150);
    f.sendPose(1020, 0, 150);
    assert.deepEqual(f.poseActions.filter(action => action.label === 'drop').map(action =>
        [action.source, action.changed]), [['squat', true]]);
    f.reset();
    assert.equal(f.elements.get('state').textContent, '游戏中');
    assert.equal(f.elements.get('pose-guide').hidden, false);
    assert.equal(f.elements.get('score').textContent, '000000');
    assert.notEqual(f.elements.get('best').textContent, '000000');
});

test('初始化未完成时禁用三个按钮，失败后仍可选模式重试', async () => {
    let complete;
    const cameraReady = new Promise(resolve => { complete = resolve; });
    const f = await fixture({cameraReady, autoStart: false});
    for (const id of ['mode-gesture', 'mode-pose', 'reset']) assert.equal(f.elements.get(id).disabled, true);
    f.select('gesture');
    f.observe({type: 'KeyPressed', key: 'PlaceConfirm', source: 'sdk'});
    assert.equal(f.elements.get('state').textContent, '准备');
    complete(false);
    await new Promise(resolve => setImmediate(resolve));
    f.observe({type: 'KeyPressed', key: ' ', source: 'dom'});
    assert.equal(f.elements.get('state').textContent, '准备');
    assert.equal(f.elements.get('mode-gesture').disabled, false);
});

test('按键暂停仅停采样，选择当前模式继续时复用相机，退后台才释放', async () => {
    const f = await fixture();
    assert.equal(f.elements.get('mode-gesture').focusCount, 1);
    f.observe({type: 'KeyPressed', key: ' ', source: 'dom'});
    assert.equal(f.elements.get('state').textContent, '已暂停');
    f.send(0, 'palm', 0.2);
    assert.equal(f.actions.length, 0);
    f.select('gesture');
    assert.equal(f.elements.get('state').textContent, '游戏中');
    f.send(10, 'palm', 0.2);
    assert.equal(f.actions[0].label, 'left');
    assert.deepEqual(f.cameraCalls, ['start','suspend','resume','suspend','resume']);
    f.observe({type: 'PageState', state: 'background'});
    assert.equal(f.cameraCalls.at(-1), 'stop');
    assert.equal(f.elements.get('mode-gesture').disabled, true);
});

test('模式按钮按运行状态显示开始或停止，停止后保留分数并能继续', async () => {
    const f = await fixture({autoStart: false});
    const gesture = f.elements.get('mode-gesture');
    const pose = f.elements.get('mode-pose');
    assert.deepEqual([gesture.textContent, pose.textContent], ['手势-开始', '人体姿态-开始']);
    f.select('gesture');
    f.send(0, 'ok');
    const score = f.elements.get('score').textContent;
    assert.deepEqual([gesture.textContent, pose.textContent], ['手势-停止', '人体姿态-开始']);
    f.select('gesture');
    assert.equal(f.elements.get('state').textContent, '已暂停');
    assert.equal(f.elements.get('score').textContent, score);
    assert.equal(gesture.textContent, '手势-开始');
    assert.equal(f.cameraCalls.at(-1), 'suspend');
    f.select('pose');
    await settled();
    assert.equal(f.elements.get('score').textContent, score);
    assert.deepEqual([gesture.textContent, pose.textContent], ['手势-开始', '人体姿态-停止']);
    f.select('pose');
    assert.equal(f.elements.get('state').textContent, '已暂停');
    assert.equal(pose.textContent, '人体姿态-开始');
    f.select('pose');
    assert.equal(f.elements.get('state').textContent, '游戏中');
});

test('左移、右移和旋转各自去重 400 ms，到期后由新帧触发', async () => {
    const {send, actions, blocked} = await fixture();
    send(0, 'palm', 0.2);
    send(100, 'palm', 0.8);
    send(200, 'peace');
    send(399, 'palm', 0.2);
    assert.deepEqual(actions.map(event => event.label), ['left', 'right', 'peace']);
    send(400, 'palm', 0.2);
    send(499, 'palm', 0.8);
    send(500, 'palm', 0.8);
    send(599, 'peace');
    send(600, 'peace');
    assert.deepEqual(actions.map(event => event.label), ['left', 'right', 'peace', 'left', 'right', 'peace']);
    assert.ok(actions.every(event => event.changed));
    assert.deepEqual(blocked.map(event => [event.label, event.remainingMs]), [
        ['left', 1], ['right', 1], ['peace', 1]
    ]);
});

test('只有张掌按位置横移，剪刀和 OK 始终执行各自的动作', async () => {
    const {send, actions, elements} = await fixture();
    send(0, 'palm', 0.2);
    send(555, 'like', 0.2);
    send(750, 'grabbing', 0.2);
    send(850, 'fist', 0.8);
    send(950, 'palm', 0.45);
    send(1050, 'palm', 0.55);
    assert.deepEqual(actions.map(event => event.label), ['left']);
    assert.match(elements.get('gesture-status').textContent, /张掌在中线/);
    send(1150, 'palm', 0.8);
    send(1250, 'peace', 0.2);
    send(1350, 'ok', 0.8);
    assert.deepEqual(actions.map(event => event.label), ['left', 'right', 'peace', 'ok']);
    assert.ok(actions.every(event => event.changed));
});

test('棋盘按键优先 500 ms，窗口结束后由新帧触发动作', async () => {
    const {advance, send, observe, actions, elements} = await fixture();
    advance(100);
    observe({type: 'KeyPressed', key: 'ArrowDown', source: 'dom'});
    send(599, 'palm', 0.2);
    assert.equal(elements.get('gesture-status').textContent, '按键控制中');
    assert.equal(actions.length, 0);
    send(600, 'palm', 0.2);
    assert.deepEqual(actions.map(event => event.label), ['left']);
});

test('无有效分类的检测框会打断连续空帧解锁', async () => {
    const {send, sendFrame, actions} = await fixture();
    send(0, 'ok');
    sendFrame(600, []);
    sendFrame(700, [{label: null, score: 0, box: null, playerX: null}]);
    sendFrame(800, []);
    send(900, 'ok');
    assert.equal(actions.length, 1);
    sendFrame(1000, []);
    sendFrame(1100, []);
    send(1200, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok', 'ok']);
});

test('palm 事件按位置横移，每个方向单独去重', async () => {
    const {send, actions} = await fixture();
    send(0, 'palm', 0.33);
    send(120, 'palm', 0.27);
    send(240, 'palm', 0.34);
    send(360, 'palm', 0.67);
    send(500, 'palm', 0.33);
    assert.deepEqual(actions.map(event => event.key), ['ArrowLeft', 'ArrowRight', 'ArrowLeft']);
    assert.ok(actions.every(event => event.changed));
});

test('左移诊断区分去重、中线、未识别和棋盘左边界', async () => {
    const {send, sendFrame, actions, traces} = await fixture({traceLeft:true});
    send(0, 'palm', 0.2);
    send(399, 'palm', 0.2);
    send(600, 'palm', 0.5);
    send(720, 'rock', 0.8);
    sendFrame(840, []);
    assert.deepEqual(traces.map(({reason, leftCooldownMs}) => [reason, leftCooldownMs]), [
        ['dispatch', 0], ['cooldown', 1], ['center-band', 0], ['unbound-label', 0], ['no-hand', 0]
    ]);
    assert.equal(traces[2].leftSinceAttemptMs, 600);
    assert.equal(traces[2].hands[0].x, 0.5);
    for (const at of [960, 1460, 1960, 2460, 2960]) send(at, 'palm', 0.2);
    assert.ok(actions[0].xAfter < actions[0].xBefore);
    assert.equal(actions.at(-1).changed, false);
    assert.equal(actions.at(-1).blockReason, 'left-wall');
});

test('单帧 OK 立即落底，持续保持只落一块，握拳解锁后仍受 500 ms 去重', async () => {
    const {send, actions, blocked} = await fixture();
    send(0, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok']);
    send(100, 'ok');
    send(200, 'fist');
    send(300, 'palm', 0.2);
    send(499, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok', 'left']);
    assert.equal(blocked[0].label, 'ok');
    assert.equal(blocked[0].remainingMs, 1);
    send(500, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok', 'left', 'ok']);
    send(1200, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok', 'left', 'ok']);
    send(1300, 'fist');
    send(1400, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['ok', 'left', 'ok', 'ok']);
});

test('剪刀解除 OK 锁但被去重时，提示立即切换并在 OK 去重到期后更新', async () => {
    const {advance, send, actions, elements} = await fixture();
    const status = elements.get('gesture-status');
    send(0, 'peace');
    send(100, 'ok');
    send(150, 'ok');
    assert.equal(status.textContent, 'OK · 请先收手');
    send(200, 'peace');
    assert.equal(status.textContent, 'OK · 去重中');
    send(250, 'ok');
    assert.equal(status.textContent, 'OK · 去重中');
    advance(599);
    assert.equal(status.textContent, 'OK · 去重中');
    advance(600);
    assert.equal(status.textContent, '等待手势 · OK 可落底');
    assert.deepEqual(actions.map(event => event.label), ['peace', 'ok']);
    send(601, 'ok');
    assert.deepEqual(actions.map(event => event.label), ['peace', 'ok', 'ok']);
});

test('重开后保持 OK 仍被锁定，直到握拳解锁才允许新一局落底', async () => {
    const {send, reset, actions, elements} = await fixture();
    const status = elements.get('gesture-status');
    send(0, 'ok');
    send(100, 'ok');
    reset();
    assert.equal(status.textContent, 'OK · 请先收手');
    send(200, 'ok');
    assert.equal(actions.length, 1);
    send(300, 'fist');
    assert.equal(status.textContent, '等待手势 · OK 可落底');
    send(400, 'ok');
    assert.equal(actions.length, 2);
});

test('每帧只接受面积最大的合格手框，较小的手不能解除 OK 锁', async () => {
    const {sendFrame, actions} = await fixture();
    const large = {label: 'ok', playerX: 0.3, score: 0.80, box: [30, 40, 110, 120]};
    const small = {label: 'peace', playerX: 0.7, score: 0.98, box: [120, 40, 170, 90]};
    sendFrame(0, [small, large]);
    sendFrame(600, [small, large]);
    assert.deepEqual(actions.map(event => event.label), ['ok']);
    sendFrame(700, [small, {...large, score: 0.69}]);
    sendFrame(800, [small, large]);
    assert.deepEqual(actions.map(event => event.label), ['ok', 'peace', 'ok']);
    assert.ok(actions.every(event => event.changed));
});
