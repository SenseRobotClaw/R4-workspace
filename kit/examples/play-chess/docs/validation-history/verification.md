> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../../DEMO.md)。

# 立项验证记录

日期：2026-11-03；应用：`play-chess 0.1.0-1`。
参考代码基线：`22fd2f9edea47263aba71cb930658865f889cad8`；本轮修改未提交。

## 已执行

从仓库根目录执行：

| 命令/检查 | 结果 |
| --- | --- |
| `python3 app-template/tools/validate_app.py play-chess` | 通过，清单、目录和资源有效 |
| `node --check play-chess/app.js` | 通过 |
| `web-runtime --validate "$PWD/play-chess"` | 本机 Runtime 返回 valid:true |
| `python3 tools/package-ipk.py --help` | 通过，已注册 play-chess |
| `python3 tools/package-ipk.py play-chess <本轮临时目录>` | 通过，默认设备架构 |
| HTTP + Chrome headless，1280×720，6000 ms 虚拟时间预算 | 入口可加载，显示设备未就绪和骨架提示，无虚构对局 |
| IPK 解包检查 | 安装内容恰为五个运行文件，ID、版本、Runtime/MCU 依赖正确 |
| `python3 -m unittest tools.tests.test_app_dependencies` | 9 项中 8 项通过，1 项既有失败，见下文 |
| 单独运行新应用打包、全应用依赖完整性与最低版本三个测试 | 3 项通过 |
| `git diff --check` | 通过 |

打包验证产物：

- 包名：`web-app-play-chess`；版本：`0.1.0-1`。
- 文件：`web-app-play-chess_0.1.0-1_arm_cortex-a53_neon-fp-armv8.ipk`。
- 首次临时路径：`/tmp/play-chess-package-cltfox91/`，验证结束后已清理。
- SHA-256：`9757fdaff074baff64f8c0361cbfd6009ac831c04ec7a4084ba54cabfdfc044d`。
- 载荷：`app.json`、`index.html`、`style.css`、`app.js`、`sdk.js`。
- 两种资源收集路径均排除 README、AGENTS、docs 和测试；没有留下 IPK 提交物。

## 既有失败

`test_launcher_catalog_is_packaged_and_has_unique_formal_apps` 的固定应用列表与
`web-launch/desktop-catalog.json` 当前内容不一致，在目录断言处失败。
使用 `git show HEAD:<path>` 将修改前相关文件写入本轮临时目录，单独执行相同测试，
复现同一 `Lists differ` 断言。该测试的后续断言尚未执行，不能宣称其余逻辑通过。
本次不修改 Launcher 目录策略，也不将该历史问题视为新增应用验证通过。

## 未执行及边界

- 未运行完整对弈、菜单、棋钟、Home 重入测试：这些业务尚未实现。
- 未执行设备安装、Remote、Device Local 或机械动作：本轮为应用立项和文档工作。
- 浏览器仅检查入口 DOM 和状态，未进行完整视觉截图评审或设备实体键验收。
- 静态校验与 IPK 成功不证明五棋种引擎、视觉、摆棋、数子或形势分析可用。

## game-engine 文档同步记录（2026-11-03）

需求与设计更新至 1.1，同步 README、开发规则和 Agent 入口。
对照本仓公共 API 和 web-plugins 提交 `6bd0cde8381b15b3edb94204e07e74bb92bab7e1`，
核对 game-engine manifest 的十个 game.* 方法、game.play 权限、1.0 契约及 r15/Service r10 基线，一致。
脚本检查本应用文档的本地链接均存在，并确认移除了“引擎仅支持中国象棋”的现状表述；
`git diff --check` 通过。

插件方实施记录报告五棋种真实引擎及 Remote 计算验证已完成，本轮只核对文档和清单，未重跑其测试。
play-chess 的真实引擎消费、实体棋盘和机械臂验收仍待实现后执行；悔棋/历史恢复接口仍有缺口。
本次未修改运行文件、清单、安装依赖、平台锁或插件源码，因此不重新构建、打包或连接设备。
上文立项验证是当时结果，未因本次文档同步而宣称重新通过。

## 首版代码验证（0.2.0-1，2026-11-03）

本节为当前代码结果；上文 0.1.0-1 的立项与文档同步记录是历史证据。
当前工作区未提交，包含本轮之前已有的应用建档改动。本轮没有部署或连接设备。

### 已执行命令

| 命令 / 检查 | 当前结果 |
| --- | --- |
| `node --test play-chess/tests/*.test.js` | 44 项通过 |
| `node --test web-launch/tests/*.test.js` | 21 项通过 |
| `python3 -m unittest tools.tests.test_app_dependencies` | 9 项通过 |
| `python3 play-chess/tests/browser-smoke.py` | 通过，回环 HTTP + 主机 Chrome，五棋种实际页面操作 |
| `python3 app-template/tools/validate_app.py play-chess` | 通过，0.2.0-1 |
| `python3 app-template/tools/validate_app.py web-launch` | 通过，0.1.0-62 |
| 各运行 JS 的 `node --check` | 通过 |
| `python3 tools/package-ipk.py --help` | 通过 |
| `python3 tools/package-ipk.py play-chess <本轮临时目录>` | 通过 |
| `python3 tools/package-ipk.py web-launch <本轮临时目录>` | 通过 |
| 两种资源收集路径、IPK 解包、清单和依赖核对 | 通过，文档/测试/AGENTS 不入包 |
| 本机 Runtime 校验 play-chess 的纯运行目录 | valid:true |
| 本机 Runtime 校验 web-launch 的纯运行目录 | 失败，见下文；不能作为桌面运行通过的证据 |
| 本应用 Markdown 本地链接与 `git diff --check` | 通过 |

浏览器验证覆盖：设置与返回保留、方向键/OK、独立 PlaceConfirm、机器人先手、五棋种人机事务、
菜单焦点与 Tab 限制、围棋数子/分析/pass、演示终局、再来一局保留路数/等级/执方、
刷新记录、退出、Home 导航拒绝提示、800×600 窗口及未启用 Mock 时设备未就绪。
Mock 只演示事务，不验证真实规则；六步和棋为测试设计，不是棋力或规则结果。
另以受控 WebChannel fake 同时交付 onKey 与 DOM Enter，确认只产生一次按钮激活；
该测试覆盖 Qt 输入分支的应用逻辑，不证明真实 Qt WebEngine 或实体键已验收。

截图目录：`/tmp/play-chess-screens-crr_0d2k/`，包含棋种、棋钟、菜单、结果和小窗口。
已查看 1280×720 的前三类截图并核对主要信息、按钮可见性；临时截图不入 Git 或安装包。

### 包内容与哈希

Launcher 临时输出目录：`/tmp/play-chess-final-delivery-uw0zscb1/ipk/`；
最终 play-chess 包输出目录：`/tmp/play-chess-input-verified-0df8kymv/`，检查结束后均已清理。
默认架构为 `arm_cortex-a53_neon-fp-armv8`。

| 包 | SHA-256 |
| --- | --- |
| `web-app-play-chess_0.2.0-1_arm_cortex-a53_neon-fp-armv8.ipk` | `3f9fe46839ff2604c1b7e8f9acec35159101a7dacdd02e60c1a965b2cd0b9049` |
| `web-app-web-launch_0.1.0-62_arm_cortex-a53_neon-fp-armv8.ipk` | `24f910fd2b78fc66f4d57f9371dcb85c5054aa8ea3d0a934ae64474ee4044112` |

play-chess 为 11 个运行文件；Launcher 为 9 个运行文件并包含 desktop-catalog.json。
已核对 game-engine r15、app-storage r1 直接安装依赖及应用身份/版本。
play-chess 登记为 develop、order 1040，catalog revision 3。当前现有产品/隐藏分类没有改变。
之前过时的目录快照断言随本轮受影响的登记测试同步更新，9 项依赖测试现在全部通过。

### 本机 Runtime 限制

`web-runtime --version` 返回 `web-runtime 0.3.0`。它对本轮 web-launch 运行目录报：
`App validation failed: Invalid or duplicate permission`，退出码 2。
将 `git show HEAD:web-launch/app.json` 的未修改清单写入独立临时运行目录，同一命令复现相同错误。
本轮不修改既有桌面权限来绕过校验，也不升级 Runtime；兼容 Runtime/设备上的桌面校验仍待完成。
Python 清单校验、Launcher 主机测试和 IPK 内容验证不能替代此项。

### 尚未执行

- PC Remote、Device Local、安装与从真实桌面进入应用：没有本轮设备操作授权和目标。
- 视觉准确性、原生局面编码/朝向、模型/许可、机械取放和特殊走法实体效果：必须逐棋种设备验收。
- 悔棋和关闭引擎后的原局续下：当前无公开历史恢复接口；保留记录及重新开局入口，不宣称实现。
- 真实限时、读秒、加秒：首版仅自由用时，尚未开放这些模式。

## 真机部署后续记录

0.2.0-2 已于 2026-11-03 安装到目标设备；45 项应用测试和 9 项依赖测试通过。
真实 Local 开局、识别失败点、观察修正与尚待复验的完整回合见 [真机记录](device-verification-2026-11-03.md)。
本节不覆盖上文历史证据，也不将当前修正写成实体对弈已通过。

## 五环首页与中文名（0.2.0-3，2026-11-04）

中文名统一为“对弈游戏”，首页只显示标题与五环棋类选择；配置恢复不再常驻提示。
新增原始透明 PNG `assets/five-rings-v1.png`，由内置 image_gen 生成，最终提示词见 assets.md。
已查看生成图和浏览器页面截图：材质有浅立体效果，棋类名称由页面叠加，上三下二布局。

实际验证：

- `node --test play-chess/tests/*.test.js`：45 项通过。
- `python3 -m unittest tools.tests.test_app_dependencies`：9 项通过。
- `python3 play-chess/tests/browser-smoke.py`：通过五环四方向焦点、仅六项可见文字（标题加五棋类）、
  返回焦点与配置保留、错误弹窗收起、五棋种对局流程和输入去重；1280×720 / 800×600 均检查。
- 修正通用 button:focus 的 position:relative 对圆环定位的影响，焦点不再挤动图片与其他环。
- Python 清单校验、运行 JS 语法检查、纯运行目录的本机 Runtime --validate、git diff --check 均通过。
- 独立 IPK 与递归收集路径均包含相同的 12 个运行文件，生成图片字节一致，排除文档与测试。

浏览器截图：`/tmp/play-chess-screens-_15czloy/01-games.png`、`05-small-window.png` 等。
包验证临时路径 `/tmp/play-chess-rings-package-ddry0sp6/` 已清理。
IPK：`web-app-play-chess_0.2.0-3_arm_cortex-a53_neon-fp-armv8.ipk`。
SHA-256：`918b73b972f7516c138cca2b12c9485bb6e10a37da422435f8714688b1494a52`。
本轮没有覆盖真机或新增硬件验收结论；已安装设备版本的历史结果仍以真机记录为准。

### 五环版本真机安装（2026-11-04）

0.2.0-3 已安装至 SenseRobot，包哈希、12 个运行文件哈希及设备 Runtime 校验通过。
Local 日志确认新版打开、五环 PNG 成功响应、真实插件配置读取及实体键路由。
画面、焦点与确认/返回的实际效果仍待现场反馈；完整实体对弈未在本轮复验。
详情见[真机记录第 7 节](device-verification-2026-11-03.md#7-五环首页版本部署2026-11-040203)。

## 无标签满环图案与高对比焦点（0.2.0-4，2026-11-04）

- 移除五个可见棋种标签，保留按钮 aria-label；首页可见文字仅“对弈游戏”。
- 内置 image_gen 编辑生成 five-rings-v2.png，棋盘与棋子铺满圆环，原始提示词见 assets.md。
- 焦点改为 10px 亮蓝圆环，小屏 8px，配白色和深蓝外边线。
- 45 项应用测试、9 项依赖测试、清单/语法校验和浏览器全流程通过。
- 浏览器启用焦点模拟后核对焦点实际样式，已查看无标签满环页面及加粗蓝圈截图：
  `/tmp/play-chess-screens-623vx8uh/01b-focused-ring.png`；保留四方向、返回焦点和配置恢复检查。
- 打包白名单与递归交付仅含 12 个运行文件，v1 源图移至 docs/assets，不再部署。
- 已升级同一真机到 0.2.0-4，设备校验及全部运行文件哈希核对通过；开发桌面已恢复运行。
  本轮未采集真机画面或复验实体对弈。

## 两类棋力设置页面（0.2.0-5，2026-11-04）

四种固定规格棋类仅显示棋力台阶；围棋左路数、右等级 list。非围棋 catalog 过滤至产品固定规格，
不保留旧配置中不匹配的隐藏尺寸。Mock 等级公告同步为象棋 9 级、围棋 5 级、其他 10 级。
台阶采用内置 image_gen 生成的单级木质 PNG，按数量排列；提示词与资产路径见 assets.md。

实际验证：45 项应用测试、9 项依赖测试、清单与 JS 语法校验、git diff --check 通过。
浏览器覆盖四类台阶数量/无规格入口、最高级方向键可达、焦点离开后选中描边保留、
进入执方与返回配置不丢等级、围棋左右跨栏和切路数、五棋类事务流程及 800×600 布局。
截图目录 `/tmp/play-chess-screens-um79p4u_/`，含 `06-go-settings.png`、`07-xiangqi-stairs.png`、`08-go-small.png`。
已查看台阶和围棋页面截图。IPK 白名单与递归交付均为 13 个运行文件，资源齐全，文档测试不入包。

已部署同一真机 0.2.0-5，安装预检、安装、设备 --validate 和 13 文件哈希通过；
恢复开发桌面供现场验证。本轮尚未现场确认两类新页面画面及实体键效果，也未复验完整对弈。

## 完整立体楼梯与极简台阶页（0.2.0-6，2026-11-04）

内置 image_gen 分别生成完整 9 / 10 级楼梯底图，单图三分之四视角显示连续踏面、立面和侧板。
旧单级材质移入 docs/assets，不再部署。台阶页仅显示整图与等级数字，无页头页脚、标题、说明或下一步。
方向键仅移动踏面焦点轮廓，边界停留；OK 确认等级直接进入执方页，Back/Home 继续生效。

45 项应用测试、9 项依赖测试、清单/语法及 diff 校验通过。浏览器完整流程通过，覆盖：
四种棋类仅有等级数字、9/10 个踏面焦点、最高级边界、直接确认进执方、返回保留等级及既有围棋流程。
已查看完整九级/十级页面截图：`/tmp/play-chess-screens-m42rv__o/07-xiangqi-stairs.png`、`09-ten-stairs.png`。
打包器及递归交付均为 14 个运行文件；设备已安装 0.2.0-6，validate 和文件哈希通过。
新页面的实际真机显示/实体键仍待现场确认，不将主机截图作为设备显示证据。

## 等级中文描述（0.2.0-7，2026-11-04）

踏面增加数字旁中文描述，围棋列表增加五档描述；等级仍按原值提交引擎，映射依据与国象十档适配见设计第 14 节。
45 项应用测试、9 项依赖测试、清单/语法校验及浏览器完整流程通过。
已查看五子棋与国象中文踏面截图，无额外页面提示；最高等级描述与返回焦点验证通过。
截图目录 `/tmp/play-chess-screens-rqtw6nad/`，包括 `09-ten-stairs.png`、`10-chess-descriptions.png`。
安装 0.2.0-7 后设备 validate 和 14 文件哈希通过；真机可见中文效果仍待现场确认。

## 极简立体双棋子执方页（0.2.0-8，2026-11-04）

参考中象双棋子布局，新增内置 image_gen 生成的透明两列四行图集，五类棋按实际执方显示对应棋子。
执方页仅两个按钮，无可见文字、页头页脚、摘要或下一步；左右切焦点、确认直接走原 start 准备链路。
45 项应用测试、9 项依赖测试、清单与语法校验通过，浏览器完整流程通过。
浏览器覆盖四棋类每页仅两个按钮/零文字、图片加载、左右焦点与执方映射、确认进棋钟；
围棋覆盖白方先手关系与配置复用，Qt 输入去重、台阶返回及五棋类闭环继续通过。
验收脚本改为等待台阶图片实际加载再断言，避免资源异步装载时偶发失败。
已查看象棋/国际象棋双棋子截图，目录 `/tmp/play-chess-screens-ykxpeltk/`，文件 `11-side-<game>.png`。
设备安装 0.2.0-8、validate 与 15 文件哈希通过；新页面真机可见效果待现场确认。

## 中国象棋能力误判修复（0.2.0-9，2026-11-04）

真机 game.list 的象棋 boardSizes 为 [{height:10,width:9}]，摆棋 profile 是 rows:10、cols:9。
旧应用只匹配数字及 rows/cols，导致 options 为空，返回笼统未就绪；不是本次设备缺失引擎。
补齐 width/height 适配，Mock 改用真实尺寸结构，新增颠倒/错误/字符串尺寸回归；
46 项应用测试、9 项依赖测试、浏览器完整流程、清单/语法和 diff 校验通过。
每棋种拆分诊断，避免原合并日志截断象棋信息，错误原因改为具体校验项。

已安装 0.2.0-9：15 文件哈希与设备 validate 通过。新会话
5c5ff1e8-27bb-4839-813a-219d4753fccc 的 PLAY_CHESS_GAME 确认 xiangqi available=true、
profile=chinese-chess、levels=1..9；五棋类均 available=true。
现场随后进入 config、side、clock/new_record、clock/check_board，确认已越过本次入口阻断。
该证据不扩大为棋盘检查、摆棋或完整实体对弈已完成。

## 极简双区棋钟（0.2.0-10，2026-11-04）

参考 chess_ui 中象 ChessClockV3、ChessRobotV2、ChessHumanV2 的大色块/大时间布局。
常规棋钟仅左机器人蓝色、右棋手橙红色，显示名字、立体执方图标、执方及用时；
移除页头页脚、步数、提示、准备进度和常驻操作。状态与棋盘入口放入 Back 菜单。
故障、人工处理和验盘不一致保留操作弹层；菜单进入棋盘时切换独立暂停原因，保持确认链路。

46 项应用测试、9 项依赖测试、清单/语法与 diff 校验通过。浏览器完整流程通过：
左右区域、无正常页按钮、当前方 aria-current、五棋种 Mock 事务、菜单棋盘编辑/确认、
围棋分析/计分、认输及结果、设置/执方返回、Qt 输入去重。
新增浏览器 Mock 的一次观察故障注入，确认弹层显示错误、Back 菜单与退出可用，未访问真实设备。
已查看常规棋钟和错误弹层截图，目录 `/tmp/play-chess-screens-_td1fwjm/`，
包括 `02-clock.png`、`12-clock-error.png`。开发期间样式范围影响执方布局的问题已恢复，最终回归通过。
已安装设备 0.2.0-10，validate 与 15 文件哈希通过；新布局真机可见效果待现场确认。

## 棋钟标题栏、角落图标与名字（0.2.0-11，2026-11-04）

专属 title 栏左为当前棋种图标，右为真实棋力等级与中文描述；复用五环图片，无新增资源。
左 SenseRobot、右棋界大佬，执方图标分别位于各自左上/右上角，去掉红方/黑方/白方可见标签。
aria-label 保留执方，实际引擎配置、时钟、返回菜单和故障弹层不变。
46 项应用测试、9 项依赖测试、清单/语法及 diff 校验通过；浏览器完整流程与故障弹层回归通过。
新增标题棋种、等级文案、双方名字和无执方标签断言；已查看 `/tmp/play-chess-screens-b1t_id9o/02-clock.png`。
设备安装 0.2.0-11 后 validate 及 15 文件哈希通过；Qt 真机可见效果待现场查看。

## 闪电对战与身份同行（0.2.0-12，2026-11-04）

双方之间加入内联 SVG 金色闪电，身份图标与名字同行，时间在各自区域几何中心。
标题栏 112px、棋种图标 80px，标题栏与棋钟间隔 12px，无新增运行资源。
46 项应用测试、9 项依赖测试、清单/语法和 diff 校验通过；浏览器全流程及故障弹层通过。
新增对战标识、标题栏高度、上下间距、图标/名字同行、计时中心对齐的布局断言。
已查看 `/tmp/play-chess-screens-zprvw9yv/02-clock.png`；15 文件打包与设备哈希一致，validate 通过。
真机新增图案与位置效果待现场确认；此前真机 game.open 的 Invalid xiangqi opening 不在本次布局修改范围，仍需单独修复。

## 蓝红立体背景图片（0.2.0-13，2026-11-04）

内置 image_gen 生成并保存 assets/clock-panels-v1.png，1836×857 RGBA，双区倒角、高光、
厚度及柔和阴影；提示词见 assets.md。替代原 CSS 渐变色块，保持动态姓名、计时、棋子及闪电叠加。
46 项应用测试、9 项依赖测试、清单/语法及 diff 校验通过；浏览器全流程与故障弹层通过。
新增背景图片实际装载检查；已查看 `/tmp/play-chess-screens-il4sw0g9/02-clock.png`，
文字与闪电清晰，双区布局、标题间距、同行身份和居中计时断言继续通过。
IPK 含 16 个运行文件，设备安装 0.2.0-13、validate 与全部文件哈希通过。
本轮不包含新的完整实体对弈验收，新图片的真机可见效果待现场查看。

## 闪电左移对齐（0.2.0-14，2026-11-04）

根据背景 PNG 透明通道中心，left:50% → 48.3%，1280px 宽左移约 22px。
9 项依赖测试、清单校验、浏览器全流程及 diff 检查通过；查看截图
/tmp/play-chess-screens-sq0oyhhu/02-clock.png，闪电已对齐斜向间隙。
纯位置改动未重复运行业务单元测试；无业务逻辑变化。设备 validate 及 16 文件哈希通过，真机视觉待现场确认。

## 准备重试、列表菜单与终局确认（0.2.0-15，2026-11-04）

- 四阶段失败/摆棋暂停统一重试与退出；已完成任务只对账，明确失败释放后才重建目标，未知不重放。
- 全屏菜单上下选择、OK 执行；认输不再二次确认，直接显示“您已认输”；退出直接清理回棋种。
- 围棋数子先核验实物、按当前中国面积规则白贴7.5显示结果；确认终局，取消回棋钟，迟到只读结果丢弃。
- 悔棋选择后明确说明引擎历史恢复接口缺失，没有执行实体回退。

59 项应用测试、9 项依赖测试、清单与 JS 语法及 diff 检查通过。新增回归覆盖四阶段重试、
同任务恢复、失败任务重建、已完成任务不重复摆棋、机器人原计划不重新生成、取消请求只发送一次、
数子取消保留局面、确认终局、过期/非法结果拒绝、实物未确认变化拒绝计分、迟到结果不弹窗。
浏览器完整流程通过，新增菜单上下操作、直接认输/退出、准备弹窗双选项及数子确认/取消。
已查看 /tmp/play-chess-screens-ireq9v0q/03-menu.png、13-prepare-retry.png、14-score-confirm.png 等截图。
菜单浅底白字问题在截图检查中修正，最终改为深色列表与浅色文字。
以上属于主机 Mock，不证明原生规则、数子模型或实体悔棋已通过验收。

0.2.0-15 已安装同一真机，设备 validate 及 16 文件哈希通过；完整实体功能未据此标记通过。
部署前的相机关闭超时已通过同 traceId 的 Service 迟到成功记录确认完成，未用重启消除未知状态。

## 0.2.0-16：vision-control 原生编排接入（2026-11-04）

- `node --test play-chess/tests/*.test.js`：64/64 通过，新增会话复用、跨会话结果拒绝、超时不重拍、显式清理失败/恢复及视觉 profile 交集用例。
- `python3 -m unittest tools.tests.test_app_dependencies`：9/9 通过。
- `python3 app-template/tools/validate_app.py play-chess`：通过。
- `python3 play-chess/tests/browser-smoke.py`：五棋种、焦点、准备重试、菜单、认输、围棋数子确认/取消等浏览器流程通过；截图 `/tmp/play-chess-screens-8r1t1zbf`，最终回归日志 `/tmp/play-chess-vision-browser-final.log`。
- `python3 tools/package-ipk.py play-chess /tmp/play-chess-v16-final-ipk`：通过，16 个运行文件；文档、测试和规则未入包。
- IPK：`/tmp/play-chess-v16-final-ipk/web-app-play-chess_0.2.0-16_arm_cortex-a53_neon-fp-armv8.ipk`。
- SHA256：`1b3afce21a299e1e567174c8a680ea9050b7f4ad1bc60801f4060fcb5a9383cb`。
- 直接依赖 vision-control r1，移除 camera.control/read，Web 无 camera.* / visionChess.* 调用。

本轮未部署真机；之前 0.2.0-15 的设备证据不覆盖新原生链路。game.open 的已知设备开局错误、原生悔棋缺口仍独立存在。

## 0.2.0-17：真机 xfen 修复（2026-11-04）

65 项 Node 回归、9 项依赖检查、清单校验通过。新增中国象棋开局/视觉提交均为纯棋盘 xfen，错误附加字段被拒绝的用例。
IPK `/tmp/play-chess-v17-ipk/web-app-play-chess_0.2.0-17_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256
`652a800e9adb689da6b24057e502732bfbf6da443449903747c1f3543403ee81`。
已安装到 R4，16 文件哈希匹配，设备 --validate 通过。真实视觉和 App 联动证据见设备验证记录第 20/21 节。

0.2.0-17 浏览器全流程回归通过，截图 `/tmp/play-chess-screens-8rz0dqkd`。
真机使用修正版 C.opening/Device.openEngine 的 Local 验证页，人执红/黑均 game.open/close 成功；
对应 nextTurn 为 human/robot，资源均确认释放。记录见设备验证第 22 节；未宣称完成整个人机实体回合。


## 0.2.0-19：棋钟静态节点复用（2026-11-05）

65 项 Node、10 项依赖及清单校验通过。浏览器全流程通过，新增首次准备/机器人先手期间的
MutationObserver 检查，以及菜单、落子、数子前后原棋钟与图片节点仍连接的断言；计时文本持续刷新。
截图 /tmp/play-chess-screens-g_ez82zi，日志 /tmp/play-chess-retained-clock-browser.log。
Runtime 条件缓存主机测试及 ARM32/Qt5 构建/验包通过；后续真机结果见下节，不声明内核 stall 已修复。
App IPK /tmp/chess-clock-render-cache-fix-o2bphlTz/ipk/web-app-play-chess_0.2.0-19_arm_cortex-a53_neon-fp-armv8.ipk，
SHA256 26c2b362c7f9c72c88ff185b0952773c0ec5680cd1fdb16c7ecc82a064b26a87。


## 0.2.0-19 / Runtime r100：真机部署验证（2026-11-05）

R4 设备 Local，安装 Runtime 0.3.0-r100 与 App 0.2.0-19；两个 IPK 的 18 个运行文件 SHA256 全部匹配，设备清单校验通过。Service 保持 0.3.0-r50，使用正常 init 启动。

在真机 Qt5 中以无设备权限的临时页面加载实际 core/clock/view/style 和图片：连续 100 次阶段、忙碌、执方和菜单变化，原棋钟与 4 个图片节点均保留，执方高亮与计时通过；图片首次 200，携带 ETag 再请求返回 304、正文 0 字节，Cache-Control 为 private, no-cache；脚本仍为 no-store。此页没有调用机械臂、相机或对弈引擎。
专项 sessionId：5d99c017-2943-4143-a1fc-4107647f4ea7。

正式应用启动 sessionId：784d9dd0-4bda-4927-9bff-2175f6fa2c3b。
page.loaded、sdk.ready、device.getCapabilities、game.list、piecePlacement.getProfiles 和 storage.getRecord 成功；PLAY_CHESS_MISSING 为空，五棋种均报告 available。
未进入新棋局，未将完整摆棋、开局、实体回合或按键操作标记通过。

已正常停止验证实例并恢复 procd 管理的开发桌面，16 个应用，busy=false / outcomeUnknown=false；桌面 sessionId：524c2a5d-8abf-4903-9f80-a08790fe28a8。启动脚本的产品模式开机默认值未修改。
本轮观测未新增 RCU stall / soft lockup / OOM 记录；旧内核异常仍保留，这一短时验证不证明内核根因已修复。
证据：/tmp/chess-clock-r100-device-cw0XAnZJ/（fixture-runtime.jsonl、app-runtime.jsonl、payload-verification.json、kernel-after.txt）。


## 0.2.0-20：正常走法直接执行（2026-11-05）

对应 REQ-PC-008/011/013：正常机器人走法不调用 piecePlacement，不进行动作后视觉观察；
完成串行 arm.moveTo 和 arm.resetJoint 后，以 expectedPosition 确认引擎、保存棋谱并切人方。
新增显式乱局恢复；悔棋历史恢复、实体升变/升王仍因契约缺口未完成。

- 72 项 Node 测试通过，覆盖五棋类正常回合只有人步视觉观察、只有开局摆棋；特殊走法编译、动作超时不重放和乱局恢复不改引擎历史。
- 10 项 App 依赖测试、清单校验、浏览器完整流程通过；截图 /tmp/play-chess-screens-e866q2w1。
- vision-control fake Host：棋盒颜色供子、空位去重、缺库存、参数拒绝、失败清理、超时锁定通过。
- arm-control fake MCU 主机测试及 ARM 测试交叉编译通过；qemu-arm 不可用，未执行 ARM 测试程序。
- 17 项插件元数据测试、两个插件完整 ARM32/Qt5 构建及三包验包通过。

包位于 /tmp/chess-normal-motion-build/ipk/：

| 包 | SHA256 |
| --- | --- |
| web-app-play-chess 0.2.0-20 | 1a15c709a9db83c2698c0c1ed48c5f1126d719d18ca531744e1c25da66be5a34 |
| sdk-plugin-arm-control 0.3.0-r21 | 6cc61f53ba0187674fe62ebe5398e021134c79ee9ff12060d7a49f4c2c2d6c1f |
| sdk-plugin-vision-control 0.3.0-r2 | e039c2c74ae825a3bf239303260314c9575816827ec9405a94e6b9f26052601a |

本轮未连接设备执行新版本或部署；上轮 r100/App19 的真机证据不覆盖本组合。
五棋种实体朝向、棋盒供子/弃子点、特殊动作及新耗时须在 Local 单独验证，不能以 Mock 通过宣称实体通过。


## 0.2.0-20 / arm r21 / vision-control r2：真机直接行棋（2026-11-05）

R4 Local 安装三个新包，INSTALL_RC=0；21 个运行文件哈希全部匹配，正式应用清单校验通过，原生插件加载成功。
Runtime 保持 r100、Service 保持 r50；停止旧 Runtime 后正常停止 Service，安装后启动 Service，没有强杀、重放旧任务或重启设备。

使用临时 Local 验证 App play-chess-check（0.0.1），加载 App20 实际 sdk/core/clock/motion/device/controller/view/style 文件，
通过真实 SDK 自动执行“中国象棋、人执黑、等级1、机器人先行”。这验证实际控制器与机械臂链路，不包含正式 App 设置页及实体键操作验收。
开局整理执行37次取放，最终 FEN 匹配；本段属于开局摆棋，未纳入正常回合耗时。
正常首步 sessionId=6de32997-439e-4fea-acdd-50817c5d6e68：

| 阶段 | 实测 |
| --- | --- |
| robot_plan → human | 8184 ms |
| game.planRobotMove | 32 ms |
| arm.moveTo pick / place | 2953 / 2837 ms |
| arm.resetJoint | 1368 ms |
| game.confirmRobotMove | 21 ms |
| place 回执 → human | 1834 ms（包含回 ready） |
| ready 回执 → human | 352 ms |

正常回合方法清单与同 session RPC 联合检查：2次直接 arm.moveTo、1次 resetJoint，全部成功；
piecePlacement.* 与 visionControl.* 均为0。随后保存棋谱，ply=1，turn=human。
验证页报告 success=true、resourcesReleased=true，正常关闭引擎/视觉/记录后退出；未拍照复核机器人落点。
原生完成回执通过不等于现场视觉复核；本次没有宣称捕获、提子、易位、跳吃、其他四棋类或完整人类回合通过。

恢复 procd 管理的 develop 桌面（16 Apps）；最终状态、会话与原始证据保存在
/tmp/chess-v20-device-verification/：normal-move-result.json、runtime-test.jsonl、service-test.jsonl、syslog-test.txt、
payload-verification.json、final-status.txt。上传的专用临时目录已清理，主机证据保留。
从部署前 uptime=7511.34 起到测试结束，未发现新增 RCU stall/soft lockup/OOM/Oops；不能据此宣称旧内核根因已修复。

## 0.2.0-30：图片预加载与节点复用（2026-11-05）

六张运行图片缩放到页面最大显示尺寸并转换为 8 位 RGB 非交错 PNG，合计由约 7.4 MiB 降至约 3.3 MiB；静态检查验证尺寸和 PNG color type 2，不再携带 Alpha。App 在设备能力初始化和首屏渲染前等待八个固定图片节点加载完成，浏览器流程分别跨棋种、棋力、执方和棋钟页面保存节点引用，确认页面切换后原节点仍连接。

- 清单校验通过：play-chess 0.2.0-30。
- Node 78/78、App 依赖 10/10 通过。
- Chrome 1280×720 和 800×600 全流程通过，截图：`/tmp/play-chess-assets-smoke-final2`。
- IPK：`/tmp/play-chess-ipk-final-Bc9pb4/web-app-play-chess_0.2.0-30_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256 `ccad9307db368a0ee5b52fdae36a7c566a0ed3a8975ca938de1a30cc53950f23`；包内仅含清单列出的运行文件。

本轮未部署真机；Qt WebEngine 的实际首次启动耗时和页面切换观感仍需设备体验确认。

## 0.2.0-31：落子拒绝反馈与诊断

全棋种无变化、pass 棋盘变化和 legal:false 使用可关闭提示；五子棋回归覆盖拒绝不提交、清除候选/令牌、弹窗期间拒绝确认、关闭后继续成功。诊断测试校验逐格差异、引擎 reason 与令牌不泄漏，模板检查可见提示及返回入口。Node 79/79、依赖测试 10/10、清单和脚本语法通过；Chrome 完整流程通过，截图位于 `/tmp/play-chess-r31-browser`。

包：`/tmp/play-chess-r31-ipk/web-app-play-chess_0.2.0-31_arm_cortex-a53_neon-fp-armv8.ipk`；SHA256：`2e869f5f14bc9c52df9b1488b1b784ce9c5550f0cbf5d6528f3daadbfc3c4123`。本修复尚未部署；原先五子棋具体拒绝原因仍需新版诊断与现场棋盘核对，不能以提示修复宣称识别问题已解决。

### App31 真机部署

### App32：围棋/五子棋格点映射修复

### App33：机器人失败可恢复重试

### App34：重试重新采集检测并解析剩余动作

### App35：清盘语音与棋盘左右翻转

部署补记：2026-11-05 R4 ADB Local 安装 App35；安装前 Runtime 正常停止、无进程、busy=false/outcomeUnknown=false。IPK 双端 SHA256 一致，设备清单 valid=true，view.js/controller.js 与工作区哈希一致；正常重启 SDK Service，Socket 就绪后启动 App。sessionId `bfd14ac2-b45a-4600-90c1-867dcf85ff09`，前台 running、busy=false、outcomeUnknown=false；SDK/能力/存储读取正常，实体方向键和 Enter 已进入配置页。保持前台供用户体验；清盘语音实际出声和翻转显示仍待现场确认。

围棋、五子棋开局语音改为“开始清理棋盘,请稍候”“清理完毕”，其他棋种保留摆棋语音。五棋种主机事务测试检查对应文案，Node 92/92、依赖 10/10、清单和脚本语法通过。Chrome 全流程验证查看棋盘左侧为原最后一列、右侧为原第一列，并继续通过原始 cell:x:y 操作完成模拟走法；截图 `/tmp/play-chess-r35-browser`。翻转仅作用于 DOM 列序，不镜像字形或修改业务坐标。

包 `/tmp/play-chess-r35-ipk/web-app-play-chess_0.2.0-35_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256 `863b7846c60cc6bb7c743d5bbc9327e12a56f80327a87b91f3fe5701d4dd9fc8`。本轮未部署真机，实际语音出声和屏幕观感待现场确认。

部署补记：2026-11-05 在固定 R4 ADB Local 安装 App34；安装前正常停止 Runtime 并确认 stopped、busy=false、outcomeUnknown=false 且无运行进程。IPK 双端哈希一致，安装及设备清单 valid=true，device.js/controller.js 双端哈希一致。正常重启 SDK Service 并等待 Socket 就绪后启动 App；sessionId `ef835d53-8ff9-45e7-beef-a8e42e897190`，前台 running、busy=false、outcomeUnknown=false，SDK/输入订阅、五棋种能力和存储读取成功。保持前台供用户体验；实体失败后重新检测续行仍待现场操作验收。

主机 92/92 Node、10/10 依赖、清单/语法和 Chrome 全流程通过。新增验证：缺子重试先 observe 再查询资源/坐标、不重新分类定位；二次吸空后坐标与棋盒点更新确实进入实际指令；取子完成后失败只重建放子、不重新取子或查询供子；新观察局面不符时零动作。既有超时未知不重放和确认失败只重试引擎的测试保持通过。

截图 `/tmp/play-chess-r34-browser`；包 `/tmp/play-chess-r34-ipk/web-app-play-chess_0.2.0-34_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256 `99694fb09e5e7be7830289d885330a69a4e402d7f43b0aa43dc20b47dab2bb60`。本轮未部署或执行实体动作，重新检测后的真机续行待现场确认。

部署补记：2026-11-05 经固定 R4 ADB Local 安装 App33。安装前正常停止 Runtime，确认 stopped/busy=false/outcomeUnknown=false 且无进程；IPK 双端 SHA256 一致，安装和设备清单校验成功，device.js/controller.js 双端哈希一致。正常重启 SDK Service，等待 Socket 就绪再启动 App。最终 sessionId `69a7cdeb-d51e-42ba-8df5-d8e20c989dba`，App33 前台 running、busy=false、outcomeUnknown=false，page.loaded/sdk.ready、输入订阅、五棋种能力及存储读取成功。保持前台体验；缺子后实体重试仍待用户操作确认。

App32 Local 日志在 ply=11 报 moveResources UNAVAILABLE（No usable supply piece or discard slot），应用此前把明确缺子误当会话失效。App33 将这一明确返回规范为 INVENTORY_MISSING，保留原计划并允许重试；其他视觉会话异常继续锁止。主机新增缺子零动作、整理后只规划一次且完整续行、未知视觉会话不得重试覆盖。Node 89/89、依赖 10/10、清单/语法和 Chrome 完整流程通过，截图 `/tmp/play-chess-r33-browser`。包 `/tmp/play-chess-r33-ipk/web-app-play-chess_0.2.0-33_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256 `5839eb4f94632e410c3041f706bacb3b4e9113b3f41360f8c35a1e6b4a4eb798`。尚未部署真机，未将主机恢复模拟当作实体续行验收。

部署补记：2026-11-05 R4 ADB Local 已安装 App32，IPK 双端哈希一致，清单 valid=true，motion.js 双端 SHA256 `f69221a8b51544f0cf6c3c17a4b0f8e357a2790c627e83b6334af52363816908`。安装前正常停止 Runtime 并确认无进程、busy=false、outcomeUnknown=false；正常重启 SDK Service，等待 Socket 就绪后启动 App。最终 sessionId `d1f16baf-73de-4167-8aa8-dd7c8a95dc44`，running、busy=false、outcomeUnknown=false，SDK/五棋种能力/存储读取及实体方向键路由成功。保持前台供用户体验，实际非中心落点和下一人步校验尚待现场复验。

真机 App31 会话 `ef2f5728-fe32-42ed-b19f-377f61e14d98` 在 ply=2 拒绝人步，差异为新增黑子 (5,7)、白子从 (9,9) 消失并在 (5,9) 出现（0 起始）。Motion.point 把人执黑的目标列 9 镜像为 5，与观察 FEN 不同向。App32 对 go/gomoku 取消执方镜像，保留其他棋种映射。

主机 87 项 Node、10 项依赖、清单/语法及 Chrome 完整流程通过；新增黑白双方非中心落子、边缘格点、机器人先手、棋盒原值及精确浮点指令覆盖。模拟落点形成的棋盘与引擎 expectedPosition 一致。截图 `/tmp/play-chess-r32-browser`；IPK `/tmp/play-chess-r32-ipk/web-app-play-chess_0.2.0-32_arm_cortex-a53_neon-fp-armv8.ipk`，SHA256 `af49537e30764c2c9f678164532da51feca32d29368b65bccc9c02fd37426b75`。本轮尚未部署或执行真实机械动作，现场落点仍待验证。

2026-11-05 经 ADB 在已确认的 R4 Local 安装 App31；安装前 Runtime stopped、busy=false、outcomeUnknown=false 且进程退出。IPK 双端哈希相同，安装成功，清单 valid=true，app/controller/view 三个修改脚本哈希与工作区一致。正常重启 SDK Service 后首次 App 启动早于服务就绪，能力读取 UNAVAILABLE；确认 Service 进程和 Socket 就绪后正常停止并重启 App。

最终 sessionId `ef2f5728-fe32-42ed-b19f-377f61e14d98`：App31 running、busy=false、outcomeUnknown=false，page.loaded/sdk.ready、能力读取、五棋种 available、存储读取及实体方向键路由成功。保持前台供用户体验；尚未验证新版落子拒绝弹窗和具体棋盘差异。

## 2026-11-12：0.2.0-51 具名缺子求助

- `node --test play-chess/tests/*.test.js`：三个测试文件通过；新增控制器语音互斥/断网测试后，单独重跑controller文件通过。
- `python3 tools/tests/test_app_dependencies.py`：16项通过；静态清单校验通过。
- `python3 play-chess/tests/browser-smoke.py --inventory-only`：七组名称/兜底样例通过；实际页面弹层文字、1280×720布局、左右键到达重试/退出、Enter恢复原任务通过。使用受控Mock任务，不是现场检测。
- 完整 `browser-smoke.py` 未通过：围棋第二次pass到终局时发生 `Cannot read properties of null (reading 'revision')`。从本轮修改前HEAD导出的独立基线在相同位置复现；不能把完整演示记为通过，也不能据此宣称本轮验证了完整实体对局。
- 本轮未连接设备、未安装IPK，未验证真实扬声器或机械臂效果。App依赖piece-placement r63/vision-chess r32、Runtime r104、TTS r24。只从插件合法字段生成名称，不从目标格猜类型。

## 2026-11-12：0.2.0-52 反复空吸具名协助

三个Node测试文件及16项依赖、静态清单通过；新增测试覆盖吃子来源、王车易位、黑白供子、五棋种二次空吸、失败快照、同文案TTS、重试续做及不向arm.moveTo添加元数据。

`python3 play-chess/tests/browser-smoke.py --empty-pick-only`通过五棋种真实页面Mock流程：中象黑卒、国象黑兵、围棋/五子棋白子、国跳黑兵提示均为“要抓的【名称】吸不上”，弹层位于1280×720屏内，键盘重试继续原失败指令。未验证实体声音或倾斜棋子抓取效果。完整浏览器演示的既有围棋终局错误仍保留上一节结论。

插件主机回调/契约12项、摆棋编排/契约16项和包元数据19项通过；r33/r64严格Release交叉编译与验包通过。原生混合来源缺少可靠动作类型/坐标契约时仍省略类型，不声称已覆盖所有原生摆棋场景。
