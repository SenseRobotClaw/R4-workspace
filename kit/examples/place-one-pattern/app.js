(function () {
  'use strict';
  const page = AppLifecycle.page();
  const button = document.getElementById('run');
  const status = document.getElementById('status');
  const board = document.getElementById('board');
  const scenario = document.getElementById('scenario');
  let busy = false;
  let locked = false;

  function render(cells) {
    board.textContent = '';
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const node = document.createElement('span');
        node.className = cells.some(cell => cell[0] === x && cell[1] === y) ? 'filled' : '';
        board.appendChild(node);
      }
    }
  }

  // Only the in-memory adapter accepts this toy cells payload.
  function fixture(mode) {
    let observations = 0;
    let polls = 0;
    return {
      observe: async () => (++observations === 1
        ? {id:'before', cells:[]} : {id:'after', cells:mode === 'mismatch' ? [] : PatternTask.target}),
      invoke: async (method, params) => {
        if (method === 'piecePlacement.submit' && params.cells === PatternTask.target) {
          return {accepted:true, jobId:'pc-job'};
        }
        if (method !== 'piecePlacement.getStatus' || params.jobId !== 'pc-job') {
          throw new Error('测试任务身份不一致');
        }
        if (++polls < 3) return {jobId:'pc-job', state:'running', completedActions:polls};
        if (mode === 'unknown') throw new Error('测试连接中断，保留任务现场');
        return {jobId:'pc-job', state:mode === 'failed' ? 'failed' : 'completed'};
      }
    };
  }

  async function run() {
    if (busy || locked || document.hidden) return;
    busy = true;
    button.disabled = true;
    status.dataset.state = 'running';
    status.textContent = '正在提交测试任务';
    const generation = page.generation();
    const sdk = fixture(scenario.value);
    const guarded = fn => async (...args) => {
      if (!page.isCurrent(generation) || document.hidden) throw new Error('页面已离开前台');
      return fn(...args);
    };
    render([]);
    try {
      const result = await PatternTask.run({invoke:guarded(sdk.invoke)}, guarded(sdk.observe),
        () => new Promise(resolve => setTimeout(resolve, 280)),
        job => {status.textContent = '测试进度：' + job.completedActions + '/' + PatternTask.target.length;});
      if (result.cells) render(result.cells);
      status.dataset.state = result.state;
      status.textContent = {verified:'测试复核通过：图案匹配', failed:'任务失败，未通过验收',
        unverified:'任务已结束，图案未通过复核'}[result.state];
    } catch (error) {
      locked = true;
      status.dataset.state = 'unknown';
      status.textContent = error.message + '。测试已停止，请刷新后重试。';
    } finally {
      busy = false;
      button.disabled = locked;
    }
  }

  render([]);
  page.listen(button, 'click', run);
  button.focus();
}());
