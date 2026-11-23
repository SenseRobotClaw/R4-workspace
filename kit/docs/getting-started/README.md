# 快速上手｜原生 JS

原生 JS 适合单页小应用和课堂练习。多个模块、共享状态或依赖较多的应用，参见 [TypeScript + Vite](typescript-vite.md)。

需要 uv 和浏览器。打开工作区，创建 `apps/` 后进入 `kit/` 运行以下命令。uv 根据项目声明选择 Python 3.12，并按锁文件创建本地 `.venv`。项目路径可以换成任意独立目录，末段用合法 App ID，目标目录须尚未存在。

```sh
uv sync --locked
uv run --locked python tools/r4-app.py create ../apps/my-board-app --example move-and-verify
uv run --locked python tools/r4-app.py preview ../apps/my-board-app
```

打开终端打印的本地地址。运行一次「执行移棋」，确认 A2 的红棋移到 C2，随后显示复核完成。

1. 编辑项目中的 `task-config.js`，把 `to` 从 `C2` 改为 `D3`。列从左到右 A–E，行从上到下 1–4。
2. 在原终端按 Ctrl+C 停止预览，再重新运行上面的预览命令。预览服务使用启动时校验通过的文件快照。
3. 点击「重置为空目标」再执行，确认红棋到达 D3。点击「重置为占用目标」再执行，确认页面提示占用，A2 和 D3 都保持原样。

另开一个终端，从同一套件根目录执行：

```sh
uv run --locked python tools/r4-app.py check ../apps/my-board-app
uv run --locked python tools/r4-app.py package ../apps/my-board-app ../output
```

记录命令打印的 IPK 路径、权限及 SHA-256。重复打包时请选择新的输出目录。若向试点方更新已交付的作品，先按双方约定更新 `app.json` 中的应用版本。需要从通用状态台开始时，创建命令省略 `--example`。

[编程 Agent 指南](../pilot/r4-sdk-customer-agent-guide.md) · [首批参考应用](../../examples/README.md)

需要验证机械臂轨迹和落格时，使用 [MuJoCo 仿真](../../simulation/mujoco/README.md)。
