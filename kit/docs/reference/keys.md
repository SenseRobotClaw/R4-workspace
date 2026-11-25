# 键与输入参考

物理按键、onKey 逻辑键、浏览器按键和注入工具分开表达。普通用户只需“按 OK/返回/Home”；Agent 按此页自行选择逻辑名和调试方式。真机实体键无反应时，先区分 onKey 与浏览器两条路径，见 [APP-003](../knowledge/app-runtime.md#app-003)。

| 物理键 | 逻辑键 onKey | 浏览器映射（由 App 处理） | simulate_key |
| --- | --- | --- | --- |
| OK | `Enter` | `Enter` | `E` |
| Home | `Home` | — | `M` |
| Back | `Back` | `Escape` / `Backspace` | `B` |
| 落子确认（设备提供时） | `PlaceConfirm` | — | 未核对 |
| 上 | `ArrowUp` | `ArrowUp` | 未核对，不猜测 |
| 下 | `ArrowDown` | `ArrowDown` | 未核对，不猜测 |
| 左 | `ArrowLeft` | `ArrowLeft` | 未核对，不猜测 |
| 右 | `ArrowRight` | `ArrowRight` | 未核对，不猜测 |

OK 不是回调字符串“OK”。Enter/Return 是 PC 键帽名称，Runtime 的 OK 回调使用 Enter。浏览器没有自动的 Home 导航保证；当前 Demo 的 DOM 键盘只映射 Enter、Escape、Backspace。某些 App 接受 Escape 作为返回别名，不改变设备 Back 的标准逻辑名。

`PlaceConfirm` 是参考 App 使用的可选逻辑键，用于提示或落子确认。不是所有设备都提供，也不是 SDK 的统一键名。App 必须在 `onKey` 中显式处理；没有该键的设备要保留 `Enter` 等价入口，不能把 `PlaceConfirm` 当成必然出现。

## 已核对的设备调试工具

simulate_key 是开发设备可选的系统工具，不是套件自带 CLI。与套件工具一致使用 adb shell；本开发机 exec-out 会报 `error: closed`。登录 banner 可能混入 stdout，解析时只取有效数据行。先只读确认设备已安装且目标会话正确；缺少工具不扫描、安装未知二进制，也不猜其他注入字符。

已获授权且 App 阶段允许时，Agent 可从工作区执行以下硬件调试命令；SERIAL 由设备发现取得，普通用户不必查技术标识：

```sh
adb -s SERIAL shell 'command -v simulate_key'
adb -s SERIAL shell 'simulate_key E'
adb -s SERIAL shell 'simulate_key M'
adb -s SERIAL shell 'simulate_key B'
```

E 和 M 已用于本 Demo 后续实机重跑/返回测试；B 的映射来自本次评审提供的开发设备约定，尚无本 Demo 的独立实体返回验收。输入可能触发真实机械动作，不能当只读命令或在 CI 自动执行。

showLauncher 返回 false 不是“已经退出”。App 应保持可见状态、允许合适的重试并说明未返回；需要 Launcher 登记时按正式交付处理，不能用按键注入补出一个不存在的根 Launcher。
