# 测试与验收

每次发布按 [R4 发布验收清单](release-checklist.md) 核对工作区、App、PC 仿真和机器人交付。

先用 App 的 Node 测试验证业务规则和错误分支，再从实际页面入口检查加载、焦点和关键交互。用 `./r4 check <app>` 验证运行文件和清单。按[验收矩阵](../reference/development-guide.md#验收矩阵)记录浏览器、MuJoCo、获准外部 Remote 或 Device Local 的结果。

MuJoCo 只验证仿真已实现的运动和棋盘能力。实体键、当前设备权限、真实视觉和实物结果需要设备证据。发布或升级时运行 `./r4 verify-docs <app>` 核对本地测试、版本和包，适用范围见 [App 验证](../reference/app-validation.md)。

`./r4 test <app>` 在临时目录按交付清单组装 App，检查入口脚本并执行 `tests/` 下的 Node 测试。至少需要一项测试。JSON 中的 `mode: "host"` 和 `deviceVerified: false` 表示本地验证范围。

## SDK Mock

`./r4 mock <app>` 提供回环预览、同源 SDK 和进程内测试数据。能力响应为 `runtimeMode: "mock"`。服务按 App 权限处理相机状态、TTS、音频状态、带修订的记录读写、设备版本、棋种和显示信息。关闭服务会清除记录。

用 `--fail METHOD:CODE` 固定注入 `PERMISSION_DENIED`、`BUSY`、`TIMEOUT` 或 `UNAVAILABLE`。未实现的方法返回 `NOT_SUPPORTED`。TTS 完成是回执测试数据，设备听感、帧内容和实体动作仍需另外验收。
