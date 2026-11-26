# 看图拼词

从原 Word Games 的“看图拼词”提取。仅保留水果、运动、文具、饮料、动物、交通工具 6 个主题，每组 3 个词，共 18 词。原项目保持不变。

用户选择主题后，先看图片、英文拼写并听发音，再用实体字母块在棋盘上方拼词区从左往右拼写。摆好后移开手，程序自动检查可信的新观察帧。拼对后播放逐字母拼读和词音，再进入下一词。学完 3 词后可开始练习；练习隐藏完整英文，提供首字母提示。本关结束后可再学或返回主题。

页面采用左侧主要内容、右侧按钮与信息的 2:1 布局，最下方固定显示当前状态和操作提示。方向键移动焦点，OK 确认，Back/Home 等待本次识别或播放收尾后返回。应用仅观察字母和播放本地音频，不归位、不取放字母，也不保存复习记录。

## 创建和构建

从工作区根目录执行：

```sh
./r4 app init apps/my-picture-words --template js --example word-game --name "看图拼词"
cd apps/my-picture-words
npm ci
npm test
npm run build
cd ../..
./r4 check apps/my-picture-words
./r4 dev apps/my-picture-words
./r4 package apps/my-picture-words output/my-picture-words
```

这是 TypeScript + Preact + Vite 示例；`--template js` 用于复制现有示例，实际构建以示例自身配置为准。修改题目入口为 `src/domain/picture/lesson.ts`。普通浏览器没有机器人能力时显示连接失败，不能把键盘输入当作真实识别结果。

## 离线资源

按题目义项裁剪资源：18 张 SVG、36 个 MP3（18 个词音、18 个逐字母拼读）。清单为 `src/content/word-resources.json` 和 `src/content/audio-manifest.json`。没有自由拼字词库、100 词音频集、今日复习或机械臂流程。保留本地字体及 `public/licenses/source-notices.json` 来源许可信息。App ID 改名后，音频 URI 按根目录 `app.json` 自动适配。

## 验收

主机测试覆盖题目学习/练习、正确错误字母、手部遮挡、识别重试、音频串行、前后台切换和退出等待，以及资源引用完整性。

真机验收：准备对应字母块和原项目要求的分区棋盘；选择水果主题，依次拼 APPLE、PEAR、GRAPE。确认图片、词音、逐字母拼读、自动判题和进入下一题；学完后开始练习，检查隐藏英文及提示，再用返回键退出。真机结果单独记录，构建成功不能替代真实识别与播放验收。
