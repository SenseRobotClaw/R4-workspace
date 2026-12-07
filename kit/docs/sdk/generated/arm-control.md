# arm-control 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/arm-control.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `arm.transferPiece` | `arm.pieceTransfer` | `1.3` | `arm.pieceTransfer` | `arm` |
| `arm.getStatus` | `arm.status` | `1.2` | `device.read` | `arm` |
| `arm.home` | `arm.home` | `1.4` | `arm.motion` | `arm` |
| `arm.resetJoint` | `arm.jointReset` | `1.2` | `arm.motion` | `arm` |
| `arm.moveTo` | `arm.move` | `1.9` | `arm.motion` | `arm` |
| `arm.confirmTransferRecovery` | `arm.transferRecovery` | `1.1` | `arm.motion` | `arm` |
| `arm.recoverEmptyPick` | `arm.emptyPickRecovery` | `1.2` | `arm.motion` | `arm` |
| `arm.setBoardMode` | `arm.boardMode` | `1.1` | `arm.motion` | `arm` |
| `arm.sudokuSupplyTransfer` | `arm.sudokuSupplyTransfer` | `1.8` | `arm.pieceTransfer` | `arm` |

```json
{
  "id": "arm-control",
  "package": "sdk-plugin-arm-control",
  "packageVersion": "0.3.0-r31",
  "minimumServiceVersion": "0.3.0-r78",
  "methods": [
    {
      "name": "arm.transferPiece",
      "operation": "execute",
      "executionDomain": "motion",
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 26,
          "code": "DEVICE_ERROR",
          "reason": "EMPTY_PICK",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 12,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8204,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8199,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ],
      "capability": "arm.pieceTransfer",
      "contractVersion": "1.3",
      "permission": "arm.pieceTransfer",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "frames": [
          "arm-world"
        ],
        "regions": [
          "board-interior",
          "discard-left"
        ],
        "unit": "mm",
        "verification": "required",
        "sourceRegions": [
          "board-interior",
          "discard-left"
        ],
        "retryPolicy": {
          "maxAttemptsPerMotion": 3,
          "owner": "mcu-control"
        },
        "emptyPick": {
          "nativeCode": 26,
          "armControlRetry": "none",
          "recovery": "home-reobserve-replan"
        }
      }
    },
    {
      "name": "arm.getStatus",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "arm.status",
      "contractVersion": "1.2",
      "permission": "device.read",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "internalCallable": true,
        "assistantTool": {
          "description": "读取机械臂状态、棋盘模式和位置",
          "input": {
            "type": "object",
            "additionalProperties": false
          },
          "result": {
            "type": "object"
          }
        }
      },
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 32,
          "code": "DEVICE_ERROR",
          "reason": "ARM_STATUS_UNREADABLE",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ]
    },
    {
      "name": "arm.home",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.home",
      "contractVersion": "1.4",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "internalCallable": true,
        "assistantTool": {
          "description": "在设备安全检查通过后执行一次机械臂回位；结果不明时不重发",
          "input": {
            "type": "object",
            "additionalProperties": false
          },
          "result": {
            "type": "object"
          }
        },
        "optionalOperationId": true,
        "completionEvidence": "arm.getStatus.lastHome",
        "obstructionRecovery": {
          "nativeCodes": [
            8199,
            8204
          ],
          "maxAttempts": 3
        }
      },
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 12,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8204,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8199,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ]
    },
    {
      "name": "arm.resetJoint",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.jointReset",
      "contractVersion": "1.2",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "purpose": "ready",
        "normalSequence": [
          "resetJoint"
        ],
        "failureRecoverySequence": [
          "reset",
          "getStatus",
          "resetJoint"
        ],
        "unit": "degree",
        "target": {
          "j1": 0.0,
          "j2": 0.0
        },
        "speed": 0,
        "retryPolicy": {
          "maxAttempts": 1,
          "owner": "mcu-control",
          "unknownOutcome": "stop"
        }
      },
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 12,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8204,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8199,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ]
    },
    {
      "name": "arm.moveTo",
      "operation": "execute",
      "executionDomain": "motion",
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 26,
          "code": "DEVICE_ERROR",
          "reason": "EMPTY_PICK",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 12,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8204,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8199,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ],
      "capability": "arm.move",
      "contractVersion": "1.9",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "frames": [
          "board",
          "capture-tray",
          "piece-box"
        ],
        "actions": [
          "move",
          "pick",
          "place"
        ],
        "speeds": [
          0,
          1,
          2,
          3,
          4,
          5,
          6,
          7,
          8,
          9,
          10,
          11,
          12,
          13,
          14,
          15,
          16
        ],
        "defaultSpeed": 0,
        "retryPolicy": {
          "maxAttempts": 3,
          "owner": "mcu-control",
          "actions": [
            "move",
            "pick",
            "place"
          ],
          "unknownOutcome": "stop"
        },
        "emptyPick": {
          "nativeCode": 26,
          "armControlRetry": "none",
          "recovery": "home-reobserve-replan"
        },
        "unit": "grid",
        "coordinatePolicy": "finite-raw",
        "captureTray": {
          "boardMode": 0,
          "actions": [
            "pick",
            "place"
          ],
          "placeHeight": 255
        }
      }
    },
    {
      "name": "arm.confirmTransferRecovery",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.transferRecovery",
      "contractVersion": "1.1",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "confirmation": "source-intact",
        "requiresHome": true
      }
    },
    {
      "name": "arm.recoverEmptyPick",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.emptyPickRecovery",
      "contractVersion": "1.2",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "nativeCode": 26,
        "verification": "native-empty-pick-code",
        "homes": false,
        "resetsJoint": true
      },
      "errorMappings": [
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_WAIT:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_WAIT",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_STATUS_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_STATUS_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "DEVICE_ERROR",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "BUSY",
          "matchPrefix": "ARM_RECOVERY_RESET_FAILED:",
          "code": "BUSY",
          "reason": "ARM_RECOVERY_RESET_FAILED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 12,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8204,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        },
        {
          "matchCode": "DEVICE_ERROR",
          "matchNativeCode": 8199,
          "code": "DEVICE_ERROR",
          "reason": "ARM_OBSTRUCTED",
          "operationOutcome": "unknown",
          "recoverable": true
        }
      ]
    },
    {
      "name": "arm.setBoardMode",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.boardMode",
      "contractVersion": "1.1",
      "permission": "arm.motion",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "modes": [
          0,
          1,
          2,
          3,
          4,
          5,
          6,
          7,
          8,
          9
        ],
        "movesArm": false,
        "confirmationRequired": true
      }
    },
    {
      "name": "arm.sudokuSupplyTransfer",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "arm.sudokuSupplyTransfer",
      "contractVersion": "1.8",
      "permission": "arm.pieceTransfer",
      "resource": "arm",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "boardModes": [
          1,
          7
        ],
        "sourceRegions": [
          "tray-controls",
          "tray-opposite-controls"
        ],
        "profileRequired": true,
        "sourceAreaPolicy": "fixed-roi-inset10mm-v1",
        "minimumMeasuredClearanceMm": 3,
        "trialActions": [
          "hover",
          "pick",
          "return",
          "place",
          "accept",
          "confirmRejectedHover",
          "recoverDropped"
        ],
        "productionAction": "transfer",
        "strokeUnit": "mcu-extent-not-mm",
        "automaticHome": false,
        "automaticRetry": false,
        "preflightFailureCode": "BUSY",
        "preflightFailureNoMotion": true,
        "maximumSourcePositionErrorMm": 1.5,
        "maximumOutwardOffsetMm": 0,
        "requiresCurrentSourceArea": true,
        "skipHighestPositionRoundTrip": true,
        "rejectedHoverNativeCode": 8,
        "rejectedHoverRecovery": true,
        "sourceCenterPolicy": "current-frame-no-fixed-offset",
        "strokeProfile": "native-move-tcp-v1",
        "highestStroke": 0,
        "pickStroke": 190,
        "trialStroke": 190,
        "boardStroke": 180,
        "returnStroke": 190,
        "sharedSupplyStroke": true,
        "droppedTargetRecovery": true,
        "droppedRecoveryRequiresFreshObservation": true,
        "preparationHome": false,
        "preparationReady": true,
        "nativeResultOnly": true,
        "rejectedHoverVerification": "operator-confirmed-rejected-hover",
        "droppedTargetVerification": "visual-confirmed-ready",
        "droppedRecoveryRequiresVisualVerified": true,
        "droppedRecoveryRequiresOperatorConfirmed": true
      }
    }
  ],
  "events": []
}
```
