/* 职责：绘制棋盘和识别结果，协调游戏输入、重力计时及页面生命周期。 */
(function () {
    'use strict';

    var game = new TetrisGame(10, 20);
    var tasks = AppLifecycle.page();
    var runtimeActive = true;
    var leaving = false;
    var lastKey: {key: string; source: KeySource; at: number} | null = null;
    var cameraState: 'connecting' | 'idle' | 'warming' | 'ready' | 'unavailable' = 'connecting';
    var cameraGeneration = 0;
    var mode: InputMode = 'gesture';
    var switchingInput = false;
    var modeNames = {gesture: '手势', pose: '人体姿态'};
    var gameTimers: Partial<Record<GameTimer, number | null>> = Object.create(null);
    var colors = {
        I: '#56d9e9', J: '#668cff', L: '#ffae57', O: '#ffe06b',
        S: '#71dc83', T: '#bd78ed', Z: '#f26f79'
    };
    var phaseNames = {ready: '准备', running: '游戏中', paused: '已暂停', gameover: '游戏结束'};
    var board = element('board') as HTMLCanvasElement;
    var boardSpace = element('board-space');
    var context = canvasContext(board);
    var nextCanvas = element('next') as HTMLCanvasElement;
    var nextContext = canvasContext(nextCanvas);
    var score = element('score');
    var best = element('best');
    var lines = element('lines');
    var level = element('level');
    var speed = element('speed');
    var state = element('state');
    var overlay = element('overlay');
    var overlayTitle = element('overlay-title');
    var overlayHint = element('overlay-hint');
    var resetButton = element('reset') as HTMLButtonElement;
    var gestureButton = element('mode-gesture') as HTMLButtonElement;
    var poseButton = element('mode-pose') as HTMLButtonElement;
    var gestureGuide = element('gesture-guide');
    var bodyGuide = element('pose-guide');
    var buttons = [gestureButton, poseButton, resetButton];
    var status = element('gesture-status');
    var skeletonTitle = element('skeleton-title');
    var skeletonCanvas = element('pose-skeleton') as HTMLCanvasElement;
    var skeletonEmpty = element('pose-skeleton-empty');
    var skeletonCount = element('pose-skeleton-count');
    var gestureSequence = 0;
    var poseSequence = 0;
    var cameras = {
        gesture: TetrisGestures.create(tasks, event => onCameraEvent('gesture', event)),
        pose: TetrisPoses.create(tasks, event => onCameraEvent('pose', event))
    };
    var traceLeft = !!window.location &&
        /(?:^|[?&])gestureTrace=left(?:&|$)/.test(window.location.search);
    var tracePose = !!window.location && /(?:^|[?&])trace=1(?:&|$)/.test(window.location.search);
    var gestureControl = createTetrisGestureControl({
        traceLeft,
        render: renderInput,
        renderSkeleton,
        isShowing: function (message) { return status.textContent === message; },
        apply: applyGesture,
        hasTimer: function (type) { return gameTimers[type] !== undefined; },
        scheduleTimer: scheduleGameEvent,
        cancelTimer: cancelGameTimer
    });
    var poseControl = createTetrisPoseControl({
        render: renderInput,
        renderSkeleton,
        isShowing: message => status.textContent === message,
        apply: applyPose,
        trace: tracePose ? (frame, arm, squat, candidate, confirmed, reason) => {
            const people = TetrisArmActions.eligiblePeople(frame.people);
            const points = people.length === 1 ? people[0].keypoints : null;
            console.info('TETRIS_POSE_TRACE ' + JSON.stringify({
                frameId: frame.frameId, capturedAtMs: frame.capturedAtMs, rpcMs: frame.rpcMs,
                people: frame.people.length, eligiblePeople: people.length,
                keypointScores: points && {
                    nose: points[0]?.[2] ?? null,
                    shoulders: points.slice(5, 7).map(point => point?.[2] ?? null),
                    elbows: points.slice(7, 9).map(point => point?.[2] ?? null),
                    wrists: points.slice(9, 11).map(point => point?.[2] ?? null)
                },
                arm: arm.action, armReason: arm.reason, squat, candidate, confirmed, reason
            }));
        } : undefined,
        hasTimer: type => gameTimers[type] !== undefined,
        scheduleTimer: scheduleGameEvent,
        cancelTimer: cancelGameTimer
    });
    var controls = {gesture: gestureControl, pose: poseControl};
    var gestureActions: Record<GestureAction, {key: string; text: string}> = {
        left: {key: 'ArrowLeft', text: '左侧张掌 · 左移'},
        right: {key: 'ArrowRight', text: '右侧张掌 · 右移'},
        peace: {key: 'ArrowUp', text: '剪刀 · 旋转'},
        ok: {key: 'Enter', text: 'OK · 直接落底'}
    };

    // 四枚固定图标仅依赖分类标签，不使用相机坐标或画面。
    var poseIcons = {
        left: 'M19 60 L52 27 L52 46 L100 46 L100 74 L52 74 L52 93 Z',
        right: 'M101 60 L68 27 L68 46 L20 46 L20 74 L68 74 L68 93 Z',
        ok: 'M37 100 Q23 94 17 81 Q13 72 19 65 Q24 59 33 61 L25 48 Q20 39 25 32 Q30 25 39 29 Q46 33 52 46 L55 21 Q56 13 62 13 Q69 13 70 21 L66 50 L71 15 Q72 7 79 8 Q86 9 85 17 L81 51 L88 25 Q90 18 97 20 Q104 22 102 30 L96 72 Q94 90 82 101 L82 112 L37 112 Z M34 67 C31 68 30 72 32 76 C34 80 39 82 43 80 C48 79 51 75 49 70 C47 65 38 65 34 67 Z',
        peace: 'M46 105 Q36 98 30 84 L23 69 Q20 61 26 56 Q32 51 39 57 L31 26 Q29 17 37 15 Q45 13 48 22 L58 53 L68 17 Q71 8 79 10 Q87 12 85 21 L77 56 Q89 53 92 63 Q102 64 101 77 L96 92 Q92 101 83 106 L83 112 L46 112 Z M39 57 L48 72 M77 56 L69 70 M92 63 L84 75',
    };
    var bodyIcons = {
        left: 'M60 14 a10 10 0 1 0 0 20 a10 10 0 1 0 0 -20 M15 44 H80 L83 76 M60 44 V77 L48 106 M60 77 L72 106',
        right: 'M60 14 a10 10 0 1 0 0 20 a10 10 0 1 0 0 -20 M37 76 L40 44 H105 M60 44 V77 L48 106 M60 77 L72 106',
        rotate: 'M60 14 a10 10 0 1 0 0 20 a10 10 0 1 0 0 -20 M18 13 L40 44 H80 L102 13 M60 44 V77 L48 106 M60 77 L72 106',
        drop: 'M60 14 a10 10 0 1 0 0 20 a10 10 0 1 0 0 -20 M51 60 L35 68 L42 44 H78 L85 68 L69 60 M60 44 V77 L48 106 M60 77 L72 106'
    };

    function element(id: string) {
        var node = document.getElementById(id);
        if (!node) throw new Error('缺少游戏元素 #' + id);
        return node;
    }

    function canvasContext(canvas: HTMLCanvasElement) {
        var drawing = canvas.getContext('2d');
        if (!drawing) throw new Error('无法绘制画布 #' + canvas.id);
        return drawing;
    }

    // 实时反馈和操作说明共用同一套静态手势图。
    function paintInput(canvas: HTMLCanvasElement, outline?: string, fill?: CanvasFillRule) {
        var drawing = canvasContext(canvas);
        drawing.setTransform(canvas.width / 120, 0, 0, canvas.height / 120, 0, 0);
        drawing.clearRect(0, 0, 120, 120);
        if (!outline) return;
        drawing.strokeStyle = '#a3f1db';
        drawing.fillStyle = '#183e3b';
        drawing.lineWidth = 3;
        drawing.lineJoin = 'round';
        drawing.lineCap = 'round';
        var path = new Path2D(outline);
        if (fill) drawing.fill(path, fill);
        drawing.stroke(path);
    }

    // 两种模式共享面板和过期定时器，显示时效与动作去重分别管理。
    function renderSkeleton(frame: PoseObserved | GestureObserved | null, remainingMs = 0) {
        cancelGameTimer('SkeletonExpired');
        let points = 0;
        let count = '—';
        if (frame?.type === 'GestureObserved') {
            points = drawTetrisHandSkeletons(skeletonCanvas, frame);
            if (points) count = frame.handSkeletons.length + ' 手 · ' + points + ' 点';
        } else if (frame?.type === 'PoseObserved') {
            points = drawTetrisPoseSkeleton(skeletonCanvas, frame);
            if (points) count = '1 人 · ' + points + ' 点';
        }
        skeletonCanvas.hidden = points === 0;
        skeletonEmpty.hidden = points > 0;
        const message = frame ? '未检测到可见关键点' : '等待' + (mode === 'pose' ? '姿态' : '手势') + '结果';
        if (!points && skeletonEmpty.textContent !== message) skeletonEmpty.textContent = message;
        if (skeletonCount.textContent !== count) skeletonCount.textContent = count;
        if (points) scheduleGameEvent('SkeletonExpired', remainingMs);
    }

    function renderInput(message: string) {
        if (status.textContent !== message) status.textContent = message;
    }

    function applyGesture(input: GestureInput) {
        var action = gestureActions[input.label];
        renderInput(action.text);
        var iconAt = performance.now();
        var captureToIconMs = Date.now() - input.capturedAtMs;
        var traceMove = traceLeft && input.label === 'left';
        var xBefore = traceMove ? game.current.x : undefined;
        var changed = playKey(action.key);
        if (!changed) renderInput(action.text + ' · 受阻');
        var blockReason;
        if (traceMove && !changed) {
            var piece = game.current;
            var atLeftWall = piece.matrix.some(row => row.some((cell, x) => cell && piece.x + x === 0));
            blockReason = atLeftWall ? 'left-wall' : 'occupied-cell';
        }
        console.info('TETRIS_GESTURE_FEEDBACK ' + JSON.stringify({
            sequence: ++gestureSequence, label: input.label, key: action.key, changed: changed,
            captureSessionId: input.captureSessionId, frame: input.frame, mergedOkPair: input.mergedOkPair,
            captureToIconMs: captureToIconMs, captureToActionMs: Date.now() - input.capturedAtMs,
            iconToActionMs: Math.round((performance.now() - iconAt) * 10) / 10,
            xBefore, xAfter: traceMove ? game.current.x : undefined, blockReason
        }));
    }

    function applyPose(label: PoseAction, frame: PoseObserved, source?: PoseDropSource) {
        var actions = {
            left: {key: 'ArrowLeft', text: '左臂平伸 · 左移'},
            right: {key: 'ArrowRight', text: '右臂平伸 · 右移'},
            rotate: {key: 'ArrowUp', text: '双臂举 V · 旋转'},
            drop: {key: 'Enter', text: source === 'squat' ? '浅蹲 · 已落底' : '双手胸前合拢 · 直接落底'}
        };
        var action = actions[label];
        var changed = playKey(action.key);
        if (game.phase === 'running') renderInput(changed ? action.text : '动作已识别 · 棋盘未执行');
        console.info('TETRIS_POSE_FEEDBACK ' + JSON.stringify({
            sequence: ++poseSequence, label, source, key: action.key, changed,
            captureSessionId: frame.captureSessionId, frame: frame.frameId, rpcMs: frame.rpcMs
        }));
        return changed;
    }

    var cell = 28;
    var pixelRatio = 1;
    var storageKey = 'web-tetris-gesture-best';
    var deviceSdk: GameSdk | null = null;
    try {
        game.best = Math.max(0, parseInt(localStorage.getItem(storageKey) || '', 10) || 0);
    } catch (ignore) {}

    function pad(value: number, length: number) {
        return String(value).padStart(length, '0');
    }

    function shade(hex: string, amount: number) {
        var value = parseInt(hex.slice(1), 16);
        var red = Math.max(0, Math.min(255, (value >> 16) + amount));
        var green = Math.max(0, Math.min(255, ((value >> 8) & 255) + amount));
        var blue = Math.max(0, Math.min(255, (value & 255) + amount));
        return 'rgb(' + red + ',' + green + ',' + blue + ')';
    }

    function drawCell(target: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, ghost: boolean) {
        var inset = Math.max(1, Math.round(size * .08));
        if (ghost) {
            target.strokeStyle = color;
            target.globalAlpha = .38;
            target.lineWidth = Math.max(1, Math.round(size * .08));
            target.strokeRect(x * size + inset + .5, y * size + inset + .5,
                size - inset * 2 - 1, size - inset * 2 - 1);
            target.globalAlpha = 1;
            return;
        }
        target.fillStyle = color;
        target.fillRect(x * size + inset, y * size + inset, size - inset * 2, size - inset * 2);
        target.fillStyle = shade(color, 30);
        target.fillRect(x * size + inset, y * size + inset,
            Math.max(2, size - inset * 2), Math.max(2, size * .12));
        target.fillStyle = shade(color, -35);
        target.fillRect(x * size + size - inset - Math.max(2, size * .12), y * size + inset,
            Math.max(2, size * .12), size - inset * 2);
    }

    function drawPiece(target: CanvasRenderingContext2D, piece: Pick<TetrisPiece, 'type' | 'matrix'>,
        size: number, offsetX: number, offsetY: number, ghost: boolean) {
        for (var y = 0; y < piece.matrix.length; y++) {
            for (var x = 0; x < piece.matrix[y].length; x++) {
                if (piece.matrix[y][x]) {
                    drawCell(target, offsetX + x, offsetY + y, size, colors[piece.type], ghost);
                }
            }
        }
    }

    function drawBoard() {
        var width = game.columns * cell;
        var height = game.rows * cell;
        context.clearRect(0, 0, width, height);
        context.fillStyle = '#10182a';
        context.fillRect(0, 0, width, height);
        context.strokeStyle = 'rgba(151, 181, 218, .075)';
        context.lineWidth = 1;
        for (var x = 1; x < game.columns; x++) {
            context.beginPath();
            context.moveTo(x * cell + .5, 0);
            context.lineTo(x * cell + .5, height);
            context.stroke();
        }
        for (var y = 1; y < game.rows; y++) {
            context.beginPath();
            context.moveTo(0, y * cell + .5);
            context.lineTo(width, y * cell + .5);
            context.stroke();
        }
        game.board.forEach(function (row, y) {
            row.forEach(function (type, x) {
                if (type) drawCell(context, x, y, cell, colors[type], false);
            });
        });
        if (game.current) {
            drawPiece(context, game.current, cell, game.current.x, game.ghostY(), true);
            drawPiece(context, game.current, cell, game.current.x, game.current.y, false);
        }
    }

    function drawNext() {
        var width = nextCanvas.width / pixelRatio;
        var height = nextCanvas.height / pixelRatio;
        nextContext.clearRect(0, 0, width, height);
        var matrix = TetrisGame.SHAPES[game.nextType];
        var size = Math.floor(Math.min(24, width / (matrix[0].length + 1), height / (matrix.length + 1)));
        var offsetX = (width / size - matrix[0].length) / 2;
        var offsetY = (height / size - matrix.length) / 2;
        drawPiece(nextContext, {type: game.nextType, matrix: matrix}, size, offsetX, offsetY, false);
    }

    function resize() {
        var availableWidth = Math.max(40, boardSpace.clientWidth - 28);
        var availableHeight = Math.max(160, boardSpace.clientHeight - 28);
        cell = Math.max(4, Math.floor(Math.min(availableWidth / game.columns, availableHeight / game.rows)));
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        var width = game.columns * cell;
        var height = game.rows * cell;
        board.style.width = width + 'px';
        board.style.height = height + 'px';
        board.width = Math.round(width * pixelRatio);
        board.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        var nextWidth = Math.max(90, nextCanvas.clientWidth || 120);
        var nextHeight = Math.max(64, nextCanvas.clientHeight || 84);
        nextCanvas.width = Math.round(nextWidth * pixelRatio);
        nextCanvas.height = Math.round(nextHeight * pixelRatio);
        nextContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        drawBoard();
        drawNext();
    }

    function saveBest() {
        try { localStorage.setItem(storageKey, String(game.best)); } catch (ignore) {}
    }

    function canChooseInput() {
        return !!deviceSdk && runtimeActive && !document.hidden && !leaving &&
            !switchingInput && cameraState !== 'warming';
    }

    function focusInput() {
        (mode === 'gesture' ? gestureButton : poseButton).focus();
    }

    function update() {
        score.textContent = pad(game.score, 6);
        best.textContent = pad(game.best, 6);
        lines.textContent = pad(game.lines, 3);
        level.textContent = String(game.level);
        speed.textContent = game.speed() + ' ms';
        state.textContent = phaseNames[game.phase];
        gestureButton.disabled = poseButton.disabled = resetButton.disabled = !canChooseInput();
        var running = game.phase === 'running';
        gestureButton.textContent = '手势-' + (running && mode === 'gesture' ? '停止' : '开始');
        poseButton.textContent = '人体姿态-' + (running && mode === 'pose' ? '停止' : '开始');
        gestureButton.setAttribute('data-selected', String(mode === 'gesture'));
        poseButton.setAttribute('data-selected', String(mode === 'pose'));
        gestureGuide.hidden = mode !== 'gesture';
        bodyGuide.hidden = mode !== 'pose';
        const title = mode === 'pose' ? '关键点骨架' : '手部关键点';
        if (skeletonTitle.textContent !== title) skeletonTitle.textContent = title;
        overlay.hidden = game.phase === 'running';
        if (game.phase === 'ready') {
            overlayTitle.textContent = '俄罗斯方块';
            overlayHint.textContent = '选择「手势-开始」或「人体姿态-开始」';
        } else if (game.phase === 'paused') {
            overlayTitle.textContent = '已暂停';
            overlayHint.textContent = '选择控制方式继续';
        } else if (game.phase === 'gameover') {
            overlayTitle.textContent = '游戏结束';
            overlayHint.textContent = '选择「重新开始」再来一局';
        }
        if (game.phase !== 'running' && cameraState !== 'ready') {
            overlayHint.textContent = cameraState === 'unavailable'
                ? '可切换控制方式，或选择「重新开始」重试' : '相机准备好后可开始';
        }
        saveBest();
        drawBoard();
        drawNext();
    }

    function cancelGameTimer(type: GameTimer) {
        var handle = gameTimers[type];
        if (handle === undefined) return;
        delete gameTimers[type];
        tasks.clearTimeout(handle);
    }

    function stopTimers() {
        cancelGameTimer('GravityDue');
        controls[mode].stop();
        renderSkeleton(null);
    }

    function scheduleGameEvent(type: GameTimer, delay: number) {
        cancelGameTimer(type);
        var handle = tasks.timeout(function () {
            if (gameTimers[type] !== handle) return;
            delete gameTimers[type];
            dispatch({type: type});
        }, delay);
        gameTimers[type] = handle;
    }

    function scheduleGravity() {
        if (game.phase === 'running') scheduleGameEvent('GravityDue', game.speed());
    }

    // 两个采集器用自己的请求代次丢弃旧回包，页面再按当前模式过滤事件。
    function onCameraEvent(source: InputMode, event: CameraEvent) {
        if (mode === source && !switchingInput && runtimeActive && !leaving) dispatch(event);
    }

    // 所有入口同步交给执行状态机，定时器只发事件。
    function dispatch(event: GameEvent) {
        switch (event.type) {
        case 'GestureObserved':
            if (mode === 'gesture') gestureControl.observe(event, game.phase === 'running');
            break;
        case 'PoseObserved':
            if (mode === 'pose') poseControl.observe(event, game.phase === 'running');
            break;
        case 'SelectInput':
            void selectInput(event.mode);
            break;
        case 'KeyPressed':
            handleKey(event.key, event.source);
            break;
        case 'Reset':
            reset();
            break;
        case 'PageState':
            onState(event.state);
            break;
        case 'CameraProgress':
            if (cameraState === 'warming') renderInput(event.message);
            break;
        case 'CameraFault':
            cameraState = 'unavailable';
            controls[mode].clearFrame();
            renderSkeleton(null);
            renderInput(event.message);
            update();
            break;
        case 'CameraReady':
            cameraReady(event);
            break;
        case 'GravityDue':
            if (game.phase === 'running') {
                game.step();
                finishAction();
                scheduleGravity();
            }
            break;
        case 'GestureCooldownDue':
            gestureControl.endGestureCooldown();
            break;
        case 'GestureExpired':
            if (game.phase === 'running') gestureControl.expireGesture();
            break;
        case 'PoseCooldownDue':
            poseControl.endCooldown();
            break;
        case 'PoseExpired':
            if (game.phase === 'running') poseControl.expire();
            break;
        case 'SkeletonExpired':
            renderSkeleton(null);
            break;
        }
    }

    function finishAction() {
        update();
        if (game.phase === 'gameover') {
            stopTimers();
            cameras[mode].suspend();
            if (cameraState === 'ready') renderInput('游戏结束 · 相机已就绪');
        }
    }

    function stopCamera(message: string) {
        ++cameraGeneration;
        if (cameraState !== 'connecting') cameraState = deviceSdk ? 'idle' : 'unavailable';
        controls[mode].clearFrame();
        renderInput(message);
        return cameras[mode].stop();
    }

    // 等到首个合格的 SDK 响应后才开始计分和自动下落。
    async function warmCamera(start = false) {
        if (cameraState === 'ready' || cameraState === 'warming' ||
                switchingInput || !runtimeActive || document.hidden || leaving) return;
        var current = ++cameraGeneration;
        cameraState = 'warming';
        renderInput('正在初始化' + modeNames[mode] + '识别');
        update();
        var ready = await cameras[mode].start(deviceSdk);
        dispatch({type: 'CameraReady', generation: current, ready, start});
    }

    function cameraReady(event: Extract<GameEvent, {type: 'CameraReady'}>) {
        if (cameraGeneration !== event.generation) return;
        var ready = event.ready;
        cameraState = ready ? 'ready' : 'unavailable';
        if (ready) {
            cameras[mode].suspend();
            renderInput(modeNames[mode] + '已就绪');
            if (event.start && game.phase !== 'running') {
                beginGame();
                focusInput();
                return;
            }
        }
        update();
        if (canChooseInput()) focusInput();
    }

    // 暂停同一局，等待旧采集器排空并释放租约，再启动新模式。
    async function selectInput(next: InputMode) {
        if (!canChooseInput()) return;
        if (next === mode) {
            if (game.phase === 'running' || cameraState === 'ready') toggle();
            else await warmCamera(true);
            return;
        }
        if (game.phase === 'running') game.pause();
        stopTimers();
        controls[mode].clearFrame();
        var current = ++cameraGeneration;
        switchingInput = true;
        cameraState = 'idle';
        renderInput('正在切换到' + modeNames[next]);
        update();

        var released = await cameras[mode].stop(null, true);
        switchingInput = false;
        if (cameraGeneration !== current) {
            update();
            prepareReadyPage();
            return;
        }
        if (!released) {
            cameraState = 'unavailable';
            renderInput('相机释放未确认 · 可再次选择控制方式重试');
            update();
            focusInput();
            return;
        }
        mode = next;
        renderSkeleton(null);
        await warmCamera(true);
    }

    function reset() {
        if (!canChooseInput()) return;
        stopTimers();
        game.reset();
        if (cameraState === 'ready') {
            cameras[mode].suspend();
            beginGame();
            focusInput();
        } else {
            void warmCamera(true);
        }
    }

    function beginGame() {
        game.toggle();
        controls[mode].begin();
        update();
        scheduleGravity();
        cameras[mode].resume();
    }

    function toggle() {
        if (switchingInput || !runtimeActive || document.hidden || leaving) return;
        if (game.phase === 'running') {
            stopTimers();
            game.pause();
            cameras[mode].suspend();
            if (cameraState === 'ready') renderInput('已暂停 · 相机已就绪');
            update();
            focusInput();
        } else if (cameraState === 'ready') {
            beginGame();
        }
    }

    function playKey(key: string) {
        if (game.phase !== 'running') return false;
        var changed = false;
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
            changed = game.move(key === 'ArrowLeft' ? -1 : 1, 0);
        } else if (key === 'ArrowUp') {
            changed = game.rotate();
        } else if (key === 'ArrowDown') {
            changed = game.softDrop();
        } else if (key === 'Enter') {
            changed = game.hardDrop();
        }
        if (changed) finishAction();
        return changed;
    }

    // 同一按键可能同时到达 WebChannel 和 DOM。只过滤跨通道重复。
    function handleKey(key: string, source: KeySource) {
        if (!key) return;
        var now = performance.now();
        if (lastKey && lastKey.key === key && lastKey.source !== source && now - lastKey.at < 100) return;
        lastKey = {key: key, source: source, at: now};
        if (key === 'Home' || key === 'Back') {
            leave();
        } else if (key === 'PlaceConfirm' || key === ' ') {
            toggle();
        } else if (game.phase === 'running') {
            if (key === 'Enter' || /^Arrow(Left|Right|Up|Down)$/.test(key)) {
                controls[mode].prioritizeKeyboard(now);
                if (!skeletonCanvas.hidden) renderInput('按键控制中');
                playKey(key);
            }
        } else if (/^Arrow(Left|Right|Up|Down)$/.test(key)) {
            var activeButtons = buttons.filter(button => !button.disabled);
            var index = activeButtons.indexOf(document.activeElement as HTMLButtonElement);
            var delta = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
            if (activeButtons.length) {
                activeButtons[index < 0 ? 0 : (index + delta + activeButtons.length) % activeButtons.length].focus();
            }
        } else if (key === 'Enter') {
            var focused = document.activeElement;
            if (buttons.indexOf(focused as HTMLButtonElement) >= 0) (focused as HTMLButtonElement).click();
            else toggle();
        }
    }

    // 检测调用会借用相机；结束该调用并收到释放回执后才请求离开。
    async function leave() {
        if (leaving) return;
        leaving = true;
        stopTimers();
        game.pause();
        ++cameraGeneration;
        if (cameraState !== 'connecting') cameraState = 'idle';
        controls[mode].clearFrame();
        update();
        renderInput('正在返回桌面');
        let returned = false;
        try {
            var clean = await cameras[mode].stop(null, true);
            if (!clean) {
                cameraState = 'unavailable';
                renderInput('相机释放未确认 · 可再次按 Home 或选择控制方式重试');
                return;
            }
            returned = !!deviceSdk && await deviceSdk.navigation.showLauncher();
            if (!returned) {
                renderInput('返回桌面未确认 · 可再次按 Home');
            }
        } catch (error) {
            renderInput('返回桌面失败 · ' + (gestureErrorField(error, 'code') || gestureErrorField(error, 'message')));
        } finally {
            leaving = false;
            if (!returned && runtimeActive) {
                update();
                if (canChooseInput()) focusInput();
            }
        }
    }

    function prepareReadyPage() {
        if (deviceSdk && cameraState === 'idle') warmCamera();
    }

    function onState(next: string) {
        if (next === 'foreground' || next === 'active') {
            runtimeActive = true;
            prepareReadyPage();
        }
        else if (['background', 'inactive', 'stopping', 'stopped', 'shutdown'].includes(next)) {
            if (!runtimeActive) return;
            runtimeActive = false;
            stopTimers();
            game.pause();
            stopCamera('页面已暂停');
            update();
        }
    }

    tasks.listen(window, 'keydown', function (event) {
        var key = event.key;
        if (event.code === 'Space' || key === 'Spacebar') key = ' ';
        if (key === 'Escape' || key === 'Backspace') key = 'Back';
        if (/^Arrow(Left|Right|Up|Down)$/.test(key) || ['Enter', ' ', 'Back', 'Home'].includes(key)) {
            event.preventDefault();
            if (!event.repeat) dispatch({type: 'KeyPressed', key: key, source: 'dom'});
        }
    });
    tasks.listen(resetButton, 'click', function () { dispatch({type: 'Reset'}); });
    tasks.listen(gestureButton, 'click', () => dispatch({type: 'SelectInput', mode: 'gesture'}));
    tasks.listen(poseButton, 'click', () => dispatch({type: 'SelectInput', mode: 'pose'}));
    tasks.listen(window, 'resize', resize);
    tasks.listen(document, 'visibilitychange', function () {
        dispatch({type: 'PageState', state: document.hidden ? 'background' : 'foreground'});
    });
    tasks.listen(window, 'pagehide', function () { dispatch({type: 'PageState', state: 'shutdown'}); });

    AppLifecycle.connect({
        onKey: function (key) { dispatch({type: 'KeyPressed', key: key, source: 'sdk'}); },
        onState: function (next) { dispatch({type: 'PageState', state: next}); },
        orderlyHome: true
    }).then(function (sdk) {
        deviceSdk = sdk;
        cameraState = 'idle';
        prepareReadyPage();
    }).catch(function () {
        cameraState = 'unavailable';
        renderInput('相机不可用');
        update();
    });

    document.querySelectorAll<HTMLCanvasElement>('.gesture-guide canvas[data-pose]').forEach(function (canvas) {
        const label = canvas.getAttribute('data-pose') as GestureAction;
        paintInput(canvas, poseIcons[label], label === 'ok' ? 'evenodd' : 'nonzero');
    });
    document.querySelectorAll<HTMLCanvasElement>('.gesture-guide canvas[data-body]').forEach(function (canvas) {
        paintInput(canvas, bodyIcons[canvas.getAttribute('data-body') as PoseAction]);
    });
    resize();
    update();
}());
