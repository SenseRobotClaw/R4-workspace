# R4 套件 Agent 指南

先读 [工作区 AGENTS.md](../AGENTS.md) 并使用其中的任务 Skills。核对 [SDK 契约](docs/sdk/api-reference.md)，以实际连接的能力公告、应用权限和返回值为准。

- 用原生 JS 开发简单 App，复杂 App 用 TypeScript + Vite。所有生产资源要用本地相对路径。
- 设备权限在 `app.json` 声明，打包资源在 `r4.config.json` 声明。验证设备实体键能到达操作和可见焦点。
- 同一资源串行操作。棋盘任务在取放前后读取棋面。超时或断线时保留结果未知并暂停依赖动作。
- 浏览器、MuJoCo 和真机分别记录。交付时用 `./r4 check` 验证组装产物，按要求提供 IPK、版本、权限和 SHA-256。
