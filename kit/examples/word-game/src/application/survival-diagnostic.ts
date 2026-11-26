function localRuntime(): boolean {
  return typeof window !== 'undefined' && (window.location.protocol === 'web-app:'
    || window.location.protocol === 'http:' && ['127.0.0.1', 'localhost', 'word-games.localhost'].includes(window.location.hostname)
      && !!(window as Window & { qt?: { webChannelTransport?: unknown } }).qt?.webChannelTransport);
}

/** 仅在设备页面记录触发拒绝的原生观察身份；没有帧时保留原业务提示。 */
export function reportVisionIssue(id: string | undefined, issueCode: string, reason: string): void {
  if (!localRuntime() || typeof id !== 'string' || id.length !== 32 || !/^[a-f0-9]+$/.test(id)) return;
  const code = issueCode.toLowerCase().replace(/_/g, '-');
  if (!/^[a-z][a-z0-9-]{0,47}$/.test(code)) return;
  const message = Array.from(reason.replace(/[\s\x00-\x1f]/g, ' ').trim()).slice(0, 120).join('');
  console.info('WORD_GAMES_VISION_ISSUE ' + JSON.stringify({ v: 1, id, code, reason: message, reportedAt: Date.now() }));
}
