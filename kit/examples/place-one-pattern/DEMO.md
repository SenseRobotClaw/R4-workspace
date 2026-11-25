# 摆一个图案

参考 `web-apps@7e6d854f` 中 placement-game 的提交、同一任务轮询、独立复核流程。用一个可完成的流程展示核心能力。

## 创建并修改

从 Workspace 根目录执行：

```sh
./r4 app init apps/my-place-one-pattern --template js --example place-one-pattern
./r4 test apps/my-place-one-pattern
./r4 preview apps/my-place-one-pattern
```

在 `task.js` 修改 `target` 的格子，坐标范围为 0 至 6。

## PC 验收

用浏览器依次运行「正常」「任务失败」「图案不符」「结果未知」。正常场景经进度和新观察匹配才显示复核通过。其余场景分别显示失败、复核不通过、或锁住按钮。

验证后另开终端运行 `./r4 package apps/my-place-one-pattern output/my-place-one-pattern`，用输出的 IPK 路径和 SHA-256 标记这份本地包。

## 设备边界

本例为 PC 任务测试桩，权限为空。`cells` 是示例桩数据，设备的 `piecePlacement.submit` 需要依公告准备棋种、Profile 和目标局面，实际字段见套件《自动摆题课程》。接入真机前还需现场棋盘准备、任务收尾及真实观察复核。
