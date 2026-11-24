/* 读取能力演示。开发预览和设备使用同一按钮，预览只显示模拟结果。 */
export {};

const status = document.querySelector<HTMLParagraphElement>('#status');
const refresh = document.querySelector<HTMLButtonElement>('#refresh');

if (!status || !refresh) throw new Error('应用缺少状态或读取按钮');
start(status, refresh);

async function start(status: HTMLParagraphElement, refresh: HTMLButtonElement) {
  let read: () => Promise<string>;
  try {
    const sdk = await R4AppShell.connect({
      onKey(key: string) {
        if (key === 'Enter' && document.activeElement === refresh) refresh.click();
        if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
          refresh.focus();
        }
        if (key === 'Back') {
          void sdk.navigation.showLauncher().then((returned) => {
            if (!returned) status.textContent = '无法返回应用桌面';
          }).catch(() => { status.textContent = '无法返回应用桌面'; });
        }
      },
    });
    read = async () => {
      const info = await sdk.device.getCapabilities();
      const count = Array.isArray(info.capabilities) ? info.capabilities.length : 0;
      return `模式 ${String(info.runtimeMode)} · 公告 ${count} 项能力`;
    };
    R4AppShell.setStatus(status, '已连接 SDK');
  } catch {
    const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (!local || 'qt' in window) {
      status.textContent = 'SDK 连接失败';
      return;
    }
    read = async () => '浏览器模拟 · 尚未连接设备';
    status.textContent = '浏览器模拟';
  }

  refresh.disabled = false;
  refresh.focus();
  refresh.addEventListener('click', async () => {
    if (refresh.disabled) return;
    refresh.disabled = true;
    try {
      status.textContent = await read();
    } catch {
      status.textContent = '读取能力失败';
    } finally {
      refresh.disabled = false;
      refresh.focus();
    }
  });
}
