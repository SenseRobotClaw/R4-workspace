/* 根据 21 个二维关键点评估手型。结果只用于本轮对比日志。 */
const TetrisGestureRules = (function () {
    type Shape = 'palm' | 'scissors' | 'ok' | 'fist';
    type Finger = 'straight' | 'curled' | 'uncertain';
    const distance = (a: HandPoint, b: HandPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const rounded = (value: number) => Math.round(value * 100) / 100;
    const extendedJoint = Math.cos(155 * Math.PI / 180);
    const curledJoint = Math.cos(130 * Math.PI / 180);
    const sdkShapes: Readonly<Partial<Record<string, Shape>>> = {
        paper: 'palm', stop: 'palm', four: 'palm', scissors: 'scissors', ok: 'ok', rock: 'fist'
    };

    function jointCosine(a: HandPoint, b: HandPoint, c: HandPoint) {
        const product = distance(a, b) * distance(b, c);
        return product ? ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / product : NaN;
    }

    // 使用关节弯曲和指尖相对指根的伸展量，避免仅靠图像纵坐标判断。
    function finger(points: HandPoint[], base: number, palmScale: number): Finger {
        const start = points[base], middle = points[base + 1], distal = points[base + 2], tip = points[base + 3];
        const segments = [distance(start, middle), distance(middle, distal), distance(distal, tip)];
        if (segments.some(length => length < palmScale * 0.035)) return 'uncertain';
        const reach = distance(start, tip) / (segments[0] + segments[1] + segments[2]);
        const bend = jointCosine(start, middle, distal);
        if (bend <= extendedJoint && reach >= 0.88) return 'straight';
        if (bend >= curledJoint && reach <= 0.82) return 'curled';
        return 'uncertain';
    }

    function classify(landmarks: (HandPoint | null)[]) {
        if (landmarks.length !== 21 || landmarks.some(point => !point || !point.every(Number.isFinite))) {
            return {shape: null, reason: 'missing-points'};
        }
        const p = landmarks as HandPoint[];
        const width = distance(p[5], p[17]);
        const length = distance(p[0], p[9]);
        const scale = Math.max(width, length);
        if (scale < 12 || Math.min(width, length) < scale * 0.35) {
            return {shape: null, reason: 'palm-not-clear'};
        }
        const fingers = [5, 9, 13, 17].map(base => finger(p, base, scale));
        const [index, middle, ring, pinkie] = fingers;
        const pinch = distance(p[4], p[8]) / scale;
        const spread = distance(p[8], p[12]) / scale;
        const thumbSpread = distance(p[4], p[5]) / scale;
        let shape: Shape | null = null;
        if (pinch <= 0.20 && index !== 'straight' && middle === 'straight'
                && ring === 'straight' && pinkie === 'straight') shape = 'ok';
        else if (fingers.every(value => value === 'straight') && thumbSpread >= 0.46) shape = 'palm';
        else if (index === 'straight' && middle === 'straight' && ring === 'curled'
                && pinkie === 'curled' && spread >= 0.22) shape = 'scissors';
        else if (fingers.every(value => value === 'curled') && thumbSpread <= 0.34) shape = 'fist';
        return {shape, reason: shape ? 'matched' : 'uncertain', fingers,
            pinch: rounded(pinch), thumbSpread: rounded(thumbSpread), spread: rounded(spread)};
    }

    // 同一会话记录每次标签变化。稳定手型每秒记录一次，附带该组已比较的帧数。
    function createComparison(write: (message: string) => void) {
        let previousSession = -1;
        let previousLabels = '';
        let lastLogged = 0;
        let frames = 0;
        function observe(frame: GestureObserved, sdkHands: {label: string | null; score: number}[]) {
            const hands = sdkHands.map(({label, score}, index) => {
                const app = classify(frame.handSkeletons[index]);
                const sdkShape = label ? sdkShapes[label] ?? null : null;
                return {sdkLabel: label, sdkShape, score, ...app,
                    agrees: app.shape && sdkShape ? app.shape === sdkShape : null};
            });
            const labels = hands.map(hand => [hand.sdkLabel, hand.shape, hand.reason].join('/')).join(',');
            const now = performance.now();
            ++frames;
            if (frame.captureSessionId === previousSession && labels === previousLabels && now - lastLogged < 1000) return;
            const record = {
                captureSessionId: frame.captureSessionId, frame: frame.frameId, capturedAtMs: frame.capturedAtMs,
                handCount: hands.length, framesSinceLog: frame.captureSessionId === previousSession ? frames : 1
            };
            // Runtime 会截断过长的控制台消息。每条只记录一只手的指标。
            if (!hands.length) write('TETRIS_GESTURE_COMPARE ' + JSON.stringify({...record, hands: []}));
            hands.forEach((hand, handIndex) => write('TETRIS_GESTURE_COMPARE '
                + JSON.stringify({...record, handIndex, hands: [hand]})));
            previousSession = frame.captureSessionId;
            previousLabels = labels;
            lastLogged = now;
            frames = 0;
        }
        return {observe};
    }

    return {classify, createComparison};
}());
