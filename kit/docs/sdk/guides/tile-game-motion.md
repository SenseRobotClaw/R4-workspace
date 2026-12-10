# 字块游戏取放：Home、复合取放与 ready 恢复

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收实物取放和新观察复核。

适用：用机械臂搬运字母牌、棋子或类似小块，并且需要开局整理、判词后取子或失败恢复的 App。完整案例见 [Word Games 案例](../../case-studies/word-games.md)。

本文以参考 App 完整 Word Games（见 [案例](../../case-studies/word-games.md)） 和锁定契约 [arm-control](../generated/arm-control.md) 为基础。参考 App 的坐标、速度、模式号和恢复顺序只对已核对样机成立，不能直接复制到其他设备。

## 1. 先读能力，不发动作

发送任何运动前，读取并核对：

| 能力或字段 | 参考要求 | 用途 |
| --- | --- | --- |
| `arm.status` | 可用 | 读机械臂和棋盘状态 |
| `arm.home` | 可用 | 开局和取放后归位 |
| `arm.pieceTransfer` | 可用 | 单块复合取放 |
| `arm.jointReset` | 需要恢复时可用 | 异常后的 ready 复位 |
| `arm.boardMode` | 需要切模式时可用 | 无运动配置棋盘模式 |
| `arm.getStatus().connected` | `true` | 机械臂在线 |
| `arm.getStatus().state` | `idle` 或 `unknown` | 允许发下一条串行命令 |
| `arm.getStatus().board.mode` | 参考为 `1` 或 `7` | 字母搬运模式 |
| `worldTransfer.available` | `true` | 当前设备有毫米取放适配 |
| `worldTransfer.frame` / `unit` | `arm-world` / `mm` | 取放坐标帧和单位 |
| `worldTransfer.adapterId` | 非空字符串 | 发送时带回适配身份 |
| `worldTransfer.robotGeometryId` | 非空字符串 | 几何身份诊断 |
| `worldTransfer.nativeReachabilityCheck` | `true` | 原生可达检查通过 |
| `worldTransfer.destinationRegions` | 包含目标区域 | 目标区域已开放 |
| `worldTransfer.speed` / `pickSpeed` | 参考为 `15` / `1` | 参考 App 的速度要求 |
| `arm.pieceTransfer.options.regions` | 包含目标区域 | 当前插件开放的区域 |
| `arm.pieceTransfer.options.frames` | 包含 `arm-world` | 当前插件支持的坐标帧 |

当前锁定契约的 `arm.transferPiece.options.regions` 列出 `board-interior` 和 `discard-left`。参考 App 还使用 `discard-right`；这类区域必须在实际 `options.regions` 和 `worldTransfer.destinationRegions` 中都出现，不能照抄。

## 2. Home 只负责归位

`arm.home` 的完成判据是 `completed === true`。Home 不是来源坐标，也不是“已经回到可开始游戏”的完整证明。

参考顺序：

1. 读取能力和 `arm.getStatus`。
2. 调用 `arm.home({})`。
3. 核对 `completed === true`。
4. 等待参考 App 使用的 300 ms 物理稳定时间。
5. 重新观察，来源必须来自 Home 完成后的新帧。

`arm.home` 的契约还提供 `completionEvidence: "arm.getStatus.lastHome"`。需要更强证据时，读 `lastHome` 或等价的完成记录；不要只用页面提示或 `showLauncher` 返回推断归位。

Home 失败或完成未确认时：

- 未发后续动作：返回 `blocked`，保留原因。
- Home 已发但没有完成回执：保留 `unknown`，不启动视觉取放，不自动重发。
- 不要把“重新打开页面”当成 Home 成功。

## 3. 复合取放

参考请求：

```js
const status = await sdk.arm.getStatus();
const adapter = status.worldTransfer;
if (!status.connected || !["idle", "unknown"].includes(status.state)) {
  throw new Error("机械臂当前不可发送取放");
}
if (![1, 7].includes(status.board?.mode)) {
  throw new Error("当前棋盘模式不支持字母取放");
}
if (!adapter?.available
  || adapter.frame !== "arm-world"
  || adapter.unit !== "mm"
  || adapter.nativeReachabilityCheck !== true
  || !adapter.adapterId
  || !adapter.robotGeometryId
  || !(adapter.destinationRegions || [adapter.destinationRegion]).includes("board-interior")
  || adapter.speed !== 15
  || adapter.pickSpeed !== 1) {
  throw new Error("当前取放适配不满足要求");
}

const result = await sdk.arm.transferPiece({
  frame: "arm-world",
  adapterId: adapter.adapterId,
  from: { x: source.x, y: source.y },
  to: { x: target.x, y: target.y },
});
```

要求：

- `from` 来自当前可信帧的 `planarPosition.armWorld`，并且 `mappingId`、帧、单位、高度一致。
- `to` 来自当前帧的目标格中心或当前设备公告的目标解析。
- `from` 和 `to` 都是 `arm-world`、毫米；不要把图像坐标、`visionGrid` 或 `armGrid` 直接传入。
- `adapterId` 必须是发送前刚读取的当前值；取起后适配身份变化要停止。
- 结果必须满足 `completed === true` 和 `verification === "required"`。`verification: "required"` 表示必须用新观察复核，不是已经完成。
- 原生 26 在契约中映射为 `DEVICE_ERROR`、`reason: "EMPTY_PICK"`、`operationOutcome: "unknown"`。它不能证明泵已开启、吸盘已下压或字母已吸起。
- 空吸恢复以当前契约的 `emptyPick` 和设备版本为准。参考 App 的显式取放路径使用受控 ready 恢复，并在恢复后重新观察；不要把 `resetJoint` 当成旧搬运成功。

正常取放后，参考 App 再调用一次 `arm.home`，核对完成，等待 300 ms，然后取两张新帧复核来源、目标和中央库存。

## 4. ready 恢复

已发动作失败、超时、断线或完成未确认时，结果保留为 `unknown`。不要重放旧动作，也不要并发补发。

参考恢复顺序：

1. 确认上一请求已经返回，且没有其他动作在途。
2. 读取能力，确认 `arm.jointReset` 可用。
3. 调用 `arm.resetJoint({})`。
4. 核对 `completed === true` 且 `state === "ready"`。
5. 等待参考 App 使用的 300 ms。
6. 调用 `arm.getStatus`，核对 `connected === true`、`state` 为 `idle` 或 `unknown`、`worldTransfer.available !== false`。
7. 重新读取 `device.getCapabilities()`，刷新能力快照。
8. 用两张新帧核对实际库存；旧计划、旧来源和旧适配缓存全部作废。

`arm.resetJoint` 的契约选项：

| 选项 | 参考值 | 含义 |
| --- | --- | --- |
| `purpose` | `ready` | 回到可操作姿态 |
| `target.j1` / `target.j2` | `0` / `0` | 零关节位 |
| `speed` | `0` | 速度档 |
| `retryPolicy.maxAttempts` | `1` | 不循环重试 |
| `retryPolicy.unknownOutcome` | `stop` | 未知结果停止 |

`arm.resetJoint` 和 `arm.home` 不是同一个动作。参考 App 用 Home 做正常归位，用 `resetJoint` 做异常后的 ready 恢复；不要擅自互换。

如果 `arm.jointReset` 未公告，或恢复回执不完整：

- 保留 `unknown` 和最后阶段。
- 报告平台缺项，不循环发送 `resetJoint`。
- 不用重启、重装或修改状态文件清除未知。

## 5. 棋盘模式准备

需要切到字母搬运模式时，只在能力公告支持的情况下调用：

```js
const changed = await sdk.arm.setBoardMode({ boardMode: 1, confirm: true });
if (changed.completed !== true || changed.board?.mode !== 1) {
  throw new Error("棋盘模式配置未确认");
}
const verified = await sdk.arm.getStatus();
if (!verified.connected || verified.board?.mode !== 1) {
  throw new Error("棋盘模式回读不一致");
}
```

参考 App 的规则：

- 模式 `1` 和 `7` 视为可用，保持原值。
- 其他已知模式按设备公告的无运动配置接口切到 `1`。
- `arm.setBoardMode` 的 `movesArm` 必须为 `false`，且 `confirmationRequired === true`。
- 配置回执和 `getStatus` 回读同时通过，才生成来源帧。
- 配置失败只返回本次错误，不建立后续动作锁止；重新观察或重新配置由业务决定。

`initialize` 的请求规格、`arm.getStatus().board.mode` 和实物识别是三件事，不能互相替代。

## 6. 失败语义

| 阶段 | 结果 | 后续 |
| --- | --- | --- |
| 发送前参数/能力/状态拒绝 | `blocked` 或 `occupied` | 修正后重新开始，未产生物理副作用 |
| `transferPiece` 已发，返回明确失败 | `unknown` | 保留阶段和原生码，按恢复协议处理 |
| `transferPiece` 已发，超时/断线 | `unknown` | 不重放，不并发补发 |
| `transferPiece` 完成，但 Home 未确认 | `unknown` | 先确认 Home，再决定恢复 |
| `transferPiece` 和 Home 完成，复核失败 | `unknown` | 只补观察，不重放取放 |
| 恢复 ready 完成，但新帧不一致 | `unknown` | 保留现场，按新帧重新规划或停止 |

不能把“页面关闭”“返回 Launcher”“新安装包”“重启 Service”当成动作取消或完成的证明。

## 7. 最小顺序

```text
读能力与状态
  → Home（需要时）
  → 等待 + 新观察
  → 选择当前帧来源和目标
  → transferPiece
  → 核对 completed + verification
  → Home
  → 等待 + 两张新帧
  → 核对来源、目标、中央库存
  → 完成；或按 unknown 恢复
```

任何一步没有完成证据，都不进入依赖它的下一步。取放与 Home 是串行的；不能并发。

## 8. 不应照搬

- `board.mode` 的 `1`/`7`、速度 `15`/`1`、300 ms、10 mm 最小距离都来自参考样机或参考策略。
- `arm.transferPiece` 的区域以实际 `options.regions` 为准；当前锁定契约不包含 `discard-right`。
- 参考 App 的 `go_x13` 几何、左盒内框和原生行程只对已核对设备成立。
- Home 后开局是参考 App 的业务选择，不是所有 App 的默认准备姿态。
- `arm.resetJoint` 成功不等于旧取放成功；仍需新观察。
