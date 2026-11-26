> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# play-chess 文档索引

本目录保存应用开发资料，不随运行包部署。

| 文档 | 职责 |
| --- | --- |
| [assets.md](assets.md) | 五环图片、生成方式和最终提示词 |
| [requirements.md](requirements.md) | 用户需求、稳定需求编号与可观察验收标准 |
| [design.md](design.md) | 页面、状态机、数据、插件协作与恢复设计正本 |
| [development-rules.md](development-rules.md) | 后续实现、验证与交付规则 |
| [implementation-status.md](implementation-status.md) | 当前代码范围、需求映射和待完成验收 |
| [known-limitations.md](known-limitations.md) | 已确认的兼容缺口、纯逻辑复核方法及验收边界 |
| [device-verification-2026-11-03.md](validation-history/device-verification-2026-11-03.md) | 本轮部署、Local 证据、识别修正与待复验项 |
| [verification.md](validation-history/verification.md) | 本次立项的已执行验证、既有失败和未验证项 |
| [2GB 设备部署记录](validation-history/records/2026-11-05-2gb-device-deployment.md) | 替换设备的软件版本、安装校验和用户稳定性复验起点 |

2026-11-03 立项，基于本次用户确认的页面流程与按键语义。
代码参考基线为 `22fd2f9edea47263aba71cb930658865f889cad8`。
2026-11-03 文档修订至 1.1：对齐 game-engine r15 的五棋种对弈及围棋分析/计分，
核对插件提交 `6bd0cde8381b15b3edb94204e07e74bb92bab7e1`，详见设计第 9 节。
产品目标不等于本应用已实现能力；剩余缺口在设计正本中集中记录。

首版代码版本为 `0.2.0-1`，需求/设计为 1.2；历史立项和契约同步记录保留，当前状态见实现状态和最新验证节。

当前源码与真机安装版本为 `0.2.0-15`，需求/设计 1.13。中文名“对弈游戏”，首页立体五环已由现场确认。
棋力设置采用四棋类完整立体楼梯和围棋左路数/右棋力列表；主机测试通过并已安装，新设置页真机画面待现场确认。
观察前同会话定位修正的完整实体对弈尚未验收；分层证据见验证记录和真机记录。

悔棋插件缺口与回退事务要求见 [引擎悔棋需求](engine-undo-requirements.md)。
