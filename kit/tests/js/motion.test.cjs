const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create} = require('../../framework/motion.js');

function coordinator(invoke, validateMove = () => true) {
  const sdk = {
    invoke,
    device: {getCapabilities: async () => ({
      capabilities: [{available: true, actions: ['arm.getStatus', 'arm.home', 'arm.moveTo']}],
    })},
    arm: {getStatus: async () => ({state: 'idle'})},
  };
  return create(sdk, {canStart: (status) => status.state === 'idle', validateMove});
}

test('rejects a move before dispatch if the policy cannot validate the bounds', async () => {
  const motion = coordinator(() => assert.fail('invalid move was dispatched'), () => false);
  await assert.rejects(motion.play([{method: 'arm.moveTo', params: {x: 10}}]),
    {code: 'INVALID_ARGUMENT'});
});

test('a lost receipt stops the sequence and blocks new calls', async () => {
  let attempts = 0;
  const motion = coordinator(async () => {
    attempts += 1;
    throw new Error('TIMEOUT');
  });
  await assert.rejects(motion.sequence([{method: 'arm.home'}, {method: 'arm.home'}]),
    {code: 'OUTCOME_UNKNOWN', step: 0});
  await assert.rejects(motion.home(), {code: 'BUSY'});
  assert.equal(attempts, 1);
});

test('cancelling leaves a completed step intact and prevents the next request', async () => {
  const control = new AbortController();
  let attempts = 0;
  const motion = coordinator(async () => {
    attempts += 1;
    control.abort();
    return {completed: true};
  });
  await assert.rejects(motion.safeReturn([{method: 'arm.home'}, {method: 'arm.home'}], control.signal),
    {code: 'CANCELLED', step: 1});
  assert.equal(attempts, 1);
});

test('non-idle status or missing capability blocks the device call', async () => {
  const sdk = {
    device: {getCapabilities: async () => ({capabilities: []})},
    arm: {getStatus: async () => ({state: 'busy'})},
    invoke: async () => assert.fail('action must not be dispatched'),
  };
  const motion = create(sdk, {canStart: state => state.state === 'idle', validateMove: () => true});
  await assert.rejects(motion.home(), {code: 'NOT_SUPPORTED'});
  sdk.device.getCapabilities = async () => ({
    capabilities: [{available: true, actions: ['arm.home', 'arm.getStatus']}],
  });
  await assert.rejects(motion.home(), {code: 'INVALID_ARGUMENT'});
  await assert.rejects(motion.sequence([{method: 'arm.home', params: {speed: 5}}]), TypeError);
});
