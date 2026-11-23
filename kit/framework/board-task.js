/* 单子任务流程。适配器提供观察和取放。本文件不连接设备。 */
(function (root) {
  'use strict';

  async function moveAndVerify(board, task) {
    var before = await board.observe();
    if (!board.validCell(task.from) || !board.validCell(task.to) || task.from === task.to) {
      return 'invalid-target';
    }
    if (before.cells[task.from] !== task.piece) return 'invalid-source';
    if (before.cells[task.to]) return 'occupied';

    try {
      var receipt = await board.transfer(task, before.id);
      if (!receipt || receipt.completed !== true) return 'unknown';
      var after = await board.observe();
      if (after.id === before.id || after.cells[task.from] || after.cells[task.to] !== task.piece) {
        return 'mismatch';
      }
      return 'verified';
    } catch (error) {
      return 'unknown';
    }
  }

  root.R4BoardTask = {moveAndVerify: moveAndVerify};
}(this));
