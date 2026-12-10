/** 方块规则与公共生命周期脚本在浏览器中提供的接口。 */
type TetrisPieceType = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';
interface TetrisPiece {
    type: TetrisPieceType;
    matrix: number[][];
    x: number;
    y: number;
}

declare class TetrisGame {
    constructor(columns?: number, rows?: number);
    static SHAPES: Record<TetrisPieceType, number[][]>;
    readonly columns: number;
    readonly rows: number;
    readonly board: (TetrisPieceType | '')[][];
    readonly current: TetrisPiece;
    readonly nextType: TetrisPieceType;
    readonly phase: 'ready' | 'running' | 'paused' | 'gameover';
    readonly score: number;
    readonly lines: number;
    readonly level: number;
    best: number;
    speed(): number;
    ghostY(): number;
    move(x: number, y: number): boolean;
    rotate(): boolean;
    softDrop(): boolean;
    hardDrop(): boolean;
    step(): boolean;
    pause(): void;
    toggle(): void;
    reset(): void;
}

interface PageTasks {
    timeout(callback: () => void, delay: number): number | null;
    clearTimeout(handle: number | null): void;
    listen(target: Window, type: 'keydown', callback: (event: KeyboardEvent) => void): void;
    listen(target: EventTarget, type: string, callback: () => void): void;
}

interface CameraSdk {
    device: {getCapabilities(): Promise<unknown>};
    invoke(method: string, params: Record<string, string | boolean | number>): Promise<unknown>;
}

interface GameSdk extends CameraSdk {
    navigation: {showLauncher(): Promise<boolean>};
}

declare const AppLifecycle: {
    page(): PageTasks;
    connect(options: {
        onKey(key: string): void;
        onState(state: string): void;
        orderlyHome: boolean;
    }): Promise<GameSdk>;
};
