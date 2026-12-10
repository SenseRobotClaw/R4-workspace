# 对弈引擎能力卡｜检查、计划和确认

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收设备公告的对弈能力和实际回执。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。**主参考**：`web-apps@7e6d854f` 的 `play-chess/device.js`；变体为 `web-xiangqi/game.js`、`web-xiangqi-coach/engine-session.js`。

**适用**：棋类规则校验、人机对弈、计划机器人走法，或需要把引擎局面与实体棋盘/机械臂组合。**不适用**：整盘摆棋任务用 `piecePlacement.*`；只做棋盘视觉定位用 `visionControl.*`。实体对弈还要按实际调用增加视觉、运动或摆棋权限。

**完成判据**：人类走法校验和提交绑定同一局面；机器人走法由执行后的新棋面确认，再提交对应 `planId`。引擎返回的 `legal`、`committed`、`confirmed` 只是引擎状态，不等于实体棋盘正确。

## 1. 能力与权限

| 阶段 | 方法 | 权限 | 关键身份 |
| --- | --- | --- | --- |
| 列出棋种 | `game.list` | `game.play` | `games`、支持的 `positionFormats`、棋盘规格、等级 |
| 新建/关闭 | `game.open` / `game.close` | `game.play` | `sessionId`、`nextTurn`、`position` |
| 人类走法 | `game.checkHumanMove` / `game.commitHumanMove` | `game.play` | `checkToken`、`position`、`iccs` |
| 机器人走法 | `game.planRobotMove` / `game.confirmRobotMove` | `game.play` | `planId`、`from/to`、`expectedPosition` |
| 辅助 | `game.setLevel`、`game.score`、`game.undo`、`game.analyze` | `game.play` | 按棋种和公告选择 |

`position` 的格式、局面编码、棋种、棋盘尺寸、首手方和等级以 `game.list` 与 `game.open` 的公告为准。不要把象棋的 `xfen`、围棋的棋盘参数或国际象棋的 FEN 互相套用。

## 2. 新建棋局

1. 调 `game.list`，核对目标棋种存在、`positionFormats` 包含当前编码、棋盘规格和等级可用。
2. 调 `game.open({game, position, humanSide, firstSide, level, options})`；`options` 按棋种公告，例如围棋的规则/贴目、五子棋的禁手规则。
3. 核对返回：`sessionId`、`nextTurn`、`position`；`position` 必须与请求的初始局面一致。保存 `sessionId`，后续调用都带它。
4. 如果引擎返回的 `position` 不能解析或与请求不一致，停止本局，不要继续开新会话覆盖。

## 3. 人类走法

1. 先用视觉或页面输入得到实际走后的局面；不要用“玩家说走了”代替新观察。
2. 调 `game.checkHumanMove({sessionId, position})`（参考实现传入走后的 FEN）。核对返回的 `legal`、`fen`、`iccs`、`checkToken`。
3. 如果 `legal !== true`，保留原局面并提示纠正；不要提交。
4. 调 `game.commitHumanMove({sessionId, position: checked.fen, checkToken})`；核对 `committed === true`。
5. `game.checkHumanMove` 或 `commitHumanMove` 返回 `gameOver` 时，核对 `winner` 的合法值再结束本局。
6. 提交后把 `checked.fen` 作为新的稳定局面，再进入机器人回合。

`checkToken` 是规则检查与提交之间的短期身份；不能跨局面或跨会话复用。

## 4. 机器人走法

1. 用当前引擎局面调 `game.planRobotMove({sessionId, ...})`；是否接受 `position` 以公告为准。核对 `planId`、`iccs`、`from`、`to`、`capture`、`basePosition`、`expectedPosition`。
2. 用当前视觉确认 `basePosition`；不一致时停止动作，不确认旧计划。
3. 用机械臂/摆棋能力执行计划；动作完成后重新观察，核对 `expectedPosition`。动作回执不等于实体完成。
4. 只有新棋面与 `expectedPosition` 一致时，才调 `game.confirmRobotMove({sessionId, position: expectedPosition, planId})`，核对 `confirmed === true`。
5. `confirmed.gameOver` 为真时核对 `winner`；否则把 `expectedPosition` 作为下一回合的稳定局面。
6. 计划过期、`planId` 不匹配或引擎会话丢失时，暂停本局并重新核对实际棋面；不要用旧计划继续。

## 5. 会话、退出与引擎丢失

- `game.open` 创建引擎会话；同一时间只保留一个活动 `sessionId`。退出时串行收尾，用 `game.close({sessionId})` 核对 `released === true`，再释放视觉/摆棋/相机资源。
- `game.close` 失败或引擎返回 `DEVICE_ERROR`、`Unknown game session` 时，不要原地重试。保留局面和计划身份，先核对实际棋盘，再决定是否重新开局。
- 引擎会话、视觉会话和摆棋任务是三个不同资源；释放顺序按实际依赖，不能用一个 `close` 代替全部清理。
- 页面退到后台或退出时，丢弃迟到的引擎结果；已经发送的机械动作仍按结果未知处理。

## 6. 失败与处理

| 现象 | 先查 | 不要做 | 下一步 |
| --- | --- | --- | --- |
| 人类走法 `legal=false` | 新局面、棋种、坐标编码 | 提交被拒绝的走法 | 保留原局面，提示纠正或重新观察 |
| `checkToken` 失效 | 局面是否变化、是否跨会话 | 复用旧 token | 重新 `checkHumanMove` |
| 计划过期/`planId` 不匹配 | 当前局面、引擎状态 | 用旧计划发动作 | 暂停并核对实际棋面 |
| 引擎会话丢失 | 错误码、`Unknown game session` | 原地重试、复用旧 `sessionId` | 停止本局，重新开局或恢复 |
| 动作完成但实体不符 | 新观察、来源/目标、机械臂回执 | 直接 `confirmRobotMove` | 保留计划身份，暂停下一回合 |
| 退出时关闭失败 | 活动会话、未完成请求 | 重启页面伪造成功 | 保留诊断，按会话契约处理 |

## 7. 源码与测试入口

| 目的 | 参考 |
| --- | --- |
| 人类走法、机器人计划、确认与关闭 | `web-apps/play-chess/device.js`、`web-xiangqi/game.js` |
| 引擎会话与棋谱/等级 | `web-apps/web-xiangqi-coach/engine-session.js`、`game-history.js` |
| 引擎会话回归 | `web-apps/web-xiangqi-coach/tests/engine-session.test.js` |
| 棋局/动作回归 | `web-apps/web-xiangqi/tests/game.test.js`、`web-apps/play-chess/tests/controller.test.js` |

## 8. 不应照搬

- 棋种、棋盘尺寸、等级、首手方、`xfen`/FEN 方言、围棋规则/贴目、机器人速度、相机名和棋盘模式来自参考样机或 App。
- `legal/committed/confirmed` 只证明引擎状态；实体结果必须用新观察或现场记录证明。
- 参考 App 的 Home、摆棋、取放和恢复顺序是业务选择，不是对弈引擎的统一默认。
