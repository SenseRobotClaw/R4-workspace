# 单帧目标检测

参考 `web-apps@7e6d854f` 中 vision-detector 的检测摘要、顺序分页和标注图。用一个可完成的流程展示核心能力。

## 创建并修改

从 Workspace 根目录执行：

```sh
./r4 app init apps/my-detect-objects --template js --example detect-objects
./r4 test apps/my-detect-objects
./r4 preview apps/my-detect-objects
```

在 `observe.js` 修改 `threshold`，新值须符合设备公告中的阈值范围。

## PC 验收

默认场景显示「棋子」及测试框。`?fixture=empty` 应清除旧目标和旧框，显示无目标；`?fixture=mismatch` 应显示身份错误且无图。Node 回归另验证身份错误的分页在展示前被拒绝。

验证后另开终端运行 `./r4 package apps/my-detect-objects output/my-detect-objects`，用输出的 IPK 路径和 SHA-256 标记这份本地包。

## 设备边界

`device.read` 查询公告，`vision.observe` 调用 `vision.detectObjects`、`vision.getObservationPage` 和 `vision.getObservationPreview`，`input.keys` 接收实体 OK。检测框来自同帧标注资源。真实检测和实体 OK 需 Device Local 验收。检测结果不用于机械动作。
