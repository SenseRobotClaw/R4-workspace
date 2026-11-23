/* 可复位的二维棋局。仅修改内存，不发送 SDK 或设备请求。 */
(function (root) {
  'use strict';

  function createBoard(task) {
    var cells;
    var observationId = 0;
    var lastObservation;

    function validCell(cell) {
      return typeof cell === 'string' && /^[A-E][1-4]$/.test(cell);
    }

    function reset(occupied) {
      cells = Object.create(null);
      if (validCell(task.from)) cells[task.from] = task.piece;
      if (occupied && validCell(task.to) && task.to !== task.from) cells[task.to] = '占位棋';
      lastObservation = null;
    }

    function observe() {
      lastObservation = ++observationId;
      return {id: lastObservation, cells: Object.assign(Object.create(null), cells)};
    }

    function transfer(request, observation) {
      if (observation !== lastObservation || !validCell(request.from) || !validCell(request.to)
          || cells[request.from] !== request.piece || cells[request.to]) {
        throw new Error('模拟棋面已变更');
      }
      cells[request.to] = cells[request.from];
      delete cells[request.from];
      lastObservation = null;
      return {completed: true};
    }

    reset(false);
    return {validCell: validCell, reset: reset, observe: observe, transfer: transfer};
  }

  root.R4Simulation = {createBoard: createBoard};
}(this));
