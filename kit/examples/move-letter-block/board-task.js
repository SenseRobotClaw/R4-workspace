(function (root) {
  'use strict';

  const t = root.R4I18n ? root.R4I18n.text : (zh => zh);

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
      if (before.occupied) return {state: 'occupied', message: t('目标 ' + targetLabel + ' 已占用，棋面保持原样。', 'The target ' + targetLabel + ' is occupied. Board unchanged.')};
      if (before.tiles.length !== 1) {
        return {state: 'blocked', message: t('请在棋盘上只放一个字母块。', 'Place one letter block on the board.')};
      }
      const tile = before.tiles[0];
      if (same(tile.cell, target)) throw new Error(t('目标占用信息不一致。', 'Target occupancy is inconsistent.'));
      const transfer = await board.transfer(before, guard, () => { sent = true; });
      if (transfer === 'empty-pick-recovered') {
        guard();
        return {state: 'blocked', code: 'EMPTY_PICK_RECOVERED',
          message: t('未吸到字母块，机械臂已归位。检查字母块后，再按 OK 重新观察。', 'The arm did not pick up the block and returned home. Check the block, then press OK to observe again.')};
      }
      const after = await board.observe(guard);
      guard();
      render(after);
      if (after.id === before.id || !after.occupied || after.tiles.length !== 1
          || after.tiles[0].letter !== tile.letter || !same(after.tiles[0].cell, target)
          || (board.verified && !board.verified(before, after))) {
        throw new Error(t('新棋面未确认原位清空及目标落块。', 'The new observation did not verify an empty source and a block at the target.'));
      }
      return {state: 'verified', message: t('已复核：原位为空，字母块已落在 ' + targetLabel + '。', 'Verified: the source is empty and the block is at ' + targetLabel + '.')};
    } catch (error) {
      return {state: sent ? 'unknown' : 'blocked', code: error.code,
        message: (sent ? t('结果待确认。', 'Result unknown. ') : t('已暂停。', 'Paused. ')) + error.message};
    }
  }

  root.LetterTask = {run, target, targetLabel, same};
}(typeof window === 'undefined' ? module.exports : window));
