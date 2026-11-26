/** 中央两区库存与新 Survival 规划；弃牌不补回，旧 bank 规划仅用于行为对照。 */
import type { BoardObservation, ObservationTile, ZoneCandidate } from '../../platform/ports/survival-extension';

export interface OpeningPlan {
  ready: boolean; targetPool: string; moves: readonly ObservationTile[];
  reason: string;
}

/** 多重集保留重复字母；只能用于已完整校验的牌集合。 */
export function inventoryLetters(tiles: readonly { letter: string }[]): string {
  return tiles.map(tile => tile.letter.toUpperCase()).sort().join('');
}

/** 当前四区只使用中央库存，任何弃牌都不补入。 */
export function centralInventory(frame: BoardObservation): readonly ObservationTile[] | null {
  if (!Array.isArray(frame.gameTiles)) return null;
  if (frame.coordinateFrame !== 'game-observation' || frame.layout !== 'survival-zones-v1'
    || !frame.zones || frame.gameTiles.some(tile => !tile || tile.region !== 'word-game' && tile.region !== 'wait-game')) return null;
  return frame.gameTiles;
}

/** 按当前协议的显式区域判断词行。 */
export function isWordGameTile(tile: ObservationTile): boolean {
  return tile.region === 'word-game';
}

/** 完整输入中的坏牌或错误区域不得被静默过滤。 */
function planningTiles(tiles: readonly ObservationTile[]): readonly ObservationTile[] | null {
  if (tiles.some((tile, index) => !tile || !/^[a-z]$/i.test(tile.letter)
    || !Number.isFinite(tile.x) || !Number.isFinite(tile.y)
    || (tile.id !== undefined && (typeof tile.id !== 'string' || !tile.id))
    || (tile.boardPosition !== undefined && !Number.isFinite(tile.boardPosition?.y))
    || (tile.centerY !== undefined && !Number.isFinite(tile.centerY))
    || (tile.region !== 'word-game' && tile.region !== 'wait-game')
    || tiles.slice(index + 1).some(other => !other || (tile.id !== undefined && tile.id === other.id) || Math.hypot(tile.x - other.x, tile.y - other.y) < Number.EPSILON))) return null;
  return tiles;
}

/** 将词行逐块归位到待用区；开局使用全部中央库存，不挑选或弃置字母。 */
export function planGameOpening(tiles: readonly ObservationTile[]): OpeningPlan {
  const valid = planningTiles(tiles);
  const moves = valid ? tiles.filter(isWordGameTile) : [];
  return { ready: !!valid && tiles.length >= 3, targetPool: valid ? inventoryLetters(tiles) : '',
    moves,
    reason: !valid ? 'invalid-game-inventory' : tiles.length < 3 ? 'not-enough-tiles' : 'ready' };
}

/** 按本局预期多重集盘点中央库存；缺牌必须核查，不从左右弃牌补回。 */
export function planGameMaintenance(expectedPool: string, tiles: readonly ObservationTile[]) {
  // 完整盘点不能过滤坏牌后报一致，非法输入只要求核查，不提供补牌动作。
  if (!/^[A-Z]*$/i.test(expectedPool) || !planningTiles(tiles)) {
    return { missing: [] as string[], surplus: [] as string[], unavailable: [] as string[], matches: false };
  }
  const expected = [...expectedPool.toUpperCase()].sort();
  const remaining = [...inventoryLetters(tiles)];
  const missing = expected.filter(letter => {
    const index = remaining.indexOf(letter);
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
  return { missing, surplus: remaining, unavailable: missing,
    matches: missing.length === 0 && remaining.length === 0 };
}

/** 判断跨界/区外候选是否影响中央库存；缺少有效几何时按有影响处理，不改变 SDK 原始归区。 */
function affectsCentralInventory(frame: BoardObservation, tile: ZoneCandidate): boolean {
  if (!tile || typeof tile !== 'object') return true;
  const rect = frame.gameZone?.pixelRect;
  const width = frame.projection?.width, height = frame.projection?.height;
  const box = tile.projectedBox;
  if (!Array.isArray(rect) || rect.length !== 4 || !width || !height || !Number.isFinite(width) || !Number.isFinite(height)
    || width <= 0 || height <= 0 || !rect.every(Number.isFinite)
    || rect[0] < 0 || rect[1] < 0 || rect[2] > width || rect[3] > height
    || rect[0] >= rect[2] || rect[1] >= rect[3]
    || !Number.isFinite(tile.centerX) || !Number.isFinite(tile.centerY)
    || tile.centerX < 0 || tile.centerX > 1 || tile.centerY < 0 || tile.centerY > 1
    || !box || ![box.x, box.y, box.width, box.height].every(Number.isFinite)
    || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0
    || box.x + box.width > 1 + 1e-9 || box.y + box.height > 1 + 1e-9) return true;
  const [left, top, right, bottom] = [rect[0] / width, rect[1] / height, rect[2] / width, rect[3] / height];
  // 中心在棋盘外的候选始终隔离；检测框伸入比例不改变棋盘归属。
  return tile.centerX >= left && tile.centerX <= right && tile.centerY >= top && tile.centerY <= bottom;
}

/** 保留所有原始候选，仅返回会影响中央库存的跨界/区外候选，供校验和提示共用。 */
export function centralInventoryAmbiguities(frame: BoardObservation): readonly ZoneCandidate[] {
  const boundary = Array.isArray(frame.zones?.boundary) ? frame.zones!.boundary : [];
  const outside = Array.isArray(frame.zones?.outside) ? frame.zones!.outside : [];
  return [...boundary, ...outside].filter(tile => affectsCentralInventory(frame, tile));
}

/** 仅中央相关歧义阻断；手检或分区结构缺失继续拒绝，外围候选不补入库存。 */
export function hasAmbiguousInventory(frame: BoardObservation): boolean {
  if (frame.handChecked === false) return true;
  if (!frame.zones) return true;
  return !Array.isArray(frame.zones.boundary) || !Array.isArray(frame.zones.outside)
    || centralInventoryAmbiguities(frame).length > 0;
}
