# R4 参考 Demo 分类与首批任务

开发者按想做的事选择 Demo。每个 Demo 保留一个可运行的业务流程、一个明确的修改入口和至少一个可验证的失败分支。内部应用提供设计和源码依据。公开文档与 Demo 只依赖当前套件的公开 SDK 和随附资源。

## 从哪里开始

| 位置 | 用法 |
| --- | --- |
| `kit/examples/` | 随套件交付的可运行示例。用 `./r4 app init ... --template js --example ...` 创建 App，索引见[示例索引](../examples/README.md)。 |
| `kit/examples/local/` | 按需取得的完整上游源码，Git 忽略；发布时记录公开源码地址和固定版本。 |
| `apps/` | 从起点创建的个人 App，由开发者用独立 Git 仓库维护。 |
| `output/` | IPK 等验证产物。 |

相机状态查询和单帧预览已合并为[相机单帧预览](../examples/camera-single-frame/DEMO.md)。新项目使用 `--example camera-single-frame`。旧参数 `--example camera-status` 仍创建同一个示例。已用新旧入口创建独立 App，并在 Chrome 验证测试图正常显示、能力缺失时提示且无图。真实画面、实体 OK 和会话释放待真机验收。可选的完整上游源码放在示例目录的 `local/` 下，保留自己的 Git 历史。现有入门示例见[示例索引](../examples/README.md)，复杂业务见[端到端案例](case-studies/README.md)。

## 按开发目标分类

| 类别 | 源应用 | 最小演示 |
| --- | --- | --- |
| 相机 | `web-camera` | 查能力 → 开会话 → 一帧 JPEG → 确认关闭。连续预览、拍照和镜头切换留给完整应用。 |
| 视觉 | `gesture-demo`、`pose-demo`、`vision-detector` | 连续手势识别支持分类器与相机切换；人体姿态展示同帧骨架与动作诊断；目标检测展示单帧结果。 |
| 音频与进度 | `pomodoro`、`va-demo-counter`、`word-games` | 一段随包音频和一条私有记录。音频不可用时视觉反馈仍可用。 |
| 棋盘动作 | `robot-bots-demo`、`word-games`、`web-xiangqi` | 移一个对象，目标占用时拒绝，动作后取新观察。 |
| 游戏与交互 | `pomodoro`、`word-games`、`web-tetris` | 番茄钟展示一轮计时与提示；拼词展示一个词、一次提交和反馈；俄罗斯方块展示单局、落块、消行和暂停。省去统计、词库、关卡、排行和复杂规则。 |
| 组合课程 | `placement-game`、`course-xiangqi-lesson1`、`web-sudoku` | 固定一题，摆放、复核、作答、保存一条结果。等单动作和视觉示例稳定后再做。 |

简单 Demo 用普通 JavaScript。需要展示工程结构时，用简化拼词 Demo 演示 TypeScript + Vite，并让纯规则与 SDK 调用分别可测。

## 首批任务

| 编号 | 交付与依赖 | 完成判据 |
| --- | --- | --- |
| DEMO-01 | 从 `camera-single-frame` 起步，依赖[公开相机契约](sdk/guides/camera.md)。 | 通过 `./r4 app init ... --template js --example camera-single-frame` 创建独立 Git App；PC 显示测试帧；缺能力时无图且提示清楚；Node 验证同一会话关闭；可输出 IPK。真机另验真实图像和释放。 |
| DEMO-02 | 连续手势识别，依赖公开视觉能力及同次观察的资源接口。 | PC 回归覆盖连续采集、模式切换、同帧预览和退场释放。真机另验真实识别。 |
| DEMO-03 | 复用语音、存储示例，添加一段离线提示音与一条可重读的记录。 | PC 测试覆盖提交失败和记录冲突；现场确认设备出声。 |
| DEMO-04 | 复用工作区 App `apps/move-letter-block`，见[移动字母块复盘](case-studies/move-letter-block.md)。 | 目标占用时动作未发出，结果未知时不重复发送；成功路径有新观察复核。按实际运行模式记录证据。 |
| DEMO-05 | 制作游戏与交互组。番茄钟复用现有起点，拼词先做单词回合，俄罗斯方块先做单局。只有引入真实字母识别或音频时才依赖 DEMO-02 或 DEMO-03。 | 每个 App 可独立启动、改变一处业务参数、运行一条成功和一条失败检查并打包。实体键和外设行为分开验收。 |

发布前为每个 Demo 提供 README、最小权限、来源与版本、复制和打包步骤，以及对浏览器、MuJoCo 和真机各自验证范围的说明。避免让套件文档依赖开发者本地才有的文件。


## 本批可创建示例

| 示例 | 验收范围 |
| --- | --- |
| [手势俄罗斯方块](../examples/web-tetris-gesture/DEMO.md) | 浏览器界面及相机缺失提示。Node 回归覆盖手势、人体姿态、相机会话和消行。 |
| [连续手势识别](../examples/gesture-demo/DEMO.md#真机验收) | 1.0.0-47 已在 R4 验证前置与棋盘连续识别、同帧骨骼对齐、实体键切换与 Home 返回。 |
| [人体姿态识别](../examples/pose-demo/DEMO.md#真机验收) | 浏览器合成骨架与动作规则回归；0.3.21 已验证 Face 连续识别、骨架对齐、手臂动作、浅蹲和实体 Home。 |
| [目标检测](../examples/detect-objects/DEMO.md) | 浏览器测试框及分页身份回归；真机待验。 |
