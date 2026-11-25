const assert = require('node:assert/strict');
const test = require('node:test');
const {read} = require('../preview.js');

const methods = {
  'camera.getStatus': 'camera.status',
  'camera.open': 'camera.open',
  'camera.startPreview': 'camera.previewStart',
  'camera.getPreviewFrame': 'camera.previewFrame',
  'camera.close': 'camera.close'
};

function setup(options = {}) {
  const calls = [];
  const invoke = async (method, params) => {
    calls.push([method, params]);
    if (method === 'device.getCapabilities') {
      return {capabilities: Object.keys(methods).map(action => ({
        name: methods[action], actions: [action], available: action !== options.missing,
        options: {cameras: ['announced-camera'], transport: 'jpeg-poll', maxWaitMs: 100}
      }))};
    }
    if (method === options.fail) throw Object.assign(new Error('TIMEOUT'), {code: 'TIMEOUT'});
    return {
      'camera.getStatus': {sessionActive: false},
      'camera.open': {sessionId: 'session', state: 'opened'},
      'camera.startPreview': {state: 'previewing', previewing: true},
      'camera.getPreviewFrame': {resource: {uri: '/image.jpg', mimeType: 'image/jpeg', width: 320, height: 180}},
      'camera.close': {state: 'closed'}
    }[method];
  };
  return {calls, sdk: {invoke}};
}
const decode = resource => resource.uri;
const visible = () => true;

test('reads exactly one frame and closes the same session', async () => {
  const {calls, sdk} = setup();
  assert.equal(await read(sdk, decode, visible), '/image.jpg');
  assert.deepEqual(calls, [
    ['device.getCapabilities', {}], ['camera.getStatus', {}],
    ['camera.open', {camera: 'announced-camera'}], ['camera.startPreview', {sessionId: 'session'}],
    ['camera.getPreviewFrame', {sessionId: 'session', waitMs: 100}],
    ['camera.close', {sessionId: 'session'}]
  ]);
});

test('missing capability prevents any camera call', async () => {
  const {calls, sdk} = setup({missing: 'camera.getPreviewFrame'});
  await assert.rejects(read(sdk, decode, visible), {code: 'UNAVAILABLE'});
  assert.deepEqual(calls.map(([name]) => name), ['device.getCapabilities']);
});

test('timeout and decode failure both release the session', async () => {
  for (const failure of ['timeout', 'decode']) {
    const {calls, sdk} = setup({fail: failure === 'timeout' ? 'camera.getPreviewFrame' : null});
    await assert.rejects(read(sdk, () => { throw new Error('decode failed'); }, visible),
      failure === 'timeout' ? {code: 'TIMEOUT'} : /decode failed/);
    assert.equal(calls.at(-1)[0], 'camera.close');
  }
});

test('close failure withholds the frame and reports unknown cleanup', async () => {
  const {sdk} = setup({fail: 'camera.close'});
  await assert.rejects(read(sdk, decode, visible), {code: 'CLOSE_UNKNOWN'});
});

test('backgrounding after open closes without starting preview', async () => {
  const {calls, sdk} = setup();
  await assert.rejects(read(sdk, decode, () => calls.length < 3), {code: 'INACTIVE'});
  assert.deepEqual(calls.map(([name]) => name),
    ['device.getCapabilities', 'camera.getStatus', 'camera.open', 'camera.close']);
});
