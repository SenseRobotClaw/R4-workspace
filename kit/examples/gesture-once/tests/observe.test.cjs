const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

test('requests the preview by observation identity and preserves explicit mismatch', async () => {
  const window = {DeviceSdk:{isImageUri: uri => uri === '/fixture.jpg'}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../observe.js'), 'utf8'), {window});
  const id = 'a'.repeat(32);
  const calls = [];
  const sdk = {
    device:{getCapabilities:async () => ({capabilities:[
      {name:'vision.recognizeGestures', available:true, actions:['vision.recognizeGestures'],
        options:{cameras:['board-left'], visualizationAvailable:true, coordinateFrame:'projected-pixel'}},
      {name:'vision.observationPreview', available:true, actions:['vision.getObservationPreview']}
    ]})},
    invoke:async (method, params) => {
      calls.push(method);
      if (method === 'vision.recognizeGestures') return {camera:'board-left', coordinateFrame:'projected-pixel',
        width:480, height:270, previewAvailable:true, observationId:id, hands:[{valid:true, gesture:'Scissors'}]};
      assert.equal(params.observationId, id);
      return {observationId:'b'.repeat(32), resource:{uri:'/fixture.jpg', mimeType:'image/jpeg', width:480, height:270}};
    }
  };
  const result = await window.VisionSampleConfig.observe(sdk, () => {});
  assert.deepEqual(calls, ['vision.recognizeGestures','vision.getObservationPreview']);
  assert.notEqual(result.id, result.previewId);
  assert.equal(result.labels[0], '剪刀');
});
