---
name: debug
description: 用最小 App 复现 R4 开发环境、预览、SDK、构建或交付失败。
---

# 排查 R4 App

从工作区执行 `./r4 create apps/debug-demo --example move-and-verify`，再执行 `./r4 check apps/debug-demo` 和 `./r4 preview apps/debug-demo`。已有同名目录时换一个新名称。

- 基线也失败时，核对 uv、Python 和锁文件。
- 基线通过时，检查目标 App 的运行资源清单、生产构建时效、SDK 快照及浏览器控制台。
- 设备问题先保留现场，按[故障排查](../../../kit/docs/troubleshooting.md)记录失败步骤和错误码。动作发生超时或断线时记录结果未知。
