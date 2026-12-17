(function () {
  'use strict';

  const i18n = window.R4I18n;
  const t = i18n.text;
  const config = VisionSampleConfig;
  const page = AppLifecycle.page();
  const status = document.getElementById('status');
  const list = document.getElementById('results');
  const image = document.getElementById('image');
  const button = document.getElementById('run');
  const scenario = new URLSearchParams(location.search).get('fixture') || 'normal';
  const device = Boolean(window.qt && window.qt.webChannelTransport) || window.parent !== window;
  let busy = false;
  let connection;

  function clear() {
    list.textContent = '';
    image.hidden = true;
    image.removeAttribute('src');
  }

  function fixture() {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const context = canvas.getContext('2d');
    context.fillStyle = '#20364c';
    context.fillRect(0, 0, 480, 270);
    context.fillStyle = '#fff';
    context.font = '24px sans-serif';
    context.fillText('PC FIXTURE', 18, 38);
    if (scenario !== 'empty') {
      context.strokeStyle = '#6fdbbd';
      context.lineWidth = 5;
      context.strokeRect(130, 72, 220, 140);
      context.fillText(config.exampleLabel, 146, 110);
    }
    return {
      id: 'fixture-1', previewId: scenario === 'mismatch' ? 'fixture-2' : 'fixture-1',
      labels: scenario === 'empty' ? [] : [config.exampleLabel],
      uri: canvas.toDataURL('image/jpeg'), width: 480, height: 270
    };
  }

  function connect() {
    if (connection) return connection;
    connection = AppLifecycle.connect({lifecycle: page, onKey: key});
    void connection.then(i18n.bindDevice, () => {connection = null;});
    return connection;
  }

  async function readDevice(guard) {
    const sdk = await connect();
    guard();
    return config.observe(sdk, guard);
  }

  async function run() {
    if (busy || document.hidden) return;
    busy = true;
    button.disabled = true;
    clear();
    status.dataset.state = 'running';
    i18n.set(status, '正在读取一帧…', 'Reading a frame…');
    const generation = page.generation();
    const guard = () => {
      if (!page.isCurrent(generation) || document.hidden) throw new Error(t('页面已离开前台', 'The page left the foreground'));
    };
    try {
      const result = device ? await readDevice(guard) : fixture();
      guard();
      if (result.id !== result.previewId) throw new Error(t('标注图与观察身份不一致', 'The annotation and observation IDs do not match'));
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(t('标注图加载超时', 'Annotation load timed out'))), 3000);
        image.onload = () => {
          clearTimeout(timer);
          if (image.naturalWidth === result.width && image.naturalHeight === result.height) resolve();
          else reject(new Error(t('标注图尺寸与观察不一致', 'Annotation and observation dimensions do not match')));
        };
        image.onerror = () => {
          clearTimeout(timer);
          reject(new Error(t('标注图解码失败', 'Could not decode the annotation')));
        };
        image.src = result.uri;
      });
      guard();
      result.labels.forEach(label => {
        const row = document.createElement('li');
        row.textContent = label;
        list.appendChild(row);
      });
      image.hidden = false;
      status.dataset.state = result.labels.length ? 'success' : 'empty';
      if (result.labels.length) i18n.set(status, '同一观察已显示', 'Observation displayed');
      else i18n.set(status, config.emptyText, 'No objects detected');
    } catch (error) {
      clear();
      status.dataset.state = 'error';
      i18n.set(status, error.message || '观察失败', error.message || 'Observation failed');
    } finally {
      busy = false;
      button.disabled = false;
      if (!document.hidden) button.focus();
    }
  }

  function key(name) {
    if (i18n.handleKey(name, button)) return true;
    if (name === 'Enter') {run(); return true;}
    return false;
  }

  i18n.mount();
  i18n.set(document.getElementById('mode'), device ? '机器人视觉' : 'PC 测试数据',
    device ? 'Robot vision' : 'PC fixture');
  page.listen(document, 'keydown', event => {
    if (event.key !== 'Enter' && i18n.handleKey(event.key === 'Escape' ? 'Back' : event.key, button)) event.preventDefault();
  });
  page.listen(button, 'click', run);
  button.focus();
  if (device) connect().catch(error => {i18n.set(status, error.message || '设备连接失败', error.message || 'Device connection failed');});
}());
