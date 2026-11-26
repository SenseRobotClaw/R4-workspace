---
name: develop
description: 创建 R4 App、接入 SDK，并用浏览器或 MuJoCo 验证功能和异常。
---

# 创建与验证 App

## 按用户目标选示例

1. 从用户描述提取主流程、输入方式和设备能力，按[示例索引](../../../kit/examples/README.md)找一个可创建的主起点。
2. 告诉用户推荐理由、首个修改点和 PC 验收步骤。例如，“按 OK 显示一张画面”选 `camera-single-frame`，先改 `style.css` 的预览区域，再用浏览器检查测试图及能力缺失提示。
3. 组合需求先选承载主流程的示例，再从[端到端案例](../../../kit/docs/case-studies/README.md)和能力卡补齐。只有业务歧义会改变实现时才澄清。索引无合适起点时用模板。规划中的 Demo 只作参考。

## 创建独立 App

从工作区根目录运行。机器人取放任务可从套件内的「移动字母块」起步。已有用户 App 时优先在其独立仓库继续开发。

```sh
./r4 app init apps/my-app --template js --example <主示例名>
./r4 test apps/my-app
./r4 dev apps/my-app
```

`app init` 生成 App、`plan.md` 和 Git 忽略的 `agents.local.md`。编码前在计划中写清目标、范围、完成判据和待确认项。已有 App 先读现有计划和项目说明。本地文件只记录非敏感上下文。

简单游戏用原生 JS。多模块项目可用 `--template ts-vite` 创建空白工程，再在 App 目录运行 `npm ci` 和 `npm run build`。创建时默认初始化 App 自己的 Git 仓库。

按所选示例的 DEMO.md 修改新 App。移动字母块的目标修改与占用验证见[开发案例](../../../kit/docs/case-studies/move-letter-block.md#从示例创建独立-app)。独立验收使用 [test-app](../test-app/SKILL.md)，打包与真机安装使用 [deliver](../deliver/SKILL.md)。

## 按能力补齐开发流程

- 纯页面或设备 UI：按[页面与按键](../../../kit/docs/guides/ui.md)实现焦点、状态和安全区。实际操作页面，实体键和设备权限按真机流程验收。
- 相机、播报或存储：先读[能力索引](../../../kit/docs/sdk/README.md)，在计划中写明用户动作、资源所有者、完成证据与失败收尾。相机选 `camera-single-frame`，用 preview 验证测试图和能力不可用提示。语音选 `speech-sample`，用 `./r4 mock <app>` 和 `--fail METHOD:TIMEOUT` 验证回执及结果未知。私有记录按[音频与存储指南](../../../kit/docs/sdk/guides/audio-storage.md)接入。记录相机关闭、真实出声和私有数据的设备验收缺口。
- 机械臂：实现或修改动作步骤时，先读[动作安全](../../../kit/docs/reference/motion-safety.md)及[生命周期](../../../kit/docs/reference/lifecycle.md)。每步核对设备公告、坐标系、状态和限制。资料不足时停止构造物理参数。修改编排器时运行 `node --test kit/tests/js/motion.test.cjs`；App 守卫按实际调用链验证。物理停止、急停、释放和真机复核仅在设备授权范围内执行。

## 功能与异常验证

按[从意图到验收](../../../kit/docs/reference/development-guide.md)记录失败分支、PC 验收证据和停止条件。设备操作以本次任务授权为准。

涉及界面时，先按[机器人 WebUI 设计指南](../../../kit/docs/guides/ui.md)规划页面骨架、焦点和状态，再按验收表验证。

先查 [SDK 方法与权限](../../../kit/docs/sdk/api-reference.md) 再接入新能力。连接后读取 `device.getCapabilities()`，按公告的 `available`、`actions`、`options` 和 App 权限决定行为。超时或断线时保留结果未知。

在 PC 上先开发、仿真和打包，再部署到机器人验证。浏览器预览检查页面；SDK 和机械臂调试优先使用 PC 仿真（MuJoCo）支持的场景。排查 SDK 连接、状态和仿真回零时，运行不带 App 路径的 `./r4 simulate`，使用[内置 MuJoCo 演示](../../../kit/simulation/mujoco/README.md)。


涉及视觉、机械臂、取放或目标格时，先读[视觉与搬运指南](../../../kit/docs/sdk/vision-and-motion.md)的任务表，再核对对应[锁定 API](../../../kit/docs/sdk/generated/README.md)。判断无法实现时，写出具体缺失的来源坐标、目标解析或设备适配，记录已查方法及设备拒绝；泛化 JSON 类型和缺少同名一体方法均不足以证明基础能力不可组合。

涉及接口或坐标阻塞时，Agent 按[分类知识库](../../../kit/docs/knowledge/README.md)自行查公开资料、示例和设备证据。真正平台缺项按 SDK-002 形成维护记录，不向普通用户询问技术参数。只澄清业务目标和工具无法获得的现场事实。

涉及更换棋盘或棋盘类型不一致时，先区分视觉分类与机械臂配置。按[棋盘准备](../../../kit/docs/sdk/vision-and-motion.md#先区分实物棋盘与机械臂配置)执行分类、定位、释放、配置同步和回读；不得把 initialize 请求或 board.mode 当作实物检测结果。

开发真实视觉取放应用时，可读[开发案例](../../../kit/docs/case-studies/board-a-to-left-tray.md)，复用需求到实物验收的证据链。对象、目标、准备姿态、坐标与参数、授权和默认手检策略以当前 App 为准，不复制样机常量。

设计“再做一次”之前，先列[资源生命周期矩阵](../../../kit/docs/reference/lifecycle.md)：资源、生命周期、同页重复及失败后状态。字母观察之后不要重新初始化另一相机配置。App 的 AGENTS.md 首屏记录实际限制，行为设计不复制当前版本；CHANGELOG 记录行为差异。
