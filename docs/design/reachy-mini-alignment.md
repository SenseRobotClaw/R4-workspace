# Reachy Mini 对标：R4 开发者与 Coding Agent 体验改进设计

> 状态：Batch A/B/C 功能已实现并在本地主机验证。DX-01、DX-03、DX-05、DX-10、DX-14 的原设计验收部分满足。正式设备发行和实物安全验收取决于平台交付。
>
> 读者：R4 平台维护者、执行批量修改的 Coding Agent。
>
> 范围：R4 Workspace 的开发、验证、分发和 Agent 协作体验。
>
> 非目标：不改设备插件契约，不引入云端运行依赖，不照搬 Reachy Mini 的 OAuth/WebRTC 架构。

## 0. 结论

R4 的 SDK 能力密度和契约严谨性不弱：193 个方法、平台锁、快照摘要、权限/结果未知规则、IPK/Launcher 交付。R4 缺的是**产品化层**：

1. 开发者从“读文档”到“跑通并分享”的路径太长。
2. Agent 从“查能力卡”到“写出类型正确、可测试的 App”的成本太高。
3. 第三方 App 的发布、发现、安装路径还没有闭环。

本设计把改进收敛为三条主线：

| 主线 | 目标 | 代表改进 |
| --- | --- | --- |
| Typed SDK + App Shell | 让 App 代码有类型、有统一壳、少样板 | DX-01、DX-02、DX-03、DX-10 |
| 开发闭环 | 创建、测试、预览、打包一条命令链 | DX-04、DX-05、DX-06 |
| 分发与 Agent | 可安装、可发现、Agent 有任务剧本 | DX-07、DX-08、DX-09、DX-11、DX-12 |

保留 R4 的强项：契约锁定、结果未知、分阶段证据、离线/最小权限、IPK/Launcher。Reachy 的产品化体验要学，云端依赖和硬件安全常量不要照搬。

## 1. 对标结论

| 维度 | Reachy Mini | R4 当前 | R4 需要补什么 |
| --- | --- | --- | --- |
| 首次上手 | 平台选择、5 分钟安装、Quickstart、Agent 提示词 | 根 README、START-HERE、[文档地图](../../kit/docs/README.md) | 5 分钟演示、英文入口、视频/GIF |
| App 形态 | JS Web App 默认；Python App 由 daemon 子进程运行 | 静态 Web App + IPK | 常驻/实时 App 的正式形态（按需） |
| 脚手架 | `reachy-mini-app-assistant create/check` | `./r4 create` 模板 | App Assistant：计划、测试、清单、打包 |
| SDK 抽象 | 高层 Python/TS API、动画工具、类型化调用 | 193 个方法，类型以 `JsonObject` 为主 | typegen、高层动作封装、类型化客户端 |
| Host Shell | 统一 OAuth、机器人选择、顶栏、离开流程 | 每个 App 自己处理连接、按键、安全区 | R4 App Shell |
| 分发 | HF Spaces App Store、URL 分享、一键安装 | IPK + Launcher + ADB；`platform-compat` 为空 | 私有 App 目录、签名包、一条命令安装 |
| 远程/仿真 | WebRTC 远程、MuJoCo 仿真 | PC Remote 外部环境；MuJoCo 仅 arm/board | Mock 设备、获准远程环境 |
| Agent | AGENTS + 13 个 task skills + `plan.md`/`agents.local.md` | AGENTS + 4 个 Skill + 文档地图 | 任务型 Skill、计划文件、类型化 API |
| 测试/CI | pytest、mypy strict、ruff、pre-commit、CI | unittest、文档/API 索引测试、`verify-docs` | App 测试脚手架、lint/typecheck、CI 模板 |
| 文档/社区 | 文档站、教程、notebook、示例、Discord、contributing | Markdown、案例、试点材料 | 文档站、英文 Quickstart、贡献指南 |
| 安全 | 关节限位、自动 clamp、motor mode | 权限、互斥、结果未知、适配器检查 | 统一物理安全契约和默认安全动作 |

依据：[Reachy Mini 仓库](https://github.com/pollen-robotics/reachy_mini)、[Reachy Mini AGENTS.md](https://github.com/pollen-robotics/reachy_mini/blob/main/AGENTS.md)、[Apps 文档](https://huggingface.co/docs/reachy_mini/SDK/apps)、[Core Concepts](https://huggingface.co/docs/reachy_mini/SDK/core-concept)、[JavaScript SDK](https://huggingface.co/docs/reachy_mini/SDK/javascript-sdk)。

## 2. 设计原则

1. **低层契约不变，高层增量叠加。** 不改 `kit/sdk/generated/`、`platform.lock.json`、`snapshot.json`；新增类型层、Shell、CLI 和测试层。
2. **离线优先，目录可私有。** 不把 App Store 做成云依赖；先支持私有目录、签名包、dev-kit 安装。
3. **默认显式，拒绝隐藏魔法。** App Shell 只统一连接、按键、安全区、错误和日志；业务状态机仍由 App 拥有。
4. **Agent-first。** 每个能力有类型、有示例、有测试、有失败原文；Agent 先写 `plan.md`，再写代码。
5. **先闭环，后生态。** 先让一个开发者 5 分钟跑通，再谈目录、社区和正式发行。
6. **文档与代码同批修改。** 每个改动同步更新 `kit/docs`、能力卡、索引和测试；不把文档留到下一批。

## 3. 目标体验

### 3.1 开发者：5 分钟到第一个预览

```text
git clone
  → uv sync --project kit --locked
  → ./r4 app init apps/pomodoro --template app
  → ./r4 dev apps/pomodoro
  → 浏览器打开预览
  → ./r4 test apps/pomodoro
  → ./r4 package apps/pomodoro output
```

`app init`、`dev`、`test`、`typegen`、`mock`、`publish` 与 `install --dev` 已进入本地 CLI。安装命令的目标是目录内文件模拟，正式交付沿用平台适配器。

要求：

- 新 App 自带 `app.json`、`r4.config.json`、`tests/`、`plan.md`、`agents.local.md`。
- 纯页面 App 不需要设备权限；需要 SDK 时由模板自动加最小权限。
- 预览、测试、打包使用同一条装配链；失败信息给第一处原因和文档入口。

### 3.2 Agent：计划、实现、验证、报告

```text
读 AGENTS.md
  → 写 plan.md（目标、对象、完成判据、未知项）
  → 写 agents.local.md（App、设备、授权、版本）
  → r4 app init 或读取现有 App
  → 查能力卡/类型/示例
  → r4 test + r4 dev
  → 需要设备时按交付流程
  → 报告版本、命令、证据、未验证项
```

要求：

- `plan.md` 在编码前创建，包含待确认问题和答案位。
- `agents.local.md` 只存会话上下文，不存密钥、序列号或原始图像。
- Agent 不把接口、坐标、模式、权限、版本选择转给普通用户。

### 3.3 分发：先 dev-kit，再正式发行

```text
r4 publish apps/pomodoro --catalog <私有目录>
  → 生成签名清单
  → r4 install pomodoro@<版本> --dev --target <文件模拟目录>
  → 校验签名、摘要与模拟设备状态
  → 本地 IPK 与文件模拟回执
```

要求：

- 不依赖公网；目录可以是本地目录、共享盘或内部 HTTPS。
- 正式设备发行仍走 `platform-compat.json` 和平台适配器；dev-kit 路径不冒充正式交付。
- 没有获准适配器时，明确停在“可打包、不可正式安装”。

## 4. 改进项清单

优先级：P0 = 5 分钟闭环必需；P1 = 第三方/Agent 体验必需；P2 = 生态与长期维护。

| ID | P | 改动 | 关键文件 | 验收 |
| --- | --- | --- | --- | --- |
| DX-01 | P0 | `r4 typegen`：从能力目录和契约生成方法/选项/权限类型；响应字段按已有 schema 增量生成 | `kit/tools/typegen.py`（新）、`kit/sdk/types/`（新）、`kit/tests/` | 193 个方法全部有调用签名和选项类型；响应字段按 schema 增量覆盖；快照测试；不修改生成契约 |
| DX-02 | P1 | 可发布的类型化客户端包；生产仍随包 `sdk.js`，开发时使用类型包 | `packages/sdk/`（新）、模板 `package.json`、`kit/sdk/README.md` | 模板 `tsc --noEmit` 通过；无网络运行依赖 |
| DX-03 | P0 | R4 App Shell：连接、按键、安全区、生命周期、错误条、日志、结果未知提示 | `kit/framework/app-shell.js`（新）、`kit/templates/` | 纯页面与 SDK 模板均可用；浏览器 smoke |
| DX-04 | P0 | `r4 app init`：创建 App、测试、`plan.md`、`agents.local.md`、最小权限 | `kit/tools/r4-app.py`、`kit/templates/` | 一条命令生成可预览项目；不破坏 `r4 create` |
| DX-05 | P0 | `r4 test`：Node 测试 + 清单/入口/资源 + Mock；复用 `verify-docs` 事实源 | `kit/tools/r4-app.py`、`kit/tools/verify_docs.py` | 模板与示例通过；失败给首条原因 |
| DX-06 | P0 | 自包含示例：纯页面、相机、语音、存储、系统、对弈 | `kit/examples/` | 每个示例 `r4 test` + `r4 check` 通过 |
| DX-07 | P1 | 私有 App 目录：`r4 publish` / `r4 install --dev`，签名清单 | `kit/tools/r4-app.py`、`kit/tools/catalog.py`（新） | 本地目录签名/校验/安装；文件模拟设备 |
| DX-08 | P1 | 目录清单格式与签名规范；版本、权限、依赖、App 摘要 | `kit/docs/reference/`、`kit/tools/` | JSON 校验器 + 负例测试 |
| DX-09 | P1 | Mock 设备：相机/音频/存储/系统/对弈；浏览器与本地服务 | `kit/tools/mock-device/`（新）、`kit/tests/` | 无设备跑通示例；不伪造真机结论 |
| DX-10 | P1 | 高层动作与安全辅助：`home`、`sequence`、`play`、`safeReturn`，限位/夹紧/急停 | `kit/framework/motion.js`（新）、能力卡 | 不改变低层方法；参数来自设备公告 |
| DX-11 | P1 | 任务型 Skill：创建 UI/相机/音频/存储 App、测试、发布 | `.agents/skills/` | 每个 Skill 有入口、命令、验收 |
| DX-12 | P0 | `plan.md` / `agents.local.md` 约定与模板 | `kit/templates/project-docs/`、`AGENTS.md`、`kit/AGENTS.md` | `r4 app init` 生成；Skill 读取 |
| DX-13 | P2 | 文档站 + 英文 Quickstart + 5 分钟演示 | `kit/docs/`、`docs/` | 静态站构建；链接测试 |
| DX-14 | P1 | CI/lint/typecheck/pre-commit：ruff、mypy、ESLint、tsc | `.github/workflows/ci.yml`、`kit/pyproject.toml` | CI 全绿；模板类型检查 |
| DX-15 | P2 | CONTRIBUTING、issue/PR 模板、release notes | `.github/`、`CONTRIBUTING.md` | 新贡献者可按文档提交 |
| DX-16 | P1 | 物理安全契约：关节/工作空间/速度/停止/急停 | `kit/docs/reference/`、`kit/framework/motion.js` | 与设备公告一致；负例测试 |
| DX-17 | P2 | App 画廊/示例索引/社区入口 | `docs/`、`README.md` | 每个示例有截图、运行命令、验证边界 |

### 当前验收边界

上表保留原设计目标。以下五项按已验证的范围交付，批次清单暂不勾选原设计验收。

| ID | 本版交付与验收 | 原设计待验收 |
| --- | --- | --- |
| DX-01 | 从锁定目录生成 193 个方法的调用签名、选项与权限，通过 `typegen --check` 与 TypeScript 构建。 | 请求与响应沿用 `PluginMethods`，通用字段仍以锁定契约、能力卡和回执核对。更细的类型需要上游公开 schema。 |
| DX-03 | 轻量连接与状态壳，复用 `AppLifecycle`，提供安全区、状态和错误显示。 | 按键、焦点及业务状态仍由 App 管理。统一页面交互和日志在本版验收范围之外。 |
| DX-05 | `r4 test` 负责组包资源、入口及 Node 回归。单独用 `r4 mock` 和 Chromium 验证 SDK 回执与超时。 | 原设计中的单命令 Mock 验收由独立命令和浏览器测试覆盖。 |
| DX-10 | 串行动作协调器，支持受守卫的 `arm.home` 和 `arm.moveTo`。`safeReturn` 执行调用方提供的步骤。 | 取放组合、路径规划与限位夹紧需设备契约。物理停止与急停由设备提供。 |
| DX-14 | CI 执行套件回归、示例 smoke、文档站、TS 构建和指定文件的 Ruff、mypy、ESLint 检查。 | 全仓 lint 和 Python 类型检查尚未覆盖。当前检查范围以 CI 和 pre-commit 配置为准。 |

## 5. 批次计划

### Batch A：5 分钟闭环（P0）

包含：DX-01、DX-03、DX-04、DX-05、DX-06、DX-12。

- [ ] DX-01 部分验收 · 类型生成
- [ ] DX-03 部分验收 · App Shell
- [x] DX-04 `r4 app init`
- [ ] DX-05 部分验收 · `r4 test`
- [x] DX-06 自包含示例
- [x] DX-12 `plan.md` / `agents.local.md`

文件：

- `kit/tools/r4-app.py`：新增 `app init`、`test` 子命令；保留 `create/check/package`。
- `kit/tools/typegen.py`：新增；输出到 `kit/sdk/types/`。
- `kit/framework/app-shell.js`：新增；模板引用。
- `kit/templates/static-app/web-app-template/`、`kit/templates/ts-vite-app/web-app-vite-template/`：接入 Shell、测试、plan。
- `kit/examples/`：新增 4 个示例。
- `kit/tests/`：新增 CLI/typegen/shell 测试。
- `kit/docs/getting-started/README.md`、`kit/docs/README.md`：更新入口。

退出标准：

- 干净工作区中，5 分钟内完成 `app init → dev → 浏览器预览`。
- `r4 test` 对模板和 3 个示例通过。
- 193 个方法类型生成通过；`tsc --noEmit` 通过。
- 文档链接测试、runbook 测试、`git diff --check` 通过。

当前验证覆盖临时目录创建、Chrome 番茄钟操作、六个示例的主机测试、TypeScript 模板构建和番茄钟打包。首次准备环境的用时尚未从全新主机测量。类型层沿用锁定请求与响应声明，对通用 JSON 保留原类型。

### Batch B：分发与类型化（P1）

包含：DX-02、DX-07、DX-08、DX-09、DX-14。

- [x] DX-02 类型化客户端包
- [x] DX-07 私有目录与 dev-kit 安装
- [x] DX-08 目录签名格式
- [x] DX-09 Mock 设备
- [ ] DX-14 部分验收 · CI/lint/typecheck

文件：

- `packages/sdk/`：类型包与开发依赖。
- `kit/tools/catalog.py`、`kit/tools/mock-device/`：目录、签名、Mock。
- `kit/platform-compat.json`：仅在平台批准时增加 dev-kit profile；否则保持空并文档化。
- `.github/workflows/ci.yml`：lint/typecheck/test。

退出标准：

- `r4 publish` + `r4 install --dev` 在文件模拟设备上闭环。
- 目录清单可签名、可校验、可拒绝篡改。
- 无设备可用 Mock 跑通相机/音频/存储/系统示例。
- CI 覆盖新工具和模板。

### Batch C：Agent、文档与生态（P1/P2）

包含：DX-10、DX-11、DX-13、DX-15、DX-16、DX-17。

- [ ] DX-10 部分验收 · 高层动作与安全辅助
- [x] DX-11 任务型 Skill
- [x] DX-13 文档站/英文 Quickstart
- [x] DX-15 贡献与发布模板
- [x] DX-16 物理安全契约
- [x] DX-17 App 画廊/社区入口

文件：

- `kit/framework/motion.js`：高层动作与安全辅助。
- `.agents/skills/`：setup、develop、test-app、debug、pc-debug、screen-capture-analysis、deliver、deploy-platform-release 八个入口；UI、设备能力和动作守卫归 develop，私有签名目录发布归 deliver。
- `AGENTS.md`、`kit/AGENTS.md`：简短入口，指向 Skills 和文档地图。
- `kit/docs/`、`docs/`：文档站、英文 Quickstart、贡献指南。
- `.github/`：issue/PR 模板、release notes。

退出标准：

- Agent 按 `AGENTS.md → plan.md → Skill → r4 test` 完成一个示例。
- 5 个新 Skill 的链接和命令通过文档测试。
- 文档站可构建；英文 Quickstart 可独立跑通。
- 贡献者按 CONTRIBUTING 提交一个文档修正。

本地验证覆盖签名与包篡改拒绝、模拟设备忙碌拒绝、Mock 权限和超时、TS 模板及离线声明包、串行动作守卫、Chromium 交互 smoke 和文档站构建。设备兼容 profile 保持现状。正式 npm 发布、托管文档和社区平台由维护者决定。

## 6. 文件级修改清单

| 路径 | 动作 | 关联 |
| --- | --- | --- |
| `kit/tools/r4-app.py` | 增加 `app init`、`test`；保留现有命令 | DX-04、DX-05 |
| `kit/tools/typegen.py` | 新增类型生成器 | DX-01 |
| `kit/tools/catalog.py` | 新增目录/签名/校验 | DX-07、DX-08 |
| `kit/tools/mock-device/` | 新增 Mock 服务 | DX-09 |
| `kit/framework/app-shell.js` | 新增页面壳 | DX-03 |
| `kit/framework/motion.js` | 新增高层动作与安全辅助 | DX-10、DX-16 |
| `kit/sdk/types/` | 生成类型输出，不覆盖生成契约 | DX-01 |
| `packages/sdk/` | 类型化开发包 | DX-02 |
| `kit/templates/` | 接入 Shell、测试、plan、agents.local | DX-03、DX-04、DX-12 |
| `kit/examples/` | 新增自包含示例 | DX-06 |
| `.agents/skills/` | 新增任务型 Skill | DX-11 |
| `AGENTS.md`、`kit/AGENTS.md` | 短入口，指向 plan/Skills | DX-12 |
| `kit/docs/README.md` | 地图增加新入口 | DX-04、DX-11 |
| `kit/docs/reference/` | 目录/安全/类型参考 | DX-08、DX-16 |
| `.github/workflows/ci.yml` | lint/typecheck/test | DX-14 |
| `.github/` | issue/PR 模板、release notes | DX-15 |
| `kit/platform-compat.json` | 仅批准时增加 dev-kit profile | DX-07 |

不修改：

- `kit/sdk/generated/`、`platform.lock.json`、`snapshot.json`。
- `apps/` 下的用户 App、`kit/examples/local/`、`output/`、`.r4/`。
- 设备插件契约、固件、标定。

## 7. 验收与指标

### 7.1 命令

```sh
python3 -m unittest kit.tests.test_docs_links kit.tests.test_runbook
git diff --check
./r4 test apps/pomodoro
./r4 check apps/pomodoro
cd apps/ts-template && npm ci && npm run build
```

### 7.2 指标

| 指标 | 目标 |
| --- | --- |
| 首次预览时间 | 干净工作区 ≤ 5 分钟 |
| 类型覆盖 | 193 个方法有调用签名和选项类型。请求与响应粒度沿用锁定类型。 |
| 示例 | 6 个自包含示例通过 `r4 test` |
| App 安装 | 文件模拟安装一条命令，并验证签名、状态和回执。正式设备用时待平台验收。 |
| Agent 闭环 | `plan.md` → Skill → `r4 test` → 报告 |
| CI | 文档、runbook、示例 smoke、模板类型检查和指定文件 lint 通过。 |

## 8. 不复制清单

1. **HF Spaces/OAuth/WebRTC 云依赖。** R4 的离线、最小权限、IPK/Launcher 是不同模型；借鉴目录和一键安装的体验，不复制云端实现。
2. **Python daemon 子进程 App 模型。** 除非 R4 明确需要常驻/实时 App；静态 Web Runtime 不应为了对标引入第二个运行时。
3. **Reachy 的关节限位和硬件常量。** R4 的安全限制必须来自设备公告和自身工作空间，不复制 Reachy 的数值。
4. **“一个 App 一个 URL”的分享方式。** R4 先做私有目录和 dev-kit 安装；正式发行仍走平台适配器。
5. **把低层 SDK 改成高层 SDK。** 低层 193 个方法保留；高层封装是新增层，不是替代。

## 9. 开放问题

| 问题 | 影响 | 建议决策 |
| --- | --- | --- |
| App 目录公开还是私有 | 分发、审核、签名 | 先私有/dev-kit，再评估公开目录 |
| 类型包发布到 npm 还是本地包 | 离线、版本锁定 | 先本地包；正式发布前评估 npm |
| dev-kit 安装由谁授权 | 设备安全 | 平台团队定义；App 不自行扩大 |
| 是否需要常驻/实时 App | 运行时架构 | 先用静态 Web + Mock 验证需求 |
| 英文文档范围 | 第三方开发者 | 先 Quickstart/API 索引，再全量 |
| `platform-compat.json` 试点 profile | 正式部署 | 平台团队提供，不在本设计内伪造 |
| 安全限制来源 | 物理安全 | 设备公告 + 平台安全契约，不写死常量 |

## 10. 参考

- [Reachy Mini 仓库](https://github.com/pollen-robotics/reachy_mini)
- [Reachy Mini AGENTS.md](https://github.com/pollen-robotics/reachy_mini/blob/main/AGENTS.md)
- [Reachy Mini Apps 文档](https://huggingface.co/docs/reachy_mini/SDK/apps)
- [Reachy Mini Core Concepts](https://huggingface.co/docs/reachy_mini/SDK/core-concept)
- [Reachy Mini JavaScript SDK](https://huggingface.co/docs/reachy_mini/SDK/javascript-sdk)
- [R4 文档地图](../../kit/docs/README.md)
- [R4 SDK 方法索引](../../kit/docs/sdk/api-index.md)
- [R4 平台部署](../../kit/docs/platform-deployment.md)
- [R4 App 验证](../../kit/docs/reference/app-validation.md)
