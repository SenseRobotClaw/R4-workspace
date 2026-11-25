# 字母拼词

一个词、一次提交、一次反馈。用屏幕按钮选字母，也支持方向键、OK 和 Back。参考完整 Word Games 的拼词回合，用套件的原生 JS 和实体键入口实现。完整案例介绍视觉识别、播报和学习记录。

从 Workspace 根目录创建独立 App：

```sh
./r4 app init apps/my-word-game --template js --example word-game
./r4 test apps/my-word-game
./r4 dev apps/my-word-game
```

在新 App 的 `app.js` 修改 `puzzle` 中的答案、提示和可选字母。默认提示「猫」，答案是 CAT。浏览器先拼 CAT，确认显示「拼对了」，再重来拼 TAC，确认错误提示和重试都可用。验收后可用 `./r4 package apps/my-word-game output/my-word-game` 打包。

示例只声明 `input.keys`。浏览器验证规则、界面和浏览器键盘。设备实体键另做现场验收。完整开发案例见套件的《Word Games》案例。
