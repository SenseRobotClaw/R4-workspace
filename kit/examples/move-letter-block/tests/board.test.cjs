const {test} = require('node:test');
const assert = require('node:assert/strict');
const {LetterTask} = require('../board-task.js');

const source = {letter: 'A', cell: [2, 3]};
const destination = {letter: 'A', cell: LetterTask.target};
const inspect = (id, occupied, tiles) => ({id, occupied, tiles});

function run(board) {
  return LetterTask.run(board, () => {}, () => {});
}

test('occupied target and invalid tile counts send no transfer', async () => {
  for (const [reading, expected] of [
    [inspect(1, true, [destination]), 'occupied'],
    [inspect(1, true, [source, destination]), 'occupied'],
    [inspect(1, false, []), 'blocked'],
    [inspect(1, false, [source, {letter: 'B', cell: [3, 3]}]), 'blocked'],
  ]) {
    let called = false;
    const result = await run({
      observe: async () => reading,
      transfer: async () => { called = true; },
    });
    assert.equal(result.state, expected);
    assert.equal(called, false);
  }
});

test('transfer succeeds only with a fresh matching observation', async () => {
  for (const [after, expected] of [
    [inspect(2, true, [destination]), 'verified'],
    [inspect(1, true, [destination]), 'unknown'],
    [inspect(2, true, [source, destination]), 'unknown'],
    [inspect(2, true, [{...destination, letter: 'B'}]), 'unknown'],
  ]) {
    let moved = false;
    const result = await run({
      observe: async () => moved ? after : inspect(1, false, [source]),
      transfer: async (before, guard, dispatch) => {
        assert.equal(before.id, 1);
        guard();
        dispatch();
        moved = true;
      },
    });
    assert.equal(result.state, expected);
  }
});

test('failure after dispatch preserves unknown outcome without retry', async () => {
  let attempts = 0;
  const result = await run({
    observe: async () => inspect(1, false, [source]),
    transfer: async (before, guard, dispatch) => {
      attempts++;
      dispatch();
      throw new Error('transport lost');
    },
  });
  assert.equal(result.state, 'unknown');
  assert.equal(attempts, 1);
});

test('recovered empty pick waits for another request and observes again before moving', async () => {
  let observations = 0;
  let transfers = 0;
  const board = {
    observe: async () => inspect(++observations, observations === 3, [observations === 3 ? destination : source]),
    transfer: async (before, guard, dispatch) => {
      guard();
      dispatch();
      assert.equal(before.id, transfers + 1);
      if (++transfers === 1) return 'empty-pick-recovered';
    },
  };
  const first = await run(board);
  assert.equal(first.state, 'blocked');
  assert.equal(first.code, 'EMPTY_PICK_RECOVERED');
  assert.equal(observations, 1);
  assert.equal(transfers, 1);
  assert.equal((await run(board)).state, 'verified');
  assert.equal(transfers, 2);
});

test('device recovers native empty pick once and accepts confirmed service recovery', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const window = {LetterTask};
  vm.runInNewContext(fs.readFileSync(require.resolve('../device-board.js'), 'utf8'), {window});
  const cap = (method, options) => ({available: true, actions: [method], options});
  const info = {capabilities: [
    cap('vision.observeLetters', {handDetectionAvailable: true, pageSize: 4,
      cameras: ['board-left'], letterRegions: ['full-frame'], handRegions: ['full-frame']}),
    cap('vision.getObservationPage'),
    cap('arm.transferPiece', {frames: ['arm-world'], regions: ['board-interior']}),
    cap('arm.getStatus'), cap('arm.home'),
    cap('arm.recoverEmptyPick', {nativeCode: 26, resetsJoint: true, homes: false}),
  ]};
  for (const [nativeCode, confirms, expected] of [
    [26, true, ['arm.getStatus', 'arm.transferPiece', 'arm.recoverEmptyPick', 'arm.home']],
    [26, false, ['arm.getStatus', 'arm.transferPiece', 'arm.recoverEmptyPick']],
    [27, true, ['arm.getStatus', 'arm.transferPiece']],
    [null, true, ['arm.getStatus', 'arm.transferPiece']],
    [null, false, ['arm.getStatus', 'arm.transferPiece']],
  ]) {
    const calls = [];
    const sdk = {
      device: {getCapabilities: async () => info},
      async invoke(method) {
        calls.push(method);
        if (method === 'arm.getStatus') return {connected: true, state: 'idle', board: {mode: 1, xMax: 12, yMax: 12},
          worldTransfer: {available: true, frame: 'arm-world', unit: 'mm', nativeReachabilityCheck: true,
            adapterId: 'adapter', robotGeometryId: 'geometry', sourceRegions: ['board-interior'],
            destinationRegions: ['board-interior']}};
        if (method === 'arm.transferPiece') {
          if (nativeCode === null) return {completed: false, outcome: 'empty-pick-recovered',
            homeConfirmed: confirms, ready: true};
          throw Object.assign(new Error('pick failed'), {code: 'DEVICE_ERROR', nativeCode});
        }
        if (method === 'arm.recoverEmptyPick') return {completed: confirms, state: 'ready', verification: 'native-empty-pick-code'};
        return {completed: true};
      },
    };
    const board = window.LetterDevice.create(sdk, info);
    const transfer = board.transfer({summary: {capturedAtMs: Date.now()}, tiles: [{point: {x: 40, y: 60}}]},
      () => {}, () => {});
    if ((nativeCode === 26 || nativeCode === null) && confirms) assert.equal(await transfer, 'empty-pick-recovered');
    else await assert.rejects(transfer);
    assert.deepEqual(calls, expected);
  }
});
