(function (root) {
  'use strict';

  // Edit this pair to choose a different intersection on the 13-line board (0–12).
  const target = Object.freeze([6, 6]);
  const targetLabel = '(' + target.join(',') + ')';
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];

  async function run(board, guard, render) {
    let sent = false;
    try {
      const before = await board.observe(guard);
      guard();
      render(before);
      if (before.occupied) return {state: 'occupied', message: '目标 ' + targetLabel + ' 已占用，棋面保持原样。'};
      if (before.tiles.length !== 1) {
        return {state: 'blocked', message: '请在棋盘上只放一个字母块。'};
      }
      const tile = before.tiles[0];
      if (same(tile.cell, target)) throw new Error('目标占用信息不一致。');
      const transfer = await board.transfer(before, guard, () => { sent = true; });
      if (transfer === 'empty-pick-recovered') {
        guard();
        return {state: 'blocked', code: 'EMPTY_PICK_RECOVERED',
          message: '未吸到字母块，机械臂已归位。检查字母块后，再按 OK 重新观察。'};
      }
      const after = await board.observe(guard);
      guard();
      render(after);
      if (after.id === before.id || !after.occupied || after.tiles.length !== 1
          || after.tiles[0].letter !== tile.letter || !same(after.tiles[0].cell, target)
          || (board.verified && !board.verified(before, after))) {
        throw new Error('新棋面未确认原位清空及目标落块。');
      }
      return {state: 'verified', message: '已复核：原位为空，字母块已落在 ' + targetLabel + '。'};
    } catch (error) {
      return {state: sent ? 'unknown' : 'blocked', code: error.code,
        message: (sent ? '结果待确认。' : '已暂停。') + error.message};
    }
  }

  root.LetterTask = {run, target, targetLabel, same};
}(typeof window === 'undefined' ? module.exports : window));
