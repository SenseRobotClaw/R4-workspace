# TypeScript + Vite

多模块、有共享状态或 npm 依赖的 App 可以使用 TypeScript + Vite。设备只加载构建后的离线文件。

在工作区根目录创建 App：

```sh
./r4 app init apps/my-r4-app --template ts-vite
cd apps/my-r4-app
npm ci
npm run build
```

使用 App 的 `.nvmrc` 指定 Node 主版本。符合 `package.json` 的更新版本也可使用。编辑时可在 App 目录运行 `npm run dev` 预览开发页面。交付前验证生产构建：

```sh
cd ../..
./r4 check apps/my-r4-app
./r4 preview apps/my-r4-app
./r4 package apps/my-r4-app output
```

修改源码、配置或静态资源后执行 `npm run build`。套件更新后如有 SDK 差异，先在工作区运行 `./r4 sync-sdk apps/my-r4-app`，再返回 App 目录构建。校验和打包会拒绝比源码更旧的产物或 SDK 摘要不一致的产物。
