const {test} = require('node:test');
const assert = require('node:assert/strict');
const {R4BoardTask} = require('../board-task.js');

test('occupied target stops before transfer', async () => {
  const result = await R4BoardTask.moveAndVerify({
    validCell: () => true,
    observe: async () => ({id: 1, cells: {A2: 'A', C2: 'B'}}),
    transfer: async () => assert.fail('occupied target cannot be moved into'),
  }, {from: 'A2', to: 'C2', piece: 'A'});
  assert.equal(result, 'occupied');
});

test('successful transfer requires a fresh observation', async () => {
  let moved = false;
  const result = await R4BoardTask.moveAndVerify({
    validCell: () => true,
    observe: async () => moved
      ? {id: 2, cells: {C2: 'A'}}
      : {id: 1, cells: {A2: 'A'}},
    transfer: async (_task, id) => {
      assert.equal(id, 1);
      moved = true;
      return {completed: true};
    },
  }, {from: 'A2', to: 'C2', piece: 'A'});
  assert.equal(result, 'verified');
});
