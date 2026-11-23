# R4 编程 Agent 开发指南

本文件适用于 `R4 Workspace` 的 `kit/` 中的套件、模板和示例，也可作为用本套件创建独立 App 时的开发指南。先读 [README](README.md)，确定用户要做的行为、使用的项目，以及要在哪种模式验收。把涉及设备能力的假设写清楚。

## 选择应用路径

| 项目特点 | 选择 | 入口 |
| --- | --- | --- |
| 单页、小交互、入门练习 | 原生 JS，直接预览与打包 | [原生 JS 快速上手](docs/getting-started/README.md) |
| 多模块、共享状态或 npm 依赖 | TypeScript + Vite，先构建再预览与打包 | [TypeScript + Vite 快速上手](docs/getting-started/typescript-vite.md) |
| 已有应用 | 沿用现有工具链，定位当前源码入口 | 对应项目的 README 和清单 |

新项目使用套件的 `create` 入口。默认用 JS，复杂项目加 `--template ts-vite`。练习「移棋并复核」时用 `--example move-and-verify`。使用 `uv run --locked` 执行套件的 Python 命令。

## 按任务读取资料

| 任务 | 先读 |
| --- | --- |
| 首次启动、换机或准备仿真环境 | [Setup Env](skills/setup-env/SKILL.md) |
| 创建应用、修改界面或任务配置 | [创建应用](skills/create-app/SKILL.md) |
| 查 SDK 方法、参数、权限与能力公告 | [SDK API 与 Demo 对照表](docs/sdk/api-reference.md)和[SDK 接入 Skill](skills/sdk-integration/SKILL.md) |
| 重现正常和异常棋盘场景 | [浏览器模拟](skills/test-app/SKILL.md)和[移棋示例](examples/move-and-verify/) |
| 调试机械臂取放和新观测复核 | [MuJoCo 使用说明](simulation/mujoco/README.md) |
| 定位环境、页面、SDK 或设备问题 | [Debug](skills/debug/SKILL.md)和[故障排查](docs/troubleshooting.md) |
| 检查平台版本或同步正式插件发行 | [Sync Platform](skills/sync-platform/SKILL.md) |
| 检查和打包交付文件 | [打包应用](skills/package-app/SKILL.md) |
| 准备设备交付或现场验收 | [Deploy App](skills/deploy-app/SKILL.md)、[设备交付手册](docs/pilot/r4-sdk-customer-device-delivery.md)和[现场验收表](docs/pilot/r4-sdk-customer-site-acceptance.md) |

## 连接、输入和交付约定

1. 连接 SDK 后，调用 `device.getCapabilities()`。结合能力的 `available`、`actions`、`options` 和 `app.json` 权限决定可用操作。方法、参数及错误从当前锁定契约和示例核对。
2. `app.json` 声明 App ID、入口和最小权限，`app-package.json` 列出运行文件。ID 与项目目录名一致。设备产物使用相对资源路径和普通脚本。公共 SDK 和类型从套件的锁定产物取得。
3. 方向键能到达各个操作，焦点可见。OK／Enter 和鼠标点击复用同一业务函数。连接失败、权限不足、忙碌或结果未知时，应用显示明确状态。
4. 同一资源的请求按顺序执行。取放前核对当次棋面、起点和目标空位。动作结束后取得新观测，确认起点为空、目标格为预期棋子。超时或断线时保留结果未知，暂停依赖动作，按当前平台恢复规则核对。
5. 真机连接、安装和动作执行由明确授权的现场操作人按设备交付手册进行。浏览器和 MuJoCo 验证可在没有设备的电脑上完成。

## 完成标准

- 通过正常场景和一个与改动直接相关的失败场景。修改目标格时，核对正常移动后起点已空，并确认目标格占用时棋面保持原样。
- TypeScript 项目运行 `npm ci` 安装锁定依赖，再运行 `npm run build`。检查和预览以 `dist/` 的生产产物为准。
- 用套件跑过 `check`。任务要求出包时，提交 IPK、App ID、版本、权限和 SHA-256。
- 记录实际执行的命令、结果和运行模式。二维模拟、MuJoCo 物理状态和真机现场观察分别记录。没有执行的步骤标明待验收及原因。
