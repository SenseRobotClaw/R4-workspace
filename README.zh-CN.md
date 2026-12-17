# R4 Workspace

[English](README.md) · 简体中文 · [R4 产品官网](https://robot.sensetime.com/r4/)

**R4 是元萝卜多合一下棋机器人。** R4 Workspace 是面向第三方开发者的 R4 应用开发工作区。 获取本仓库后，即可使用 `kit/` 中的 SDK、示例、开发工具和 Agent 指引。新应用放在 `apps/`，每个应用独立管理 Git。

本地开发、浏览器预览、MuJoCo 仿真和 IPK 打包无需访问内部 GitLab，也无需另行获取 `web-apps`、`web-packages` 或其他内部源码仓库。案例若提及参考应用的源码路径，仅用于标识经验来源；开发时以本工作区附带的示例、SDK 参考和验收步骤为准。

## v0.1.1 · 视觉交互更新

- 连续手势示例支持前置和棋盘相机。人体姿态示例可查看同帧骨架和动作事件。
- 可用 `web-tetris-gesture` 创建手势、人体姿态与按键控制的示例，也可用 `tetris` 创建双语按键版。
- 工作区同步 SDK 契约 `1.17.0` 和平台发行 `2026.12.9.1`。详见[发布说明](docs/release-notes.md)和[示例索引](kit/examples/README.md)。

## 开发路径

**先在 PC 上开发、仿真和打包，再部署到机器人验证。** 在 PC 上用 [PC 仿真（MuJoCo）](kit/simulation/mujoco/README.md) 调试已实现的 SDK 能力。纯页面或规则游戏可直接用浏览器预览。仿真未提供的相机、音频和其他外设能力，按实际设备公告安排真机验证。

## 真机交付

本工作区可以生成 App 安装包。第三方真机部署还需要 R4 团队提供适配器、正式设备兼容清单及签名发行配置。当前套件未配置正式设备发行组合。安装后需要在 Launcher 显示卡片或在重启后保留时，还需获准的应用登记入口。具体条件见[部署与平台兼容检查](kit/docs/platform-deployment.md)和 [Launcher 持久交付](kit/docs/launcher-delivery.md)。

在 GitHub 上，请按 [Git LFS 说明](bootstrap/README.md#git-lfs-发行包)获取 `2026.12.9.1` 等平台归档。内部 GitLab 可随普通 Git 文件获取 `2026.12.9.1`。工作区离线 ZIP 已包含完整文件。本地 `packages/releases/` 已提供签名 `.tar.gz` 平台发行，可通过 `./r4 platform --release <版本>` 检查及部署。见[离线平台发行部署](kit/docs/offline-platform-release.md)。此入口使用配套 ADB 平台适配器，仍须匹配 SDK、型号和批准的升级来源；不代表通用 App 部署或 Launcher 登记已配置。

## 5 分钟快速开始

打开 [START-HERE.html](START-HERE.html)，把目标交给 Agent，或按[快速开始](kit/docs/getting-started/README.md)创建和预览 App。

工作区文档入口见 [R4 Workspace 文档](docs/README.md)。按开发目标选 Demo，见[参考 Demo 分类与首批任务](kit/docs/reference-demo-plan.md)。工作区更新和离线分发见[发布说明](bootstrap/README.md)。

移动字母块示例位于工作区的 `apps/move-letter-block`。已有该 App 时，从工作区根目录运行 `./r4 dev apps/move-letter-block`。浏览器、MuJoCo 和真机各自的验收方式见[移动字母块复盘](kit/docs/case-studies/move-letter-block.md)。

## 工作区目录

| 目录 | 用途 |
| --- | --- |
| `apps/` | 放自己开发的 App。每个 App 可以独立管理 Git，工作区更新会保留这些项目。 |
| [`kit/`](kit/README.md) | 平台开发套件。包括 SDK、[可运行示例](kit/examples/README.md)、新建模板、应用框架、[MuJoCo 仿真](kit/simulation/mujoco/README.md)以及检查和打包工具。创建自己的 App 时，从示例或模板生成到 `apps/`。 |
| [`docs/`](docs/README.md) | 工作区级资料，包括客户快速上手、发布记录和设计文档。SDK 参考、开发指南和交付流程在 [`kit/docs/`](kit/docs/README.md)。 |
| `output/` | 默认用于存放本地 IPK、验证结果及诊断导出。 |
| [`.agents/skills/`](.agents/skills/README.md) | Coding Agent 的任务指引，覆盖环境准备、开发、调试、测试和交付。 |
| [`bootstrap/`](bootstrap/README.md) | 维护工作区版本、验证更新及生成离线发布包。 |
| [`packages/sdk/`](packages/sdk/README.md) | TypeScript 的 SDK 声明包，供编辑器提示和类型检查。 |
| `.github/` | 仓库的持续集成、发布流程和贡献模板。 |
| `.r4/` | 工具生成的本机数据，包括日志、平台包和缓存。 |

`apps/`、`output/` 和 `.r4/` 由本地流程创建，首次获取工作区时可以尚未存在。

## 文档与重复运行检查

App 修改后从工作区运行 `./r4 verify-docs apps/<app-id>`。该命令运行 App Node 测试并核对版本声明、打包脚本、当前验证摘要及本地 IPK；不证明新真机效果。见[文档事实源与升级清单](kit/docs/reference/app-validation.md)、[错误原文](kit/docs/reference/errors.md)、[按键](kit/docs/reference/keys.md)、[资源生命周期](kit/docs/reference/lifecycle.md)。

安装后需要桌面卡片及正常重启后保留，按 [Launcher 持久交付](kit/docs/launcher-delivery.md) 执行。

贡献改动时见[贡献指南](CONTRIBUTING.md)。
