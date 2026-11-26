/** 所有实体玩法共用的观察评估：返回原因码与事实，不发送请求、不生成交互文案。 */
import type { BoardObservation, ZoneCandidate } from '../../platform/ports/survival-extension';
import { centralInventory, centralInventoryAmbiguities, hasAmbiguousInventory } from './game-inventory';
function validInventory(tiles: NonNullable<BoardObservation['gameTiles']>): boolean {
  if (!Array.isArray(tiles)) return false;
  const values = Array.from(tiles);
  // 四区帧使用图像比例坐标，重叠由检测框判断，不使用棋盘格距离。
  return values.every((tile, index) => tile !== null && typeof tile === 'object'
    && typeof tile.letter === 'string' && /^[a-z]$/i.test(tile.letter)
    && (tile.id === undefined || typeof tile.id === 'string' && tile.id.length > 0)
    && Number.isFinite(tile.x) && Number.isFinite(tile.y)
    && (tile.boardPosition === undefined || Number.isFinite(tile.boardPosition?.y))
    && (tile.centerY === undefined || Number.isFinite(tile.centerY))
    && values.slice(index + 1).every(other => other !== null && typeof other === 'object'
      && Number.isFinite(other.x) && Number.isFinite(other.y) && Math.hypot(tile.x - other.x, tile.y - other.y) >= Number.EPSILON));
}

export function uniqueTileIds(tiles: BoardObservation['tiles']): boolean {
  const ids = new Set<string>();
  for (const tile of tiles) {
    if (tile.id === undefined) continue;
    if (!tile.id || ids.has(tile.id)) return false;
    ids.add(tile.id);
  }
  return true;
}

/** 置信度只消费中央游戏区，弃牌、跨界和区域外候选仍保留。 */
export function gameZoneCandidates(observation: BoardObservation) {
  return [...(observation.zones?.['word-game'] || []), ...(observation.zones?.['wait-game'] || [])];
}

/** 中央区质量与重叠检查；外围允许叠放，不参与游戏质量门。 */
export function validZoneQuality(observation: BoardObservation, threshold: number): boolean {
  if (!observation.zones) return false;
  const candidates = gameZoneCandidates(observation);
  return candidates.every((tile, index) => Number.isFinite(tile.confidence) && tile.confidence >= 0 && tile.confidence <= 1
    && tile.confidence > threshold
    && tile.projectedBox && [tile.projectedBox.x, tile.projectedBox.y, tile.projectedBox.width, tile.projectedBox.height].every(Number.isFinite)
    && tile.projectedBox.width > 0 && tile.projectedBox.height > 0
    && candidates.slice(index + 1).every(other => {
      const a = tile.projectedBox, b = other.projectedBox;
      if (!a || !b) return false;
      const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
      const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
      return width * height <= 0.5 * Math.min(a.width * a.height, b.width * b.height);
    }));
}

export const MINIMUM_OBSERVATION_CONFIDENCE = 0.7;

/** 按本帧标志、结构及质量判断是否可用于人工核对；图像坐标不授权取放。 */
function hasValidFrame(observation: BoardObservation, threshold = MINIMUM_OBSERVATION_CONFIDENCE, allowHandPresent = false): boolean {
  return (observation.coordinateFrame === 'game-observation' && observation.layout === 'survival-zones-v1'
    && observation.boardComplete === true && observation.handChecked === true && (observation.handPresent === false || allowHandPresent && observation.handPresent === true))
    && !hasAmbiguousInventory(observation)
    && validZoneQuality(observation, threshold)
    && (observation.recognitionTrusted === true || observation.coordinateFrame === 'game-observation'
      && !!observation.observationIssues?.length
      && observation.observationIssues.every(issue => issue === 'low-confidence' || issue === 'overlapping-detections' || issue === 'no-detections'
        || allowHandPresent && observation.handPresent === true && issue === 'hand-present'
        || issue === 'boundary-detection' && !!observation.zones?.boundary.length
        || issue === 'outside-detection' && !!observation.zones?.outside.length))
    && typeof observation.capturedAtMs === 'number' && Number.isFinite(observation.capturedAtMs) && observation.capturedAtMs > 0
    && (observation.zones !== undefined || observation.recognitionConfidence === undefined || (Number.isFinite(observation.recognitionConfidence)
      && observation.recognitionConfidence > threshold && observation.recognitionConfidence <= 1))
    && Array.isArray(observation.tiles)
    && observation.tiles.every(tile => tile !== null && typeof tile === 'object' && typeof tile.letter === 'string'
      && Number.isFinite(tile.x) && Number.isFinite(tile.y)
      && (tile.id === undefined || typeof tile.id === 'string')
      && (tile.centerX === undefined || Number.isFinite(tile.centerX))
      && (tile.order === undefined || Number.isFinite(tile.order)))
    && uniqueTileIds(observation.tiles)
    && (observation.gameTiles === undefined || validInventory(observation.gameTiles))
    && uniqueTileIds(observation.gameTiles || [] );
}


export type ObservationIssueCode = 'HAND_UNCHECKED' | 'HAND_PRESENT' | 'LAYOUT_INVALID' | 'CONFIDENCE_INVALID'
  | 'LOW_CONFIDENCE' | 'CENTRAL_BOUNDARY' | 'CENTRAL_OUTSIDE' | 'INCOMPLETE' | 'BOX_INVALID'
  | 'OVERLAP' | 'TIMESTAMP_INVALID' | 'UNTRUSTED' | 'INVENTORY_INVALID'
  | 'FRAME_REPEATED' | 'FRAME_OLD' | 'FRAME_FUTURE';
export interface ObservationIssue { code: ObservationIssueCode; value?: number; limit?: number }
export interface ObservationPolicy {
  hand?: boolean; allowHandPresent?: boolean; complete?: boolean; inventory?: boolean; threshold?: number;
  maxAgeMs?: number; futureToleranceMs?: number;
}
export interface ObservationContext { now?: number; after?: number }
export const CENTRAL_OBSERVATION_POLICY: Readonly<ObservationPolicy> = { hand: true, complete: true, inventory: true };
export const FRESH_OBSERVATION_POLICY: Readonly<ObservationPolicy> = { maxAgeMs: 30000, futureToleranceMs: 1000 };

export interface ObservationAssessment {
  ok: boolean; issue: ObservationIssue | null; frame: BoardObservation;
  inventory: ReturnType<typeof centralInventory>; ignoredCandidates: readonly ZoneCandidate[];
}

/** 按固定顺序评估本帧与调用上下文；布尔判断不默认引入时间或运动阈值。 */
export function assessObservation(frame: BoardObservation, policy: ObservationPolicy = {}, context: ObservationContext = {}): ObservationAssessment {
  const issue = frameIssue(frame, policy) || observationContextIssue(frame, policy, context);
  const blocking = centralInventoryAmbiguities(frame);
  const peripheral = [...(frame.zones?.boundary || []), ...(frame.zones?.outside || [])];
  return { ok: !issue, issue, frame, inventory: centralInventory(frame), ignoredCandidates: peripheral.filter(tile => !blocking.includes(tile)) };
}

/** 帧内事实与库存校验；不根据提示字符串反推失败原因。 */
function frameIssue(frame: BoardObservation, policy: ObservationPolicy): ObservationIssue | null {
  const fail = (code: ObservationIssueCode): ObservationIssue => ({ code });
  const zoned = frame.coordinateFrame === 'game-observation';
  if (frame.handChecked === false || (policy.hand || zoned) && frame.handPresent === undefined) return fail('HAND_UNCHECKED');
  if (frame.handPresent === true && !policy.allowHandPresent) return fail('HAND_PRESENT');
  if (!zoned || !frame.zones || frame.layout !== 'survival-zones-v1') return fail('LAYOUT_INVALID');
  const candidates = gameZoneCandidates(frame), threshold = policy.threshold ?? MINIMUM_OBSERVATION_CONFIDENCE;
  if (candidates.some(tile => !Number.isFinite(tile.confidence) || tile.confidence < 0 || tile.confidence > 1)) return fail('CONFIDENCE_INVALID');
  if (candidates.some(tile => tile.confidence <= threshold)) return { code: 'LOW_CONFIDENCE', limit: threshold };
  const ambiguities = centralInventoryAmbiguities(frame);
  if (ambiguities.some(tile => tile.region === 'boundary')) return fail('CENTRAL_BOUNDARY');
  if (ambiguities.some(tile => tile.region === 'outside')) return fail('CENTRAL_OUTSIDE');
  if (frame.boardComplete === false || (policy.complete || zoned) && frame.boardComplete !== true) return fail('INCOMPLETE');
  if (candidates.some(tile => !tile.projectedBox || !Object.values(tile.projectedBox).every(Number.isFinite)
    || tile.projectedBox.width <= 0 || tile.projectedBox.height <= 0)) return fail('BOX_INVALID');
  if (!validZoneQuality(frame, threshold)) return fail('OVERLAP');
  if (!Number.isFinite(frame.capturedAtMs) || frame.capturedAtMs! <= 0) return fail('TIMESTAMP_INVALID');
  if (!hasValidFrame(frame, threshold, policy.allowHandPresent)) return fail('UNTRUSTED');
  if (policy.inventory && !centralInventory(frame)) return fail('INVENTORY_INVALID');
  return null;
}

/** 仅按模式显式配置检查时间、帧递增与画面变化；不修改拍摄时间或设备质量标志。 */
export function observationContextIssue(frame: Pick<BoardObservation, 'capturedAtMs'>, policy: ObservationPolicy, context: ObservationContext): ObservationIssue | null {
  const at = frame.capturedAtMs!;
  if (context.after !== undefined && at <= context.after) return { code: 'FRAME_REPEATED' };
  if (context.now !== undefined) {
    if (policy.maxAgeMs !== undefined && at < context.now - policy.maxAgeMs) return { code: 'FRAME_OLD', limit: policy.maxAgeMs };
    if (policy.futureToleranceMs !== undefined && at > context.now + policy.futureToleranceMs) return { code: 'FRAME_FUTURE', limit: policy.futureToleranceMs };
  }
  return null;
}

/** 统一展示及候选编号顺序；横坐标相同或缺失时稳定保留原索引，兼容旧夹具。 */
export function orderedCandidates<T extends { centerX?: number }>(values: readonly T[]): T[] {
  return values.map((value, index) => ({ value, index })).sort((a, b) =>
    Number.isFinite(a.value.centerX) && Number.isFinite(b.value.centerX)
      ? a.value.centerX! - b.value.centerX! || a.index - b.index : a.index - b.index).map(item => item.value);
}

/** 兼容旧调用方；与结构化评估使用同一决策路径。 */
export function isTrustedObservation(frame: BoardObservation, threshold = MINIMUM_OBSERVATION_CONFIDENCE): boolean {
  return assessObservation(frame, { threshold }).ok;
}
