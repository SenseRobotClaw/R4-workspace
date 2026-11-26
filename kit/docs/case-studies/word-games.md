# Word Games｜字母识别、判词、音频与学习进度

**验证边界** · 主机用组件测试和夹具验证判词、音频编排及保存。Device Local 验证实际识别、物理取放与出声。Remote 需要外部获准环境。

**适用范围**：参考版本见下文，本页的接口核对基线为套件契约 1.3.0。PC 端用组件和测试桩验证逻辑，机器人真机验证实体。

**完成判据**：一次有效观察形成一次判词；同一播放与存储结果分别核对。取放分支需新棋面复核。

**用户目标**：摆放实体字母，由机器人判词、播报、保存进度。只有需要机器人整理或取走字母的玩法才接入机械臂。

**可运行起点**：[字母拼词示例](../../examples/word-game/DEMO.md)随套件提供，保留看图拼词的主题学习、实体拼写、反馈和练习。本文的视觉与设备能力依据完整上游 Word Games 的提交 `1e59385`（`word-games@1.0.0-155`）。

本案例覆盖三个入口：

- **自由拼字**：持续观察实体字母，判词、计分、朗读，并由机器人取走一块字母。
- **看图拼词**：按主题展示图卡，先照拼再隐藏拼写练习，逐字母和整词朗读。
- **今日复习**：按到期日安排复习，最多五词，保存学习进度。
- 机器人路径为 Home → 观察 → 判词/取放 → 音频 → 两帧复核；语音提示为可选入口。

## 1. 能力与权限

| 能力 | 主要接口或协议 | 权限 | 深入 |
| --- | --- | --- | --- |
| 首页、模式和实体键 | `onKey`、`AppLifecycle.connect` | `input.keys`（仅 `onKey`） | [按键](../reference/keys.md) · [资源生命周期](../reference/lifecycle.md) |
| 四区字母观察 | `vision.observeLetters`、`vision.getObservationPage` | `vision.observe` | [四区观察](../sdk/guides/tile-game-observation.md) |
| 判词、计分、题库 | 应用层规则 | 无 | 应用层，不在 SDK 范围 |
| 取放、Home、ready 恢复 | `arm.getStatus`、`arm.transferPiece`、`arm.home`、`arm.resetJoint` | `device.read`、`arm.pieceTransfer`、`arm.motion` | [字块游戏取放](../sdk/guides/tile-game-motion.md) |
| 离线词音和提示音 | `audio.play`、`audio.getStatus` | `audio.play`、`audio.read` | [离线音频与存储](../sdk/guides/audio-storage.md) |
| 学习进度和设置 | `storage.getRecord`、`storage.putRecord` | `storage.read`、`storage.write` | [离线音频与存储](../sdk/guides/audio-storage.md) |
| 语音提示 | `assistant.json`、`assistant-client.js`、`assistant.result` | 按处理器内实际调用 | [语音助手](../sdk/guides/voice-assistant.md) |
| 安全区、旋转、页面任务 | `display.getInfo`、`AppLifecycle.page()` | `display.read`（仅 `display.getInfo`） | [资源生命周期](../reference/lifecycle.md) |

`arm.transferPiece` 和 `arm.home` 只在需要取放的玩法中声明；纯看图拼词或只读复习不需要机械臂权限。

## 2. 最小流程

1. **连接和能力**：调用 `device.getCapabilities()`，核对观察、分页、音频、存储及本玩法需要的选项。`available`、`actions` 和 `options` 都要看，不能只看方法名。
2. **观察**：用 `vision.observeLetters` 取摘要，核对本次手检和字母识别范围。有手遮挡时本轮不判词、不发动作；是否继续重采由玩法决定。判词前用同一 `observationId` 读齐分页，校验页号、候选数和帧时效。缺页或跨帧时重新观察。
3. **判词和取放**：在应用层判词和计分。自由拼字确需取放时，先读 `arm.getStatus`，核对坐标、适配器和目标区域，再按授权发一次 `arm.transferPiece`；按本玩法顺序调用 `arm.home`，并用新帧复核。超时或结果未知时停止后续动作，按恢复规则核对状态，避免重放旧计划。
4. **音频和存储**：用 `audio.play` 提交离线提示音，再用 `audio.getStatus` 确认同一 `playbackId` 自然结束。用 `storage.getRecord` 取得记录和版本，再用 `storage.putRecord` 按版本写入；冲突或超时后先重读，判断本次更新是否还需要写入。

完整字段、阈值和失败分支分别见第 1 节链接的指南；本案例只保留组合顺序。

## 3. 源码入口

| 模块 | 参考文件 |
| --- | --- |
| 观察和音频轮询 | `src/platform/r4/device-sdk.ts` |
| 取放、Home 和恢复 | `src/platform/r4/survival-extension.ts`、`src/platform/r4/arm-recovery.ts` |
| 学习进度 | `src/platform/r4/review-storage.ts` |
| 语音提示 | `src/platform/r4/voice-assistant.ts`、`public/assistant.json` |
| 页面和按键 | `src/app/App.tsx`、`src/screens/SurvivalScreen.tsx` |
| 测试 | `tests/unit`、`tests/component`、`tests/characterization` |

## 4. 验收

| 场景 | 通过条件 |
| --- | --- |
| 判词、播报、保存 | 单元或组件测试。使用同帧夹具，断言判词正确、播报只提交一次、进度只保存一次。参考 `tests/unit/device-sdk.test.ts`、`tests/unit/audio-feedback.test.ts` 和 `tests/unit/picture-review.test.ts`。 |
| 手遮挡、缺页、写入超时 | 用夹具注入异常，确认本轮不判词、不发取放；存储超时后重读，进度不重复增加。 |
| 实体识别及取放 | 真机分别检查识别、实际出声、落点和新帧复核。已确认的范围仅为源码、主机测试和构建；1.0.0-155 的 Launcher 启动、真实识别、出声、落点及完整玩法需按 Device Local 单独验收，历史首页加载或主机通过不能升级为本版完成证明。 |

## 5. 配套指南

本案例的组合流程依赖以下指南；细节不要在本案例重复维护：

| 主题 | 指南 |
| --- | --- |
| 四区、分页、质量、两帧复核 | [四区观察](../sdk/guides/tile-game-observation.md) |
| Home、`transferPiece`、`resetJoint` | [字块游戏取放](../sdk/guides/tile-game-motion.md) |
| 播放完成、队列、修订冲突 | [离线音频与存储](../sdk/guides/audio-storage.md) |
| 语音目录、事件、回复、生命周期 | [语音助手](../sdk/guides/voice-assistant.md) |
| 页面任务、按键、安全区 | [资源生命周期](../reference/lifecycle.md)、[按键](../reference/keys.md) |

指南中的字段、阈值、分区矩形和 300 ms 等待是参考 App 的适配结论，不是平台统一常量。接入前以 `kit/sdk/capabilities.json`、生成参考和实际设备公告为准。

## 6. 仍需解决

| 缺口 | 影响 |
| --- | --- |
| `r4-app.py` 不接受 `sharedAssets` | 参考 App 的 `app-package.json` 不能直接用于当前套件 |
| `include` 不支持 `audio/**` 等通配符 | 数千个音频和图片需要生成精确文件清单 |
| 套件未随附 `assistant-client.js` | 语音助手不能开箱接入，需要平台提供或 App 自带 |
| `assistant.result` 不在能力目录 | `getCapabilities` 无法判断语音助手是否可用 |
| `arm.transferPiece.options.regions` 当前只列 `board-interior`、`discard-left` | 参考 App 使用 `discard-right` 时必须先核对设备公告 |
| 通用 JSON 结果没有字段 schema | 指南中的字段是参考形状，需用设备回执核对 |
| PC 真机联调（Remote）工具和游戏类测试分层未进入套件 | 页面用浏览器预览；MuJoCo 只验证已支持的 SDK 与运动场景；真实字母识别在机器人上验证 |

## 7. 不应照搬

- **权限和插件版本**：参考 App 的 `app.json` 和 `app-package.json` 只是它的最低声明，部分低于当前锁；不是当前套件的默认，也不能照抄依赖版本。
- **几何常量**：`1646×1084`、`400/100`、`20.353/21.278`、`go_x13`、左盒内框等只对已核对的样机成立。
- **阈值**：中央置信度严格大于 `0.7`、重叠不超过较小框 50%、等待 300 ms、音频 35 秒轮询，都是参考 App 的策略，不是平台统一常量。
- **流程**：Home 后开局、取放后再 Home、默认不检查手掌，都是该 App 的业务选择，不是所有 App 的默认。
- **语音指令名**：`wordgames.hint` 只属于该 App；其他 App 要用自己的命名空间和目录。

## Agent 检查清单

1. 按[开发检查清单](../reference/development-guide.md#agent-检查清单)完成通用检查。
2. 用同一帧的分页样本跑判词，核对候选数、页数、类别/字母和耗时；缺页或跨帧时整轮丢弃。
3. 注入手遮挡和低置信度样本，确认本轮不判词、不发取放；提示用户移开手或调整位置。
4. 核对音频：`audio.play` 的 `playbackId` 与 `audio.getStatus` 的 `lastPlayback` 一致，未自然完成时不补播。
5. 核对存储：冲突/超时先重读 revision，再决定是否重写；同一学习结果只记一次。
6. 真机分别验证识别、实际出声、取放落点、新帧复核和 Launcher 返回；主机测试不能替代这些证据。
