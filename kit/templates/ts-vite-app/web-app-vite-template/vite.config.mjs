/* 开发时使用 Vite 模块入口，生产时发布 Qt WebEngine 可加载的普通脚本。 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const paths = (name) => new URL(name, import.meta.url);
const entry = '/src/main.ts';
const devScript = `<script type="module" src="${entry}"></script>`;

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'r4-static-entry',
    apply: 'build',
    generateBundle() {
      const source = readFileSync(paths('./index.html'), 'utf8');
      if (!source.includes(devScript)) throw new Error('缺少 Vite 开发入口');
      this.emitFile({
        type: 'asset',
        fileName: 'index.html',
        source: source.replace(devScript, '<script src="./app.js"></script>'),
      });
      this.emitFile({
        type: 'asset',
        fileName: 'app.json',
        source: readFileSync(paths('./app.json')),
      });
    },
  }],
  build: {
    outDir: 'dist',
    target: 'chrome69',
    cssTarget: 'chrome69',
    sourcemap: false,
    modulePreload: false,
    lib: {
      entry: fileURLToPath(paths('./src/main.ts')),
      name: 'R4Application',
      formats: ['iife'],
      fileName: () => 'app.js',
    },
  },
});
