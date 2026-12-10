# vision-control 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/vision-control.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `visionControl.initialize` | `visionControl.initialize` | `1.0` | `vision.observe` | `camera` |
| `visionControl.classify` | `visionControl.classify` | `1.0` | `vision.observe` | `camera` |
| `visionControl.locate` | `visionControl.locate` | `1.0` | `vision.observe` | `camera` |
| `visionControl.observe` | `visionControl.observe` | `1.1` | `vision.observe` | `camera` |
| `visionControl.release` | `visionControl.release` | `1.0` | `vision.observe` | `camera` |
| `visionControl.moveResources` | `visionControl.moveResources` | `1.1` | `vision.observe` | `camera` |
| `visionControl.resolveCoordinates` | `visionControl.resolveCoordinates` | `1.1` | `vision.observe` | `camera` |

```json
{
  "id": "vision-control",
  "package": "sdk-plugin-vision-control",
  "packageVersion": "0.3.0-r17",
  "minimumServiceVersion": "0.3.0-r69",
  "methods": [
    {
      "name": "visionControl.initialize",
      "executionDomain": "camera",
      "capability": "visionControl.initialize",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "operation": "execute",
      "scopeLifecycle": "owned",
      "cleanupDependsOn": [
        "vision-chess",
        "camera-control"
      ],
      "options": {
        "profiles": [
          {
            "gameType": "chinese-chess",
            "profile": "chinese-chess",
            "rows": 10,
            "cols": 9
          },
          {
            "gameType": "go",
            "profile": "go-9",
            "rows": 9,
            "cols": 9
          },
          {
            "gameType": "go",
            "profile": "go-13",
            "rows": 13,
            "cols": 13
          },
          {
            "gameType": "go",
            "profile": "go-19",
            "rows": 19,
            "cols": 19
          },
          {
            "gameType": "gomoku",
            "profile": "gomoku-15",
            "rows": 15,
            "cols": 15
          },
          {
            "gameType": "gomoku",
            "profile": "gomoku-19",
            "rows": 19,
            "cols": 19
          },
          {
            "gameType": "chess",
            "profile": "chess",
            "rows": 8,
            "cols": 8
          },
          {
            "gameType": "international-draughts",
            "profile": "draughts-8",
            "rows": 8,
            "cols": 8
          },
          {
            "gameType": "international-draughts",
            "profile": "draughts-10",
            "rows": 10,
            "cols": 10
          }
        ],
        "lifecycle": "explicit-session"
      },
      "lease": {
        "acquire": "sessionId",
        "replace": true
      }
    },
    {
      "name": "visionControl.classify",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "visionControl.classify",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware"
    },
    {
      "name": "visionControl.locate",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "visionControl.locate",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware"
    },
    {
      "name": "visionControl.observe",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "visionControl.observe",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "includePieces": true,
        "maxPieces": 64,
        "pieceTuple": [
          "classId",
          "boardX",
          "boardY",
          "confidence"
        ],
        "pieceCoordinates": "same-detection-snapshot",
        "frame": "board",
        "unit": "grid"
      }
    },
    {
      "name": "visionControl.release",
      "operation": "release",
      "executionDomain": "camera",
      "capability": "visionControl.release",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "lease": {
        "release": "sessionId"
      }
    },
    {
      "name": "visionControl.moveResources",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "visionControl.moveResources",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "errorMappings": [
        {
          "matchCode": "UNAVAILABLE",
          "matchMessage": "No usable supply piece or discard slot",
          "code": "INVENTORY_MISSING",
          "reason": "NO_SUPPLY_PIECE",
          "operationOutcome": "not-started",
          "recoverable": true
        }
      ]
    },
    {
      "name": "visionControl.resolveCoordinates",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "visionControl.resolveCoordinates",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "profiles": "initialize.profiles",
        "inputFrame": "board",
        "outputFrame": "board",
        "unit": "grid",
        "maxQueries": 2,
        "actions": [
          "pick",
          "place"
        ],
        "preciseCoordinates": true,
        "integerFallback": false,
        "boardValidation": "observation-snapshot"
      }
    }
  ],
  "events": []
}
```
