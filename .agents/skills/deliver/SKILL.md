---
name: deliver
description: 检查、打包、私有目录签名发布和部署 R4 App；需要桌面长期保留时处理 Launcher 登记、兼容包交付和重启验收；平台同步按独立授权执行。
---

# 交付 R4 App

从工作区根目录执行：

```sh
./r4 check apps/my-board-app
./r4 package apps/my-board-app output
```

记录 App ID、版本、权限、IPK 文件名和 SHA-256。已出包的新内容使用新 App 版本。同名包已存在时更换输出位置，或用 `--force` 替换本地测试包。

执行 Git 操作前在 App 目录运行 `git rev-parse --show-toplevel` 和 `git status --short`，保留已有修改。按用户授权提交或推送。

需要设备时，按[部署入口](../../../kit/docs/platform-deployment.md)核对指定设备和批准的适配器。兼容设备直接按授权部署。工具返回 `update-required` 时，Agent 自行核对组件和兼容组合。需要新授权时，用“更新机器人运行组件，屏幕会短暂停止”等实物影响说明；用户确认后再传回 `approval` 执行签名平台同步及部署，不让用户选择底层版本。按[设备交付与验收](../../../kit/docs/delivery/site-acceptance.md)记录实际结果。

真机只读验收使用 `./r4 deploy --verify`，一次完成检查、安装、等待 App 结果和恢复桌面。启动前核对 App 版本会发送 `R4_TASK_RESULT`，流程收到后立即报告，结束时交付两段耗时和诊断路径。

用户已授权交付时，Agent 自行完成包摘要、设备发现、版本核对和实际结果采集，不要求用户查序列号、哈希或执行技术命令。按[部署处理卡](../../../kit/docs/knowledge/deployment.md)判断下一步；目标设备确实无法确定时用实物名称澄清，缺少现场连接时再请用户接通。

按[升级清单](../../../kit/docs/reference/app-validation.md)运行 `./r4 verify-docs <app>`：核对当前摘要、实际测试数、脚本 include 和包摘要；旧验收先归档，不改写成新版本通过。运动 App 只有 ADB 开发机时无正式一键入口，按[受控运行指南](../../../kit/docs/run-motion-app.md)执行；不能调用只读验收器内部函数或改权限白名单。

## 私有签名目录发布（按需）

先用 `./r4 test <app>` 检查组包和回归，再按[签名目录](../../../kit/docs/reference/app-catalog.md)运行 `./r4 publish <app> --catalog <目录> --key <密钥>`。仅使用任务批准的本地目录和已有密钥。

按可信签名者配置运行 `./r4 install <id>@<版本> --dev`，核对摘要与 `file-simulation` 回执。该回执只证明文件模拟安装。要求机器人部署验证时，必须继续使用真机入口实际安装、启动并采集结果，不能用文件模拟安装替代。

## 安装并保留到桌面

用户要求“部署后保留”“重启后还能打开”或正常桌面交付时，必须读[Launcher 持久交付](../../../kit/docs/launcher-delivery.md)。这包含核对已有登记、必要的应用层目录与 Launcher 包更新、从卡片打开及 Home/Back 返回、正常重启复验。仅安装 IPK 或独立启动成功不算完成。

工作区不带 Launcher 源码；按指南使用获准登记入口、兼容包或已授权源码仓。不要搜索相邻仓库、把 Launcher 复制进用户 App，或临时编辑设备目录。缺少材料由 Agent 整理给维护者，保留尚未完成项，不把技术配置交给普通用户。

普通 App 更新且登记不变时不重发 Launcher；目录改变才按其源码仓规则更新版本和测试。持久交付不自动扩大为原生平台升级或让运动 App 开机执行。只读 deploy --verify 仍是专项验证入口，不能替代持久登记与重启验收。

从 `packages/releases/` 部署平台发行时，先读 [deploy-platform-release](../deploy-platform-release/SKILL.md)。仅检查或更新机器人平台时使用 `./r4 platform`，直接接受用户的实物目标。用获准的适配器和签名发行配置生成计划，得到对应授权后再应用，不要求用户提供底层仓库。需要长期保留卡片时给获准适配器传 `--keep-in-launcher`，核对登记回执，再走实际重启验收。
