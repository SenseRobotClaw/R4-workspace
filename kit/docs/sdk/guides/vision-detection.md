# 视觉能力卡｜手势和目标检测

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收真实检测和同帧证据。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。**主参考**：`web-apps@7e6d854f` 的 `gesture-demo/app.js`（手势）、`vision-detector/app.js`（目标检测）。

**适用**：识别手部关键点/手势，或统计完整投正图中的目标类别。**不适用**：字母/字块分区观察用[字母观察](tile-game-observation.md)；棋类棋盘用[视觉与搬运](../vision-and-motion.md)；需要相机原始会话时用[相机](camera.md)。

**完成判据**：候选、摘要和标注图使用同一 `observationId`；候选数、页数、类别计数一致；标注图解码尺寸与识别帧一致。现场准确性要用已知实物校验，PC 端测试桩可验证处理逻辑。

## 1. 能力与权限

| 用途 | 方法 | 权限 | 能力名 |
| --- | --- | --- | --- |
| 手势识别 | `vision.recognizeGestures` | `vision.observe` | `vision.recognizeGestures` |
| 目标检测 | `vision.detectObjects` | `vision.observe` | `vision.detectObjects` |
| 读取同帧分页 | `vision.getObservationPage` | `vision.observe` | `vision.observationPage` |
| 读取同帧标注图 | `vision.getObservationPreview` | `vision.observe` | `vision.observationPreview` |

调用前核对 `options`：镜头、坐标系、类别数、类别索引基数、分页大小、阈值范围、标注模式和关键点顺序都可能因插件版本而异。能力 `version` 不兼容时不要用旧结果解释新字段。

契约 `1.17.0` 的 `vision.recognizeGestures` 方法版本为 `1.7`，支持 `classifier`（`rps`、`17`、`chinese-number`）和 `imageSource`（`projected`、`raw`）。`board-left` 默认投正图，也可显式选择原图；`face-front` 仅支持原图。结果坐标系随输入分别为 `projected-pixel` 或 `camera-pixel`，不能沿用另一输入源的坐标解释。`includeVisualization` 与 `includeInputPreview` 不能同时为真。

分类标签识别另有 `vision.detectGestureLabels`，仅用于 `face-front`；它返回 `detections`，与关键点方法的 `hands` 结构分别处理。切换镜头前停止循环、等待当前推理与预览结束，调用 `vision.releaseGestureCamera({})` 并确认 `released: true`，再打开目标镜头。方法参数、响应 schema 和分页能力公告见[同版本生成参考](../generated/vision-observe.md)。

## 2. 手势链路

1. 调 `vision.recognizeGestures({camera, includeVisualization?})`；请求参数按公告选择。
2. 核对结果：`camera`、`coordinateFrame`、`width/height`、`capturedAtMs`、`inferenceMs`、`hands`。
3. 每只手核对 `valid`、`palmBox`、关键点 21 个、`gesture`、`extendedFingers`、`extendedCount`；无效手不能带规则分类。
4. 如果 `previewAvailable === true`，用同一 `observationId` 调 `vision.getObservationPreview({observationId, mode})`；标注图只解释这一帧。
5. 连续识别时，上一帧请求和图片解码都完成后再安排下一帧；失败不自动重试。参考实现的 700 ms 间隔是业务节奏，不是平台常量。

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
| 手势识别、关键点、同帧预览 | `web-apps/gesture-demo/app.js`、`gesture.js` |
| 68 类检测、分页、类别计数 | `web-apps/vision-detector/app.js`、`detector.js` |
| 手势回归 | `web-apps/gesture-demo/tests/gesture.test.js` |
| 检测分页/资源回归 | `web-apps/vision-detector/tests/app.test.js` |

## 7. 不应照搬

- 68 类、`pageSize=4`、`board-left`、`projected-pixel`、置信度 0.75/0.6、700 ms 连续识别间隔和标注图尺寸都是参考实现或样机配置。
- 参考 App 的 `no-detections` 只描述统计范围，不能据此判断某个区域没有实物。
- 手势/检测的准确性、遮挡、光线和目标外观必须现场验收；浏览器示例数据只能验证页面和状态机。
