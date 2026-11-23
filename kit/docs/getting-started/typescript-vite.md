# 用 TypeScript + Vite 开发复杂应用

当应用需要拆分多个模块、维护共享状态或引入 npm 依赖时，建议使用 TypeScript + Vite。单页小应用和课堂练习使用[原生 JS 模板](README.md)。两条路径使用相同的 SDK、应用清单和 IPK 格式。

## 创建与开发

需要 uv、Node.js 22（22.12 起）或 24 及更高系列，以及 npm。创建工作区的 `apps/`，再从 `kit/` 创建独立项目：

```sh
uv sync --locked
uv run --locked python tools/r4-app.py create ../apps/my-r4-app --template ts-vite
```

进入 `../apps/my-r4-app`，安装锁定依赖并启动 Vite。首次安装需要能访问依赖来源，也可使用已准备的 npm 缓存。

```sh
npm ci
npm run dev
```

打开终端打印的地址。修改 `src/main.ts` 后，Vite 自动更新开发页面。模板会显示「浏览器模拟」或当前连接模式。SDK 脚本、页面生命周期和 TypeScript 声明在创建时从套件复制。应用调用以当前套件契约为准。

## 构建、预览与打包

在 App 目录执行：

```sh
npm run build
```

构建先运行 TypeScript 类型检查，再生成 `dist/`。设备入口使用相对资源路径与普通脚本，构建输出继续使用模板固定的浏览器目标。

回到套件根目录，对生产产物执行同一套交付命令：

```sh
uv run --locked python tools/r4-app.py check ../apps/my-r4-app
uv run --locked python tools/r4-app.py preview ../apps/my-r4-app
```

确认生产预览能打开。另开终端，在套件根目录打包：

```sh
uv run --locked python tools/r4-app.py package ../apps/my-r4-app ../output
```

打包只采用 `app-package.json` 声明的运行文件。修改清单、源码或资源后重新构建。构建清单、SDK 或生命周期脚本与当前套件不一致时，工具会停止交付。设备只消费 IPK 内的静态资源，Node.js 和 Vite 在开发电脑上运行。浏览器通过后，仍需按[设备交付手册](../pilot/r4-sdk-customer-device-delivery.md)完成真机验证。
