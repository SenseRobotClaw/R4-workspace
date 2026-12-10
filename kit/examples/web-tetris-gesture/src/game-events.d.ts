/** 游戏内部事件与手势控制契约。 */

type GestureAction = 'left' | 'right' | 'peace' | 'ok';
type PalmBox = [left: number, top: number, right: number, bottom: number];
type ClassifiedHand = {label: string; score: number; box: PalmBox; playerX: number};
type DetectedHand = ClassifiedHand | {label: null; score: 0; box: null; playerX: null};
type HandPoint = [x: number, y: number];

interface GestureObserved {
    type: 'GestureObserved';
    captureSessionId: number;
    frameId: number;
    capturedAtMs: number;
    detections: DetectedHand[];
    handSkeletons: (HandPoint | null)[][];
    playerXDirection: PlayerXDirection;
    width: number;
    height: number;
    inferenceMs: number;
    rpcMs: number;
}

type PoseAction = 'left' | 'right' | 'rotate' | 'drop';
type PoseDropSource = 'clasp' | 'squat';
type PlayerXDirection = 1 | -1;
type PosePoint = [x: number, y: number, score: number];
interface PosePerson {
    score: number;
    keypoints: (PosePoint | null)[];
}

interface PoseObserved {
    type: 'PoseObserved';
    captureSessionId: string;
    frameId: number;
    capturedAtMs: number;
    capturedMonotonicMs: number;
    people: PosePerson[];
    width: number;
    height: number;
    rpcMs: number;
    playerXDirection: PlayerXDirection;
}

type InputMode = 'gesture' | 'pose';
type PoseTimer = 'PoseCooldownDue' | 'PoseExpired';
type CameraEvent = GestureObserved | PoseObserved | {type: 'CameraProgress' | 'CameraFault'; message: string};
type GestureTimer = 'GestureCooldownDue' | 'GestureExpired';
type GameTimer = 'GravityDue' | 'SkeletonExpired' | GestureTimer | PoseTimer;
type KeySource = 'dom' | 'sdk';
type GameEvent =
    | CameraEvent
    | {type: 'CameraReady'; generation: number; ready: boolean; start: boolean}
    | {type: 'SelectInput'; mode: InputMode}
    | {type: 'KeyPressed'; key: string; source: KeySource}
    | {type: 'PageState'; state: string}
    | {type: 'Reset' | GameTimer};

interface GestureInput {
    label: GestureAction;
    capturedAtMs: number;
    captureSessionId: number;
    frame: number;
    mergedOkPair: boolean;
}

interface GestureControlPorts {
    traceLeft?: boolean;
    render(message: string, label?: GestureAction): void;
    renderSkeleton?(frame: GestureObserved | null, remainingMs?: number): void;
    isShowing(message: string): boolean;
    apply(input: GestureInput): void;
    hasTimer(type: GestureTimer): boolean;
    scheduleTimer(type: GestureTimer, delay: number): void;
    cancelTimer(type: GestureTimer): void;
}
