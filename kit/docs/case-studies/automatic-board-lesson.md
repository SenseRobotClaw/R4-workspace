# 自动摆题课程｜先摆题，再由学生作答

**验证边界** · 主机用任务桩验证课程分支。摆棋与视觉结果在 Device Local 验收。

**适用范围**：参考版本见下文。接口以套件契约 1.14.0 为核对基线；任务桩测试和机器人真机验证分开记录。

**完成判据**：从已核对的题面进入答题，以独立新帧判分；对同一次作答只记录一次。

**用户目标**：选题后机器人先摆好局面，学生落子并确认，应用判分、反馈并记录学习结果。

## 核心流程

1. 用 `device.getCapabilities` 和 `piecePlacement.getProfiles` 核对棋种、任务场景及人机协作模式。用 `piecePlacement.getActiveJob` 确认是否已有任务；按当前任务身份判断应继续、等待还是取消。
2. 用 `piecePlacement.submit` 提交题目目标，保存返回的 `jobId`。用 `piecePlacement.getStatus` 跟踪同一任务。允许协作时，提示用户完成指定补棋，再按同一任务身份调用 `piecePlacement.resume`。
3. 只有任务状态报告完成后才进入作答。`completed` 是否包含最终实体复核，按该版 `getStatus` 返回和 App 验收记录核对；不能只凭 `completed` 假定题面正确。学生实际落子后的判定仍要启动独立视觉流程，读取新鲜观察并与题目答案比较。
4. 答对或答错时给出反馈。按需记录题目、结果和用时。收到退出要求时调用 `piecePlacement.cancel`，继续查询任务结束状态；超时或结果未知时保留当前任务身份并暂停后续动作。

| SDK 能力 | 权限与边界 |
| --- | --- |
| `device.getCapabilities` | `device.read`；能力、动作与选项均需核对。 |
| `piecePlacement.getProfiles`、`getActiveJob`、`submit`、`getStatus`、`resume`、`cancel` | `piece.placement`。表中简称均属于 `piecePlacement`。应用按任务状态推进，底层取放由插件编排。 |
| `visionControl.initialize`、`classify`、`locate`、`observe`、`release` | `vision.observe`。用于课堂判分；同一会话完成观察后释放资源。 |
| `audio.play`、`tts.speak` | 分别为 `audio.play`、`tts.speak`。固定提示音可离线打包，联网播报按需接入。 |
| `storage.createSession`、`storage.appendEvent`、`storage.putRecord` | `storage.write`。需要读取已有记录时另加 `storage.read`。 |

参考[摆棋契约](../sdk/generated/piece-placement.md)、[棋类视觉](../sdk/guides/vision-control.md)及[生命周期](../reference/lifecycle.md)。若课程另有机械臂控制，按实际调用增加权限；参考 App 的完整清单不能直接用于新应用。

## 源码与验收

参考 `web-apps` 提交 `7e6d854f`。通用摆棋 `placement-game@1.0.0-52` 的任务衔接见 `placement-game/app.js` 和 `placement-game/placement-core.js`。象棋一步杀 `course-xiangqi-lesson1@1.1.0-31` 的目标构建、任务轮询、视觉判分分别详见 `course-core.js`、`course-flow.js`，学习进度见 `app.js`。验收线索在该 App 的 `tests/course-flow.test.js`、`tests/mock.test.js`。

| 验收场景 | 方法与通过条件 |
| --- | --- |
| 摆题成功且学生答对 | 任务桩让任务进入 `completed` 后才启用落子确认。提供新鲜答题帧，确认判分一次、记录一次。 |
| 补棋、取消或状态查询失败 | 任务桩检查同一 `jobId` 的继续或取消。任务未结束时保持等待；状态未知时不重复提交，不启用作答。 |
| 真实摆题到判分 | 真机确认实体题面正确，再由学生落子并确认。核对视觉判分、反馈和学习记录。任务桩仅验证状态和调用顺序。 |

## Agent 检查清单

1. 按[开发检查清单](../reference/development-guide.md#agent-检查清单)完成通用检查。
2. 任务桩先让 `piecePlacement.getStatus` 进入 `completed`，确认作答入口此时才启用，题面不会提前判定。
3. 任务桩覆盖补棋与取消：用同一 `jobId` 调 `resume`/`cancel`，取消后轮询到 `cancelled`；状态未知时停止后续任务。
4. 真机记录 `jobId`、摆题阶段、实体题面、新答题帧和 `storage` 记录；未执行的真实摆题、判分和学习记录列为待验收。
5. 成功及失败分支按[验收矩阵](../reference/development-guide.md#验收矩阵)报告，标注任务桩及实际验证范围。
