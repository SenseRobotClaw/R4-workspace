/** 按实际 HTML 顺序加载公共生命周期；每个测试拥有独立页面任务域。 */
import '../public/app-lifecycle.js';
import { beforeEach } from 'vitest';
const page = window as unknown as {__appLifecyclePage?: {dispose(reason: string): void}};
beforeEach(() => { page.__appLifecyclePage?.dispose('next-test'); delete page.__appLifecyclePage; });
