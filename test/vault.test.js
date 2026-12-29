import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createVault, restoreVault, stepVault, vaultError, vaultView,
  VAULT_BONUS, VAULT_CLUE_AT, VAULT_LIMIT,
} from '../lib/vault.js';
import { vaultWords } from '../lib/vaultWords.js';
import { validWord } from '../lib/lexicon.js';

const wire = value => JSON.parse(JSON.stringify(value));
const bank = size => Object.keys(vaultWords).filter(word => word.length === size);
const sample = (index, size) => () => (index + 0.5) / size;

function game(answer, starter = 1, solo = true) {
  const words = bank(answer.length);
  const index = words.indexOf(answer);
  assert.notEqual(index, -1, answer);
  const state = createVault(answer.length, starter, solo, sample(index, words.length));
  assert.equal(state.answer, answer);
  return state;
}

function play(state, ...moves) {
  for (const move of moves) {
    assert.equal(vaultError(vaultView(state), move), null, move);
    state = stepVault(state, move);
    assert.ok(state, move);
  }
  return state;
}

test('Word Vault defaults, option boundaries and random source validation', () => {
  const state = createVault();
  assert.equal(VAULT_LIMIT, 6);
  assert.equal(VAULT_BONUS, 3);
  assert.equal(VAULT_CLUE_AT, 3);
  assert.equal(state.size, 5);
  assert.equal(state.solo, true);
  assert.equal(state.starter, 1);
  assert.equal(state.turn, 1);
  assert.deepEqual(state.points, [0,0]);
  assert.deepEqual(state.moves, []);
  assert.deepEqual(state.marks, []);
  assert.deepEqual(state.locks, ['', '', '', '', '']);
  for (const n of [3, 4.5, 7, null, {}, '4', NaN]) assert.throws(() => createVault(n), RangeError);
  for (const seat of [0, 1.5, 2, 3, null, '1']) assert.throws(() => createVault(4, seat, true), RangeError);
  for (const solo of [0, 1, null, 'true']) assert.throws(() => createVault(6, 1, solo), RangeError);
  assert.throws(() => createVault(5, 1, false, null), RangeError);
  for (const n of [-1, 1, NaN, Infinity, '0.5']) {
    assert.throws(() => createVault(5, 2, false, () => n), RangeError);
  }
});

test('all Word Vault targets have unique short clues and can be opened on the first try', () => {
  const clues = new Set();
  for (const size of [4,5,6]) {
    const words = bank(size);
    assert.ok(words.length >= 300);
    for (const [i, answer] of words.entries()) {
      const state = createVault(size, 1, true, sample(i, words.length));
      assert.equal(state.answer, answer);
      assert.match(answer, /^[A-Z]+$/);
      assert.ok(validWord(answer), answer);
      assert.ok(state.clue.length > 0 && state.clue.length <= 45);
      assert.equal(state.clue.toUpperCase().includes(answer), false, answer);
      assert.equal(clues.has(state.clue), false, state.clue);
      clues.add(state.clue);
      const view = vaultView(state);
      assert.equal(view.clue, state.clue);
      assert.equal(view.answer, '');
      assert.equal(stepVault(view, answer), null);
      const solved = play(state, answer);
      assert.equal(solved.winner, 1);
      assert.equal(solved.draw, false);
      assert.deepEqual(solved.points, [size + 3, 0]);
      assert.deepEqual(solved.marks, [Array(size).fill(2)]);
      assert.equal(solved.locks.join(''), answer);
      assert.equal(vaultView(solved).answer, answer);
      assert.deepEqual(restoreVault(wire(solved)), solved);
    }
    // Skipping a target near either end or the middle still gives every
    // remaining answer one equally sized interval in the random sample.
    for (const skip of [0, Math.floor(words.length / 2), words.length - 1]) {
      const expected = words.filter(word => word !== words[skip]);
      const draws = expected.map((_,i) => createVault(size, 2, false, sample(i, expected.length), words[skip]).answer);
      assert.deepEqual(draws, expected);
    }
  }
  assert.equal(clues.size, Object.keys(vaultWords).length);
});

test('guesses require an unused uppercase dictionary word of the correct length', () => {
  const state = game('APPLE');
  assert.equal(Object.hasOwn(vaultWords, 'CRATE'), false);
  const next = play(state, 'CRATE');
  assert.deepEqual(next.moves, ['CRATE']);
  for (const bad of [
    null, undefined, true, 42, NaN, {}, ['APPLE'], 4n, Symbol('A'), '', 'CRATE', 'apple', 'ApPLE',
    ' APPLE', 'APPLE\n', 'APPLÉ', 'ABCDE', 'ZZZZZ', 'A1B2C', 'BOOT', 'BANANA', '🧩CAT', 'X'.repeat(2048),
  ]) {
    const error = vaultError(vaultView(next), bad);
    assert.ok(error && error.length <= 45, String(bad));
    assert.equal(error, vaultError(next, bad));
    assert.equal(stepVault(next, bad), null);
  }
  assert.deepEqual(next.moves, ['CRATE']);
  assert.equal(next.turn, 1);
  assert.equal(play(next, 'APPLE').winner, 1);
});

test('repeated letters reserve exact matches first, then count misplaced copies only once', () => {
  for (const [answer, guess, marks] of [
    ['APPLE','EERIE','00002'], ['APPLE','PAPER','11210'], ['APPLE','ALLEY','21010'],
    ['APPLE','LEVEL','11000'], ['BOOK','LOOP','0220'], ['BANANA','CABANA','021222'],
    ['LETTER','TELLER','121022'], ['LETTER','TEEPEE','120020'],
  ]) {
    assert.equal(play(game(answer), guess).marks[0].join(''), marks);
  }
  // Independent count check across the whole target bank. Each letter
  // receives only min(occurrences in guess, occurrences in answer) marks.
  for (const size of [4,5,6]) {
    const words = bank(size);
    for (const [i, word] of words.entries()) {
      const start = createVault(size, 1, true, sample(i, words.length));
      for (const delta of [1, 11, 23, 43, 73]) {
        const guess = words[(i + delta) % words.length];
        const [marks] = stepVault(start, guess).marks;
        const letters = guess.split('');
        for (const [k, letter] of letters.entries()) {
          assert.equal(marks[k] === 2, word[k] === letter);
        }
        for (const letter of new Set(letters)) {
          const claimed = letters.filter((c,k) => c === letter && marks[k]).length;
          assert.equal(claimed, Math.min(letters.filter(c => c === letter).length, word.split(letter).length - 1));
        }
      }
    }
  }
});

test('solo play ends on the sixth key with a reveal, including a last-try win', () => {
  const pending = play(game('APPLE'), 'APRON', 'PAPER', 'FRUIT', 'GHOST', 'WORLD');
  assert.equal(pending.turn, 1);
  assert.equal(vaultView(pending).answer, '');
  const missed = play(pending, 'EAGLE');
  assert.equal(missed.winner, 0);
  assert.equal(missed.draw, true);
  assert.deepEqual(missed.points, [5,0]);
  assert.equal(missed.locks.join(''), 'APPLE');
  assert.equal(vaultView(missed).answer, 'APPLE');
  assert.equal(stepVault(missed, 'APPLE'), null);
  const solved = play(pending, 'APPLE');
  assert.equal(solved.winner, 1);
  assert.equal(solved.draw, false);
  assert.deepEqual(solved.points, [8,0]);
  assert.equal(stepVault(solved, 'EAGLE'), null);
  for (const state of [pending, missed, solved]) assert.deepEqual(restoreVault(wire(state)), state);
});

test('two players share locks, unlock a clue after three turns and may try other letters', () => {
  let state = game('APPLE', 2, false);
  assert.equal(vaultView(state).clue, '');
  state = play(state, 'APRON');
  assert.equal(state.turn, 1);
  assert.deepEqual(state.points, [0,2]);
  assert.deepEqual(state.locks, ['A','P','','','']);
  state = play(state, 'ALLEY');
  assert.equal(state.turn, 2);
  assert.deepEqual(state.points, [0,2]);
  assert.deepEqual(state.locks, ['A','P','','','']);
  assert.equal(vaultView(state).clue, '');
  state = play(state, 'WORLD');
  assert.equal(state.turn, 1);
  assert.deepEqual(state.locks, ['A','P','','L','']);
  assert.deepEqual(state.points, [0,3]);
  assert.equal(vaultView(state).clue, vaultWords.APPLE);
  assert.equal(vaultView(state).answer, '');
  state = play(state, 'APPLE');
  assert.deepEqual(state.points, [5,3]);
  assert.equal(state.winner, 1);
  assert.equal(state.draw, false);
  assert.equal(vaultView(state).answer, 'APPLE');
  assert.deepEqual(restoreVault(wire(state)), state);
});

test('duels use total points even on an early solve or a shared miss', () => {
  const defender = play(game('LETTER', 1, false), 'BETTER', 'LETTER');
  assert.deepEqual(defender.points, [5,4]);
  assert.equal(defender.winner, 1);
  assert.equal(vaultView(defender).clue, '');
  const tie = play(game('APPLE', 2, false), 'AMPLE', 'APPLE');
  assert.deepEqual(tie.points, [4,4]);
  assert.equal(tie.draw, true);
  const unsolved = play(game('APPLE', 2, false), 'APRON', 'GHOST', 'FRUIT', 'CLIMB', 'SHIRT', 'PEACH');
  assert.deepEqual(unsolved.points, [0,2]);
  assert.equal(unsolved.winner, 2);
  const noPoints = play(game('APPLE', 1, false), 'SHIRT', 'FRUIT', 'GHOST', 'CLIMB', 'PEACH', 'PLANT');
  assert.deepEqual(noPoints.points, [0,0]);
  assert.equal(noPoints.draw, true);
  for (const state of [defender, tie, unsolved, noPoints]) {
    assert.equal(vaultView(state).answer, state.answer);
    assert.equal(stepVault(state, 'STARE'), null);
    assert.deepEqual(restoreVault(wire(state)), state);
  }
});

test('positions and views are detached, frozen and restricted to the public fields', () => {
  const original = game('LETTER', 1, false);
  const state = play(original, 'TELLER', 'CENTER');
  assert.deepEqual(original.moves, []);
  assert.deepEqual(original.marks, []);
  assert.deepEqual(original.locks, Array(6).fill(''));
  const input = { ...wire(state), secret: 'private' };
  const view = vaultView(input);
  assert.deepEqual(view, { ...state, answer: '', clue: '' });
  assert.equal(JSON.stringify(view).includes(state.answer), false);
  assert.equal(JSON.stringify(view).includes(state.clue), false);
  input.marks[0].fill(0);
  input.moves.pop();
  input.locks.fill('');
  input.points.fill(100);
  assert.deepEqual(view, { ...state, answer: '', clue: '' });
  for (const frozen of [state, view, restoreVault(wire(state))]) {
    for (const value of [frozen, frozen.moves, frozen.locks, frozen.points, frozen.marks, ...frozen.marks]) {
      assert.ok(Object.isFrozen(value));
    }
  }
});

test('restoration replays every guess and rejects forged feedback, clues or outcomes', () => {
  const state = play(game('LETTER', 2, false), 'JESTER', 'CENTER');
  assert.deepEqual(restoreVault({ ...wire(state), extra: true }), state);
  for (const invalid of [null, true, {}, [], 'x', 0, vaultView(state)]) assert.equal(restoreVault(invalid), null);
  for (const alter of [
    s => s.game = 'snake', s => s.size = 5, s => s.size = '6', s => s.starter = 1, s => s.solo = true,
    s => s.turn = 1, s => s.answer = 'ZZZZZZ', s => s.answer = 'BANANA', s => s.answer = null,
    s => s.clue = 'A fake clue', s => s.points[0]++, s => s.points = null, s => s.draw = true, s => s.winner = 1,
    s => s.locks[0] = 'L', s => s.locks.pop(), s => s.marks = [], s => s.marks[0][0] = 2,
    s => s.marks[0] = null, s => s.marks[1].length--, s => s.moves = null,
    s => s.moves[0] = s.moves[1], s => s.moves[1] = 3, s => s.moves[0] = 'LETTER',
    s => { s.moves.length = 7; s.marks.length = 7; },
  ]) {
    const record = wire(state);
    alter(record);
    assert.equal(restoreVault(record), null, String(alter));
  }
});
