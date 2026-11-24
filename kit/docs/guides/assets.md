# 离线资源

将图片、音频、字体和样式放在 App 内。HTML 或 CSS 引用文件时使用相对于当前文件的路径。把运行文件逐个写入 `r4.config.json.include`，包含子目录时写完整相对路径。打包读取明确的文件名，不展开通配符。Vite 项目列出构建目录中的最终路径。

套件允许 HTML、CSS、JS、JSON，PNG、JPEG、WebP、SVG、GIF 图片，WAV、MP3 音频和 WOFF、WOFF2、TTF 字体。运行目录拒绝符号链接、隐藏路径和远程 HTML/CSS 资源。主机校验上限为单文件 16 MiB、文件总量 64 MiB、目录条目 4096。`app.json` 另有 16 KiB 上限。

使用 `./r4 check <app>` 确认资源齐全。浏览器预览验证资源能加载，设备音频解码和实际出声按[音频指南](../sdk/guides/audio-storage.md)验收。扩展名和限制以[打包代码](../../tools/r4-app.py)和[静态校验器](../../tools/validate_app.py)为准。
