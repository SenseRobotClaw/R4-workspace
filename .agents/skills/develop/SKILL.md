---
name: develop
description: 创建 R4 App、接入 SDK，并用浏览器或 MuJoCo 验证功能和异常。
---

# 创建与验证 App

在工作区根目录运行：

```sh
./r4 create apps/my-board-app --example move-and-verify --name "移棋并复核"
./r4 preview apps/my-board-app
```

简单游戏用原生 JS。多模块项目用 `--template ts-vite`，然后在 App 目录运行 `npm ci` 和 `npm run build`。创建时默认初始化 App 自己的 Git 仓库。

「移棋并复核」的目标格在 App 的 `task-config.js` 中。修改后根据预览提示重启服务。先验证空目标格，确认起点为空且目标格有预期棋子；再预占目标格，确认请求被拒绝且棋面保持原样。

先查 [SDK 方法与权限](../../../kit/docs/sdk/api-reference.md) 再接入新能力。连接后读取 `device.getCapabilities()`，按公告的 `available`、`actions`、`options` 和 App 权限决定行为。超时或断线时保留结果未知。

练习 SDK 调用时可用 `./r4 create apps/hello-robot --example hello-robot`，再用 `./r4 simulate apps/hello-robot` 在本机 MuJoCo 验证。
