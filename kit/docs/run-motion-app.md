# 在已连接的 ADB 开发机运行运动 App

**状态：受控手工调试流程，尚无正式一键 CLI。** 不依赖本机临时脚本，也不绕过只读 deploy --verify 的权限限制。Agent 负责以下技术操作；用户无需选择版本、查摘要或敲命令。正式 Launcher 子页及重启保留交付按[Launcher 持久交付](launcher-delivery.md)和获批适配器执行。

本页只读命令已于 2026-11-23 在样机逐条核对（`--status`、`opkg`、`ps`、`--validate`、`simulate_key` 存在性）；安装、Service 重启、启动和按键注入等写命令未在本次核对中重放，执行前仍按设备和会话守卫确认。命令中的占位参数必须由 Agent 从当前设备取得，不直接照抄。

## 前置条件与选择

仅针对已授权的同一台开发机器人，使用其现有 Runtime、Service 和插件，不从源码升级平台。App 启动可能立即产生真实机械动作。Agent 已取得当前任务的动作与部署授权时继续；授权外更新另行处理。

从工作区根目录执行本地检查；APP 是实际 App 路径，OUT 是本轮新输出目录：

```sh
./r4 check APP
./r4 package APP OUT
./r4 verify-docs APP
```

verify-docs 在有当前验收摘要时核对其中声明的包；新版本尚未验证时先如实记录本地结果，不把旧摘要换版本伪造新验收。验证完成后再填正式记录。

## 1. 只读发现与状态守卫

以下设备命令由 Agent 替换 SERIAL，始终显式指定，不在多设备时猜目标。所有示例均不在 CI 自动运行。

这里与 verify_device.py 一致使用 adb shell。此开发机的 exec-out 会返回 `error: closed`，不能当成设备离线或改用旧命令继续。登录 banner 可能混入 stdout；只解析有效 JSON 行或明确的摘要、版本行，不对整份 stdout 直接 json.loads。安装等写命令还应核对退出码和后续回读，不凭最后一行判断成功。

```sh
adb devices -l
adb -s SERIAL get-state
adb -s SERIAL shell '/usr/bin/web-runtime --status'
adb -s SERIAL shell 'opkg print-architecture'
adb -s SERIAL shell 'opkg list-installed | grep -E "^(web-runtime|sdk-service|sdk-plugin-)"'
```

核对目标身份、已有会话、实际版本和架构。确认 busy=false、outcomeUnknown=false、无其他控制端、无在途操作后，才正常结束旧 App。旧页面相机租约需通过正常收尾释放。字段缺失或结果未知，先保留诊断，不能以重启清除。

## 2. 正常停止及回读

```sh
adb -s SERIAL shell '/usr/bin/web-runtime --stop'
adb -s SERIAL shell '/usr/bin/web-runtime --status'
adb -s SERIAL shell 'ps w | grep /usr/bin/web-runtime | grep -v grep || true'
```

如果原 Runtime 确认由 procd 的 start_web_runtime 托管，正常 stop 后可能被拉起；按该设备既有启动方式停管理入口：

```sh
adb -s SERIAL shell '/etc/init.d/start_web_runtime stop'
```

再次只读确认 Runtime 已 stopped、无进程、资源账本 canDeploy=true，且无忙碌、未知结果或其他控制端。正常停止返回暂态时只读等待完整状态，不反复 stop 或强杀。保存原来是否为 Launcher 桌面及显示配置，供结束后恢复。

## 3. 上传、依赖预检、安装与版本核对

IPK 与摘要由本地 package 输出取得。上传为本轮明确文件；Agent 比较两端 SHA-256，不要求用户提供摘要：

```sh
adb -s SERIAL push APP.ipk /tmp/r4-motion-app.ipk
adb -s SERIAL shell 'sha256sum /tmp/r4-motion-app.ipk'
adb -s SERIAL shell 'opkg --noaction install /tmp/r4-motion-app.ipk'
adb -s SERIAL shell 'opkg install /tmp/r4-motion-app.ipk'
adb -s SERIAL shell 'opkg status web-app-APP_ID'
adb -s SERIAL shell '/usr/bin/web-runtime --validate /usr/share/web-apps/APP_ID'
```

哈希、架构、依赖或安装失败时停止后续启动，先只读核对，不自动重装。同版本只能在已装运行内容与本包一致时复用；内容改变则按版本规则重新交付，不强制覆盖同版本。

含机械臂动作的开发 App，只有上述正常停止和结果已知守卫都成立时，按既有 clean-state 约定重启一次 Service：

```sh
adb -s SERIAL shell '/etc/init.d/start_sdk_service restart'
adb -s SERIAL shell '/usr/bin/web-runtime --status'
```

回读 stopped、资源可部署及无未知结果后继续。Service 重启不是机械臂归位或旧动作成功证明，App 仍执行自己的启动 Home/准备规则。

## 4. 启动一次并按会话验收

APP_ID 来自清单。ROTATION 和运行环境沿用此前已核对的设备显示配置，不把样机值推广到所有机器人。下例为可信 root 开发 App 的独立 Local 调试启动；普通正式交付应使用 Launcher 根会话。

```sh
adb -s SERIAL shell 'export QTWEBENGINE_DISABLE_SANDBOX=1
export QT_QPA_PLATFORM=linuxfb:rotation=ROTATION
export QT_QPA_EVDEV_TOUCHSCREEN_PARAMETERS=rotate=ROTATION:inverty:invertx
export QT_QPA_FB_DRM=1 QT_QPA_PLATFORM_PLUGIN_PATH=/usr/lib/Qt/plugins
export QT_PLUGIN_PATH=/usr/lib/Qt/plugins QML2_IMPORT_PATH=/usr/lib/Qt/qml
start-stop-daemon -S -b -x /usr/bin/web-runtime -- --app-dir /usr/share/web-apps/APP_ID'
adb -s SERIAL shell '/usr/bin/web-runtime --status'
./r4 logs --serial SERIAL --session SESSION_ID
```

检查新 sessionId、实际 appId/version、local 后端、前台和权限。按 App 约定等待本会话的终态；本 Demo 使用 R4_TASK_RESULT。取放成功要有新观察，不以 page.loaded 或 completed:true 代替实物效果。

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

未找到时在 App 约定的截止时间内只读轮询；超时保留未知诊断，不重新启动或重放动作。相同会话可以有多次运行，按日志顺序判断最后一次结果及其时间，不能把前一次 verified 当成本次完成。

终态出现后立即运行上面的 `./r4 logs --serial SERIAL --session SESSION_ID` 导出到 output/diagnostics/，再切页或启动下一次。日志会轮转且只保留有限尾部；旧会话报“未找到该会话”时先查已有导出，不改成别的会话或声称旧证据仍在。字段过滤报告不保留原始业务控制台文字，终态结果应按当前证据策略另记入验收记录；详见[日志范围和轮转](logs.md)。

要测 OK/Home 时，先读[按键参考](reference/keys.md)，确认本会话已到允许输入的阶段。独立 App 未登记 Launcher 时 showLauncher 可能返回 false；这不是按键映射失效，也不是页面已退出。

## 5. 收尾和记录

保存版本、包摘要、实际组件清单、会话、每步回执、耗时、结论和未验证项。终态但仍持有相机租约时不声称可直接部署。需要恢复原桌面时，先按结果已知与资源收尾守卫正常退出，再恢复原启动方式；未知结果先保留现场并走公开恢复流程。

本流程没有新增平台升级、相机抢占或自动解除隔离能力。遇到相机配置保留错误，按[生命周期](reference/lifecycle.md)处理，不靠反复安装来试错。
