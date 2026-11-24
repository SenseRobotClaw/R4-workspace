# R4 App

从 [R4 开发套件]({kit}/README.md) 了解创建、预览、检查和打包命令。

- `app.json` 面向设备，声明应用 ID、版本、入口和权限。
- `r4.config.json` 面向开发工具，声明要放入安装包的运行文件和按需使用的插件。
- SDK 和生命周期文件来自锁定套件。升级后从工作区运行 `./r4 sync-sdk <App 路径>`。TypeScript 项目在打包前执行 `npm ci` 和 `npm run build`。
