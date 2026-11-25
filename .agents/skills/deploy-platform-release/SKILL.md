---
name: deploy-platform-release
description: 将 R4 工作区 packages/releases 中的签名 tar.gz 平台发行版检查或部署到指定机器人；不承担 App 安装或 Launcher 登记。
---

# 部署本地平台发行版

从工作区根目录运行 `./r4 platform`。发行目录与流程见 [离线平台发行部署](../../../kit/docs/offline-platform-release.md)。无需内部源码仓库、GitLab 或网络下载。

先读取 `packages/releases/index.json`、`kit/platform.lock.json` 和目标设备连接信息。用户未指定版本时选择匹配工作区 SDK 契约的发行；不要按版本号最大值推断兼容。用 `adb devices -l` 发现设备，目标有歧义时用实物名称确认，Agent 自行确定序列号。

工作区提供的 ADB 适配器只执行平台检查和同步：

```sh
./r4 platform --release <版本> \
  --adapter kit/tools/adb-platform-adapter.py --target <ADB序列号>
```

CLI 自动在 `.r4/platform/` 临时解压并验证 tar.gz 摘要、外部受信签名、完整文件集合、原发行来源、IPK 元数据和 SDK 契约，再检查设备并生成计划。不要自行解压后运行 opkg，也不要执行归档中的契约测试或脚本。

写入前核对目标和本次计划。平台升级会停止屏幕运行组件和 SDK 服务；按工作区授权规则确认安全停机。已有明确授权继续有效。需要新确认时说明实际影响及此流程的停机要求，不要求用户选择底层命令或提供哈希。

得到对应授权后使用同一参数和计划返回的 `approval`：

```sh
./r4 platform --release <版本> \
  --adapter kit/tools/adb-platform-adapter.py --target <ADB序列号> \
  --apply --approve-update <approval>
```

设备、当前组件或归档改变会使计划失效。未知版本组合、设备忙、结果未知、其他控制端、SDK 契约不匹配时停止，不修改兼容配置或绕过守卫。发行未声明升级来源时交维护者提供新发行/配置；不能就地修改已交付归档。安装失败后保留现场，不自动重试、降级或启动业务 App。

若用户在得知具体降级版本后明确授权停服和降级，可按[单次维护与降级](../../../kit/docs/offline-platform-release.md#明确授权的单次维护与降级)生成带 `--maintenance --allow-downgrade` 的新计划并应用。此授权不放宽签名、SDK 契约、设备状态、型号或依赖检查，不修改已有归档，不使用 `--force-depends`。没有此授权时保持默认阻断。

再次执行只读检查确认 `ready`，记录发行版本、来源 Tag、设备、组件复核和 `.r4/logs/` 路径。适配器失败诊断位于 `.r4/diagnostics/`。只有执行了实际 audio、camera、App 生命周期等现场验收，才能报告对应验收通过；平台安装成功不代表这些业务已验证。

完整归档包含 App IPK，平台同步只安装 Service、Plugins、Runtime。App 安装和桌面登记按 [deliver](../deliver/SKILL.md) 独立执行。
