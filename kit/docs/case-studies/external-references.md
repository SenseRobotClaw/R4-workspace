# 外部参考源码

| 目标 | 参考源码 | 当前文档只覆盖什么 |
| --- | --- | --- |
| 无需设备权限的复杂规则游戏或渲染测量 | `web-quoridor`、`web-rga-benchmark` | 离线小游戏只覆盖贪吃蛇/俄罗斯方块的输入、生命周期和音频；这两个 App 的规则/性能代码可作专项参考 |
| 移动、识别与复核的组合 | `robot-bots-demo`、`web-sudoku` | 视觉与搬运、自动摆题分别讲通用方法；这两个 App 的完整业务状态机尚未单独成文 |
| TypeScript + Vite 工程化 | `robot-bots-demo`、`word-games` | Word Games 案例覆盖业务与部分适配；Ports/Adapter 分层和测试结构尚未单独成文 |
| 最小动作与能力体检 | [Hello Robot](../../examples/hello-robot/README.md) | 套件自带 MuJoCo 示例；`web-apps` 的 `hello-demo` 是更完整的内部参考 |

源码路径相对于案例标明的参考仓。`kit/examples/local/` 存放本机取得的完整上游源码，随套件交付的精简示例见[示例索引](../../examples/README.md)；没有源码时按案例或能力卡的 API、权限和验收条件实现。开发套件按需取得完整参考项目。
