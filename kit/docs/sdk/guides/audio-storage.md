# 离线音频与 App 私有存储

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.14.0）。

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收实际出声与设备上的数据读回。

适用：需要播报离线词音、提示音，或保存学习进度、设置和统计的游戏类 App。完整案例见 [Word Games 案例](../../case-studies/word-games.md)。

本文分为音频和存储两部分。两者都不产生机械动作，但都可能出现“请求已发出、结果未确认”的情况。参考实现来自 完整 Word Games（见 [案例](../../case-studies/word-games.md)）；字段形状属于参考，实际设备以能力公告和返回值为准。

设备提示音优先使用 SDK 的 `audio.play`。浏览器预览通过后，仍需在目标设备验证播放。番茄钟使用 Web Audio 时出现的渲染进程退出及其复现范围见 [APP-004](../../knowledge/app-runtime.md#app-004)。

## 一、离线音频

### 1. 权限与能力

| 用途 | 方法 | 权限 | 能力 |
| --- | --- | --- | --- |
| 提交播放 | `audio.play` | `audio.play` | `audio.play` |
| 查询播放状态 | `audio.getStatus` | `audio.read` | `audio.status` |
| 停止播放（可选） | `audio.stopPlayback` | `audio.play` | `audio.stopPlayback` |

只声明 `audio.play` 不够。要确认“自然播放完成”，必须同时有 `audio.read` 和 `audio.status`。

### 2. 资源约束

| 项目 | 参考约束 |
| --- | --- |
| 路径前缀 | `audio/` |
| 后缀 | `.wav`、`.mp3` |
| 单文件大小 | 最大 1 MiB |
| 最长时长 | 30 秒 |
| WAV 格式 | PCM16、单声道、16 kHz |
| MP3 格式 | 设备转 PCM16、单声道、16 kHz |
| 默认音量 | 0.5 |
| 音量范围 | 0–1，按次增益 |
| 并发模型 | 单条活动播放 |

参考 App 使用 `app:///apps/<app-id>/audio/<file>` 形式的 URI。实际 URI 由设备、打包目录和插件规则决定；不要根据 URI 推断文件路径，也不要用网络地址或 `file:`。

### 3. 提交不等于完成

`audio.play` 只提交播放任务：

```js
const started = await sdk.audio.play({ uri, volume: 0.8 });
if (started?.state !== "playing" || !started.playbackId) {
  throw new Error("播放提交结果无法确认");
}
```

随后轮询同一 `playbackId`：

```js
const deadline = Date.now() + 35000;
while (Date.now() <= deadline) {
  const status = await sdk.audio.getStatus({});
  if (status?.state === "idle") {
    if (status.lastPlayback?.id === started.playbackId
      && status.lastPlayback.outcome === "completed") {
      return { completed: true };
    }
    throw new Error("本次播放未自然完成；不自动补播");
  }
  if (status?.state !== "playing"
    || status.active?.type !== "playback"
    || status.active.id !== started.playbackId) {
    throw new Error("播放身份或状态无法确认");
  }
  await new Promise((resolve) => AppLifecycle.page().timeout(resolve, 150));
}
throw new Error("等待播放完成超时；不自动补播");
```

完成判据必须同时满足：

1. `state === "idle"`。
2. `lastPlayback.id === playbackId`。
3. `lastPlayback.outcome === "completed"`。

任何一条不满足，都不能报告“播放完成”。`audio.stopPlayback` 是主动停止，不是自然完成；停止回执不能当成播完。

### 4. 串行与结果未知

- 同一时间只允许一条播放。新请求在上一请求完成前应排队或拒绝，不能重叠。
- 相同内容可以共用同一个在途任务，避免重复播放。
- 超时、后台、页面切换、身份不匹配都保留为**结果未知**。
- 结果未知时不要自动补播；由成人现场确认音频已经空闲，再显式解除锁止。
- 取消只对尚未开始的队列项有效；已经开始播放的条目不能被“取消”回执证明已停止。
- 页面关闭、返回 Launcher、暂停或重新打开都不能证明播放已结束。

### 5. 打包

- 音频文件必须在 `r4.config.json` 的 `include` 中声明。当前套件的 `include` 是精确路径，不支持 `audio/**` 通配符。
- 文件多时先生成精确清单，再由构建步骤写入配置；不要依赖运行时的目录扫描。
- 不要把 MP3 再压成低质量二次压缩；参考 App 直接生成 16 kHz、单声道、32 kbps MP3。
- 构建后核对文件存在、数量、大小、格式头、哈希和清单映射；播放成功与音量效果仍需设备验收。

## 二、App 私有存储

### 1. 权限与能力

| 用途 | 方法 | 权限 | 能力 |
| --- | --- | --- | --- |
| 读记录 | `storage.getRecord` | `storage.read` | `storage.recordRead` |
| 写记录 | `storage.putRecord` | `storage.write` | `storage.recordWrite` |
| 删除记录（可选） | `storage.deleteRecord` | `storage.write` | `storage.recordDelete` |
| 列记录（可选） | `storage.listRecords` | `storage.read` | `storage.recordList` |

存储是 App 私有数据，不会跨 App 共享。不要把设备序列号、密钥或用户隐私写入记录。

### 2. 记录与修订

参考返回形状：

```js
// getRecord
{ found: true, revision: 3, value: { version: 1, /* ... */ } }
{ found: false, revision: 0 }

// putRecord(key, expectedRevision, value)
{ revision: 4 }
```

规则：

- `found:false` 且 `revision:0` 表示新记录，可以直接创建。
- `found:true` 时 `revision` 是当前版本，必须大于 0。
- 写入时传入读取到的 `expectedRevision`；成功返回的 `revision` 应为旧值 + 1。
- 写入是乐观修订：版本不一致时拒绝，不会静默覆盖。
- 记录上限参考 64 KiB；超过时拆分或改用会话/事件接口。
- 写入响应丢失不代表写入失败；必须重新读取确认，不能直接重试覆盖。

### 3. 冲突处理

```js
for (let attempt = 0; ; attempt++) {
  const record = await sdk.storage.getRecord(key);
  const revision = record?.revision;
  if (record?.found === false && revision === 0) {
    // 新记录
  }
  const next = update(record.value);
  if (next === record.value) return next;
  try {
    const saved = await sdk.storage.putRecord(key, revision, next);
    if (saved?.revision !== revision + 1) {
      throw new Error("保存结果无法确认");
    }
    return next;
  } catch (error) {
    if (attempt >= 1
      || (error.code !== "BUSY" && error.code !== "TIMEOUT")) {
      throw error;
    }
  }
}
```

- 冲突、`BUSY` 或 `TIMEOUT` 时先重读，再按业务幂等规则决定是否重写。
- 重试次数必须有限；不要无限循环。
- 写入前校验记录 `version`；未知更高版本或损坏数据不能被覆盖为空。
- 记录是聚合还是分条由业务决定；复习进度、设置和统计可以使用不同 key。

### 4. 生命周期与验证

- 存储是持久数据；页面后台、关闭和重新打开不会自动清除。
- 写入成功后重新读取，确认 revision 和值。
- 写入失败或响应丢失时，先重读再决定；不能把“没有回执”当成“没有写入”。
- 本地测试可以覆盖冲突、损坏记录和并发写入；设备测试确认实际持久化和跨会话读取。
- 存储不是机械动作，没有 `unknown` 动作语义；但“写入是否提交”仍需读回证据。

## 三、最小组合示例

```js
// 播放一个随包词音并等待自然完成
async function playAndWait(sdk, uri) {
  const started = await sdk.audio.play({ uri });
  if (started?.state !== "playing" || !started.playbackId) {
    throw new Error("播放提交失败");
  }
  const deadline = Date.now() + 35000;
  while (Date.now() <= deadline) {
    const status = await sdk.audio.getStatus({});
    if (status?.state === "idle") {
      return status.lastPlayback?.id === started.playbackId
        && status.lastPlayback.outcome === "completed";
    }
    if (status?.active?.id !== started.playbackId) return false;
    await new Promise((resolve) => AppLifecycle.page().timeout(resolve, 150));
  }
  return false;
}
```

## 四、限制

- 音频 URI 形式、完成字段和轮询间隔以实际设备为准；参考 App 的 35 秒轮询不是平台常量。
- MP3 支持依赖 `audio-control` 版本；旧插件只支持 WAV 时不要假设 MP3 可用。
- 存储返回形状没有在锁定契约中声明为 schema；上述形状是参考 App 的实际使用方式，接入前用设备回执核对。
- `include` 不支持通配符时，数千个音频必须生成精确清单；不要照搬参考 App 的 `audio/**`。
- 不要把播放完成、写入 revision 或页面提示当成机械动作完成的证据。
