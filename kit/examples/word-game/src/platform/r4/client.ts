import type { R4Capabilities, R4DisplayInfo, R4Sdk } from './application-api';

import { createApplicationApi } from './device-sdk';


export type RuntimeState = 'ready' | 'foreground' | 'background' | 'shutdown';
export type ConnectionState = 'connecting' | 'ready' | 'unavailable';
export interface PlatformSnapshot {
  connection: ConnectionState;
  runtime: RuntimeState;
  capabilities?: R4Capabilities;
  display?: R4DisplayInfo;
  error?: string;
}

let connection: Promise<R4Sdk> | undefined;
let snapshot: PlatformSnapshot = { connection: 'connecting', runtime: 'foreground' };
let initializationSerial = 0;
let authorizationEpoch = 0;
const listeners = new Set<(value: PlatformSnapshot) => void>();
const keyListeners = new Set<(key: string) => void>();

function notifyAppLifecycle(state: RuntimeState): void {
  const lifecycle = (window as Window & {AppLifecycle?: {notify: (value: string) => void}}).AppLifecycle;
  if (lifecycle) lifecycle.notify(state);
}

function publish(update: Partial<PlatformSnapshot>): void {
  // 显示尺寸异步更新不改变 SDK 授权；前后台、连接与 capability 更新才使在途请求失效。
  if (['runtime', 'connection', 'capabilities'].some(key => Object.prototype.hasOwnProperty.call(update, key))) authorizationEpoch++;
  snapshot = { ...snapshot, ...update };
  for (const listener of listeners) listener(snapshot);
}

export function platformSnapshot(): PlatformSnapshot { return snapshot; }
/** 恢复事务在授权守卫通过后更新能力；后续请求必须使用新的授权代次。 */
export function updatePlatformCapabilities(capabilities: R4Capabilities): void { publish({ capabilities }); }
export function platformAuthorizationEpoch(): number { return authorizationEpoch; }

export function subscribePlatform(listener: (value: PlatformSnapshot) => void): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => { listeners.delete(listener); };
}

export function waitForPlatformConnection(timeoutMs = 15000): Promise<PlatformSnapshot> {
  if (snapshot.connection !== 'connecting' || !isForeground()) return Promise.resolve(snapshot);
  return new Promise(resolve => {
    let unsubscribe = () => {};
    const timer = AppLifecycle.page().timeout(() => { unsubscribe(); resolve(snapshot); }, timeoutMs);
    unsubscribe = subscribePlatform(value => {
      if (value.connection === 'connecting' && isForeground()) return;
      AppLifecycle.page().clearTimeout(timer);
      unsubscribe();
      resolve(value);
    });
  });
}

export function subscribeRobotKey(listener: (key: string) => void): () => void {
  keyListeners.add(listener);
  return () => { keyListeners.delete(listener); };
}

export function isForeground(): boolean {
  return snapshot.runtime !== 'background' && snapshot.runtime !== 'shutdown';
}

export function getR4Sdk(): Promise<R4Sdk> {
  if (!connection) {
    connection = Promise.resolve().then(() => {
      if (!window.DeviceSdk) throw new Error('R4 Web SDK 未加载');
      return AppLifecycle.connect({
        onKey(key) {
          if (isForeground()) for (const listener of keyListeners) listener(key);
        },
        onState(state) {
          notifyAppLifecycle(state);
          if (state === 'ready') return;
          if (state === 'background' || state === 'shutdown') {
            initializationSerial++;
            publish({ runtime: state, capabilities: undefined, display: undefined });
          } else {
            publish({ runtime: state });
            if (state === 'foreground') void initializePlatform();
          }
        },
      }).then(sdk => {

        return createApplicationApi(sdk, platformAuthorizationEpoch, isForeground);
      });
    });
  }
  return connection;
}

export async function initializePlatform(): Promise<void> {
  const serial = ++initializationSerial;
  publish({ connection: 'connecting', capabilities: undefined, display: undefined, error: undefined });
  try {
    const sdk = await getR4Sdk();
    if (serial !== initializationSerial || !isForeground()) return;
    let capabilities: R4Capabilities | undefined;
    // Remote 页面重载时，上一页面的只读观察可能尚未结束。仅重查明确未获锁的能力请求。
    for (let attempt = 0; attempt < 5; attempt++) {
      if (serial !== initializationSerial || !isForeground()) return;
      try { capabilities = await sdk.device.getCapabilities(); break; }
      catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'BUSY'
          || error.message !== 'Another SDK request is running' || attempt === 4) throw error;
        await new Promise<void>(resolve => AppLifecycle.page().timeout(resolve, 1000));
      }
    }
    if (!capabilities || serial !== initializationSerial || !isForeground()) return;
    let display: R4DisplayInfo | undefined;
    if (capabilities.capabilities.some(item => item.name === 'display.info' && item.available)) {
      try {
        display = await sdk.display.getInfo();
      } catch {
        // 旧 PC Remote 可能没有 display.info；屏幕继续按 CSS 自适应。
      }
    }
    // 初始化请求结束后才开放游戏请求，避免 Home/拍照与 display.info 争用事务锁。
    if (serial === initializationSerial && isForeground()) publish({ connection: 'ready', capabilities, display });
  } catch (error) {
    if (serial === initializationSerial && isForeground()) publish({ connection: 'unavailable', capabilities: undefined, display: undefined,
      error: error instanceof Error ? error.message : 'SDK 连接失败' });
  }
}
