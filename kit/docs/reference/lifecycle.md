# 资源生命周期与重复调用

这是锁定 API 的配套行为注释，不是手工改写生成契约。依据为当前 camera-control 的托管会话检查、vision-observe 的同配置会话复用，以及 App 后续同页重跑的实机记录。换平台版本时重新核对。

**负面规则：同一页面不要在字母观察之后重新执行棋盘 initialize。** 字母观察成功后会保留相机配置；公开 API 没有“释放字母观察消费者的相机配置”入口。visionControl.release 只释放自己的视觉会话，不释放另一个消费者。vision.releaseModel 释放模型，不是释放相机配置。

| 方法 | 资源与生命周期 | 同页能否重复 | 失败后如何判断 |
| --- | --- | --- | --- |
| visionControl.initialize | camera；创建视觉会话直到 release/页面调用域收尾 | 没有其他不兼容消费者时按会话协议；字母观察已保留另一配置后拒绝 | BUSY 拒绝不创建本次新会话；旧消费者仍在。其他错误按实际 sessionId、释放回执与资源账本判断，不能一律认定“可重试” |
| visionControl.classify / locate | 所属视觉 session | 按有效会话协议调用；本 Demo 的一次准备各调用一次 | 保留失败阶段并释放已创建会话；不循环定位 |
| visionControl.release | 指定视觉 session 的所有权 | 只释放自己持有的会话 | 未确认释放时停止后续配置；不代表所有相机消费者已关闭 |
| vision.observeLetters | camera；消费者保留同一页面调用域中的配置 | 是，同配置复用；每次重新观察和分页 | 成功后配置保留。失败是否清理按具体回执与资源账本确认，不用错误推断全局释放 |
| vision.getObservationPage / getObservationPreview | 当前观察快照 | 在快照有效期内可读取 | 过期只说明该快照不可用；不能自行重拍来冒充旧观察 |
| arm.home | arm；单次调用 | 上一次完成且状态允许时可再次调用 | completed:true 是回执；超时或断线保留未知，不自动重放 |
| mcu.moveTcp / servo / cap | 单次动作；吸取开启是持续物理效果 | 串行、状态允许且业务阶段正确时可调用 | API 调用返回不自动撤销物理效果；持牌或泵开启后失败不得假定已清理 |

## 页面结构

```mermaid
flowchart LR
    A[新页面调用域] --> B[棋盘准备一次并释放其会话]
    B --> C[字母观察保留相机配置]
    C --> D[同页重跑 Home与新观察]
    D --> C
    C --> E[正常关闭页面并确认资源收尾]
    E --> A
```

同页重跑复用的是已经核对的棋盘准备结果，不是来源点、观察 ID 或旧计划。棋盘、几何或设备代次改变时，须结束当前页面并确认资源收尾，再在新页面重新准备；不能仅将 preparedBoard 变量清空。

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

## 可搜索的失败原文

`BUSY · Camera configuration is retained by active consumers`

这是配置所有权冲突，不是缺 camera.control 权限。详见[错误附录](errors.md#busy)。不能循环 initialize、加权限、调用模型释放或重启 Service 来假装旧消费者已释放。

离开页面和机械臂 arm.home 是两件事。只有成功的 navigation.showLauncher 返回及实际切页才能证明离开；独立 Local 会话可能返回 false，此时页面及配置仍保留。先确认正常关闭和收尾，再重新打开。当前无公开字母相机消费者释放入口，这是功能边界，不是用户漏配参数。
