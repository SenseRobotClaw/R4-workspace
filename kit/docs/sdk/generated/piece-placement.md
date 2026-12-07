# piece-placement 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/piece-placement.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `piecePlacement.getProfiles` | `piecePlacement.profiles` | `1.6` | `piece.placement` | `piece-placement` |
| `piecePlacement.getActiveJob` | `piecePlacement.activeJob` | `1.2` | `piece.placement` | `piece-placement` |
| `piecePlacement.submit` | `piecePlacement.submit` | `1.6` | `piece.placement` | `piece-placement` |
| `piecePlacement.start` | `piecePlacement.start` | `1.6` | `piece.placement` | `piece-placement` |
| `piecePlacement.plan` | `piecePlacement.plan` | `1.5` | `piece.placement` | `piece-placement` |
| `piecePlacement.advance` | `piecePlacement.advance` | `1.14` | `piece.placement` | `piece-placement` |
| `piecePlacement.getStatus` | `piecePlacement.status` | `1.11` | `piece.placement` | `piece-placement` |
| `piecePlacement.reconcile` | `piecePlacement.reconcile` | `1.2` | `piece.placement` | `piece-placement` |
| `piecePlacement.resume` | `piecePlacement.resume` | `1.2` | `piece.placement` | `piece-placement` |
| `piecePlacement.cancel` | `piecePlacement.cancel` | `1.5` | `piece.placement` | `piece-placement` |

```json
{
  "id": "piece-placement",
  "package": "sdk-plugin-piece-placement",
  "packageVersion": "0.3.0-r71",
  "minimumServiceVersion": "0.3.0-r78",
  "methods": [
    {
      "name": "piecePlacement.getProfiles",
      "operation": "read",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.profiles",
      "contractVersion": "1.6",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "piecePlacement.getActiveJob",
      "operation": "read",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.activeJob",
      "contractVersion": "1.2",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "piecePlacement.submit",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.submit",
      "contractVersion": "1.6",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "operation": "execute",
      "scopeLifecycle": "owned",
      "options": {
        "executionModes": [
          "default",
          "sequential"
        ],
        "sequentialGameTypes": [
          "chinese-chess"
        ],
        "readyPose": "joint-zero",
        "asyncControl": true,
        "previousJobPolicy": "reject-active-until-cancelled",
        "previousJobScope": "application-instance"
      },
      "lease": {
        "acquire": "jobId",
        "resource": "arm",
        "exclusive": true
      }
    },
    {
      "name": "piecePlacement.start",
      "operation": "execute",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.start",
      "contractVersion": "1.6",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "executionModes": [
          "default",
          "sequential"
        ],
        "sequentialGameTypes": [
          "chinese-chess"
        ],
        "scenarios": [
          "opening",
          "ending",
          "restore",
          "custom"
        ],
        "collaborationModes": [
          "robot-only",
          "human-machine"
        ],
        "asyncControl": true,
        "previousJobPolicy": "reject-active-until-cancelled",
        "previousJobScope": "application-instance"
      }
    },
    {
      "name": "piecePlacement.plan",
      "operation": "execute",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.plan",
      "contractVersion": "1.5",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "executesMotion": false,
        "maxSteps": 10
      }
    },
    {
      "name": "piecePlacement.advance",
      "operation": "execute",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.advance",
      "contractVersion": "1.14",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "executesMotion": true,
        "maxActions": 10,
        "parallelPlanning": true,
        "continuousPipeline": true,
        "runsUntilTerminal": true,
        "readyPose": "joint-zero",
        "stoneFeedback": "actual-grasp-results",
        "adaptiveBatch": true,
        "emptyPickInvalidatesBatch": true,
        "maxNoProgressObservations": 3,
        "inventoryMissingReason": "inventory-missing",
        "maxReobserveAttempts": 3,
        "reobserveReason": "vision-reobserve-required",
        "preserveBoardCalibration": true
      }
    },
    {
      "name": "piecePlacement.getStatus",
      "operation": "read",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.status",
      "contractVersion": "1.11",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "inventoryMissingReason": "inventory-missing",
        "reobserveReason": "vision-reobserve-required"
      }
    },
    {
      "name": "piecePlacement.reconcile",
      "operation": "execute",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.reconcile",
      "contractVersion": "1.2",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware"
    },
    {
      "name": "piecePlacement.resume",
      "operation": "execute",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.resume",
      "contractVersion": "1.2",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "asyncControl": true
      }
    },
    {
      "name": "piecePlacement.cancel",
      "operation": "control",
      "executionDomain": "piece-placement",
      "capability": "piecePlacement.cancel",
      "contractVersion": "1.5",
      "permission": "piece.placement",
      "resource": "piece-placement",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "asyncControl": true,
        "readyPose": "joint-zero"
      }
    }
  ],
  "events": [
    {
      "topic": "piece.placement.job",
      "role": "event.pieceplacement.publisher",
      "delivery": "scoped",
      "subscriptionPermission": "piece.placement",
      "payload": "object.v1"
    }
  ]
}
```
