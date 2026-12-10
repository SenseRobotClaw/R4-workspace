# 相机能力卡｜预览、拍照与托管帧

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收画面、拍照和会话释放。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。**主参考**：`web-apps@7e6d854f` 的 `web-camera/app.js`；托管链路变体为 `placement-game/app.js`。

**适用**：需要取景、拍照、切换镜头，或按已公告 Profile 采集双目帧。**不适用**：普通视觉识别不需要直接操作相机；先按 `vision.observe*` 或 `visionControl.*` 选择能力。

**完成判据**：所选镜头的图像解码成功且尺寸有效；拍照核对本次照片资源；退出后确认本应用持有的会话已释放。预览帧到达不等于已开始持续采集，拍照回执不等于照片已保存。

## 从示例开始

用 `./r4 app init apps/my-camera-preview --template js --example camera-single-frame` 创建[相机单帧预览](../../../examples/camera-single-frame/DEMO.md)。示例在打开会话前查询相机状态，读到一帧并解码后确认关闭，再显示画面。旧参数 `--example camera-status` 也会创建这个示例。

运行 `./r4 preview apps/my-camera-preview`。在预览地址加 `?fixture=frame` 检查测试图，加 `?fixture=unavailable` 检查缺能力提示及无图状态。真实取帧、实体 OK 和会话释放在目标设备单独验收。

## 1. 能力与权限

| 用途 | 方法 | 权限 | 能力名 |
| --- | --- | --- | --- |
| 读当前状态 | `camera.getStatus` | `camera.read` | `camera.status` |
| 打开/关闭 JPEG 会话 | `camera.open` / `camera.close` | `camera.control` | `camera.open` / `camera.close` |
| 开始/停止预览 | `camera.startPreview` / `camera.stopPreview` | `camera.control` | `camera.previewStart` / `camera.previewStop` |
| 取预览帧 | `camera.getPreviewFrame` | `camera.read` | `camera.previewFrame` |
| 拍照、切换镜头 | `camera.takePhoto` / `camera.switchCamera` | `camera.photo` / `camera.control` | `camera.photo` / `camera.switch` |
| 打开/续期托管会话 | `camera.openSession` / `camera.renewSession` | `camera.control` | `camera.sessionOpen` / `camera.sessionRenew` |
| 采集/释放托管帧 | `camera.captureSession` / `camera.releaseFrame` | `camera.read` | `camera.sessionFrame` / `camera.frameRelease` |
| 关闭托管会话 | `camera.closeSession` | `camera.control` | `camera.sessionClose` |

调用前先核对 `available`、`actions` 和 `options`：镜头名、Profile、预览格式、等待时间、帧租约和是否支持同页重复都可能是设备差异。

## 2. JPEG 预览链路

1. 用 `camera.getStatus` 读 `sessionActive`、`activeCamera`、`state`；已有遗留会话时先决定是否接管。
2. 调 `camera.open({camera})`。返回的 `sessionId` 是本页面后续请求的身份；`state` 应为 `opened` 或 `previewing`。
3. 如果返回 `opened`，再调 `camera.startPreview({sessionId})`，核对 `state === "previewing"` 且 `previewing === true`。
4. 串行调用 `camera.getPreviewFrame({sessionId, waitMs})`，核对 `resource.uri`、`mimeType`、宽高；图片解码成功后才更新页面。
5. 切镜头时调 `camera.switchCamera({sessionId, camera})`，核对返回的 `camera`、`state` 和 `previewRestored`；不要同时保留两个预览循环。
6. 拍照时调 `camera.takePhoto({sessionId, quality, rotation})`，核对本次 `resource`；不要把上一张照片或预览帧当成新照片。
7. 关闭时调 `camera.close({sessionId})`，核对 `state === "closed"`；页面退到后台、返回 Launcher 或卸载时也要尝试关闭。

参考 `web-camera` 用约 2.5 fps 拉 JPEG，并在上一帧解码完成后才安排下一帧。**具体帧率、格式和 `waitMs` 以设备公告为准，不是平台常量。**

## 3. 托管双目链路

1. 只选择 `options.profiles` 中已公告的 Profile，例如 `board-stereo`；调 `camera.openSession({profile, idleTimeoutMs})`，保存返回的 `sessionId`。
2. 调 `camera.captureSession({sessionId})`，核对返回的 `leftFrameId`、`rightFrameId`；每帧都是短期租约。
3. 消费帧后逐个调用 `camera.releaseFrame({frameId})`，核对 `released === true`。不要等会话关闭才释放帧。
4. 会话临近过期时调 `camera.renewSession({sessionId, idleTimeoutMs})`；只有 `UNAVAILABLE` 等明确失效才重建，其他错误不要盲目重开。
5. 完成后调 `camera.closeSession({sessionId})`，核对 `closed === true`。关闭失败要保留待清理状态，不能直接开新会话掩盖占用。
6. 双目帧通常交给 `visionChess.boardClassify` / `boardLocate` 或 `visionControl.*`；先释放帧，再释放视觉引擎，顺序按所选契约。

## 4. 状态、身份与生命周期

- JPEG 会话与托管会话是两条不同链路，`sessionId` 不能互换；一个资源同一时刻只保留一个 owner。
- `camera.open` 可能因遗留视觉会话返回 `BUSY`。只有在当前能力公告允许、且确认是本应用可处理的占用时，才按参考实现用临时托管会话原子回收旧 owner；这不是无条件重试。
- 后台、`pagehide`、返回 Launcher 或连接失效时，先停止预览循环，再尽力关闭本应用会话；迟到的帧和解码结果要丢弃。
- `camera.getPreviewFrame` 的短超时是正常轮询结果，不应升级为会话失败；只有 `INVALID_ARGUMENT` 等明确会话错误才重建。
- 同页重复、镜头配置保留和释放失败按[资源生命周期](../../reference/lifecycle.md)与[Runtime 资源规则](../generated/runtime.md)核对。

## 5. 失败与处理

| 现象 | 先查 | 不要做 | 下一步 |
| --- | --- | --- | --- |
| 打开返回 `BUSY` | 是否有遗留视觉会话、其他控制端或本应用旧会话 | 连续重发 `camera.open` | 按公告选择托管会话回收，或提示占用并停止 |
| 预览超时 | 是否仍在 `previewing`、`sessionId` 是否有效、是否在后台 | 把每次短超时都当成会话失效 | 保持轮询或按明确错误重建 |
| 帧晚到/解码失败 | 请求代次、`sessionId`、图片宽高 | 用旧帧解释新状态 | 丢弃该帧，记录阶段，继续或停止 |
| 切镜头后预览丢失 | `switchCamera` 的 `previewRestored`、当前 `state` | 继续用旧镜头标签 | 按返回状态重启预览或提示 |
| 关闭失败 | 原会话是否仍被持有、是否有在途帧请求 | 直接开第二个会话 | 保留待清理状态，确认释放后再开 |
| 后台/退出 | 计时器、在途帧、`close` 回执 | 让预览在后台继续 | 停轮询并尽力释放；恢复后重新读状态 |

## 6. 源码与测试入口

| 目的 | 参考 |
| --- | --- |
| JPEG 状态机、后台关闭、遗留会话回收 | `web-apps/web-camera/app.js` |
| 托管双目、帧租约、续期与释放 | `web-apps/placement-game/app.js` |
| 相机性能回归 | `web-apps/web-camera/tests/performance.test.js` |
| 托管会话回归 | `web-apps/placement-game/tests/camera-session.test.js` |

## 7. 不应照搬

- 2.5 fps、400 ms 轮询、JPEG `mimeType`、`board-left`/`board-right` 镜头名和 `board-stereo` Profile 都是参考实现或样机配置。
- 预览帧的等待时间、帧租约时长、可打开会话数和是否允许同页重复由设备公告决定。
- `BUSY` 回收只适用于明确支持托管会话且当前 App 有权释放的场景；不要把它写成所有相机的通用恢复流程。
