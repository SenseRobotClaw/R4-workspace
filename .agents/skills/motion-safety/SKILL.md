---
name: motion-safety
description: 审查机械臂步骤的设备守卫与恢复边界
---

# 审查机械臂步骤的设备守卫与恢复边界

先读[动作安全](../../../kit/docs/reference/motion-safety.md)及[生命周期](../../../kit/docs/reference/lifecycle.md)。每步核对设备公告、配套坐标系、状态及可用限制。资料不足时保留缺项，停止构造物理参数。

运行 `node --test kit/tests/js/motion.test.cjs` 验证守卫、超时及停止后不追加请求。物理停止、急停、资源释放和真机复核仅在已有设备授权范围执行。
