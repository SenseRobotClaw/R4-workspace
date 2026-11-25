// One spelling round. A submitted guess stays visible until the player resets.
(function (root) {
  'use strict';
  function create(answer) {
    var guess = '';
    var result = 'playing';
    return {
      read: function () { return {guess: guess, result: result}; },
      add: function (letter) {
        if (result === 'playing' && guess.length < answer.length && /^[A-Z]$/.test(letter)) {
          guess += letter;
        }
      },
      submit: function () {
        if (result === 'playing' && guess.length === answer.length) {
          result = guess === answer ? 'correct' : 'incorrect';
        }
      },
      reset: function () { guess = ''; result = 'playing'; }
    };
  }
  root.WordGame = {create: create};
}(typeof window === 'undefined' ? module.exports : window));
