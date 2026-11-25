# 相机单帧预览

点击「读取一帧」或按 OK，读取并解码一张 JPEG，确认相机会话关闭后再显示画面。改界面从 `index.html` 和 `style.css` 开始。调用链在 `preview.js`，设备连接和页面事件在 `app.js`。流程在开会话前调用 `camera.getStatus` 检查占用。旧教程中的 `--example camera-status` 会创建本示例。

## 创建自己的 App

在 R4 Workspace 根目录执行。把 `my-camera-preview` 换成新的 App ID。

```sh
./r4 app init apps/my-camera-preview --template js --example camera-single-frame --name "我的相机预览"
./r4 check apps/my-camera-preview
./r4 test apps/my-camera-preview
./r4 preview apps/my-camera-preview --port 8000
```

访问 `http://127.0.0.1:8000/?fixture=frame`，点击按钮或按 Enter，确认页面显示带 PC 标记的测试图。访问 `http://127.0.0.1:8000/?fixture=unavailable`，确认显示「相机预览能力不可用」，且无预览图。修改后重启预览更新快照。在另一终端打包。

```sh
./r4 package apps/my-camera-preview output/my-camera-preview
```

## 公开接口和最小权限

| 用途 | 方法 | 权限 |
| --- | --- | --- |
| 读设备能力公告 | `device.getCapabilities` | `device.read` |
| 查占用、读一帧 | `camera.getStatus`、`camera.getPreviewFrame` | `camera.read` |
| 打开、开始预览、关闭 | `camera.open`、`camera.startPreview`、`camera.close` | `camera.control` |
| 接收设备 OK | SDK `onKey` | `input.keys` |

会话使用设备公告中的首个有效镜头和 JPEG 预览选项。不请求拍照、网络或托管双目权限。契约基线为 Workspace 公开契约 1.3.0，参考 `web-apps@7e6d854f` 的 `web-camera/app.js`。开发无需获取该内部仓库。完整设备要求见套件的相机能力卡（`kit/docs/sdk/guides/camera.md`）。

## 失败与验收

- 缺能力或相机已占用时停止，不接管现有会话。超时、帧无效或后台切换时丢弃本次帧，尝试关闭本应用已取得的会话。
- 打开或关闭结果未知时阻止再次读取，提示退出应用后检查占用。
- 浏览器测试图只验证页面交互、解码和错误提示。Node 测试验证调用顺序和释放分支。MuJoCo 未用于此相机链路。
- 真机需验证真实镜头、实体 OK 和会话释放，包括连续两次独立读取及退出后的占用状态。真机验收从设备正常入口启动，不带 `fixture` 参数。
