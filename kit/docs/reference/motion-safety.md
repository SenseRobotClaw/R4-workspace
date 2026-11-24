# 动作编排及物理安全边界

`kit/framework/motion.js` 提供 `R4Motion.create(sdk, policy)`。如需接入，在 App 的包清单 `include` 中声明 `motion.js`，运行 `./r4 sync-sdk <app>` 并从 HTML 引用相对路径。App 仍须声明 `device.read`、`arm.motion` 及业务实际使用的权限。

| 检查 | 责任 |
| --- | --- |
| 方法可用、动作及参数 | 编排器在每步前读取能力和状态。App 的 `canStart(status)` 确认当前设备准备情况及任务授权。 |
| 关节范围、工作空间和速度 | App 的 `validateMove(params, status, capability)` 校验坐标系、单位、有效限制及当前位置。平台公告未给出足够信息时必须拒绝该步。 |
| 夹紧、吸持和复核 | 按设备适配器契约和任务现场证据判断。完成回执仅证明请求的结果。 |
| 停止与急停 | `AbortSignal` 可停止发送后续步骤。已发送的动作仍须核对。物理停止和急停由设备正式控制或实物急停完成。 |
| 断线、未完成回执或无法确认 | 保留步骤和错误，当前协调器进入结果未知。按平台恢复流程重新读取状态和现场，再决定是否开始新任务。 |

`home(signal)` 明确请求一次回零。`sequence(steps, signal)`、`play(steps, signal)` 和 `safeReturn(steps, signal)` 串行执行调用方提供的 `arm.home` 与 `arm.moveTo` 步骤。返回路径必须由 App 确认；辅助层不计算路径、不夹紧坐标参数，也不把回零当成急停或碰撞保证。

主机测试验证守卫拒绝、未知结果锁定和取消后的发送次数。授权的真机验收还须确认实际运动、停止条件与证据。参见[资源生命周期](lifecycle.md)及[真实案例](../case-studies/board-a-to-left-tray.md)。
