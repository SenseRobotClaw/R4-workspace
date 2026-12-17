# R4 示例

创建 App 前，先按用户要完成的主流程选择起点。用下表确定一个主示例，记录首个修改点及 PC 验收步骤。需要组合能力时，再查[端到端案例](../docs/case-studies/README.md)和 [SDK 能力索引](../docs/sdk/README.md)。

## 可直接创建的示例

从工作区根目录运行 `./r4 app init apps/<新-app-id> --template js --example <示例名>`。它会复制示例、生成 `plan.md`、`agents.local.md` 和独立 Git 项目。修改在新 App 内进行；只想要快速可运行副本时可用 `./r4 create`，但不生成计划和本地上下文。

| 用户目标 | 示例名 | 第一处修改 | PC 验收 |
| --- | --- | --- | --- |
| 移动一枚字母块并复核落位 | [`move-letter-block`](move-letter-block/DEMO.md) | 在 `board-task.js` 修改目标交点。 | 浏览器验证落位和占用拒绝，再用 MuJoCo 检查仿真取放、回零和复核。 |
| 开始、暂停和重置离线计时 | [`pomodoro`](pomodoro/) | 在 `app.js` 调整专注时长。 | 用 `dev` 预览，开始、暂停、继续并重置。 |
| 看图听音，用实体字母拼词 | [`word-game`](word-game/DEMO.md) | 修改 `src/domain/picture/lesson.ts` 的主题词表。 | 构建并运行主题流程测试；浏览器检查主题选择及设备缺失提示。 |
| 在真实棋盘进行人机对弈 | [`play-chess`](play-chess/DEMO.md) | 从 `core.js` 的棋种配置和 `view.js` 的设置页开始。 | 用 `?mock=1` 验证设置、棋钟、落子提交与退出；Mock 不证明真实规则或动作。 |
| 读取并显示一张预览帧 | [`camera-single-frame`](camera-single-frame/DEMO.md) | 在 `style.css` 调整预览区域。 | 用 `preview` 分别打开 `?fixture=frame` 和 `?fixture=unavailable`。点击按钮确认测试图可见，缺能力时提示且无图。 |
| 用按键玩双语方块游戏 | [`tetris`](tetris/DEMO.md) | 修改 `app.js` 的 `dropMs`。 | 检查移动、旋转、暂停、重开和切换语言。 |
| 用手势或人体姿态控制方块 | [`web-tetris-gesture`](web-tetris-gesture/DEMO.md) | 在 `src/gesture-control.ts` 调整动作去重。 | 构建后运行主机回归。浏览器检查布局、焦点和相机不可用提示。 |
| 连续识别手势 | [`gesture-demo`](gesture-demo/DEMO.md) | 修改 `gesture.js` 的手势显示文字。 | 预览加 `?demo=1` 查看演示结果，用 Node 回归核对连帧、分类器与镜头切换。 |
| 观察人体骨架和动作 | [`pose-demo`](pose-demo/DEMO.md) | 在 `arm-actions.js` 调整动作判定。 | 用浏览器查看合成骨架，用 Node 回归验证姿态结果、手臂动作和浅蹲。 |
| 显示一帧里的物体与检测框 | [`detect-objects`](detect-objects/DEMO.md) | 修改 `observe.js` 的检测阈值。 | 验证测试框、空结果和观察不一致。 |
| 发送一次语音播报 | [`speech-sample`](speech-sample/) | 修改 `actions.js` 的 `text`。 | 用 `mock` 验证回执，再用 `mock --fail tts.speak:TIMEOUT` 验证超时提示。 |

命令中的 `dev`、`preview`、`simulate`、`mock` 和 `test` 都接收 App 路径，例如 `./r4 test apps/<新-app-id>`。`word-game` 和 `web-tetris-gesture` 使用 TypeScript。创建后先在 App 目录执行 `npm ci` 和 `npm run build`，再按对应指南运行测试。其余表中示例为原生 JavaScript。修改运行文件后重启预览。浏览器、测试桩和 MuJoCo 的结果按各自模式记录。真实相机帧、设备释放、实体按键和实际出声需单独验收。

## 界面语言

建项时加 `--lang en` 可生成英文项目文档，并以英文启动支持双语的示例。移动字母块、番茄钟、单帧相机和目标检测在控制区提供语言按钮。按键版方块游戏在开始前、暂停或结束时可切换，手势版当前提供中文界面。语音示例切换界面文案，播报仍使用设备公告支持的中文。对弈和看图拼词从选择页切换语言。棋子字形和拼词里的中文线索沿用原教学内容。设备返回的原始诊断可能仍显示原文。

## 规划中的 Demo

下列条目当前没有对应的 `--example` 值。先用可用示例或空白模板搭主流程。

| 用户目标 | 规划中的最小流程 | 当前可用参考 |
| --- | --- | --- |
| 组合随包音频与学习进度 | 每个 Demo 完成一个可验证的能力链路 | [Demo 计划](../docs/reference-demo-plan.md)中的来源与验收条件。 |

可选的完整上游源码放在 `kit/examples/local/`，各自保留 Git 仓库。 完整拼词流程见 [Word Games 案例](../docs/case-studies/word-games.md)。

新版截图、当前清单版本、运行方式及实际验收边界见[App 示例画廊](../docs/gallery.md)。画廊分别标注浏览器测试图、真机截图与历史素材；截图不能替代真实声音或动作验收。
