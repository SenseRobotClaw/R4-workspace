# 移动字母块

这是第一个机器人应用示例。任务只处理一枚字母块。按 OK 后读取棋面；目标有块时停止；完成取放后重新观察，确认起点空、目标有原来的字母。动作结果未知时停止后续取放。

## 创建并改目标

从 R4 Workspace 根目录运行。项目名已被占用时换一个新名称。

```sh
./r4 app init apps/my-letter-block --template js --example move-letter-block --name "移动字母块"
```

在新项目的 `board-task.js` 把 `[6, 6]` 改成 `[7, 6]`。坐标从左上角 `[0, 0]` 开始，每轴为 0 至 12。请选不同于起始字母位置的交点。

## 在 PC 上验证并打包

1. 运行 `./r4 dev apps/my-letter-block`。打开打印的地址，运行「正常移棋」，确认「已复核」和新目标位置。切换「目标格占用」，再运行一次，确认棋面保持原样。这里使用内存棋盘。
2. 运行 `./r4 simulate apps/my-letter-block`。打开仿真页面，运行「正常移棋」，确认模拟机械臂放下字母块并回零。随后选择「保留现场检查占用」，再执行一次，确认已有字母块保持不动。需要看 3D 动作可加 `--viewer`。
3. 运行 `./r4 test apps/my-letter-block` 和 `./r4 check apps/my-letter-block`。通过后执行 `./r4 package apps/my-letter-block output/my-letter-block`，记录 IPK 路径和摘要。

浏览器验证界面与业务分支。MuJoCo 用仿真场景位置完成复核。真实字母识别、设备实体键、实体取放与复核另按工作区的运动 App 交付流程验收。真机启动有机械臂归位动作。

## 文件和能力

| 文件 | 负责什么 |
| --- | --- |
| `board-task.js` | 目标、占用拒绝、取放后的新观察与复核。 |
| `simulation.js` | 浏览器内存棋盘和 MuJoCo 适配。 |
| `board-setup.js`、`device-board.js` | 设备能力、棋盘准备、真实观察、取放和异常恢复。 |
| `app.js` | 交互、按键、页面生命周期与状态显示。 |

设备权限由 `app.json` 声明。按键使用 `input.keys`，查询能力和设备状态使用 `device.read`，观察用 `vision.observe`，归位及取放用 `arm.motion` 和 `arm.pieceTransfer`。以已锁定 SDK 及目标设备能力公告为准。

运行源码提炼自工作区独立 App `move-letter-block` 的提交 `8726b42`。示例随套件交付，创建和验证无需获取该独立仓库。
