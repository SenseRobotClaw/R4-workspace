---
name: develop
description: 创建 R4 App、接入 SDK，并用浏览器或 MuJoCo 验证功能和异常。
---

# 创建与验证 App

新建 App 时先明确业务目标、范围和完成判据。使用 `./r4 app init <app>` 生成 App、`plan.md` 和 Git 忽略的 `agents.local.md`。在编码前填写计划，记录待确认项和答案。已有 App 若包含这些文件，先读现有内容。设备授权以当前任务为准，本地文件只记录非敏感上下文。

纯页面 App 可从 `./r4 app init apps/pomodoro` 开始，再运行 `./r4 dev apps/pomodoro` 和 `./r4 test apps/pomodoro`。SDK 示例及验证边界见[快速开始](../../../kit/docs/getting-started/README.md)。

在工作区根目录运行：

```sh
./r4 create apps/my-board-app --example move-and-verify --name "移棋并复核"
./r4 preview apps/my-board-app
```

简单游戏用原生 JS。多模块项目用 `--template ts-vite`，然后在 App 目录运行 `npm ci` 和 `npm run build`。创建时默认初始化 App 自己的 Git 仓库。

「移棋并复核」的目标格在 App 的 `task-config.js` 中。修改后根据预览提示重启服务。先验证空目标格，确认起点为空且目标格有预期棋子；再预占目标格，确认请求被拒绝且棋面保持原样。

先用[从意图到验收](../../../kit/docs/reference/development-guide.md)确定完成判据。查目标案例与能力卡，按决策表处理失败，按验收矩阵记录证据和停止条件。

先按用户目标查[端到端案例](../../../kit/docs/case-studies/README.md)。选案例后，按实际玩法提取最小 API、权限和验收场景，再核对当前契约。

涉及界面时，先按[机器人 WebUI 设计指南](../../../kit/docs/guides/ui.md)规划页面骨架、焦点和状态，再按验收表验证。

先查 [SDK 方法与权限](../../../kit/docs/sdk/api-reference.md) 再接入新能力。连接后读取 `device.getCapabilities()`，按公告的 `available`、`actions`、`options` 和 App 权限决定行为。超时或断线时保留结果未知。

在 PC 上先开发、仿真和打包，再部署到机器人验证。浏览器预览检查页面；SDK 和机械臂调试优先使用 PC 仿真（MuJoCo）支持的场景。练习 SDK 调用时可用 `./r4 create apps/hello-robot --example hello-robot`，再用 `./r4 simulate apps/hello-robot` 在本机 MuJoCo 验证。


涉及视觉、机械臂、取放或目标格时，先读[视觉与搬运指南](../../../kit/docs/sdk/vision-and-motion.md)的任务表，再核对对应[锁定 API](../../../kit/docs/sdk/generated/README.md)。判断无法实现时，写出具体缺失的来源坐标、目标解析或设备适配，记录已查方法及设备拒绝；泛化 JSON 类型和缺少同名一体方法均不足以证明基础能力不可组合。

涉及接口或坐标阻塞时，Agent 按[分类知识库](../../../kit/docs/knowledge/README.md)自行查公开资料、示例和设备证据。真正平台缺项按 SDK-002 形成维护记录，不向普通用户询问技术参数。只澄清业务目标和工具无法获得的现场事实。

涉及更换棋盘或棋盘类型不一致时，先区分视觉分类与机械臂配置。按[棋盘准备](../../../kit/docs/sdk/vision-and-motion.md#先区分实物棋盘与机械臂配置)执行分类、定位、释放、配置同步和回读；不得把 initialize 请求或 board.mode 当作实物检测结果。

开发真实视觉取放应用时，可读[开发案例](../../../kit/docs/case-studies/board-a-to-left-tray.md)，复用需求到实物验收的证据链。对象、目标、准备姿态、坐标与参数、授权和默认手检策略以当前 App 为准，不复制样机常量。

设计“再做一次”之前，先列[资源生命周期矩阵](../../../kit/docs/reference/lifecycle.md)：资源、生命周期、同页重复及失败后状态。字母观察之后不要重新初始化另一相机配置。App 的 AGENTS.md 首屏记录实际限制，行为设计不复制当前版本；CHANGELOG 记录行为差异。
