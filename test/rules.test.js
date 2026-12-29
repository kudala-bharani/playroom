import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, legalMoves, playMove } from '../lib/rules.js';
import { chooseMove } from '../lib/bot.js';

function replay(game, moves, starter = 1) {
  let state = createGame(game, starter);
  for (const move of moves) {
    state = playMove(state, Number(move));
    assert.ok(state, 'Invalid move in fixture ' + moves);
  }
  return state;
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function assertFinished(state) {
  assert.deepEqual(legalMoves(state), []);
  for (let move = 0; move < 9; move++) assert.equal(playMove(state, move), null);
  for (const difficulty of ['easy', 'medium', 'hard']) {
    assert.equal(chooseMove(state, difficulty), null);
  }
}

test('positions are immutable, serializable, and reject malformed or out-of-range moves', () => {
  assert.throws(() => createGame('other'), RangeError);
  assert.throws(() => createGame('tic', 0), RangeError);
  for (const game of ['tic', 'four']) {
    const length = game === 'tic' ? 9 : 42;
    const limit = game === 'tic' ? 9 : 7;
    const start = createGame(game, 2);
    assert.deepEqual(start, {
      game, board: Array(length).fill(0), starter: 2, turn: 2,
      winner: 0, draw: false, last: -1, line: [],
    });
    for (const bad of [-1, limit, 55, NaN, Infinity, 0.5, '0', '1', null, true, [], {}, undefined]) {
      assert.equal(playMove(start, bad), null);
    }
    const next = playMove(start, 1);
    assert.deepEqual(next, playMove(JSON.parse(JSON.stringify(start)), 1));
    assert.equal(next.starter, 2);
    assert.equal(next.turn, 1);
    assert.equal(next.board[next.last], 2);
    assert.equal(start.board[next.last], 0);
    assert.throws(() => { next.board[0] = 2; }, TypeError);
    assert.throws(() => { next.line.push(0); }, TypeError);
    assert.throws(() => { next.turn = 2; }, TypeError);
  }
  assert.equal(playMove(replay('tic', '4'), 4), null);
});

// Independent full-board oracle. The engine checks just the latest move.
const TIC_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6],
  [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];

const FOUR_LINES = [];
for (let row = 0; row < 6; row++) {
  for (let col = 0; col < 7; col++) {
    const i = row * 7 + col;
    if (col < 4) FOUR_LINES.push([i, i + 1, i + 2, i + 3]);
    if (row < 3) FOUR_LINES.push([i, i + 7, i + 14, i + 21]);
    if (col < 4 && row < 3) {
      FOUR_LINES.push([i, i + 8, i + 16, i + 24], [i + 3, i + 9, i + 15, i + 21]);
    }
  }
}

function checkBoard(state, lines) {
  const board = state.board;
  const matches = lines.filter(line => board[line[0]] && line.every(i => board[i] === board[line[0]]));
  const winner = matches.length ? board[matches[0][0]] : 0;
  assert.equal(state.winner, winner);
  assert.equal(state.draw, !winner && !board.includes(0));
  const winningCells = new Set(matches.flat());
  assert.equal(state.line.length, winningCells.size);
  for (const i of state.line) assert.ok(winningCells.delete(i));
  if (winner) {
    assert.equal(board[state.last], winner);
    assert.ok(state.line.includes(state.last));
  }
  return matches;
}

test('all Tic-Tac-Toe outcomes and every hard bot choice, from either starting seat', () => {
  for (const starter of [1, 2]) {
    const memo = new Map();
    function visit(state) {
      const key = state.board.join('');
      if (memo.has(key)) return memo.get(key);
      checkBoard(state, TIC_LINES);
      const counts = [0, 0, 0]; // drawn games, wins by player 1, wins by player 2
      let score = state.winner ? -1 : 0;
      if (state.winner || state.draw) {
        assertFinished(state);
        counts[state.winner] = 1;
      } else {
        const moves = state.board.flatMap((cell, i) => cell === 0 ? [i] : []);
        assert.deepEqual(legalMoves(state), moves);
        const scores = new Map();
        for (const move of moves) {
          const next = playMove(state, move);
          assert.equal(next.last, move);
          assert.equal(next.turn, 3 - state.turn);
          assert.equal(next.board[move], state.turn);
          const result = visit(next);
          for (let i = 0; i < 3; i++) counts[i] += result.counts[i];
          scores.set(move, result.score === 0 ? 0 : -result.score);
        }
        score = Math.max(...scores.values());
        // Sample every possible tie-break, including choices between draws.
        for (let i = 0; i < moves.length; i++) {
          const move = chooseMove(state, 'hard', () => (i + 0.5) / moves.length);
          assert.equal(scores.get(move), score);
        }
      }
      const result = { counts, score };
      memo.set(key, result);
      return result;
    }
    const result = visit(createGame('tic', starter));
    assert.equal(memo.size, 5478);
    assert.deepEqual(result.counts, starter === 1 ? [46080, 131184, 77904] : [46080, 77904, 131184]);
    assert.equal(result.score, 0);
  }
});

test('Four in a Row fills from the bottom and refuses a full column', () => {
  for (let col = 0; col < 7; col++) {
    let state = createGame('four');
    for (let row = 5; row >= 0; row--) {
      state = playMove(state, col);
      assert.equal(state.last, row * 7 + col);
      assert.equal(legalMoves(state).includes(col), row !== 0);
    }
    assert.equal(playMove(state, col), null);
    assert.equal(legalMoves(state).length, 6);
  }
});

test('Four in a Row detects all directions, long lines and simultaneous wins', () => {
  const wins = [
    ['0616253', [35, 36, 37, 38]],
    ['0101010', [14, 21, 28, 35]],
    ['01123223353', [17, 23, 29, 35]],
    ['65543443313', [17, 25, 33, 41]],
    ['443422031', [35, 36, 37, 38, 39]],
    ['22643434215304', [18, 25, 32, 39, 24, 30, 36]],
  ];
  for (const [moves, cells] of wins) {
    for (const starter of [1, 2]) {
      const state = replay('four', moves, starter);
      assert.deepEqual(state.line, cells);
      assert.equal(state.winner, moves.length % 2 ? starter : 3 - starter);
      assert.equal(state.draw, false);
      assertFinished(state);
    }
  }
});

const DRAW = '153065253614361464010001164246025423535322';
const LAST_WIN = '421045514321066510202550044361123234336665';

test('the 42nd move wins if it makes a line and otherwise draws', () => {
  for (const moves of [DRAW, LAST_WIN]) {
    const final = replay('four', moves);
    checkBoard(final, FOUR_LINES);
    assert.equal(final.winner, moves === DRAW ? 0 : 2);
    assert.equal(final.draw, moves === DRAW);
    assertFinished(final);
  }
});

test('seeded Four in a Row playouts agree with a full scan of all 69 lines at each move', () => {
  const random = seededRandom(8415);
  const covered = new Set();
  for (let round = 0; round < 3000; round++) {
    const heights = Array(7).fill(0);
    let state = createGame('four', 1 + (round % 2));
    while (!state.winner && !state.draw) {
      const moves = heights.flatMap((height, col) => height < 6 ? [col] : []);
      assert.deepEqual(legalMoves(state), moves);
      // A fraction of games avoid wins, exercising near-full boards.
      const quiet = round % 5 === 0 ? moves.filter(move => !playMove(state, move).winner) : [];
      const choices = quiet.length ? quiet : moves;
      const col = choices[Math.floor(random() * choices.length)];
      const next = playMove(state, col);
      assert.equal(next.last, (5 - heights[col]++) * 7 + col);
      assert.equal(next.board[next.last], state.turn);
      assert.equal(next.turn, 3 - state.turn);
      for (const line of checkBoard(next, FOUR_LINES)) covered.add(line);
      state = next;
    }
    assertFinished(state);
  }
  assert.equal(covered.size, 69);
});

test('difficulty levels, immediate wins before blocks, forks and unsafe drops', () => {
  const tic = replay('tic', '3041');
  const four = replay('four', '010203');
  const trap = replay('four', '3114403');
  assert.equal(chooseMove(tic, 'easy', () => 0), 2);
  assert.equal(chooseMove(tic), 5);
  for (const level of ['medium', 'hard']) {
    assert.equal(chooseMove(tic, level), 5);
    assert.equal(chooseMove(four, level), 0);
    assert.equal(chooseMove(replay('tic', '081'), level), 2);
    assert.equal(chooseMove(replay('four', '016263'), level), 4);
    assert.notEqual(chooseMove(trap, level, () => 0.33), 2);
  }
  assert.equal(chooseMove(replay('four', '2611'), 'hard'), 3);
  assert.ok([1, 3, 5, 7].includes(chooseMove(replay('tic', '048'), 'hard')));
});

test('easy and medium bots finish seeded games from both seats', () => {
  const random = seededRandom(47);
  for (const game of ['tic', 'four']) {
    const results = [0, 0, 0];
    for (let round = 0; round < 100; round++) {
      let state = createGame(game, 1 + round % 2);
      while (!state.winner && !state.draw) {
        const move = chooseMove(state, state.turn === 1 ? 'medium' : 'easy', random);
        assert.ok(legalMoves(state).includes(move));
        state = playMove(state, move);
      }
      results[state.winner]++;
    }
    assert.ok(results[1] > results[2], 'Medium should outperform Easy in ' + game);
  }
});

test('hard Four in a Row agrees with exhaustive play in close endgames', () => {
  // This reference solver uses only public rules and no bot heuristics.
  const memo = new Map();
  function outcome(state) {
    if (state.winner) return -1;
    if (state.draw) return 0;
    const key = state.board.join('');
    if (memo.has(key)) return memo.get(key);
    let score = -1;
    for (const move of legalMoves(state)) {
      score = Math.max(score, -outcome(playMove(state, move)));
      if (score === 1) break;
    }
    memo.set(key, score);
    return score;
  }
  for (const moves of [DRAW, LAST_WIN]) {
    for (let length = 34; length < 42; length++) {
      const state = replay('four', moves.slice(0, length));
      const best = outcome(state);
      const selected = chooseMove(state, 'hard', () => 0.75);
      assert.ok(legalMoves(state).includes(selected));
      assert.ok(best === -outcome(playMove(state, selected)));
    }
  }

  // There is no immediate win or block in either position. One has a
  // forced win nine plies away and the other has just one drawing move.
  for (const [moves, correct, result] of [
    ['63036131331010245004044123266261', 4, 1],
    ['05461420533343221436003140222164', 6, 0],
  ]) {
    const state = replay('four', moves);
    const optimal = legalMoves(state).filter(move => -outcome(playMove(state, move)) === result);
    assert.deepEqual(optimal, [correct]);
    assert.equal(chooseMove(state, 'hard'), correct);
    const reflected = [...moves].map(move => 6 - Number(move));
    assert.equal(chooseMove(replay('four', reflected, 2), 'hard'), 6 - correct);
  }
});
