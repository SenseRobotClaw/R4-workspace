# R4 Workspace 文档

开发、排查和设备交付见 [R4 开发文档](../kit/docs/README.md)。

初次参加试点的客户可从 [R4 Workspace 快速上手](quickstart.md)开始。

第一次设计界面时，先读[机器人 WebUI 设计指南](../kit/docs/guides/ui.md)，核对默认 2:1 布局、底部提示、实体键和焦点验收。当前示例截图与实际验收范围见[示例画廊](../kit/docs/gallery.md)，本轮变化见[发布说明](release-notes.md)。

工作区更新见[发布说明](../bootstrap/README.md)。客户试点见[天使客户快速开始](quickstart.md)。现场交付与验收见[设备交付入口](../kit/docs/delivery/README.md)。

设计与改进路线图：[Reachy Mini 对标设计](design/reachy-mini-alignment.md)。

参考 Demo 分类与首批任务：[reference-demo-plan.md](../kit/docs/reference-demo-plan.md)。

## 文档站与贡献

用 `uv run --with-requirements docs/requirements.txt mkdocs build --site-dir /tmp/r4-docs-site` 构建站点。把路径换成你的站点输出目录。文档站同时提供引用源码的纯文本版本。

见[贡献与问题反馈](../CONTRIBUTING.md)、[发布说明](release-notes.md)和[示例画廊](../kit/docs/gallery.md)。
