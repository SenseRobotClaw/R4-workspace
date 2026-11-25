# 单局俄罗斯方块

参考 `web-apps@7e6d854f` 中 web-tetris 的方块规则核心和实体键交互。用一个可完成的流程展示核心能力。

## 创建并修改

从 Workspace 根目录执行：

```sh
./r4 app init apps/my-tetris --template js --example tetris
./r4 test apps/my-tetris
./r4 preview apps/my-tetris
```

在 `app.js` 改 `dropMs`，调整自动落块间隔。

## PC 验收

按 OK 或点击开始，测试左右移动、向上旋转和向下落一格。暂停后棋面应保持不变，继续后恢复下落，重开清零。Node 回归使用固定棋面制造消行。

验证后另开终端运行 `./r4 package apps/my-tetris output/my-tetris`，用输出的 IPK 路径和 SHA-256 标记这份本地包。

## 设备边界

`input.keys` 用于设备实体键。浏览器能验收游戏规则与键盘，实体键和屏幕显示需现场核对。
