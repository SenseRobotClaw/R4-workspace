/** 显式页面任务域，浏览器定时器签名与已加载 SDK 的连接签名保持一致。 */
declare const AppLifecycle: {
  page(): {
    timeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
    interval: typeof setInterval;
    clearInterval: typeof clearInterval;
    animationFrame: typeof window.requestAnimationFrame;
    cancelAnimationFrame: typeof window.cancelAnimationFrame;
    listen: {bind(context: null, target: EventTarget | undefined | null): typeof window.addEventListener};
  };
  connect: NonNullable<Window['DeviceSdk']>['connect'];
};
