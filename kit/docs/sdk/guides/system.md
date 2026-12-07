# 系统能力卡｜读状态、改设置与 Launcher

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收实际设备设置与 Launcher 会话。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.14.0）。**主参考**：`web-apps@7e6d854f` 的 `web-system-setting/app.js`；Launcher 变体为 `web-launch/launcher-api.js`。

**适用**：设备状态页、音量/亮度/网络设置、UI 模式切换，或需要理解 Launcher 的目录与返回行为。**不适用**：普通子 App 不需要声明 Launcher 的系统权限；子 App 只声明自己实际调用的能力。

**完成判据**：查询返回有效的当前状态；写入后按契约读回当前值，亮度等物理效果由现场观察。写入被接受不等于实体效果已确认。

## 1. 读状态

| 目的 | 方法 | 权限 | 返回中至少核对 |
| --- | --- | --- | --- |
| 设备信息 | `system.getDeviceInfo` | `system.read` | 设备型号、序列号等字段是否有效；不要把序列号写入公开文档 |
| 版本 | `system.getVersions` | `system.read` | Runtime、Service、插件版本；与平台锁和设备实际版本分开记录 |
| 运行状态 | `system.getStatus` | `system.read` | 运行时长、忙/空闲等状态字段 |
| 平台发行 | `system.getPlatformRelease` | `system.read` | 发行版本、渠道或 manifest 身份；不在 App 内推断最新版 |
| 本地时间 | `system.getTime` | `system.read` | 时间与时区；不要用宿主机时间代替设备时间 |
| 网络状态 | `system.getNetworkInfo` | `network.read` | 连接状态、SSID 等；Wi-Fi 已连接不等于外网可用 |
| 扫描 Wi-Fi | `system.scanWifi` | `network.read` | 热点列表、SSID、security；过滤无效项，不把当前连接当成新热点 |

## 2. 写设置

| 目的 | 方法 | 权限 | 关键约束 |
| --- | --- | --- | --- |
| 设置音量 | `audio.setVolume` | `audio.volume.write` | 值范围按能力公告；`audio.getVolume` 需要 `audio.volume.read`；写入后读回。 |
| 设置亮度 | `display.setBrightness` | `display.brightness.write` | 值范围按 `options.min/max`；返回 `applied: "unverified"` 时不能声称亮度已改变，现场确认。 |
| 连接 Wi-Fi | `system.connectWifi` | `network.write` | `security` 只使用公告支持的 `open`/`wpa-psk`/`wpa2-psk` 等；密码长度按公告；`accepted` 不等于已联网，需 `getNetworkInfo` 复核。 |
| 切换 UI 模式 | `system.switchUiMode` | `system.uiMode.write` | 只使用公告的 `targets`；成功可能使当前页面消失，`accepted` 后按结果未知处理，不能继续依赖本页。 |

`system.scanWifi` / `connectWifi` 的认证方式、SSID 长度和密码约束以能力公告为准。参考 App 的 8–63 字符密码只是该实现的校验，不是所有设备的统一常量。

## 3. Launcher 与目录

`web-launch` 不是普通子 App。它的页面主要有两类输入：

- **宿主注入**：Runtime 在预览或设备环境注入 `WebLaunchApps`，`launcher-api.js` 校验 `id`、`name`、`version`、`entry` 和重复项后生成桌面目录；这不是一个 SDK 方法。
- **设备目录**：设备侧由 `desktop-catalog.json` 决定 `product`、`develop`、`hidden` 三类 App；默认只展示 `product`，开发 Profile 才额外展示 `develop`。只安装 App 不会自动出现卡片。

桌面通过这些入口工作：

| 入口 | 作用 | 注意 |
| --- | --- | --- |
| `launcher-api.connect()` / `getCatalog()` | 读取并规范化应用目录 | 目录来自宿主或预览数据，不是 `device.getCapabilities` |
| `launcher.openApp` | 语音助手请求打开指定 App | 只允许当前 Profile 可见的 App；结果要回 `assistant.result` |
| `assistant-command` / `assistant.result` | 语音指令分发与回复 | 单 `id` 只回复一次；前台/忙碌/超时按 `rejected`/`failed` 处理 |
| `navigation.showLauncher()` | 从子 App 请求返回桌面 | 返回 `false` 时保留页面并显示当前状态 |
| `system.*` / `audio.*` / `tts.*` | 桌面自身状态和语音播报 | Launcher 只使用自己的清单权限，不能把宽权限代理给子 App |

子 App 与 Launcher 不共享身份。Runtime 打开子 App 时，按目标 `appId + version + session` 创建新的调用域；子 App 只拿自己的权限。子页关闭或返回桌面后，旧输入桥和会话失效，但已发出的硬件请求不会因此被取消。

## 4. 业务 HTTP 与 allowlist

业务需要联网时，先看 `app.json` 的 `network`：

```json
{"mode": "allowlist", "origins": ["http://<approved-host>:<port>"]}
```

- Runtime 只允许清单中的来源；服务器还必须允许页面实际 Origin 的 CORS。
- `network.mode: "deny"` 时不要用 `fetch`/XHR 绕过；设备数据和状态应走 SDK。
- 参考 `web-xiangqi-coach` 的 allowlist 是样机讲解后端，不是通用地址；不要复制 IP、端口或后端路径。
- 网络失败、CORS 拒绝和超时要分别记录；在线讲解失败不能回退成另一个插件。

## 5. 失败与处理

| 现象 | 先查 | 不要做 | 下一步 |
| --- | --- | --- | --- |
| 设置写入超时 | 请求是否已发出、最后回执、当前值 | 连续重发或并发写 | 保留结果未知，按获准入口重新读状态 |
| 音量/亮度读回不一致 | `options.min/max`、返回值、设备策略 | 用页面显示值冒充实际值 | 以读回值为准，物理效果现场确认 |
| Wi-Fi 连接返回 accepted 但未联网 | `getNetworkInfo`、security、密码长度 | 把 accepted 当成已连接 | 重新扫描/查询；失败保留错误阶段 |
| UI 模式切换后页面消失 | `target`、`accepted`、当前会话 | 继续在当前页发请求 | 按结果未知处理，由授权入口重新查状态 |
| 返回桌面被拒绝 | `showLauncher()` 返回、Launcher 会话 | 直接销毁页面伪造成功 | 保留页面并反馈当前状态 |
| 子 App 看不到卡片 | `desktop-catalog.json`、Profile、安装版本 | 只重装 App 或改权限 | 核对目录层级和应用登记，再重启 Runtime |

## 6. 源码与测试入口

| 目的 | 参考 |
| --- | --- |
| 系统信息、Wi-Fi、音量/亮度、UI 模式 | `web-apps/web-system-setting/app.js` |
| 目录、预览和应用打开 | `web-apps/web-launch/launcher-api.js`、`web-apps/web-launch/app.js` |
| Wi-Fi 与 handoff 回归 | `web-apps/web-system-setting/tests/wifi-ui.test.js`、`handoff.test.js` |
| Launcher 生命周期与语音 | `web-apps/web-launch/tests/lifecycle.test.js`、`assistant-client.test.js` |

## 7. 不应照搬

- 样机的 Wi-Fi SSID、密码长度、认证方式、音量/亮度范围、UI 模式目标、allowlist 地址和桌面排序。
- Launcher 的 `product`/`develop`/`hidden` 分类和 `desktop-catalog.json` 是产品策略，不是所有工作区的默认。
- “返回桌面”“切换 UI 模式”“写入亮度”在回执后仍可能是结果未知；不要把页面消失或 `accepted` 当成成功证据。
