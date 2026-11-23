# R4 开发套件

工作区的唯一开发命令是 `./r4`。第一次使用从[工作区快速开始](../README.md)进入。

| 目标 | 入口 |
| --- | --- |
| 单页或课堂 App | [原生 JavaScript](docs/getting-started/README.md) |
| 多模块及 npm 依赖 | [TypeScript + Vite](docs/getting-started/typescript-vite.md) |
| 做字母/单词/学习类游戏 | [Word Games 案例](docs/case-studies/word-games.md) |
| 浏览器验证页面和复核逻辑 | [移棋并复核](examples/move-and-verify/) |
| 调用 SDK 并在仿真中执行回零 | [Hello Robot](examples/hello-robot/README.md) |
| 调试 MuJoCo 棋盘和运动 | [本机仿真](simulation/mujoco/README.md) |
| 准备授权的设备交付 | [部署和兼容检查](docs/platform-deployment.md) |
| 不熟悉机器人时用自然语言开发 | [Vibe Coding 协作规程](docs/vibe-coding.md) |

SDK、类型和能力目录版本由 [平台锁](platform.lock.json) 固定。应用清单与资源声明见[开发和校验](docs/getting-started/README.md)，接口用法见 [SDK API](docs/sdk/api-reference.md)，失败处理见[故障排查](docs/troubleshooting.md)。

遇到能力组合或坐标问题，先查[开发者 FAQ](docs/faq.md)，按交付清单准备平台支持材料。

## 真实开发案例

按用户目标选案例，见[应用开发案例索引](docs/case-studies/README.md)。索引覆盖离线小游戏、Word Games、自动摆题课程和棋盘 A 搬运。

[棋盘 A 放入左棋盒](docs/case-studies/board-a-to-left-tray.md)：从自然语言需求、接口排查和独立动作诊断，到新观察证明实物结果。包含已验证边界、耗时和其他 App 可以复用的方法；不随套件分发用户 App。

## Agent 自助排查

按用户现象进入[六类问题知识库](docs/knowledge/README.md)：视觉、机械臂、SDK 与设备、App 运行、部署、验证与性能。Agent 自行查证并解决技术问题，用户仅在必要时配合实物操作或描述现场。

## 文档与重复运行检查

App 修改后从工作区运行 `./r4 verify-docs apps/<app-id>`。该命令运行 App Node 测试并核对版本声明、打包脚本、当前验证摘要及本地 IPK；不证明新真机效果。见[文档事实源与升级清单](docs/reference/documentation.md)、[错误原文](docs/reference/errors.md)、[按键](docs/reference/keys.md)、[资源生命周期](docs/reference/lifecycle.md)。

运动 App 只有 ADB 开发机时，按[受控运行与终态采集](docs/run-motion-app.md)操作。

安装后需要桌面卡片及正常重启后保留，按 [Launcher 持久交付](docs/launcher-delivery.md) 执行。
