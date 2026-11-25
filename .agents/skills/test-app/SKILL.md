---
name: test-app
description: 验证主机、模拟与设备结果
---

# 验证主机、模拟与设备结果

先读 App 的 plan.md、清单和[验收指南](../../../kit/docs/guides/testing.md)。运行 `./r4 test <app>` 检查资源和 Node 回归，并用 `./r4 dev <app>` 操作实际页面。SDK 错误路径用 `./r4 mock <app>` 和指定故障验证。

证据记录版本、运行模式、通过项和未验证项。硬件效果使用已授权现场观察，不用模拟回执代替。

## PC 仿真演示验收

1. 从工作区根目录运行 `./r4 simulate <app> --viewer`。3D 演示默认使用 detailed 模型。核对启动日志中的模型，打开日志给出的 App 操作页地址，确认操作页与 MuJoCo 原生 3D 窗口连接同一次仿真。
2. 从 App 触发正常场景，在 3D 窗口展示机械臂取棋、移动、放棋和回到 Home 的全过程。
3. 收到归位完成回执后读取新棋面，确认原位已空、棋子已释放且仍在目标处。核对关节终点在仿真 Home 容差内。
4. 完成整次验收后关闭 MuJoCo 原生窗口，确认该次仿真服务已停止。

操作步骤和占用场景见[移动字母块公共复盘](../../../kit/docs/case-studies/move-letter-block.md#现场演示-pc-仿真)。
