# Agent 首次开发验收

本页保留当时的验收结果。当前移棋示例见[移动字母块复盘](../kit/docs/case-studies/move-letter-block.md)。

## 基线与方法

从提交 `10eba10` 导出干净源码，在临时目录叠加本轮 [起始页](../START-HERE.html)。在 macOS 上使用已安装的 uv、Git、Node 和 Chrome，未接入机器人。参考 Reachy Mini 的任务式验收，本轮由同一个 Codex 依次执行起始页的三条自然语言需求。此轮覆盖流程可执行性，未做独立 Agent 盲测或空电脑安装测试。

选例依据均来自[示例索引](../kit/examples/README.md)，创建和 PC 验收步骤来自 [develop Skill](../.agents/skills/develop/SKILL.md)。三个 App 都用 `./r4 app init --template js --example <示例>` 创建，确认各自拥有独立的 Git 根，且改动发生在新 App 中。

| 起始页需求 | 选例依据 | 第一处修改 | PC 结果 | 后续设备验收 |
| --- | --- | --- | --- | --- |
| 默认 20 分钟的离线专注计时器 | `pomodoro` 已有计时、暂停、继续及重置，无需设备权限。 | `app.js` 的默认值和专注档改为 20 分钟，同步 `index.html` 的首屏文字。 | 1 项 Node 测试通过。Chrome 核对 20:00、开始、暂停、继续与重置。推进模拟时钟并触发页面刷新事件，确认显示 00:00 和到点提醒。 | 若要交付到设备，另验 Launcher、屏幕布局和实际输入。当前需求无需真实硬件才能工作。 |
| 点一下显示一张画面，放大预览 | `camera-single-frame` 已有单帧与缺能力两条路径。 | `style.css` 的预览高度由 40vh 改为 50vh。 | 5 项 Node 测试通过。Chrome 核对预览高度、测试图解码，以及缺能力时提示且无图。 | 真实画面、实体 OK、相机会话释放和连续两次独立读取。 |
| 把红棋从 A2 移到 D2，复核落位并处理目标占用 | `move-and-verify` 提供二维棋盘复核和占用拒绝。 | `task-config.js` 的目标格改为 D2。 | 2 项 Node 测试通过。Chrome 核对 D2、复核完成提示，以及占用路径前后棋面一致。 | 真实棋盘识别、机械臂取放及新观察复核。本轮使用二维棋盘，未运行 MuJoCo。 |

## 打包结果

三项 `./r4 check`、`./r4 test` 和 `./r4 package` 均通过。下列包均为 `arm_cortex-a53_neon-fp-armv8` 架构。产物保存在本次临时工作区的 `output/`。

| App | 版本 | IPK SHA-256 |
| --- | --- | --- |
| `focus-timer` | 0.1.0 | `cdedba9de42b3634aa5420e375621a5defb21981da4d540ee780e3446228247b` |
| `one-frame` | 0.1.0 | `54242f4a6d25a2eb4ae042b3a4a489ceef7a775a66968099cfec220c90367b30` |
| `board-move` | 0.1.2 | `eb63e68790c2d114ade475086906c4cf041d138300464356256533f10a156e88` |

首次尝试创建时，宿主沙箱阻止 uv 写默认缓存。将 `UV_CACHE_DIR` 指向临时工作区后继续。这个问题来自本次运行环境。到点验收使用模拟时钟提前触发，未等待实际 20 分钟。
