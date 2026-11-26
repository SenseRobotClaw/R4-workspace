/** 共用观察诊断文案；按原因码和交互方式生成提示，不修改观察或决定可信度。 */
import type { BoardObservation } from '../../platform/ports/survival-extension';
import { centralInventoryAmbiguities } from './game-inventory';
import { gameZoneCandidates, MINIMUM_OBSERVATION_CONFIDENCE,
  orderedCandidates, validZoneQuality, type ObservationAssessment } from './observation-policy';
/** 点名低分候选并给出现场调整方法；模型分数不等于识别准确率。 */
function lowConfidenceGuidance(observation: BoardObservation, compact = false, retry = '等待重新识别', threshold = MINIMUM_OBSERVATION_CONFIDENCE): string {
  const labels = { 'word-game': '上半拼词区', 'wait-game': '下半待用区' };
  const uncertain = Object.entries(labels).flatMap(([region, label]) =>
    orderedCandidates(observation.zones?.[region as keyof typeof labels] || []).flatMap((tile, index) =>
      tile.confidence <= threshold
        ? [`${label}第 ${index + 1} 块 ${tile.letter.toUpperCase()}（置信度 ${(tile.confidence * 100).toFixed(1)}%，要求大于 ${(threshold * 100).toFixed(1)}%）`] : []));
  if (compact) return `${uncertain[0]}${uncertain.length > 1 ? `等 ${uncertain.length} 块分数未达标` : ''}；请核对该牌字母、摆正牌面后${retry}。`;
  const detail = uncertain.join('、');
  return `${detail}；请核对字母，将牌摆正、分开，避免遮挡或反光，再重新观察`;
}

/** 根据同帧棋盘矩形与检测框定位具体边界；不把画面方位当作游戏分区。 */
function boundaryLocation(observation: BoardObservation, tile: NonNullable<BoardObservation['zones']>['boundary'][number]): string {
  const rect = observation.gameZone?.pixelRect, projection = observation.projection, box = tile.projectedBox;
  if (!rect || !projection || !box || rect.length !== 4 || !rect.every(Number.isFinite)
    || !Number.isFinite(projection.width) || !Number.isFinite(projection.height)
    || projection.width <= 0 || projection.height <= 0 || rect[0] < 0 || rect[1] < 0
    || rect[2] > projection.width || rect[3] > projection.height || rect[0] >= rect[2] || rect[1] >= rect[3]
    || ![box.x, box.y, box.width, box.height, tile.centerX, tile.centerY].every(Number.isFinite)
    || box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0
    || box.x + box.width > 1 + 1e-9 || box.y + box.height > 1 + 1e-9)
    return '边界位置数据不完整或无效，暂不能定位；请等待下一帧';
  const [left, top, right, bottom] = [rect[0] / projection.width, rect[1] / projection.height,
    rect[2] / projection.width, rect[3] / projection.height];
  const xEnd = box.x + box.width, yEnd = box.y + box.height, middle = (top + bottom) / 2;
  const edges: string[] = [];
  if (box.x < left) edges.push('伸出棋盘左边缘（邻接左弃牌区）');
  if (xEnd > right) edges.push('伸出棋盘右边缘（邻接右弃牌区）');
  if (box.y < top) edges.push('伸出棋盘上边缘');
  if (yEnd > bottom) edges.push('伸出棋盘下边缘');
  if (box.y < middle && yEnd > middle) {
    const fraction = (tile.centerX - left) / (right - left);
    const side = fraction < 1 / 3 ? '左侧' : fraction > 2 / 3 ? '右侧' : '中部';
    edges.push(`跨过上下分隔线（棋盘${side}，上半拼词区与下半待用区之间）`);
  }
  if (!edges.length) return '在棋盘内，但本帧无法确定跨越哪条边界；请等待下一帧';
  const action = edges.length === 1 && edges[0].startsWith('跨过上下')
    ? '请将整块牌放在上半拼词区或下半待用区内' : '要参与游戏，请将整块牌放入棋盘上半或下半区；弃牌请放在棋盘外';
  return `${edges.join('；')}。${action}`;
}

/** 只提示中心在棋盘内的跨界候选；主提示保留首项，帮助列出所有具体边界。 */
function boundaryGuidance(observation: BoardObservation, compact = false): string {
  const raw = observation.zones?.boundary || [];
  const candidates = orderedCandidates(centralInventoryAmbiguities(observation).filter(tile => tile.region === 'boundary'));
  if (raw.length && !candidates.length) return `棋盘外候选 ${raw.map(tile => tile.letter.toUpperCase()).join('、')} 已忽略，不参与游戏，不影响开局和库存核验。`;
  if (!candidates.length) return '设备报告有牌跨分区，但未返回对应字母和位置，暂不能定位；请等待重新识别。';
  const labels = candidates.map(tile => `候选 ${tile.letter.toUpperCase()}，${boundaryLocation(observation, tile)}`);
  return `棋盘内有 ${candidates.length} 块跨界候选：${compact ? labels[0] : labels.join('；')}。`;
}

/** 仅比较本帧已返回的模型分数与应用门槛，不推断实际漏检牌数。 */
function confidenceGap(observation: BoardObservation): string {
  const candidates = gameZoneCandidates(observation);
  if (!candidates.length) return '差距：游戏区未检测到字母牌，无法计算置信度差距';
  const scores = candidates.map(tile => tile.confidence);
  if (scores.some(score => !Number.isFinite(score) || score < 0 || score > 1)) return '差距：置信度数据无效，无法计算';
  const lowest = Math.min(...scores);
  const gap = Math.max(0, MINIMUM_OBSERVATION_CONFIDENCE - lowest);
  return `差距：游戏区最低置信度 ${(lowest * 100).toFixed(1)}%，要求大于 ${(MINIMUM_OBSERVATION_CONFIDENCE * 100).toFixed(1)}%，`
    + (gap > 0 ? `还差 ${(gap * 100).toFixed(1)} 个百分点` : lowest > MINIMUM_OBSERVATION_CONFIDENCE ? '已达到置信度门槛' : '尚未超过置信度门槛');
}

/** 将四区候选整理为现场核对文本，不表示检测准确或库存可信。 */
export function zoneObservationSummary(observation: BoardObservation): string {
  if (!observation.zones) return '';
  const labels = { 'word-game': '上半拼词区', 'wait-game': '下半待用区', 'discard-left': '左弃牌区', 'discard-right': '右弃牌区', boundary: '跨界', outside: '区域外' };
  const summary = Object.entries(labels).map(([region, label]) => {
    if (observation.letterScope === 'game-zone' && ['discard-left', 'discard-right', 'outside'].includes(region))
      return `${label}：未检测`;
    const tiles = orderedCandidates(observation.zones![region as keyof typeof labels]);
    return `${label} ${tiles.length}：${tiles.map(tile => tile.letter.toUpperCase()).join(' ') || '无候选'}`;
  }).join('\n');
  const issueLabels: Record<string, string> = {
    'invalid-detection': '检测数据无效', 'incomplete-zones': '分区数据不完整', 'no-detections': '未检测到字母牌',
    'low-confidence': lowConfidenceGuidance(observation), 'overlapping-detections': validZoneQuality(observation, -1) ? '设备报告检测框重叠，但中央区框未超过应用重叠门槛' : '中央检测框无效或明显重叠；请核对检测明细',
    'boundary-detection': boundaryGuidance(observation), 'outside-detection': centralInventoryAmbiguities(observation).some(tile => tile.region === 'outside')
      ? '区域外候选影响中央库存，请核对牌面后重新观察'
      : observation.zones.outside.length ? '外围区域外候选不参与中央库存，不阻断开局' : '设备报告区域外候选但未返回对应位置，暂不能定位',
    'hand-not-checked': observation.handChecked === true ? '设备手检结果与 hand-not-checked 诊断标记不一致' : '未检查手掌；请检查设备是否支持手掌检测',
    'hand-present': observation.handPresent === true ? '检测到手掌；请将手移出棋盘检测区，再重新观察' : '设备手检结果与 hand-present 诊断标记不一致，不能据此判断现场有手掌',
  };
  const issueCodes = new Set(observation.observationIssues || []);
  issueCodes.delete('low-confidence');
  if (gameZoneCandidates(observation).some(tile => tile.confidence <= MINIMUM_OBSERVATION_CONFIDENCE)) {
    issueCodes.add('low-confidence');
  }
  const issues = [...issueCodes].map(issue => issueLabels[issue]).filter(Boolean);
  return [summary, confidenceGap(observation), ...issues.map(issue => `本次检查：${issue}`)].join('\n');
}

export interface ObservationPresentation { retry?: 'manual' | 'automatic'; diagnosticLabel?: string }
/** 主提示与诊断共用本次评估原因；手动模式不承诺自动重采。 */
export function formatObservationAssessment(result: ObservationAssessment, options: ObservationPresentation = {}): string {
  const retry = options.retry === 'manual' ? '重新观察' : '等待重新识别';
  const help = options.diagnosticLabel || '帮助';
  const issue = result.issue, frame = result.frame;
  if (!issue) return '观察已通过校验。';
  switch (issue.code) {
    case 'HAND_UNCHECKED': return `设备尚未返回有效手掌检查结果，暂不能确认库存；请${retry}。`;
    case 'HAND_PRESENT': return options.retry !== 'manual'
      ? '本帧检测到手掌，正在继续检测下一帧；手掌移开后会自动恢复。'
      : '本帧检测到手掌，请将手移出游戏区后重新观察。';
    case 'LAYOUT_INVALID': return `设备返回的游戏分区结构缺失或不匹配，暂不能确认库存；请查看${help}。`;
    case 'CONFIDENCE_INVALID': return `设备返回的字母置信度数据无效，暂不能确认库存；请查看${help}。`;
    case 'LOW_CONFIDENCE': return lowConfidenceGuidance(frame, true, retry, issue.limit);
    case 'CENTRAL_BOUNDARY': return boundaryGuidance(frame, true);
    case 'CENTRAL_OUTSIDE': return `本帧检测到影响中央库存的区域外字母牌；请核对牌面后${retry}。`;
    case 'INCOMPLETE': return '设备未确认游戏区完整覆盖，暂不能确认库存；若持续出现，请检查相机画面。';
    case 'BOX_INVALID': return `设备返回的中央字母检测框缺失或无效，暂不能确认库存；请查看${help}。`;
    case 'OVERLAP': return `本帧中央字母检测框明显重叠；请核对是否叠放并分开字母牌，${retry}。`;
    case 'TIMESTAMP_INVALID': return `设备未返回有效拍摄时间，暂不能采用本帧；请${retry}。`;
    case 'INVENTORY_INVALID': return '设备未返回可核对的中央字母库存，请重新观察。';
    case 'FRAME_REPEATED': return '设备返回重复或早于上次的观察，未采用本帧；请重新观察。';
    case 'FRAME_OLD': return `设备返回的图像已超过 ${issue.limit! / 1000} 秒有效期，未采用本帧；请重新观察。`;
    case 'FRAME_FUTURE': return `拍摄时间比当前时间超前超过 ${issue.limit! / 1000} 秒，未采用本帧；请检查设备时间后重新观察。`;
    case 'UNTRUSTED': return `本帧未通过库存结构或可信标记校验，尚不能确定具体原因；请查看${help}中的设备诊断。`;
  }
}
