# 连续手势识别

移植自 `web-apps/gesture-demo`（上游提交 `30322dde5185e59c211bdb1e9c75fc93f257a55c`，App 版本 `1.0.0-45`）。套件版沿用上游连续识别、双栏界面、分类器和测试，使用套件锁定的 SDK 与生命周期脚本。

进入设备页面后，能力检查通过即开始连续识别。用方向键移动焦点，按确认键切换分类器、镜头或停止；再次按相机按钮可恢复。棋盘相机可按设备能力在投正图与原图之间切换。前置相机使用原图。新图与识别结果按同一次观察更新，切换镜头或退出时先收尾再释放相机。Home 返回 Launcher。

设备能力决定猜拳、17 类规则和中国数字的可用性。预览显示同帧手部关键点。手部置信度属于手部模型结果。能否识别具体手势需在实际设备上验收。

SDK 请求和输入源选项见[手势能力卡](../../docs/sdk/guides/vision-detection.md)。套件包声明的视觉插件最低版本为 `0.3.0-r167`。以设备实际公告确认分类器、预览和释放能力。

## 在工作区运行

```sh
./r4 test kit/examples/gesture-demo
./r4 preview kit/examples/gesture-demo
./r4 package kit/examples/gesture-demo output/gesture-demo
```

在浏览器打开预览地址并加上 `?demo=1`。聚焦「Face 相机」按钮后按确认键切换演示手势，检查结果、焦点和布局。演示数据不调用设备相机。连续采集、能力门禁与相机释放由模拟 SDK 回归覆盖。

## 真机验收

2026-12-10 在 R4 的 Device Local 模式验收 `gesture-demo 1.0.0-47`。用实体方向键选择 Launcher 上的「手势识别」，再按 OK 打开。页面仅显示猜拳、17 类规则和中国数字三个分类器入口。

| 验收项 | 实际结果 |
| --- | --- |
| 前置相机 | 连续识别。日志记录 106 次成功的同帧预览。现场确认骨骼贴合手部画面。 |
| 棋盘相机 | 用实体方向键选中「棋盘相机 · 开始」，按 OK 切换。前置相机释放后，棋盘相机继续识别。日志记录 22 次成功的同帧预览。现场确认骨骼贴合手部画面。 |
| 实体 Home | 按一次 Home。日志确认相机释放、子页关闭，Launcher 恢复。 |

Runtime 会话为 `cf4d924b-2ae4-4db2-8038-18793a353ddf`。本地验收摘要位于 `output/gesture-demo/device-1.0.0-47/physical-acceptance-summary.json`。本次覆盖分类器入口、两路连续取帧、骨骼叠加及一次返回流程。各类别的识别准确率仍需专项验证。

## 复制为独立 App

```sh
./r4 app init apps/my-gesture-demo --template js --example gesture-demo
./r4 test apps/my-gesture-demo
./r4 preview apps/my-gesture-demo
```

标签映射在 `gesture.js`，首次启动和连续采集在 `app.js`，标注与结果渲染在 `view.js`。
