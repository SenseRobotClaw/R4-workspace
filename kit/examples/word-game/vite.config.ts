import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';


export default defineConfig({
  plugins: [preact()],
  base: './',
  server: {
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    assetsDir: '',
    target: 'chrome69',
    cssTarget: 'chrome69',
    sourcemap: false,
    cssCodeSplit: false,
  },
  test: {
    // 保持运行器的 performance 时钟真实，只控制页面调度与业务日期。
    fakeTimers: {toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame']},
    setupFiles: ['./tests/lifecycle-setup.ts'],
    environment: 'jsdom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
