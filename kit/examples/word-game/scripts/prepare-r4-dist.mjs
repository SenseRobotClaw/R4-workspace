import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(project, 'dist');
// M2 Runtime 当前不给外部 ES module 正确 MIME；入口 JS/CSS 内联，词库作为普通本地脚本延迟加载。
const htmlPath = resolve(dist, 'index.html');
let html = readFileSync(htmlPath, 'utf8');
const scriptTag = /<script type="module" crossorigin src="\.\/(index-[A-Za-z0-9_-]+\.js)"><\/script>/;
const styleTag = /<link rel="stylesheet" crossorigin href="\.\/(style-[A-Za-z0-9_-]+\.css)">/;
const scriptName = html.match(scriptTag)?.[1];
const styleName = html.match(styleTag)?.[1];
if (!scriptName || !styleName) throw new Error('Unexpected Vite entry HTML; refusing to produce an unverified R4 app');
// 普通脚本不得携带 import.meta；产物校验负责检查脚本语法。
const script = readFileSync(resolve(dist, scriptName), 'utf8');
const style = readFileSync(resolve(dist, styleName), 'utf8');
if (/<\/script/i.test(script) || /<\/style/i.test(style) || /\bimport\s*\(/.test(script)) {
  throw new Error('Entry cannot be safely inlined or still imports an external ES module');
}
// Vite 会把模块入口提升到 head；普通脚本必须在根节点与 SDK 创建后执行。
html = html.replace(scriptTag, '')
  .replace(styleTag, `<style>${style}</style>`)
  // 保留原模块作用域，防止压缩后的 qt 等函数覆盖 Qt WebChannel 全局对象。
  .replace('</body>', () => `<script>(function(){\n${script}\n})();</script>\n</body>`);
writeFileSync(htmlPath, html);
unlinkSync(resolve(dist, scriptName));
unlinkSync(resolve(dist, styleName));
writeFileSync(resolve(dist, 'app.json'), readFileSync(resolve(project, 'app.json')));
console.log('Standalone picture spelling entry prepared');
