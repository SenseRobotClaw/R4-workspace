# R4 示例

创建 App 前，先按用户要完成的主流程选择起点。用下表确定一个主示例，记录首个修改点及 PC 验收步骤。需要组合能力时，再查[端到端案例](../docs/case-studies/README.md)和 [SDK 能力索引](../docs/sdk/README.md)。

## 可直接创建的示例

从工作区根目录运行 `./r4 app init apps/<新-app-id> --template js --example <示例名>`。它会复制示例、生成 `plan.md`、`agents.local.md` 和独立 Git 项目。修改在新 App 内进行；只想要快速可运行副本时可用 `./r4 create`，但不生成计划和本地上下文。

| 用户目标 | 示例名 | 第一处修改 | PC 验收 |
| --- | --- | --- | --- |
| 开始、暂停和重置离线计时 | [`pomodoro`](pomodoro/) | 在 `app.js` 调整专注时长。 | 用 `dev` 预览，开始、暂停、继续并重置。 |
| 检查设备能力，触发一次安全回零练习 | [`hello-robot`](hello-robot/README.md) | 在 `index.html` 修改操作提示。 | 用 `simulate` 启动 MuJoCo，点击「执行回零」，确认显示完成。 |
| 读取并显示一张预览帧 | [`camera-single-frame`](camera-single-frame/DEMO.md) | 在 `style.css` 调整预览区域。 | 用 `preview` 分别打开 `?fixture=frame` 和 `?fixture=unavailable`。点击按钮确认测试图可见，缺能力时提示且无图。 |
| 查询相机状态 | [`camera-status`](camera-status/) | 在 `actions.js` 改查询按钮文案。 | 用 `mock` 打开页面，点击查询并核对状态回执。 |
| 发送一次语音播报 | [`speech-sample`](speech-sample/) | 修改 `actions.js` 的 `text`。 | 用 `mock` 验证回执，再用 `mock --fail tts.speak:TIMEOUT` 验证超时提示。 |
| 读取私有记录、设备版本或棋种 | [`device-readouts`](device-readouts/) | 在 `actions.js` 调整要显示的查询入口。 | 用 `mock` 点击保留的查询，核对结果来自对应方法。 |

命令中的 `dev`、`preview`、`simulate`、`mock` 和 `test` 都接收 App 路径，例如 `./r4 test apps/<新-app-id>`。修改运行文件后重启预览。浏览器、测试桩和 MuJoCo 的结果按各自模式记录。真实相机帧、设备释放、实体按键和实际出声需单独验收。

## 工作区已有的移棋示例

工作区有 `apps/move-letter-block` 时，直接使用该 App。它在 13 路围棋盘上移动一枚字母块，默认目标为中央交点 (6,6)。第一处业务参数在 `board-task.js`。先用 `./r4 dev apps/move-letter-block` 验证落位和占用拦截，再用 `./r4 simulate apps/move-letter-block` 验证仿真动作。详见[移动字母块复盘](../docs/case-studies/move-letter-block.md)。

## 规划中的 Demo

下列条目当前没有对应的 `--example` 值。先用可用示例或空白模板搭主流程。

| 用户目标 | 规划中的最小流程 | 当前可用参考 |
| --- | --- | --- |
| 逐字拼出一个词 | 一个词、一次提交、一次反馈 | 原生 JS 模板和 [Word Games 案例](../docs/case-studies/word-games.md)。 |
| 做一个方块游戏 | 单局、落块、消行、暂停 | 原生 JS 模板和[离线小游戏案例](../docs/case-studies/offline-mini-games.md)。 |
| 做单次观察、随包音频与进度，或单题摆放 | 每个 Demo 完成一个可验证的能力链路 | [Demo 计划](../docs/reference-demo-plan.md)中的来源与验收条件。 |

可选的完整上游源码放在 `kit/examples/local/`，各自保留 Git 仓库。

完整截图、运行模式和未验证边界见[App 示例画廊](../docs/gallery.md)。相机单帧示例暂无画廊截图，验证步骤见其 Demo 指南。
