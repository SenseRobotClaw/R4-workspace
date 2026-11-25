// The transport and the independent observation are injected for PC verification.
(function (root) {
  'use strict';
  const target = [[2, 2], [3, 2], [2, 3]];
  const cellKeys = cells => cells.map(cell => cell.join(',')).sort().join(';');

  async function run(sdk, observe, wait, progress) {
    const before = await observe();
    const receipt = await sdk.invoke('piecePlacement.submit', {cells:target});
    if (!receipt || receipt.accepted !== true || typeof receipt.jobId !== 'string' || !receipt.jobId) {
      throw new Error('任务提交结果未知');
    }
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const job = await sdk.invoke('piecePlacement.getStatus', {jobId:receipt.jobId});
      if (!job || job.jobId !== receipt.jobId) throw new Error('任务身份不一致');
      if (job.state === 'failed') return {state:'failed'};
      if (job.state === 'completed') {
        const after = await observe();
        if (after.id === before.id || cellKeys(after.cells) !== cellKeys(target)) {
          return {state:'unverified'};
        }
        return {state:'verified', cells:after.cells};
      }
      if (!['queued', 'running'].includes(job.state)) throw new Error('任务状态未知');
      progress(job);
      await wait();
    }
    throw new Error('等待超时，任务结果未知');
  }
  root.PatternTask = {run, target};
}(typeof window === 'undefined' ? module.exports : window));
