/* 将人体和手部结果绘制到同一个骨架面板。 */
const tetrisSkeletonEdges = [[0, 1], [0, 2], [1, 3], [2, 4], [5, 6], [5, 7], [7, 9],
    [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];
const tetrisHandEdges = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];

function drawTetrisPoseSkeleton(canvas: HTMLCanvasElement, frame: PoseObserved) {
    const eligible = TetrisArmActions.eligiblePeople(frame.people);
    const player = TetrisArmActions.selectPlayer(eligible, frame.width);
    if (!player) return 0;

    const points = player.keypoints.map(point => point && point[2] >= 0.35 ? point : null);
    return drawTetrisSkeletons(canvas, [points], tetrisSkeletonEdges,
        {x: 0, y: 0, width: frame.width, height: frame.height}, frame.playerXDirection,
        index => index === 0 ? '#f2f6fa' : index % 2 ? '#53e6df' : '#ffcf55');
}

// 用所有有效手的外接框适配面板，保留两只手的相对位置。
function drawTetrisHandSkeletons(canvas: HTMLCanvasElement, frame: GestureObserved) {
    const points: HandPoint[] = [];
    for (const hand of frame.handSkeletons) {
        for (const point of hand) if (point) points.push(point);
    }
    if (!points.length) return 0;
    const xs = points.map(point => point[0]);
    const ys = points.map(point => point[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - x);
    const height = Math.max(1, Math.max(...ys) - y);
    const padding = Math.max(12, 0.12 * Math.max(width, height));
    return drawTetrisSkeletons(canvas, frame.handSkeletons, tetrisHandEdges,
        {x: x - padding, y: y - padding, width: width + 2 * padding, height: height + 2 * padding},
        frame.playerXDirection, index => index && index % 4 === 0 ? '#ffcf55' : '#53e6df');
}

function drawTetrisSkeletons(canvas: HTMLCanvasElement, skeletons: readonly (HandPoint | PosePoint | null)[][],
    edges: number[][], bounds: {x: number; y: number; width: number; height: number},
    direction: PlayerXDirection, color: (index: number) => string) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const {width, height} = canvas;
    const scale = Math.min((width - 16) / bounds.width, (height - 16) / bounds.height);
    const horizontal = direction * scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(horizontal, 0, 0, scale,
        (width - horizontal * bounds.width) / 2 - horizontal * bounds.x,
        (height - scale * bounds.height) / 2 - scale * bounds.y);

    ctx.lineCap = 'round';
    ctx.lineWidth = 2.3 / scale;
    ctx.strokeStyle = '#f2f6fa';
    ctx.beginPath();
    for (const points of skeletons) {
        for (const [a, b] of edges) {
            const left = points[a], right = points[b];
            if (!left || !right) continue;
            ctx.moveTo(left[0], left[1]);
            ctx.lineTo(right[0], right[1]);
        }
    }
    ctx.stroke();

    let visible = 0;
    for (const points of skeletons) {
        points.forEach((point, index) => {
            if (!point) return;
            ctx.fillStyle = color(index);
            ctx.beginPath();
            ctx.arc(point[0], point[1], 2.9 / scale, 0, Math.PI * 2);
            ctx.fill();
            ++visible;
        });
    }
    return visible;
}
