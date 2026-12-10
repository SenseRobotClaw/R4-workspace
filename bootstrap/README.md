# 初始化、更新与发布

## 第一次打开

获取 R4 团队指定的工作区 Git 发布版本，或下载该版本的工作区 ZIP，校验摘要后解压。打开根目录的 `START-HERE.html`，请 Agent 按 [Setup Env](../.agents/skills/setup/SKILL.md) 准备 uv 和 Python 3.12。从工作区根目录直接运行 `./r4`。Windows PowerShell 可以用 `uv run --project kit --locked python kit/tools/r4-app.py <参数>` 调用同一 CLI。Node 和 MuJoCo 按开发路径选用。

## Git LFS 发行包

GitHub 工作区通过 Git LFS 存储平台归档，包括 `2026.12.9.1`。Git 检出可能只有指针，必须获取完整压缩包。内部 GitLab 的 `2026.12.9.1` 归档随普通 Git 文件交付。使用 GitHub 时，安装 [Git LFS](https://git-lfs.com/)，在工作区运行以下命令。示例中的 `origin` 指向 GitHub 工作区。

```sh
git lfs install --local
git lfs pull origin
```

如果 LFS 下载报 404，先核对 `git remote -v` 和 `git lfs env` 的 `Endpoint`。若全局 `lfs.url` 将 GitHub 下载指向内部服务器，可为本次拉取指定 GitHub 端点。

```sh
git -c lfs.url=https://github.com/SenseRobotClaw/R4-workspace.git/info/lfs lfs pull origin
```

这个命令使用当前已检出版本。若 `git pull` 因 LFS 下载失败而中断，先检查分支、暂存区和工作树，再恢复更新。若正确端点仍缺少对象，请发行维护者补传原对象或提供离线 ZIP。使用前按 `packages/releases/index.json` 核对归档 SHA-256。

CI checkout 同样启用 LFS。离线工作区 ZIP 由维护者打包时嵌入完整 tar.gz，接收者无需 Git LFS。GitHub 自动生成的源码 ZIP 不作为工作区离线交付物；请使用工作区发布流程生成的 ZIP。

## 更新工作区

从工作区根目录操作。将示例 Tag 替换为 R4 团队提供的发布 Tag。Git 需使用平台团队提供的签名信任配置。Agent 先报告当前版本，核对后执行更新。

```sh
uv run --no-project --python 3.12 python bootstrap/workspace.py status
uv run --no-project --python 3.12 python bootstrap/workspace.py update v0.1.0
```

更新器从 `origin` 获取指定签名 Tag，验证签名和源、目标树后快进。若工作区有已跟踪文件的本地改动、分支不能快进、同名 Tag 不一致，或任一版本跟踪了 `apps/`、`kit/examples/local/`、`output/`、`.r4/` 或旧版 `references/` 参考目录下的路径，则停止。成功后继续使用同一 `kit/`。工作区更新和设备平台同步分别授权。

工作区 ZIP 适用于离线交付。要升级 ZIP 分发的工作区，在新目录解压新版，将用户 App 通过各自 Git 仓库检出或移动到新工作区。

## 发布工作区

维护者从工作区的签名发布 Tag 生成离线 ZIP 与校验文件。GitHub 工作流使用同一命令上载到发布草稿。

```sh
uv run --no-project --python 3.12 python bootstrap/workspace.py archive v0.1.0 --output output/releases
```

打包所选 Tag 前，需先 `git lfs fetch origin <签名Tag>` 确保该版本的 LFS 对象在本地。打包器按照所选 Tag 的指针读取缓存，逐个验证对象的大小和 SHA-256，再原子生成含完整压缩包的 ZIP；缺失或损坏对象时失败，不发布只有指针的离线包，不使用当前工作树文件替代所选版本。

本地更新回归使用临时签名密钥和本地 Git 发行仓库。执行 `python -m unittest discover -s bootstrap -v`，检查签名更新、离线 ZIP、冲突和独立 App 工作树。
