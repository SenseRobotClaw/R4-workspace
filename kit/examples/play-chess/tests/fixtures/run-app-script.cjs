// 页面 VM 测试按生产入口先加载公共生命周期，再运行业务脚本；不替换业务方法或断言。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const lifecycle = fs.readFileSync(path.join(__dirname, '../../app-lifecycle.js'), 'utf8');
module.exports = function runAppScript(source, context, options) {
  context = context || {};
  if (context.window && context.DeviceSdk && !context.window.DeviceSdk)
    context.window.DeviceSdk = context.DeviceSdk;
  if (!context.AppLifecycle || typeof context.AppLifecycle.page !== 'function') {
    for (const key of ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']) {
      if (!context[key]) context[key] = (...args) => globalThis[key](...args);
    }
    vm.runInNewContext(lifecycle, context);
    if (context.window) context.AppLifecycle = context.window.AppLifecycle;
  }
  // VM 页面调用的 CommonJS UI 模块也消费同一页面任务域。
  globalThis.AppLifecycle = context.AppLifecycle;
  return vm.runInNewContext(source, context, options);
};
