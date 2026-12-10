# 字母与字块游戏的四区观察

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收真实观察、分区和同帧分页。

适用：需要同时识别词区、待用区和左右弃牌区的字母游戏。典型流程是 Home → 观察 → 拼词/判词 → 取放 → 两张新帧复核。完整案例见 [Word Games 案例](../../case-studies/word-games.md)。

本文以参考 App 完整 Word Games（见 [案例](../../case-studies/word-games.md)） 的 `vision.observeLetters` 调用为例。字段和阈值来自该 App 的适配代码，属于**参考形状**，不替代锁定契约。实际设备必须先读 `device.getCapabilities()`，按公告的 `available`、`actions` 和 `options` 决定请求。锁定参考见 [vision-observe](../generated/vision-observe.md)。

## 1. 能力协商

请求前确认：

- `vision.observeLetters` 可用。
- `options.recognitionScope === "game-zones"`。
- `options.handRegions` 包含要用的 `handRegion`；四区玩法通常用 `board`。
- `options.letterRegions` 包含 `letterRegion`；中央裁剪用 `game-zone`。
- `options.pageSize === 4`，且 `vision.observationPage` 可用。
- 需要手检时，`options.handDetectionAvailable === true`。

参考调用：

```js
const info = await sdk.device.getCapabilities();
const vision = info.capabilities.find(
  (item) => item.name === "vision.observeLetters" && item.available
);
if (!vision
  || vision.options?.recognitionScope !== "game-zones"
  || !vision.options.handRegions?.includes("board")
  || !vision.options.letterRegions?.includes("game-zone")
  || vision.options.pageSize !== 4) {
  throw new Error("设备未公告四区字母观察能力");
}

const summary = await sdk.vision.observeLetters({
  camera: "board-left",
  detectHand: true,
  handRegion: "board",
  letterRegion: "game-zone",
});
```

`handRegion: "board"` 检查插件配置的棋盘范围有没有手；`letterRegion: "game-zone"` 只把中央游戏区送入字母检测。两者解决不同问题，不能用一个代替另一个。

## 2. 摘要与分页

摘要只描述本帧，不包含全部候选。必须用同一个 `observationId` 读取全部分页。

摘要至少核对：

| 字段 | 参考要求 | 作用 |
| --- | --- | --- |
| `observationId` | 8–128 位字母、数字、`_`、`-` | 同帧身份 |
| `candidateCount` | 0–300 | 总候选数 |
| `pageSize` | 4 | 每页候选数 |
| `pageCount` | `ceil(candidateCount / 4)` | 页数 |
| `capturedAtMs` | 有限正数 | 时效与两帧递增 |
| `scope` | `"game-zones"` | 四区模式 |
| `coordinateFrame` | `"projected-normalized"` | 投正图归一化坐标 |
| `letterScope` | 等于请求的 `letterRegion` | 字母检测范围 |
| `handScope` | 等于请求的 `handRegion` | 手检范围 |
| `zones` | 六个分区数组 | 分区候选 |
| `projection`、`gameZone` | 有宽高、矩形和 mapping | 几何身份 |

每页核对：

- 返回的 `observationId` 与摘要相同。
- `pageIndex` 等于请求页。
- `pageCount` 与摘要相同。
- `candidates.length === Math.min(4, candidateCount - 已读数量)`。
- 每个候选的 `detectionIndex` 等于全局序号，且不重复。
- 候选的 `letter`、`confidence`、`centerX`/`centerY`、`projectedBox`、`region` 完整。
- `planarPosition.mappingId` 与摘要的 mapping 一致；不一致时保留诊断，不能作为动作来源。

任何一页失败或身份不一致，都不能交付部分库存，也不能在本请求内自动补拍。

## 3. 结果字段

| 字段 | 含义 | 可以用于 | 不能推断 |
| --- | --- | --- | --- |
| `boardComplete` | 本帧匹配区域的处理是否完整 | 完整性门禁 | 无漏检、无遮挡 |
| `handChecked` | 是否执行了手检 | 判断 `handPresent` 是否有意义 | 手一定没有 |
| `handPresent` | 手检结果 | 有手时拒绝本帧 | 手的位置和运动方向 |
| `handPixelRect` | 手检范围 | 核对覆盖 | 手一定覆盖了目标 |
| `recognitionTrusted` | 上游质量标志 | 质量门禁 | 具体业务对象有效 |
| `recognitionConfidence` | 中央区最低分等统计 | 诊断 | 单个候选的分数 |
| `observationIssues` | 本帧质量原因 | 解释拒绝 | 可直接改写为通过 |
| `sceneMotion` | 场景运动估计 | 诊断/稳定性 | 独立恢复条件 |
| `projectedLetters` | 本帧全部原始检测 | 与分区候选对账 | 跨帧实体身份 |
| `zones` | 六个分区的候选 | 库存、占用、排序 | 动作坐标 |
| `gameTiles` / `bankTiles` | 兼容字段 | 旧调用方 | 四区分区语义 |

`handPresent` 只在 `handChecked === true` 时有意义。`boardComplete` 不是“所有字母都识别到了”，而是本帧处理完整；库存仍要用候选和业务规则核对。

## 4. 六个分区

中央矩形取自 `gameZone.pixelRect = [left, top, right, bottom]`，垂直中点 `middle = (top + bottom) / 2`。

| 分区 | 参考矩形 | 典型用途 |
| --- | --- | --- |
| `word-game` | `[left, top, right, middle]` | 当前拼写的词 |
| `wait-game` | `[left, middle, right, bottom]` | 待用字母 |
| `discard-left` | `[0, top, left, bottom]` | 左侧弃牌 |
| `discard-right` | `[right, top, width, bottom]` | 右侧弃牌 |
| `boundary` | 与任一区域相交但不完整包含 | 跨区/边界歧义 |
| `outside` | 不与任何区域相交 | 区域外 |

归区规则：

1. 候选框完整落在一个区域内，归该区域。
2. 候选框不完整落在任何区域，但与至少一个区域相交，归 `boundary`。
3. 与所有区域都不相交，归 `outside`。
4. 每个 `detectionIndex` 必须恰好出现一次；分区候选必须与 `projectedLetters` 一一对应。

参考 App 还会把 `boundary`/`outside` 分成两类处理：

- 候选中心落在中央矩形外：视为外围，不影响中央库存。
- 候选中心落在中央矩形内或边界线上：视为中央歧义，拒绝本帧推进。

不要用 `boundary` 标签直接断言物体在实体棋盘外。先看 `outsideBoard`、中心和本帧原图。

## 5. 质量门禁

参考 App 的质量条件：

- `boardComplete === true`。
- `handChecked === true`，且 `handPresent === false`；显式允许手在画面内时才例外。
- 中央区每个候选的 `confidence` 严格大于阈值；参考阈值 `0.7`，等于 `0.7` 不通过。
- 任意两个中央候选框的重叠面积不超过较小框面积的 50%。
- 所有候选的框有效、宽高为正、归一化坐标在 `[0,1]`。
- `capturedAtMs` 有效；参考时效为 30 秒历史、1 秒未来容差。
- `recognitionTrusted === true`，或 `observationIssues` 全部是已定位外围候选等可解释原因。

这些是参考策略，不是平台统一常量。换设备、换模型或换布局时重新核对阈值和区域。

`recognitionTrusted` 和 `no-detections` 描述中央区统计。只在左侧存在 A、中央为空时，不能用 `no-detections` 拒绝取料；必须先看完整候选和同帧原图。

## 6. 两帧复核

动作和末尾 Home 完成后，参考 App 等待 300 ms，再连续取得两张新帧：

- 两张帧的 `capturedAtMs` 必须递增。
- 两张帧都必须通过完整性、手检和中央库存校验。
- 来源附近不再有原字母。
- 目标区域出现预期字母，且只有一个匹配。
- 中央库存守恒；不能靠单帧或旧 `observationId` 证明完成。

首帧 `sceneMotion === 1` 时立即补采一张稳定帧，不添加固定 `sleep`。等待 300 ms 只用于动作后的物理稳定，不是普通观察的固定节奏。

如果动作结果未知，先按[字块游戏取放](tile-game-motion.md)完成恢复和新帧核验，再恢复自动观察。不要在未知运动后直接用旧计划发下一块。

## 7. 坐标边界

| 数据 | 坐标/单位 | 用法 |
| --- | --- | --- |
| `centerX`/`centerY`、`projectedBox` | 投正图归一化 | 归区、排序、框重叠 |
| `visionGrid`、`armGrid` | 视觉/机械臂网格估计 | 诊断和映射核对 |
| `armWorld` | `arm-world`，mm | 当前适配支持时作为取放来源 |
| `game-observation` 的 `x`/`y` | 中央区相对比较坐标 | 词序、库存比较 |
| `mappingId` | 映射身份 | 确认来源属于本帧 |

只有 `planarPosition.armWorld` 可以作为毫米来源，并且要同时满足 `mappingId` 匹配、`motionEligible === false`、帧和单位正确、来源在公开棋盘范围内。图像坐标、`visionGrid` 和 `armGrid` 不能直接发给机械臂。参考 App 的字母平面高度为 `-5 mm`，换设备要重新核对。

## 8. 最小调用骨架

```js
// summary 来自第 1 节的 observeLetters 返回
const pages = [];
for (let pageIndex = 0; pageIndex < summary.pageCount; pageIndex++) {
  const page = await sdk.vision.getObservationPage({
    observationId: summary.observationId,
    pageIndex,
  });
  if (page.observationId !== summary.observationId
    || page.pageIndex !== pageIndex
    || page.pageCount !== summary.pageCount) {
    throw new Error("观察分页身份不一致");
  }
  pages.push(...page.candidates);
}

const candidates = pages;
const word = candidates.filter((item) => item.region === "word-game");
const wait = candidates.filter((item) => item.region === "wait-game");
const leftDiscard = candidates.filter((item) => item.region === "discard-left");
const rightDiscard = candidates.filter((item) => item.region === "discard-right");
const boundary = candidates.filter((item) => item.region === "boundary");
const outside = candidates.filter((item) => item.region === "outside");

if (candidates.length !== summary.candidateCount) {
  throw new Error("候选数量与摘要不一致");
}
```

排序、选词和计分属于 App 规则，不属于 SDK。参考 App 按 `centerX` 从左到右排列词区，再用库存和词库校验；其他 App 要按自己的业务规则实现。

## 9. 限制

- 参考阈值、分区矩形、`pageSize` 和 300 ms 稳定等待都只对已核对设备成立。
- 不能从部分分页生成库存或动作。
- 不能把 `boundary`、`no-detections`、`recognitionTrusted` 当成物理事实。
- 不能把图像坐标、`visionGrid` 或 `armGrid` 直接作为机械臂请求点。
- 不能在没有新 `observationId` 和两张新帧时报告完成。
