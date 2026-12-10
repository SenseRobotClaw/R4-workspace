# 手势俄罗斯方块

从 `web-apps/web-tetris-gesture` 的 `1.0.0-61` 移植。使用前置 Face 相机，以手势或人体姿态移动、旋转和落底。保留单局计分、消行、最高分及实体键控制。游戏可以离线运行，开始前需要相机返回首个有效结果。

## 创建、构建和检查

从 R4 工作区根目录运行：

```sh
./r4 app init apps/my-tetris --template js --example web-tetris-gesture --name 俄罗斯方块
npm --prefix apps/my-tetris ci
npm --prefix apps/my-tetris run build
./r4 test apps/my-tetris
./r4 verify-docs apps/my-tetris
./r4 package apps/my-tetris output/my-tetris
./r4 preview apps/my-tetris
```

在浏览器打开预览输出的地址。普通浏览器可检查棋盘和相机不可用提示。连接设备或使用受控 SDK 回包时，可继续检查焦点与按键。主机回归用受控回包验证识别、模式切换、相机释放、按键和消行。直接从 `kit/examples/web-tetris-gesture` 构建时，先运行 `./r4 sync-sdk kit/examples/web-tetris-gesture`，再在示例目录安装依赖并构建。

## 控制及真机验收

- 手势模式下，在自己的左侧或右侧张掌可横移，剪刀旋转，OK 落底。收手或握拳后可再次触发落底。
- 人体姿态模式下，单臂平伸横移，双臂举 V 旋转，胸前抱拳或浅蹲落底。
- 方向键操作方块，Enter 硬降，落子确认或 Space 暂停。暂停时切换控制方式可继续同一局，「重新开始」开启新局。
- 真机检查两种模式的骨架和动作，确认切换后保留棋盘和分数，检查 Home 或 Back 返回桌面及相机释放。

设备所需权限是 `input.keys`、`device.read` 和 `vision.observe`。版本和原生依赖见 [应用清单](app.json)及[构建配置](r4.config.json)。首先可在 [gesture-control.ts](src/gesture-control.ts) 调整动作去重，在 [pose-control.ts](src/pose-control.ts) 调整姿态动作。相机租约和执行状态见[设计](docs/design.md)。
