# R4 Workspace

在电脑上创建、模拟和打包 R4 机器人应用。从 [START-HERE.html](START-HERE.html) 开始，或在 Agent 中打开工作区并使用下面的提示词。

> 先读工作区的 AGENTS.md，帮我准备 R4 开发环境。创建一个「移棋并复核」App，用浏览器验证正常移棋和目标格占用。

| 路径 | 用途 |
| --- | --- |
| [kit/](kit/README.md) | 直接使用的 SDK、工具、模板、Skills 和仿真 |
| `apps/` | 用户自己的 App，每个 App 各自管理 Git |
| `references/` | 按固定版本获取的参考 App |
| `output/` | IPK、摘要和验收记录 |
| `.r4/` | 设备发行缓存和本地检查记录 |

四个本地目录随任务创建，由工作区 Git 忽略。使用 Git 获取工作区后，可以对 Agent 说「更新 R4 工作区到指定发布版本」。设备部署由 [Deploy App](kit/skills/deploy-app/SKILL.md) 按需检查平台。[初始化、更新与发布](bootstrap/README.md)
