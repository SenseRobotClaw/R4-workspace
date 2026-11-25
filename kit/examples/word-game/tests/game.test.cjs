const assert = require('node:assert/strict');
const {test} = require('node:test');
const {WordGame} = require('../game.js');

test('a complete correct guess can be submitted once', () => {
  const game = WordGame.create('CAT');
  game.add('C');
  game.submit();
  assert.equal(game.read().result, 'playing');
  game.add('A');
  game.add('T');
  game.submit();
  game.add('A');
  assert.deepEqual(game.read(), {guess: 'CAT', result: 'correct'});
});

test('wrong guesses remain visible and reset starts a fresh round', () => {
  const game = WordGame.create('CAT');
  for (const letter of 'TAC') game.add(letter);
  game.submit();
  assert.deepEqual(game.read(), {guess: 'TAC', result: 'incorrect'});
  game.reset();
  assert.deepEqual(game.read(), {guess: '', result: 'playing'});
});
