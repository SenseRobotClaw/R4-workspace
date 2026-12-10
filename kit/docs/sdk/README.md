# SDK 与应用框架

调用前先查[资源生命周期与同页重复](../reference/lifecycle.md)、[错误原文](../reference/errors.md)、[按键](../reference/keys.md)。字母观察后不要循环初始化另一相机配置。

## 能力卡

| 目标 | 接入说明 | 契约与选项 |
| --- | --- | --- |
| 相机预览、拍照、托管帧 | [相机](guides/camera.md) | 能力卡、设备公告 |
| 手势与目标检测 | [视觉检测](guides/vision-detection.md) | [vision-observe](generated/vision-observe.md) |
| 人体姿态与动作输入 | [人体姿态](guides/pose.md) | `rtmo-s`、设备能力公告 |
| 录音、VAD、ASR、TTS | [语音](guides/speech.md) | 能力卡、设备公告 |
| 离线音频与存储 | [音频与存储](guides/audio-storage.md) | 能力卡、设备公告 |
| 系统状态、设置、Launcher | [系统与 Launcher](guides/system.md) | 能力卡、设备公告 |
| 棋类规则、计划、确认 | [对弈引擎](guides/game-engine.md) | 能力卡、设备公告 |
| 语音助手指令与记忆 | [语音助手](guides/voice-assistant.md) | 能力卡、设备公告 |
| 四区观察与字块取放 | [字母观察](guides/tile-game-observation.md)、[字块取放](guides/tile-game-motion.md) | [视觉](generated/vision-observe.md)、[机械臂](generated/arm-control.md) |
| 视觉定位、机械臂与摆棋 | [视觉与搬运](vision-and-motion.md) | [视觉](generated/vision-control.md)、[机械臂](generated/arm-control.md)、[摆棋](generated/piece-placement.md) |

能力目录提供方法、权限和选项。缺少生成字段参考时，按能力卡及设备实际回执核对请求和结果形状。

## TypeScript 类型

TS + Vite 模板在创建时生成 `src/generated` 离线声明包。修改锁定契约后运行 `./r4 typegen --check` 核对方法、选项和权限类型；需要独立类型包时运行 `./r4 typegen --package <新目录>` 并 `npm pack`。声明包不含运行时代码，生产仍加载 App 内的 `sdk.js`。用法见 [@r4/sdk](../../../packages/sdk/README.md)。

首次接入请先读[核心概念与调用流程](core-concepts.md)。按能力选方法和示例时，查 [SDK API 与 Demo 对照表](api-reference.md)。按用户目标查[端到端案例](../case-studies/README.md)。能力卡见上表。

做字母/字块游戏、离线音频、学习记录或语音指令时，先读 [Word Games 案例](../case-studies/word-games.md)和对应指南：四区观察、字块取放、音频与存储、语音助手。

[平台版本锁](../../platform.lock.json)记录契约及实现映射。[SDK 类型](../../sdk/sdk-generated.d.ts)和[能力目录](../../sdk/capabilities.json)与生成的浏览器 SDK 一并交付。构建工具在临时运行目录引入 [页面生命周期](../../framework/app-lifecycle.js)。

应用在设备上先连接 SDK，再检查能力、能力选项与清单权限。模板保留可见焦点，并让鼠标和实体按键使用同一业务入口。应用只引用随包发布的相对资源。浏览器预览用于页面和业务逻辑。接入 SDK 时，先在 PC 仿真验证已实现的能力，再在机器人上验证真实视觉、设备权限和动作。

[移动字母块](../case-studies/move-letter-block.md)使用 App 内部的观察与取放适配器。真机适配器使用平台已发布的接口、坐标系和能力声明。

涉及相机定位和机械臂动作时，先读[视觉与搬运指南](vision-and-motion.md)。[离线 API 参考](generated/README.md)随本版 SDK 交付，来源摘要见[快照记录](reference-snapshot.json)。

## 运行与恢复边界

设备交付使用批准的 IPK、指定设备和 Launcher 子页。安装前确认 Runtime 已正常停止、资源空闲、结果已知且无其他控制端。包摘要、依赖和实际安装版本均须核对。

已发送动作在超时或断线后可能已经执行。暂停相关后续动作，保留诊断并按当前平台恢复规则核对。应用关闭、返回 Launcher 或通信中断均不能证明动作已经取消。区分模拟检查、IPK 检查与设备本地验收。

真实开发中的接口误判、坐标核对、原生动作诊断和结果复核，见[棋盘 A 放入左棋盒案例](../case-studies/board-a-to-left-tray.md)。

遇到具体故障先按[Agent 问题知识库](../knowledge/README.md)查相关处理卡。API、权限、版本、坐标和参数由 Agent 自查，不转成普通用户的技术选择题。
