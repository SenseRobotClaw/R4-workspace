# 权限查询

从 [SDK 方法索引](../sdk/api-index.md)按方法查 `permission`。权限出自锁定[能力目录](../../sdk/capabilities.json)，方法存在仍需核对实际设备公告。Runtime 的连接、按键与显示权限另查 [Runtime 参考](../sdk/generated/runtime.md)和[模板清单](../../templates/static-app/web-app-template/app.json)。

在 `app.json.permissions` 中声明实际调用所需的最小权限。连接后核对能力项、动作和选项。纯页面功能可以保留空数组。

## Runtime 与框架

| 方法或入口 | 权限或宿主条件 |
| --- | --- |
| `device.getCapabilities()` | `device.read` |
| `display.getInfo()` | `display.read` |
| `sdk.navigation.showLauncher()` | 由宿主导航桥处理，无独立插件权限。核对返回值与实际切页。 |
| `AppLifecycle.connect()` / `page()` | 页面框架入口，无独立清单权限。回调消费实体键时声明 `input.keys`，业务 SDK 调用仍按各自方法授权。见[页面生命周期](app-lifecycle.md)。 |
| `assistant.result` | 宿主协议。依赖宿主提供助手接线和本次请求身份，插件目录无对应权限条目。见[语音助手](../sdk/guides/voice-assistant.md)。 |
