const assert = require('node:assert/strict');
const {test} = require('node:test');
const Game = require('../tetris.js');

test('rotates a piece, pauses gravity and clears a complete row', () => {
  const game = new Game(10, 20, () => 0);
  game.start();
  game.current = game.createPiece('T');
  const shape = JSON.stringify(game.current.matrix);
  assert(game.rotate());
  assert.notEqual(JSON.stringify(game.current.matrix), shape);
  game.pause();
  const paused = JSON.stringify([game.board, game.current]);
  assert.equal(game.step(), false);
  assert.equal(JSON.stringify([game.board, game.current]), paused);
  game.start();
  game.current = {...game.createPiece('I'), x:0};
  game.board[19] = ['', '', '', '', 'T', 'T', 'T', 'T', 'T', 'T'];
  assert(game.hardDrop());
  assert.equal(game.lines, 1);
  assert(game.board[19].every(cell => !cell));
  game.reset();
  assert.equal(game.lines, 0);
  assert.equal(game.phase, 'ready');
});
