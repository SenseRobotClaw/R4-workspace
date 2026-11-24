# 私有 App 目录和文件模拟安装

应用作者需要已有的 OpenSSH 签名密钥。验证方从管理员取得可信 `allowed_signers`，并指定签名者身份。`allowed_signers` 每行写 `身份 公钥`，身份必须与 `--signer` 一致；可直接用 `printf 'my-team %s\n' "$(cat signing-key.pub)" > allowed_signers` 生成。密钥、信任文件和目录放在应用源码树之外。

```sh
./r4 publish apps/pomodoro --catalog /path/to/catalog --key /path/to/signing-key
./r4 install pomodoro@0.1.0 --dev --catalog /path/to/catalog \
  --allowed-signers /path/to/allowed_signers --signer my-team \
  --target /path/to/file-device
```

`publish` 校验组包输入，生成不可覆盖的 `<App ID>@<版本>.zip`。发布先在临时目录生成完整 ZIP，再独占创建目标并写入。共享盘须支持独占创建操作。请在发布成功后分发或安装。进程若被强制终止，目标可能留下不完整 ZIP。目录管理员确认没有发布进程在写入且文件无法通过包验证后，可以移走残留文件并重试。

ZIP 只包含三个无压缩文件。`manifest.json` 是 UTF-8 JSON，包含 `schemaVersion`、`appId`、`version`、`permissions`、`dependencies`、`sha256` 和 IPK 字节数 `size`。`manifest.json.sig` 使用 OpenSSH 签名，命名空间为 `r4-app-catalog-v1`。签名覆盖清单原始字节，清单中的 SHA-256 绑定 `app.ipk`。

`install --dev` 验证归档、签名、指定身份和包摘要，再以一个目录交付 IPK 与 `receipt.json`。回执记录 `mode: "file-simulation"` 与 `deviceVerified: false`。目标只接收文件，不解包执行，不连接机器人。签名、摘要或版本校验失败时没有安装回执。模拟目标可放置 `device-state.json`，此时仅当 `running`、`busy` 和 `outcomeUnknown` 都为 `false` 才接收包。没有状态文件时以新建的空闲文件模拟目标处理。

正式设备安装、平台更新与 Launcher 登记按[设备交付入口](../delivery/README.md)执行。兼容 profile 和获准适配器由平台团队提供。

遇到 `.r4-install.lock` 时，先在所有使用该目标的主机确认没有安装进程。若锁目录是上次异常退出留下的空目录，运行 `rmdir /path/to/file-device/.r4-install.lock`，再重试安装。仅凭锁的修改时间无法确定进程已经结束。锁目录非空时保留现场并核查。已安装版本仍由原回执和 IPK 核对。
