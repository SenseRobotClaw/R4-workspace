// 编译 Chromium 69 可运行的普通脚本，并复制套件同步的运行资源。
'use strict';

const {execFileSync} = require('node:child_process');
const {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');

const appDir = __dirname;
const dist = join(appDir, 'dist');
const sdkAssets = ['sdk.js', 'app-lifecycle.js'];
for (const name of sdkAssets) {
    if (!existsSync(join(appDir, 'public', name))) {
        throw new Error('缺少 public/' + name + '，请从工作区运行 ./r4 sync-sdk <app> 后重新构建');
    }
}

execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {
    cwd: appDir,
    stdio: 'inherit',
});
mkdirSync(dist, {recursive: true});
for (const name of sdkAssets) {
    copyFileSync(join(appDir, 'public', name), join(dist, name));
}
for (const name of ['index.html', 'style.css', 'tetris.js']) {
    copyFileSync(join(appDir, name), join(dist, name));
}

// app init 可为副本指定新 ID，随包助手介绍跟随生成的应用清单。
const app = JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8'));
const assistant = JSON.parse(readFileSync(join(appDir, 'assistant.json'), 'utf8'));
assistant.appId = app.id;
writeFileSync(join(dist, 'assistant.json'), JSON.stringify(assistant, null, 2) + '\n');
// 最后写入清单，供套件检查构建是否比源码新。
copyFileSync(join(appDir, 'app.json'), join(dist, 'app.json'));
