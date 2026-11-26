/** 合成公共四区响应；仅用于契约和适配验收，不宣称模型准确。 */
import type { R4VisionApi, R4ZoneLetter } from "../../src/platform/r4/application-api";

type Raw = Awaited<ReturnType<R4VisionApi['observeLetters']>>;
/** 生成带上方短行、下方长行、等待和弃牌候选的同帧公共结果。 */
export function publicZoneFrame(): Raw {
  const projectedLetters: Record<string, unknown>[] = [];
  const zones = Object.fromEntries(['word-game', 'wait-game', 'discard-left', 'discard-right', 'boundary', 'outside']
    .map(name => [name, []])) as unknown as NonNullable<Raw['zones']>;
  const add = (letter: string, x: number, y: number, region: R4ZoneLetter['region'], confidence = 0.96) => {
    const candidate = { letter, confidence, centerX: x / 1646, centerY: y / 1084,
      projectedBox: { x: (x - 25) / 1646, y: (y - 25) / 1084, width: 50 / 1646, height: 50 / 1084 } };
    zones[region].push({ ...candidate, detectionIndex: projectedLetters.length, region });
    projectedLetters.push(candidate);
  };
  add('C', 500, 100, 'word-game'); add('A', 700, 100, 'word-game');
  add('T', 500, 300, 'word-game'); add('O', 700, 300, 'word-game'); add('P', 900, 300, 'word-game');
  add('W', 700, 700, 'wait-game'); add('L', 100, 700, 'discard-left'); add('R', 1500, 700, 'discard-right', 0.2);
  add('B', 300, 800, 'boundary');
  return { capturedAtMs: Date.now(), scope: 'game-zones', coordinateFrame: 'projected-normalized',
    gameZone: { profile: 'survival-remap-candidate', geometryVerified: false, pixelRect: [300, 0, 1346, 1084] },
    letterScope: 'full-frame', letterPixelRect: [0, 0, 1646, 1084],
    projection: { width: 1646, height: 1084 }, zones, projectedLetters,
    letters: [], gameTiles: [], bankTiles: [], boardComplete: false, recognitionTrusted: false,
    recognitionConfidence: 0.2, handPresent: false, handChecked: true, handScope: 'board', handPixelRect: [400, 100, 1246, 984],
    handConfidence: 0, handRegions: [], hands: [], sceneMotion: 0, palmInferenceMs: 20, tileInferenceMs: 100 };
}

/** 合成通过单帧质量检查的十二块下半库存；不表示设备实测通过。 */
export function trustedPublicZoneFrame(): Raw {
  const raw = publicZoneFrame();
  raw.projectedLetters = [];
  for (const name of Object.keys(raw.zones!) as R4ZoneLetter['region'][]) raw.zones![name] = [];
  [...'CATDOGBUSREI'].forEach((letter, index) => {
    const x = 380 + index % 6 * 170, y = 660 + Math.floor(index / 6) * 210;
    const tile = { letter, confidence: 0.96, centerX: x / 1646, centerY: y / 1084,
      projectedBox: { x: (x - 25) / 1646, y: (y - 25) / 1084, width: 50 / 1646, height: 50 / 1084 } };
    raw.projectedLetters!.push(tile);
    raw.zones!['wait-game'].push({ ...tile, detectionIndex: index, region: 'wait-game' });
  });
  return { ...raw, letterScope: 'game-zone', letterPixelRect: [300, 0, 1346, 1084], boardComplete: true, recognitionTrusted: true, recognitionConfidence: 0.96 };
}

/** 合成检测输出乱序的真实分区形状；上下错位不改变 word zone 的图像阅读顺序。 */
export function wordZoneFrame(word: string, wait: string): Raw {
  const raw = trustedPublicZoneFrame();
  const spatial: { letter: string; region: R4ZoneLetter['region']; x: number; y: number }[] = [...word].map((letter, index) => ({ letter, region: 'word-game' as R4ZoneLetter['region'],
    x: 340 + index * 960 / Math.max(1, word.length - 1), y: 100 + index % 2 * 110,
  })).concat([...wait].map((letter, index) => ({ letter, region: 'wait-game' as R4ZoneLetter['region'],
    x: 380 + index % 6 * 170, y: 660 + Math.floor(index / 6) * 210,
  })));
  raw.projectedLetters = [];
  for (const name of Object.keys(raw.zones!) as R4ZoneLetter['region'][]) raw.zones![name] = [];
  // 模拟按置信度输出：索引顺序与图像阅读顺序相反，分页仍保持索引连续。
  for (const tile of spatial.reverse()) {
    const candidate = { letter: tile.letter, confidence: 0.9 + raw.projectedLetters.length * 0.002,
      centerX: tile.x / 1646, centerY: tile.y / 1084,
      projectedBox: { x: (tile.x - 25) / 1646, y: (tile.y - 25) / 1084, width: 50 / 1646, height: 50 / 1084 },
    };
    raw.zones![tile.region].push({ ...candidate, region: tile.region, detectionIndex: raw.projectedLetters.length });
    raw.projectedLetters.push(candidate);
  }
  return raw;
}
