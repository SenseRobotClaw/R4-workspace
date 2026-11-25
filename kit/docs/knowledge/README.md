# Agent 问题处理知识库

本库供 Coding Agent 自行查阅和执行。本文中的“本地 webEngine”指设备 Runtime 内置的 web 引擎，不绑定具体厂商或版本。用户描述想做的事和实际现象；Agent 负责查文档、代码、示例、设备能力、日志，修复并验证。不要让普通用户选择接口、坐标系、模式编号、原生行程、权限或软件版本。

首次协作或需要确认用户与 Agent 的分工时，先读[Vibe Coding 协作规程](../vibe-coding.md)；本文各卡用于按现象深入。

## 按用户现象进入

| 用户描述 | 领域与处理卡 |
| --- | --- |
| 明明有 A，却说没有或不动 | [视觉 VIS-001](vision.md#vis-001) |
| 画面有字母却报无候选，或静止字母显示跳格 | [移动字母块视觉排查案例](../case-studies/move-letter-block.md#视觉异常先拍照再改逻辑) |
| 换了棋盘，仍显示旧棋盘 | [视觉 VIS-002](vision.md#vis-002) |
| 看到了对象，却不知道怎样去那里 | [定位 VIS-003](vision.md#vis-003) |
| 只到上方，没有下压或吸取 | [机械臂 ARM-001](arm.md#arm-001) |
| 归位点与取料位置混淆 | [机械臂 ARM-002](arm.md#arm-002) |
| 动作失败、暂停后不能继续 | [机械臂 ARM-003](arm.md#arm-003) |
| 提示功能当前不可用 | [SDK SDK-001](sdk-device.md#sdk-001) |
| Agent 声称平台缺接口 | [SDK SDK-002](sdk-device.md#sdk-002) |
| 下载后不能运行、预览打不开 | [App APP-001](app-runtime.md#app-001) |
| 测试通过，页面却失败 | [App APP-002](app-runtime.md#app-002) |
| 真机实体键没反应 | [App APP-003](app-runtime.md#app-003) |
| 到点或播放声音时页面退出 | [App APP-004](app-runtime.md#app-004) |
| 设备截图后 Runtime 退出 | [App APP-005](app-runtime.md#app-005) |
| 5 寸屏字太小或提示被挤出 | [App APP-006](app-runtime.md#app-006) |
| 页面正常，检查却报失败 | [App APP-007](app-runtime.md#app-007) |
| 电脑上修改了，机器人没变化 | [部署 DEP-001](deployment.md#dep-001) |
| 安装后桌面找不到 App | [部署 DEP-002](deployment.md#dep-002) |
| 独立会话 Home/Back 不退出 | [部署 DEP-003](deployment.md#dep-003) |
| 提示完成，实物却不对 | [验证 VAL-001](verification-performance.md#val-001) |
| 调试太慢、一直等 | [性能 VAL-002](verification-performance.md#val-002) |

只读与当前现象相关的卡，不要求每次通读全部文档。[开发复盘](../case-studies/board-a-to-left-tray.md)解释经验来源；[公开 API](../sdk/generated/README.md)定义接口。卡不能替代锁定契约，也不把样机常量变成通用要求。

## Agent 与用户的分工

| Agent 自行处理 | 确有必要才请用户配合 |
| --- | --- |
| 检测主机工具、锁文件与依赖 | 工具确实无法完成的系统界面操作 |
| 查询已授权设备的能力、模式、版本和状态 | 明确目标，例如放入哪一个实物盒子 |
| 检查代码、接口、单位、参数和权限 | 摆放或移走任务对象，接通尚未接通的设备 |
| 读取同帧候选、原图和日志 | 工具无法感知的下压、声音或吸附现象 |
| 修改、测试、打包、部署和复核 | 超出已有授权的操作，以非技术语言说明影响后取得授权 |

能通过工具获得的信息不再问用户。技术问题仍未解决时，Agent 继续查公开文档和示例；确有平台缺项时，先在本地整理面向平台维护者的可复现问题记录；对外提交依授权执行。不要把“请提供接口”“请选择坐标系”“请查版本”作为普通用户的下一步。

用户配合问题必须说明观察对象或所需实物操作，例如“刚才吸盘有没有下压？有没有吸气声？”或“请在棋盘放一块 A，摆好后告诉我”。不问“行程设多少”“调用哪个方法”。尚未取同帧图像时，不先要求用户重摆。

已有授权在同一任务内持续有效，不逐步重复询问。授权外的平台更新仍需处理；用“更新机器人运行组件、屏幕会短暂停止”等用户能理解的影响说明。不能因结果未知而绕过设备恢复和互斥规则。

## 处理与结束条件

```mermaid
flowchart TD
    A[用户描述目标或现象] --> B[匹配处理卡]
    B --> C[查公开资料 实现与本次证据]
    C --> D{缺少哪类信息}
    D -->|技术信息| E[Agent查询或诊断]
    E --> C
    D -->|工具无法取得的现场信息| F[请求一句非技术配合]
    F --> C
    D -->|证据充分| G[授权范围内修复并验证]
    G --> H{实际完成标准通过}
    H -->|否| C
    H -->|是| I[交付结果与证据]
```

“继续排查”不等于反复发送动作。未确认动作先保留现场，按相应卡区分拒绝、原生失败与结果未知。平台能力确实不足或需要新的用户决策时，明确报告已查证据、真正缺项及由谁处理，不编造成功。

面向用户只说：发现了什么、怎样解决、是否需要一个实物操作、是否已验证成功。模式编号、API 参数、内部区域标签和原生码保留在诊断中，除非用户主动询问。

## 维护处理卡

每张卡保留稳定编号，包含：用户现象、适用范围、Agent 自查顺序、修复与继续条件、完成验证、可选非技术配合、依据与迁移限制。新卡写可执行判断，不追加聊天流水账。共性方法放卡中，单次设备历史放案例和本地诊断；不把旧现场状态写成“当前设备状态”。

## 按报错原文进入

| 原文检索 | 入口 |
| --- | --- |
| Camera configuration is retained by active consumers | [VIS-004](vision.md#vis-004) |
| Camera session cleanup is pending / Previous camera session cleanup is pending | [BUSY](../reference/errors.md#busy) |
| Invalid handRegion | [INVALID_ARGUMENT](../reference/errors.md#invalid_argument) |
| MCU_PICK_EMPTY: pick completed with no piece; Home and re-observe before retry | [MCU_PICK_EMPTY](../reference/errors.md#mcu_pick_empty) |

按键不确定先查[键参考](../reference/keys.md)，资源能否重复先查[生命周期](../reference/lifecycle.md)。
