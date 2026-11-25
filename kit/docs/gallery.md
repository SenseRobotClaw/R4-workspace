# App 示例画廊

示例随套件交付。先用 `./r4 app init apps/<示例> --template js --example <示例>` 创建，再用表中的命令运行。每个示例都可执行 `./r4 test apps/<示例>`。变更建议与问题反馈见工作区的贡献入口和 issue 模板。

| 示例 | 运行命令 | 截图和验证边界 |
| --- | --- | --- |
| **首个机器人 App** · `move-letter-block` | `./r4 dev apps/move-letter-block` 或 `./r4 simulate apps/move-letter-block` | [移动字母块](../examples/move-letter-block/DEMO.md)。浏览器检查棋面变化和占用拒绝，MuJoCo 验证仿真取放和回零。 |
| `pomodoro` | `./r4 dev apps/pomodoro` | [番茄钟](assets/examples/pomodoro.png)。浏览器验证计时和交互，实体键在设备上单独验收。 |
| `camera-single-frame` | `./r4 preview apps/camera-single-frame` | [浏览器测试图](assets/examples/camera-single-frame.png)（`?fixture=frame`）；缺能力时提示且无图。真实相机画面待真机验证。 |
| `tetris` | `./r4 dev apps/tetris` | [单局俄罗斯方块](../examples/tetris/DEMO.md)。验证即时输入和暂停。 |
| `gesture-once` | `./r4 dev apps/gesture-once` | [单次手势](../examples/gesture-once/DEMO.md)。PC 使用标注测试图。 |
| `detect-objects` | `./r4 dev apps/detect-objects` | [目标检测](../examples/detect-objects/DEMO.md)。PC 验证标签、检测框及缺结果。 |
| `place-one-pattern` | `./r4 dev apps/place-one-pattern` | [摆一个图案](../examples/place-one-pattern/DEMO.md)。全程使用 PC 任务桩。 |
| `speech-sample` | `./r4 mock apps/speech-sample` | [语音播报](assets/examples/speech-sample.png)。Mock 返回播报回执，听感需现场确认。 |

真实字母识别和实体取放按[移动字母块复盘](case-studies/move-letter-block.md)验收。

旧版番茄钟操作演示

![开始、暂停、继续后切换到休息模式](assets/examples/pomodoro-demo.gif)

[中文快速开始](getting-started/README.md) · [English Quickstart](getting-started/quickstart-en.md) · [验收指南](guides/testing.md)
