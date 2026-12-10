# 生成物来源

本目录的 SDK、类型和能力清单来自 `platform.lock.json` 锁定的公开平台契约，使用 Web Apps 的 SDK 生成器导出。`snapshot.json` 固定套件内容摘要并记录导出时的 Web Apps 提交。应用生命周期与静态清单校验器也取自该仓库。升级时以平台签名契约和兼容映射为正本，重新生成快照。

## TypeScript 开发类型

运行 `./r4 typegen` 从锁定能力目录生成 `types/methods.d.ts`，或用 `--check` 检查生成结果。TypeScript App 的创建和 `sync-sdk` 会复制同一类型映射。映射提供方法名、声明权限和设备目录中的选项形状。请求和响应沿用锁定 SDK 类型，只有通用 JSON 声明时仍须校验实际字段。

用 `./r4 typegen --package <新目录>` 组装离线的 `@r4/sdk` 声明包，随后在该目录执行 `npm pack`。TS 模板使用包内 `src/generated` 类型依赖，运行文件继续使用原有 SDK。

当前契约为 `1.17.0`，匹配随附平台发行 `2026.12.9.1`。SDK 与声明来自该发行锁定的 Web Apps 签名 Tag；能力目录包含 234 个方法。具体来源和摘要见 `snapshot.json`、`platform.lock.json` 与 API 参考的 `reference-snapshot.json`。
