> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# 悔棋契约与实体恢复

对应 REQ-PC-013。`game-engine r23` 提供 `game.undo(sessionId, expectedRevision, plies)`：仅在稳定回合按已确认原始动作历史重放后截断分支，返回目标 `position`、`nextTurn`、新 `revision` 与剩余 `plies`。它不移动机械臂，也不提供 redo。

App 默认在机器人已应手后撤销一回合（两 ply；首回合仅一 ply）。调用前必须停止新走子并视觉确认实体盘等于当前已确认局面；调用后提交 `piecePlacement.submit(..., scenario:"restore")`，再视觉核验目标局面。`undo` 是 App 事务语义，摆棋插件复用公开的 `restore` 枚举。摆棋或核验失败时逻辑局面已经切到目标，App 保持锁止，禁止再次 undo、继续行棋或假定实体盘已恢复。

围棋 pass/提子/劫争、国象特殊走法、国跳连跳均由引擎的原始动作历史重放；国跳连跳是一个 ply。Home 或服务异常时不承诺中局恢复，须先进行实体盘与资源对账。
