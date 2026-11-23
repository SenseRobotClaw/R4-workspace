# R4 工作区 Agent 指南

先读 [README](README.md)。套件在 [kit/](kit/README.md)。从工作区根目录运行 `./r4`。

| 任务 | Skill |
| --- | --- |
| 准备工具、更新工作区 | [setup](.agents/skills/setup/SKILL.md) |
| 创建、接入 SDK、验证 | [develop](.agents/skills/develop/SKILL.md) |
| 打包、Git、设备交付 | [deliver](.agents/skills/deliver/SKILL.md) |
| 复现失败 | [debug](.agents/skills/debug/SKILL.md) |

- 操作现有 App 前确认目标、App 自己的 Git 根目录和项目说明。新 App 默认建在 `apps/<app-id>/`。
- App 迁移单独执行，保留用户源码、资源及 Git 工作树。按用户要求提交或推送。
- 真机连接、安装、启动、动作及平台同步按交付流程分别核对授权和目标。
