# 示例 App 错误码

这些错误由示例应用产生，仅适用于对应应用逻辑。平台错误见[平台错误原文](errors.md)。

## GRID_TRANSFER_UNAVAILABLE

早期 Demo 自定义码，曾由未实现分支直接返回，不是 SDK 原生码。

## TARGET_COORDINATE_UNAVAILABLE

早期 Demo 目标解析分支的自定义码。先查实现及公开规则，不直接宣称平台缺接口。

## GEOMETRY_MISMATCH

App 自定义码：本帧几何与本例支持的 profile 不匹配，禁止沿用样机常量。

## INVALID_OBSERVATION

App 自定义码：候选或观察结构无效，不能从部分数据规划动作。

## SOURCE_COORDINATE_UNAVAILABLE

App 自定义码：所选来源缺少可核对的原生坐标或映射不一致。

## HAND_REGION_UNAVAILABLE

App 自定义码：显式手检的范围条件不满足，不等同于整体相机不可用。

## MOTION_CAPABILITY_UNAVAILABLE

App 自定义码：当前公开动作能力不满足，查权限与实际能力。

## WORLD_TRANSFER_UNAVAILABLE

App 自定义码：所需适配、状态或区域条件不满足；不能只由权限过滤推出设备没有适配。

## INVALID_TARGET

App 自定义码：目标或来源到目标关系无效，不发送动作。

## TARGET_OCCUPIED

App 自定义码：没有满足当前布局规则的空位，不执行取放。

## TARGET_NOT_FOUND

App/示例适配码：找不到请求的有效目标；查坐标与目标规则。

## TARGET_UNAVAILABLE

App 默认拒绝码：查具体底层拒绝和发生阶段。

## CALIBRATION_REQUIRED

模拟适配码或具体业务拒绝：缺少该路径要求的标定证据，不能补造可信标志。

## ADAPTER_CHANGED

App 自定义码：动作前后适配身份变化，停止沿用旧计划。

## STALE_OBSERVATION

App 自定义码：来源观察过期；只能在上一动作结果已知时取得新观察重新规划。

## MOTION_UNCONFIRMED

App 自定义码：已发动作缺少完成证明，保留未知，不继续整段。

## VERIFY_STALE

App 自定义码：复核没有取得新观察，不能报告成功。

## VERIFY_MISMATCH

App 自定义码：新观察未证明来源清空和目标正确；不因回执完成就宣称成功。

## PREFLIGHT_FAILED

App 自定义默认码：发送前检查失败，查第一处实际原因。

## START_FAILED

App 自定义码：启动准备失败；查 Home、视觉会话和模块入口的实际阶段。

## STARTUP_HOME_UNCONFIRMED

App 自定义码：Home 已发但完成未确认；不启动视觉取放，不自动重发。
