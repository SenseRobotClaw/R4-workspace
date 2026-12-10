# 人体姿态识别

移植自 `web-apps/pose-demo`（上游提交 `bbcb957a1c15c66e5cc592b8e50f08edacbdfba0`，App 版本 `0.3.19`）。左侧叠加同帧 COCO-17 骨架，右侧显示候选动作、最近确认、拒绝原因和关键点示意。底部显示实体键提示。

## 创建和预览

在工作区根目录执行以下命令。

```sh
./r4 app init apps/my-pose-demo --template js --example pose-demo
./r4 test apps/my-pose-demo
./r4 preview apps/my-pose-demo
```

可直接用 `kit/examples/pose-demo` 作为命令目标。普通浏览器打开预览地址后，选「查看示例」显示合成骨架。该模式使用示例数据。识别结果与坐标校验在 `pose.js`，手臂动作在 `arm-actions.js`，浅蹲规则在 `squat.js`。

## 设备行为

设备能力检查通过后，按「开始摄像头」使用 Face 相机。App 通过 `vision.observePose` 读取人体关键点，并按 `observationId` 获取同帧预览。对外接入仅使用 `rtmo-s`。能力检查和版本匹配见[人体姿态接入指南](../../docs/sdk/guides/pose.md)。

| 动作 | 页面确认 |
| --- | --- |
| 左臂平伸、右臂放下 | 左移 |
| 右臂平伸、左臂放下 | 右移 |
| 双臂举过头顶 | 旋转 |
| 双手向胸前合拢或浅蹲 | 落底 |

开始后先自然放下双臂，再按表中姿势操作。做浅蹲前先站直，等页面提示站姿就绪。多人入镜时查看页面的人物选择提示。关键点不足或帧过期时，调整站位并等待新画面。

示例根据关键点确认动作，在页面显示结果并发出 `pose-action` 事件，其中包含动作、采集会话 ID 和帧 ID。暂停和 Home 的收尾顺序见[相机生命周期](../../docs/reference/lifecycle.md#连续手势与人体姿态)。

用 `./r4 package kit/examples/pose-demo output/pose-demo` 生成 IPK。声明的视觉插件最低版本为 r194。设备验收按实际安装版本和会话记录。

## 真机验收

2026-12-10，在 R4 的 Device Local 模式验收 `pose-demo 0.3.21`。使用 Launcher `0.1.1-60` 的「人体姿态识别」卡片进入 App，会话 ID 为 `cf4d924b-2ae4-4db2-8038-18793a353ddf`。

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| Face 连续识别 | 用实体方向键选卡片，按 OK 打开 App，再按 OK 开始采集。记录到 64 次成功识别和 63 次成功的同帧预览。逐帧日志记录的模型为 `rtmo-s`。 | Runtime 日志 |
| 同帧骨架对齐 | 骨架贴合画面中的人体。 | 现场确认 |
| 手臂动作 | 平伸一只手臂，页面确认「左移」或「右移」。 | 现场确认 |
| 浅蹲 | 浅蹲后，页面确认「落底」。 | 现场确认 |
| 实体 Home 返回 | 按实体 Home 后，相机释放成功，姿态子页关闭，Launcher 恢复。 | Runtime 日志 |

本次现场记录覆盖表中的动作和一次 Home 返回。双臂举过头顶、双手向胸前合拢、持续遮挡及重新进入后的相机复用留待专项设备验收。维护者的本地验收摘要与原始事件记录位于 `output/pose-demo/launcher/`。
