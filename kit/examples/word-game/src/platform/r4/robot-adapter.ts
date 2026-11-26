/** 当前游戏的 Home、ready 与音频适配；保留权限、生命周期、互斥和受控恢复。 */
import type { R4Sdk } from './application-api';

import type { FeatureResult, MotionResult } from '../ports/survival-extension';
import { getR4Sdk, isForeground, platformAuthorizationEpoch, platformSnapshot } from './client';
import appManifest from '../../../app.json';


const unavailable = <T>(reason: string): FeatureResult<T> => ({ kind: 'unavailable', reason });
const available = <T>(value: T): FeatureResult<T> => ({ kind: 'available', value });
const outcomeUnknown = <T>(reason: string): MotionResult<T> => ({ kind: 'outcome-unknown', reason });

// 权限是清单、容器策略和实际调用三重检查；这里先拒绝未声明的操作。
const declaredPermissions = new Set(appManifest.permissions);
const requiredPermission: Record<string, string> = {
  'arm.home': 'arm.motion', 'arm.jointReset': 'arm.motion', 'audio.play': 'audio.play',
};

export class R4RobotAdapter  {

  private audioInFlight = false;
  private audioBlockedReason = '';
  constructor(private readonly sdkProvider: () => Promise<R4Sdk> = getR4Sdk,
    private readonly permissions: ReadonlySet<string> = declaredPermissions) {}

  private readiness<T>(capability: string): FeatureResult<T> | null {
    const state = platformSnapshot();
    if (!isForeground()) return unavailable('应用处于后台或正在退出');
    if (state.connection !== 'ready') return unavailable('R4 SDK 尚未就绪');
    if (!this.permissions.has(requiredPermission[capability])) return unavailable(`App 未声明 ${requiredPermission[capability]} 权限`);
    if (capability === 'audio.play' && (!this.permissions.has('audio.read')
      || !state.capabilities?.capabilities.some(item => item.name === 'audio.status' && item.available)))
      return unavailable('缺少 audio.read 权限或 audio.status 能力，不能确认播放完成');
    if (!state.capabilities?.capabilities.some(item => item.name === capability && item.available)) return unavailable(`${capability} 当前不可用`);
    return null;
  }

  private async invokeMotion<T>(capability: string, call: (sdk: R4Sdk) => Promise<T>): Promise<MotionResult<T>> {
    const initial = this.readiness<T>(capability);
    if (initial) return initial;
    const authorizedEpoch = platformAuthorizationEpoch();
    let sdk: R4Sdk;
    try { sdk = await this.sdkProvider(); }
    catch (error) { return unavailable(error instanceof Error ? error.message : 'SDK 连接失败，命令未发起'); }
    const current = this.readiness<T>(capability);
    if (current) return current;
    if (platformAuthorizationEpoch() !== authorizedEpoch) return unavailable('运行状态或授权已变化；命令未发起，请重新确认');
    try {
      const value = await call(sdk);
      // 命令已发出后跨越生命周期/授权窗口，旧结果不用于本会话，但不锁止下一条串行命令。
      if (!isForeground() || platformAuthorizationEpoch() !== authorizedEpoch) {
        return outcomeUnknown('命令期间运行状态或授权已变化；旧完成结果不能用于新会话，请成人现场确认');
      }
      return available(value);
    }
    catch (error) { return outcomeUnknown(error instanceof Error ? error.message : `${capability} 结果未知`); }
  }

  async playAudio(uri: string): Promise<MotionResult<{ completed: boolean }>> {
    if (!uri.startsWith(`app:///apps/${appManifest.id}/audio/`) || !/^[a-f0-9]{16}\.mp3$/.test(uri.split('/').pop() || '')) return unavailable('不是当前应用的 MP3 资源');
    if (!isForeground()) return unavailable('应用处于后台或正在退出');
    if (this.audioBlockedReason) return outcomeUnknown(this.audioBlockedReason);
    if (this.audioInFlight) return unavailable('已有音频请求在途，不能重叠播放');
    this.audioInFlight = true;
    try {
      const result = await this.invokeMotion('audio.play', sdk => sdk.audio.play({ uri }));
      if (result.kind === 'outcome-unknown') this.audioBlockedReason = result.reason;
      else if (result.kind === 'available' && result.value.completed !== true) {
        this.audioBlockedReason = '播放没有完成确认';
        return outcomeUnknown(this.audioBlockedReason);
      }
      return result;
    } finally { this.audioInFlight = false; }
  }
  acknowledgeAudioIdle(confirmedByAdult: boolean): FeatureResult<void> {
    if (!confirmedByAdult) return unavailable('须由成人现场确认音频已经空闲');
    if (!isForeground()) return unavailable('应用处于后台或正在退出');
    if (this.audioInFlight) return unavailable('播放请求仍在途，不能解除音频锁止');
    if (!this.audioBlockedReason) return available(undefined);
    this.audioBlockedReason = '';
    return available(undefined);
  }
}
