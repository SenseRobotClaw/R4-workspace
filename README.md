# R4 Workspace

用 SDK 开发 R4 机器人 App。开发套件位于 `kit/`，新 App 放在 `apps/` 并各自管理 Git。

## 5 分钟快速开始

打开 [START-HERE.html](START-HERE.html)，复制提示词给 Agent。需要手动执行时，从工作区根目录运行：

```sh
uv sync --project kit --locked
./r4 create apps/my-board-app --example move-and-verify --name "移棋并复核"
./r4 preview apps/my-board-app
```

浏览器打开命令打印的地址，在「重置为空目标」和「重置为占用目标」场景分别执行一次。然后用 `./r4 check apps/my-board-app` 检查，或用 `./r4 package apps/my-board-app output` 生成安装包。

- 安装工具与 Agent 入口见 [AGENTS.md](AGENTS.md)。
- 开发路径、SDK 与示例见[开发套件](kit/README.md)。
- 最近一次运行、部署与真机诊断见[日志说明](kit/docs/logs.md)。
- 工作区更新与离线分发见[发布说明](bootstrap/README.md)。

- 真实 App 的开发、调试、验证及耗时复盘见[棋盘 A 放入左棋盒案例](kit/docs/case-studies/board-a-to-left-tray.md)。
- 按用户目标选案例见[应用开发案例索引](kit/docs/case-studies/README.md)。

- 使用 Agent 开发时的分工及按现象排查入口见[问题知识库](kit/docs/knowledge/README.md)，无需用户自行判断接口、参数或版本。
- 不熟悉机器人时的提问、证据和交付规则见[Vibe Coding 协作规程](kit/docs/vibe-coding.md)。

## 文档与重复运行检查

App 修改后从工作区运行 `./r4 verify-docs apps/<app-id>`。该命令运行 App Node 测试并核对版本声明、打包脚本、当前验证摘要及本地 IPK；不证明新真机效果。见[文档事实源与升级清单](kit/docs/reference/documentation.md)、[错误原文](kit/docs/reference/errors.md)、[按键](kit/docs/reference/keys.md)、[资源生命周期](kit/docs/reference/lifecycle.md)。

安装后需要桌面卡片及正常重启后保留，按 [Launcher 持久交付](kit/docs/launcher-delivery.md) 执行。
