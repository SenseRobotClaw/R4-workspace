/** 将当前 DeviceSdk 插件协议转换为应用设备端口；不包含旧 SDK 或传输回退。 */
import { reportVisionIssue } from '../../application/survival-diagnostic';
import type { R4Sdk, R4Capabilities, R4DisplayInfo, R4VisionApi, R4ZoneLetter } from './application-api';

export interface DeviceSdk {
  navigation?: { showLauncher(): Promise<boolean> };
  device: { getCapabilities(): Promise<R4Capabilities> };
  display: { getInfo(): Promise<R4DisplayInfo> };
  invoke(method: string, params?: object): Promise<unknown>;
}
type Observation = Awaited<ReturnType<R4VisionApi['observeLetters']>>;
interface Summary extends Omit<Observation, 'letters' | 'gameTiles' | 'bankTiles' | 'hands' | 'handRegions'> {
  observationId: string; candidateCount: number; pageCount: number; pageSize: number;
}
const regions = ['word-game', 'wait-game', 'discard-left', 'discard-right', 'boundary', 'outside'] as const;

/** 已确认整棋盘范围内有手。此结果不包含可供判词的候选。 */
export class BoardHandPresentError extends Error {}

/** 摘要与全部分页属于同一观察。只读玩法可在确认有手时丢弃整帧；不交付部分库存。 */
async function observe(sdk: DeviceSdk, guard: () => void, options: Parameters<R4VisionApi['observeLetters']>[0],
  capabilities: R4Capabilities | undefined, skipPagesWhenHandPresent = false): Promise<Observation> {
  const ability = capabilities?.capabilities.find(item => item.name === 'vision.observeLetters' && item.available);
  const handRegion = options.handRegion ?? 'board';
  const letterRegion = options.letterRegion ?? 'game-zone';
  if (ability?.options?.recognitionScope !== 'game-zones' || !Array.isArray(ability.options.handRegions) || !ability.options.handRegions.includes(handRegion)
    || !Array.isArray(ability.options.letterRegions) || !ability.options.letterRegions.includes(letterRegion)
    || !capabilities?.capabilities.some(item => item.name === 'vision.observationPage' && item.available)) {
    throw new Error('缺少当前分页观察或手检范围能力');
  }
  const requestedAt = Date.now();
  const summary = await sdk.invoke('vision.observeLetters', { camera: options.camera, detectHand: options.detectHand !== false, handRegion, letterRegion }) as Summary;
  guard();
  if (!summary || typeof summary.observationId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(summary.observationId)
    || !Number.isInteger(summary.candidateCount) || summary.candidateCount < 0 || summary.candidateCount > 300
    || summary.pageSize !== 4 || summary.pageCount !== Math.ceil(summary.candidateCount / 4)
    || !Number.isFinite(summary.capturedAtMs) || summary.capturedAtMs <= 0
    || summary.letterScope !== letterRegion || !Array.isArray(summary.letterPixelRect)
    || summary.letterPixelRect.length !== 4 || !summary.letterPixelRect.every(Number.isInteger)
    || summary.handScope !== handRegion || typeof summary.handChecked !== 'boolean'
    || !Array.isArray(summary.handPixelRect) || summary.handPixelRect.length !== 4
    || summary.handPixelRect.some(value => !Number.isInteger(value))
    || summary.scope !== 'game-zones' || summary.coordinateFrame !== 'projected-normalized') {
    reportVisionIssue(summary?.observationId, 'observation-summary-invalid', '观察摘要无效');
    throw new Error('观察摘要无效');
  }
  if (skipPagesWhenHandPresent && options.detectHand !== false && handRegion === 'board'
    && summary.handChecked === true && summary.handPresent === true) {
    const reason = '请把手移开，让机器人看清字块';
    reportVisionIssue(summary.observationId, 'hand-present', reason);
    throw new BoardHandPresentError(reason);
  }
  const candidates: R4ZoneLetter[] = [];
  for (let pageIndex = 0; pageIndex < summary.pageCount; pageIndex++) {
    guard();
    const page = await sdk.invoke('vision.getObservationPage', { observationId: summary.observationId, pageIndex }).catch(error => {
      guard();
      reportVisionIssue(summary.observationId, 'observation-page-unavailable', '读取本次观察分页失败');
      throw error;
    }) as { observationId: string; pageIndex: number; pageCount: number; candidates: R4ZoneLetter[] };
    guard();
    if (!page || page.observationId !== summary.observationId || page.pageIndex !== pageIndex
      || page.pageCount !== summary.pageCount || !Array.isArray(page.candidates)
      || page.candidates.length !== Math.min(4, summary.candidateCount - candidates.length)) {
      const reason = '观察分页不完整或身份不匹配';
      reportVisionIssue(summary.observationId, 'observation-page-invalid', reason);
      throw new Error(reason);
    }
    for (const candidate of page.candidates) {
      if (!candidate || candidate.detectionIndex !== candidates.length || !regions.includes(candidate.region)
        || !/^[A-Z]$/.test(candidate.letter) || candidate.planarPosition
          && candidate.planarPosition.mappingId !== summary.projection?.mapping?.id) {
        const reason = '候选索引或映射不匹配';
        reportVisionIssue(summary.observationId, 'observation-candidate-invalid', reason);
        throw new Error(reason);
      }
      candidates.push(candidate);
    }
  }
  // Qt WebEngine 5.12 不提供 Object.fromEntries；显式填充固定分区。
  const zones = {} as NonNullable<Observation['zones']>;
  // 插件在生成同帧快照前完成M/W复核；分页类别是唯一来源，各分区复用同一候选。
  for (const region of regions) zones[region] = candidates.filter(tile => tile.region === region);
  const result: Observation = { ...summary, zones, projectedLetters: candidates,
    letters: [], gameTiles: [], bankTiles: [], hands: [], handRegions: [],
    capturedAtMs: capabilities?.runtimeMode === 'remote' ? requestedAt : summary.capturedAtMs };
  return result;
}

/** 所有插件请求共用一个事务锁；每次异步边界检查页面授权。 */
export function createApplicationApi(sdk: DeviceSdk, epoch: () => number, foreground: () => boolean): R4Sdk {
  let capabilities: R4Capabilities | undefined;
  let inFlight: Promise<void> | undefined;
  /** 能力刷新可等待旧请求收尾。等待跨授权代次时终止，其他请求遇到占用立即拒绝。 */
  async function run<T>(body: (guard: () => void) => Promise<T>, waitForIdle = false): Promise<T> {
    if (!foreground()) throw new Error('设备请求在途或页面不在前台');
    const generation = epoch();
    const guard = () => { if (!foreground() || epoch() !== generation) throw new Error('请求期间授权变化'); };
    while (waitForIdle && inFlight) {
      await inFlight;
      guard();
    }
    if (inFlight) throw new Error('设备请求在途或页面不在前台');

    let release!: () => void;
    inFlight = new Promise<void>(resolve => { release = resolve; });
    try {
      const result = await body(guard);
      guard();
      return result;
    } finally {
      inFlight = undefined;
      release();
    }
  }
  return {
    preferences: {
      device: { getCapabilities: () => run(() => sdk.device.getCapabilities(), true) },
      invoke: (method, params) => run(() => sdk.invoke(method, params), true),
    },
    // 导航会使页面授权失效，不复用硬件事务的返回后授权校验。
    navigation: { showLauncher: () => sdk.navigation?.showLauncher() ?? Promise.resolve(false) },
    device: { getCapabilities: async () => {
      // 回前台时先等待上一代设备请求收尾，再刷新能力。
      capabilities = await run(() => sdk.device.getCapabilities(), true);
      return capabilities;
    } },
    display: { getInfo: () => run(async () => sdk.display.getInfo()) },
    vision: { observeLetters: (options, skipPagesWhenHandPresent) =>
      run(guard => observe(sdk, guard, options, capabilities, skipPagesWhenHandPresent)) },
    audio: { play: options => run(async guard => {
      if (!capabilities?.capabilities.some(item => item.name === 'audio.status' && item.available)) throw new Error('缺少音频完成查询能力');
      const started = await sdk.invoke('audio.play', options) as { state: string; playbackId: string };
      guard();
      if (!started || started.state !== 'playing' || typeof started.playbackId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(started.playbackId)) throw new Error('播放提交结果无法确认');
      const deadline = performance.now() + 35000;
      while (performance.now() <= deadline) {
        guard();
        const status = await sdk.invoke('audio.getStatus', {}) as {
          state: string; active?: { type: string; id: string }; lastPlayback?: { id: string; outcome: string };
        };
        guard();
        if (status?.state === 'idle') {
          if (status.lastPlayback?.id === started.playbackId && status.lastPlayback.outcome === 'completed') return { completed: true };
          throw new Error('本次播放未自然完成；不自动补播');
        }
        if (status?.state !== 'playing' || status.active?.type !== 'playback' || status.active.id !== started.playbackId) throw new Error('播放身份或状态无法确认');
        await new Promise(resolve => AppLifecycle.page().timeout(resolve, 150));
      }
      throw new Error('等待播放完成超时；不自动补播');
    }) },
  };
}
