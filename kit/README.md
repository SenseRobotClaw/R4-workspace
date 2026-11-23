# R4 开发套件

工作区的唯一开发命令是 `./r4`。第一次使用从[工作区快速开始](../README.md)进入。

| 目标 | 入口 |
| --- | --- |
| 单页或课堂 App | [原生 JavaScript](docs/getting-started/README.md) |
| 多模块及 npm 依赖 | [TypeScript + Vite](docs/getting-started/typescript-vite.md) |
| 浏览器验证页面和复核逻辑 | [移棋并复核](examples/move-and-verify/) |
| 调用 SDK 并在仿真中执行回零 | [Hello Robot](examples/hello-robot/README.md) |
| 调试 MuJoCo 棋盘和运动 | [本机仿真](simulation/mujoco/README.md) |
| 准备授权的设备交付 | [部署和兼容检查](docs/platform-deployment.md) |

SDK、类型和能力目录版本由 [平台锁](platform.lock.json) 固定。应用清单与资源声明见[开发和校验](docs/getting-started/README.md)，接口用法见 [SDK API](docs/sdk/api-reference.md)，失败处理见[故障排查](docs/troubleshooting.md)。
