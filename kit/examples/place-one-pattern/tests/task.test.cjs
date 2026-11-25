const assert = require('node:assert/strict');
const {test} = require('node:test');
const {PatternTask} = require('../task.js');

test('progress is separate from independent observation and failed jobs do not verify', async () => {
  for (const [mode, expected] of [['verified','verified'], ['mismatch','unverified'], ['failed','failed']]) {
    let samples = 0;
    let calls = [];
    let polls = 0;
    const sdk = {invoke: async (method, params) => {
      calls.push(method);
      if (method === 'piecePlacement.submit') return {accepted:true, jobId:'job'};
      assert.equal(params.jobId, 'job');
      return {jobId:'job', state:++polls === 1 ? 'running' : mode === 'failed' ? 'failed' : 'completed'};
    }};
    const result = await PatternTask.run(sdk, async () => {
      samples += 1;
      return {id:String(samples), cells:samples === 2 && mode === 'verified' ? PatternTask.target : []};
    }, async () => {}, () => {});
    assert.equal(result.state, expected);
    assert.equal(samples, mode === 'failed' ? 1 : 2);
    assert.deepEqual(calls, ['piecePlacement.submit','piecePlacement.getStatus','piecePlacement.getStatus']);
  }
});
