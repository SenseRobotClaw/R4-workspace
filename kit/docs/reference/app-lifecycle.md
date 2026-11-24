# 页面、显示与媒体生命周期

硬件资源的所有权见[资源生命周期](lifecycle.md)。

## 页面任务域与 AppLifecycle

`app-lifecycle.js` 管理页面调用域、计时器、监听器和前后台代次。它不管理相机、机械臂或音频的硬件资源；页面任务清理不能代替硬件释放。

连接：

- `AppLifecycle.connect({ onKey, onState, onLifecycle })` 包装 `DeviceSdk.connect`，返回 SDK。
- `onState` 的常用状态为 `ready`、`foreground`、`background`、`shutdown`；框架同时兼容 `active`、`inactive`、`stopping`、`stopped`。
- `onLifecycle(state, lifecycle)` 同时取得状态和页面任务域。
- 旧代码的 `AppLifecycle.notify(state)` 只用于自定义接线，不替代 `connect` 的 `onState`。

页面任务 API：

| API | 用途 | 清理时机 |
| --- | --- | --- |
| `page().timeout` / `clearTimeout` | 一次性计时 | 页面销毁时统一清理 |
| `page().interval` / `clearInterval` | 周期任务 | 页面销毁时统一清理 |
| `page().animationFrame` / `cancelAnimationFrame` | 帧任务 | 页面销毁时统一清理 |
| `page().listen(target, event, handler, options)` | 登记监听器 | 页面销毁时统一移除 |
| `page().generation()` / `isCurrent(value)` | 前后台/授权代次 | 代次变化后旧值失效 |
| `page().onDispose(handler)` | 收尾回调 | 页面销毁时调用 |
| `page().transition(state)` / `dispose(reason)` | 高级接线 | 只由页面所有者调用 |

规则：

1. `background` 会增加代次，但不会自动清除已登记的计时器。延迟回调必须用 `isCurrent(generation)` 或业务授权代次判断，不能默认回调仍属于当前页面。
2. `shutdown`、`stopped` 和 `pagehide` 会销毁页面任务域，清理计时器、监听器和 `onDispose` 回调。
3. 页面销毁后，非 `persistentData`、非 `release`、非 `control` 的 SDK 调用会被拒绝，外层为 `UNAVAILABLE`，原文为 `App lifecycle is closed`，`detail.reason` 为 `APP_SCOPE_CLOSED`。
4. 页面关闭不会取消已经发出的设备动作。机械臂、音频和存储仍按各自契约保留结果或未知。
5. `page()` 是页面级单例；不要为每个组件新建独立任务域，否则销毁顺序和代次会分裂。

## 显示信息与安全区

`display.getInfo()` 返回逻辑尺寸、像素尺寸、旋转、像素比和安全区。参考 App 在连接后读取一次，把安全区写入 CSS 变量：

```js
const display = await sdk.display.getInfo();
const root = document.documentElement.style;
root.setProperty("--safe-top", `${display.safeArea.top}px`);
root.setProperty("--safe-right", `${display.safeArea.right}px`);
root.setProperty("--safe-bottom", `${display.safeArea.bottom}px`);
root.setProperty("--safe-left", `${display.safeArea.left}px`);
```

规则：

- 只有 `display.info` 可用时才调用；旧宿主或 Remote 可能没有该能力，失败时用 CSS 自适应，不阻塞主流程。
- 不要写死 `1280×720` 或旋转角度；以 `rotation` 和实际布局验收为准。
- 安全区会在不同设备、旋转和全屏状态下变化；回到前台或显示配置变化时重新读取。
- 全屏、横屏和安全区是设备配置，不是 App 可以自行假设的常量。
- 页面布局应同时检查逻辑尺寸、像素比和安全区；只检查 CSS 视口可能漏掉实体屏幕的安全边。

## 音频、存储与语音助手的生命周期

| 能力 | 生命周期要点 | 不能推断 |
| --- | --- | --- |
| `audio.play` | 单条活动播放；提交后用 `audio.getStatus` 查询；页面失活后不发新播放 | 提交回执、页面关闭或 `audio.stopPlayback` 都不证明自然播完 |
| `audio.getStatus` | 轮询同一 `playbackId`，确认 `idle` 和 `completed` | 超时、后台、身份不匹配时结果是未知，不自动补播 |
| `storage.getRecord` / `putRecord` | 持久数据；读改写使用乐观修订；写后读回 | 写入响应丢失不等于写入失败，不能直接覆盖 |
| 语音助手 | 连接后注册；页面切换或 `pagehide` 时注销；在 `deadlineMs` 内回复 | 处理器超时或页面离开不代表平台已取消语音请求 |

音频结果未知时，由成人现场确认音频空闲后再解除锁止。存储写入失败或超时先重读；语音处理器不直接调用 TTS，只返回 `say`。

## App Shell

模板中的 `app-shell.js` 复用 `AppLifecycle` 的连接与页面任务域。可用 `setSafeArea` 将已读取的显示安全区写入 CSS 变量，或用 `showError` 更新状态栏。是否标记结果未知由调用方根据请求是否已发出和相关契约决定。Shell 不获取设备权限，也不发送恢复动作。
