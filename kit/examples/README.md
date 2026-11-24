# R4 示例

| 示例 | 从工作区创建 | 验证边界 |
| --- | --- | --- |
| [番茄钟](pomodoro/) | `./r4 create apps/pomodoro --example pomodoro` | 计时、暂停、继续、重置；零设备权限。 |
| [移棋并复核](move-and-verify/) | `./r4 create apps/my-board-app --example move-and-verify` | 浏览器棋盘、占用拒绝和落格复核。 |
| [Hello Robot](hello-robot/README.md) | `./r4 create apps/hello-robot --example hello-robot` | SDK 能力发现、动作回执和 MuJoCo 回零。 |
| [相机状态](camera-status/) | `./r4 create apps/camera-status --example camera-status` | Mock 返回相机状态；不采集图像或创建相机会话。 |
| [语音播报](speech-sample/) | `./r4 create apps/speech-sample --example speech-sample` | Mock 返回播报回执；实际听感需现场确认。 |
| [设备信息](device-readouts/) | `./r4 create apps/device-readouts --example device-readouts` | 私有记录、设备版本和棋种回执。 |

创建后运行 `./r4 test apps/<示例>`，需要页面时运行 `./r4 dev apps/<示例>`。也可直接运行 `./r4 test kit/examples/<示例>`。创建命令复制该示例目录及套件 SDK。

完整截图、运行模式和未验证边界见[App 示例画廊](../docs/gallery.md)。
