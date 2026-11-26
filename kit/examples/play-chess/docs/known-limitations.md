> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# play-chess 已知兼容限制

职责：保存本 App 尚未消除的兼容缺口及其验证方法。依据为[需求正本](requirements.md)、[设计正本](design.md)和当前生产函数；本文不改变产品要求，不连接设备或执行机械动作。

## BUG-PC-XFEN-001：中象反向原生文本未归一化

状态：2026-11-20 以当前 `core.js::observed` 主机探针复核，缺口仍存在；未执行新的实体换边或机械臂验收。

触发条件：视觉返回的中象 `nativeFen` 相对于引擎标准局面旋转了 180°。人类执红或执黑与文本方向是两个独立条件，不能仅靠选择执方消除差异。

当前调用关系为：

```mermaid
flowchart LR
    V[视觉 nativeFen] --> O[core.observed 解析并重新编码]
    O --> P[与引擎 plan.basePosition 比较]
    P -->|文本方向不同| R[BOARD_MISMATCH：拒绝当前坐标与动作请求]
```

`core.observed` 没有将明确反向的中象文本转换为引擎方向。`device.preciseBoardCommands` 将该结果与引擎局面比较时，会拒绝本来对应同一实体盘面的输入。此检查发生在当前坐标解析和机械动作之前。

## 主机复核方法

前置条件：安装 Node.js，从仓库根目录执行。命令仅调用纯逻辑模块，不使用 SDK 或设备连接。

```sh
node <<'JS'
const C = require('./play-chess/core.js');
const Mock = require('./play-chess/mock.js');
const config = {
  game: 'xiangqi', level: 1, humanSide: 'black',
  profile: Mock.profiles().find(p => p.gameType === 'chinese-chess')
};
const normal = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/P8/2P1P1P1P/1C5C1/9/RNBAKABNR';
const cells = C.board(normal, 10, 9, 'xiangqi');
const reversed = C.encode(cells.slice().reverse().map(row => row.slice().reverse()));
const result = C.observed(reversed, {format: 'xfen', value: normal}, config, false);
console.log(JSON.stringify({
  normalizationStillMissing: result.value === reversed,
  resultMatchesEnginePosition: result.value === normal
}));
JS
```

当前输出为 `{"normalizationStillMissing":true,"resultMatchesEnginePosition":false}`。这证明纯逻辑缺口，不证明目标机每次都会返回反向文本。

后续修复应分别保留原始观察身份和标准逻辑局面，覆盖正向、反向及两种执方，并确认不影响其他棋种。修复后的上述探针应与标准引擎局面一致；坐标精度和真实取放仍需独立验收。

## 与现有设计的边界

正常机器人行棋按 REQ-PC-011 依据原生动作完成回执确认引擎，不追加动作后视觉复核，见[开发规则](development-rules.md)及[Agent 规则](../AGENTS.md)。这是当前明确采用的产品行为，不列为本次文档整理新增的待修缺陷。

标准 FEN、实体逻辑格点和视觉执行坐标各有职责。可复用的转换与验证方法见视觉精确取放手册（上游参考：`../../docs/playbooks/use-precise-vision-coordinates.md`），接口字段以锁定平台契约为准。

本问题来自[跨 App 检查的 Git 快照](https://gitlab.sz.sensetime.com/st/eng/robot/develop/robot2/app/web-apps/web-apps/-/blob/4322202df6bab90d466d69c6ef031384cbb599e3/docs/records/2026-11-12-cross-app-engine-vision-tts-audit.md)。旧报告的 App 版本覆盖清单、现场结论和测试数量不作为本文件的当前验收结果。
