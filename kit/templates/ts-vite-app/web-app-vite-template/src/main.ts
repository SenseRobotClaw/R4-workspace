/* The browser preview and robot share the same capability controls. */
export {};

const status = document.querySelector<HTMLParagraphElement>('#status');
const refresh = document.querySelector<HTMLButtonElement>('#refresh');

if (!status || !refresh) throw new Error('The App requires a status and a refresh button');
R4I18n.mount();
start(status, refresh);

async function start(status: HTMLParagraphElement, refresh: HTMLButtonElement) {
  const setStatus = (zh: string, en: string) => R4I18n.set(status, zh, en);
  let read: () => Promise<void>;

  document.addEventListener('keydown', (event) => {
    const key = event.key === 'Escape' ? 'Back' : event.key;
    // Let Enter use the browser's native button click.
    if (key !== 'Enter' && R4I18n.handleKey(key, refresh)) event.preventDefault();
  });

  try {
    const sdk = await R4AppShell.connect({
      onKey(key: string) {
        if (R4I18n.handleKey(key, refresh)) return;
        if (key === 'Enter' && document.activeElement === refresh) refresh.click();
        if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowDown') refresh.focus();
        if (key === 'Back') {
          void sdk.navigation.showLauncher().then((returned) => {
            if (!returned) setStatus('无法返回应用桌面', 'Could not return to Launcher');
          }).catch(() => setStatus('无法返回应用桌面', 'Could not return to Launcher'));
        }
      },
    });

    void R4I18n.bindDevice(sdk);
    read = async () => {
      const info = await sdk.device.getCapabilities();
      const count = Array.isArray(info.capabilities) ? info.capabilities.length : 0;
      const mode = String(info.runtimeMode);
      setStatus(`模式 ${mode} · 公告 ${count} 项能力`, `Mode ${mode} · ${count} capabilities reported`);
    };
    setStatus('已连接 SDK', 'SDK connected');
  } catch {
    const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    if (!local || 'qt' in window) {
      setStatus('SDK 连接失败', 'Could not connect to the SDK');
      return;
    }
    read = async () => setStatus('浏览器模拟 · 尚未连接设备', 'Browser mock · device disconnected');
    setStatus('浏览器模拟', 'Browser mock');
  }

  refresh.disabled = false;
  refresh.focus();
  refresh.addEventListener('click', async () => {
    if (refresh.disabled) return;
    refresh.disabled = true;
    try {
      await read();
    } catch {
      setStatus('读取能力失败', 'Could not read capabilities');
    } finally {
      refresh.disabled = false;
      if (document.activeElement !== document.getElementById('language')) refresh.focus();
    }
  });
}
