/** 应用内部设备端口类型；由 device-sdk.ts 适配当前 DeviceSdk，不是公共 SDK 副本。 */
export type R4Platform = "r4-linux" | "windows" | "macos" | "ubuntu";
export type R4RuntimeMode = "local" | "mock" | "remote";
export type R4CoordinateFrame = "board" | "robot";
export type R4CoordinateUnit = "grid" | "meter";
export type R4ArmState = "idle" | "moving" | "error" | "offline" | "unknown";

export type R4ErrorCode =
    | "INVALID_ARGUMENT"
    | "NOT_SUPPORTED"
    | "UNAVAILABLE"
    | "BUSY"
    | "TIMEOUT"
    | "PERMISSION_DENIED"
    | "DEVICE_ERROR"
    | "CANCELLED"
    | "INTERNAL";

export interface R4SdkError extends Error {
    code: R4ErrorCode;
    retryable: boolean;
    nativeCode?: number;
}

export interface R4Position {
    frame: R4CoordinateFrame;
    unit: R4CoordinateUnit;
    x: number;
    y: number;
}

export interface R4Capabilities {
    sdkVersion: string;
    platform: R4Platform;
    runtimeMode: R4RuntimeMode;
    capabilities: R4Capability[];
}

export interface R4Capability {
    name: string;
    version: string;
    available: boolean;
    options?: Record<string, unknown>;
    actions?: string[];
}

export interface R4ArmStatus {
    connected: boolean;
    state: R4ArmState;
    nativeStatus?: number;
    position?: R4Position;
    board?: { mode: number; xMin: number; xMax: number; yMin: number; yMax: number };
    /** 机器人内置取放适配快照；调用方不管理 mode、毫米比例或标定文件。 */
    worldTransfer?: {
        available: boolean;
        adapterId: string;
        robotGeometryId: string;
        frame: "arm-world";
        unit: "mm";
        destinationRegion: "discard-left" | "discard-right" | "board-interior";
        destinationRegions?: Array<"discard-left" | "discard-right" | "board-interior">;
        physicalTransferVerified: false;
        nativeReachabilityCheck: true;
        /** 服务端实际取放速度；旧版本可能不公告，本 App 发送前要求 15/1。 */
        speed?: number;
        pickSpeed?: number;
        reason: string;
    };
}

export interface R4DeviceApi {
    getCapabilities(): Promise<R4Capabilities>;
}

export interface R4DisplayInfo {
    logicalWidth: number;
    logicalHeight: number;
    pixelWidth: number;
    pixelHeight: number;
    rotation: 0 | 90 | 180 | 270;
    devicePixelRatio: number;
    safeArea: { top: number; right: number; bottom: number; left: number };
}

export interface R4DisplayApi {
    getInfo(): Promise<R4DisplayInfo>;
}

export interface R4LetterTile {
    id: string;
    letter: string;
    confidence: number;
    centerX: number;
    centerY: number;
    zone: "word" | "game" | "bank";
    order?: number;
    /** 坐标归一化到 libVision 棋盘投正图。 */
    projectedBox?: { x: number; y: number; width: number; height: number };
    boardPosition: R4Position;
    [key: string]: unknown;
}

/** CV 返回平面估计；与 MCU board/grid 动作空间不同，不授予运动资格。 */
export interface R4PlanarPosition {
    mappingId: string;
    projectedPixel: [number, number];
    visionGrid: [number, number];
    armGrid: [number, number];
    visionWorld: { frame: "vision-world"; unit: "mm"; x: number; y: number; z: number };
    armWorld: { frame: "arm-world"; unit: "mm"; x: number; y: number; z: number };
    outsideBoard: boolean;
    motionEligible: false;
}
/** 不透明映射身份；标定、比例和内置文件由机器人维护。 */
export interface R4ProjectionMapping {
    id: string;
    inputFrame: "projected-pixel";
    plane: "board";
    heightMm: number;
    motionEligible: false;
}
/** 保留旧 Service 的宽松原始检测结构，新增坐标字段可选。 */
export interface R4PlanarDetection {
    planarPosition?: R4PlanarPosition;
    positionError?: string;
    [key: string]: unknown;
}
/** 已知字母候选结构；旧 Service 可不返回平面坐标。 */
export interface R4ProjectedLetter extends R4PlanarDetection {
    letter: string;
    confidence: number;
    centerX: number;
    centerY: number;
    projectedBox: { x: number; y: number; width: number; height: number };
    planarPosition?: R4PlanarPosition;
    positionError?: string;
    [key: string]: unknown;
}
/** 四区候选包含同一次转换；detectionIndex 只标识当前帧的原始检测。 */
export interface R4ZoneLetter extends R4ProjectedLetter {
    letter: string;
    confidence: number;
    centerX: number;
    centerY: number;
    projectedBox: { x: number; y: number; width: number; height: number };
    detectionIndex: number;
    region: "word-game" | "wait-game" | "discard-left" | "discard-right" | "boundary" | "outside";
    [key: string]: unknown;
}
export type R4LetterZones = Record<R4ZoneLetter["region"], R4ZoneLetter[]>;

export interface R4VisionApi {
    observeLetters(options: { camera: "board-left"; detectHand?: boolean; letterRegion?: "full-frame" | "game-zone"; handRegion?: "board" | "game-zone" | "word-zone" | "wait-zone" },
        skipPagesWhenHandPresent?: boolean): Promise<{
        observationId?: string;
        capturedAtMs: number;
        /** 本帧匹配区域配置的处理是否完整；不证明无漏检，库存仍须现场核对。 */
        boardComplete: boolean;
        handPresent: boolean;
        handConfidence: number;
        handRegions: Array<{ x: number; y: number; width: number; height: number }>;
        sceneMotion: number;
        /** game-zones 下只统计 word-game、wait-game 最低分；空游戏区为 0。 */
        recognitionConfidence: number;
        /** 本帧检测质量、分区及手掌检查是否通过；不授权机械臂动作。 */
        recognitionTrusted: boolean;
        observationIssues?: string[];
        letters: R4LetterTile[];
        gameTiles: R4LetterTile[];
        bankTiles: R4LetterTile[];
        hands: Array<Record<string, unknown>>;
        palmInferenceMs: number;
        tileInferenceMs: number;
        /** 单调时钟阶段耗时；transportMs 为 PC Remote 残差，包含维护通道开销。 */
        timings?: {captureMs?: number; projectionMs?: number; detectionMs?: number; postprocessMs?: number; serviceMs?: number; transportMs?: number};
        /** game-zones 使用 zones；旧 board-only 使用兼容的 gameTiles。 */
        scope?: "board-only" | "game-zones";
        coordinateFrame?: "projected-normalized";
        zones?: R4LetterZones;
        gameZone?: { profile: string; geometryVerified: boolean; pixelRect: [number, number, number, number] };
        letterScope?: "full-frame" | "game-zone";
        letterPixelRect?: [number, number, number, number];
        handChecked?: boolean;
        handScope?: "board" | "game-zone" | "word-zone" | "wait-zone";
        handPixelRect?: [number, number, number, number];
        projectedLetters?: R4PlanarDetection[];
        projection?: { name?: string; camera?: "board-left"; width: number; height: number; mapping?: R4ProjectionMapping };
        palmProjection?: Record<string, unknown>;
    }>;

}

export interface R4ArmApi {
    getStatus(): Promise<R4ArmStatus>;
    setBoardMode(options: { boardMode: number; confirm: true }): Promise<{ completed: boolean; board: { mode: number } }>;
    home(): Promise<{ completed: boolean }>;
    resetJoint(): Promise<{ completed: boolean; state: 'ready' }>;
    /** 单块复合取放；完成回执仍须用新观察帧核对实体牌。 */
    transferPiece(options: {
        frame: "board";
        boardMode: number;
        from: { x: number; y: number };
        to: { x: number; y: number };
    } | {
        /** 机器人侧适配当前 MCU 模式，坐标为 arm-world/mm。 */
        frame: "arm-world";
        adapterId: string;
        from: { x: number; y: number };
        to: { x: number; y: number };
    }): Promise<{ completed: boolean; verification: "required" }>;
}

export interface R4AudioApi {
    play(options: { uri: string; volume?: number }): Promise<{ completed: boolean }>;
}

export interface R4PreferenceConnection {
    device: R4DeviceApi;
    invoke(method: 'storage.getRecord' | 'storage.putRecord', params: object): Promise<unknown>;
}

export interface R4Sdk {
    preferences?: R4PreferenceConnection;
    navigation?: { showLauncher(): Promise<boolean> };
    device: R4DeviceApi;
    display: R4DisplayApi;
    vision: R4VisionApi;
    audio: R4AudioApi;

}
