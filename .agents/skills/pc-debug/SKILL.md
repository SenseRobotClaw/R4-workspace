---
name: pc-debug
description: 在 PC 浏览器运行 R4 Web App，经 ADB USB 回环转发调用机器人上的真机 SDK。用于 Remote 联调页面、能力、视觉和获准动作；浏览器 Mock、MuJoCo 和设备 Local 验收使用其他入口。
---

# PC 浏览器真机调试

从工作区根目录执行。浏览器调用同源 HTTP 适配器，适配器经 ADB 转发连接设备上的 SDK 服务。读取目标 App 的清单、入口、能力和已知限制。本模式验证 Remote 请求与真机回执。设备屏幕、实体键及 Local App 权限另行验收。

## 1. 准备 App

运行 `./r4 check apps/<app-id>`。构建型 App 先构建，使用含 `app.json` 和运行资源的目录。浏览器调用 `AppLifecycle.connect()`，并核对 `device.getCapabilities()` 返回的 `runtimeMode` 为 `remote`。只有按 Qt 或 MuJoCo 分支启动的 App 需要接入 Remote 分支。

以 `apps/move-letter-block` 为例，该 App 的发布入口只识别 Local 和仿真，直接在 Remote 适配器打开会落入浏览器模拟。联调时可在临时副本读取同源 `/session`，识别 Remote 后连接 SDK，再复用棋盘准备和观察。先读取机械臂状态确认棋盘模式；只读验收时禁用取放和自动 Home，禁止棋盘配置写入。临时副本无需部署到设备。

## 2. 建立 USB 回环链路

- 通过 `adb devices -l` 选定目标。后续命令显式带 `-s SERIAL`。只读查询 Runtime，确认没有在途或结果未知的动作、没有其他控制端。
- 开启调试端口、停止服务和真实机械动作均按本轮授权执行。正常停止 Runtime，确认进程已退出且资源可释放；若有托管服务，通过已有的 init 入口停止。再正常停止现有 SDK 服务，确认没有并行服务进程。
- 记录原会话和启动方式。保持以下设备服务在单独终端前台。核对日志标明 Remote 已监听，再建立宿主机转发。该设备端口不做 Local App 权限校验，只绑定设备回环地址。

```sh
adb -s SERIAL shell -t '/usr/bin/sdk-service --remote 127.0.0.1:19090'
```

从另一终端检查宿主端口可用及已有映射，再创建转发。若已有占用，保留其归属。

```sh
adb -s SERIAL forward --list
adb -s SERIAL forward --no-rebind tcp:19091 tcp:19090
adb -s SERIAL forward --list
lsof -nP -iTCP:19091 -sTCP:LISTEN
```

核对映射精确匹配 `SERIAL tcp:19091 tcp:19090` 且宿主端口仅监听回环地址。若监听范围不符合要求，移除本轮映射并结束调试。

## 3. 启动与验收

```sh
python3 .agents/skills/pc-debug/scripts/pc_remote_http.py \
  --app-dir apps/<app-id> --remote 127.0.0.1:19091 --port 8765
```

打开适配器输出的 `127.0.0.1` 地址。确认 `/session` 返回 `runtimeMode: remote`，浏览器能通过适配器取得真实设备能力。日志只记录 Token 是否存在。用浏览器状态、适配器 RPC 结果及设备日志对应同一轮检测。对视觉失败，先查同次观察的候选和原图，再决定是否调整逻辑或请用户重摆。对已授权动作，用新观察核对结果。断线、超时或动作结果不明时停止发出后续动作，保留现场。

## 4. 收尾

等待所有请求结束，再关闭调试页和 PC 适配器。核对本轮建立的映射仍由本轮持有后，用 `adb -s SERIAL forward --remove tcp:19091` 清理。正常结束本次 Remote SDK 服务，核对进程退出并恢复普通 SDK 服务及原设备前台。用 `/usr/bin/web-runtime --status` 回读状态。报告浏览器、SDK 和实物分别验证到哪一步。
