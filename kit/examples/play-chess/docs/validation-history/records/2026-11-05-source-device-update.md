> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 DEMO（上游参考：`../DEMO.md`）。

# 2026-11-05 源码与设备更新记录

用户要求本地代码与机器更新到最新。工作区先完整备份，再 fetch/fast-forward 并恢复本地修改。

| 仓库 | 更新后的 HEAD |
| --- | --- |
| web-runtime | 563409b2991a8d95aeda7b0d4f72684284c9b329 |
| web-plugins | 3df71f3f15bf6241b338c0b34081f8fdefa94f14 |
| web-apps | 536b4252b6be81c3aa502546eacf476e38672a32 |

chess_ui、chess_ai 当前分支均已核对远端，本来就是最新；web-packages main 也已更新引用并核验。
保留未提交的 play-chess、vision-control 和桌面登记等工作，没有提交、推送或覆盖开发者改动。
解决六处冲突：插件构建列表/CMake/依赖打包，应用依赖及其测试、桌面需求文档；同时保留上游语音助手/VAD 支持。

平台使用签名 Tag v2026.11.5，web-packages commit 528e42a，manifest SHA256
`a75b9b2aef77fdaf376ccab94651e614526286be5170d9c0bbfa8f0a16f2415a`。
verify、check、sync、复查 check 均通过，最终 matches=true。
更新 MCU r31→r32、arm r19→r20、piece-placement r52→r53；Runtime r99、Service r50 等组件已匹配。
整套平台 72 个载荷文件与稳定发行包逐个 SHA256 一致。额外 vision-control r1 的两个载荷文件也与原包一致。

应用更新：course-xiangqi-lesson1 1.0.0-43、web-speech-test 0.1.0-40、新装 va-demo-counter/game 0.1.0-3。
本地桌面功能与最新上游整合后发布本机包 web-launch 0.1.0-63（catalog revision 4），
play-chess 因存储依赖由 r1 升为 r2，包版本递增为 0.2.0-18。其余与发行载荷一致的应用跳过。
六包预检与单次安装成功，65 个更新文件哈希一致，设备 --validate 全部通过。

部署前确认课程摆棋完成最终 FEN 复核，Runtime 无结果未知/其他控制端。
平台同步按工具门禁正常停机；后续 App 安装前 --stop 曾遇到一次网络查询在途的明确拒绝，
没有重发设备动作；服务停止完成后再次确认进程退出、状态空闲，再进行安装。
安装后正常重启 Service，加载日志通过。开发桌面通过 procd 托管，respawn 3600/5/5，
当前为 develop、16 应用、running、busy=false、outcomeUnknown=false。
此设置属于当次服务实例，未修改签名包的 init 文件，开机默认档位仍由启动脚本决定。

验证：65 项 play-chess Node、33 项桌面 Node、10 项应用依赖、17 项插件打包元数据及原生观察器测试通过。
桌面测试在 Node18 使用 --experimental-global-customevent；vision-control 用当前 SDK/ABI 交叉构建通过，
该验证产物未替换设备上已核验一致的 r1 包。没有执行机械动作或完整棋局功能验收。

完整备份、未提交补丁、untracked 归档、安装/哈希/服务证据保留在主机
`/tmp/web-latest-sync-20261105-092600/`。两个恢复 stash 仍保留：
web-plugins a86b157cc8abb80499bbd2dbc32e839f0f59367c；web-apps 91f59f5994d92e723b749f6a0ae9a075cb6b5b1f。
