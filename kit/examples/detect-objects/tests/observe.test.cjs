const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

test('rejects a mismatched detection page before requesting any image', async () => {
  const window = {DeviceSdk:{isImageUri: () => true}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../observe.js'), 'utf8'), {window});
  const id = 'a'.repeat(32);
  const calls = [];
  const sdk = {
    device:{getCapabilities:async () => ({capabilities:[
      {name:'vision.detectObjects', available:true, actions:['vision.detectObjects'],
        options:{cameras:['board-left'], coordinateFrame:'projected-pixel', pageSize:4,
          scoreThreshold:{minimum:0.05, maximum:1}}},
      {name:'vision.observationPage', available:true, actions:['vision.getObservationPage']},
      {name:'vision.observationPreview', available:true, actions:['vision.getObservationPreview']}
    ]})},
    invoke:async (method, params) => {
      calls.push(method);
      if (method === 'vision.detectObjects') return {camera:'board-left', coordinateFrame:'projected-pixel',
        scope:'projected-full', motionEligible:false, width:480, height:270,
        previewAvailable:true, observationId:id, pageSize:4, pageCount:1, candidateCount:1};
      assert.equal(params.observationId, id);
      return {observationId:'b'.repeat(32), pageIndex:0, pageCount:1, candidates:[]};
    }
  };
  await assert.rejects(window.VisionSampleConfig.observe(sdk, () => {}), /身份不一致/);
  assert.deepEqual(calls, ['vision.detectObjects','vision.getObservationPage']);
});
