---
name: create-camera-audio-app
description: 接入相机、播报及存储能力
---

# 接入相机、播报及存储能力

在计划里写明用户动作、资源所有者、完成证据与失败收尾。先读[能力索引](../../../kit/docs/sdk/README.md)，按实际功能选相机、语音或存储能力和最小权限。

使用 `./r4 app init <app> --template js --example camera-status`、`speech-sample` 或 `device-readouts` 起步。用 `./r4 mock <app>` 验证回执路径，用 `--fail METHOD:TIMEOUT` 验证未确认后停止重发。记录相机关闭、声音和私有数据的设备验收缺口。
