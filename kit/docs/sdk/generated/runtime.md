# Runtime Web 边界

GENERATED：图片地址、错误与 schema 覆盖范围以锁定平台契约为准。

```json
{
  "schemaVersion": 1,
  "methods": {
    "device.getCapabilities": {
      "name": "device.getCapabilities",
      "provider": "runtime",
      "operation": "read"
    },
    "display.getInfo": {
      "name": "display.getInfo",
      "provider": "runtime",
      "operation": "read"
    }
  },
  "resources": {
    "image": {
      "type": "object",
      "required": [
        "id",
        "uri",
        "mimeType",
        "size",
        "width",
        "height"
      ],
      "properties": {
        "id": {
          "type": "string"
        },
        "uri": {
          "type": "string",
          "format": "uri-reference",
          "description": "不透明地址；Local 为当前 App 同源的 /_sdk/images/<uuid>.jpg 或 .png，Remote 为适配器同源资源地址。直接赋给 img.src；不得推断文件路径、要求包含 resource.id 或要求 file: 协议。"
        },
        "mimeType": {
          "enum": [
            "image/jpeg",
            "image/png"
          ]
        },
        "size": {
          "type": "integer",
          "minimum": 1
        },
        "width": {
          "type": "integer",
          "minimum": 1
        },
        "height": {
          "type": "integer",
          "minimum": 1
        }
      },
      "lifetime": "绑定当前 App 实例；切换或销毁后撤销，不能跨实例保存复用"
    }
  },
  "errors": {
    "structure": [
      "code",
      "message",
      "details"
    ],
    "unknownOutcome": "超时、断线不证明副作用未执行，不得据此重发硬件操作"
  },
  "schemaCoverage": {
    "pluginRequestsAndResults": "未建模；不得将 JsonObject 当作精确字段契约",
    "runtimeMethods": "仅冻结现有方法声明；响应字段仍需后续契约提案补齐"
  },
  "sdkFunctions": {
    "isImageUri": {
      "sdkMinimum": "2.2.0",
      "input": [
        "uri:string",
        "baseUri?:string"
      ],
      "output": "boolean",
      "semantics": "只允许同源HTTP(S)或根相对Web URI；拒绝file/data/javascript/跨源/凭据/控制字符。URI不要求包含resource.id，也不推断文件路径。"
    }
  }
}
```
