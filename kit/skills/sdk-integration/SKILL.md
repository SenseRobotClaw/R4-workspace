---
name: sdk-integration
description: 核对公开 SDK 方法、权限和能力，并接入 R4 App。
---

# SDK Integration｜接入 R4 能力

新增视觉、语音、机械臂或设备交互时使用。先读 [SDK 核心概念](../../docs/sdk/core-concepts.md)，再用 [SDK API 与 Demo 对照表](../../docs/sdk/api-reference.md)找到方法和参考代码。

1. 在[能力目录](../../sdk/capabilities.json)和[类型声明](../../sdk/sdk-generated.d.ts)查找公开方法、参数和权限。参数或返回类型只有通用 JSON 对象时，从对应公开契约与参考项目核实字段。
2. 连接后调用 `device.getCapabilities()`。确认能力可用，且动作、选项与业务适配一致。在 App 清单只声明所用权限，按打包声明核对 Runtime 和插件依赖。
3. 将校验和错误处理放到 App 侧。先检查返回结构、坐标系、单位和观测身份，再使用结果。能力缺失时给用户可见状态。
4. 为新增调用验证一个成功场景和一个拒绝或失败场景。涉及动作时增加回执和新观测的独立判据。记录验证模式和仍需真机确认的项目。
