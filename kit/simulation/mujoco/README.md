# R4 PC 仿真（MuJoCo）

使用 `./r4 simulate` 在 Mac 或 Ubuntu 上调试 App 与本机 SDK 仿真服务，浏览器提供操作界面。打包后到机器人做真机验证。本目录提供便携象棋桌面场景、32 枚棋子及三轴机械臂的运动配置。下列命令从工作区根目录执行。首次同步需要 uv 可取得 Python 3.12 和依赖包。同步完成后，仿真运行在本机回环网络。

```sh
./r4 simulate
```

打开终端显示的地址。点击「取放棋子」。黑炮从 SDK 格点 `(1, 2)` 移到 `(2, 4)`。完成提示前，演示从 MuJoCo 读取新棋面，核对原格空、棋子落格及吸盘已释放。点击「重置场景」恢复初始条件。按 Ctrl+C 结束进程。默认端口冲突时，追加 `--port 8766`。

默认用 portable 场景在浏览器操作，无需原生图形窗口。现场演示时使用以下入口。命令会加载工作区内置的 detailed 场景，并同时启动回环服务和 MuJoCo 原生 3D 窗口：

```sh
./r4 simulate apps/move-letter-block --viewer
```

打开终端显示的地址，从 App 触发动作，在 3D 窗口观察。macOS 入口自动使用虚拟环境内的 `mjpython`。用 `--viewer --model portable` 可以显式选择便携模型。用 `--model detailed` 可以在无窗口模式加载详细模型。关闭原生窗口或按 Ctrl+C 会结束该次仿真及回环服务。现场验收步骤见[移动字母块案例](../../docs/case-studies/move-letter-block.md#现场演示-pc-仿真)。

## 用独立 App 联调 SDK

```sh
./r4 simulate apps/hello-robot
```

`apps/hello-robot` 可先用 `./r4 app init apps/hello-robot --template js --example hello-robot` 创建。也可传入已有 App 的路径。工具按其运行清单组装相对资源，校验通过后启动本机静态服务和仿真会话。使用 SDK 的同源调用方式，连接后先查询能力，并识别能力响应的 `runtimeMode: "sim"`。当前 SDK 的 HTTP 握手使用兼容值 `mock`。调试协议时保留该值，验收按能力响应的 `runtimeMode: "sim"` 记录为 PC 仿真。

| 已实现的 SDK 方法 | 需要的权限 | 范围 |
| --- | --- | --- |
| `device.getCapabilities`、`arm.getStatus` | `device.read` | 公告和读取本机仿真状态 |
| `arm.home`、`arm.moveTo` | `arm.motion` | 中国象棋模式 0，棋盘零基格坐标，支持 `move`、`pick`、`place` |

「移动字母块」在浏览器中可验证占用规则，在 MuJoCo 中可验证取放动作。要练习 SDK 取放，先用本目录演示理解调用与复核，再在独立项目中调用已公告的仿真能力。场景只模拟机械臂与棋盘，视觉识别和真机外设另行验收。仿真服务只监听 `127.0.0.1`，不需要 ROS、相邻源码仓、设备连接、CAD 贴图或训练模型。

## 来源与验证

`assets/` 及 `tools/r4_sim/` 的运动核心源自 `robot_sim` 提交 `c4ff55b54f96f7e97f104a9cbf3c7f21d9b6d626`。保留原相对路径以复用场景与配置加载器。便携场景、详细场景及其引用的网格和纹理按 `tools/r4_sim/assets.json` 核对 SHA-256。源码随附上游 [Apache-2.0 许可证](LICENSE)。本仓将服务入口裁剪为便携场景，并接入本地锁定 SDK 与独立 App 的静态清单。浏览器演示改自 Web Apps 的 `tools/examples/r4-sim/`。

```sh
uv run --project kit --locked --extra simulation python -m unittest discover -s kit/tests -v
```

验收检查初始棋面、吸附时的棋子高度、释放后的目标格以及场景复位。浏览器与物理仿真结果用于 PC 开发验证。
