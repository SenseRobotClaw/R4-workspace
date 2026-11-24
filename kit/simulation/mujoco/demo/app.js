/* 用公共 DeviceSdk 执行仿真动作，以只读快照绘制棋面和吸盘。 */
(function () {
    'use strict';

    const home = document.getElementById('home');
    const transfer = document.getElementById('transfer');
    const reset = document.getElementById('reset');
    const status = document.getElementById('status');
    const canvas = document.getElementById('board');
    const context = canvas.getContext('2d');
    let sdk;
    let boardMode;
    let token;
    let busy = false;
    let blocked = false;
    let snapshot;

    function render(value) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.strokeStyle = '#785a3a';
        for (let x = 0; x < 9; x++) {
            for (let y = 0; y < 10; y++) {
                context.strokeRect(69 + x * 33, 33 + y * 35, 1, 1);
            }
        }
        point(1, 2, 13, '#397850', 'A');
        point(2, 4, 13, '#397850', 'B');
        point(value.fixture.pieceCell[0], value.fixture.pieceCell[1], 10, '#292420', '炮');
        point(value.position[0], value.position[1], 5, '#aa321f', '');
    }

    function point(x, y, radius, color, label) {
        const pixelX = 69 + x * 33;
        const pixelY = 33 + y * 35;
        context.beginPath();
        context.arc(pixelX, pixelY, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
        context.fillStyle = '#fff';
        context.font = '12px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(label, pixelX, pixelY);
    }

    function updateButtons() {
        const ready = snapshot && snapshot.state === 'Ready';
        home.disabled = !sdk || busy || blocked || !ready;
        transfer.disabled = home.disabled || !snapshot.fixture.sourceOccupied;
        reset.disabled = !sdk || busy;
    }

    async function refresh() {
        const response = await fetch('/sim/state', {cache: 'no-store'});
        if (!response.ok) throw new Error('仿真状态不可用');
        snapshot = await response.json();
        render(snapshot);
        updateButtons();
    }

    async function run(message, action, success, affectsMotion = true) {
        busy = true;
        status.textContent = message;
        updateButtons();
        try {
            await action();
            await refresh();
            status.textContent = success;
        } catch (error) {
            if (affectsMotion) blocked = true;
            status.textContent = (error.code || '连接错误') + ' · ' + error.message;
        } finally {
            busy = false;
            updateButtons();
        }
    }

    async function move(action, x, y) {
        const result = await sdk.arm.moveTo({frame: 'board', boardMode, x, y, action});
        if (result.completed !== true) throw new Error('动作完成状态未确认');
    }

    home.addEventListener('click', () => run('正在回零', async () => {
        const result = await sdk.arm.home();
        if (result.completed !== true) throw new Error('回零状态未确认');
    }, '回零完成'));

    transfer.addEventListener('click', () => run('正在取放', async () => {
        const {source, target} = snapshot.fixture;
        await move('pick', ...source);
        await move('place', ...target);
        await refresh();
        const landed = snapshot.fixture.pieceCell;
        if (snapshot.fixture.sourceOccupied || snapshot.held !== null
            || Math.hypot(landed[0] - target[0], landed[1] - target[1]) > 0.08) {
            throw new Error('落格复核失败，请重置场景');
        }
    }, '取放并复核完成 · 棋子已落在 B 格'));

    reset.addEventListener('click', () => run('正在重置', async () => {
        const response = await fetch('/sim/reset', {
            method: 'POST',
            headers: {'Content-Type': 'application/json', 'X-SDK-Token': token},
            body: '{}'
        });
        const reply = await response.json();
        if (!response.ok || reply.error) throw new Error(reply.error.message);
        blocked = false;
    }, '已恢复初始场景'));

    async function connect() {
        const connection = await DeviceSdk.connect();
        const info = await connection.device.getCapabilities();
        if (info.runtimeMode !== 'sim') throw new Error('当前连接不是仿真');
        if (!Array.isArray(info.capabilities)) throw new Error('缺少能力目录');
        const capabilities = info.capabilities.filter(item => item && item.available === true
            && Array.isArray(item.actions));
        const actions = capabilities.flatMap(item => item.actions);
        const move = capabilities.find(item => item.name === 'arm.move'
            && item.actions.includes('arm.moveTo'));
        const options = move && move.options;
        if (!actions.includes('arm.getStatus') || !actions.includes('arm.home') || !options
            || !Array.isArray(options.frames) || !options.frames.includes('board')
            || !Array.isArray(options.actions)
            || !['pick', 'place'].every(action => options.actions.includes(action))) {
            throw new Error('缺少回零或取放能力');
        }
        const arm = await connection.arm.getStatus();
        if (arm.board.mode !== 0) throw new Error('缺少象棋棋盘模式');
        const session = await fetch('/session', {cache: 'no-store'}).then(result => result.json());
        boardMode = arm.board.mode;
        token = session.token;
        sdk = connection;
        await refresh();
        status.textContent = 'MuJoCo 已连接 · 当前是本机仿真';
    }

    connect().catch(error => { status.textContent = error.message; });
}());
