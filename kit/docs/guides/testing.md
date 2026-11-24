# 测试与验收

先用 App 的 Node 测试验证业务规则和错误分支，再从实际页面入口检查加载、焦点和关键交互。用 `./r4 check <app>` 验证运行文件和清单。按[验收矩阵](../reference/development-guide.md#验收矩阵)记录浏览器、MuJoCo、获准外部 Remote 或 Device Local 的结果。

MuJoCo 只验证仿真已实现的运动和棋盘能力。实体键、当前设备权限、真实视觉和实物结果需要设备证据。发布或升级时运行 `./r4 verify-docs <app>` 核对本地测试、版本和包，适用范围见 [App 验证](../reference/app-validation.md)。
