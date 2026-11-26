> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 DEMO（上游参考：`../DEMO.md`）。

# 2026-11-05：2GB 替换设备部署

## 目的与范围

用户更换 2GB R4，要求对齐此前对弈程序的软件版本，由用户复验卡顿、右目无帧及内核 stall。本轮完成软件升级、Local 首页与能力检查；Agent 未启动开局、采集相机或下发机械臂动作。不能将部署通过写成稳定性验证通过。

设备唯一在线 product 为 SenseRobot / SenseTime R4，ADB 固定 serial；CPU 身份与上一台不同。`MemTotal=2037292 kB`，Linux 6.1.118；未升级固件或内核。安装前桌面空闲，Runtime 正常停止并确认进程退出，再正常停 Service，无其他控制端或结果未知状态。

## 安装结果

| 组件 | 原版本 | 本次版本 |
| --- | --- | --- |
| Runtime | 0.3.0-r98 | 0.3.0-r100 |
| Service | 0.3.0-r47 | 0.3.0-r50 |
| arm-control | r14 | r21 |
| mcu-control | r26 | r32 |
| vision-chess | r10 | r19 |
| vision-control | 未安装 | r2 |
| piece-placement | r26 | r54 |
| game-engine | 未安装 | r17 |
| app-storage | r1 | r2 |
| voice-assistant | r12 | r13（Runtime 依赖） |
| 对弈游戏 | 未安装 | 0.2.0-20 |
| 桌面 | 0.1.0-9062 | 0.1.1-1 |

桌面 0.1.1-1 只递增版本，页面与 catalog 同此前 0.1.0-63，以正常升级替换较大的旧临时版本号，不使用强制降级。其他原生插件保持设备原版本，例如 camera-control r15、audio-control r24、system-setting r24；本次不是全量 stable 发行同步。对弈 App 与核心调用链版本对齐上一台，其他预装软件和设备硬件并非完全相同，单次结果不能证明内存容量是唯一变量。

## 校验与证据

- 12 个 IPK 两端 SHA-256 一致；整组 `opkg --noaction install` 退出 0。
- 按 Service、插件、Runtime、App 分阶段安装，每包只安装一次且退出 0。核心包 postinst 自动启动服务时，先正常停止并确认退出，再替换插件或页面。
- 共 53 个载荷文件 SHA-256 与 IPK 一致；所有者 root，未发现组/其他用户可写。未修改策略或绕过注册记录。
- opkg 提示固件遗留的 `screenshot.list` 缺失，未导致预检或安装失败；未修复无关包数据库。
- 两个 App 的设备 `--validate` 通过；桌面 33 项测试通过（宿主 Node18 需 `--experimental-global-customevent`），依赖映射 10 项通过。
- Service 正常启动 PID 1895，目标插件全部 loaded，Local Socket 就绪。
- 实际安装的 play-chess Local session `d704f5a5-ce83-4988-aa27-b1522731ffac`：首页运行、`PLAY_CHESS_MISSING []`，五棋类均 `available=true`；只执行初始化目录/存储读取，不进入开局。此结果不验证引擎实际开局许可、模型推理、相机或机械臂实体效果。
- 随后正常停止独立 App，恢复 procd 托管 develop 桌面；session `c74230d1-d97e-4f7a-a4cd-c10f5ed3b250`、13 个现有应用入口、`busy=false`、`outcomeUnknown=false`。15:19 回读时用户已从桌面进入 play-chess，Agent 未中断用户操作。
- 15:19:06 可用内存 `1668644 kB`，本开机周期采样未见 RCU stall、soft lockup、OOM 或 panic；这只是验证开始前的状态。

主机证据 `/tmp/chess-2gb-deploy/`：`plan.json` 记录完整包路径、版本和哈希；各阶段安装日志、`payload-verification.json`、载荷权限、App/Service 日志和 `final-status.txt` 均保留。桌面新包 SHA-256 为 `5834f77b90a182bd885312c2bac50d00bfe9b39189d28426d9d952f86f233d7e`。

后续由用户执行同样的棋类、开局摆棋、连续对弈和反复进出流程；若复现，应以本台的 bootId、时间及进程身份关联内存变化、CSI/ISP 计数和首个内核告警，不混用上一台日志。
