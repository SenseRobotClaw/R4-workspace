# App 示例画廊

本页于 2026-11-26 对齐本次 examples UI 改版。默认设计见[机器人 WebUI 设计指南](guides/ui.md)：主要内容在左，按钮和信息在右，宽度比为 2:1；底部固定显示键位与操作提示。各截图的来源和状态见下文。对弈游戏沿用专用双棋钟布局；相机单帧页已使用 2:1 分栏，但键位提示仍在右栏，尚未统一为横跨页面的底行。

## 创建和预览

从工作区根目录创建独立 App：

```sh
./r4 app init apps/<新-app-id> --template js --example <示例名>
./r4 test apps/<新-app-id>
```

原生 JavaScript 示例可直接运行 `./r4 dev apps/<新-app-id>`。`word-game` 是 TypeScript + Preact + Vite 工程，复制后先在 App 目录执行 `npm ci`、`npm test`、`npm run build`，再从工作区根目录预览、检查或打包。手势俄罗斯方块也需安装依赖并构建。完整命令见[看图拼词说明](../examples/word-game/DEMO.md)和[手势俄罗斯方块说明](../examples/web-tetris-gesture/DEMO.md)。`app init` 会同步 SDK 和生命周期文件；`node_modules`、构建产物及生成的 SDK 文件不作为示例源码提交。

## 当前示例和实际验收范围

“现场确认”指本次协作中的用户反馈。截图、主机测试、浏览器演示和真实设备验收分别记录，不互相替代。本次整理文档没有重新部署或执行设备动作。

| 示例 / 当前清单版本 | 预览方式（创建后） | 本次实际验收 | 未覆盖或限制 |
| --- | --- | --- | --- |
| [相机单帧](../examples/camera-single-frame/DEMO.md) · `0.1.1` | `./r4 preview apps/<id>`，浏览器加 `?fixture=frame` | 现场确认真实画面及“预览帧已显示，会话已关闭”提示正常。 | 下方截图是浏览器测试图，不是真实镜头；未覆盖所有镜头、分辨率和异常占用组合。 |
| [目标检测](../examples/detect-objects/DEMO.md) · `0.1.1` | `./r4 dev apps/<id>`；普通浏览器使用测试数据 | 现场确认布局清晰，真实检测画面与结果正常。 | 下方截图是合成测试框；未验证检测准确率或全部目标类别。 |
| [人体姿态识别](../examples/pose-demo/DEMO.md#真机验收) · `0.3.21` | `./r4 preview apps/<id>`，选择「查看示例」显示合成骨架 | Device Local 验证 Face 连续识别。现场确认同帧骨架对齐、平伸手臂触发左移或右移、浅蹲触发落底。日志确认实体 Home 释放相机并返回 Launcher。 | 本次覆盖上述动作和一次返回流程。 |
| [连续手势识别](../examples/gesture-demo/DEMO.md#真机验收) · `1.0.0-47` | `./r4 preview apps/<id>`，浏览器加 `?demo=1` | Device Local 确认仅有猜拳、17 类规则和中国数字。实体方向键和 OK 切换前置与棋盘相机。日志记录 106 次和 22 次成功的同帧预览，现场确认两路骨骼贴合。实体 Home 释放相机并返回 Launcher。 | 本次覆盖上述操作和一次返回流程。各类别的识别准确率待专项验证。 |
| [移动字母块](../examples/move-letter-block/DEMO.md) · `0.1.1` | `./r4 dev apps/<id>`；仿真另用 `./r4 simulate apps/<id>` | 现场确认字母块到达中央，机械臂已归位，布局清晰。 | 下方截图为观察进行中；只验证本次十三路棋盘单块流程，不代表任意棋盘、目标或恢复分支。 |
| [番茄钟](../examples/pomodoro/) · `0.1.7` | `./r4 dev apps/<id>` | 现场确认 1 分钟测试的布局、按键、到点文字和声音正常。 | 未测试全部时长、长时间运行或每种异常声音状态。 |
| [语音播报](../examples/speech-sample/) · `0.1.1` | `./r4 mock apps/<id>`；Mock 不会证明扬声器出声 | 现场确认布局、实体 OK 和“你好，我是 R4。”播报正常。 | 截图只显示 SDK 完成回执；实际出声依据现场确认。 |
| [手势俄罗斯方块](../examples/web-tetris-gesture/DEMO.md) · `1.0.0-62` | 安装依赖并构建后运行 `./r4 dev apps/<id>` | 主机回归覆盖方块规则、视觉控制和相机会话。 | 真实手势、人体姿态和实体按键需在机器人上验收。 |
| [看图拼词](../examples/word-game/DEMO.md) · `1.0.1` | 先安装依赖并构建，再 `./r4 dev apps/<id>` | 8 项主机测试通过；水果关 APPLE、PEAR、GRAPE 的发音、拼读、识别及进入练习经现场确认。修复了迁移遗漏的 `audio.read` 权限。 | 其余五个主题未逐关实物验收；当前只保留 6 主题、18 词、18 图和 36 段词音/拼读，不包含自由拼字或今日复习。 |
| [对弈游戏](../examples/play-chess/DEMO.md) · `0.2.0-63` | `./r4 dev apps/<id>`，浏览器加 `?mock=1` | 128 项主机回归和 4 项框架动作守卫测试通过；浏览器 Mock 流程通过。十三路围棋第 1 级、人执黑完成两个真实回合，播报、棋钟及 Home 返回正常。 | 其他四种棋类、其他规格/等级、完整终局和全部特殊走法未逐项真机验收；未执行机器人重启验收。 |

本表中的版本来自当前 `app.json`。截图本身不显示完整版本号，不能单凭图片确认安装版本。创建副本后需使用新 App 的清单及实际会话记录核对版本。

## 新版截图

真机截图均复用本次协作已拉取的 1280×720 PNG，保持原始像素。相机和目标检测截图为本次从当前代码生成的浏览器测试图。文件来源、截图时间、状态和 SHA-256 见[截图清单](assets/examples/screenshots.json)。

### 相机单帧 · 浏览器测试图

合成预览帧有 `PC FIXTURE` 标识，右侧显示测试会话已关闭。键位提示在右栏；这张图不证明真实相机会话已关闭。

![相机单帧浏览器测试图：左侧合成帧，右侧读取按钮与关闭提示](assets/examples/camera-single-frame-current.jpg)

### 目标检测 · 浏览器测试图

合成棋子框和列表用于展示 2:1 布局与底部提示，不是模型对实物的检测结果。

![目标检测浏览器测试图：合成棋子框、右侧结果和底部键位提示](assets/examples/detect-objects.jpg)

### 单次手势识别 · 历史真机截图

历史画面包含手部标注，识别结果为“其他”。右侧按钮、结果和底部提示均可见。

![手势识别真机画面：左侧手部标注，右侧结果为其他](assets/examples/gesture-once.png)

### 移动字母块 · 真机截图

截图停在“正在观察棋面并检查目标”，按钮处于执行中状态。成功落位和归位结论来自现场确认，不来自这张进行中画面。

![移动字母块真机进行中画面：棋面、目标交点和等待提示](assets/examples/move-letter-block.png)

### 番茄钟 · 真机截图

1 分钟测试到点后显示 `00:00`、“本段结束，休息一下”和“再来一次”。声音依据现场试听，不能从图片判断。

![新版番茄钟真机截图：左侧表盘，右侧到点状态和操作，底部提示](assets/examples/pomodoro.png)

### 语音播报 · 真机截图

左侧显示播报文本，右侧显示 SDK 完成回执，并继续提醒现场确认声音。

![语音播报真机截图：你好我是R4及播报完成回执](assets/examples/speech-sample.png)

### 看图拼词 · 真机截图

水果关的 GRAPE 答对反馈，显示学习进度 `3/3`、`8` 分。该帧仍显示学习答案，练习阶段隐藏完整英文的行为依据流程验收。

![看图拼词水果关真机截图：葡萄图片、正确字母框和3比3进度](assets/examples/word-game.png)

### 对弈游戏 · 真机截图

保留左侧机器人、右侧人类的双棋钟专用布局，不套用普通任务页的 2:1 内容/按钮结构。截图显示围棋第 1 级和双方用时；实际落子与计时切换依据设备日志和现场确认。

![对弈游戏真机截图：蓝色机器人棋钟和橙红色人类棋钟](assets/examples/play-chess.png)

## 历史素材与使用边界

旧版[实体键俄罗斯方块真机截图](assets/examples/tetris.png)、[番茄钟操作动画](assets/examples/pomodoro-demo.gif)、[相机测试截图](assets/examples/camera-single-frame.png)和[移动复核素材](assets/examples/move-and-verify.png)保留供历史引用，不代表本页新版 UI。需要当前布局时使用上面的截图。

本次验收不构成所有示例的 Launcher 登记、Home 返回和重启保留保证。只有对弈游戏完成了本次从已有桌面卡片进入及 Home 返回的验收；其他示例的设备专项验证不能替代持久桌面交付。真实字母识别与实体取放的进一步验收见[移动字母块复盘](case-studies/move-letter-block.md)。

[中文快速开始](getting-started/README.md) · [English Quickstart](getting-started/quickstart-en.md) · [验收指南](guides/testing.md)
