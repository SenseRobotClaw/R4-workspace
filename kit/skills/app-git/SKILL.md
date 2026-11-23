---
name: app-git
description: 在独立 App 仓库内维护分支、暂存、提交和发布。
---

# 管理 App 的 Git

运行 `git rev-parse --show-toplevel` 并检查工作树，确认当前仓库是指定 App。保留用户已有变更，核对 App 源码、模板生成的清单和依赖锁。构建产物、设备日志和凭据应按 App 规则忽略。单独审查 SDK 升级的 diff。按用户授权提交、推送或发布。
