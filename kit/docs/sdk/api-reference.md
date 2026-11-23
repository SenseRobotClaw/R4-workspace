# R4 SDK API 与 Demo 对照表

按你要实现的能力找方法和参考代码。本表列出示例使用的主要接口及其权限。应用还须按实际功能声明其他权限，并在连接后用 `device.getCapabilities()` 确认设备公告的能力和选项。

## 视觉定位和搬运入口

涉及识别、取放、目标格或坐标时，先读[视觉与搬运指南](vision-and-motion.md)，再查[同版本 API 参考](generated/README.md)。

| 任务 | 方法 | 权限 | 说明 |
| --- | --- | --- | --- |
| 找到左侧字母 | `vision.observeLetters` | `vision.observe` | 全图观察、分区、手检及观察身份 |
| 读取同一帧候选 | `vision.getObservationPage` | `vision.observe` | 按摘要页数读取，校验同一 observationId |
| 查看同帧图像 | `vision.getObservationPreview` | `vision.observe` | 同源图片 URI 和图片元数据 |
| 查询棋盘和适配器 | `arm.getStatus` | `device.read` | 格位范围、board.mode、worldTransfer |
| 独立升降、吸取与 XY 移动 | `mcu.servo`、`mcu.cap`、`mcu.moveTcp` | `mcu.control` | 当前样机组合取放，见[逐步动作](vision-and-motion.md#棋盘-a-放入左棋盒的逐步动作)和 [mcu 接入](guides/mcu-control.md)；原生行程不是毫米 |
| 单步取子或放子 | `arm.moveTo` | `arm.motion` | 当前模式的 board/grid；支持动作和帧见公告 |
| 按世界坐标复合取放 | `arm.transferPiece` | `arm.pieceTransfer` | 当前适配器的 arm-world/mm 来源与目标 |
| 定位棋盘并观察棋子 | `visionControl.initialize/classify/locate/observe` | `vision.observe` | 会话化棋类视觉 |
| 解析本步精确取放点 | `visionControl.resolveCoordinates` | `vision.observe` | 当前棋类观察的 board/grid 坐标 |
| 编排整盘摆棋 | `piecePlacement.*` | `piece.placement` | 由平台作业编排，查摆棋参考 |

## 游戏类 App 入口

做字母、单词、字块、学习或复习类 App 时，先读 [Word Games 案例](../case-studies/word-games.md)。案例给出能力、权限、最小流程、源码入口和验收；四区观察、字块取放、音频与存储、语音助手的字段细节见案例第 5 节的配套指南。

## 随 Starter Kit 交付

| 能力 | 接口与权限 | Demo | 能检查什么 |
| --- | --- | --- | --- |
| 设备能力 | `device.getCapabilities()` 使用 `device.read` | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) · [TS + Vite 状态页](../../templates/ts-vite-app/web-app-vite-template/src/main.ts) | 浏览器可看模拟状态。设备连接后可查看本次实际公告的能力。 |
| 屏幕信息 | `display.getInfo()` 使用 `display.read` | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) | 读取逻辑尺寸、像素比等显示信息。浏览器返回模拟值。 |
| 实体键与返回桌面 | 连接时传入 `onKey`，逻辑键需要 `input.keys`。使用 `sdk.navigation.showLauncher()` 请求返回桌面。 | [原生 JS 状态台](../../templates/static-app/web-app-template/app.js) · [TS + Vite 状态页](../../templates/ts-vite-app/web-app-vite-template/src/main.ts) | 浏览器可检查焦点和键盘逻辑。实体键和返回桌面在 Launcher 子页现场验收。 |
| 机械臂 | `arm.getStatus()` 使用 `device.read`。`arm.home()`、`arm.moveTo()` 使用 `arm.motion`。 | [Hello Robot](../../examples/hello-robot/README.md) · [MuJoCo 取放源码](../../simulation/mujoco/demo/app.js) · [启动说明](../../simulation/mujoco/README.md) | 在 PC 上调用 SDK，验证三轴动作、取放回执、落格和场景复位。棋子位置来自仿真状态。 |
| 棋盘任务逻辑 | `R4BoardTask.moveAndVerify` 是示例应用层函数，接收模拟棋盘适配器。 | [移棋并复核源码](../../examples/move-and-verify/app.js) · [快速上手](../getting-started/README.md) | 验证空目标格、目标格占用和新棋面复核。示例包内也使用内存棋盘。 |

原生 JS 和 TS 模板分别按各自的[原生 JS 指南](../getting-started/README.md)和 [TypeScript + Vite 指南](../getting-started/typescript-vite.md)创建项目。MuJoCo 按启动说明运行。

## 原 `web-apps` 仓中的参考应用

下列完整应用仍由 `web-apps` 维护。路径供有访问权限的开发者定位源码。首批 Starter Kit 的目录和启动命令以上表为准。

| 能力 | 主要接口与权限 | 源码线索 | 运行与验收边界 |
| --- | --- | --- | --- |
| 相机预览与拍照 | `camera.open`、`camera.startPreview`、`camera.close` 使用 `camera.control`。`camera.getPreviewFrame` 使用 `camera.read`。`camera.takePhoto` 使用 `camera.photo`。 | `web-apps/web-camera/app.js`，见打开会话、拉取 JPEG、拍照与关闭会话。 | 桌面 Mock 可检查页面和不可用提示。镜头切换、预览画面及拍照结果在具备相机插件的设备上检查。 |
| 手势识别 | `vision.recognizeGestures`、`vision.getObservationPreview` 使用 `vision.observe`。 | `web-apps/gesture-demo/app.js`，识别后按同一 `observationId` 取标注图。 | 浏览器的示例数据可验证关键点显示。真实识别需对应相机与视觉能力。 |
| 离线音频播报 | `audio.play` 使用 `audio.play`，通过应用内置 WAV 或 MP3 播报。查询 `audio.getStatus` 另需 `audio.read`。 | `web-apps/course-xiangqi-lesson1/app.js` 的 `playVoiceFile` 展示课程提示音。`web-apps/hello-demo/app.js` 展示按 `playbackId` 核对完成。 | 设备现场确认是否出声。`hello-demo` 的完整启动流程也包含机械臂动作，音频参考可只读对应源码。MP3 和轮询完成判据见[离线音频与存储](guides/audio-storage.md)。 |
| 棋盘识别 | `visionControl.initialize`、`visionControl.locate`、`visionControl.observe`、`visionControl.release` 均使用 `vision.observe`。 | `web-apps/web-xiangqi/game.js`，依次查视觉会话建立、棋盘定位、棋面观测和释放。 | 套件内 MuJoCo 可提供仿真棋子真值。真实相机识别、识别准确率和设备权限单独验收。 |

## 核对参数与结果

1. 在[能力目录](../../sdk/capabilities.json)中按全名查方法。插件条目给出权限、能力名、契约版本及已定义选项。设备和屏幕等 Runtime 接口的权限同时查对应模板清单及平台说明。
2. 用[类型声明](../../sdk/sdk-generated.d.ts)和上表的调用点核对参数与结果。通用 JSON 类型的字段语义继续查该版平台提供的接口契约。用[平台锁](../../platform.lock.json)核对 Runtime 与插件实现版本。
3. 分开记录模拟和现场结果。播放提交、取放回执、相机画面和最终棋面各自使用对应的完成判据。[SDK 核心概念](core-concepts.md) · [现场验收表](../../../materials/pilot/r4-sdk-customer-site-acceptance.md)

## 完整开发过程参考

[棋盘 A 放入左棋盒案例](../case-studies/board-a-to-left-tray.md)展示从查公开能力、核对坐标、分解动作到真实验收的过程。按用户目标选其他案例见[应用开发案例索引](../case-studies/README.md)。案例不是新的 SDK 契约，也不把原生样机参数推广到其他设备。

按“看得到却不动”“只到上方未吸”等现象排查时，从[分类处理卡](../knowledge/README.md)开始；先查本次证据，再按本表进入接口。
