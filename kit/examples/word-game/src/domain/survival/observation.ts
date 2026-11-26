/** 词序、分区展示与局面指纹；共用观察评估和诊断。 */
import type { BoardObservation } from '../../platform/ports/survival-extension';
import { centralInventory } from './game-inventory';
import { normalizeWord } from './rules';
import { uniqueTileIds, orderedCandidates } from './observation-policy';
export * from './observation-policy';
export * from './observation-feedback';
/** 当前分区帧取全部 word-game 字母；图像横坐标决定显示、判词和取子顺序。 */
export function observedWordTiles(observation: BoardObservation): BoardObservation['tiles'][number][] {
  const tiles = observation.tiles.filter(tile => tile && typeof tile === 'object' && /^[a-z]$/i.test(tile.letter) && Number.isFinite(tile.x) && Number.isFinite(tile.y));
  return orderedCandidates(tiles.filter(tile => tile.region === 'word-game'));
}

export function observedWord(observation: BoardObservation): string {
  return normalizeWord(observedWordTiles(observation).map(tile => tile.letter).join(''));
}

export function isTraceableWord(observation: BoardObservation): boolean {
  const word = observedWord(observation);
  const tiles = observedWordTiles(observation);
  return word.length > 0 && tiles.length === word.length
    && normalizeWord(tiles.map(tile => tile.letter).join('')) === word
    && uniqueTileIds(tiles)
    && tiles.every((tile, index) => tiles.slice(index + 1).every(other => Math.hypot(tile.x - other.x, tile.y - other.y) >= Number.EPSILON));
}

/** 当前中央布局用于重新分析；精确位置和词序参与，跨帧牌 ID 不参与。 */
export function gameSceneFingerprint(observation: BoardObservation): string {
  const tiles = centralInventory(observation) || observation.tiles;
  const geometry = observation.gameZone ? `${observation.gameZone.profile}:${observation.gameZone.pixelRect.join(',')}:${observation.projection?.mapping?.id || ''}|` : '';
  const inventory = tiles.map(tile => `${tile.region || tile.zone || 'game'}:${tile.letter.toUpperCase()}:${tile.x}:${tile.y}:${tile.order ?? ''}`).sort().join('|');
  return `${geometry}${inventory}|${observedWord(observation)}`;
}

/** 页面字母、低分候选编号沿用同一横坐标顺序。 */
export function observationLetters(frame: BoardObservation): { word: string[]; wait: string[] } {
  const wait = frame.zones?.['wait-game'] || [];
  return { word: observedWordTiles(frame).map(tile => tile.letter.toUpperCase()),
    wait: orderedCandidates<{ letter: string; centerX?: number }>(wait).map(tile => tile.letter.toUpperCase()) };
}
