# App Agent 入口

## 1. 任务与范围
先读 README.md、app.json、r4.config.json 和[套件约定]({kit}/AGENTS.md)。只修改本 App，保留已有 Git 改动。用户讲目标，Agent 自行解决技术问题；设备授权按任务核对。

界面设计遵循工作区 AGENTS.md 的默认布局和[统一 UI 设计指南]({kit}/docs/guides/ui.md)，通用规范不在本 App 重复维护。

若有 plan.md 和 agents.local.md，先核对计划、验收方式及本地上下文。设备授权按任务单独核对。

## 2. 已知限制（开发前核对）
新建 App 尚未完成设备验收。按实际使用的能力补充限制，禁止把 Mock 当硬件保证。
视觉 App 先查[生命周期]({kit}/docs/reference/lifecycle.md)：字母观察后切相机配置可能 BUSY；不能假设重复初始化可行。
独立运行没有 Launcher 时，showLauncher 返回 false 不是退出；运动 App 仅有 ADB 开发机时无正式的一条命令部署入口，见[运行指南]({kit}/docs/run-motion-app.md)。

## 3. 验证与交付
从工作区运行 ./r4 check、./r4 package 和 ./r4 verify-docs，参数为本 App 路径。构建型项目先 npm ci、npm run build；测试按自身 package.json 或 Node tests 执行。命令细节见[使用说明]({kit}/README.md)。
日志用 ./r4 logs；真机执行按已有授权、目标与状态守卫，回执需区分主机、模拟、真实设备。

## 4. 文档地图
README.md 介绍使用，docs/requirements.md 与 docs/design.md 保存需求和设计，docs/validation.md 只追加，docs/validation-summary.json 存当前证据，CHANGELOG.md 记录版本变化。按[升级清单]({kit}/docs/reference/app-validation.md)维护；不存在的文档在新增实质功能时建立，不伪造验收。

## 5. 不要做什么
不改生成 sdk.js，不重放未知动作，不因纯文档改动硬升版本。查[错误原文]({kit}/docs/reference/errors.md)和[键名]({kit}/docs/reference/keys.md)，不要让用户选择接口、权限或底层参数。
