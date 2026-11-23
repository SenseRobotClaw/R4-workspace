# 错误码与错误原文

先按原文搜索，再按代码进入处理卡。以下区分平台码、原生提示与 App 自定义码；不是所有英文提示都有稳定独立错误码。不要把 App 的 return/throw 当成设备原生结论。

## BUSY

`Camera configuration is retained by active consumers`

含义：相机配置被活动消费者保留。典型顺序为 vision.observeLetters 后再次 visionControl.initialize，请求另一配置。规避：棋盘准备每页一次，重跑只做新观察；需要重新准备时正常关闭页面、确认收尾，再重新打开。navigation.showLauncher 返回 false 时不能声称页面已关闭。不是权限问题，不要加 camera.control、循环 initialize 或调用 vision.releaseModel 冒充释放。见[生命周期](lifecycle.md)、[相机处理卡](../knowledge/vision.md#vis-004)。

`Camera session cleanup is pending`

`Previous camera session cleanup is pending`

含义：旧相机资源收尾尚未确认。只读核对实际资源状态，不把 BUSY 当成功，也不抢占另一消费者。BUSY 也可能来自机械臂互斥；必须同时看原文、方法和阶段。

`Another SDK request is running`

含义：同一 SDK 事务锁被其他请求占用。只读能力查询可以在有限次数内重试；运动、音频、存储写入等请求不得并发，也不要用重试绕过互斥。参考 App 在 Remote 页面重载后对 `device.getCapabilities` 做有限次重试，其他请求遇到占用直接拒绝。

## INVALID_ARGUMENT

`Invalid handRegion`

含义：请求值不在当前设备支持范围。即使 detectHand:false，也不要随意填写未公告区域。复核和第一次观察都读取能力选项；动作已完成时只补合法观察，不能重放取放。见[VAL-001](../knowledge/verification-performance.md#val-001)。

## MCU_PICK_EMPTY

`MCU_PICK_EMPTY: pick completed with no piece; Home and re-observe before retry`

`MCU_PICK_EMPTY: replan required`

原生26的提示前缀，外层常为 DEVICE_ERROR。原文中的 Home 可能是旧提示；恢复方法以该设备当前公开恢复契约为准，不照字符串盲目调用 Home。这个错误不能证明泵已开启或吸盘下压。先保留阶段，按[ARM-001](../knowledge/arm.md#arm-001)检查物理效果，再按[ARM-003](../knowledge/arm.md#arm-003)判断专用恢复。

## PERMISSION_DENIED

平台权限拒绝。核对清单、实际方法与设备策略；由 Agent 定位，不让用户选择权限。

## UNAVAILABLE

当前方法、适配或快照不可用。结合原文与阶段，不能直接推断硬件不存在。

## APP_SCOPE_CLOSED

框架 detail.reason，不是独立外层错误码。app-lifecycle.js 在页面调用域关闭后拒绝新调用：外层 code 为 UNAVAILABLE，message 原文为 `App lifecycle is closed`，retryable:false，operationOutcome:not-started。旧页面不得恢复发请求；在新有效调用域按任务规则开始，不能重放先前未知动作。资源释放/控制及 persistentData 路径有各自契约，不能据此断言全部调用已取消。

## NOT_SUPPORTED

当前路径不支持该方法或参数组合。查锁定契约与已有公开组合，不猜私有 API。

## TIMEOUT

等待超时，不证明硬件未执行或已经取消；保留未知结果，不直接重发。

## DEVICE_ERROR

设备或原生失败。保存 nativeCode、原文和阶段；不能只凭外层码决定空吸恢复。

## INTERNAL

内部调用或响应格式失败；区分发送前与发送后，保留原始证据。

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
