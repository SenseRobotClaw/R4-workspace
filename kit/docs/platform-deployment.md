# 部署和平台兼容检查

从 `R4-Workspace` 根目录运行 `kit/tools/deploy-app.py`。提供指定设备、平台团队批准的设备适配器、App IPK 和已确认的 SHA-256。可以先不带 `--apply` 看计划。正常部署已有授权时，兼容设备可直接用 `--apply`。返回 `update-required` 时，确认计划后加 `--approve-update <approval>`；已变化的计划需要重新确认。现场签名包可以通过 `--bundle <本地 ZIP>` 提供。

```sh
uv run --project kit --locked python kit/tools/deploy-app.py \
  --workspace . --adapter <平台团队提供的适配器> --target <设备标识> \
  --app <App IPK> --sha256 <App SHA-256> --apply
```

每次部署只读预检设备身份、运行状态和版本代次。完整组件版本检查复用 24 小时内的本地结果。设备身份、启动代次、平台代次改变时自动刷新；缺少可靠代次时直接检查版本。主动检查可加 `--refresh`。发行版本固定在套件的兼容清单中，部署时无需查询 GitHub 的最新版本。仅当设备不兼容、存在已批准升级路径且用户确认后获取 ZIP。兼容缓存和设备包存放在 `.r4/`，用户 App 的仓库由用户维护。

## 维护者配置

`platform-compat.json` 使用 `schemaVersion: 1`，`sdkContractVersion` 对应套件的 SDK 契约。每个 `profiles` 条目声明 `model`、`architecture` 和 `compatible`，其中的每个发行有 `id` 与精确的 `packages` 版本映射。可选的 `update` 指定兼容发行的 `id` 和 `packages`、允许升级的原版本组合 `upgradeFrom`、HTTPS `url`、ZIP `sha256` 和签名信任配置 `signature`。签名配置包含 `signer` 和兼容清单旁的 OpenSSH `allowedSigners` 文件。未批准公开发行时保持 `profiles` 为空。

发行 ZIP 的根目录包含 `manifest.json`、`manifest.json.sig` 和白名单 IPK。签名使用 OpenSSH 命名空间 `r4-platform-release`。签名清单用 `schemaVersion`、`release`、`sdkContractVersion`、`model`、`architecture` 绑定发行。其 `packages` 逐项列出 `name`、`version`、`file` 和 `sha256`。工具验证 ZIP 摘要、签名、完整组件集合和每个 IPK 的摘要，再把验证后的目录交给适配器。

## 设备适配器契约

设备适配器由平台团队交付。当前仓库包含供本地验收使用的文件模拟适配器。正式适配器需要对接获准的设备查询、平台同步和 App 安装入口。

| 操作 | 适配器责任 |
| --- | --- |
| `preflight --target <id>` | 轻量只读查询并返回 JSON。字段为 `deviceId`、`model`、`architecture`、`state`、`busy`、`outcomeUnknown`、`otherController`。可返回可靠的 `bootId` 和 `platformGeneration`。外部安装改变平台组件时必须改变平台代次。 |
| `inspect --target <id>` | 返回相同设备字段及完整的平台 `packages` 版本映射。 |
| `sync --target <id> --manifest <file> --packages-dir <dir> --expected <JSON>` | 写入前复核预期身份、版本和设备守卫；以 Service、Plugins、Runtime 顺序执行受控同步并校验包版本、服务和插件状态。 |
| `deploy-app --target <id> --app-ipk <file> --sha256 <hash> --expected <JSON>` | 写入前复核预期身份、版本和设备守卫，以及 App 所需的权限、能力和依赖。走受控安装并按产品策略登记 Launcher。 |

写入操作成功返回退出码 0，失败返回非零。更新失败或更新后版本复核失败时，工作区暂停后续 App 安装。

本地验证从套件源码目录运行 `python -m unittest discover -s tests -p 'test_deploy_platform.py' -v`，需要 Python、Git 和 `ssh-keygen`。测试用临时签名密钥、设备状态文件和测试发行 ZIP。
