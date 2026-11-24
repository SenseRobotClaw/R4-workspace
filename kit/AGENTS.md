# R4 套件 Agent 指南

先读 [工作区 AGENTS.md](../AGENTS.md) 并按[任务技能](../.agents/skills/README.md)选择入口。核对 [SDK 契约](docs/sdk/api-reference.md)，以实际连接的能力公告、应用权限和返回值为准。

- 新建 App 可用 `./r4 app init`。编码前填好 `plan.md` 的完成判据和未知项，有 `agents.local.md` 时先核对本地上下文。使用 `./r4 test` 记录主机回归结果。
- 用原生 JS 开发简单 App，复杂 App 用 TypeScript + Vite。所有生产资源要用本地相对路径。
- 设备权限在 `app.json` 声明，打包资源在 `r4.config.json` 声明。界面按[机器人 WebUI 设计指南](docs/guides/ui.md)实现，验收实体键能到达操作且焦点可见。
- 同一资源串行操作。棋盘任务在取放前后读取棋面。超时或断线时保留结果未知并暂停依赖动作。
- 浏览器、MuJoCo 和真机分别记录。交付时用 `./r4 check` 验证组装产物，按要求提供 IPK、版本、权限和 SHA-256。

视觉定位、搬运和棋盘格任务先读[视觉与搬运指南](docs/sdk/vision-and-motion.md)，按其调用链核对公开方法和坐标。

面向普通用户的工作分工遵循工作区 AGENTS.md；排查按[分类知识库](docs/knowledge/README.md)路由。技术检查由 Agent 执行，用户只在必要时提供工具无法获得的实物信息。不得把样机案例的原生参数或授权推广为其他应用的默认。
