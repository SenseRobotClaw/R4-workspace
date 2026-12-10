# 视觉能力卡｜手势和目标检测

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收真实检测和同帧证据。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。主参考为随套件交付的[连续手势 Demo](../../../examples/gesture-demo/DEMO.md)和[目标检测 Demo](../../../examples/detect-objects/DEMO.md)。人体关键点和身体动作见[人体姿态](pose.md)。

**适用**：识别手部关键点/手势，或统计完整投正图中的目标类别。**不适用**：字母/字块分区观察用[字母观察](tile-game-observation.md)；棋类棋盘用[视觉与搬运](../vision-and-motion.md)；需要相机原始会话时用[相机](camera.md)。

**完成判据**：候选、摘要和标注图使用同一 `observationId`；候选数、页数、类别计数一致；标注图解码尺寸与识别帧一致。现场准确性要用已知实物校验，PC 端测试桩可验证处理逻辑。

## 1. 能力与权限

| 用途 | 方法 | 权限 | 能力名 |
| --- | --- | --- | --- |
| 手势识别 | `vision.recognizeGestures` | `vision.observe` | `vision.recognizeGestures` |
| 目标检测 | `vision.detectObjects` | `vision.observe` | `vision.detectObjects` |
| 读取同帧分页 | `vision.getObservationPage` | `vision.observe` | `vision.observationPage` |
| 读取同帧标注图 | `vision.getObservationPreview` | `vision.observe` | `vision.observationPreview` |
| 释放手势相机 | `vision.releaseGestureCamera` | `vision.observe` | `vision.releaseGestureCamera` |

调用前核对 `options`：镜头、坐标系、类别数、类别索引基数、分页大小、阈值范围、标注模式和关键点顺序都可能因插件版本而异。能力 `version` 不兼容时不要用旧结果解释新字段。

契约 `1.17.0` 的 `vision.recognizeGestures` 方法版本为 `1.7`。按设备公告提供 `rps`（猜拳）、`17`（17 类规则）和 `chinese-number`（中国数字）入口。手部模型置信度描述关键点检测结果。各手势类别的准确率需用已知手势现场验证。

| 相机 | `imageSource` | 返回坐标系 |
| --- | --- | --- |
| `board-left` | `projected`（默认投正图） | `projected-pixel` |
| `board-left` | `raw`（设备公告支持时可选） | `camera-pixel` |
| `face-front` | `raw` | `camera-pixel` |

仅需要前置相机的类别标签时，能力公告可提供 `vision.detectGestureLabels`，结果字段为 `detections`。手部关键点方案使用 `vision.recognizeGestures` 的 `hands`。方法参数和响应见[锁定参考](../generated/vision-observe.md)。

## 2. 手势链路

1. 按能力公告为 `vision.recognizeGestures` 选择相机、分类器和输入源。需要原输入图时使用 `includeInputPreview: true`。需要平台生成标注图时使用 `includeVisualization: true`。一轮只选择一种图。
2. 核对结果：`camera`、`coordinateFrame`、`width/height`、`capturedAtMs`、`inferenceMs`、`hands`。
3. 每只手核对 `valid`、`palmBox`、关键点 21 个、`gesture`、`extendedFingers`、`extendedCount`；无效手不能带规则分类。
4. 如果 `previewAvailable === true`，用同一 `observationId` 调 `vision.getObservationPreview`。原输入图使用 `input-jpeg`，平台标注图使用默认标注模式或设备公告的 `annotated`。在原图上自行绘制关键点时，按返回帧的坐标系和实际画布尺寸缩放。
5. 等识别、预览和图片处理完成后再安排下一帧。失败时停止循环。切换镜头、切换图像源、暂停或退出时，按[连续视觉的相机生命周期](../../reference/lifecycle.md#连续手势与人体姿态)收尾。

## 3. 目标检测链路

1. 调 `vision.detectObjects({camera, scoreThreshold, reviewThreshold?})`；阈值范围按 `options`。
2. 核对摘要：`observationId`、`camera`、`coordinateFrame`、`classCount`、`classIndexBase`、`width/height`、`candidateCount`、`pageSize`、`pageCount`、`classCounts`、`acceptedCount`、`lowConfidenceCount`、`previewAvailable`。
3. 用同一 `observationId` 按 `pageIndex` 从 0 读到 `pageCount - 1`；每页核对 `observationId`、`pageIndex`、`pageCount` 和 `candidates` 数量。
4. 每个候选核对 `detectionIndex`、`classId`、`className`、`confidence`、`lowConfidence`、`bbox`；`classCounts` 的总和必须等于 `candidateCount`，分页类别计数必须与摘要一致。
5. 只有 `candidateCount > 0` 时才继续；空结果要有结构化原因，不要用“没有目标”掩盖页读取失败。
6. 需要标注图时用同一 `observationId` 调 `vision.getObservationPreview`，核对 `resource.mimeType`、宽高和图片解码结果。

## 4. 身份、质量与生命周期

- `observationId` 是同一帧的唯一身份；摘要、分页、预览必须一致，不能把两帧的候选拼在一起。
- `pageSize`、`classCount`、`classIndexBase`、坐标系和相机名按能力公告；不要从参考 Demo 复制 68 类、4 条/页或 `board-left`。
- `recognitionTrusted`、`no-detections`、`lowConfidenceCount` 是质量/统计字段，不是物理事实；先看完整候选和同帧原图。
- 页面退到后台、切换任务或重新观察时递增代次；迟到的分页和图片解码结果要丢弃。
- `BUSY` 表示资源占用；只按只读契约决定是否重查一次，不并发重发。

## 5. 失败与处理

| 现象 | 先查 | 不要做 | 下一步 |
| --- | --- | --- | --- |
| 摘要缺字段/类别数不符 | 能力版本、`options`、`classCount` | 用默认类别数补齐 | 停止本轮，报告契约不兼容 |
| 分页身份或数量不一致 | `observationId`、页号、`candidateCount` | 合并部分分页 | 丢弃整轮，重新观察 |
| 类别计数与候选不一致 | `classCounts`、分页候选 | 只信摘要或只信分页 | 保留诊断，重新检测 |
| 标注图不可用/解码失败 | `previewAvailable`、`previewMethod`、资源宽高 | 用旧标注图解释新候选 | 分开记录结构和图像结果 |
| `BUSY` | 在途观察、资源占用 | 并发重发 | 只读重查一次或停止 |
| 退场后结果到达 | 当前代次、前台状态 | 更新页面 | 丢弃结果 |

## 6. 源码与测试入口

| 目的 | 参考 |
| --- | --- |
| 手势识别、关键点、同帧预览 | [app.js](../../../examples/gesture-demo/app.js)、[gesture.js](../../../examples/gesture-demo/gesture.js)、[view.js](../../../examples/gesture-demo/view.js) |
| 手势回归 | `./r4 test kit/examples/gesture-demo` |
| 目标检测与分页回归 | [目标检测 Demo](../../../examples/detect-objects/DEMO.md) · `./r4 test kit/examples/detect-objects` |

## 7. 不应照搬

- 类别数、分页大小、置信度阈值和预览尺寸按设备公告及应用需求选择。
- 参考 App 的 `no-detections` 只描述统计范围，不能据此判断某个区域没有实物。
- 手势/检测的准确性、遮挡、光线和目标外观必须现场验收；浏览器示例数据只能验证页面和状态机。
