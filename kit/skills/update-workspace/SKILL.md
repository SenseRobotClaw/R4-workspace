---
name: update-workspace
description: 检查当前 R4 工作区版本或更新到指定的签名发布 Tag。
---

# 更新 R4 工作区

进入外层工作区，读根目录的 `bootstrap/README.md`。使用 `bootstrap/workspace.py status` 查看当前 commit 和 Tag。只要求检查时报告当前版本。更新时根据平台团队提供的发布 Tag 和 Git 签名信任配置调用 `update`。快进失败、签名不匹配或存在本地变更时报告原因。成功后查看当前版本并从同一 `kit/` 运行工具。App 迁移和设备同步分别按其自身流程处理。
