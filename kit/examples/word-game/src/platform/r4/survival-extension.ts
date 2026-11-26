import type { R4Sdk } from './application-api';
import type { BoardObservation, FeatureResult } from '../ports/survival-extension';
import { getR4Sdk, isForeground, platformAuthorizationEpoch, platformSnapshot, waitForPlatformConnection } from './client';
import appManifest from '../../../app.json';
import { reportVisionIssue } from '../../application/survival-diagnostic';
import { convertZoneObservation } from './zone-observation';
import { BoardHandPresentError } from './device-sdk';
const unavailable = <T>(reason: string): FeatureResult<T> => ({ kind: 'unavailable', reason });
export class PictureObserver {
  private inFlight = false;
  constructor(private readonly sdkProvider: () => Promise<R4Sdk> = getR4Sdk,
    private readonly permissions: ReadonlySet<string> = new Set(appManifest.permissions)) {}
  async observeLetters(): Promise<FeatureResult<BoardObservation>> {
    const ready = () => {
      const state = platformSnapshot();
      if (!isForeground()) return '应用处于后台或正在退出';
      if (state.connection === 'connecting') return 'R4 SDK 连接超时；请返回首页查看连接状态';
      if (state.connection === 'unavailable') return `R4 SDK 不可用：${state.error || '连接失败；请重新加载页面'}`;
      if (!this.permissions.has('vision.observe')) return 'App 未声明 vision.observe 权限';
      const ability = state.capabilities?.capabilities.find(item => item.name === 'vision.observeLetters' && item.available);
      if (!ability) return 'vision.observeLetters 当前不可用';
      if (Array.isArray(ability.options?.cameras) && !ability.options.cameras.includes('board-left')) return '设备未开放左侧棋盘相机';
      if (!Array.isArray(ability.options?.handRegions) || !ability.options.handRegions.includes('board')) return '设备未开放棋盘内手掌检测；请升级 vision-observe 至 r87';
      if (!Array.isArray(ability.options?.letterRegions) || !ability.options.letterRegions.includes('game-zone')) return '设备未开放中央区字母裁剪检测；请升级 vision-observe 至 r89';
      if (ability.options?.handDetectionAvailable !== true) return '设备未提供手掌检测，不能确认无遮挡';
      return '';
    };
    if (this.inFlight) return unavailable('已有棋盘观察或动作/Home 在途，不能重叠请求');
    this.inFlight = true;
    try {
      if (platformSnapshot().connection === 'connecting' && isForeground()) await waitForPlatformConnection();
      const initial = ready();
      if (initial) return unavailable(initial);
      const epoch = platformAuthorizationEpoch();
      const sdk = await this.sdkProvider();
      const current = ready();
      if (current || platformAuthorizationEpoch() !== epoch) return unavailable(current || '授权已变化，本次观察未发起');
      const guard = () => {
        if (ready() || platformAuthorizationEpoch() !== epoch) throw new Error('棋盘准备期间授权或页面状态变化，未开始观察');
      };

      guard();
      const options = { camera: 'board-left', detectHand: true, handRegion: 'board', letterRegion: 'game-zone' } as const;
      const raw = await sdk.vision.observeLetters(options, true);
      if (ready() || platformAuthorizationEpoch() !== epoch) return unavailable('观察期间授权或页面状态变化，旧帧不采用');
      const observation = convertZoneObservation(raw);
      if (observation) return { kind: 'available', value: observation };
      const reason = '观察响应未通过协议结构、归区或同帧身份校验，不能采用；请重新观察';
      reportVisionIssue(raw.observationId, 'observation-invalid', reason);
      return unavailable(reason);
    } catch (error) {
      if (error instanceof BoardHandPresentError) {
        return { kind: 'unavailable', code: 'HAND_PRESENT', reason: error.message };
      }

      const message = error instanceof Error ? error.message : '';
      return unavailable(message || '棋盘观察失败；本次不计分');
    } finally { this.inFlight = false; }
  }
}
