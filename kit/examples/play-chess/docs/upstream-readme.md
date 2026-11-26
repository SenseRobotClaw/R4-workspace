> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# play-chess · 对弈游戏

版本 `0.2.0-52`。面向真实棋盘的离线人机对弈应用，支持中国象棋、围棋、五子棋、国际象棋和国际跳棋的统一设置与对局控制。
采用普通 HTML/CSS/JavaScript，无需 npm 或前端构建；公共 `sdk.js` 保持模板版本。

首页采用上三下二的立体五环棋种图案，只保留标题，棋类图案铺满每个环，支持四方向焦点选择；焦点使用加粗蓝色描边。
五棋种统一使用门楼棋力页，每页最多三关，左右移动焦点并翻页、OK进入执方选择；选中名称放大，单关尾页居中显示。
围棋先显示9、13、19路独立路数页，再进入横向棋力关卡页；其他棋类直接选择棋力；固定规格采用象棋 9×10、五子棋 15 路、国象 8×8、跳棋 10×10。
执方页显示棋种标题、两枚立体棋子和底部左右/OK/Back提示，左右选择、确认直接进入棋钟。
棋钟顶部左侧棋种图标、右侧棋力；左蓝 SenseRobot、右橙红棋界大佬，棋子与名字同行位于各自外侧上角，大号用时居中，中间为闪电对战图案，标题栏放大并贴近棋钟，蓝红区域采用完整立体图片背景；Back 菜单提供棋盘和对局操作，故障弹层仍保留。
生成图片与最终提示词见资产说明（上游参考：`docs/assets.md`）。
九张运行图片已缩放到 1280×720 页面实际显示上限并转为无 Alpha 的 RGB PNG；执方页和棋钟分别使用匹配浅/深背景的图集。App 启动阶段预加载全部图片，固定图片节点在页面间移动复用，避免切换页面时再次解码或渐进绘制。

已实现：

- 围棋/五子棋开局播报“开始清理棋盘,请稍候”“清理完毕”；其他棋种保留摆棋播报。查看棋盘统一左右翻转展示，字形、业务坐标和机械臂坐标不变。

- 机器人行棋前棋盒缺子/无弃子点可在整理后重试原计划；确定失败且没有在途指令时按检查点继续，不重复成功动作。
- 机器人行棋重试先 `arm.resetJoint` 明确回 ready，再重新拍摄并检测棋盘，核对当前检查点后重新检测所需棋盒资源、解析剩余指令的精确坐标；复位失败不采图或取放；不重新分类/定位，不复用失败前坐标。

- 围棋、五子棋使用观察 FEN 的同一格点查询原生精确坐标，不再套用中象执方镜像；黑白执方及机器人先手均有回归覆盖。

- 全棋种落子无变化或校验不合法时弹出可关闭提示；日志记录拒绝摘要和分批格点差异，供识别/局面适配问题诊断。

- 围棋为棋种 → 路数 → 棋力 → 执方 → 棋钟，其他棋类保持棋种 → 棋力 → 执方 → 棋钟的页面流程、实体键和焦点导航。
- 每局先调用一次 `arm.resetJoint` 回到 ready，再进行棋盘类型检查和定位；定位后并行执行摆棋/清空与 `game.open`，两者均成功后才正式开局。
- 定位、摆棋及开局完成均有中文语音提示；人类先行时按实际执方播报红、白或黑方先行，语音故障不阻断核心流程。
- 机器人固定左、人类固定右的棋钟，默认自由用时；落子确定提交人类走法。
- `game-engine` 的会话、校验令牌、唯一机器人计划和动作完成后的引擎确认事务。
- 仅对公告的取子空吸原生码 26 进行复位和中间局面验盘：首次自动重试，连续两次后等待人工调整并从失败取子继续；其余机械故障锁止等待核对。
- `piece-placement` 执行初始及机器人目标局面，复用其视觉、机械臂和异常恢复；不重复下发底层动作。
- 全屏上下列表菜单、直接认输/退出、四阶段重试/退出弹窗、围棋数子确认终局/取消继续、分析/停一手及复用配置再来一局。
- 私有检查点和分片棋谱记录，按版本对账；返回桌面与后台尽力清理原生资源。

当前限制：悔棋和关闭引擎后的完整历史恢复缺少插件接口，入口选择后明确说明。
发现上局记录后可沿用配置重新开局，不宣称已恢复原局。真机已验证页面入口、实体键路由及开局准备链路；完整回合与落子识别修复待现场复验，见真机记录（上游参考：`docs/device-verification-2026-11-03.md`）。

## 文档

文档索引（上游参考：`docs/README.md`） · 需求（上游参考：`docs/requirements.md`） · 设计（上游参考：`docs/design.md`） ·
开发规则（上游参考：`docs/development-rules.md`） · 实现状态（上游参考：`docs/implementation-status.md`） · 验证记录（上游参考：`docs/verification.md`）

## 主机预览和验证

从 `web-apps/` 仓库根目录执行：

```sh
python3 tools/sync-sdk.py --app play-chess
python3 app-template/tools/validate_app.py play-chess
node --test play-chess/tests/*.test.js
python3 -m unittest tools.tests.test_app_dependencies
python3 play-chess/tests/browser-smoke.py
python3 tools/preview-app.py play-chess --port 8026
```

浏览器验收脚本只依赖 Python 标准库和已安装的 Chrome/Chromium，截图写入本轮临时目录，路径在输出中显示。
普通预览地址为 `http://127.0.0.1:8026/`；没有 SDK 服务时显示能力未就绪，不自动模拟成功。
显式 Mock 地址为 `http://127.0.0.1:8026/?mock=1`，仅限非 Qt 的回环浏览器。
Mock 只模拟事务、棋盘编辑与六步演示终局，不实现真实规则或搜索，也不调用硬件。
黑白子在模拟棋盘点击放子，其他棋种先点来源、再点目标，空格或屏幕按钮对应落子确定。

## 运行文件和插件

运行文件：`app.json`、`index.html`、`style.css`、`sdk.js`、`core.js`、`clock.js`、
`chess-motion.js`、`assist-speech.js`、`device.js`、`controller.js`、`mock.js`、`view.js`、`app.js` 及 `assets/five-rings-v2.png`、`assets/side-pieces-v1.png`、`assets/side-pieces-clock-v1.png`、`assets/clock-panels-v1.png`、`assets/go-board-{9,13,19}-v1.png`、`assets/go-gates-v1.png`、`assets/go-gates-two-v1.png`；文档、规则和测试不入包。

| 组件 | 用途 / 下限 |
| --- | --- |
| web-runtime | IPK 下限 `0.3.0-r127`，清单 schema 仍使用 `0.3.0` |
| game-engine | `>= 0.3.0-r23`；五棋种引擎、围棋工具及原始动作历史悔棋 |
| piece-placement | `>= 0.3.0-r65`；异步整理任务与多缺子提示 |
| vision-control | `>= 0.3.0-r15`；五棋类观察、开局固定标定、无跨请求帧 ID 的原生快照精确坐标，以及采用原生叠放策略的动作前棋盒资源 |
| arm-control | `>= 0.3.0-r26`；正常关节归零，失败时 MCU reset 恢复，棋盘模式及直接取放 |
| mcu-control | `>= 0.3.0-r37`；实体键 |
| app-storage | `>= 0.3.0-r7`；记录、JSONL 会话；启动同时检查所需方法能力 |
| tts-control | `>= 0.3.0-r34`；准备阶段、人类先行和求助播报 |

权限以 app.json（上游参考：`app.json`） 为准。引擎自身要求 Service `>= 0.3.0-r10`；完整异步摆棋当前源码集成记录使用 Service r30，
应核验整个平台组合、许可、模型和方法公告，不能只依据引擎最低版本安装。
复用根 `platform.lock.json`；本轮不手工修改发行锁，不自动升级设备。

## 打包与设备入口

```sh
python3 tools/package-ipk.py play-chess /tmp/play-chess-ipk
python3 tools/package-ipk.py web-launch /tmp/play-chess-launcher-ipk
```

本轮 `web-launch 0.1.0-62` / catalog revision 3 将本应用登记为 `develop`。
安装应用和该桌面包后，在受控开发 Profile 中显示；产品 Profile 不显示。
独立 Runtime 加载仍可直接使用 App 目录。安装与联调按部署指南（上游参考：`../docs/04-deploy.md`）执行，
本轮部署及验证范围见真机记录；不以已安装或开局成功宣称完整对弈通过。

视觉接口见 vision-control API（上游参考：`../docs/plugins-api/vision-control.md`）。App 不再直接调用 camera.* 或 visionChess.*；底层包依赖由 vision-control 声明。


0.2.0-51：对弈应用的摆棋人工暂停支持具名缺子短句，文字与TTS共用“要抓的白后找不到”等文案；无可靠类型时通用提示。要求piece-placement >=r63（vision-chess >=r32）、Runtime >=r104、TTS >=r24；不开启页面联网权限，不改变对局及运动流程。详见REQ-PC-021。


0.2.0-52：正常行棋二次空吸按实际失败取子指令显示并播报“要抓的【棋子名】吸不上”；覆盖捕获、易位和黑白供子。摆棋插件只在可靠类型证明存在时具名，混合来源保留通用提示。依赖piece-placement r64/vision-chess r33；原有受控恢复、验盘和续做索引不变。详见REQ-PC-022。
