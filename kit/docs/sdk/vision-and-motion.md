# 视觉定位与机械臂搬运

调用前先查[资源生命周期与同页重复](../reference/lifecycle.md)、[错误原文](../reference/errors.md)、[按键](../reference/keys.md)。字母观察后不要循环初始化另一相机配置。


App 先描述要选的对象和目标格，再核对底层返回的来源坐标、目标坐标及适配能力。开发者从[任务索引](api-reference.md)进入。本指南按套件锁定的契约 1.3.0 编写，接口公告见[生成参考](generated/README.md)。

| 用户任务 | 调用顺序 | 发动作前要确认的结果 |
| --- | --- | --- |
| 找到左侧 A | observeLetters → getObservationPage | 唯一候选 A、discard-left、同一 observationId、识别质量 |
| 按毫米坐标搬字母 | 字母观察 → getStatus → transferPiece → 新观察 | 当前适配器覆盖来源和目标区域，两个点均为 arm-world/mm |
| 移到棋盘格 (5,5) | getStatus → moveTo | 目标属于当前设备坐标，boardMode 从状态取得；底层仍会复核模式及参数 |
| 棋类棋子偏离交点 | initialize → classify → locate → observe → resolveCoordinates → moveTo | 当前棋类快照解析的精确 board/grid 来源和目标 |
| 整盘摆棋 | piecePlacement 的发现、创建和执行方法 | 公开 profile、作业状态及完成证据 |

做字母、字块或单词游戏（四区库存、开局整理、取子复核、ready 恢复）时，先读[四区观察](guides/tile-game-observation.md)和[字块游戏取放](guides/tile-game-motion.md)。本页的“左侧 A”和“棋盘 A 到左棋盒”案例只覆盖单对象流程，不能替代四区库存与两帧复核规则。

## 先区分实物棋盘与机械臂配置

arm.getStatus().board.mode 是机械臂当前坐标配置，不是相机对实物棋盘的分类结果。visionControl.initialize 的 gameType/profile 是请求规格，也不能当成检测结果。配置与实物不一致时，应先核对公开视觉流程。

1. 从 device.getCapabilities() 核对视觉 profiles、分类、定位、释放及 arm.setBoardMode 的公告。
2. 按支持规格 initialize，再调用 classify 验证实物。分类结果必须与本 App 支持的规格匹配。
3. 在同一 sessionId 调用 locate，检查轮廓完整性。失败时释放会话，停止后续配置。
4. 释放视觉会话，再读取机械臂状态。当前 App 的 go-13 路径在识别和定位通过后使用公开配置 1；其他规格没有自动转换规则。
5. 需要同步时调用 arm.setBoardMode({boardMode:1,confirm:true})，然后重新 getStatus 核对配置与范围。此接口需要 arm.motion，但自身不移动机械臂。
6. 配置回读通过后，重新观察字母并检查当前 worldTransfer、来源和目标坐标。配置成功不等于坐标解析和取放验证成功。

同一视觉会话的 classify、locate 各执行一次。初始化后，无论成功、失败或页面失活，都要尝试 release。未确认会话释放时停止后续配置。示例实现位于工作区用户 App apps/left-a-to-center/board-setup.js；它只支持现场 13 路规格，不是通用棋盘识别器。基础调用规范见[视觉参考](generated/vision-control.md)及[机械臂参考](generated/arm-control.md)。

capability 的 available 可能受 App 权限限制。arm.getStatus().worldTransfer.available 描述当前设备适配；二者必须分别记录。尚未申请 arm.pieceTransfer 不能证明设备没有毫米取放适配。真正发送取放前仍须核对权限和方法可用性。

## 字母观察

调用 `vision.observeLetters({camera:"board-left",detectHand:true,letterRegion:"full-frame",handRegion:"game-zone"})` 前先核对设备公告支持这些选项。从摘要保存 `observationId`、候选总数和分页信息。逐页读取 `vision.getObservationPage({observationId,pageIndex})`，校验返回页身份、索引和候选数。按候选的 `letter`、`region`、置信度及数据完整性选择来源。

`discard-left` 表示投正图左侧区域。检查 `handPixelRect` 与 `handInferencePixelRect` 的实际覆盖范围，再判断来源和目标是否已经检查。当前 game-zone 手检只覆盖中央区域。读取 `vision.getObservationPreview({observationId,mode:"annotated"})` 可以查看同帧图像，资源地址按[Runtime 规则](generated/runtime.md)使用。

## 选择执行坐标

| 数据 | 坐标与单位 | 可用于什么 |
| --- | --- | --- |
| 识别框与中心 | 投正图的归一化图像位置 | 展示、区域和占用判断 |
| planarPosition.armGrid | 视觉投正几何中的网格 | 诊断和映射核对 |
| planarPosition.armWorld | arm-world，mm | 当前适配支持时作为复合取放来源 |
| resolveCoordinates 的取放点 | 当前视觉会话的 board/grid | 原值传给对应的 arm.moveTo |
| 用户目标 (5,5) | 逻辑格点 | 必须由当前设备或公开的目标解析规则确定执行点 |

App 必须一起校验坐标帧、单位、映射身份、观察时效和数值。保持精确小数。SDK 没返回可用来源时，报告来源解析失败。目标格有效并不能证明识别点已映射到该目标使用的执行坐标。

`arm.moveTo` 接受 `frame:"board"`、从当前状态读取的 `boardMode`、有限的 `x/y`、`action` 和公告的可选速度。模式编号作为传输字段使用。开发者提示直接显示目标位置与具体失败原因。底层会复读模式，参数读取失败或模式变化时拒绝动作。当前契约的 finite-raw 坐标由底层校验，状态中的边界用于诊断。

`arm.transferPiece` 当前接受 `{frame:"arm-world",adapterId,from:{x,y},to:{x,y}}`。参数单位为 mm，适配身份来自发送前的 `arm.getStatus().worldTransfer`。来源和目标允许落在已公告的棋盘内部或左侧区。当前 go_x13 适配对应设备模式 1/7；其他配置可能返回不可用。其当前协议没有 board/grid 分支。实现版本与设备实际公告一起核对。

## 左侧 A → (5,5) 的现有实现路径

公开的固定 go_x13 几何已经可以计算目标交点，不必等待同名的目标解析方法。App 仍须核对本帧几何身份和来源原生毫米点。通用棋盘映射未公告，不等于这条固定几何路径不可实现。

本例约定视觉左上交点为 (0,0)，X 向右、Y 向下，各轴 0–12。目标为交点，不能加格子中心的半格偏移：

```text
armX = (12 - x) × 20.353 mm
armY = y × 21.278 mm
(5,5) → (142.471,106.390) mm
```

换算依据为 web-apps 的 Plugin SDK §9.2–9.3 和 robot-bots-demo 的固定几何校验。执行代码见用户 App apps/left-a-to-center/device-transfer.js。必须同时满足：

| 检查 | 本例条件 |
| --- | --- |
| 实物与配置 | 先 classify、locate，并核对机械臂 go-13 配置 |
| 投正身份 | libvision-remap；1646×1084；gameZone.pixelRect 为 [300,0,1346,1084]；公开 survival-remap profile |
| 当前来源 | 使用同帧候选的 planarPosition.armWorld；mappingId 与摘要一致；帧、单位、连续像素和公式核对通过 |
| 映射高度 | 当前字母示例使用返回的 heightMm=-5；保留 motionEligible:false；不补造来源点 |
| 目标空位 | 检查同帧全部候选框与目标交点半格邻域的交集；任一候选占用则拒绝 |
| 可选手检与时效 | 本例默认 detectHand:false；显式开启手检时才核对覆盖和无手；始终检查稳定性和来源时效 |
| 原生适配 | 最新 getStatus 中适配可用，身份完整，覆盖 discard-left 到 board-interior，速度与原生可达检查匹配 |
| 权限与方法 | arm.pieceTransfer 独立授权；真实能力 available；resetJoint 使用 arm.motion |
| 发送与复核 | 只发一次 transferPiece；完成后 resetJoint，再以新观察确认来源清空及目标 A |

这套占用检查针对字母候选，不保证识别任意非字母障碍物。交点选择是本 App 明确的玩法规则；不能把弃置区示例的目标枚举直接当成所有应用的目标限制。

recognitionTrusted 和 no-detections 描述中央游戏区质量。仅在左侧存在 A、中央为空时，不能据 no-detections 拒绝取料。App 按本任务核对完整候选、唯一 A 和置信度，同时保留原始质量字段；默认不检查手掌，开启手检后才使用手检质量与范围。sceneMotion 首帧保守为 1，应立即补采一次稳定观察，不添加固定睡眠。

早期 TARGET_COORDINATE_UNAVAILABLE 是 App 中未实现分支的硬编码返回，不是设备拒绝，也不是缺少公开坐标公式的证据。诊断必须区分未实现逻辑、质量门禁、权限拒绝与原生错误。

## 执行、复核和错误

```mermaid
flowchart TD
    A[读取能力和权限] --> B[观察并读取同帧候选]
    B --> C[选择来源和解析目标]
    C --> D{坐标与适配完整}
    D -->|否| E[报告具体缺项]
    D -->|是| F[串行执行取放]
    F --> G{取得完成回执}
    G -->|否| H[保留失败阶段和结果未知]
    G -->|是| I[新观察复核来源与目标]
```

`completed:true` 表示设备报告动作完成。按业务要求再核对来源已空、目标为预期对象和新观察身份。发送前的权限或参数拒绝应保留底层错误码；超时与断线要保留副作用可能已发生的状态。不得并发重发或整段重放。恢复按当前公开机械臂契约执行。

故障提示使用具体对象和阶段，例如“无法定位左侧 A”“当前设备不能解析目标格”“机械臂取子失败”“已取放，等待新棋面确认”。日志中保留内部模式、单位、方法名和会话 ID，供维护者定位。

## 棋盘 A 放入左棋盒的逐步动作

用户当前试点已改为 Home → 棋盘 A → 左棋盒 → Home，旧的左侧 A 到 (5,5) 仅是历史排查场景。App 的目录和 ID 保留 left-a-to-center。

复合 pick 在该设备上返回原生26，用户确认没有下压和吸气。独立公开 mcu.cap、mcu.servo 的回执和用户观察确认了吸气、下探及抬起。因此当前 App 以 mcu.moveTcp(action=0) 移动 XY，以 mcu.cap(enabled=true/false) 控制吸取/释放，以 mcu.servo(targetZ=220/0) 下探/抬起，首尾 arm.home。权限为 mcu.control 和 arm.motion，具体字段见当前 App 的 README 与实现；公开方法索引见[MCU 参考](generated/mcu-control.md)。这不是在失败后盲目补发泵指令，而是新观察、新计划及单独验证后的完整串行流程。

来源为本次棋盘 A 的原生 armWorld。目标从公开左弃置格枚举选择，并收窄到本样机原图核对的棋盒内框 [110,100,280,620]，整格须无任何候选框占用。最终 Home 后使用新观察确认来源清空、所选左盒目标为 A。行程及坐标规则只适用于本次核对的 go_x13 样机。
