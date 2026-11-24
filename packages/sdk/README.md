# R4 装配型 TypeScript 声明包

用 `./r4 typegen --package <新目录>` 从锁定声明和能力目录组装完整的 `@r4/sdk`。在生成目录运行 `npm pack` 可获得本地 tarball。TS + Vite 模板使用 `file:src/generated` 依赖，由创建命令复制组装所需文件。

应用使用 `import type`。生产 Runtime 仍加载包内的 `sdk.js`，声明包无需网络，也不携带运行时代码。更新 SDK 后运行 `./r4 sync-sdk <app>` 并重建。
