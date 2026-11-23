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

需要设备时，按[部署入口](../../../kit/docs/platform-deployment.md)核对指定设备和批准的适配器。兼容设备直接按授权部署。工具返回 `update-required` 时，Agent 自行核对组件和兼容组合。需要新授权时，用“更新机器人运行组件，屏幕会短暂停止”等实物影响说明；用户确认后再传回 `approval` 执行签名平台同步及部署，不让用户选择底层版本。按[设备交付与验收](../../../materials/pilot/README.md)记录实际结果。

真机只读验收使用 `./r4 deploy --verify`，一次完成检查、安装、等待 App 结果和恢复桌面。启动前核对 App 版本会发送 `R4_TASK_RESULT`，流程收到后立即报告，结束时交付两段耗时和诊断路径。

用户已授权交付时，Agent 自行完成包摘要、设备发现、版本核对和实际结果采集，不要求用户查序列号、哈希或执行技术命令。按[部署处理卡](../../../kit/docs/knowledge/deployment.md)判断下一步；目标设备确实无法确定时用实物名称澄清，缺少现场连接时再请用户接通。

按[升级清单](../../../kit/docs/reference/documentation.md)运行 `./r4 verify-docs <app>`：核对当前摘要、实际测试数、脚本 include 和包摘要；旧验收先归档，不改写成新版本通过。运动 App 只有 ADB 开发机时无正式一键入口，按[受控运行指南](../../../kit/docs/run-motion-app.md)执行；不能调用只读验收器内部函数或改权限白名单。
