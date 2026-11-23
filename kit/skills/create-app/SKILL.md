---
name: create-app
description: 创建独立 R4 App，选择 JS 或 TS 模板，或修改已有教学样例。
---

# 创建或修改 R4 应用

单页小应用、练习和验证用例先用[原生 JS 模板](../../docs/getting-started/README.md)。需要拆分模块、共享状态或引入 npm 依赖时，使用 [TypeScript + Vite 模板](../../docs/getting-started/typescript-vite.md)。已有项目沿用当前工具链。创建时用项目目录名作为 App ID。在参考项目中修改 `task-config.js` 的 `to` 字段，保留起点、预期棋子和原有复核流程。

确认入口资源均在 `app-package.json` 的 `include` 中。运行权限由 `app.json` 声明。SDK 资源由套件生成到临时运行目录。完成后运行浏览器验证及项目检查。
