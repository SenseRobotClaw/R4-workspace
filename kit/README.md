# R4 开发套件

**在电脑上开发、模拟和打包 R4 机器人应用。** R4 提供屏幕、实体按键、相机、语音和桌面机械臂。这个开发套件面向应用开发者、课程作者和使用编程 Agent 的学生。你可以先从浏览器开始，再把验证过的作品交给现场操作人安装。

## 选择开发路径

| 你想做什么 | 从哪里开始 |
| --- | --- |
| 做一个小应用、课堂练习或单页交互 | [原生 JavaScript 快速上手](docs/getting-started/README.md)。只需要 uv 和浏览器。 |
| 做一个多模块、有共享状态或 npm 依赖的应用 | [TypeScript + Vite](docs/getting-started/typescript-vite.md)。使用锁定依赖、类型检查和生产构建。 |
| 在电脑上检查机械臂轨迹和棋子落格 | [MuJoCo 本机仿真](simulation/mujoco/README.md)。 |
| 将应用装到指定 R4，检查实际取放和按键 | [设备交付手册](docs/pilot/r4-sdk-customer-device-delivery.md)和[现场验收表](docs/pilot/r4-sdk-customer-site-acceptance.md)。 |

两种 App 都使用同一套 Web SDK、应用清单和 IPK 打包工具。Python 3.12 由 uv 管理，用于主机工具和可选仿真。TypeScript 项目的 Node.js 和 Vite 在开发电脑上运行，设备加载随包交付的离线静态资源。

## 跑通第一个应用

按[主机环境准备](skills/setup-env/SKILL.md)安装 uv，创建 `apps/` 后，从工作区的 `kit/` 执行：

```sh
uv sync --locked
uv run --locked python tools/r4-app.py create ../apps/my-board-app --example move-and-verify
uv run --locked python tools/r4-app.py preview ../apps/my-board-app
```

打开终端打印的地址，点击「执行移棋」。确认 A2 的红棋移到 C2，随后显示复核完成。把项目中 `task-config.js` 的 `to` 改成 `D3`，重启预览，再验证空目标格和占用目标格两个场景。

另开一个终端，在套件根目录检查并生成 IPK。使用新的输出目录：

```sh
uv run --locked python tools/r4-app.py check ../apps/my-board-app
uv run --locked python tools/r4-app.py package ../apps/my-board-app ../output
```

## 用编程 Agent 做应用

在 Agent 中打开工作区根目录，把这段话交给它：

> 先读工作区的 AGENTS.md，再按原生 JS 快速上手创建「移棋并复核」项目。把目标格改成 D3。在浏览器里验证正常移棋和目标格占用，再检查项目、生成 IPK，并记录两个场景的实际结果和 IPK 摘要。

[AGENTS.md](AGENTS.md) 提供模板选择、技能入口、SDK 使用约定和完成标准。与客户一起试用时，可直接使用[编程 Agent 指南](docs/pilot/r4-sdk-customer-agent-guide.md)和[客户任务卡](docs/pilot/r4-sdk-customer-agent-task-card.md)。

## 示例和运行方式

| 入口 | 能验证什么 |
| --- | --- |
| [移棋并复核参考项目](examples/move-and-verify/) | 在二维棋盘练习修改格点，验证正常移动和占用拒绝。打出的 IPK 也使用模拟棋盘。 |
| [MuJoCo 取放演示](simulation/mujoco/README.md) | 通过本机 SDK 会话观察黑炮取放、落格复核和场景复位。 |
| [客户现场试点](docs/pilot/README.md) | 核对指定设备与应用包，记录 Launcher 启动、实体效果、退出与恢复。 |

## SDK、工具和排查

- [SDK API 与 Demo 对照表](docs/sdk/api-reference.md)按能力列出方法、权限、运行模式和示例源码。
- [SDK 核心概念](docs/sdk/core-concepts.md)说明运行模式、权限、调用和结果复核。公开接口查[类型声明](sdk/sdk-generated.d.ts)与[能力目录](sdk/capabilities.json)，版本查[平台锁](platform.lock.json)。
- [应用模板](templates/)和[示例索引](examples/README.md)提供可运行起点。`framework/` 放共用生命周期与棋盘逻辑，`skills/` 放按任务组织的开发指引。
- 环境、预览、SDK 或安装出现问题时，查[故障排查](docs/troubleshooting.md)和 [Debug Skill](skills/debug/SKILL.md)。
- 检查或更新机器人平台时，使用 [Sync Platform Skill](skills/sync-platform/SKILL.md)核对 Git 发行、目标设备及插件版本。

当前为开发套件预览版。正式平台发行、对外分发许可和下载渠道由发行方确认。反馈时请附套件版本、实际命令、运行模式、预期和实际结果。
