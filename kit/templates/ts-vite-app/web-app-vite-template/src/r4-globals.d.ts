import type { ContractSdk } from './generated/sdk-generated';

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
