# mcu-control 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/mcu-control.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `mcu.getLibVersion` | `mcu.getLibVersion` | `1.0` | `mcu.read` | `mcu` |
| `mcu.customCmd` | `mcu.customCmd` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.getStatus` | `mcu.getStatus` | `1.0` | `mcu.read` | `mcu` |
| `mcu.getCaliOffset` | `mcu.getCaliOffset` | `1.0` | `mcu.read` | `mcu` |
| `mcu.getTcp` | `mcu.getTcp` | `1.0` | `mcu.read` | `mcu` |
| `mcu.getJoint` | `mcu.getJoint` | `1.0` | `mcu.read` | `mcu` |
| `mcu.moveTcp` | `mcu.moveTcp` | `1.4` | `mcu.control` | `mcu` |
| `mcu.moveJoint` | `mcu.moveJoint` | `1.3` | `mcu.control` | `mcu` |
| `mcu.moveHome` | `mcu.moveHome` | `1.3` | `mcu.control` | `mcu` |
| `mcu.servo` | `mcu.servo` | `1.0` | `mcu.control` | `mcu` |
| `mcu.cap` | `mcu.cap` | `1.0` | `mcu.control` | `mcu` |
| `mcu.moveLine` | `mcu.moveLine` | `1.3` | `mcu.control` | `mcu` |
| `mcu.moveJointSpd` | `mcu.moveJointSpd` | `1.0` | `mcu.control` | `mcu` |
| `mcu.encCali` | `mcu.encCali` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.setArmKeepEnable` | `mcu.setArmKeepEnable` | `1.0` | `mcu.control` | `mcu` |
| `mcu.setTypeMode` | `mcu.setTypeMode` | `1.0` | `mcu.control` | `mcu` |
| `mcu.getTypeMode` | `mcu.getTypeMode` | `1.0` | `mcu.read` | `mcu` |
| `mcu.setArmParam` | `mcu.setArmParam` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.setMotCurCfg` | `mcu.setMotCurCfg` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.setServoMoveParam` | `mcu.setServoMoveParam` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.setCatcherOffset` | `mcu.setCatcherOffset` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.autoServo` | `mcu.autoServo` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.pumpEnable` | `mcu.pumpEnable` | `1.0` | `mcu.control` | `mcu` |
| `mcu.valveEnable` | `mcu.valveEnable` | `1.0` | `mcu.control` | `mcu` |
| `mcu.pieceDetectEnable` | `mcu.pieceDetectEnable` | `1.0` | `mcu.control` | `mcu` |
| `mcu.getPieceStatus` | `mcu.getPieceStatus` | `1.0` | `mcu.read` | `mcu` |
| `mcu.getPieceAdcRec` | `mcu.getPieceAdcRec` | `1.0` | `mcu.read` | `mcu` |
| `mcu.cmdInsp` | `mcu.cmdInsp` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.moveServoAngle` | `mcu.moveServoAngle` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.getAdc` | `mcu.getAdc` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.getVersion` | `mcu.getVersion` | `1.0` | `mcu.read` | `mcu` |
| `mcu.powerOff` | `mcu.powerOff` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.powerOn` | `mcu.powerOn` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.reset` | `mcu.reset` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.getKeyStatus` | `mcu.getKeyStatus` | `1.0` | `mcu.read` | `mcu` |
| `mcu.setLed` | `mcu.setLed` | `1.0` | `mcu.control` | `mcu` |
| `mcu.readLed` | `mcu.readLed` | `1.0` | `mcu.read` | `mcu` |
| `mcu.cfgCali` | `mcu.cfgCali` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.cfgPosInit` | `mcu.cfgPosInit` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.cfgInit` | `mcu.cfgInit` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.readCfg` | `mcu.readCfg` | `1.0` | `mcu.read` | `mcu` |
| `mcu.otaGetBootVersion` | `mcu.otaGetBootVersion` | `1.0` | `mcu.maintenance` | `mcu` |
| `mcu.otaGetStatus` | `mcu.otaGetStatus` | `1.0` | `mcu.maintenance` | `mcu` |

```json
{
  "id": "mcu-control",
  "package": "sdk-plugin-mcu-control",
  "packageVersion": "0.3.0-r43",
  "minimumServiceVersion": "0.3.0-r78",
  "methods": [
    {
      "name": "mcu.getLibVersion",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getLibVersion",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.customCmd",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.customCmd",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.getStatus",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getStatus",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.getCaliOffset",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getCaliOffset",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.getTcp",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getTcp",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.getJoint",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getJoint",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.moveTcp",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveTcp",
      "contractVersion": "1.4",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "maxAttempts": 3,
        "recoveryPose": "joint-zero",
        "automaticHome": false,
        "emptyPickPolicy": "return",
        "retryOwner": "mcu-control",
        "unknownOutcome": "stop"
      },
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.moveJoint",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveJoint",
      "contractVersion": "1.3",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "maxAttempts": 3,
        "recoveryPose": "joint-zero",
        "automaticHome": false,
        "retryOwner": "mcu-control",
        "unknownOutcome": "stop"
      },
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.moveHome",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveHome",
      "contractVersion": "1.3",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "maxAttempts": 3,
        "retryOwner": "mcu-control"
      },
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.servo",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.servo",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.cap",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.cap",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.moveLine",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveLine",
      "contractVersion": "1.3",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "maxAttempts": 3,
        "recoveryPose": "joint-zero",
        "automaticHome": false,
        "retryOwner": "mcu-control",
        "unknownOutcome": "stop"
      },
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.moveJointSpd",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveJointSpd",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.encCali",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.encCali",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.setArmKeepEnable",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setArmKeepEnable",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.setTypeMode",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setTypeMode",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.getTypeMode",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getTypeMode",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.setArmParam",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setArmParam",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.setMotCurCfg",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setMotCurCfg",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.setServoMoveParam",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setServoMoveParam",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.setCatcherOffset",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setCatcherOffset",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.autoServo",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.autoServo",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.pumpEnable",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.pumpEnable",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.valveEnable",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.valveEnable",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.pieceDetectEnable",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.pieceDetectEnable",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.getPieceStatus",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getPieceStatus",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.getPieceAdcRec",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getPieceAdcRec",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.cmdInsp",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.cmdInsp",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.moveServoAngle",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.moveServoAngle",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.getAdc",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getAdc",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "gate": "SDK_MCU_MAINTENANCE"
    },
    {
      "name": "mcu.getVersion",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getVersion",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.powerOff",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.powerOff",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.powerOn",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.powerOn",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.reset",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.reset",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.getKeyStatus",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.getKeyStatus",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.setLed",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.setLed",
      "contractVersion": "1.0",
      "permission": "mcu.control",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware"
    },
    {
      "name": "mcu.readLed",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.readLed",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.cfgCali",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.cfgCali",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.cfgPosInit",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.cfgPosInit",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.cfgInit",
      "operation": "execute",
      "executionDomain": "motion",
      "capability": "mcu.cfgInit",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "gate": "SDK_MCU_MAINTENANCE",
      "resourceClaim": "arm"
    },
    {
      "name": "mcu.readCfg",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.readCfg",
      "contractVersion": "1.0",
      "permission": "mcu.read",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "mcu.otaGetBootVersion",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.otaGetBootVersion",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "gate": "SDK_MCU_MAINTENANCE"
    },
    {
      "name": "mcu.otaGetStatus",
      "operation": "read",
      "executionDomain": "motion",
      "capability": "mcu.otaGetStatus",
      "contractVersion": "1.0",
      "permission": "mcu.maintenance",
      "resource": "mcu",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "gate": "SDK_MCU_MAINTENANCE"
    }
  ],
  "events": [
    {
      "topic": "input.key",
      "role": "event.input.publisher",
      "delivery": "input",
      "payload": "input.key.v1"
    },
    {
      "topic": "input.system.capture",
      "role": "event.systemcapture.publisher",
      "delivery": "system-capture",
      "payload": "empty.v1"
    }
  ]
}
```
