---
name: deploy-app
description: 检查指定 R4 的平台兼容性，按授权安装和验收 App，并在必要时同步签名平台发行。
---

# 部署 R4 App

1. 确定唯一目标，核对 App IPK 和 SHA-256。读取[部署和兼容检查](../../docs/platform-deployment.md)及[设备交付手册](../../docs/pilot/r4-sdk-customer-device-delivery.md)。选择平台团队批准的设备适配器。
2. 用 `tools/deploy-app.py` 获取结果。已授权 App 部署时可直接带 `--apply`。兼容设备走安装。版本明细默认复用 24 小时内同一身份、启动代次和平台代次的检查结果。
3. 如返回 `update-required`，告诉用户目标设备、待更新的组件和 Runtime 会短暂停止。用户确认后带返回的 `approval` 和 `--apply` 重跑。发行包按需获取并校验。设备状态、目标或发行变化时重新给出计划。
4. 按[现场验收表](../../docs/pilot/r4-sdk-customer-site-acceptance.md)独立记录安装、Launcher 启动、实体动作、复核和退出。缺少正式兼容配置、受控设备适配器或 Launcher 入口时，记录对应阻塞和可执行的陪同试点步骤。
