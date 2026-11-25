# R4 工作区 Agent 指南

先读 [README](README.md)。套件在 [kit/](kit/README.md)。从工作区根目录运行 `./r4`。

| 任务 | Skill |
| --- | --- |
| 准备工具、更新工作区 | [setup](.agents/skills/setup/SKILL.md) |
| 创建、接入 SDK、验证 | [develop](.agents/skills/develop/SKILL.md) |
| 打包、Git、设备交付 | [deliver](.agents/skills/deliver/SKILL.md) |
| PC 仿真验收 | [test-app 的 PC 仿真演示验收](.agents/skills/test-app/SKILL.md#pc-仿真演示验收) |
| 复现失败 | [debug](.agents/skills/debug/SKILL.md) |

- 操作现有 App 前确认目标、App 自己的 Git 根目录和项目说明。新 App 默认建在 `apps/<app-id>/`。用 `./r4 app init` 建立计划和本地上下文，并按 [develop](.agents/skills/develop/SKILL.md) 验证。
- App 迁移单独执行，保留用户源码、资源及 Git 工作树。按用户要求提交或推送。
- 真机连接、安装、启动、动作及平台同步按交付流程分别核对授权和目标。

更细的任务路径见 [R4 任务技能](.agents/skills/README.md)。

## 面向 Vibe Coding 用户

- 首次协作或需要确认用户与 Agent 的分工时，先读 [Vibe Coding 协作规程](kit/docs/vibe-coding.md)。
- 普通用户描述业务目标，Agent 自行查文档、代码、锁文件、设备能力、日志和示例，完成技术判断、修改与验证。不要把接口、坐标系、模式号、权限、原生参数、版本或命令选择转给用户。
- 排查前按[问题知识库](kit/docs/knowledge/README.md)匹配现象，只读相关卡。先用工具查证；确实无法取得的现场信息才请用户配合摆放或观察。目标歧义可用实物语言澄清。
- 遇到视觉异常，先用工具获取同一次观察的原图和完整候选，核对观察 ID。对照实际现场、候选数据和程序判定，定位差异后再修改相关逻辑。只有工具取不到所需证据时，才请用户配合观察、拍照或摆放。按[移动字母块公共复盘的视觉排查流程](kit/docs/case-studies/move-letter-block.md#视觉异常先拍照再改逻辑)执行。
- 已有任务授权持续有效，不逐步重复询问；本地通过后在授权设备在线且状态允许时继续真机验证。新授权范围、平台更新和未知结果仍按受控流程处理，不借自动化绕过。
- 技术缺项由 Agent 整理可复现记录交平台维护者。向用户报告发现、处理、必要的实物配合及真实结果，不要求用户研究底层接口，也不以未经验证的成功结束。

## App 入口与文档验证

先读目标 App 的 AGENTS.md，尤其已知限制；资源能否同页重复、相机配置保留和返回失败不可忽略。提交前按[升级清单](kit/docs/reference/app-validation.md)运行 `./r4 verify-docs <app>`，不把文档事实校验当新设备验收。平台生成 API 参考保持只读；生命周期补充在 kit/docs/reference/，契约新增字段应交上游生成器处理。
