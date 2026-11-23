---
name: deliver
description: 检查和打包 R4 App，核对 Git 交付内容，并按授权部署或同步设备平台。
---

# 交付 R4 App

从工作区根目录执行：

```sh
./r4 check apps/my-board-app
./r4 package apps/my-board-app output
```

记录 App ID、版本、权限、IPK 文件名和 SHA-256。已出包的新内容使用新 App 版本。同名包已存在时更换输出位置，或用 `--force` 替换本地测试包。

执行 Git 操作前在 App 目录运行 `git rev-parse --show-toplevel` 和 `git status --short`，保留已有修改。按用户授权提交或推送。

需要设备时，按[部署入口](../../../kit/docs/platform-deployment.md)核对指定设备和批准的适配器。兼容设备直接按授权部署。工具返回 `update-required` 时，先报告设备、计划的组件和 Runtime 会短暂停止；用户确认后再传回 `approval` 执行签名平台同步及部署。按[设备交付与验收](../../../materials/pilot/README.md)记录实际结果。
