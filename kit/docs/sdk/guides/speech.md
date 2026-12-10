# 语音能力卡｜录音、VAD、识别和播报

**验证边界** · 主机用测试桩检查调用及失败分支。Device Local 验收采音、识别和实际出声。

**契约**：[platform.lock.json](../../../platform.lock.json)（当前 1.17.0）。**主参考**：`web-apps@7e6d854f` 的 `web-speech-test/app.js`。

**适用**：需要手动录音、用 VAD 切出语音片段、调用 ASR，或做 TTS/离线音频播报。**不适用**：语音助手自然语言分发见[语音助手](voice-assistant.md)；普通离线提示音只需要 `audio.play`，可先读[离线音频与存储](audio-storage.md)。

**完成判据**：识别结果来自本次录音资源；播报完成按对应回执判定；实际可听性、识别准确率和唤醒效果必须现场核对。录音结束、ASR 返回文本、TTS 返回 `completed` 都不能单独证明现场效果。

## 1. 能力与权限

| 用途 | 方法 | 权限 | 能力名 |
| --- | --- | --- | --- |
| 开始/停止/取消录音 | `audio.startRecording`、`audio.stopRecording`、`audio.cancelRecording` | `audio.record` | `audio.recordStart` / `recordStop` / `recordCancel` |
| 读取或切录音片段 | `audio.readRecordingFrames`、`audio.createRecordingSegment` | `audio.record` | `audio.recordFrames` / `recordSegment` |
| VAD 会话 | `vad.start`、`vad.poll`、`vad.feed`、`vad.finish` | `audio.record` | `vad.start` / `vad.poll` / `vad.feed` / `vad.finish` |
| 识别 | `asr.recognize` | `asr.record` | `asr.recognize` |
| 合成播报 | `tts.speak`、`tts.stop` | `tts.speak` | `tts.speak` / `tts.stop` |
| 播放随包音频 | `audio.play`、`audio.getStatus`、`audio.stopPlayback` | `audio.play` / `audio.read` | `audio.play` / `audio.status` / `audio.playbackStop` |

调用前核对 `options`：支持的 WAV/MP3 格式、录音上限、`liveFrames`、VAD 模式、ASR 语言和联网条件、TTS 语言和完成方式都可能因设备而异。

## 2. 手动录音链路

1. 调 `audio.startRecording({maxDurationMs})`，保存返回的 `recordingId`。没有有效 `recordingId` 时不要进入识别。
2. 采集期间页面退到后台、切换会话或收到退出请求时，调 `audio.cancelRecording({recordingId})`；不要等一个已取消的录音自然结束。
3. 正常结束时调 `audio.stopRecording({recordingId})`，核对返回的 `resource`：`mimeType`、`uri`、`size`、`durationMs` 和音频参数。资源无效就停在录音阶段。
4. 需要回放时用 `audio.play({uri: "recording://" + recordingId, volume})`，再按 `playbackId` 查 `audio.getStatus`；回放资源和有效期按设备公告，不能假设永久可用。
5. 识别时把同一份资源 URI 传给 `asr.recognize({language, timeoutMs, recordingUri})`；不要另开一次录音再声称识别的是上一段。
6. 退出后确认录音租约已停止或取消；录音资源、转写文本和音频 URI 不写进公开日志。

## 3. VAD 切分链路

1. 调 `vad.start({mode})`，保存 `sessionId` 和公告的 `sampleRate`、`frameMs`。
2. 用 `audio.startRecording({maxDurationMs, liveFrames: true})` 开录音；按公告选择 `vad.poll` 或 `vad.feed` 推进。
3. 从 `vad.poll` 读取 `state`、`offsetBytes`、`speechStartMs`、`speechEndMs`、`voicedMs`；`offsetBytes` 不能倒退。
4. 检测到句末后停止录音，再用 `audio.createRecordingSegment({recordingId, startMs, endMs})` 切出片段；核对片段资源。
5. 用片段 URI 调 `asr.recognize`；完整录音可保留作诊断，但不要两个结果混为一次识别。
6. 无论成功、失败、超时还是退场，都在 `finally` 中调 `vad.finish({sessionId})`，并停止/取消录音。

VAD 的片头片尾补偿、模式和最短语音长度是参考策略；不要把它写成平台统一常量。

## 4. TTS 与离线播放

- `tts.speak({text, language})` 返回 `completed === true` 只说明合成/播放流程报告完成；现场是否听清仍需核对。
- 录音回放按[音频播放完成判据](audio-storage.md)核对。
- `audio.stopPlayback` 是主动停止，不是自然完成；停止回执不能当成“播完”。
- 语音助手返回的 `say` 由宿主播报；App 不要在处理函数里直接调用 TTS。

## 5. 失败与处理

| 现象 | 先查 | 不要做 | 下一步 |
| --- | --- | --- | --- |
| 录音启动失败 | `audio.record` 权限、麦克风占用、公告的 `maxDurationMs` | 反复 start 造成租约堆积 | 报告录音阶段，停止后续 ASR |
| 停止后没有有效资源 | `recordingId`、`resource.mimeType/uri/size` | 用旧录音或空 URI 识别 | 保留录音失败，提示重新录音 |
| VAD 无句末/片段为空 | `offsetBytes`、`speechStartMs/EndMs`、模式 | 把完整录音当成 VAD 片段 | 回退手动录音路径或重新采集 |
| ASR 空结果/失败 | 资源是否本次、语言、联网条件、错误码 | 把空结果当成识别成功 | 分开记录资源和识别错误 |
| TTS/播放身份不符 | `completed`、`playbackId`、`lastPlayback` | 自动重播 | 保留未确认，现场确认后再决定 |
| 后台/退出 | 录音租约、VAD 会话、播放 | 让录音或播报在后台继续 | 取消/停止、`vad.finish`、丢弃迟到结果 |

## 6. 源码与测试入口

| 目的 | 参考 |
| --- | --- |
| 手动录音、VAD、ASR、TTS 诊断 | `web-apps/web-speech-test/app.js` |
| 语音链路回归 | `web-apps/web-speech-test/tests/app.test.js` |
| 提示音与播放完成 | `web-apps/web-sudoku/js/paper/paper-voice.js`、`web-apps/word-games/src/platform/r4/device-sdk.ts` |
| 播放与存储的通用规则 | [离线音频与存储](audio-storage.md) |

## 7. 不应照搬

- 10 秒/15 秒录音上限、VAD 模式数值、片头片尾 200 ms 补偿、35 秒识别/播报超时、16 kHz 单声道 WAV 都是参考实现或样机策略。
- `recording://` 回放、资源有效期、单文件大小和是否允许 MP3 由当前插件公告决定。
- 日志脱敏字段和“只保留诊断所需信息”的规则要按 App 自己处理，不能把录音、转写和设备标识提交到公开文档。
