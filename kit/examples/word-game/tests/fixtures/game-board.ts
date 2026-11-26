/** 当前四区协议的合成棋盘与 arm-world 目标；仅测试/预览使用，不进入设备包。
 * 输入是测试的字母布局（x/y 为观察比较坐标），保留质量标记和非法输入供拒绝测试。
 * 生成独立平面映射与候选框；不会调用设备、推断真实标定或修改生产代码守卫。
 */
import { unavailableSurvivalExtension } from '../../src/platform/unavailable/survival-extension';
import type { BoardObservation, ObservationTile, LetterZones, ZoneCandidate, TileTransfer } from '../../src/platform/ports/survival-extension';

/** 旧布局输入只存在于合成端口；生产领域帧不暴露这些字段。 */
export interface FixtureObservation extends BoardObservation {
  word?: string;
  bankTiles?: readonly ObservationTile[];
  discardTarget?: { x: number; y: number; region?: 'discard-left' | 'discard-right' };
}

type TileSpec = ObservationTile & { zone?: string };
type FrameSpec = Omit<Partial<FixtureObservation>, 'tiles' | 'gameTiles'> & {
  tiles?: readonly TileSpec[]; gameTiles?: readonly TileSpec[];
};
const mapping = { id: 'fixture-board-mapping', inputFrame: 'projected-pixel' as const, plane: 'board' as const,
  heightMm: -5, motionEligible: false as const };

/** 将测试布局转换为显式中央区域牌位；毫米值是合成值，不代表现场设备标定。 */
function fixtureTile(tile: TileSpec): ObservationTile {
  if (!tile || typeof tile !== 'object') return tile;
  const region = tile.region || (tile.zone === 'word' || tile.y < 4.5 ? 'word-game' : 'wait-game');
  const centerX = tile.centerX ?? (Number.isFinite(tile.order) ? 0.3 + tile.order! * 0.06 : (1346 - tile.x / 8 * 1046) / 1646);
  return { ...tile, region, centerX, centerY: tile.centerY ?? tile.y / 9,
    planarPosition: tile.planarPosition && tile.planarPosition.mappingId !== mapping.id ? tile.planarPosition : { mappingId: mapping.id, projectedPixel: [centerX * 1646, tile.y / 9 * 1084],
      visionGrid: [tile.x, tile.y], armGrid: [tile.x, tile.y], outsideBoard: false, motionEligible: false,
      visionWorld: { frame: 'vision-world', unit: 'mm', x: tile.x, y: tile.y, z: -5 },
      armWorld: { frame: 'arm-world', unit: 'mm', x: tile.x, y: tile.y, z: -5 } } };
}

/** 构造当前观察。已经提供四区结构的测试帧按原样保留，不能修复其刻意损坏的数据。 */
export function boardFrame(input: FrameSpec): FixtureObservation {
  if ((input.zones || input.coordinateFrame || input.layout) && input.gameZone?.profile !== 'fixture-game-zones') return input as BoardObservation;
  const initial = (input.tiles || []).map(fixtureTile).filter(tile => !tile || tile.region === 'word-game');
  const inventory = input.gameTiles?.map(fixtureTile);
  const tiles = [...initial];
  for (const tile of inventory || []) if (tile && !tiles.some(t => t && t.letter === tile.letter && t.x === tile.x && t.y === tile.y)) tiles.push(tile);
  const zones: LetterZones = { 'word-game': [], 'wait-game': [], 'discard-left': [], 'discard-right': [], boundary: [], outside: [] };
  for (const [index, tile] of tiles.entries()) {
    if (!tile) continue;
    const candidate: ZoneCandidate = { letter: tile.letter, region: tile.region!, detectionIndex: index,
      confidence: input.recognitionConfidence ?? 0.98, centerX: tile.centerX!, centerY: tile.centerY!,
      projectedBox: { x: tile.centerX! - 0.005, y: tile.centerY! - 0.005, width: 0.04, height: 0.04 }, planarPosition: tile.planarPosition };
    (zones[tile.region!] as ZoneCandidate[]).push(candidate);
  }
  return { ...input, tiles: initial, ...(inventory !== undefined ? { gameTiles: inventory } : {}), zones, coordinateFrame: 'game-observation', layout: 'survival-zones-v1',
    tileIdScope: 'frame', handChecked: input.handChecked ?? true, handScope: 'game-zone',
    projection: { width: 1646, height: 1084, mapping }, gameZone: { profile: 'fixture-game-zones', pixelRect: [300, 0, 1346, 1084], geometryVerified: false } };
}

/** 明确构造单次 arm-world 请求；来源毫米值仍需由生产控制器核对同帧映射。 */
export function armTransfer(input: { from: { x: number; y: number }; to: { x: number; y: number };
  frame?: string; capturedAtMs?: number; destinationRegion?: TileTransfer['destinationRegion'] }): TileTransfer {
  return { frame: 'arm-world', capturedAtMs: input.capturedAtMs ?? 100, destinationRegion: input.destinationRegion || 'discard-left',
    from: { x: input.from.x, y: input.from.y }, to: { x: input.to.x, y: input.to.y } };
}

/** 合成端口的目标规划；显式采用当前映射及毫米来源，不在生产保留夹具回退。 */
export const fixtureExtension = {
  ...unavailableSurvivalExtension,
  planTransfer: async (frame: FixtureObservation, source: ObservationTile, destination: TileTransfer['destinationRegion']) => {
    const from = source.planarPosition?.armWorld;
    if (!from) return { kind: 'unavailable' as const, reason: '夹具缺少当前帧毫米来源' };
    const target = frame.discardTarget || { x: 8, y: 8 };
    return { kind: 'available' as const, value: armTransfer({ from, to: target, capturedAtMs: frame.capturedAtMs, destinationRegion: destination }) };
  },
};
