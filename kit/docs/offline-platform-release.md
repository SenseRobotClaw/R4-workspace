# 本地 tar.gz 平台发行部署

平台发行以单个压缩包存放在 `packages/releases/web-platform-<version>.tar.gz`，`index.json` 记录版本、包名、归档 SHA-256、签名身份、SDK 契约和原发行坐标。原始 IPK 仅存在于归档内，安装时解压到 `.r4/platform/.verify-*/`，结束后清理该临时目录；原压缩包保留。

## 检查与安装

从工作区根目录运行。`--target` 是明确的 ADB 序列号，Agent 可先通过 `adb devices -l` 发现设备。

```sh
./r4 platform --release 2026.12.9.1 \
  --adapter kit/tools/adb-platform-adapter.py --target <ADB序列号>
```

默认只读检查。先校验本地包，再核对设备和升级路径，输出 `ready` 或 `update-required`。用户确认本次平台更新和安全停机后，使用计划中的 `approval`：

```sh
./r4 platform --release 2026.12.9.1 \
  --adapter kit/tools/adb-platform-adapter.py --target <ADB序列号> \
  --apply --approve-update <approval>
```

安装前重新核对设备身份、启动代次、完整组件版本和归档摘要；变化则计划失效。适配器上传白名单包并验证设备侧摘要，先执行 `opkg --noaction install`，再次检查设备状态，再停止 Runtime 和 Service，拒绝降级及需要移除已有平台包的组合，执行一次安装。失败后停止后续操作，不自动重试或回滚；需要根据实际组件状态制定恢复计划。成功后检查组件版本、当前 Service 插件加载证据和 Runtime 状态。OpenWrt 包脚本可能自动启动服务，工具会在安装后受控停服并重新启动，确保插件来自同一次新启动；正常停服最多等待 35 秒，启动资源就绪最多等待 60 秒，不强杀退出中的 Runtime。安装日志在 `.r4/logs/`，适配器错误输出在 `.r4/diagnostics/`，失败时设备上传包保留用于诊断。

仅同步 `sdk-service`、`sdk-plugin-*`、`web-runtime`。全量 `web-app-*` 虽随发行归档保留，但不在平台安装集合中；App 更新和 Launcher 登记仍走独立交付入口。这里的 ADB 适配器不实现 App 部署或 Launcher 登记。

ADB 适配器要求设备具有 `/tmp/sysinfo/model`、明确的 opkg 目标架构、标准服务脚本、Runtime 状态查询、`logger` 和 `logread`。型号必须匹配签名发行，状态必须明确空闲、结果已知且无其他控制端；不猜型号，不在设备上安装缺失的基础依赖。适配器不提供可靠平台代次，因此每次重新查询组件，不复用每日版本缓存。未完成真机验收前，主机测试不构成设备认证。

## 归档格式与信任

归档只有一个根目录 `web-platform-<version>/`：

```text
release.json
manifest.json
bundle-manifest.json
bundle-manifest.json.sig
platform-compat.json
capability-catalog.json
contract-validation.json
contracts/<契约版本>/...
app-contract/...
packages/*.ipk
```

`manifest.json` 和发行目录文件保留原始字节。`release.json` 记录原签名发行 Tag、commit、manifest SHA-256。交付清单 `bundle-manifest.json` 绑定这些来源、目标设备、SDK 契约、平台安装集合和所有归档文件的大小、摘要；签名文件使用 OpenSSH `r4-platform-release` 命名空间。离线消费以交付签名作为信任入口，原 Git Tag 的受信验签由导出器执行。

受信公钥由工作区维护在 `kit/signing/allowed_signers`，不从归档导入。维护者可通过 `--trust <外部allowed_signers>` 指定已审核信任配置；不要使用归档提供的公钥建立信任。路径穿越、符号链接、硬链接、特殊文件、稀疏文件、重复条目和未签名文件均拒绝。默认限制 20,000 个条目、单文件 512 MiB、总解压体积 2 GiB；元数据限制 8 MiB。归档内容不会作为命令或 Python 测试执行。

`platform-compat.json` 也在签名文件集合内，声明精确目标组件和允许的 `upgradeFrom` 版本组合。归档不自包含自身 SHA-256，消费时从工作区索引补入。显式 `--release` 选择该版本，不浮动跟随 channel，也不回退到网络。原有 `--bundle <ZIP>` 与外部兼容配置仍可用于旧流程；不能与 `--release` 混用。

## 随附发行

当前推荐 `2026.12.9.1`，绑定 SDK 契约 `1.17.0`，与当前工作区匹配；来源为签名 Tag `v2026.12.9.1`（`cb44642fed2ad9bc5b05c857b58c1183b40be715`）。包含 Runtime `0.3.0-r173`、Service `0.3.0-r110`，并完整保留原发行的 App IPK、SDK 和冻结契约。

新增归档大小为 153,505,775 字节（约 146.4 MiB），以普通 Git 二进制文件存储，首次提交增加约同等大小的归档数据；该文件在 `.gitattributes` 中明确关闭 LFS 过滤。SHA-256：`b3e61972a62ab951d216d3626cca740a013568ce9f95d14d464102f0d8d024ae`。精确来源和摘要见 `packages/releases/index.json`。

本次导出没有声明旧组件组合的 `upgradeFrom` 路径：可验证归档、检查已安装同版的设备；其他来源会返回“无已批准的更新路径”。本地导出与回归不构成真机升级认证。维护者应在首次导出前用 `--upgrade-from` 明确已审核的来源；已交付的同版本归档不可覆盖。需要单次维护时遵循本文的明确授权流程。

旧版 `2026.11.18` 归档和索引继续保留供历史工作区使用，其 SDK 契约为 `1.3.0`，与当前 `1.17.0` 工作区不匹配。

## 维护者导出

在 web-packages 使用 `tools/export_workspace_release.py`，说明见该仓库的 `docs/workspace-export.md`。`2026.12.9.1` 压缩包以普通 Git 文件存储，直接随仓库获取；旧版归档仍沿用原有 LFS 指针。需要旧版归档时，需在支持 LFS 的来源安装 Git LFS 并运行 `git lfs pull`。归档工具从所选签名 Tag 读取普通文件；对于 LFS 指针，则从本地缓存校验并嵌入完整压缩包；本地未提交文件不会进入工作区发布物。离线 ZIP 接收者无需 Git LFS，详见工作区 bootstrap/README.md。

回归：`python -m unittest discover -s kit/tests -p 'test_*platform*.py' -v`。包括真实临时签名 Tag/IPK 导出、离线计划/应用、旧 ZIP 兼容、拒绝篡改、越界归档和适配器失败边界；测试不连接真实设备。源码开发检出可运行全部测试，纯工作区分发中需要相邻 web-packages 的导出测试会跳过。

## 明确授权的单次维护与降级

用户已知晓具体版本变化并明确授权停服及降级时，可在本地平台命令增加 `--maintenance --allow-downgrade`。仅 `--maintenance` 允许为未列入归档 upgradeFrom 的来源生成维护计划；降级还需要 `--allow-downgrade`。两者仅支持 `./r4 platform --release`，不适用于 App 部署或旧 ZIP。计划绑定实际设备、当前组件、目标摘要和维护标志，仍须匹配 `--approve-update` 才会写入。此模式不修改签名归档，不表示来源已通过发行兼容认证。

适配器在授权降级时对预检及单次安装传 `opkg --force-downgrade`，不使用 `--force-depends`，仍保留签名、架构、型号、依赖、设备空闲及结果已知检查。默认流程继续禁止未知升级来源与降级。已识别的 `Rockchip RV1126B-P SenseRobot Board` 对应发行产品型号 `SenseRobot`；其他未知板卡不会自动归入该产品。平台降级后的业务 App 兼容性需单独验收，平台组件复核成功不代表已有新版 App 都受旧 Runtime 支持。

2026-11-25 已在一台 R4（RV1126B-P）完成用户明确授权的 2026.11.18 降级安装：19 个平台组件版本一致，17 个插件新启动加载检查通过，7 个关键二进制/库摘要与签名归档一致，桌面运行且语音唤醒状态为 listening，App 包版本保持不变。维护过程中发现并修正了板卡产品型号识别、异步停服等待、opkg 脚本自动启动后的服务重启及启动资源就绪等待。此记录仅证明该次平台安装与启动复核，不替代各 App、相机、音频及机械臂的业务验收，不将该设备原版本组合补写为发行认证的 upgradeFrom。
