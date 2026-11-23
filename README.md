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
- 工作区更新与离线分发见[发布说明](bootstrap/README.md)。
