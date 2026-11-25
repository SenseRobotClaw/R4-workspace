---
name: create-camera-audio-app
description: 接入相机、播报及存储能力
---

# 接入相机、播报及存储能力

在计划里写明用户动作、资源所有者、完成证据与失败收尾。先读[能力索引](../../../kit/docs/sdk/README.md)，按实际功能选相机、语音或存储能力和最小权限。

用 `./r4 app init <app> --template js --example <示例名>` 创建项目。相机选 [camera-single-frame](../../../kit/examples/camera-single-frame/DEMO.md)，用 `preview` 验证测试图和能力不可用。语音选 `speech-sample`，用 `./r4 mock <app>` 验证回执，用 `--fail METHOD:TIMEOUT` 检查结果未知时的处理。需要读写私有记录时，按[离线音频与存储指南](../../../kit/docs/sdk/guides/audio-storage.md)接入现有 App。记录相机关闭、真实出声和私有数据的设备验收缺口。
