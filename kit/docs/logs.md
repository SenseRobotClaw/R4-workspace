# 查阅和导出日志

从工作区根目录执行 `./r4 logs`。它读取最近启动的一次预览、MuJoCo 运行或部署。记录在工作区的 `.r4/logs/`，按次写入 JSONL。运行中的记录会继续新增事件；最后一条没有完成或失败状态，表示当前记录还没有收尾。

- 预览记录启动阶段、回环端口、HTTP 错误和源码变化提示。
- MuJoCo 另外记录仿真 SDK 的方法和结果码。
- 部署记录兼容判断、版本选择和适配器操作阶段。使用 `./r4 deploy --help` 查看入口。原部署脚本也继续写入同一类日志。

浏览器控制台和页面业务状态可单独查看。日志保留定位需要的字段，省略控制台原文、请求体、令牌、URL 和相机图像。

## 导出指定 R4 的诊断

以 USB 为例，使用已核验的设备序列号：

```sh
./r4 logs --serial <ADB序列号>
./r4 logs --serial <ADB序列号> --session <会话ID>
```

SSH 使用 `--target user@host`，启用严格主机身份校验。未给出会话 ID 时，从设备 Runtime 状态读取当前或最后记录的会话。

诊断只读当前和上一轮转的 Runtime、Service 日志，每个文件最多读取末尾 1 MiB。Runtime 记录按会话 ID 匹配。Service 记录可使用相同会话 ID，或使用该 Runtime 会话的 trace ID。已有不同会话 ID 的记录不会因 trace ID 相同而被纳入。报告保存在 `output/diagnostics/`，包含已匹配的字段和无法取得的日志文件名。没有匹配记录时停止导出，检查会话 ID 和设备日志是否已轮转。

## 从原始日志核对运动 App 业务终态

用下面的只读命令读取本次会话的业务终态，SESSION_ID 来自刚才的状态。读取当前和上一轮转文件，过滤 banner、其他会话和非终态事件；未找到会非零退出，不能当作完成：

```sh
adb -s SERIAL shell 'for log in /tmp/web-runtime/runtime.jsonl.1 /tmp/web-runtime/runtime.jsonl; do if [ -f "$log" ]; then tail -c 1048576 "$log"; printf "\n"; fi; done' | python3 -c '
import json, sys
session = sys.argv[1]
found = False
for raw in sys.stdin:
    try:
        event = json.loads(raw)
    except ValueError:
        continue
    if not isinstance(event, dict) or event.get("sessionId") != session or event.get("event") != "web.console":
        continue
    message = event.get("message", "")
    if not isinstance(message, str) or not message.startswith("R4_TASK_RESULT "):
        continue
    try:
        result = json.loads(message[len("R4_TASK_RESULT "):])
    except ValueError:
        continue
    if isinstance(result, dict) and result.get("state") in {"verified", "missing", "blocked", "occupied", "unknown"}:
        print(json.dumps(result, ensure_ascii=False))
        found = True
if not found:
    sys.exit("未找到本次会话终态：继续只读检查，勿重新发送动作")
' SESSION_ID
```
