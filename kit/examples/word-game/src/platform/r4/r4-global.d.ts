/** 当前仓库公共 SDK 全局入口；仅供单例客户端连接。 */
import type { DeviceSdk } from './device-sdk';

declare global {
  interface Window {

    DeviceSdk?: { connect(options?: {
      onKey?: (key: string) => void;
      onState?: (state: 'ready' | 'foreground' | 'background' | 'shutdown') => void;
    }): Promise<DeviceSdk> };
  }
}
export {};
