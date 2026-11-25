# 原生 JavaScript

先完成[主机准备](../../../.agents/skills/setup/SKILL.md)。

## 按用户目标选起点

创建前先查[示例索引](../../examples/README.md)。选最接近主流程的一个示例。组合需求先搭主流程，再参考相关能力卡。

| 用户目标 | 当前可创建的示例 | 第一处修改 | PC 先验收什么 |
| --- | --- | --- | --- |
| 按 OK 显示一张相机画面 | `camera-single-frame` | 在 `style.css` 调整预览区域 | 用浏览器分别检查 `?fixture=frame` 显示测试图、`?fixture=unavailable` 提示缺能力且无图。 |
| 做一个可开始、暂停的离线计时器 | `pomodoro` | 修改 `app.js` 的专注时长 | 在浏览器开始、暂停、继续，再重置。 |

简化拼词和俄罗斯方块仍在规划中。想做这类 App，可用原生 JS 或 TypeScript + Vite 模板，再按[示例索引](../../examples/README.md#规划中的-demo)选择案例参考。

## 创建纯页面 App

从工作区根目录运行以下命令。打开预览输出的地址，验证页面及本地交互。番茄钟示例包含专注、休息、暂停、继续和重置，设备上只使用实体按键权限。用另一个终端执行本地测试。

```sh
./r4 app init apps/pomodoro --template js --example pomodoro --name "番茄钟"
./r4 dev apps/pomodoro
./r4 test apps/pomodoro
```

`app init` 同时生成计划和本地协作上下文。`agents.local.md` 默认由 Git 忽略。`dev` 使用与 `preview` 相同的校验和静态服务。`test` 校验运行资源并执行 App 的 Node 测试，报告仅适用于主机。

## 运行移动字母块示例

`apps/move-letter-block` 是独立 App，需已存在于工作区。它由 App 仓库单独管理，套件的 `--example` 列表只包含随套件提供的模板。从工作区根目录直接运行：

```sh
./r4 dev apps/move-letter-block
./r4 test apps/move-letter-block
./r4 package apps/move-letter-block output
```

浏览器选择「正常移棋」和「目标格占用」两种场景，核对落位及占用拦截。用 `./r4 simulate apps/move-letter-block` 验证 PC 动作。真机启动、归位和复核见[移动字母块复盘](../case-studies/move-letter-block.md)。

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
| [相机单帧预览](../../examples/camera-single-frame/DEMO.md) | `camera-single-frame` | 先查相机状态，再读取一帧。PC 用测试图检查显示和缺能力提示。 |
| 语音播报 | `speech-sample` | 用户点击后发出一次 TTS 请求。实际出声需要现场核对。 |
| 设备信息查询 | `device-readouts` | 读 App 私有示例记录、设备版本及引擎棋种。 |

运行 `./r4 app init apps/my-camera-preview --template js --example camera-single-frame`，再按示例指南用 `./r4 test` 和 `./r4 preview` 验证。语音播报和设备信息用下文的测试桩模式。真机按[交付入口](../delivery/README.md)单独验收。

无设备时，运行 `./r4 mock <app>` 用同源 SDK 接口验证有限的相机、语音、存储、系统和对弈回执。可用 `--fail tts.speak:TIMEOUT` 验证业务超时路径。详见[测试与验收](../guides/testing.md)。
