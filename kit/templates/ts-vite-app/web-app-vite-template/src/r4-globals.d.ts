import type { ContractSdk } from '@r4/sdk';

type Connection = ContractSdk & {
  navigation: {showLauncher(): Promise<boolean>};
};
declare global {
  interface Window {
    DeviceSdk?: {
      connect(options?: {onKey?(key: string): void}): Promise<Connection>;
    };
  }
}

declare global {
  const R4I18n: {
    mount(): void;
    set(element: HTMLElement, chinese: string, english: string): void;
    bindDevice(connection: Connection): Promise<void>;
    handleKey(key: string, primary: HTMLElement): boolean;
  };
}
