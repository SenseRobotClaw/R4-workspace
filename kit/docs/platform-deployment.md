# 部署和平台兼容检查

工作区自带 `packages/releases/*.tar.gz` 的平台检查与安装见[本地离线发行部署](offline-platform-release.md)，使用 `./r4 platform --release <版本>`，独立于下述默认空兼容清单。

先按场景选择入口，不需要先阅读适配器实现：

| 你的情况 | 路径 | 工作区命令/说明 |
| --- | --- | --- |
| 观察或提示音 App，需要现场专项验收 | 快速真机验证 | `./r4 deploy --verify --serial SERIAL --app APP.ipk --sha256 SHA256` |
| 运动 App，已有获批平台适配器和兼容清单 | 受控部署 | `./r4 deploy --adapter ADAPTER --target TARGET --app APP.ipk --sha256 SHA256 --apply` |
| 运动 App，只有 USB ADB 开发机 | **当前无正式一键入口** | 按[开发机运行运动 App](run-motion-app.md)执行受控手工步骤；不要调用 verify_device.py 的内部函数 |
| 安装后要在桌面保留、重启后还能打开 | Launcher 持久交付 | 见[登记、兼容包与重启验收](launcher-delivery.md)；当前无通用一键登记命令 |
| 没有设备，只做开发或文档核对 | 本地检查/预览 | `./r4 check APP`、`./r4 preview APP`、`./r4 verify-docs APP` |
| profiles 为空，或没有批准的签名发行配置 | 尚未配置正式平台部署 | 不猜适配器和版本，不把空清单当下载问题；开发机调试与正式发行分开处理 |

套件目前的 platform-compat.json 中 profiles 为空，因此通用 deploy 不能自动推导一个可用正式目标。快速真机验收 `--verify` 不接受运动权限，不能通过改白名单或导入其内部函数将它变成运动运行入口。

从 `R4-Workspace` 根目录运行 `./r4 deploy`。提供指定设备、平台团队批准的设备适配器、App IPK 和已确认的 SHA-256。可以先不带 `--apply` 看计划。正常部署已有授权时，兼容设备可直接用 `--apply`。返回 `update-required` 时，确认计划后加 `--approve-update <approval>`；已变化的计划需要重新确认。现场签名包可以通过 `--bundle <本地 ZIP>` 提供。

```sh
./r4 deploy \
  --adapter <平台团队提供的适配器> --target <设备标识> \
  --app <App IPK> --sha256 <App SHA-256> --apply
```

每次部署只读预检设备身份、运行状态和版本代次。完整组件版本检查复用 24 小时内的本地结果。设备身份、启动代次、平台代次改变时自动刷新；缺少可靠代次时直接检查版本。主动检查可加 `--refresh`。发行版本固定在套件的兼容清单中，部署时无需查询 GitHub 的最新版本。仅当设备不兼容、存在已批准升级路径且用户确认后获取 ZIP。兼容缓存和设备包存放在 `.r4/`，用户 App 的仓库由用户维护。

## 平台维护者专用配置

`platform-compat.json` 使用 `schemaVersion: 1`，`sdkContractVersion` 对应套件的 SDK 契约。每个 `profiles` 条目声明 `model`、`architecture` 和 `compatible`，其中的每个发行有 `id` 与精确的 `packages` 版本映射。可选的 `update` 指定兼容发行的 `id` 和 `packages`、允许升级的原版本组合 `upgradeFrom`、HTTPS `url`、ZIP `sha256` 和签名信任配置 `signature`。签名配置包含 `signer` 和兼容清单旁的 OpenSSH `allowedSigners` 文件。未批准公开发行时保持 `profiles` 为空。

发行 ZIP 的根目录包含 `manifest.json`、`manifest.json.sig` 和白名单 IPK。签名使用 OpenSSH 命名空间 `r4-platform-release`。签名清单用 `schemaVersion`、`release`、`sdkContractVersion`、`model`、`architecture` 绑定发行。其 `packages` 逐项列出 `name`、`version`、`file` 和 `sha256`。工具验证 ZIP 摘要、签名、完整组件集合和每个 IPK 的摘要，再把验证后的目录交给适配器。

## 平台维护者专用适配器契约

设备适配器由平台团队交付。当前仓库包含供本地验收使用的文件模拟适配器。正式适配器需要对接获准的设备查询、平台同步和 App 安装入口。

| 操作 | 适配器责任 |
| --- | --- |
| `preflight --target <id>` | 轻量只读查询并返回 JSON。字段为 `deviceId`、`model`、`architecture`、`state`、`busy`、`outcomeUnknown`、`otherController`。可返回可靠的 `bootId` 和 `platformGeneration`。外部安装改变平台组件时必须改变平台代次。 |
| `inspect --target <id>` | 返回相同设备字段及完整的平台 `packages` 版本映射。 |
| `sync --target <id> --manifest <file> --packages-dir <dir> --expected <JSON>` | 写入前复核预期身份、版本和设备守卫；以 Service、Plugins、Runtime 顺序执行受控同步并校验包版本、服务和插件状态。 |
| `deploy-app --target <id> --app-ipk <file> --sha256 <hash> --expected <JSON>` | 写入前复核预期身份、版本和设备守卫，以及 App 所需的权限、能力和依赖。走受控安装并按产品策略登记 Launcher；适配器须有实际登记实现和可核对回执，不能将本表要求视为已实现。 |

写入操作成功返回退出码 0，失败返回非零。更新失败或更新后版本复核失败时，工作区暂停后续 App 安装。

本地验证从套件源码目录运行 `python -m unittest discover -s tests -p 'test_deploy_platform.py' -v`，需要 Python、Git 和 `ssh-keygen`。测试用临时签名密钥、设备状态文件和测试发行 ZIP。

失败后可用 [部署日志](logs.md) 复查阶段并按会话导出设备诊断。

## 一次性快速真机验证

指定 USB 设备和已校验的 IPK。从工作区运行：

```sh
./r4 deploy --verify --serial <ADB序列号> \
  --app <App-IPK> --sha256 <IPK-SHA-256>
```

入口适合观察、检查目标格、播放提示音和报告结果的专项试点。IPK 声明的全部权限必须在以下范围内：`device.read`、`display.read`、`input.keys`、`vision.observe`、`audio.play`。工具使用独立 Device Local 会话。Launcher 正在运行时，先确认它位于桌面且无在途业务，再正常停止。设备报告可安装后上传并预检依赖。同版本仅在已安装文件摘要一致时复用，摘要不一致时停止。

使用此入口前，确认目标版本会在任务结束时通过控制台发送一条 `R4_TASK_RESULT {"state":"blocked","code":"GRID_TRANSFER_UNAVAILABLE","timingsMs":{"total":7000}}`。工具只读取本次 App 版本和新 Runtime 会话的结果，收到后立即报告。运行状态空闲后停止验收会话，恢复原先的 Launcher 或停止状态。未知结果、超时或控制端改变时保留现场。默认等待结果最多 25 秒，按需使用 `--timeout` 调整。

提示音是否可听由现场人员确认。App 的结果记录和 `audio.play` 的提交回执都不能证明扬声器实际出声。需要现场确认时，应在 App 发出任务结果前完成试听，以免验收会话提前收尾。

每阶段耗时写到 `.r4/logs/`。分别输出到任务结果和到恢复完成的时间。诊断导出到 `output/diagnostics/`。此流程使用现有设备组件。需要更新平台、Launcher 登记或验证实际机械臂取放时，按对应交付流程执行。

桌面持久交付的包边界、源码范围、版本规则和完成标准见 [Launcher 持久交付](launcher-delivery.md)。`--verify` 不承担这项交付。

## 仅检查或更新机器人平台

从工作区运行 `./r4 platform --target <设备> --adapter <获准适配器>`，查看当前组件和兼容计划。只申请更新平台时，使用同一入口加 `--apply --approve-update <计划标识>`。工作区验证签名、摘要和组件组合后才同步；此入口不安装 App，计划标识不能用于 App 部署。已兼容的设备无需下载包。

正式使用需要平台方交付兼容清单、发行获取方式、签名信任配置和设备适配器。当前默认清单没有获准发行。仅有本工作区时可用本地测试夹具验证流程。

## 登记并保留到 Launcher

使用获准登记适配器时，给 `./r4 deploy` 增加 `--keep-in-launcher`。部署前调用 `launcher-support --target <设备>`，要求适配器返回匹配目标的 `deviceId` 和 `persistentRegistration: true`。缺少该能力时停止安装。

适配器在 `deploy-app` 收到 `--keep-in-launcher` 时执行获准的持久登记。随后工作区通过只读 `launcher-status --target <设备> --sha256 <App 摘要>` 回查。只有回执的 `appSha256` 一致，且 `registered`、`visible`、`persistent` 都为真，才报告登记通过。之后按 [Launcher 持久交付](launcher-delivery.md) 实际打开、返回及重启复验。
