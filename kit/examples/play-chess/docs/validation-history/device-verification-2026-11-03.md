> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../../DEMO.md)。

# play-chess 真机部署与验证记录

日期：2026-11-03；方式：Device Local，ADB 固定 serial `0123456789ABCDEF`。
依据用户本轮“部署到真机验证”的授权执行；未修改相邻仓库或升级原生平台。
当前源码未提交。时间以设备 JSONL 的 UTC 为准，现场为 Asia/Shanghai（UTC+8）。

## 1. 设备与部署前提

自动发现恰好一台 `product:SenseRobot`、状态 device 的设备，核对 UID 0、Runtime/Service 可执行文件。
目标不支持 adb exec-out（error: closed），后续使用同一 serial 的 adb shell，并过滤登录横幅。

| 组件 | 设备已安装版本 |
| --- | --- |
| web-runtime | 0.3.0-r73 |
| sdk-service | 0.3.0-r30 |
| game-engine | 0.3.0-r15 |
| piece-placement | 0.3.0-r51 |
| vision-chess | 0.3.0-r18 |
| camera-control | 0.3.0-r14 |
| arm-control | 0.3.0-r16 |
| mcu-control | 0.3.0-r29 |
| app-storage | 0.3.0-r1 |

部署前 Runtime 为 busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止 procd 托管的 start_web_runtime，等待完整 stopped 且确认进程退出后安装。
一次后续更新尝试在守卫发现 busy=true 时立即停止，没有上传、安装或中断当时的棋盘任务。

## 2. 安装与包校验

逐包上传、比对主机/设备 SHA-256，opkg --noaction 依赖预检通过后各安装一次。
先安装 play-chess 0.2.0-1 与 web-launch 0.1.0-62；观察到问题后升级 play-chess 至 0.2.0-2。
Runtime 停止后，每轮应用更新按仓库 clean-state 流程正常重启一次 SDK Service，未用重启消除动作未知。

| 当前包 | SHA-256 |
| --- | --- |
| web-app-play-chess 0.2.0-2 | df09cf9e3bfd38750cbd4f1b311cac66b0b45f55e0db54b7710722752949490a |
| web-app-web-launch 0.1.0-62 | 24f910fd2b78fc66f4d57f9371dcb85c5054aa8ea3d0a934ae64474ee4044112 |

当前 play-chess 的 11 个运行文件均与工作区 SHA-256 一致；文档和测试没有部署。
设备 web-runtime --validate 对两个 App 均返回 valid:true，原先主机 Runtime 的桌面权限校验失败没有在设备 r73 复现。
临时交付包、限定会话的日志摘要位于主机 `/tmp/play-chess-device-x3ha3cqn/`，不提交 Git。
诊断阶段曾生成未安装的临时包，验收只以上表最终已安装包的哈希为准。

## 3. Local 已执行证据

已在设备使用 1280×720、rotation=90、sdkBackend=local、launcherProfile=develop。
Runtime 识别 14 个开发桌面条目，现场从桌面选择并打开 play-chess。

首轮桌面会话：`795d8976-343e-4515-b9a8-318159500184`。
子 App 首次可信调用域：`4f835516-97b4-4f71-b7ad-ef4b2cd81a16`；再次进入后的开局域：
`8a5e1e92-1f61-45ba-8b86-38fcb3ca964b`，子 App 版本均为 0.2.0-1。

| 操作 / 阶段 | 证据和结果 |
| --- | --- |
| 桌面打开应用 | launcher.open、sdk.identity 的目标为 play-chess，page.loaded 为 running |
| 真实身份与权限链 | Service 记录 appId=play-chess、appVersion=0.2.0-1 的 game.list、piecePlacement.getProfiles、storage.getRecord 成功 |
| 实体按键 | Runtime 记录方向键/Enter 路由至 application；后续流程由现场按键触发 |
| 创建记录 | 13:58:56Z storage.createSession、storage.putRecord 成功 |
| 类型检查 | 13:59:00.436Z visionChess.boardClassify 成功 |
| 棋盘定位 | 13:59:08.587Z visionChess.boardLocate 成功 |
| 整理任务 | 13:59:11.771Z piecePlacement.submit 接受，随后串行 getStatus；App 仅在 completed 后进入引擎阶段 |
| 引擎开局 | 13:59:24.446Z game.open 成功，随后检查点写入成功 |
| 人类落子确认 | 13:59:36.456Z visionChess.detectPieceInBoard 返回 DEVICE_ERROR，未继续调用 check/commit 或机器人计划 |
| 错误清理 | 失败后左右帧、视觉句柄、相机会话释放 RPC 均成功 |

整理完成是插件内核验和 App 状态机的证据；没有独立现场观察者确认实物摆放效果。
没有合成 FEN 冒充真实人类走法，没有向引擎确认未发生的机器人实体落子。
尚未确认该轮具体棋种，未收到现场棋盘类型或错误全文，因此不把此结果扩大为五棋种均通过。

## 4. 发现问题与修正

观察阶段失败后复查：准备时定位的视觉句柄已释放，后续每次观察新建引擎却直接检测棋子。
0.2.0-2 改为在同一新引擎、同帧中先 boardLocate，再 detectPieceInBoard，校验角点并保留完整清理。
Mock 加入每引擎的定位约束，新增回归测试，当前 45 项应用测试通过；依赖测试 9 项通过。
增加启动配置白名单、状态流转及 SDK 错误日志，不输出媒体、许可或可复用令牌。

该修正已经安装并完成文件哈希核对，但新版本的真实落子识别与完整回合尚待现场复验。
不能用主机回归成功证明原生识别错误已消除。

## 5. 当前运行与调试边界

安装 0.2.0-2 后一次后台独立调试启动未建立新 Runtime 会话，后台命令返回成功不能作为启动成功证据。
随后使用可见前台 ADB 会话恢复已验证的开发桌面路径，当前 Runtime 会话为：
`79af8208-f712-4cd7-a077-12cb9249ce2e`；page.loaded 和 sdk.ready 均已记录，Local 状态为空闲。
未修改设备开机脚本或默认 product Profile；当前是临时开发桌面运行。

曾尝试本地 Qt 调试环境参数，但设备没有打开对应监听端口；没有建立 ADB 调试转发。
未进入 SDK Remote 模式，Service 始终在本地模式；没有遗留 Remote 监听或 PC 适配器。
没有通过私有插件方法、MCU 注入或修改真实棋盘数据来绕过验证。

## 6. 待现场继续的验证

1. 从开发桌面再次打开多棋对弈，按实际棋盘设置并进入棋钟，复验 0.2.0-2 的落子识别。
2. 验证合法人步提交、机器人真实落子、新观察与计划确认的完整闭环；出现不匹配不重复执行动作。
3. 核验菜单/认输/再来一局、Home 往返、实体 PlaceConfirm 与棋钟显示。
4. 逐棋种覆盖吃子、提子、升变、易位、过路兵、连续跳吃，以及围棋分析与数子。
5. 悔棋和关闭引擎后的完整续局仍缺历史恢复接口，保持明确禁用/提示。

本轮结论：部署、Local 入口、实体键路由和真实开局链路有证据；完整实体对弈尚未通过验收。

## 7. 五环首页版本部署（2026-11-04，0.2.0-3）

沿用同一台 SenseRobot，ADB serial `0123456789ABCDEF`，设备 hostname 为 wukong，UID 0。
部署前 activeAppId=web-launch，busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止 Runtime 后确认 state=stopped 且 pidof web-runtime 为空；桌面 init 未托管该手动会话。

本轮只升级 web-app-play-chess：0.2.0-2 → 0.2.0-3，名称为“对弈游戏”。
IPK 主机与设备 SHA-256 一致：
`918b73b972f7516c138cca2b12c9485bb6e10a37da422435f8714688b1494a52`。
opkg --noaction、单次安装和设备 Runtime --validate 均成功；全部 12 个运行文件与源码哈希一致，含五环 PNG。
Runtime 停止期间正常重启一次本地 SDK Service，PID 从 3548 变为 3388，init running 返回成功。
未升级 Runtime、Service、插件或固件，组件版本仍见第 1 节。

恢复 1280×720、rotation=90 的临时开发桌面；本轮 Runtime sessionId：
`20cc4c7a-c3c1-4b9e-b98e-b0265a1934cf`。现场从桌面打开新版应用，
子应用调用域为 `b27dfcbc-c01c-401b-b01d-e388afe37ddf`，sdk.identity 明确版本为 0.2.0-3。
01:01:23Z 的 resource.reply 记录了入口、脚本和 `assets/five-rings-v1.png` 的成功响应，
page.ready 为 play-chess/running，input.handler 为 application/enabled。
Service 在子应用 0.2.0-3 调用域记录 device.getCapabilities、game.list、
piecePlacement.getProfiles、storage.getRecord 成功。当前会话未发现 resource.failed / resource.blocked。

01:01:31Z–01:01:42Z 现场实体键的 ArrowRight、ArrowLeft、ArrowDown、Enter、Back
已路由至 application。该证据仅证明按键到达页面，不能单独证明焦点位置或进入设置成功。
已请求现场确认五环画面、中文名称、四方向焦点、确认与返回；截至本次记录尚未收到反馈，
也没有采集真机屏幕图像，因此这些可见效果仍待现场确认。没有执行新的机械动作或完整对弈验收。

临时交付包、文件核对与本轮限定会话日志在主机 `/tmp/play-chess-v3-deploy-7rmn_vje/`，不提交 Git。
保留临时开发桌面运行以便现场继续验证；未修改开机脚本，未开启 Remote 端口或 ADB 转发。

## 8. 满环图案版本部署（2026-11-04，0.2.0-4）

依据持续有效的真机验证授权，升级同一 serial 的 play-chess 0.2.0-3 → 0.2.0-4。
部署前页面仍为 games/idle；busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止 Runtime，确认 stopped、pidof web-runtime 为空、init 未运行后继续。
opkg --noaction 与单次安装成功，旧运行图片 v1 随包升级移除；设备 --validate 为 valid:true，
12 个运行文件均与工作区哈希一致。IPK SHA-256：
`0f946ee2ecdc7c13f04e27e68b8284b12e9b60eaa18205a7f4645118acb586d5`。

Runtime 停止期间正常重启一次本地 Service，PID 3388 → 307，running 检查成功。
原生组件版本未变，恢复同样的 1280×720、rotation=90 临时开发桌面，
新 Runtime sessionId 为 `01c3ca6c-9f5b-40ac-9ddb-d07dfa889aa6`，activeAppId=web-launch，Local 空闲。
保留桌面运行供现场打开新版；本节只确认安装与桌面启动，不声称已观察新版真机画面、焦点或完整对弈。
交付包与文件核对在主机 `/tmp/play-chess-v4-deploy-c5yu81bw/`，无 Remote 监听或 ADB 转发。

## 9. 两类棋力设置页部署（2026-11-04，0.2.0-5）

用户已确认五环棋类页无问题；本次实现台阶与围棋分栏设置，并延续同一真机验证流程。
目标仍为 ADB serial `0123456789ABCDEF`，SenseRobot；原生组件版本未变。
部署前 activeAppId=web-launch、busy=false、outcomeUnknown=false、legacyControllers=[]；
正常 stop 后 state=stopped、pidof web-runtime 为空、init running 返回 1。

IPK SHA-256：`2c5ef61a252f81d4cf8c15bdb0df4ee2bd2ff623a31c5ddfbce0ec5f3409f74b`。
两端包哈希一致，opkg --noaction 及一次升级 0.2.0-4 → 0.2.0-5 成功；设备 validate 为 valid:true。
13 个运行文件与工作区哈希全部一致，新增 stair-step-v1.png，原五环资源未变。
停止 Runtime 期间重启一次本地 Service，PID 307 → 430，running 检查成功。

临时开发桌面已恢复运行，1280×720、rotation=90、sdkBackend=local，
Runtime sessionId `5b2b4d19-b932-4cc2-acba-4d2284d14166`，activeAppId=web-launch，Local 空闲。
交付包和文件核对在 `/tmp/play-chess-v5-deploy-sdwl9b_3/`，没有升级原生平台或开启 Remote。
本轮不将主机截图算作真机画面确认；新设置页实体键与显示效果待现场反馈。

## 10. 完整立体楼梯版本部署（2026-11-04，0.2.0-6）

同一 SenseRobot / ADB serial `0123456789ABCDEF`，升级 0.2.0-5 → 0.2.0-6。
部署前页面 config/idle，无在途动作，busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止后确认 stopped、pidof web-runtime 为空、init running=1，再预检、安装一次。
主机/设备包 SHA-256 一致：`555b49f01a99e4dd519463d47614e98da1777bca168a54ed9b39ceb0a74f0e5c`。
设备 validate 为 valid:true，14 个运行文件哈希一致；单级旧资源由 opkg 移除。
Runtime 停止期间重启一次本地 Service，PID 430 → 2798，running=0；原生组件版本未变。
恢复同样的 1280×720、rotation=90 开发桌面，sessionId `28c7d09f-c7c9-44d1-805a-f24a1edc5760`，
当前 activeAppId=play-chess、state=running、sdkBackend=local，空闲且无未知结果。
包与核对证据位于 `/tmp/play-chess-v6-deploy-m3b8joum/`。
本轮确认安装与桌面恢复，新楼梯页真机画面和实体键效果待现场确认。

## 11. 等级中文描述部署（2026-11-04，0.2.0-7）

同一 SenseRobot / ADB serial `0123456789ABCDEF`，升级 0.2.0-6 → 0.2.0-7。
部署前 games/idle、busy=false、outcomeUnknown=false、legacyControllers=[]。正常停止后
确认 stopped、pidof web-runtime 为空、init 未运行，才预检与单次安装。
IPK 两端 SHA-256 一致：`e14f4bde820229c91c0300d99f3b76546bb61783de0a1f361d33c5cedbe01b70`。
设备 --validate 通过，14 个运行文件哈希一致；Runtime 停止期间重启一次本地 Service，
PID 2798 → 2544，running 成功，未升级原生平台。
开发桌面恢复 1280×720、rotation=90、Local；sessionId `d5b1f08f-7895-4157-889f-8b42e6097587`，
state=running、activeAppId=web-launch、busy=false、outcomeUnknown=false。
证据目录 `/tmp/play-chess-v7-deploy-q2xuwefz/`；中文描述的真机显示效果待现场确认。

## 12. 双棋子执方页部署（2026-11-04，0.2.0-8）

目标仍为 SenseRobot / ADB serial `0123456789ABCDEF`，升级 0.2.0-7 → 0.2.0-8。
部署前 side/idle，无在途或未知动作；busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止确认 stopped、进程为空、init 未运行，再预检并单次安装。
IPK 两端 SHA-256 一致：`961a891d4d225f5eeaafead6481b035af1c2ce1eee3fd197bb112e4fbd622f6e`。
设备 validate 为 valid:true，15 个运行文件哈希全部一致，包含透明执方棋子图集。
Runtime 停止期间正常重启一次本地 Service，PID 2544 → 2998，running 成功。原生组件未升级。
开发桌面恢复为 1280×720、rotation=90、Local；sessionId `155656f0-fc52-4f0f-a389-a2d2b98bd756`，
state=running、activeAppId=web-launch，空闲且无未知结果。
证据目录 `/tmp/play-chess-v8-deploy-19kfxg6o/`。本轮确认安装与桌面启动，
双棋子执方页的真机显示和实体确认仍待现场反馈，不将浏览器 Mock 当作实体开局验收。

## 13. 中国象棋入口能力误判修复（2026-11-04，0.2.0-9）

同一 SenseRobot / serial 0123456789ABCDEF，部署前首页空闲、busy=false、outcomeUnknown=false、
legacyControllers=[]。正常停止后确认 stopped、无 Runtime 进程、init 未运行；预检与单次升级成功。
IPK SHA-256：51033b93aea28b6ddabd9792f3860eaf2ce517d831b3ad7d520f869427e9f5d2。
15 运行文件与源码哈希一致，设备 validate 为 valid:true；Runtime 停止期间重启一次本地 Service，
PID 2998 → 3992，running 成功；原生版本未变。

恢复开发桌面，1280×720、rotation=90、Local，新 sessionId：
5c5ff1e8-27bb-4839-813a-219d4753fccc。现场打开应用后每棋种诊断记录完整返回摘要：
象棋 boardSizes=[{height:10,width:9}]，profile={profile:chinese-chess,rows:10,cols:9}，
available=true、reason 为空、等级 1～9；其他四棋类均 available=true。
随后状态从 games → config → side → clock/new_record → clock/check_board。
已确认尺寸字段不兼容是旧版入口阻断原因，修复后的入口与进入准备流程有 Local 证据。
未据此宣称完整开局或实体对弈通过；不停止现场正在进行的准备任务。
包、文件核对与限定本轮会话日志位于 /tmp/play-chess-v9-deploy-7zehdipw/。

## 14. 极简双区棋钟部署（2026-11-04，0.2.0-10）

同一 SenseRobot / serial 0123456789ABCDEF。部署前开发桌面空闲、busy=false、
outcomeUnknown=false、legacyControllers=[]；正常 stop 后确认 stopped、无 Runtime 进程、init 未运行。
IPK 两端 SHA-256 一致：`e107071704f95f9fab718ae8e6f8c81cbb8c7a3e1a0540ffa89f31939dadd81d`。
opkg 预检及单次升级 0.2.0-9 → 0.2.0-10 成功，设备 validate=true，15 运行文件哈希一致。
Runtime 停止期间重启一次本地 Service，PID 3992 → 1437、running 成功；原生平台未升级。
恢复 1280×720、rotation=90、Local 开发桌面，sessionId `3e9fc086-25cc-4922-95bd-e2cadb88bfda`，
state=running、activeAppId=web-launch，空闲且无未知结果。
证据目录 `/tmp/play-chess-v10-deploy-ap_fdvfl/`。本轮真机确认安装与桌面恢复，
新棋钟可见布局和实体按键效果待现场查看，不把主机截图算作 Qt 真机画面验收。

## 15. 棋钟标题栏和名字更新（2026-11-04，0.2.0-11）

同一 SenseRobot / serial 0123456789ABCDEF；部署前停留 check_board/BOARD_MISMATCH，
相机会话已关闭，无摆棋任务，busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止后确认 stopped、无 Runtime 进程及 init 未运行，再预检/单次升级 0.2.0-10 → 0.2.0-11。
IPK 两端 SHA-256：`30139770fbb15b0105ce5d85a651bcb4fffb5ac8fd57878f67607e71befe867e`。
设备 validate=true，15 个运行文件哈希一致。Runtime 停止期间正常重启一次本地 Service，
PID 1437 → 2076、running 成功；原生组件未升级，也未用重启冒充棋盘不匹配问题已消除。
恢复 1280×720、rotation=90、Local 开发桌面，sessionId `6cb6cc5a-0107-4b30-aee1-d9548826a845`，
state=running、activeAppId=play-chess；现场已再次打开应用，回读 busy=true、outcomeUnknown=false，未中断请求。
证据目录 `/tmp/play-chess-v11-deploy-6ngj2w6k/`；标题栏和名字的真机可见效果待现场确认。

## 16. 闪电对战标识与紧凑棋钟（2026-11-04，0.2.0-12）

同一 SenseRobot / serial 0123456789ABCDEF，升级 0.2.0-11 → 0.2.0-12。
部署前处于 init_engine/INVALID_ARGUMENT，game.open 返回 Invalid xiangqi opening，
busy=false、outcomeUnknown=false、legacyControllers=[]；无在途任务。该开局参数问题独立记录，
本次仅改界面，未声称修复引擎开局或完整实体对弈。
正常停止确认 stopped、无 Runtime 进程、init 未运行后，预检及单次升级成功。
包两端 SHA-256：`0a091fede37dca4c63388a3c46377132d43b4679926d8fd4c00af7f51976fb7a`。
设备 validate=true，15 文件哈希一致；Runtime 停止期间正常重启一次本地 Service，
PID 2076 → 2227，running 成功；原生组件未升级。
恢复开发桌面 1280×720、rotation=90、Local，sessionId `ed1bbe9b-53ab-42cc-b5a7-0f0c8137281a`，
state=running、activeAppId=web-launch、busy=False、outcomeUnknown=False。
证据目录 `/tmp/play-chess-v12-deploy-jipenmet/`；新布局的真机可见效果待现场查看。

## 17. 立体背景图片部署（2026-11-04，0.2.0-13）

同一 SenseRobot / serial 0123456789ABCDEF，升级 0.2.0-12 → 0.2.0-13。
部署前仍为 init_engine/INVALID_ARGUMENT（Invalid xiangqi opening），无在途动作，
busy=false、outcomeUnknown=false、legacyControllers=[]。该问题未在本次视觉修改中修复。
正常 stop 后确认 stopped、无 Runtime 进程、init 未运行；预检与单次安装成功。
IPK 两端 SHA-256：`3bc3bfebb0657a97e60e19a4dfc6ffbefd80295543113dea131d8a921231bc3a`。
设备 validate=true，16 文件哈希一致，包括新增 clock-panels-v1.png；
Runtime 停止期间正常重启一次本地 Service，PID 2227 → 3098，running 成功；原生平台未升级。
恢复 1280×720、rotation=90、Local 开发桌面，sessionId `6b89299e-042f-42b4-b4da-aa4f66acde31`，
state=running、activeAppId=web-launch、busy=False、outcomeUnknown=False。
证据目录 `/tmp/play-chess-v13-deploy-h5f_qn7m/`；立体背景的 Qt 真机可见效果待现场确认。

## 18. 闪电水平位置微调（2026-11-04，0.2.0-14）

同一 serial 0123456789ABCDEF，部署前 new_record/BUSY，busy=false、outcomeUnknown=false、
legacyControllers=[]，无在途动作。正常停止确认 stopped、无进程、init 未运行后预检及单次升级成功。
IPK 两端 SHA-256：`e76221b9fbc3ebfe46c75ca1df1ea7e181149357ae873423e4b4fc7dd684a0ee`。
设备 validate=true、16 文件哈希一致。Runtime 停止期间重启一次本地 Service，PID 3098 → 412，running 成功。
原生组件未变，恢复 1280×720、rotation=90、Local 开发桌面；sessionId `1f63b85b-4bc8-48a2-a8ee-7b550e3405f0`，
state=running、activeAppId=web-launch、busy=False、outcomeUnknown=False。
证据目录 /tmp/play-chess-v14-deploy-48jukf6n/，位置可见效果待现场确认。

## 19. 准备弹窗、列表菜单与终局确认部署（2026-11-04，0.2.0-15）

同一 SenseRobot / ADB serial 0123456789ABCDEF，升级 0.2.0-14 → 0.2.0-15。
部署前发现旧版本 locate_board 阶段相机释放超时：Runtime 06:34:39.944Z 报 camera.closeSession TIMEOUT。
未立即重启；核对 Service 同 traceId fad798a3-263b-40a2-a5c6-5348af251376，
06:38:48.164Z 已记录 rpc.finished 成功、durationMs=313295，确认迟到的关闭完成后才继续。
Runtime busy=false、outcomeUnknown=false、legacyControllers=[]，没有在途机械任务。
正常 stop 后确认 stopped、无 Runtime 进程、init 未运行；预检及单次升级成功。
IPK 两端 SHA-256：`af96dfcf0e2552be173aa64f87bb57b716ec84e4690fffed02ef54bacf813934`。
设备 validate=true，16 运行文件哈希与源码一致。Runtime 停止期间正常重启一次本地 Service，
PID 412 → 2665，running 成功；未升级原生平台或修改相机超时行为。
恢复 1280×720、rotation=90、Local 开发桌面，sessionId `a25ef3db-9ce8-4148-a88a-0ff4cc836999`，
state=running、activeAppId=play-chess、busy=False、outcomeUnknown=False。
包、哈希及状态证据位于 /tmp/play-chess-v15-deploy-c2ujeh38/。

本轮仅确认安装和桌面恢复；四阶段弹窗、上下菜单、直接认输/退出、数子确认/取消均有主机测试，
新增功能的真实实体流程与原生计分准确性待现场验收。回读真机 game-engine 仍只有十个现有公开方法，
无悔棋/历史恢复接口；悔棋仅说明缺口，没有调用摆棋冒充完整回退。

## 20. vision-control r1 部署与真实视觉验证（2026-11-04）

目标设备 ADB `0123456789ABCDEF`，product SenseRobot / model SenseTime / device R4，主机名 wukong，UID 0。
Runtime r73、Service r30；camera r14、vision-chess r18、piece-placement r51、game-engine r15、arm r16。

部署前原开发桌面会话 a25ef3db-9ce8-4148-a88a-0ff4cc836999，activeAppId web-system-setting，busy=false、outcomeUnknown=false、legacyControllers=[]。
正常停止 Runtime，确认 stopped/进程退出/init 不运行，再停止 Service。安装 vision-control r1 和 App 0.2.0-16；
两端 IPK 哈希一致，opkg --noaction 及单次安装退出码均 0。18 个载荷文件逐个 SHA256 与包内一致，插件根所有、不可组/其他写入，无符号链接。
Service 正常重启为 PID 3459，日志确认 vision-control、vision-chess 等 loaded 并监听本地 Socket。

为不改产品运行文件，在本轮设备临时目录创建 vision-control-check 验证页，复用已部署应用的 sdk.js/core.js/device.js，
经正式 Qt Device Local/WebChannel 及相同权限组合自动执行分类、定位、两次观察、释放，没有发送机械动作或引擎提交。
该页不是 play-chess UI 操作证据，随后另行启动正式应用验证。

验证会话 `1429a5d6-aacd-4ef8-b393-8df789787bf5`：

| 请求 | 结果 | Runtime RPC 毫秒 |
| --- | --- | --- |
| visionControl.initialize | 成功 | 3235 |
| visionControl.classify | chinese-chess，10×9，detected=true | 578 |
| visionControl.locate | 8 个有效三维角点 | 2947 |
| visionControl.observe 第一次 | 局面解析与 count 一致性检查通过 | 2180 |
| visionControl.observe 第二次 | 同前次棋盘编码 | 2211 |
| visionControl.release | released=true | 2472 |

内部日志核对：openSession 1 次、init 1 次、captureSession 4 次、pieceDetectRelease 2 次、releaseFrame 8 次、handleRelease 1 次、closeSession 1 次。
验证页结束 success=true/resourceHeld=false/cleanupFailure=false，Runtime busy=false/outcomeUnknown=false。
这些耗时是该次完整 RPC 时间，样本不足以证明 P95 或相对旧版提升，也不证明其他四棋类识别准确率。

## 21. 正式应用联动与中国象棋开局修复（2026-11-04）

正式 App 0.2.0-16 会话 `bb2acf22-bee3-4e28-ae56-9629a7f7cfac`：
实际实体 Enter 依次进入 config、side、clock；PLAY_CHESS_MISSING=[]，五棋类公告均 available=true。
App Local 的 visionControl.initialize/classify/locate 均成功，按顺序进入摆棋。
任务 061a2a96-fd0c-410c-8443-77e266822148 最终实物棋盘 FEN 与目标一致，App 随后进入 init_engine。
此时 game.open 返回 INVALID_ARGUMENT / Invalid xiangqi opening。
源码核对发现 game-engine r15 拒绝含空格的中国象棋 xfen，App 的开局和 observed 却附加了五个国象状态字段。
修复为纯棋盘 xfen，并增加格式拒绝检查及回归；不修改原生引擎。

现场退出后 visionControl.release 与 storage.closeSession 均成功；确认无在途任务或未知结果，再停止 Runtime。
安装 App 0.2.0-17，IPK SHA256 `652a800e9adb689da6b24057e502732bfbf6da443449903747c1f3543403ee81`，
依赖预检/单次安装退出码 0，16 个 App 文件哈希全部匹配，设备 --validate 通过。
正常重启 Service（PID 518）后恢复原 develop Launcher；没有改开机默认 profile，没有开启 Remote 或建立 ADB 转发。

主机证据 `/tmp/play-chess-v16-device-B4pj65Ha/`：payload-hashes.json、v17-payload-hashes.json、
vision-local-check.json、vision-service-check.txt、play-chess-v16-flow.json。
插件 IPK 哈希 `7be0bdc58f4aa4bb18d42e6d0d35ca08a56911a68d89970e7e1351321b3786ea`。
修正版后续开局/对弈结果按当前会话另行追加；此前失败不能写成开局已通过。

## 22. 修正版真机引擎复验与收尾（2026-11-04）

临时 Local 验证页更新为 0.0.2，复制与已部署 App 0.2.0-17 一致的 core.js，调用相同 Device.openEngine + C.opening。
不发送机械动作、check/commit/confirm 或合成走法，分别创建再关闭红/黑规则会话。
Runtime session `1efda169-fc0e-4df9-ae24-00ebf4d44418`：

- humanSide=red：game.open 成功，nextTurn=human，338ms；game.close 成功，16ms。
- humanSide=black：game.open 成功，nextTurn=robot，343ms；game.close 成功，18ms。
- done success=true/resourceHeld=false/unknown=false，Runtime busy=false/outcomeUnknown=false。

因此已确认修复后的开局格式被真实 game-engine 接受；此检查不能代替 0.2.0-17 UI 的完整实体对弈回合。
日志 `/tmp/play-chess-v16-device-B4pj65Ha/engine-v17-local-check.json`。
65 项 Node、9 项依赖检查及 0.2.0-17 浏览器流程通过；截图 `/tmp/play-chess-screens-8rz0dqkd`。
正常停止验证页后，按明确文件清单清理本轮设备临时 IPK 和六个验证文件，移除已空目录。
恢复原 develop Launcher；不改开机设置。完整人步/机器人实体应答、其他四棋种的实物识别、长稳及统计性能仍待验收。
