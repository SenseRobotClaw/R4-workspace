---
name: publish-app
description: 签名发布到私有目录和验证文件模拟安装
---

# 签名发布到私有目录和验证文件模拟安装

用 `./r4 test <app>` 检查组包和回归。按[签名目录](../../../kit/docs/reference/app-catalog.md)运行 `./r4 publish <app> --catalog <目录> --key <密钥>`。仅使用任务批准的本地目录和已有密钥。

用可信签名者执行 `./r4 install <id>@<版本> --dev` 及相应参数，核对摘要与 `file-simulation` 回执。正式安装和启动走现有设备交付流程。
