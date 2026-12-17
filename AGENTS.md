# R4 工作区 Agent 指南

先读 [工作区说明](README.zh-CN.md)。套件在 [kit/](kit/README.md)。从工作区根目录运行 `./r4`。

| 任务 | Skill |
| --- | --- |
| 准备工具、更新工作区 | [setup](.agents/skills/setup/SKILL.md) |
| 创建、UI、SDK 与动作守卫 | [develop](.agents/skills/develop/SKILL.md) |
| 本地平台发行检查与部署 | [deploy-platform-release](.agents/skills/deploy-platform-release/SKILL.md) |
| 打包、签名目录发布、Git、设备交付 | [deliver](.agents/skills/deliver/SKILL.md) |
| PC 仿真验收 | [test-app 的 PC 仿真演示验收](.agents/skills/test-app/SKILL.md#pc-仿真演示验收) |
| PC 浏览器真机联调 | [pc-debug](.agents/skills/pc-debug/SKILL.md) |
| 复现失败 | [debug](.agents/skills/debug/SKILL.md) |
| 只读查看机器人已有截图 | [screen-capture-analysis](.agents/skills/screen-capture-analysis/SKILL.md) |

- 操作现有 App 前确认目标、App 自己的 Git 根目录和项目说明。新 App 默认建在 `apps/<app-id>/`。用 `./r4 app init` 建立计划和本地上下文，并按 [develop](.agents/skills/develop/SKILL.md) 验证。
- App 迁移单独执行，保留用户源码、资源及 Git 工作树。按用户要求提交或推送。
- 真机连接、安装、启动、动作及平台同步按交付流程分别核对授权和目标。

更细的任务路径见 [R4 任务技能](.agents/skills/README.md)。

## 创建 App 前先选示例

- 从用户的描述提取主流程、输入方式和需要的设备能力。先查[示例索引](kit/examples/README.md)，再创建 App。
- 推荐一个当前可创建的主示例。用一句话告诉用户选择理由、第一个要改的文件或参数，以及第一项 PC 验收。主流程需要多个能力时，选一个起点，再用其他示例或能力卡补齐。
- 没有合适示例时，选原生 JS 或 TypeScript + Vite 模板，按需参考案例。规划中的 Demo 只作路线参考。只有不同理解会改变实现时才澄清，例如是在屏幕上选字，还是识别棋盘上的实体字母。
- 按 [develop Skill](.agents/skills/develop/SKILL.md) 在 `apps/<app-id>/` 创建独立项目，保留套件示例。已有 App 优先在其自己的 Git 项目中复用相关做法。

## 默认 UI 设计

- 创建或调整普通横屏 App 时，默认采用番茄钟式简洁布局：左右内容区宽度比为 **2:1**；左侧放图片、棋盘、表盘等主要交互内容，右侧放按键、当前状态和任务提示；页面最下面一行固定显示键位与操作提示。
- UI 规范统一维护在[机器人 WebUI 设计指南](kit/docs/guides/ui.md)。实现前阅读该指南；布局、焦点、滚动和验收要求以该文档为准，不在各 App 中另建通用规范副本。
- 用户明确指定其他布局时按用户要求执行。任务确需其他结构时，在 App 计划中说明原因；已有 App 不因本规则自动批量改版。

## 默认完成端到端交付

- 用户要求创建 App 或修改现有 App 的需求时，默认完成开发、本地检查、PC 仿真或浏览器验收、IPK 打包、机器人安装启动和真机验证。用户明确限定阶段或终点时，按指定范围完成。
- 先定义可观察的验收条件。纯页面和离线逻辑用浏览器验收。涉及设备能力时，用 MuJoCo 验证其支持的场景，并在机器人上验证实际设备效果。需求涉及 Launcher 入口、Home 返回或重启保留时，按实际桌面会话验收。
- 本地通过后按 [deliver](.agents/skills/deliver/SKILL.md) 主动确认目标、授权和设备状态。在授权设备在线且状态允许时，继续核对包摘要、安装、启动和验证用户要求的行为。已有授权覆盖的步骤直接执行。真机动作、平台同步及新增授权仍按各自流程核对。
- 初始化、预览、本地测试通过、打包和页面加载都是阶段结果。遇到可恢复问题时，先查日志和失败证据，修复后复验。出现业务歧义、设备不可达、授权不足或平台材料缺失时，完成仍可执行的步骤，并报告具体阻塞和待验收项。
- 交付时提供项目路径、安装包路径和各阶段实际结果。只有范围内的验收条件全部满足，才报告任务完成。

## 面向 Vibe Coding 用户

- 首次协作或需要确认用户与 Agent 的分工时，先读 [Vibe Coding 协作规程](kit/docs/vibe-coding.md)。
- 普通用户描述业务目标，Agent 自行查文档、代码、锁文件、设备能力、日志和示例，完成技术判断、修改与验证。不要把接口、坐标系、模式号、权限、原生参数、版本或命令选择转给用户。
- 排查前按[问题知识库](kit/docs/knowledge/README.md)匹配现象，只读相关卡。先用工具查证；确实无法取得的现场信息才请用户配合摆放或观察。目标歧义可用实物语言澄清。
- 遇到视觉异常，先用工具获取同一次观察的原图和完整候选，核对观察 ID。对照实际现场、候选数据和程序判定，定位差异后再修改相关逻辑。只有工具取不到所需证据时，才请用户配合观察、拍照或摆放。按[移动字母块公共复盘的视觉排查流程](kit/docs/case-studies/move-letter-block.md#视觉异常先拍照再改逻辑)执行。
- 已有任务授权持续有效，不逐步重复询问；本地通过后在授权设备在线且状态允许时继续真机验证。新授权范围、平台更新和未知结果仍按受控流程处理，不借自动化绕过。
- 技术缺项由 Agent 整理可复现记录交平台维护者。向用户报告发现、处理、必要的实物配合及真实结果，不要求用户研究底层接口，也不以未经验证的成功结束。

## App 入口与文档验证

先读目标 App 的 AGENTS.md，尤其已知限制；资源能否同页重复、相机配置保留和返回失败不可忽略。提交前按[升级清单](kit/docs/reference/app-validation.md)运行 `./r4 verify-docs <app>`，不把文档事实校验当新设备验收。平台生成 API 参考保持只读；生命周期补充在 kit/docs/reference/，契约新增字段应交上游生成器处理。
