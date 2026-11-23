# 常见问题

普通用户可以直接描述希望机器人做什么，不需要先学习 SDK、坐标、权限或部署命令。Coding Agent 应自行查资料、排查并验证；确有必要时，只请用户配合实物操作或描述现场现象。协作分工、提问和完成标准见[Vibe Coding 协作规程](vibe-coding.md)。

## 我该怎样开始？

把目标交给当前工作区的 Agent，例如：

> 帮我做一个 App：启动后归位，从棋盘找一个 A，放进左边的盒子，最后归位。请自行阅读工作区文档、检查环境、开发和验证；在已有授权范围内继续真机工作。需要我配合时，只告诉我要做的实物操作或需要观察的现象。

目标不明确时，Agent 可以问“放入哪个盒子”。不应问用户调用哪个接口、使用哪种坐标或安装哪个版本。当前获取和启动入口见[工作区 README](../../README.md)。

## 遇到这些现象，Agent 应查哪里？

| 现象 | Agent 处理入口 |
| --- | --- |
| 看得到 A，但机器人说没有或不动 | [视觉选择](knowledge/vision.md#vis-001) |
| 换了棋盘，仍按旧棋盘处理 | [棋盘准备](knowledge/vision.md#vis-002) |
| 对象位置或机械臂去的位置不对 | [定位与坐标](knowledge/vision.md#vis-003) |
| 只到上方，没有下压或吸取 | [分解动作排查](knowledge/arm.md#arm-001) |
| 归位后没有按 A 的位置取料 | [归位与来源](knowledge/arm.md#arm-002) |
| 动作失败、暂停后无法继续 | [恢复与状态](knowledge/arm.md#arm-003) |
| 提示功能不可用 | [权限与设备能力](knowledge/sdk-device.md#sdk-001) |
| Agent 说缺接口、做不了 | [先查真实缺项](knowledge/sdk-device.md#sdk-002) |
| 下载后不能运行或打开预览 | [环境准备](knowledge/app-runtime.md#app-001) |
| 测试通过，页面却失败 | [实际入口](knowledge/app-runtime.md#app-002) |
| 电脑改了，机器人没变化 | [部署验证](knowledge/deployment.md#dep-001) |
| 安装后桌面没有入口 | [桌面交付](knowledge/deployment.md#dep-002) |
| 提示完成，实物却不对 | [结果复核](knowledge/verification-performance.md#val-001) |
| 每次调试都等很久 | [分阶段耗时](knowledge/verification-performance.md#val-002) |

## 用户什么时候需要配合？

工具无法取得必要现场信息时，Agent 可以请用户摆放对象，或问“刚才吸盘有没有下压、有没有吸气声”。能够通过相机、日志或设备状态得到的信息，应由 Agent 自行获取，不再询问。

需要新的操作授权时，Agent 说明用户能理解的影响；已有授权不反复询问。平台真正缺能力时，由 Agent 整理可复现的维护记录，不要求普通用户提供 API、标定值或软件版本。

## 其他 App 怎样借鉴？

Agent 先按[六类问题知识库](knowledge/README.md)匹配当前现象，再查公开 API 与实现。完整经验来源见[棋盘 A 放入左棋盒复盘](case-studies/board-a-to-left-tray.md)。案例中的设备布局、原生行程、Home 约定和默认手检策略不是所有 App 的统一设置。

## 同页重跑、错误搜索与按键

遇到 `Camera configuration is retained by active consumers`，先查[VIS-004](knowledge/vision.md#vis-004)，不要加权限或循环 initialize。调用能否重复看[生命周期](reference/lifecycle.md)；完整英文原文与错误码看[错误附录](reference/errors.md)；物理 OK 对应逻辑 Enter，注入 E，完整表见[键参考](reference/keys.md)。

运动 App 的 ADB 开发机路径见[受控运行指南](run-motion-app.md)，正式兼容清单为空时不能凭文档假定已有一键部署。升级后运行 `./r4 verify-docs <app>`，范围与限制见[文档校验](reference/documentation.md)。
