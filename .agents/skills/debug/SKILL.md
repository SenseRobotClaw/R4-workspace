---
name: debug
description: 用最小 App 复现 R4 开发环境、预览、SDK、构建或交付失败。
---

# 排查 R4 App

先定位当前 App 和最近日志，按[知识库](../../../kit/docs/knowledge/README.md)匹配用户现象。只有确需隔离环境或基线问题时，才从工作区创建最小 App：`./r4 app init apps/debug-demo --template js --example move-and-verify`，再检查和预览；同名目录已存在时换新名称。

- 基线也失败时，核对 uv、Python 和锁文件。
- 基线通过时，检查目标 App 的运行资源清单、生产构建时效、SDK 快照及浏览器控制台。
- 视觉异常先获取同一次观察的原图和完整候选，核对观察 ID。对照现场、候选和程序判定，定位差异后再修改。工具取不到所需证据时，再请用户配合。见[公共复盘的视觉排查流程](../../../kit/docs/case-studies/move-letter-block.md#视觉异常先拍照再改逻辑)。
- 设备问题先保留现场，按[故障排查](../../../kit/docs/troubleshooting.md)记录失败步骤和错误码。动作发生超时或断线时记录结果未知。

先用 `./r4 logs` 查看最近运行或部署的阶段。用户授权只读设备诊断后，用 `./r4 logs --serial <已核验序列号>`；有明确会话时加 `--session <会话ID>`。报告路径由工具输出。[日志说明](../../../kit/docs/logs.md)

技术信息由 Agent 自行查询。接口或坐标确实缺失时，按[SDK-002](../../../kit/docs/knowledge/sdk-device.md#sdk-002)整理给平台维护者，不要求普通用户提供 API、坐标或版本。用户只在必要时配合工具无法感知的实物现象，例如是否下压、有无吸气声；先查同帧图像，不先要求重摆。

遇到 App 自定义的“缺接口”或“坐标不可用”码时，先定位生成它的 return/throw，核对是否只是尚未实现的分支。固定 go_x13 目标交点可按[公开换算](../../../kit/docs/case-studies/board-a-to-left-tray.md#历史路径左侧-a-到-55)组合已有取放接口。中央 no-detections 与首帧 sceneMotion=1 分别按任务范围和立即补采处理，不把它们误判成没有左侧来源或持续运动。新增模块后检查实际 HTML 入口加载顺序。

涉及真实视觉取放时，按[案例](../../../kit/docs/case-studies/board-a-to-left-tray.md)定位第一处实际失败，分别核对同帧候选、坐标、动作参数、现场效果和新观察。已有动作完成证明而仅复核失败时，不整段重放。用户已明确授权设备验证时，本地检查通过不能替代后续真机工作；当前状态仍按恢复与互斥规则核对。

先读目标 App 的 AGENTS.md 已知限制。优先用[错误原文](../../../kit/docs/reference/errors.md)检索，按[按键参考](../../../kit/docs/reference/keys.md)注入，不猜逻辑键。遇到 Camera configuration is retained by active consumers，按[VIS-004](../../../kit/docs/knowledge/vision.md#vis-004)查页级相机消费者，不加权限或重复 initialize。
