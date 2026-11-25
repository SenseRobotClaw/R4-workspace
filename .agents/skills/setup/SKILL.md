---
name: setup
description: 安装 R4 工作区的主机工具、同步锁定依赖或更新工作区发布版本。
---

# 准备 R4 工作区

Agent 自行运行 `uv --version` 和 `git --version`，读取主机系统、项目锁文件与已有工具；不要求普通用户判断版本或逐条敲命令。缺少 uv 时按当前系统安装。仅当工具无法完成必要系统界面操作时，请用户做具体操作。

| 系统 | 安装 uv |
| --- | --- |
| macOS | `brew install uv`，或按官方独立安装器说明。 |
| Linux | `curl -LsSf https://astral.sh/uv/install.sh \| sh`。 |
| Windows | `winget install --id=astral-sh.uv -e`，之后重新打开终端。 |

安装来源见 [uv 官方说明](https://docs.astral.sh/uv/getting-started/installation/)。离线时先由维护方提供对应系统的 uv、Python 3.12 和依赖缓存，再运行 `uv sync --offline --locked --project kit`。

Git 检出版本需要平台发行包时，先检查 `git lfs version`，缺少时按 [Git LFS 官方安装说明](https://git-lfs.com/) 安装，再从工作区运行 `git lfs install --local` 和 `git lfs pull`。不要把 LFS 指针当压缩包，也不要修改发行索引摘要迁就指针。工作区离线 ZIP 已包含完整发行包，无需为离线开发额外安装 Git LFS。

工作区根目录执行：

```sh
uv sync --locked --project kit
uv run --project kit --locked python --version
./r4 --help
```

TypeScript 路径才需要 Node.js 和 npm，优先通过现有版本管理器安装 App 内 `.nvmrc` 指定版本。MuJoCo 路径才需要 `uv sync --locked --project kit --extra simulation`。

工作区更新使用 `uv run --no-project --python 3.12 python bootstrap/workspace.py update <签名 Tag>`。先按[工作区说明](../../../bootstrap/README.md)核对发行；更新失败时保留工作树并报告原因。
