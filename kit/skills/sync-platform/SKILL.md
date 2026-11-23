---
name: sync-platform
description: 核对或按授权同步机器人上的签名 Runtime、SDK Service 和插件发行。
---

# Sync Platform｜同步机器人平台能力

用于检查平台版本，或将指定 R4 同步到 Git 中最新获准的稳定平台发行。来源为 R4 团队提供的 `web-packages` 发行仓及其可信签名配置。最新版本以该仓的 `stable` 渠道为准。设备同步按发行清单安装 SDK Service、原生插件和 Runtime 的兼容组合。

## 1. 核对操作范围

- 只要求查看最新版本或比较版本时，用 Git 和发行工具只读检查。需要检查设备时，先确认指定设备和访问授权。
- 只有用户明确要求更新目标设备时才执行同步。核对 ADB serial 或经主机身份验证的 SSH target。同步权限仅用于本次平台包更新。
- 从 R4 团队取得发行仓地址、签名信任配置及拟用 App 的最低 Runtime 和能力要求。缺少这些信息时，记录缺项并暂停对应步骤。

## 2. 从 Git 解析并验证发行

1. 在独立的发行检出中更新获准远端的引用和 Tag。读取 `origin/main:channels/stable.json`，记录发行版本、Tag、完整 commit 和 manifest SHA-256。
2. 验证 Tag 签名和 manifest 摘要，再用该 Tag 建一个 detached 工作树。使用这一版本自带的 `tools/web-platform` 和发行说明。
3. 在本次临时目录生成设备同步锁，再执行 `verify`。使用正式平台的设备同步锁。开发套件根目录的 `platform.lock.json` 用于消费 SDK 契约。
4. 核对临时锁与第一步记录的 Tag、commit 和 manifest 摘要。渠道在中途变化，或发行不满足所需能力、架构与版本时暂停同步。

从独立发行检出读取渠道。将 `$tag` 设置为渠道声明的发行 Tag，再核验签名及 commit：

```sh
git fetch origin main --tags
git show origin/main:channels/stable.json
git verify-tag "$tag"
git rev-parse "$tag^{commit}"
```

以下示意命令从已核验的发行 Tag 工作树执行。先按该版本说明为临时目录配置已确认的应用能力要求，再把 `$lock_dir`、`$sync_lock` 和 `$serial` 指向本次实际值。

```sh
tools/web-platform update-lock --app-root "$lock_dir" --channel stable
tools/web-platform verify --lock "$sync_lock"
tools/web-platform check --lock "$sync_lock" --serial "$serial"
```

SSH 使用同一命令的 `--target` 选项。已有本地源码修改、分支和应用锁保持原样。

## 3. 受控同步

先读 `check` 输出，核对设备、架构、当前包版本和控制状态。仅版本落后是计划更新的差异，身份、签名、摘要或状态核对失败须先解决。若设备忙、动作结果未知、有在途请求或其他控制端，或状态字段缺失，停止设备写入。状态守卫与授权均通过后，使用同一个已验证的锁和设备：

```sh
tools/web-platform sync --lock "$sync_lock" --serial "$serial" --stop-current --confirm-safe
tools/web-platform check --lock "$sync_lock" --serial "$serial"
```

同步器预检依赖和设备端摘要，并按 Service、Plugins、Runtime 的顺序安装发行清单内的组件。以签名发行物为包来源，避免用开发分支产物、全系统升级或强制覆盖替代上述流程。同步中断或失败时，保留回执，按发行工具的 `collect` 说明只读核对实际状态，暂停再次安装。

## 4. 复核与交付记录

报告发行版本、Tag、commit、manifest SHA-256、设备标识、同步前后的包版本、Service 与插件加载结果、Runtime 状态和执行过的命令。若需要确认某个 App 看到的能力，再由授权操作人在目标 App 会话中调用 `device.getCapabilities()`，记录所需能力和选项。平台同步、App 安装和实体功能验收使用各自的记录。[SDK 核心概念](../../docs/sdk/core-concepts.md) · [设备交付手册](../../docs/pilot/r4-sdk-customer-device-delivery.md)
