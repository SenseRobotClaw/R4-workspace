> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# play-chess 应用设计

版本：1.29；日期：2026-11-12。需求正本见 [requirements.md](requirements.md)。
本文记录已确认的产品行为和当前 `0.2.0-52` 的实现方案；设备验收及剩余接口缺口单独记录。

## 1. 设计目标与边界

统一五种棋类的设置、棋钟、实体键及插件编排，确保逻辑局面和真实棋盘一致后才推进回合。
覆盖 REQ-PC-001～020，不在 App 内重写原生标定、MCU 协议或插件的恢复算法。
模块已按下文分工落地，当前范围和验收映射见 [实现状态](implementation-status.md)。

## 2. 页面与按键

### 2.1 设置页面

1. 棋种页：只显示“对弈游戏”标题和五环图案；上排中国象棋、围棋、五子棋，下排国际象棋、国际跳棋。每个环对应一个真实按钮，名称仅作无障碍标识，方向键移动焦点、OK 选择。
2. 配置页：四种固定规格棋类采用棋力台阶；围棋先进入独立路数页（go-size），确认后进入棋力关卡页（config），再进入执方页。
3. 执方页：仅显示两个立体棋子，左右选择人类执方、OK 直接进入棋钟；机器人分配另一方。

棋力显示插件公告等级，可附易理解标签；未经标定不宣称对应真实段位。
围棋黑/白、中国象棋红/黑等颜色由棋种适配器映射，不能全局假定机器人先手或黑方先手。
先检查 `device.getCapabilities()` 中的 `game.list`，再调用 `game.list` 读取
`positionFormats/boardSizes/levels/sideVocabulary` 和分析开关。
路数、规则与棋力取视觉、摆棋、game-engine、设备能力的可用交集。
`game.list` 不创建对局 worker，可在设置阶段调用；真正 `game.open` 仍在整理完成之后。
返回上一步保留有效选择；更换棋种清除不兼容设置。

### 2.2 棋钟页面

参考 chess_ui/pages/ChessClock/ChessClockV3.qml 及 component/ChessRobotV2.qml、ChessHumanV2.qml 的大色块、大号时间和当前方突出设计。
固定左侧机器人蓝色、右侧人类橙红色，保持两个斜向分隔面板；颜色表示棋手区域，不代替实际执方。
正常界面顶部为棋种图标和棋力等级 title 栏，下方显示 SenseRobot/棋界大佬及累计耗时；执方图标位于区域外侧上角，不显示执方文字，活动方提高亮度并描边；语义用 aria-current 标识。
除专属 title 栏外无通用页头页脚、配置摘要、步数、阶段提示、进度或常驻按钮；不改变自由用时、暂停原因或真实准备状态机。
准备过程仍按类型检查、定位、整理、引擎顺序推进，零用时保持；状态与配置可按 Back 在菜单查看。
棋盘查看和模拟编辑入口移入菜单；无触屏设备通过实体 PlaceConfirm 提交落子，Enter 在正常棋钟无操作。
技术错误、摆棋需人工处理、验盘不一致弹出操作层，避免故障与继续入口被极简布局隐藏；Back 可打开菜单退出或恢复。
小窗口仍保留左右两块，不将双方纵向排列。

### 2.3 按键矩阵

| 页面 | Back / Escape | Home | Enter / OK | PlaceConfirm |
| --- | --- | --- | --- | --- |
| 棋种页 | 返回桌面 | 返回桌面 | 激活焦点选项 | 无操作 |
| 围棋路数页 | 回棋种页 | 返回桌面 | 确认路数进入棋力页 | 无操作 |
| 围棋棋力页 | 回路数页 | 返回桌面 | 确认等级进入执方页 | 无操作 |
| 其他棋类棋力页 | 回棋种页 | 返回桌面 | 激活焦点选项 | 无操作 |
| 执方页 | 回配置页 | 返回桌面 | 激活焦点选项 | 无操作 |
| 棋钟准备中 | 打开准备菜单 | 请求返回桌面 | 激活焦点按钮 | 无操作 |
| 棋钟对弈中 | 打开对局菜单 | 请求返回桌面 | 激活焦点按钮 | 人类回合提交走法 |
| 子菜单 | 关闭菜单 | 请求返回桌面 | 激活菜单项 | 无操作 |
| 终局弹窗 | 保持弹窗 | 请求返回桌面 | 激活再来/退出 | 无操作 |

方向键覆盖所有按钮和弹窗，弹窗期间焦点限于弹窗，关闭后还原焦点。
Enter 只有聚焦“落子确定”按钮并激活时才走同一确认入口，不能全局等价于 PlaceConfirm。
Runtime 负责长按 PlaceConfirm 的系统语音；App 不自建长按检测或录音。

### 2.4 子菜单和终局

App35：查看棋盘逐行逆序输出单元，显示列 displayX 对应原列 cols-1-displayX；Mock 的 cell:x:y 动作仍使用原始格点。只改变 DOM 排列，避免 CSS 镜像导致棋子文字翻转。开局语音按 game 分支：go/gomoku 播报“开始清理棋盘,请稍候”“清理完毕”，其余保留摆棋文案，TTS 失败降级及先行播报时序保持原实现。

对局菜单：继续对局、查看棋盘、悔棋、认输、退出对局；显示当前配置、步数和状态。围棋增加数子、形势分析和停一手。
准备菜单：继续准备、重试当前失败步骤、退出对局；尚无棋局时禁用悔棋和认输。
菜单打开暂停计时，并阻止下一业务阶段。后台摆棋任务已发出时继续串行查状态，界面明确提示当前任务仍在执行，
任务完成后不再进入下一阶段；菜单不是立即中断运动。退出/Home 通过 cancel 请求取消并等待 cancelled。
认输直接进入结果提示，中途退出直接返回棋种选择（先完成任务清理）；认输由 App 记录结果并关闭引擎，不虚构 game.resign 接口。
数子调用 `game.score` 后提供确认终局或取消继续；形势分析调用 `game.analyze`。
分析的 `historyScope:"position-only"` 表示未保留历史劫约束，不可拿建议直接控制机械臂。
围棋停一手以原棋盘和 `metadata:{pass:true}` 走人步检查/提交事务，不发送放子动作。

终局弹窗显示胜负、原因、用时和总步数，只提供“再来一局”和“退出对局”两个主要操作。
再来一局复用上局全部配置（含执方），先回收旧引擎会话，再创建新业务对局，重置时间和棋谱，
重新整理棋盘并调用 `game.open` 获取新 sessionId，不复用旧 checkToken 或 planId。
同一前台会话且定位仍有效时复用定位；棋盘移动、会话重建或映射失效时重新检查和定位。
终局退出返回棋种页；旧对局记录保留，瞬时句柄释放。

## 3. 状态所有权和模块

采用无构建 HTML/CSS/普通脚本，公共 `sdk.js` 保持模板副本。

| 模块 | 规划职责与唯一状态所有者 |
| --- | --- |
| `app.js` | SDK 连接、设置路由、实体键、生命周期和单轮调度 |
| `view.js` | 页面、菜单层级、方向键焦点；不直接发机械动作 |
| `controller.js` | 对局 ID、阶段、回合、局面版本及请求代次 |
| `core.js` | 配置约束、执方、规则、局面格式、初始目标局面 |
| `device.js` | 能力与权限检查、参数校验、默认串行 SDK 请求、开局受控并发和资源生命周期 |
| `clock.js` | 双方耗时、计时起点、暂停原因及快照 |
| `device.js` 存储适配与控制器 | 确认走法 JSONL、快照、结果和原子版本对账 |
| `mock.js` | 显式回环浏览器演示，模拟事务和棋盘，不实现棋类规则/搜索 |

调用链：输入 → 页面业务入口 → 对局控制器 → 适配器 → sdk.js → Runtime → Service → 插件。
引擎维护规则会话，对局控制器维护已确认局面的业务记录，真实棋盘由视觉观察提供事实；
三者不一致时进入恢复态，不由界面自行猜测下一回合。

## 4. 准备和对弈状态机

```text
SELECT_GAME → CONFIGURE → SELECT_SIDE → PREPARE_ARM → CHECK_BOARD → LOCATE_BOARD
  → (ARRANGE_BOARD ∥ INIT_ENGINE) → AWAIT_OPENING → HUMAN_TURN 或 ROBOT_PLAN

HUMAN_TURN → HUMAN_VALIDATE → HUMAN_COMMIT → ROBOT_PLAN
ROBOT_PLAN → ROBOT_EXECUTE → ROBOT_VERIFY → ROBOT_CONFIRM → HUMAN_TURN

规则终局 / 认输 → FINISHED → RESULT
RESULT → 再来一局：ARRANGE_BOARD（定位失效则 CHECK_BOARD）
RESULT → 退出：SELECT_GAME

运行阶段可进入 PAUSING / PAUSED / RECOVERING / OUTCOME_UNKNOWN
```

### 4.1 准备顺序（REQ-PC-006～009）

1. 机械臂准备：调用一次 `arm.resetJoint`；插件正常路径直接归零，失败后在同一请求内执行一次 MCU reset → getStatus → 归零恢复。只有 `completed:true/state:"ready"` 才继续，失败停在机械臂准备阶段（PREPARE_ARM），不创建视觉会话。
2. 类型检查：准备成功后捕获同次左右双目帧，调用棋盘分类；核对棋种和规格。
3. 棋盘定位：匹配后复用视觉会话并定位，校验坐标与映射身份。视觉初始化不等于对弈引擎初始化。
4. 整理棋盘：播报“开始摆棋,请稍候”，直接调用 `arm.setBoardMode(confirm=true)` 配置目标模式，不先调用 `arm.getStatus`；随后向摆棋插件提交初始目标局面。中国象棋、国际象棋、国际跳棋摆棋；围棋、五子棋清空。
5. 初始化对弈引擎：与第 4 步并行调用 `game.open`，传入 `game/position/humanSide/firstSide/level/options`，保存 `sessionId` 并校验规范化局面和 `nextTurn`；不要求回包回显 level。并发仅覆盖引擎和初始摆棋，机械动作仍由摆棋插件串行管理。
6. 摆棋任务 completed 且引擎初始化成功后播报“摆棋结束”，再根据引擎确认的先手进入回合并开始计时；人类先行时按实际执方追加播报“执红先行”“执白先行”或“执黑先行”。TTS 失败只写日志，不改变业务结果。

棋盘模式不能代替视觉类型检查。`arrange_board` 不读取 `arm.getStatus`，避免 MCU 状态读取失败被错误路由为重复摆棋准备。摆棋插件可能因原生任务管理自行重新定位，App 不绕过该流程。
摆棋 completed 已包含最终局面复核和资源释放，不再追加重复 Home、验摆或人工完成确认。
清空是目标空局面的整理任务，必须有对应 profile、局面方言和库存处理支持，不能以 UI 清空代替实物清空。

### 4.2 人类回合（REQ-PC-010）

App31 以 rejectHumanMove 统一处理无变化、pass 棋盘变化及 legal:false：清除候选与旧令牌，返回 human 并打开 move-feedback 弹窗。提示不作为设备故障，不暂停人类棋钟；返回按钮或 Back 关闭后可再次确认。confirm 同时检查 dialog，防止弹窗期间重复提交。PLAY_CHESS_HUMAN_REJECT 记录棋种、ply、类别、差异数及可选 reason；PLAY_CHESS_HUMAN_DIFF 每条最多四格，输出 0 起始棋盘解析坐标及前后棋子，不输出凭据或图像。当前公开契约不保证 reason，因此缺失时保留 not-provided。

按 PlaceConfirm 或屏幕按钮后，冻结本次请求入口，采集新观察并解析完整走法。
视觉变化仅是候选，不自动提交。合法性校验成功才提交引擎、更新局面版本、写棋谱、切换棋钟。
无变化、识别不确定或非法时停留人类回合；规则返回终局时直接进入终局处理。
统一使用 `game.checkHumanMove({sessionId,position})`；先检查 `terminal.ended`，终局时可能没有令牌或走法。
合法且未终局时保存 `checkToken`，用相同 `position` 对象（包括 metadata）调用 `game.commitHumanMove`。
重新检查会使旧令牌失效，成功提交消费令牌；不能因回包丢失重发 commit。

### 4.3 机器人回合（REQ-PC-011）

App36：显式 robot_execute 重试设置 motion.refreshRequired。executeMove 统一先调用 prepareMotionRetry：持久化 inFlight 后执行 arm.resetJoint，明确 completed:true/state:"ready" 才清除在途标志并继续。复位失败或完成证明无效保留 unknown/inFlight，不采图或发出取放。无论是否已有命令，都遵循此顺序。尚未生成命令时再 observe，再重新查询棋盒资源和精确坐标；已有命令时 refreshMotionCommands 以 checkpoints[index]（取放全部完成则 expectedPosition）核对新观察，按原逻辑 endpoints 从 index 起重建后续指令，检测剩余所需棋盒资源并用新 nativeFen 解析棋盘格点。成功后替换命令后缀，保留已执行前缀和 index。吸空自动恢复已产生新观察时直接用该观察重建后缀，避免重复拍摄。失败保留刷新要求；不得因重试重复取子、重新 plan 或重新分类/定位。

App33 将 moveResources 的明确业务错误 `UNAVAILABLE: No usable supply piece or discard slot` 在 App 内规范为 INVENTORY_MISSING，不设置 cleanupFailure；用户整理棋盒后沿原计划重试资源查询。其他 UNAVAILABLE 继续保留失效诊断。robot_execute 明确失败且无 motion.inFlight、device.unknown、cleanupFailure 时允许按检查点重试；TIMEOUT/OUTCOME_UNKNOWN 不通过此规则放行。取放失败已有的 unknown 标志及吸空恢复边界保持有效。

`game.planRobotMove` → 保存唯一 planId/basePosition/expectedPosition/move → motion.js 完整编译
→ 必要时 visionControl.moveResources 获取棋盒供子/弃子点 → 串行 arm.moveTo → arm.resetJoint
→ 以 expectedPosition 调用 game.confirmRobotMove → 保存棋谱 → 人类回合。
正常走法不创建摆棋任务，不在动作后观察、定位或识别棋盘。pass 不移动机械臂，直接确认引擎目标局面。
confirmed:false 保留计划并暂停，只重试确认；不重做机械动作。终局先检查 terminal.ended。
命令列表在第一条动作前完整校验；每条动作发送前保存 inFlight，成功后保存下一 index。
超时或完成回包无效保留结果未知，不自动从头执行；棋谱写失败仅重试同一事件写入。
取子仅在 `DEVICE_ERROR + nativeCode=26 + MCU_PICK_EMPTY` 三项同时成立时进入受控恢复：调用已公告的 `arm.recoverEmptyPick`，确认复位完成后观察失败指令前的中间棋盘。首次一致则只重试原取子；第二次一致则暂停，等待人工调整来源棋子，用户重试时先再次验盘再续发原取子。吃子、供子等复合动作使用逐命令检查点，已确认的前序指令绝不重放。放子失败、其他原生码、超时和无效回包均没有“未取到棋子”的确定结论，维持结果未知锁止。

### 4.4 棋钟

默认自由用时，单位毫秒，显示到秒；活动阶段使用单调时间差而非定时器次数累计。
人类计时至合法提交完成，机器人计时覆盖思考、动作和确认；普通采集/校验耗时计入当前方。
准备、菜单、技术暂停、后台和结束阶段不计时。暂停原因分别记录，关闭菜单不能解除设备故障暂停。
设备故障造成的验证失败进入技术暂停；普通非法走法仍计人类时间。
每个确认局面保存双方耗时快照，悔棋恢复对应快照。限时、读秒等细则需规则适配器明确后启用。

### 4.5 悔棋与恢复

默认恢复至人类上一走法前；机器人已应手时一并撤销。`game.undo` 以 revision 与原始动作历史生成目标，不能用 FEN 重开替代。
先暂停和结清在途任务，视觉核对当前实体盘，再回退引擎、恢复实物、视觉复核目标，最后恢复棋谱与棋钟。
围棋等可能依赖完整历史，不能仅用局面重启冒充规则历史恢复。
`game.undo` 不执行实体动作；App 不能用合成棋盘调用 `confirmRobotMove` 冒充历史重放。摆棋或复核失败后保持锁止。
任一步失败保持恢复态，不能只回退 UI 或计时。

## 5. 插件契约与当前缺口

以下为本地 API 文档核对结果，能力仍以锁定发行版本及设备公告为准。
当前清单已声明本轮真实调用所需权限；能力缺失时阻止开局，不回退成 Mock 成功。

| 能力 | 本应用接入的方法 | 当前权限 | 边界 |
| --- | --- | --- | --- |
| 能力与输入 | `device.getCapabilities`、`connect({onKey,onState})` | `device.read`、`input.keys` | 实体键依赖 mcu-control |
| 棋类视觉编排 | `visionControl.initialize/classify/locate/observe/release` | `vision.observe` | 一局复用原生会话，短期帧/检测原生释放 |
| 摆棋 | `piecePlacement.getProfiles/submit/getStatus/resume/cancel` | `piece.placement` | 使用异步任务，禁止混用同步 advance |
| 机械臂 | `arm.getStatus/setBoardMode` | `device.read`、`arm.motion` | 运动由 piecePlacement 内部调用机械臂插件 |
| 多棋种引擎 game-engine | `game.list/open/checkHumanMove/commitHumanMove/planRobotMove/confirmRobotMove/analyze/score/close` | `game.play` | 十方法契约 1.0；单实例单局，sessionId 绑定 App 调用域 |
| 私有存储 | getRecord/putRecord/createSession/appendEvent/closeSession | `storage.read`、`storage.write` | active-game 检查点与分片 JSONL 棋谱 |
| 中文语音 | `tts.speak` | `tts.speak` | 准备进度提示；失败不阻断开局，不自动重播 |

API 正本：视觉（上游参考：`../../docs/plugins-api/vision-control.md`）、摆棋（上游参考：`../../docs/plugins-api/piece-placement.md`）、
机械臂（上游参考：`../../docs/plugins-api/arm-control.md`）、引擎（上游参考：`../../docs/plugins-api/game-engine.md`）、语音（上游参考：`../../docs/plugins-api/tts-control.md`）、
相机（上游参考：`../../docs/plugins-api/camera-control.md`）。

### 5.1 已实现能力与验收层级

`game-engine` 当前可联调包为 `sdk-plugin-game-engine 0.3.0-r15`，最低 Service 为 `0.3.0-r10`。
五类真实引擎均已接入；每局独立 worker 按需加载，close、终局或故障回收。
插件实施记录报告已完成 ARM32 构建、验包、安装和 Remote 计算验证，包括五棋种事务、围棋分析/计分/pass、
国际象棋特殊走法及跳棋连续跳吃。这是插件方已有证据，本轮未重跑；实体棋盘、机械臂联动和 play-chess Local 验收仍待完成。
`available:true` 仅是库和许可提供方可探测；open 仍校验具体模型、许可和符号，须处理 UNAVAILABLE/DEVICE_ERROR。
不得把旧 Runtime 的 `chess.start` Mock 当作 `game.*` Mock，也不回退至 `chess.*` 混用局面和令牌。

### 5.2 棋种映射与局面适配

下表来自当前 API，仅用于适配设计；界面可选项仍以运行时公告和完整能力交集为准。

| 产品棋种 | game-engine game / format | 视觉与摆棋 gameType | 引擎棋盘 / 等级 |
| --- | --- | --- | --- |
| 中国象棋 | xiangqi / xfen | chinese-chess | 9×10 / 1～9 |
| 围棋 | go / stone-fen | go | 9、13、19 路 / 1～5 |
| 五子棋 | gomoku / stone-fen | gomoku | 9、13、15、19 路 / 1～10 |
| 国际象棋 | chess / fen | chess | 8×8 / 1～10 |
| 国际跳棋 | draughts / fen | international-draughts | 8×8、10×10 / 1～10 |

引擎局面结构为 `{format,value,metadata:{}}`；国际象棋需完整六字段 FEN，跳棋为棋盘加 w/b，
stone-fen 使用 b/w、按行分隔和十进制连续空位。视觉 nativeFen 与摆棋 fenDialect 需显式转换，不能字符串直通。
围棋 options 包含 boardSize、ruleSet、komi、handicap、twoPassEnds；五子棋含 boardSize、forbiddenMoveRule；
国际象棋/跳棋含 boardSize，中国象棋 options 为空。仅接受 API 公告选项。
围棋 komi 当前用于计分，搜索使用模型内部策略；等级为各棋种独立搜索档位，不对应已标定段位或 ELO。

### 5.3 剩余依赖与限制

- 当前无通用悔棋/历史重放接口，需插件方定义恢复语义；围棋计分本身不代表双方同意终局。
- 视觉文档补充说明 r16 起支持 go-19；本应用要求 r18，并仍在开局定位时验证实际规格，不仅依靠引擎列表。
- 引擎五子棋支持 9/13 路，但当前视觉和摆棋仅列 15/19 路；完整实体对弈不能展示未经交集验证的规格。
- 通用停止动作接口未公告，界面不能虚构 `arm.stop`。暂停和 Home 依据实际任务取消和 Runtime 导航语义。
- 当前平台锁不能视为完整五棋种能力已验证；业务接入时再核定最低插件版本与发行锁。

## 6. 数据、单位和一致性

业务快照建议结构（App 内部模型，不是新增插件请求字段）：

```text
GameConfig: gameType, profile, ruleSet, level, humanSide, clockConfig
GameSession: gameId, engineSessionId, phase, turn, positionVersion, confirmedPosition, checkToken, pendingPlan, result
MoveRecord: moveId, beforePosition, afterPosition, move, clockBefore, clockAfter
ClockState: humanElapsedMs, robotElapsedMs, activeSide, pauseReasons
Operation: operationId, generation, basePositionVersion, kind, sent, outcome
Checkpoint: schemaVersion, gameId, config, confirmedHistory, clocks, pendingOperation
```

`engineSessionId/checkToken/planId` 仅用于当前活跃会话；重建会话后全部失效，不用持久化令牌续发动作。
统一检查 `terminal:{ended,winnerSide,outcome}`；win/loss 相对人类，ended 时自动释放引擎。
位置保留方言身份，不把所有棋种强制解释为象棋 FEN。视觉原生坐标不推测单位；
`arm-world` 按公开契约使用毫米，棋盘格按 board/grid 使用，禁止由 App 猜标定矩阵。
引擎 `move.steps` 使用标准棋盘左上 (0,0)，x 向右、y 向下，不能直接用作机械臂坐标。
适配器必须保留 move.kind、attributes.effects（放子/提子）、rookMove、capturedAt、升变信息、
跳棋路径及 attributes.captures，不能只执行起终点。实体棋盘朝向另行映射。
只使用同观察、同映射的坐标和句柄，检查分页完整性及数值范围。
动作结果区分未发送、在途、完成待复核、已确认、明确失败和结果未知。
请求关联局面版本与代次；迟到只读结果可丢弃，已发副作用必须保留对账信息。

## 7. 生命周期与异常

所有 SDK 请求（包括启动查询、状态轮询和释放）串行；轮询上一轮完成后再安排下一轮。
停止旧轮询、递增代次，不能将迟到回包用于新局。错误必须保留 code 并显示可理解说明。

| 情况 | 行为 |
| --- | --- |
| 棋盘类型/定位失败 | 停留当前准备阶段，可重试，不移动棋子 |
| 摆棋需人工处理 | 显示 requiredAction，处理后 resume 同一任务，不重复 submit |
| 取消摆棋 | 等 cancelled，不把 cancellation-requested 当已完成 |
| 引擎变更请求超时 | 锁定该引擎会话；不假定未提交，进入恢复 |
| 机械动作未知 | 保留诊断，按机械臂已公告恢复规则受控重试一次或自动 Home；禁止整步重放 |
| 棋盘与计划不符 | 暂停、重新观察和恢复；不再次发送已执行动作 |
| 后台/关闭 | 暂停计时、停止轮询、保存业务快照，按资源所有权清理 |

Home 必须最终调用 `sdk.navigation.showLauncher()`，不得被只读查询等待阻塞。
Runtime 可因已发状态变更或未知结果拒绝导航，此时留页说明原因，不能假装动作取消或已回桌面。
返回桌面可能销毁子页面，因此不依赖 JS 内存保留棋局。重入从私有快照恢复业务，
重新连接、重新取能力和新句柄，核验真实棋盘并重建引擎后才能继续。
`game.close({sessionId})` 释放会话与 worker，不能当作后台后引擎仍存活；退出和切换棋种须显式关闭。
同一已关闭会话可重复 close，但创建新局后旧 ID 不保证可用；活动局未关闭时再次 open 返回 BUSY。
worker 有界等待约 35 秒；worker 超时/崩溃/坏回包返回 DEVICE_ERROR 并回收会话。
Runtime TIMEOUT 不等价于 DEVICE_ERROR，不能假定会话或动作已取消；不重发 commit/confirm，先恢复对账，
明确回收仍活跃会话后才重新 open。历史无法可靠重建时保留恢复失败状态及退出入口。

## 8. 兼容性、取舍与验证

采用模板无构建方案，减少 Qt module 和运行库兼容问题。资源相对路径、网络 deny，
不引入 CDN、Worker、iframe 或设备 Node 服务，不修改公共 sdk.js 承载业务。
单文件 ≤16 MiB，总量 ≤64 MiB，条目 ≤4096；文档和测试从部署白名单排除。

选择显式落子确认以匹配用户操作和实体键，接受一次额外按键；自动视觉只生成候选。
选择机器人完整动作时间计入机器人用时，使棋钟含义明确；休闲菜单可暂停，不作为赛事计时方案。
开局、悔棋及乱局恢复采用摆棋插件；正常走法由 motion.js 编译并直接调用机械臂。

验证分层：静态清单和目录 → 主机业务测试 → 浏览器/桌面 Mock → IPK → Remote → Device Local。
业务测试重点覆盖非法走法不提交、重复确认不双发、过期计划不运动、未知动作不重放、
再来一局保留配置且创建新局、Home 拒绝不丢状态、悔棋恢复历史与时间。
Mock 只证明流程与显示，不证明识别准确、规则完备、计分正确或机械臂实体效果。
真机需逐棋种验证完整回合、吃子等复合走法、按键、暂停、Home、重入及终局。
回滚使用先前已验证 App 包，遵守部署状态守卫；回滚不能消除在途动作或结果未知。

## 9. 本次契约核对来源

2026-11-03 核对本仓 game-engine API（上游参考：`../../docs/plugins-api/game-engine.md`）、
插件 API 索引（上游参考：`../../docs/plugins-api/README.md`），以及相邻 web-plugins 的
`game-engine/manifest.json`、`README.md` 和 `docs/03-implementation-status.md`，
插件源码提交为 `6bd0cde8381b15b3edb94204e07e74bb92bab7e1`。
以上为 1.1 文档同步时的核对来源；1.2 已增加运行代码、game.play 和 game-engine r15 等依赖，
未修改插件源码或平台锁，仍需核验平台资源；
完整异步摆棋还需按当前 piece-placement r49 与 Service 集成基线独立核定，不能仅检查引擎最低 Service。

## 10. 首版实现细节与接受的限制

### 10.1 实体走法执行

App32 修正下文通用执方映射对黑白子棋种的错误泛化：go/gomoku 在 Motion.point 校验范围后直接返回引擎格点。引擎棋盘来自 observe.nativeFen，没有做镜像，因此 resolveCoordinates 查询也不能镜像；原生回包已是机械臂 board 浮点坐标。其余棋种继续使用原映射。真机五子棋人执黑案例：引擎白子 (9,9)，旧动作误查询 (5,9)，下一次视觉报告白子从 (9,9) 消失、在 (5,9) 出现，连同新黑子共三格变化，导致 legal:false。本修复查询 (9,9)，不改变局面、执方或棋盒坐标。

motion.js 解释坐标移动、吃子、围棋放子/提子、国象易位/吃过路兵和国跳连续跳吃；
将编译后的棋盘与 expectedPosition 比较，拒绝遗漏效果。实体升变/升王因换子契约缺失，在动作前拒绝。
棋盘规范坐标按人类执方映射到 MCU board/grid，与现有中象 engineArmPoint 一致；所有棋种在机械动作前以该映射后的整数格点调用 `visionControl.resolveCoordinates`，用回包的 `frame:"board"` 浮点 x/y 替换动作坐标。人步确认保留 FEN 摘要，原生会话保留同帧检测和图像；机器人直接使用该快照，首手机器人才补一次观察。每批最多两个取/放点，复合走法分批但使用同一 FEN；FEN 不匹配、回包格点不一致或出现非有限数值即拒绝整段动作，不回退整数坐标。分类和棋盘定位仅在开局各执行一次，后续重试或异常均不重新执行；资源失效须重新开局。其他棋种实体朝向仍需真机逐项验收。
棋盒坐标来自 moveResources 的同一帧检测/分割，保持原生 grid，不二次镜像；piece-box 使用固定高度 255，board 取放高度 220。
棋盒资源请求只做库存/空位观察，不调用原生 rearrangement 或 piece-placement，不负责执行机械动作。
开局使用 scenario=opening；乱局恢复使用 scenario=restore，目标为最后确认局面。悔棋接口缺口保持明确。

### 10.2 视觉和局面

当前使用 vision-control 的一局一会话方案，详见第 23 节；原先每次观察独立申请/释放的方案已被替代。
视觉 nativeFen 先按棋种与尺寸严格解析，再编码成规范棋盘；引擎与摆棋分别使用自身方言。
国象观察仅含棋盘时，根据上一确认 FEN 和棋盘变化维护行棋方、易位权、过路兵格与计数，
合法性仍由 game.checkHumanMove 判定；执方/棋盘朝向、特殊走法和原生编码必须逐项实机核对。

### 10.3 棋谱、版本与生命周期

active-game 为 ≤64 KiB 的检查点，保存配置、最后确认局面、棋钟、阶段、待确认目标和待写记录，
不保存可重用的 engineSessionId/checkToken/planId。完整走法写入 app-storage JSONL 会话，
每个 JSON payload 拆成 ≤400 字符的 move-part，按 move-步数-分片索引组成稳定 eventId。
追加丢包可幂等重试；检查点丢包只读核对 expectedRevision+1 和语义相同的内容，不覆盖其他写入者。

后台和 Home 停止下一轮调度及计时，保存快照、请求取消任务并显式关闭引擎。
只读请求不阻止一次导航尝试；Runtime 拒绝时待当前阶段结清后继续清理/导航，不伪造已经回桌面。
当前没有历史导入契约，关闭引擎后旧局不能继续；重入展示已保存记录，允许沿用配置重新开局。
这只完成 REQ-PC-019 的保存与导航部分，完整续局和悔棋仍未验收。

### 10.4 UI 与验证入口

view.js 渲染普通 button 与模态框，方向键按几何位置移动焦点，模态框限制 Tab 和方向键作用域，关闭还原焦点。
app.js 只注册一次 SDK 回调；Qt 由 onKey 接收，普通浏览器由 DOM keydown 接收，过滤重复事件。
Mock 仅在非 Qt 回环地址显式启用，界面始终标注；不实现真实规则，六步后产生演示和棋。
首版仅开放自由用时；棋力由 game.open 固定，未提供局中换级入口，所以不调用 game.setLevel。

文件白名单、权限、最低包版本与命令以 README、app.json 和 tools/app_dependencies.py 为准。
源码和打包均无外部依赖；完整主机、浏览器、包检查结果见 verification.md，不能据此宣称设备联动通过。


## 11. 真机部署后的观察修正（0.2.0-2）

Local 首次落子观察在 visionChess.detectPieceInBoard 返回 DEVICE_ERROR。
实现复查发现每次观察均重新创建视觉引擎，而准备阶段的定位引擎已经释放，不能沿用其内部定位状态。
当时版本 observe 在新建引擎中，使用同一帧先 boardLocate、校验 8 个三维角点，再调用 detectPieceInBoard。
Mock 也要求每个新引擎先定位后检测，并新增对应回归测试；主机通过不替代本次修复的真机复验。

初始化输出 PLAY_CHESS_DISCOVERY 白名单配置摘要，状态变化输出 PLAY_CHESS_STATE，SDK 错误输出方法/码/消息；
不记录帧、媒体、许可、会话令牌或存储内容。详见 [真机记录](validation-history/device-verification-2026-11-03.md)。


## 12. 五环首页与中文名（0.2.0-4）

App ID 仍为 play-chess，清单 name、HTML 标题与界面品牌统一为“对弈游戏”。
首页不渲染通用 header/footer、步骤、连接状态、恢复横幅或操作说明，只保留标题及五个环。
连接状态保存在 DOM 数据属性供主机验证，设备能力检查继续执行；不可用原因在用户尝试选择后弹窗显示。
上局记录继续保存，选择相同棋种时自动复用仍有效的规格、棋力和执方，不占用首页提示区。

assets/five-rings-v2.png 为内置 image_gen 编辑生成后按页面背景合成的立体资源，五个环为上三下二构图；
每个环内部由对应棋盘和棋子铺满，不保留标签留白，棋种名称仅放入按钮 aria-label，不显示文字。
CSS 热区按图片中各环位置对齐，焦点使用 10px 亮蓝圆形描边（小屏 8px），配白色和深蓝外边线，不改变元素定位。
首页仅有五个棋种焦点，现有几何方向导航负责上下左右选择；从配置页返回还原该棋种焦点。
图片随包发布，资源清单和回归包含图片路径与完整性；生成提示词与资产说明见 assets.md。

## 13. 棋力配置两种布局（0.2.0-5）

非围棋棋种的 catalog 仅保留固定规格：中国象棋 9×10、五子棋 15 路、国际象棋 8×8、国际跳棋 10×10。
固定规格必须仍通过引擎和摆棋/视觉能力交集；不可用时阻止进入，不偷偷选择其他尺寸。旧记录尺寸不匹配时复用有效等级与执方并采用固定规格。
台阶采用 stairs-9-v1.png / stairs-10-v1.png 完整立体楼梯，分别匹配当前公告的 9 级与 10 级。
单张底图包含连续踏面、立面和侧板；不再拼接单级木块。踏面热区按图中坐标对齐，数字由 HTML 绘制。
正常页面只有楼梯、等级数字及中文描述，移除页头、页脚、标题、连接提示、已选等级及上一步/下一步按钮。
方向键仅改变踏面焦点，叠加亮蓝多边形轮廓；不改变底图，不触发设备请求。边界停留。
OK 确认当前焦点的等级并直接进入执方页；实体 Back 回棋种页、Home 回桌面。
从执方返回台阶页聚焦已确认等级，配置仍复用。

App37 将围棋拆为 go-size 路数卡片页和 config 棋力页。路数卡片只展示能力交集中的9/13/19路，使用360×360的RGB图片与页面路数文字；选中与焦点分别表达。
当前 game.list 的 levels 为棋种级集合，9/13/19 路共用该集合，不生成虚构的按路数段位或级别。
切路数保留仍有效的等级。路数页左右选择、OK进入棋力；棋力按公告等级升序排列，每屏3关，左右跨越第3/4关时平移整屏，反向对称，首末关不循环。末页不足3关时不创建虚构等级按钮。全部页面的背景图节点预载并保留，翻页只改变 track transform、可访问性与焦点，不重新请求资源。
从首页进入配置页，台阶聚焦已确认等级，围棋聚焦已选路数；从执方页返回聚焦已选等级并保留配置。

## 14. 当前引擎等级中文描述（0.2.0-7）

描述集中在 core.levelDescription，按棋种与真实 level 值查表，不影响传给引擎的等级。
仅渲染当前公告等级；未映射等级保持数字，不按数组位置或其他棋种套用名称。
台阶踏面显示数字与中文描述，跟随底图透视方向；按钮 aria-label 同步描述。
围棋关卡牌匾叠加“第 n 关”，下方显示棋力描述，三个路数共用当前插件的五档公告，19 路不套用旧版 20 档段位。

| 棋类 | 按当前 level 的中文描述 | 适配依据 |
| --- | --- | --- |
| 中国象棋 1～9 | 入门、入门、入门、初级、初级、中级、中级、中级、高级 | chess_ui/pages/JdPay/JdMenuSelected.qml 的阶段分组 |
| 五子棋 1～10 | 初出茅庐、崭露头角、渐入佳境、融会贯通、炉火纯青、运用自如、出神入化、傲视群雄、登峰造极、天人合一 | chess_ui/configs/Texts.qml 原十档文案 |
| 国际跳棋 1～10 | 入门、初学、容易、普通、提高、中等、较难、困难、专家、大师 | chess_ui/r4/draughts/breakthrough/ChooseLevel.qml 原十档文案 |
| 围棋 1～5 | 初级、中低、中级、中高、高级 | chess_ui/go/GoBattle/ChooseLevel2.qml 五档文案，适配当前所有路数 |
| 国际象棋 1～10 | 基础、基础、初级、初级、中级、中级、高级、高级、大师、特级大师 | 使用 chess_ui/r3/configs/Texts.qml 阶段名称，压缩适配当前十档 |

国际象棋原有 25 档，此处十档分组属于当前 App 的产品适配，非 chess_ui 原始一对一映射；
不附加 ELO 分数或段位，不声称插件已完成对应棋力标定。

## 15. 极简双棋子执方页（0.2.0-8）

参考 web-xiangqi/index.html 的红帅/蓝将双棋子选择，新增独立棋子图集 side-pieces-v1.png；运行版已合成页面底色，不含 Alpha。
图集两列四行，由内置 image_gen 生成；通过 CSS 单元窗口按棋种/执方取图，不依赖其他 App 资源。

| 棋种 | 左侧人类执方 | 右侧人类执方 |
| --- | --- | --- |
| 中国象棋 | 红帅 / red | 蓝将图案 / black |
| 围棋、五子棋 | 黑子 / black | 白子 / white |
| 国际象棋 | 白王 / white | 黑王 / black |
| 国际跳棋 | 白棋饼 / white | 黑棋饼 / black |

正常页面包含“棋种名·选择执方”标题、两个棋子按钮及底部左右/OK/Back提示，无通用页头页脚或进入棋钟按钮。
名称与先后手放入 aria-label，已确认执方为 aria-pressed；视觉仅以蓝色圆形轮廓标记当前焦点。
进入页面聚焦上次已确认的人类执方；左右键切换，边界停留，移动焦点不调用 SDK。
OK/点击对应棋子，校验 sideVocabulary 并保存 humanSide，复用原 start() 进入棋钟准备流程；
原 loading 与阶段守卫防止重复确认。Back 回配置保留等级/路数，Home 沿用统一桌面导航。
图案颜色不改变引擎执方值，中国象棋蓝将仍对应 black。

## 16. 象棋非正方形棋盘尺寸适配（0.2.0-9）

原 matchesSize 只接受整数边长和 {rows,cols}，遗漏引擎 {width,height} 表示。
现在分别按 cols/rows 对应 width/height，严格比较，不交换方向、不将 9×9 当作 9×10。
Mock 象棋公告改为 {width:9,height:10}，回归验证正向匹配、颠倒、方形和字符串尺寸拒绝。

能力不就绪原因拆分为引擎不可用、无有效等级、无匹配棋盘、格式不匹配、执方不匹配、视觉/摆棋能力不可用。
原合并 PLAY_CHESS_DISCOVERY 在 Runtime 单行限制下截断，改为每棋种一条 PLAY_CHESS_GAME，
仅记录棋种、可用性、原因、尺寸、格式、等级、执方及通过筛选的 profile；缺失能力另记 PLAY_CHESS_MISSING。
不记录帧、许可、会话令牌或存储内容。

## 17. 极简双区棋钟（0.2.0-10）

仅修改棋钟展示与入口组织，不修改引擎/视觉/摆棋事务。立体执方图标复用 side-pieces-v1.png，
0.2.0-13 起蓝红色块与斜向分隔改为完整立体背景 PNG，当前方通过文字亮度和 aria-current 标识，无网络依赖。
返回菜单进入棋盘时先关闭菜单暂停原因，再加入 board 暂停原因；关闭棋盘按既有确认/计时契约继续。
重试入口从错误弹窗或菜单进入，菜单中的重试先关闭菜单再调用 controller.retry，不解除故障暂停以外的独立原因。
正常棋钟无按钮，Back/Home/PlaceConfirm 保持原入口，所有模态操作仍支持方向键与 OK。
DOM data-phase/data-ply/data-can-confirm 及配置摘要用于分层验收，不向用户展示实现字段。

## 18. 棋钟标题栏与棋手身份（0.2.0-11）

专属 clock-titlebar 左侧以 five-rings-v2.png 对应环的圆形裁切显示棋种图标；右侧显示“棋力 n 级 · 中文描述”。
复用现有资源，无新增网络或图片依赖，不显示通用品牌页头与连接信息。
机器人固定名 SenseRobot，图标固定在左面板左上角；人类固定名棋界大佬，图标固定在右面板右上角。
棋子图集仍按真实执方取图，界面去掉红/黑/白方标签；aria-label 继续表达棋手名字与执方，不改变实际配置。
标题栏高度固定，余下空间保持左右双区与大号时间；小窗口缩小图标和文字，保持同样结构。

## 19. 对战闪电与身份同行布局（0.2.0-12）

双区中间加入金色闪电图案，使用内联 SVG，标记 aria-label=对战，不接收焦点或指针事件。
双方棋子图标与名字放入同一个 flex 身份行：SenseRobot 左上对齐，棋界大佬右上对齐。
计时绝对定位在各自区域的几何中心，不因名字或图标大小产生偏移。
1280×720 时专属标题栏从 86px 加高至 112px，棋种图标从 60px 放大至 80px，棋力字号 30px；
棋钟区域紧接标题栏，间隔 12px，取消先前区域高度 88% 引入的大块空白。
中小窗口分别缩小标题栏、图标及闪电，保留两侧布局。无引擎、计时或准备流程修改。

## 20. 立体蓝红背景图片（0.2.0-13）

内置 image_gen 生成 clock-panels-v1.png；运行版为 1224×572 RGB，包含完整左蓝/右橙红双区。
用倒角、边缘高光、侧面厚度与柔和阴影增强立体感；中间通道和外部已合成棋钟深色背景。
clock-panels-art 是绝对定位的纯背景，与双区共用可用区域和响应式留白，pointer-events:none、aria-hidden。
删除原 player::before 的 CSS 渐变与裁切色块，不叠加重复平面背景；动态文字、棋子、计时、闪电继续由页面绘制。
当前方的姓名和时间保持全亮，非当前方文字适度降低亮度；背景为整张固定图片，不切换或重绘。
所有文字与互动不烘焙进图片；资源随包离线发布，最终生成提示词见 assets.md。

## 21. 闪电对齐背景间隙（0.2.0-14）

根据 clock-panels-v1.png 在闪电高度处的透明通道中心，闪电水平定位从 50% 改为 48.3%。
1280px 宽时向左约 22px，垂直位置、大小和交互不变；随容器宽度成比例缩放。

## 22. 准备重试、全屏菜单与数子确认（0.2.0-15）

### 22.1 准备与摆棋失败

检查类型、定位、摆棋、开局任一步失败均弹出两个入口：重试、退出。
重试重复当前阶段，不回放之前已成功阶段；已知失败的 game.open 可以重新尝试同一标准开局。
摆棋人工暂停/阻挡用 resume 恢复同一任务；明确 failed/cancelled 时确认旧任务已结束并释放本地任务身份后重建同一目标。
正常机器人行棋没有摆棋任务；乱局恢复只重建最后确认局面的 restore 任务。
重试发现任务实际 completed 只核对完成结果，不再 submit。outcome-unknown、清理失败或未确认副作用不重发，重试入口禁用并解释。
退出只发一次 cancel，后续查询状态，确认 completed/cancelled/failed 等已结束状态后关闭引擎与棋谱、返回棋类选择；未知结果不能借退出抹除。
Home 同样关闭本页已知棋谱会话，避免仍持有可写会话；不尝试清理其他调用域或猜测未知会话。

### 22.2 菜单与结束

Back 打开独立全屏 List 菜单；上下依序选择、OK 执行、Back 回棋钟、Home 使用统一桌面导航。
菜单包含悔棋、认输、退出；围棋另有数子、形势分析、停一手；棋盘查看入口保留。
认输不再二次询问：清理记录后显示“您已认输”，可复用配置再来一局或退出对弈。
退出不再二次确认，但仍必须完成在途任务取消和会话关闭；取消期间显示处理中，不能继续发出业务动作。
悔棋的实体目标为前一轮机器人完成后的局面；需要引擎同时恢复历史/回合/特殊权利/劫约束。
已回读真机插件公开方法目录，只有现有十个 game.* 方法（含 setLevel），无 undo/历史恢复。
因此本轮悔棋选择后说明接口缺口，不调用摆棋伪造已回退，目标仍待插件补齐；详见 engine-undo-requirements.md。

### 22.3 围棋数子

先观察当前实物并与已确认引擎局面比对，不一致则提示先确认落子，不在旧局面上计分。
显示原生 blackArea/whiteArea，按 App 已固定的中国面积规则与白贴 7.5 计算净差 blackArea-whiteArea-7.5；
计分值显示该净差，不猜测原生 score 字段的正负方向。白/黑胜映射到人类执方，用户确认后才 finish 并关闭引擎。
数子结果绑定当前 ply 和完整局面；过期结果不能终局。取消或 Back 关闭弹窗及菜单暂停原因，保留引擎、局面与用时继续对弈。
在途数子取消后丢弃迟到只读结果；worker 异常和未知结果仍保留故障暂停，不伪装为普通取消。
本规则解释依赖插件 blackArea/whiteArea 为不含贴目的面积，真实模型死活/面积正确性须另做 Local 验收。


## 23. 通用视觉会话（0.2.0-16）

对应 REQ-PC-006/007/010/011/015/018/019，采用 vision-control 1.0（上游参考：`../../docs/plugins-api/vision-control.md`）。
Device 保存独立 visionSession（区别于 game-engine engineId），检查会话、棋种、profile 和尺寸。
能力目录必须公告所需视觉 profile，与引擎和摆棋规格取交集。首次检查阶段 initialize 后 classify；
locate 阶段创建视觉引擎。摆棋和 game.open 顺序保持。观察通过 observe(humanType,refreshBoard:true)，
原生同帧定位/检测，Web 继续校验 nativeFen、count、行列以及会话身份。
一局内复用相机与视觉引擎；终局、退出及 Home 显式 closeVision，再来一局获得新会话。
清理失败或视觉 TIMEOUT/UNAVAILABLE/异常回包保留 cleanupFailure，阻止再次观察或机械动作。
App 仅保留 vision.observe，移除 camera.control/read；直接包依赖改为 sdk-plugin-vision-control >= r1。
历史设备记录仍对应旧版调用，不能当作新版真机证据。此次不修改 game.open 或悔棋能力缺口。


## 24. 真机开局格式修复（0.2.0-17）

对应 REQ-PC-009/010。game-engine r15 的中国象棋适配器明确拒绝含空格的 xfen，
应用之前误附加国际象棋风格的五个状态字段，真实 game.open 返回 Invalid xiangqi opening。
现将中国象棋开局和 observed 提交统一为纯棋盘编码，并在 validatePosition 中拒绝附加字段。
行棋方由原生会话历史维护，国际象棋仍保留完整六字段 FEN。新增回归覆盖开局、视觉提交及错误格式拒绝。

2026-11-05：同步上游与稳定平台 2026.11.5，应用包依赖 app-storage r2；对局状态机和视觉会话接口保持现有实现，详见 records/2026-11-05-source-device-update.md。


## 25. 棋钟增量渲染（0.2.0-20）

对应 REQ-PC-005 的非功能约束。进入棋钟或切换棋种、规格、棋力、执方时建立静态骨架；
其后 busy、准备状态、摆棋轮询、回合变化只更新 data-*、当前棋手高亮和计时文本。
菜单/故障/结果弹层独立插入或替换，内容未变时保留原弹层，焦点恢复规则保持。
正常棋钟与全部图片节点跨准备/落子/菜单操作复用，计时文本仅在显示值变化时写入。
退出棋钟才按原设置页渲染方式重建页面；同配置再来一局也可复用静态节点并清零计时。

Runtime r100 对随包图片/字体使用 private, no-cache + ETag，未变资源返回 304，
入口/脚本/配置仍 no-store；App 的增量渲染不依赖此新版 Runtime 即可减少图片重新挂载。
浏览器回归从准备第一帧观察 DOM 身份，覆盖机器人先手、菜单、落子、数子与返回，
并验证计时持续更新，避免通过停止渲染伪造节点保留。
本变更解决触发放大，内核文件读取/页映射的 RCU stall 仍需独立验证。


## 25. 直接行棋版本（0.2.0-20）

新增 motion.js；device.executeMove 持有逐动作进度，控制器 robot_execute 直接进入 robot_confirm。
删除 wait_robot/robot_verify/retry_robot_placement；确认暂停只发引擎确认，无视觉或物理重放。
恢复菜单使用 restore_board/wait_restore；摆棋 completed 已含最终目标核验，不再追加验棋或初始化新引擎。
最低包：arm-control r22、vision-control r6；能力仍在动作前核验，旧设备缺少准备恢复、piece-box、原生叠放策略或精确棋盘坐标时拒绝运动。

## 29. 原生棋盒叠放资源（0.2.0-29）

动作编译仍通过 `visionControl.moveResources` 一次取得所需供子和弃子位置。vision-control r6 将实际弃子数量传给 vision-chess，并保持原生 `findAdditionPos` 的返回顺序和叠放回退；App 不自行计算棋盒间距，也不改写这些 `piece-box` 坐标。原生回包数量或坐标无效时，在首个机械动作前失败。

## 30. 图片启动预加载与节点复用（0.2.0-30）

五环、九/十级楼梯、执方棋子和棋钟底图按 1280×720 页面最大显示尺寸缩放，分别为 1160×580、1180×590、720×1440 和 1224×572；棋钟另用 176×352 的执方小图集。全部发布为 8 位 RGB 非交错 PNG，不含 Alpha。浅色页面资源预合成 `#f5f3ec`，棋钟资源预合成 `#0b1220`，避免 Qt WebEngine 在显示时对大图执行缩放和透明混合。

当前版本在 HTML 解析阶段以 preload link 提前请求五环、执方和棋钟图片；`ChessView.preloadAssets` 统一预加载九张运行图片，创建十一个初始图片节点（浅色和棋钟棋子图集各需要同时显示两份），全部 onload 后才开始设备能力初始化和首屏渲染。页面模板只产生资源占位符；挂载新页面前把图片节点移回页面外的常驻资源池，再将同一节点移动到目标占位处。节点不销毁、不换 src，棋种、棋力、执方和棋钟间切换复用已经解码的内容。门楼棋力页按页数补充共享同一资源的图片节点；停用的楼梯图片不再预加载或随包发布。

## 26. 明确吸空恢复（0.2.0-21）

`motion.checkpoints` 将计划的 basePosition 按每条取、放指令演进，保存该指令发送前的实体棋盘；FEN 棋种保留原局面附加字段，以便局面格式校验。`device.executeMove` 只对取子动作识别原生空吸码 26，调用 `arm.recoverEmptyPick` 后通过 `visionControl.observe` 对比对应检查点。第一次恢复自动续发同一条取子；第二次恢复仍保留计划和动作索引，控制器以可重试技术暂停提示人工调整。这样既不会把吸空误作可忽略成功，也不会把已执行的吃子或前序取放从头重放。

## 27. 全棋种精确棋盘坐标（0.2.0-22）

`device.executeMove` 在编译完完整走法、取得棋盒资源且尚未发送任何 `arm.moveTo` 前，重新观察当前原生 FEN 并与计划基准棋盘比对。随后将每个 `frame:"board"` 的整数动作格点分批（每批一至两点）传给 `visionControl.resolveCoordinates`。回包必须逐项回显动作、格点、board frame 与有限浮点 x/y；只有完全匹配才替换动作坐标。供子与弃子属于 `piece-box`，保留原契约。接口失败、FEN 变化、缺项或整数回退能力公告都会拒绝整段动作，绝不发出部分机械臂请求。


## 围棋分步设置实现（App38，REQ-PC-002～004）

`app.js` 维护 games → go-size → config → side 路由；profile 动作只在 go-size 有效，level 确认后进入执方。Back 按反向逐级返回，保留配置及焦点。路数页返回棋种首页；没有独立的“棋钟选择”页面。
`view.js` 的 goBoards/goLevels 构造画面，goKey/showGoLevel 处理横向焦点及每3关分页；goRenderKey 在同一棋力页面保持节点，图片继续复用全局预载池。不同路数仍共用设备公告的真实等级集合，不生成段位。
当前五级分成三关和两关两张场景，末页不保留空白的第三关牌匾。新图片不含文字或焦点框；卡片360×360、关卡1180×590，均为不透明RGB PNG，无在线资源。素材使用 imagegen 内置工具生成；提示词随本轮交付附件保存，不进入运行包和仓库。
验证包括9/13/19路选择、3→4关翻页及4→3回翻、末关边界、Back保留配置、图片节点身份、Qt/DOM Enter去重、较小视口以及已有五棋类对弈流程。主机通过不代替设备实体键与呈现性能验收；本轮未部署。

### 棋力文字位置修正（0.2.0-38）

三关场景第1关文字下移到挂牌中心；第2、3关的名称相对门楼底部逐级上提，与背景阶梯保持递进。两关末页保留独立的挂牌和名称定位。只调整文字布局，不改变等级、焦点或翻页逻辑。

### 设置页标题及路数顺序（0.2.0-41，REQ-PC-001～003）

围棋能力目录将已支持的 profile 按 cols 升序排列，显示顺序和动作索引共用9、13、19路列表，避免原生9、19、13公告顺序影响页面。棋种首页标题为“对弈游戏·选择棋种”；五种执方页统一为顶部棋种名标题、中间棋子、底部按键提示，不改变确认开局和返回行为。

### 合并设备40版并升版部署（0.2.0-41）

在已安装40版基础上保留五棋种共用门楼、新等级文案、焦点名称放大和单关尾页；合入路数升序、棋种首页/执方页标题及提示、第1关挂牌居中与前三关名称递进。等级视图继续复用图片节点；showGoLevel作用于所有棋种。旧楼梯页面章节是历史实现，当前REQ-PC-002以统一门楼页面为准。

### 棋力名称下方间距（0.2.0-42）

三关、两关及单关场景统一将名称放在对应门楼焦点区域底部下方40px，取消基于门楼高度百分比的名称偏移。名称仍随门楼逐级抬升，焦点放大只向下展开，避免文字叠到门楼和台基。

### 分门楼大小调整名称间距（0.2.0-43）

三关页第一个小门楼名称保留40px间距，第二、第三个改为56px、72px。两关页大门楼背景及焦点高度按90%同步收高，名称间距分别88px、112px，为台基和焦点放大文字留出空间，避免末页名称被裁切；单关页仍为40px。五棋种所有页面共享此布局规则。

### 三关页名称再次下移（0.2.0-44）

三关页第二、第三个门楼名称在43版基础上各下移16px，底部间距分别为72px、88px；第一个门楼保持40px。两关页和单关页保持43版定位。

### 三关页名称间距微调（0.2.0-45）

三关页第二、第三个门楼名称相对44版各上移8px，底部间距分别为64px、80px，取43与44版位置的中间值；第一个门楼、两关页及单关页保持原定位。

### 三关页名称再次上移（0.2.0-46）

根据45版真机反馈，三关页第二、第三个门楼名称各再上移8px，底部间距分别为56px、72px；第一个门楼、两关页及单关页保持原定位。


## 对弈摆棋具名求助（REQ-PC-021）

```mermaid
flowchart LR
  P[piecePlacement.getStatus] --> C[controller 校验任务身份并暂停]
  C --> M[core.jobMessage 按棋类校验名称]
  M --> V[view.clockIssue 人工处理弹层]
  M --> T[device.assistSpeech 单次同文案TTS]
  T --> F[失败保留弹层 不重试]
```

core.jobMessage是文案唯一来源；view不推断库存，controller不改变运动规划。assist-speech.js管理暂停身份、已尝试文案、取消代次和在途声音。device.speak与求助语音互斥，求助可等待已在途的开场语音收尾；能力查询同时要求可用tts.speak/stop，迟到或后台结果不能启动声音。stop回执不证明已经停止，未收到原speak收尾前不启动另一段；声音结果未知时停止新增播报。

controller只在job_paused的缺子原因上触发求助，恢复/取消/退出或suspend停止本域求助。每次从等待状态进入人工暂停递增暂停序号，轮询revision变化不重复播报。保持wait_prepare/wait_restore/wait_undo恢复阶段及同一jobId。普通行棋中的资源查询通用错误和反复空吸类型关联不在此次范围。


## 反复空吸动作类型（REQ-PC-022）

```mermaid
flowchart LR
  P[已确认basePosition和引擎走法] --> M[motion编译取放与检查点]
  M --> T[每条pick绑定实际来源类型]
  T --> D[device冻结当前取子快照]
  D --> E{明确空吸码26且两次恢复后仍失败}
  E --> C[controller暂停并保存具名短句]
  C --> V[弹层与assistSpeech共用文案]
```

motion.pickPieceClasses在取子前检查点的逻辑来源格读取棋子，供子只取引擎走法明确的黑白方；这与读取全局目标格猜当前动作不同。元数据为独立并行数组，不改变公共arm.moveTo请求。device在实际发送当前pick前冻结index/type/source；只有真实空吸后保存failedPick，恢复检查点不一致则显示原错误。成功后清除失败快照。普通行棋自有命令身份，不依赖原生摆棋的坐标转换。

controller将EMPTY_PICK_RETRY_REQUIRED转为可恢复人工暂停，弹层不前缀技术错误码；同一error.message进入TTS。摆棋路径使用core.jobMessage的repeated-empty-pick分支，仅消费currentPieceClass。原生来源坐标与检测坐标映射未知时，不在App补造类型。声学取消和结果未知沿用REQ-PC-021边界。
