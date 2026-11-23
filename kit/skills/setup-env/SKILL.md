---
name: setup-env
description: 准备 R4 本机开发环境、锁定的 Python 工具和所需可选依赖。
---

# Setup Env｜准备 R4 主机环境

首次使用套件、换电脑、切换 JS／TypeScript 或安装本机 MuJoCo 时使用。

## 检查与同步

1. 从工作区进入 `kit/`，确认存在 `pyproject.toml` 和 `uv.lock`。检查 `uv --version`。套件用 Python 3.12。
2. 在套件根目录同步基础环境，确认解释器和工具入口：

   ```sh
   uv sync --locked
   uv run --locked python --version
   uv run --locked python tools/r4-app.py --help
   ```

3. 按用户的开发路径安装额外依赖。

   | 路径 | 检查与操作 |
   | --- | --- |
   | 原生 JS | 使用基础环境和浏览器。按[快速上手](../../docs/getting-started/README.md)运行二维示例。 |
   | TypeScript + Vite | 检查 `node --version` 和 `npm --version`。在独立 App 目录执行 `npm ci` 与 `npm run build`。版本要求见 [Vite 指南](../../docs/getting-started/typescript-vite.md)。 |
   | MuJoCo | 在套件根目录执行 `uv sync --locked --extra simulation`，再按 [MuJoCo 指南](../../simulation/mujoco/README.md)启动。 |

4. 如果同步失败，记录缺失的解释器、工具或依赖，以及首条错误。沿用项目锁文件。离线环境需要预先缓存对应平台的依赖。按[故障排查](../../docs/troubleshooting.md)处理。

新建 App 前准备工作区的 `apps/` 和 `output/`。完成时记录已跑通的环境、解释器版本和验证命令。仅准备本机环境时使用浏览器或 MuJoCo。
