(function (root) {
  'use strict';

  function preview() {
    let cell;
    let id = 0;
    return {
      async reset(occupied) { cell = occupied ? root.LetterTask.target : [2, 3]; },
      async observe() {
        return {id: ++id, occupied: root.LetterTask.same(cell, root.LetterTask.target), tiles: [{letter: 'A', cell}]};
      },
      async transfer(before, guard, dispatch) {
        guard();
        dispatch();
        cell = root.LetterTask.target;
      }
    };
  }

  async function request(path, options) {
    const result = await fetch(path, options);
    if (!result.ok) throw new Error('仿真场景读取或重置失败。');
    return result.json();
  }

  function physics(sdk, token) {
    let id = 0;
    const headers = {'X-SDK-Token': token, 'Content-Type': 'application/json'};
    return {
      reset() { return request('/sim/reset', {method: 'POST', headers, body: '{}'}); },
      async observe() {
        const snapshot = await request('/sim/state');
        if (snapshot.state !== 'Ready' || snapshot.held) throw new Error('仿真场景尚未释放棋子。');
        const position = snapshot.fixture.pieceCell;
        const cell = position.map(Math.round);
        if (!position.every((value, index) => Math.abs(value - cell[index]) < 0.09)) {
          throw new Error('仿真道具没有稳定落在交点。');
        }
        return {id: ++id, occupied: root.LetterTask.same(cell, root.LetterTask.target), tiles: [{letter: 'A', cell}]};
      },
      async transfer(before, guard, dispatch) {
        const status = await sdk.invoke('arm.getStatus', {});
        guard();
        if (!status.connected || status.state !== 'idle' || status.board.mode !== 0) {
          throw new Error('仿真机械臂未就绪。');
        }
        dispatch();
        const steps = [['pick', before.tiles[0].cell], ['place', root.LetterTask.target]];
        for (const [action, [x, y]] of steps) {
          const receipt = await sdk.invoke('arm.moveTo', {action, frame: 'board', boardMode: 0, x, y});
          guard();
          if (!receipt || receipt.completed !== true) throw new Error('仿真取放未确认。');
        }
        const home = await sdk.invoke('arm.home', {});
        guard();
        if (!home || home.completed !== true) throw new Error('仿真机械臂归位未确认。');
      }
    };
  }
  root.LetterSimulation = {preview, physics};
}(window));
