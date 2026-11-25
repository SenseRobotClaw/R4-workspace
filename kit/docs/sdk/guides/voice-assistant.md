# 语音助手指令接入

**契约**：宿主协议，非插件契约。

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收实际语音指令、回复和会话收尾。

适用：希望用户按住按钮或直接说话触发 App 内只读提示、查询或轻量操作的游戏类 App。完整案例见 [Word Games 案例](../../case-studies/word-games.md)。

语音识别、意图匹配和语音播报由平台语音助手负责。App 只声明可接收的指令、注册处理函数，并用 `say` 返回要播报的文字。App 不直接调用 TTS，也不把完整答案塞进 `say`。

本文来自参考 App 完整 Word Games（见 [案例](../../case-studies/word-games.md)） 的 `assistant.json`、`assistant-client.js`、`voice-assistant.ts` 和 `wordgames.hint`。这是**宿主协议**，不是 193 个插件方法中的一项；接入前必须确认当前平台提供 `AssistantClient`。

## 1. 文件与加载顺序

| 文件 | 作用 | 是否进入运行包 |
| --- | --- | --- |
| `assistant.json` | 指令目录：名称、标题、说明、超时 | 是 |
| `assistant-client.js` | 共享客户端：监听事件、路由、回复 | 是 |
| App 代码 | 注册处理函数、检查页面状态、返回 `say` | 是 |

参考 `index.html` 的顺序：

```html
<script src="./sdk.js"></script>
<script src="./assistant-client.js"></script>
<script type="module" src="/src/main.js"></script>
```

`assistant-client.js` 必须在 `sdk.js` 之后、App 入口之前加载。当前套件的 `r4-app.py` 只复制 `sdk.js` 和 `app-lifecycle.js`，并要求入口引用它们；它不会复制或注入助手客户端。如果宿主没有提供，App 要自己随包携带并列入 `include`。

## 2. 指令目录

`assistant.json` 参考结构：

```json
{
  "schemaVersion": 1,
  "appId": "word-games",
  "description": "用实体字母和机器人玩英语拼词，练习单词、查看中文线索，想学英语或玩拼字游戏时打开",
  "commands": [
    {
      "name": "wordgames.hint",
      "title": "获取拼词提示",
      "description": "根据当前棋盘字母给玩家一个拼词提示，例如“提示一下”“给我一点提示”。不提交答案或移动字母。",
      "timeoutMs": 15000
    }
  ]
}
```

规则：

- `appId` 必须与 `app.json` 的 `id` 一致。
- `schemaVersion` 当前为 `1`。
- 指令名使用 App 自己的命名空间，例如 `<app>.<action>`；不要占用其他 App 的名字。
- `timeoutMs` 是本次指令的预算，处理器必须在预算内回复。
- `description` 要描述用户会怎么说，不要写成实现说明。

## 3. 事件与回复协议

平台派发 `assistant-command` 事件，`detail` 结构：

```js
{
  id: "32 位十六进制字符串",
  name: "wordgames.hint",
  payload: { /* 可选对象 */ },
  deadlineMs: 15000
}
```

`assistant-client.js` 的职责：

1. 校验 `id` 和 `name`。
2. 找同名处理器；没有处理器时回复 `NO_HANDLER`。
3. 调用处理器，并把返回值规范化为：
   ```js
   { status: "ok" | "failed" | "rejected", say?: string, error?: string }
   ```
4. 通过 `sdk.invoke("assistant.result", { id, status, say, error })` 回复。
5. 同一个 `id` 只回复一次。

约束：

- `say` 最多 200 字符；为空时不播报。
- `error` 必须是大写标识，最长 40 字符，例如 `BUSY`、`TIMEOUT`、`NOT_PLAYING`。
- `status` 不是三者之一时按 `failed` 处理。
- 事件格式不合法时直接忽略，不回复。
- 处理器抛错时，客户端回复 `failed`；`error` 取异常上的 `code`，没有则回 `FAILED`。
- 没有处理器时回 `rejected` + `NO_HANDLER`。

## 4. 处理器规则

参考实现：

```js
if (!window.AssistantClient) return;

const assistant = window.AssistantClient.create({
  invoke: (method, params) => sdk.invoke(method, params),
});

assistant.register("wordgames.hint", async (_payload, info) => {
  if (!isForeground()) {
    return { status: "rejected", error: "NOT_FOREGROUND", say: "请回到游戏后再试。" };
  }
  if (!currentGame) {
    return { status: "rejected", error: "NOT_PLAYING", say: "请先进入游戏，再让我提示。" };
  }
  const result = await currentGame.requestHint(info.deadlineMs);
  return { status: "ok", say: result.say };
});

AppLifecycle.page().listen(window, "pagehide", () => assistant.dispose(), { once: true });
```

处理器必须：

- 检查页面在前台，且当前页面确实支持该指令。
- 检查是否已有同类请求在途；忙碌时回 `rejected` + `BUSY`。
- 在 `deadlineMs` 内完成；超时回 `TIMEOUT`，并丢弃迟到结果。
- 只做只读观察或用户已授权的轻量动作；不要在处理器里直接发机械动作。
- 不直接调用 TTS；只返回 `say`。
- 页面切换、游戏结束或组件销毁时注销处理器；旧组件的清理不能撤掉新组件的处理器。
- 重新注册时使用新的处理器对象；不要保留旧页面闭包。

## 5. 权限与宿主

- 语音识别、意图匹配和播报由平台负责，App 不需要额外声明 `tts.speak`。
- 处理器内部调用 SDK 时，仍按实际方法声明权限；例如观察棋盘需要 `vision.observe`。
- 参考 App 要求 `dev_assistant` 平台基线，并从 Launcher 打开；直接以 `--app-dir` 启动不支持语音助手。
- `assistant.result` 不在当前 `kit/sdk/capabilities.json` 的方法列表中；它不是插件方法，而是宿主提供的页面协议。没有助手脚本或宿主不支持时，App 必须正常降级，不能阻塞主流程。

## 6. 当前套件的接入缺口

| 缺口 | 影响 | 当前做法 |
| --- | --- | --- |
| 未随附 `assistant-client.js` | App 不能直接 `window.AssistantClient.create` | 由平台提供共享资源，或把客户端随 App 携带并列入 `include` |
| `r4-app.py` 不支持 `sharedAssets` | 参考 App 的 `app-package.json` 会被拒绝 | 不要照搬；把共享脚本复制到 App 目录 |
| `assistant.json` 不被 `r4 check` 校验 | 指令目录错误可能到设备才暴露 | 本地加 JSON 校验；核对 `appId`、`schemaVersion`、命令名和超时 |
| `assistant.result` 不在能力目录 | `getCapabilities` 无法判断语音助手是否可用 | 以宿主是否注入 `window.AssistantClient` 为准，并保留降级路径 |

## 7. 最小验收

- 本地：JSON 可解析；命令名与处理器一致；没有处理器时回 `NO_HANDLER`；前台/后台、忙碌、超时、页面切换都有用例。
- 设备：从 Launcher 打开；真实说出触发词；确认只播报 `say`，不泄露完整答案；确认同一 `id` 只回复一次。
- 降级：没有 `window.AssistantClient` 时，App 的按钮和键盘入口仍然可用。
- 不要用主机单测证明麦克风、唤醒、意图匹配或扬声器效果；这些必须设备现场验收。
