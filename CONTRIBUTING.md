# 为 R4 Workspace 贡献改动

简体中文 · [English](CONTRIBUTING.en.md)

从工作区根目录阅读 [AGENTS.md](AGENTS.md)，再进入[开发文档](kit/docs/README.md)。应用有独立的 Git 仓库。工作区改动应使用套件示例或临时 App 验证。

1. 在 issue 写清目标、首条失败、复现命令及运行模式。日志只保留相关且脱敏的片段。
2. 开发 SDK 能力时更新能力卡、示例和对应测试。平台生成文件随正式快照更新。
3. 运行工作区和 bootstrap 测试，命令见[开发文档的验证入口](kit/docs/guides/testing.md)。如修改页面，在浏览器操作一次，并记录成功和失败分支。
4. 提交 PR 时按模板说明范围、版本、验证环境和证据。涉及设备、平台或物理动作时，设备操作按已有授权执行。

仅修正文档时，可运行 `python3 -m unittest kit.tests.test_docs_links` 和 `git diff --check`。使用 MkDocs 构建站点的命令见[文档入口](docs/README.md)。

可用 `uvx pre-commit install` 安装本地提交钩子。CI 检查 Python lint、类型生成器类型、JavaScript lint、TS 模板构建和文档站。钩子和 CI 使用独立的开发工具环境。
