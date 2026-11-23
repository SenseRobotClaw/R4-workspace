# R4 本机 MuJoCo 仿真

本目录提供便携象棋桌面场景、32 枚棋子及三轴机械臂的运动配置。从开发仓根目录执行。首次同步需要 uv 可取得 Python 3.12 和依赖包。同步完成后，仿真运行在本机回环网络。

```sh
uv sync --locked --extra simulation
uv run --locked --extra simulation python tools/r4-app.py simulate
```

打开终端显示的地址。点击「取放棋子」。黑炮从 SDK 格点 `(1, 2)` 移到 `(2, 4)`。完成提示前，演示从 MuJoCo 读取新棋面，核对原格空、棋子落格及吸盘已释放。点击「重置场景」恢复初始条件。按 Ctrl+C 结束进程。默认端口冲突时，追加 `--port 8766`。

默认用浏览器俯视图，无需原生图形窗口。有桌面图形环境时，可用 `--viewer` 打开 MuJoCo 窗口。macOS 通过 MuJoCo 自带的 `mjpython` 启动原生界面：

```sh
uv run --locked --extra simulation mjpython tools/r4-app.py simulate --viewer
```

Linux 或 Windows 传入 `--viewer` 时使用普通的 `python`。关闭原生窗口结束本次仿真。

## 用独立 App 联调 SDK

```sh
uv run --locked --extra simulation python tools/r4-app.py simulate ../my-r4-app
```

`../my-r4-app` 是待调试项目。工具按其运行清单组装相对资源，校验通过后启动本机静态服务和仿真会话。使用 SDK 的同源调用方式，连接后先查询能力，并识别能力响应的 `runtimeMode: "sim"`。当前 SDK 的 HTTP 握手通过 `mock` 兼容握手进入，实际仿真模式由能力响应确认。

| 已实现的 SDK 方法 | 需要的权限 | 范围 |
| --- | --- | --- |
| `device.getCapabilities`、`arm.getStatus` | `device.read` | 公告和读取本机仿真状态 |
| `arm.home`、`arm.moveTo` | `arm.motion` | 中国象棋模式 0，棋盘零基格坐标，支持 `move`、`pick`、`place` |

当前二维「移棋并复核」项目使用内存模拟。要练习 SDK 取放，先用本目录演示理解调用与复核，再在独立项目中调用已公告的仿真能力。场景只模拟机械臂与棋盘，视觉识别和真机外设另行验收。仿真服务只监听 `127.0.0.1`，不需要 ROS、相邻源码仓、设备连接、CAD 贴图或训练模型。

## 来源与验证

`assets/` 及 `tools/r4_sim/` 的运动核心源自 `robot_sim` 提交 `c4ff55b54f96f7e97f104a9cbf3c7f21d9b6d626`。保留原相对路径以复用场景与配置加载器。资产按 `tools/r4_sim/assets.json` 核对 SHA-256。源码随附上游 [Apache-2.0 许可证](LICENSE)。本仓将服务入口裁剪为便携场景，并接入本地锁定 SDK 与独立 App 的静态清单。浏览器演示改自 Web Apps 的 `tools/examples/r4-sim/`。

```sh
uv run --locked --extra simulation python -m unittest discover -s tests -v
```

验收检查初始棋面、吸附时的棋子高度、释放后的目标格以及场景复位。浏览器与物理仿真结果用于 PC 开发验证。
