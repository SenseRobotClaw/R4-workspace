import type { BoardObservation, FeatureResult, SurvivalExtensionPort, TileTransfer } from '../ports/survival-extension';

const unavailable = <T>(reason: string): FeatureResult<T> => ({ kind: 'unavailable', reason });

// 无设备的主机夹具端口，只返回不可用，不伪造观察或取放。
export const unavailableSurvivalExtension: SurvivalExtensionPort = {
  async observeLetters(): Promise<FeatureResult<BoardObservation>> {
    return unavailable('R4 已提供实验性棋盘观察；当前 Word Games 尚未接入并验收完整棋盘识别，因此本局不能据此计分。');
  },
  async movePiece(_move: TileTransfer): Promise<FeatureResult<{ verification: 'required' }>> {
    return unavailable('当前 SDK 尚不支持字母牌复合取放');
  },
};
