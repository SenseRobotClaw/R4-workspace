# 资源生命周期与重复调用

这是锁定 API 的配套行为注释，不是手工改写生成契约。依据为当前 camera-control 的托管会话检查、vision-observe 的同配置会话复用，以及 App 后续同页重跑的实机记录。换平台版本时重新核对。

**负面规则：同一页面不要在字母观察之后重新执行棋盘 initialize。** 字母观察成功后会保留相机配置；公开 API 没有“释放字母观察消费者的相机配置”入口。visionControl.release 只释放自己的视觉会话，不释放另一个消费者。vision.releaseModel 释放模型，不是释放相机配置。

| 方法 | 资源与生命周期 | 同页能否重复 | 失败后如何判断 |
| --- | --- | --- | --- |
| visionControl.initialize | camera；创建视觉会话直到 release/页面调用域收尾 | 没有其他不兼容消费者时按会话协议；字母观察已保留另一配置后拒绝 | BUSY 拒绝不创建本次新会话；旧消费者仍在。其他错误按实际 sessionId、释放回执与资源账本判断，不能一律认定“可重试” |
| visionControl.classify / locate | 所属视觉 session | 按有效会话协议调用；本 Demo 的一次准备各调用一次 | 保留失败阶段并释放已创建会话；不循环定位 |
| visionControl.release | 指定视觉 session 的所有权 | 只释放自己持有的会话 | 未确认释放时停止后续配置；不代表所有相机消费者已关闭 |
| vision.observeLetters | camera；消费者保留同一页面调用域中的配置 | 是，同配置复用；每次重新观察和分页 | 成功后配置保留。失败是否清理按具体回执与资源账本确认，不用错误推断全局释放 |
| vision.getObservationPage / getObservationPreview | 当前观察快照 | 在快照有效期内可读取 | 过期只说明该快照不可用；不能自行重拍来冒充旧观察 |
| arm.home | arm；单次调用 | 上一次完成且状态允许时可再次调用 | completed:true 是回执；超时或断线保留未知，不自动重放 |
| mcu.moveTcp / servo / cap | 单次动作；吸取开启是持续物理效果 | 串行、状态允许且业务阶段正确时可调用 | API 调用返回不自动撤销物理效果；持牌或泵开启后失败不得假定已清理 |

## 页面结构

```mermaid
flowchart LR
    A[新页面调用域] --> B[棋盘准备一次并释放其会话]
    B --> C[字母观察保留相机配置]
    C --> D[同页重跑 Home与新观察]
    D --> C
    C --> E[正常关闭页面并确认资源收尾]
    E --> A
```

同页重跑复用的是已经核对的棋盘准备结果，不是来源点、观察 ID 或旧计划。棋盘、几何或设备代次改变时，须结束当前页面并确认资源收尾，再在新页面重新准备；不能仅将 preparedBoard 变量清空。

## 可搜索的失败原文

`BUSY · Camera configuration is retained by active consumers`

这是配置所有权冲突，不是缺 camera.control 权限。详见[错误附录](errors.md#busy)。不能循环 initialize、加权限、调用模型释放或重启 Service 来假装旧消费者已释放。

离开页面和机械臂 arm.home 是两件事。只有成功的 navigation.showLauncher 返回及实际切页才能证明离开；独立 Local 会话可能返回 false，此时页面及配置仍保留。先确认正常关闭和收尾，再重新打开。当前无公开字母相机消费者释放入口，这是功能边界，不是用户漏配参数。
