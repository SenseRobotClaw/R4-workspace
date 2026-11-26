/** Survival 扩展端口：可信游戏帧与只读区域候选分开，图像坐标不授权运动。 */
export type GameRegion = 'word-game' | 'wait-game';
export type DiscardRegion = 'discard-left' | 'discard-right';
/** 平面诊断估计与 MCU 命令坐标分开，始终不授予运动资格。 */
export interface PlanarPosition {
  mappingId: string; projectedPixel: [number, number];
  visionGrid: [number, number]; armGrid: [number, number];
  visionWorld: { frame: 'vision-world'; unit: 'mm'; x: number; y: number; z: number };
  armWorld: { frame: 'arm-world'; unit: 'mm'; x: number; y: number; z: number };
  outsideBoard: boolean; motionEligible: false;
}
export interface ObservationTile {
  id?: string; letter: string; x: number; y: number;
  centerX?: number; centerY?: number; zone?: string; order?: number;
  detectionIndex?: number; planarPosition?: PlanarPosition;
  region?: GameRegion; boardPosition?: { y: number };
}
/** 图像区域候选只记录当前帧索引；保留原始框便于现场检查。 */
export interface ZoneCandidate {
  letter: string; confidence: number; centerX: number; centerY: number;
  projectedBox: { x: number; y: number; width: number; height: number };
  detectionIndex: number;
  planarPosition?: PlanarPosition;
  positionError?: string;
  region: 'word-game' | 'wait-game' | 'discard-left' | 'discard-right' | 'boundary' | 'outside';
}
export type LetterZones = Record<ZoneCandidate['region'], readonly ZoneCandidate[]>;

export type FeatureResult<T> =
  | { kind: 'available'; value: T }
  | { kind: 'unavailable'; reason: string; code?: 'HAND_PRESENT' };

// 未知结果保留诊断；串行 Home 恢复有完成证据后，仍需新帧核验取放。
export type MotionResult<T> = FeatureResult<T> | { kind: 'outcome-unknown'; reason: string };

export interface BoardObservation {
  /** 插件生成的观察身份，用于同帧诊断。 */
  observationId?: string;
  /** 四区只读候选；game-observation 坐标仅用于比较，不是机械臂位置。 */
  zones?: LetterZones;
  coordinateFrame?: "game-observation";
  layout?: 'survival-zones-v1';
  tileIdScope?: 'frame' | 'stable';
  letterScope?: 'full-frame' | 'game-zone';
  letterPixelRect?: [number, number, number, number];
  handChecked?: boolean;
  handScope?: 'board' | 'game-zone';
  handPixelRect?: [number, number, number, number];
  projection?: { width: number; height: number; mapping?: {
    id: string; inputFrame: 'projected-pixel'; plane: 'board'; heightMm: number; motionEligible: false;
  } };
  gameZone?: { profile: string; pixelRect: [number, number, number, number]; geometryVerified: boolean };
  recognitionTrusted?: boolean;
  recognitionConfidence?: number;
  /** 本次服务端质量检查失败原因；不使用历史验收状态代替观察事实。 */
  observationIssues?: readonly string[];
  handPresent?: boolean;
  sceneMotion?: number;
  capturedAtMs?: number;
  boardComplete?: boolean;
  tiles: readonly ObservationTile[];
  /** 本局库存只包括中央上下两区；弃牌候选保留在 zones 中。 */
  gameTiles?: readonly ObservationTile[];
}
/** 取放只接受当前 arm-world 毫米来源和显式目标区域。 */
export interface TileTransfer {
  frame: 'arm-world'; from: { x: number; y: number }; to: { x: number; y: number };
  capturedAtMs: number; destinationRegion: DiscardRegion | 'wait-game';
}

/** unavailable 表示未发送；motion-recovered 仅证明异常后归位和状态恢复，取放结果仍需新帧核验。 */
export type TransferResult = MotionResult<{ verification: 'required' }>
  | { kind: 'motion-recovered'; reason: string };

export interface SurvivalExtensionPort {
  observeLetters(): Promise<FeatureResult<BoardObservation>>;
  /** 应用端口：从当前帧选择来源并请求平台目的点，不发动作、不自算标定。 */
  planTransfer?(frame: BoardObservation, source: ObservationTile, destination: DiscardRegion | 'wait-game'): Promise<FeatureResult<TileTransfer>>;
  movePiece(move: TileTransfer, onRecovering?: () => void): Promise<TransferResult>;
  /** 应用端口：读状态后、发 SDK 命令前同步检查；false 时保证不发动作。 */
  movePieceWithPreflight?(move: TileTransfer, beforeSend: () => boolean, onRecovering?: () => void): Promise<TransferResult>;
}
