/** 公共四区响应适配：校验同帧分区，保留所有候选；图像坐标不能用于机械臂。 */
import type { R4VisionApi, R4ZoneLetter } from './application-api';
import type { BoardObservation, LetterZones, PlanarPosition, ZoneCandidate } from '../ports/survival-extension';

import { observationContextIssue, FRESH_OBSERVATION_POLICY, orderedCandidates } from '../../domain/survival/observation-policy';

type RawObservation = Awaited<ReturnType<R4VisionApi['observeLetters']>>;
const regionNames = ['word-game', 'wait-game', 'discard-left', 'discard-right', 'boundary', 'outside'] as const;

/** 只保留绑定当前 mapping 的有限平面估计；失败保留字母候选及诊断错误。 */
function diagnosticCandidate(candidate: R4ZoneLetter, mappingId?: string, heightMm?: number): ZoneCandidate {
  const position = candidate.planarPosition;
  if (!position) return { ...candidate };
  const points = [position.projectedPixel, position.visionGrid, position.armGrid];
  const worlds = [position.visionWorld, position.armWorld];
  const valid = !!mappingId && position.mappingId === mappingId && position.motionEligible === false
    && typeof position.outsideBoard === 'boolean'
    && points.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))
    && worlds.every(world => world && world.unit === 'mm' && world.z === heightMm && Number.isFinite(world.x) && Number.isFinite(world.y))
    && position.visionWorld.frame === 'vision-world' && position.armWorld.frame === 'arm-world';
  return valid ? { ...candidate, planarPosition: position as PlanarPosition }
    : { ...candidate, planarPosition: undefined, positionError: '平面估计未匹配当前映射或结构无效，不能作为动作目标。' };
}

/** 检查图像分区和原始检测的一一对应；保留服务端本帧事实返回领域观察帧。 */
export function convertZoneObservation(raw: RawObservation): BoardObservation | null {
  // 校验坐标系、配置尺寸和同帧检测数量，拒绝旧图坐标或丢失的跨界候选。
  const zones = raw.zones, geometry = raw.gameZone, projection = raw.projection;
  if (raw.scope !== 'game-zones' || raw.coordinateFrame !== 'projected-normalized'
    || raw.handScope !== 'board' || typeof raw.handChecked !== 'boolean' || !zones || !geometry || !projection
    || typeof raw.boardComplete !== 'boolean' || typeof raw.recognitionTrusted !== 'boolean'
    || typeof raw.handPresent !== 'boolean' || !Number.isFinite(raw.sceneMotion) || raw.sceneMotion < 0 || raw.sceneMotion > 1
    || !Number.isFinite(raw.capturedAtMs) || raw.capturedAtMs <= 0
    || !Number.isFinite(raw.recognitionConfidence) || raw.recognitionConfidence < 0 || raw.recognitionConfidence > 1
    || !Array.isArray(raw.projectedLetters) || raw.projectedLetters.length > 300
    || Object.keys(zones).length !== regionNames.length || regionNames.some(name => !Array.isArray(zones[name]))
    || typeof geometry.profile !== 'string' || !geometry.profile || typeof geometry.geometryVerified !== 'boolean'
    || !Array.isArray(geometry.pixelRect) || geometry.pixelRect.length !== 4) return null;
  if (observationContextIssue(raw, FRESH_OBSERVATION_POLICY, { now: Date.now() })) return null;
  const width = projection.width as number, height = projection.height as number;
  const [left, top, right, bottom] = geometry.pixelRect;
  if (![width, height, left, top, right, bottom].every(Number.isInteger)
    || width <= 0 || height <= 0 || width > 4096 || height > 4096
    || left <= 0 || right >= width || top < 0 || bottom > height || left >= right || top >= bottom) return null;
  const letterRect = raw.letterPixelRect;
  if (!['full-frame', 'game-zone'].includes(raw.letterScope || '') || !Array.isArray(letterRect)
    || letterRect.length !== 4 || !letterRect.every(Number.isInteger)) return null;
  const expectedLetterRect = raw.letterScope === 'game-zone' ? [left, top, right, bottom] : [0, 0, width, height];
  if (letterRect.some((value, index) => value !== expectedLetterRect[index])) return null;
  const handRect = raw.handPixelRect;
  if (!Array.isArray(handRect) || handRect.length !== 4 || !handRect.every(Number.isInteger)) return null;
  const [handLeft, handTop, handRight, handBottom] = handRect;
  if (handLeft < left || handTop < top || handRight > right || handBottom > bottom
    || handLeft >= handRight || handTop >= handBottom) return null;
  const middle = (top + bottom) / 2;
  const rectangles = {
    'word-game': [left, top, right, middle], 'wait-game': [left, middle, right, bottom],
    'discard-left': [0, top, left, bottom], 'discard-right': [right, top, width, bottom],
  };
  const seen = new Set<number>();
  for (const name of regionNames) {
    for (const candidate of zones[name]) {
      // 保留低置信度与重复候选，只拒绝结构或归区错误，不静默过滤库存。
      if (!candidate || typeof candidate !== 'object' || candidate.region !== name
        || !Number.isInteger(candidate.detectionIndex) || candidate.detectionIndex < 0
        || candidate.detectionIndex >= raw.projectedLetters.length || seen.has(candidate.detectionIndex)
        || !/^[A-Za-z]$/.test(candidate.letter) || !Number.isFinite(candidate.confidence)
        || candidate.confidence < 0 || candidate.confidence > 1
        || !Number.isFinite(candidate.centerX) || candidate.centerX < 0 || candidate.centerX > 1
        || !Number.isFinite(candidate.centerY) || candidate.centerY < 0 || candidate.centerY > 1) return null;
      const box = candidate.projectedBox;
      if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite)
        || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0
        || box.x + box.width > 1 + 1e-9 || box.y + box.height > 1 + 1e-9) return null;
      if (raw.letterScope === 'game-zone' && (box.x * width < left - 1e-7 || box.y * height < top - 1e-7
        || (box.x + box.width) * width > right + 1e-7 || (box.y + box.height) * height > bottom + 1e-7)) return null;
      const original = raw.projectedLetters[candidate.detectionIndex];
      if (!original || Object.keys(original).some(key => JSON.stringify(original[key]) !== JSON.stringify(candidate[key]))) return null;
      const x = box.x * width, y = box.y * height, xEnd = (box.x + box.width) * width, yEnd = (box.y + box.height) * height;
      const contained = Object.entries(rectangles).find(([, rect]) => x >= rect[0] - 1e-7 && y >= rect[1] - 1e-7
        && xEnd <= rect[2] + 1e-7 && yEnd <= rect[3] + 1e-7)?.[0];
      const intersects = Object.values(rectangles).some(rect => x < rect[2] && xEnd > rect[0] && y < rect[3] && yEnd > rect[1]);
      if (name !== (contained || (intersects ? 'boundary' : 'outside'))) return null;
      seen.add(candidate.detectionIndex);
    }
  }
  if (seen.size !== raw.projectedLetters.length) return null;

  // 映射是只读诊断身份；不完整或可运动的元数据不交付给领域层。
  const mapping = projection.mapping;
  const safeMapping = mapping && typeof mapping.id === 'string' && mapping.id
    && mapping.inputFrame === 'projected-pixel' && mapping.plane === 'board'
    && Number.isFinite(mapping.heightMm) && mapping.motionEligible === false ? mapping : undefined;
  const candidates: LetterZones = {
    'word-game': zones['word-game'].map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
    'wait-game': zones['wait-game'].map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
    'discard-left': zones['discard-left'].map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
    'discard-right': zones['discard-right'].map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
    boundary: zones.boundary.map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
    outside: zones.outside.map(candidate => diagnosticCandidate(candidate, safeMapping?.id, safeMapping?.heightMm)),
  };

  // 图像相对游戏区换算仅供词序和库存比较，显式排除机械臂 board/grid 坐标。
  const toTile = (candidate: ZoneCandidate) => ({
    detectionIndex: candidate.detectionIndex, planarPosition: candidate.planarPosition,
    letter: candidate.letter.toUpperCase(), region: candidate.region as 'word-game' | 'wait-game',
    x: (right - candidate.centerX * width) / (right - left) * 8,
    y: (candidate.centerY * height - top) / (bottom - top) * 9,
    centerX: candidate.centerX, centerY: candidate.centerY, zone: 'game',
  });
  // 当前 word zone 的全部候选按图像左到右组成一个词，不按检测索引或行高截取。
  const upper = orderedCandidates(candidates['word-game']).map(toTile);
  const tiles = upper.concat(candidates['wait-game'].map(toTile)).map(tile => {
    const order = upper.indexOf(tile);
    return order >= 0 ? { ...tile, zone: 'word', order } : tile;
  });
  return { observationId: raw.observationId, capturedAtMs: raw.capturedAtMs, recognitionTrusted: raw.recognitionTrusted, recognitionConfidence: raw.recognitionConfidence,
    observationIssues: Array.isArray(raw.observationIssues) && raw.observationIssues.every(value => typeof value === 'string')
      ? raw.observationIssues : undefined,
    boardComplete: raw.boardComplete, handPresent: raw.handChecked ? raw.handPresent : undefined, sceneMotion: raw.sceneMotion,
    coordinateFrame: 'game-observation', layout: 'survival-zones-v1', tileIdScope: 'frame',
    letterScope: raw.letterScope, letterPixelRect: [...letterRect],
    handChecked: raw.handChecked, handScope: raw.handScope, handPixelRect: [...handRect],
    projection: { width, height, mapping: safeMapping },
    gameZone: { profile: geometry.profile, pixelRect: [left, top, right, bottom], geometryVerified: geometry.geometryVerified },
    zones: candidates, tiles, gameTiles: tiles };
}
