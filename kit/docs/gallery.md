# App 示例画廊

示例随套件交付。先用 `./r4 app init apps/<示例> --template js --example <示例>` 创建，再用表中的命令运行。每个示例都可执行 `./r4 test apps/<示例>`。变更建议与问题反馈见工作区的贡献入口和 issue 模板。

| 示例 | 运行命令 | 截图和验证边界 |
| --- | --- | --- |
| `pomodoro` | `./r4 dev apps/pomodoro` | [番茄钟](assets/examples/pomodoro.png)。浏览器验证计时和交互，实体键在设备上单独验收。 |
| `hello-robot` | `./r4 simulate apps/hello-robot` | [未连接时的页面](assets/examples/hello-robot.png)。回零由用户明确触发，轨迹与设备效果分别验收。 |
| `camera-status` | `./r4 mock apps/camera-status` | [相机状态](assets/examples/camera-status.png)。Mock 返回状态，不采集图像。 |
| `camera-single-frame` | `./r4 preview apps/camera-single-frame` | [浏览器测试图](assets/examples/camera-single-frame.png)（`?fixture=frame`）；缺能力时提示且无图。真实相机画面待真机验证。 |
| `speech-sample` | `./r4 mock apps/speech-sample` | [语音播报](assets/examples/speech-sample.png)。Mock 返回播报回执，听感需现场确认。 |
| `device-readouts` | `./r4 mock apps/device-readouts` | [设备信息](assets/examples/device-readouts.png)。Mock 回执涵盖私有记录、设备版本和棋种。 |

已有 `apps/move-letter-block` 的工作区可用 `./r4 dev apps/move-letter-block` 运行取放示例。参见[移动字母块复盘](case-studies/move-letter-block.md)。

旧版番茄钟操作演示

![开始、暂停、继续后切换到休息模式](assets/examples/pomodoro-demo.gif)

[中文快速开始](getting-started/README.md) · [English Quickstart](getting-started/quickstart-en.md) · [验收指南](guides/testing.md)
