# 原生 JavaScript

先完成[主机准备](../../../.agents/skills/setup/SKILL.md)。

## 创建纯页面 App

从工作区根目录运行以下命令。打开预览输出的地址，验证页面及本地交互。可用这个模板制作番茄钟，无需设备权限。

```sh
./r4 create apps/pomodoro --name "番茄钟"
./r4 preview apps/pomodoro
./r4 check apps/pomodoro
```

## 运行二维棋盘示例

从工作区根目录创建、预览和检查。

```sh
./r4 create apps/my-board-app --example move-and-verify --name "移棋并复核"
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
