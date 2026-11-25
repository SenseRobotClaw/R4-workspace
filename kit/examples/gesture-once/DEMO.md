# 单次手势识别

参考 `web-apps@7e6d854f` 中 gesture-demo 的 `vision.recognizeGestures` 和同帧标注图。用一个可完成的流程展示核心能力。

## 创建并修改

从 Workspace 根目录执行：

```sh
./r4 app init apps/my-gesture-once --template js --example gesture-once
./r4 test apps/my-gesture-once
./r4 preview apps/my-gesture-once
```

在 `observe.js` 修改手势显示文字。保留按设备能力公告选择镜头和标注模式的检查。

## PC 验收

用预览地址运行默认场景，确认出现「剪刀」和标为 PC 测试数据的同帧图。加 `?fixture=empty` 检查无手势提示，加 `?fixture=mismatch` 检查身份不一致时清空图片和标签。

验证后另开终端运行 `./r4 package apps/my-gesture-once output/my-gesture-once`，用输出的 IPK 路径和 SHA-256 标记这份本地包。

## 设备边界

`device.read` 查询设备能力，`vision.observe` 识别并按 `observationId` 读取 `vision.getObservationPreview`，`input.keys` 接收实体 OK。浏览器数据来自测试桩。真实手势和标注图需 Device Local 验收。
