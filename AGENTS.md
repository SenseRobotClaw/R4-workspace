# R4 工作区 Agent 指南

先读 [README](README.md)。从当前工作区的 [kit/AGENTS.md](kit/AGENTS.md) 查任务指引，直接运行 `kit/` 下的工具并使用其中的 SDK、模板和 Skills。首次准备环境时读 [Setup Env](kit/skills/setup-env/SKILL.md)。

- 操作现有 App 前，确定用户指定的 App，检查其 Git 根目录，再读取 App 自己的 `AGENTS.md`、清单和依赖锁（如有）。
- 新 App 放到 `apps/<app-id>/`，单独初始化 Git，交付产物放到 `output/`。
- 工作区更新使用 [Update Workspace](kit/skills/update-workspace/SKILL.md)。它验证工作区的发布 Tag 后快进。遇到未提交的工作区改动或分支冲突时报告现状。
- App 迁移由用户单独发起。保留 App 现有源码、素材和 Git 工作树，检查改动后再按用户要求提交或推送。
- 连接真机、安装、启动、动作和同步设备平台按设备交付手册执行，分别核对授权和目标。
