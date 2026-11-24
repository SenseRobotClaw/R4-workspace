# App 清单与包配置

`app.json` 描述设备运行入口。文件须为不超过 16 KiB 的 UTF-8 JSON，以下字段均必填。

| 字段 | 主机校验规则 |
| --- | --- |
| `schemaVersion` | 数字 `1` |
| `id` | 小写字母开头，后接小写字母、数字或连字符，最多 40 字符。须与 App 目录同名。 |
| `name` | 设备显示名，1 至 80 字符 |
| `version` | 三段数字版本，可附正整数包修订，如 `1.0.0-1` |
| `minRuntimeVersion` | 三段数字的 Runtime 最低版本，受本地校验器和平台锁约束 |
| `entry` | App 内的相对 HTML 路径 |
| `display` | 当前为 `{"orientation":"landscape","fullscreen":true}` |
| `permissions` | 无重复的权限名数组。见[权限参考](permissions.md)。 |
| `network` | `deny` 或 `allow` 只声明 `mode`。`allowlist` 另须声明非空、无重复的 HTTP(S) `origins`，来源不含路径、查询或片段。 |

`r4.config.json` 描述怎样组装静态运行目录。旧项目可使用 `app-package.json`。

| 字段 | 用法 |
| --- | --- |
| `schemaVersion`、`manifest` | 分别为 `1` 和 `app.json` |
| `include` | 逐个列出相对文件路径，必须含 `app.json`、`sdk.js` 和 `app-lifecycle.js` |
| `build` | 可选。对象包含非空字符串数组 `command` 和相对目录 `output`。先在 App 中构建，R4 检查并使用已有产物。 |
| `runtimeMinimum`、`serviceMinimum`、`plugins` | 可选。按平台锁声明最低包修订，插件用名称到最低版本的对象。 |
| `lifecycle`、`sdk` | 可选。若指定，使用 `explicit` 及套件支持的默认 SDK 配置。 |

检查失败时先处理第一条错误。字段和依赖校验以[清单校验器](../../tools/validate_app.py)和[组包实现](../../tools/r4-app.py)为准。
