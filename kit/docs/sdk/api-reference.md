# R4 SDK API 与 Demo 对照表

按你要实现的能力找方法和参考代码。本表列出示例使用的主要接口及其权限。应用还须按实际功能声明其他权限，并在连接后用 `device.getCapabilities()` 确认设备公告的能力和选项。

## 视觉定位和搬运方法

涉及识别、取放、目标格或坐标时，先读[视觉与搬运指南](vision-and-motion.md)，再查[同版本 API 参考](generated/README.md)。

| 任务 | 方法 | 权限 | 说明 |
| --- | --- | --- | --- |
| 找到左侧字母 | `vision.observeLetters` | `vision.observe` | 全图观察、分区、手检及观察身份 |
| 读取同一帧候选 | `vision.getObservationPage` | `vision.observe` | 按摘要页数读取，校验同一 observationId |
| 查看同帧图像 | `vision.getObservationPreview` | `vision.observe` | 同源图片 URI 和图片元数据 |
| 查询棋盘和适配器 | `arm.getStatus` | `device.read` | 格位范围、board.mode、worldTransfer |
| 独立升降、吸取与 XY 移动 | `mcu.servo`、`mcu.cap`、`mcu.moveTcp` | `mcu.control` | 当前样机组合取放，见[逐步动作](../case-studies/board-a-to-left-tray.md#棋盘-a-放入左棋盒的逐步动作)和 [mcu 接入](guides/mcu-control.md)；原生行程不是毫米 |
| 单步取子或放子 | `arm.moveTo` | `arm.motion` | 当前模式的 board/grid；支持动作和帧见公告 |
| 按世界坐标复合取放 | `arm.transferPiece` | `arm.pieceTransfer` | 当前适配器的 arm-world/mm 来源与目标 |
| 定位棋盘并观察棋子 | `visionControl.initialize/classify/locate/observe` | `vision.observe` | 会话化棋类视觉 |
| 解析本步精确取放点 | `visionControl.resolveCoordinates` | `vision.observe` | 当前棋类观察的 board/grid 坐标 |
| 编排整盘摆棋 | `piecePlacement.*` | `piece.placement` | 由平台作业编排，查摆棋参考 |

## 随 Starter Kit 交付

| 能力 | 接口与权限 | Demo | 能检查什么 |
| --- | --- | --- | --- |
| 设备能力 | `device.getCapabilities()` 使用 `device.read` | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) · [TS + Vite 状态页](../../templates/ts-vite-app/web-app-vite-template/src/main.ts) | 浏览器可看模拟状态。设备连接后可查看本次实际公告的能力。 |
| 屏幕信息 | `display.getInfo()` 使用 `display.read` | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) | 读取逻辑尺寸、像素比等显示信息。浏览器返回模拟值。 |
| 实体键与返回桌面 | 连接时传入 `onKey`，逻辑键需要 `input.keys`。使用 `sdk.navigation.showLauncher()` 请求返回桌面。 | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) · [TS + Vite 状态页](../../templates/ts-vite-app/web-app-vite-template/src/main.ts) | 浏览器可检查焦点和键盘逻辑。实体键和返回桌面在 Launcher 子页现场验收。 |
| 连续手势识别 | `vision.recognizeGestures` 使用 `vision.observe`。见[手势接入](guides/vision-detection.md)。 | [连续手势识别](../../examples/gesture-demo/DEMO.md) | 主机验证分类器与相机切换逻辑。设备验证同帧标注和真实识别。 |
| 人体姿态 | `vision.observePose` 使用 `vision.observe`。见[人体姿态接入](guides/pose.md)。 | [人体姿态识别](../../examples/pose-demo/DEMO.md) | 主机验证骨架显示与动作规则。设备验证 `rtmo-s`、同帧骨架和实际动作确认。 |
| 机械臂 | `arm.getStatus()` 使用 `device.read`。`arm.home()`、`arm.moveTo()` 使用 `arm.motion`。 | [MuJoCo 取放源码](../../simulation/mujoco/demo/app.js) · [启动说明](../../simulation/mujoco/README.md) | 在 PC 上调用 SDK，验证三轴动作、取放回执、落格和场景复位。棋子位置来自仿真状态。 |
| 棋盘任务逻辑 | `apps/move-letter-block` 中的 `LetterTask.run` 使用观察与取放适配器。 | [移动字母块复盘](../case-studies/move-letter-block.md) | 验证目标占用、取放和新棋面复核。 |

原生 JS 和 TS 模板分别按各自的[原生 JS 指南](../getting-started/README.md)和 [TypeScript + Vite 指南](../getting-started/typescript-vite.md)创建项目。MuJoCo 按启动说明运行。

## 核对参数与结果

1. 在[能力目录](../../sdk/capabilities.json)中按全名查方法。插件条目给出权限、能力名、契约版本及已定义选项。设备和屏幕等 Runtime 接口的权限同时查对应模板清单及平台说明。
2. 用[类型声明](../../sdk/sdk-generated.d.ts)和上表的调用点核对参数与结果。通用 JSON 类型的字段语义继续查该版平台提供的接口契约。没有生成字段参考的域，按能力卡理解调用方式，用实际设备回执核对支持范围和结果。用[平台锁](../../platform.lock.json)核对 Runtime 与插件实现版本。
3. 分开记录模拟和现场结果。播放提交、取放回执、相机画面和最终棋面各自使用对应的完成判据。[SDK 核心概念](core-concepts.md) · [现场验收表](../delivery/site-acceptance.md)

按能力找接入说明，见 [SDK 能力索引](README.md#能力卡)。

完整目录见 [SDK 方法索引](api-index.md)。
