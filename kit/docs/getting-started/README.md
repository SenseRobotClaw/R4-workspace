# 原生 JavaScript

先完成[主机准备](../../../.agents/skills/setup/SKILL.md)。

## 按用户目标选起点

创建前先查[示例索引](../../examples/README.md)。选最接近主流程的一个示例。组合需求先搭主流程，再参考相关能力卡。

| 用户目标 | 当前可创建的示例 | 第一处修改 | PC 先验收什么 |
| --- | --- | --- | --- |
| 按 OK 显示一张相机画面 | `camera-single-frame` | 在 `style.css` 调整预览区域 | 用浏览器分别检查 `?fixture=frame` 显示测试图、`?fixture=unavailable` 提示缺能力且无图。 |
| 移动棋子并检查落位 | `move-and-verify` | 修改 `task-config.js` 的 `to` | 用二维棋盘验证空目标格和已占用目标格。 |
| 做一个可开始、暂停的离线计时器 | `pomodoro` | 修改 `app.js` 的专注时长 | 在浏览器开始、暂停、继续，再重置。 |

简化拼词和俄罗斯方块仍在规划中。想做这类 App，可用原生 JS 或 TypeScript + Vite 模板，再按[示例索引](../../examples/README.md#规划中的-demo)选择案例参考。

## 创建纯页面 App

从工作区根目录运行以下命令。打开预览输出的地址，验证页面及本地交互。番茄钟示例包含专注、休息、暂停、继续和重置，无需设备权限。用另一个终端执行本地测试。

```sh
./r4 app init apps/pomodoro --template js --example pomodoro --name "番茄钟"
./r4 dev apps/pomodoro
./r4 test apps/pomodoro
```

`app init` 同时生成计划和本地协作上下文。`agents.local.md` 默认由 Git 忽略。`dev` 使用与 `preview` 相同的校验和静态服务。`test` 校验运行资源并执行 App 的 Node 测试，报告仅适用于主机。

## 运行二维棋盘示例

从工作区根目录创建、预览和检查。

```sh
./r4 app init apps/my-board-app --template js --example move-and-verify --name "移棋并复核"
./r4 preview apps/my-board-app
./r4 check apps/my-board-app
./r4 package apps/my-board-app output
```

这里使用浏览器预览 · 二维棋盘模拟。浏览器打开打印的地址。默认将 A2 的棋子移到 C2。更改 App 的 `task-config.js` 中的 `to` 后，重启预览并分别检查空目标格和占用目标格。预览发现源码变化时提示重启，以继续提供已校验的快照。

| 文件 | 责任 |
| --- | --- |
| `app.json` | 设备运行清单。维护 App 名称、版本、入口、权限及最低 Runtime 大版本。 |
| `r4.config.json` | 交付清单。将 HTML/CSS 引用的本地运行资源列入 `include`；按需声明构建入口和插件版本。Runtime 修订版从套件锁推导。 |

`./r4 check` 校验的是按运行清单组装的内容。发生缺少资源时，核对文件路径与 `include`。已有项目仍可使用原来的 `app-package.json`。创建命令默认复制 SDK 和项目说明，初始化独立 Git。套件升级后运行 `./r4 sync-sdk <App 路径>` 更新项目中的 SDK 文件。

需要 SDK 动作的例子见 [Hello Robot](../../examples/hello-robot/README.md)。

下一步见[清单字段](../reference/manifest.md)、[UI 与按键](../guides/ui.md)、[离线资源](../guides/assets.md)和[测试与验收](../guides/testing.md)。

## 试用单项 SDK 能力

| 示例 | `--example` 值 | 验收边界 |
| --- | --- | --- |
| 相机状态 | `camera-status` | 读取状态。样例不创建相机会话。 |
| 语音播报 | `speech-sample` | 用户点击后发出一次 TTS 请求。实际出声需要现场核对。 |
| 设备信息查询 | `device-readouts` | 读 App 私有示例记录、设备版本及引擎棋种。 |

运行 `./r4 app init apps/camera-status --template js --example camera-status` 创建相机状态示例。其他示例替换目录和参数。主机用 `./r4 test <app>` 验证能力公告的分支，再用 `./r4 dev <app>` 检查页面。真机按[交付入口](../delivery/README.md)单独验收。浏览器仅显示未连接时的界面，能力来自实际 Runtime。

无设备时，运行 `./r4 mock <app>` 用同源 SDK 接口验证有限的相机、语音、存储、系统和对弈回执。可用 `--fail tts.speak:TIMEOUT` 验证业务超时路径。详见[测试与验收](../guides/testing.md)。
