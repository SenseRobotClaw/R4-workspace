# R4 应用故障排查

本文操作主体是 Coding Agent。先按[分类知识库](knowledge/README.md)匹配用户现象，以下命令、版本和参数检查由 Agent 自行执行，不要求普通用户敲命令或做技术判断。

先记录 App ID、版本、运行模式和第一个失败步骤。在本地环境重现时，先用套件的「移棋并复核」检查基线，再比较目标项目。

| 现象 | 先查什么 | 怎样继续 |
| --- | --- | --- |
| `uv` 找不到，或 Python 环境同步失败 | 当前终端能否运行 `uv --version`。是否从工作区根目录使用 ./r4，是否有对应的 Python 和依赖缓存。 | 按[环境准备](../../.agents/skills/setup/SKILL.md)修复环境，再用原锁文件重跑。 |
| npm 安装或 Vite 构建失败 | Node 和 npm 的版本、执行目录、`package-lock.json` 和首条错误。 | 在 App 目录用 `npm ci` 安装锁定依赖，再运行 `npm run build`。查看类型检查和构建输出。 |
| 预览打不开或改动未出现 | 预览终端是否在运行。地址、端口和项目路径是否正确。 | 打开终端打印的地址。端口冲突时传入其他 `--port`。修改源码后按模板要求重建或重启预览。 |
| 页面能打开，SDK 显示未连接 | 当前是静态浏览器预览、MuJoCo 还是设备子页。浏览器控制台和网络面板是否有失败请求。 | 静态预览可确认页面与 Mock 行为。需要 SDK 仿真时，按 [MuJoCo 指南](../simulation/mujoco/README.md)启动并检查能力响应的 `runtimeMode`。设备端按授权流程检查 Launcher 会话。 |
| SDK 方法不可用或返回 `PERMISSION_DENIED` | 当前能力的 `available`、`actions`、`options`，以及 `app.json` 的最小权限。 | 按[SDK 核心概念](sdk/core-concepts.md)核对方法和前置条件。缺少设备能力时记录版本与现场状态。 |
| 项目检查或 IPK 打包失败 | 第一条校验错误、App ID 与目录、入口文件和相对资源；Vite 还需检查 `dist/` 的清单及 SDK 来源。 | 修正后重跑 `check`。已存在同名 IPK 时选择新输出目录。升级已交付的 App 时按约定提高版本。 |
| 装包后 Launcher 没有入口 | 安装回执、实际 App ID 和版本、批准记录和受信目录登记。 | 由授权操作人按[设备交付手册](../../materials/pilot/r4-sdk-customer-device-delivery.md)只读核对。 |
| 取放超时、断线或新棋面不一致 | 记录请求阶段、回执、统一错误码和实际棋面。动作可能已经发送。 | 暂停相关后续动作。按[结果未知处理](sdk/README.md#运行与恢复边界)和现场手册核对原请求，待状态明确后再继续。 |

提交故障记录时附套件与 App 版本、复现步骤、模式、预期结果、实际结果、第一条错误，以及已有的回执或脱敏日志。现场恢复记录填写到[验收表](../../materials/pilot/r4-sdk-customer-site-acceptance.md)。

识别、坐标或取放能力出现真实缺项时，由 Agent 按[SDK-002](knowledge/sdk-device.md#sdk-002)整理已有调用链、最小复现及平台交付要求，面向平台维护者处理，不把技术材料搜集转给普通用户。

涉及“已识别却不动”“只到上方未吸”“动作完成但复核失败”时，参照[真实案例的分阶段排查](case-studies/board-a-to-left-tray.md#4-按失败阶段缩小问题不反复重跑整条链路)，先定位第一处实际失败并取同帧证据。

## 同页重跑、错误搜索与按键

遇到 `Camera configuration is retained by active consumers`，先查[VIS-004](knowledge/vision.md#vis-004)，不要加权限或循环 initialize。调用能否重复看[生命周期](reference/lifecycle.md)；完整英文原文与错误码看[错误附录](reference/errors.md)；物理 OK 对应逻辑 Enter，注入 E，完整表见[键参考](reference/keys.md)。

运动 App 的 ADB 开发机路径见[受控运行指南](run-motion-app.md)，正式兼容清单为空时不能凭文档假定已有一键部署。升级后运行 `./r4 verify-docs <app>`，范围与限制见[文档校验](reference/documentation.md)。
