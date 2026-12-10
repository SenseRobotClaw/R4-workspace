# 视觉能力卡｜人体姿态

使用 `vision.observePose` 读取前置相机画面中的人体关键点。对外接口仅提供 `rtmo-s`。从 [人体姿态示例](../../../examples/pose-demo/DEMO.md) 开始可查看同帧骨架和动作事件。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0，模型差异见下文）。**验证边界**：浏览器和 Node 测试覆盖骨架展示、数据处理与动作规则。真实识别、叠加效果和相机释放在 Device Local 验收。

## 检查设备能力

在 `app.json` 中声明 `device.read` 和 `vision.observe`。使用实体方向键和确认键的页面还需声明 `input.keys`。

连接后调用 `device.getCapabilities()`。核对下列能力均可用，且 `actions` 包含实际调用的方法。

| 能力 | 方法 | 需要核对的选项 |
| --- | --- | --- |
| `vision.observePose` | `vision.observePose` | `modelIds` 包含 `rtmo-s`，`cameras` 包含 `face-front`，坐标系为 `camera-pixel`，关键点布局为 `coco-17`。需要取图时，核对 `inputPreviewAvailable`、`previewMethod` 和 `inputPreviewMode`。 |
| `vision.observationPreview` | `vision.getObservationPreview` | 支持 `input-jpeg`。如传入 `maxDimension`，先核对该模式的允许范围。 |
| `vision.releaseGestureCamera` | `vision.releaseGestureCamera` | 与姿态能力公告的 `releaseMethod` 一致。 |

设备未公告 `rtmo-s` 时，显示“当前设备未提供人体姿态识别”，保持采集关闭。当前工作区的 1.17.0 生成快照仍将 Pose 请求和响应的 `modelId` 限定为旧模型。接入时使用与设备公告匹配的 SDK 和类型声明。生成快照由平台侧同步更新。见 [当前锁定快照](../generated/vision-observe.md#visionobservepose-请求返回-schema)。

## 串行观察与同帧预览

1. 用户启动采集后，调用 `sdk.invoke('vision.observePose', {camera: 'face-front', modelId: 'rtmo-s', includeInputPreview: true})`。只需要关键点时可省略预览选项。
2. 核对返回的相机、模型、坐标系、帧尺寸和 `mirrored`。同一 `captureSessionId` 内，帧 ID 必须递增。采集会话变更时重置上一次动作判定状态。
3. `people` 为空表示本帧无人。每个人有 17 个 COCO 关键点，每个点是 `[x, y, confidence]` 或 `null`。坐标使用原始帧像素，`null` 表示该点不可用。
4. 当 `previewAvailable` 为真时，用本次 `observationId` 请求 `vision.getObservationPreview({observationId, mode: 'input-jpeg'})`。核对资源格式、同源 URI、缩放尺寸和解码尺寸。使用实际绘制尺寸将关键点映射到同一画面。预览不可用或解码失败时，结束本轮图像更新。
5. 本轮识别和预览处理完成后，再安排下一轮。暂停、退到后台或离开时，按[相机生命周期](../../reference/lifecycle.md#连续手势与人体姿态)收尾。

## 在页面上解释结果

SDK 返回人体关键点。示例通过 [arm-actions.js](../../../examples/pose-demo/arm-actions.js) 和 [squat.js](../../../examples/pose-demo/squat.js) 确认动作，再发出页面 `pose-action` 事件。应用可根据目标交互选择有效人物、检查关键点置信度并确定动作的确认条件。遇到旧帧、丢点或人物选择不明确时，显示相应状态并等待下一帧。

运行 `./r4 test kit/examples/pose-demo` 检查动作规则与无效数据分支。用示例的合成骨架检查页面和布局。用 Device Local 检查现场骨架、动作确认、实体键和退出后相机释放。见 [示例验收记录](../../../examples/pose-demo/DEMO.md)。
