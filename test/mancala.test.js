import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseMancala, createMancala, legalMancala, restoreMancala, sowPath, stepMancala,
} from '../lib/mancala.js';

import { stonePiles } from '../lib/mancalaStones.ts';

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function position(board, seat = 1) {
  assert.equal(board.length, 14);
  assert.equal(board.reduce((a, b) => a + b), 48);
  return { ...createMancala(seat), board };
}

// Independent scorer. Rotate the moving side to the bottom, set aside
// the opponent's store, and use a ring of exactly 13 sowing destinations.
function reference(state, pit) {
  const flip = i => state.turn === 1 ? i : (i + 7) % 14;
  const row = state.board.map((_, i) => state.board[flip(i)]);
  let cursor = flip(pit);
  let handful = row[cursor];
  row[cursor] = 0;
  const path = [];
  while (handful--) {
    cursor = (cursor + 1) % 13;
    path.push(flip(cursor));
    row[cursor]++;
  }
  let captured = 0;
  if (cursor < 6 && row[cursor] === 1 && row[12 - cursor] > 0) {
    captured = 1 + row[12 - cursor];
    row[cursor] = 0;
    row[12 - cursor] = 0;
    row[6] += captured;
  }
  const own = row.slice(0, 6).reduce((a, b) => a + b);
  const theirs = row.slice(7, 13).reduce((a, b) => a + b);
  const finished = own === 0 || theirs === 0;
  if (finished) {
    row.fill(0, 0, 6);
    row.fill(0, 7, 13);
    row[6] += own;
    row[13] += theirs;
  }
  const board = row.map((_, i) => row[flip(i)]);
  const extra = !finished && cursor === 6;
  const draw = finished && row[6] === row[13];
  const winner = !finished || draw ? 0 : row[6] > row[13] ? state.turn : 3 - state.turn;
  return {
    path, board, captured, landing: flip(cursor), swept: finished ? own + theirs : 0,
    extra, turn: extra ? state.turn : 3 - state.turn, winner, draw,
  };
}

function checkMove(state, pit) {
  const { path, ...result } = reference(state, pit);
  const next = stepMancala(state, pit);
  assert.deepEqual(sowPath(state, pit), path);
  assert.deepEqual(next, {
    ...result, game: 'mancala', starter: state.starter, last: pit, moves: state.moves.concat(pit),
  });
  assert.ok(next.board.every(n => Number.isInteger(n) && n >= 0));
  assert.equal(next.board.reduce((a, b) => a + b), 48);
  assert.equal(path.at(-1), next.landing);
  return next;
}

function checkFinished(state) {
  assert.ok(state.winner || state.draw);
  assert.equal(state.extra, false);
  assert.equal(state.board[6] + state.board[13], 48);
  assert.deepEqual(legalMancala(state), []);
  for (const level of ['easy', 'medium', 'hard']) assert.equal(chooseMancala(state, level), null);
  for (let i = 0; i < 14; i++) {
    assert.deepEqual(sowPath(state, i), []);
    assert.equal(stepMancala(state, i), null);
  }
}

test('Mancala starts with 48 stones, honors both starting seats and freezes independent snapshots', () => {
  for (const bad of [0, 3, 1.5, '2', false, null]) assert.throws(() => createMancala(bad), RangeError);
  for (const starter of [1, 2]) {
    const state = createMancala(starter);
    const offset = starter === 1 ? 0 : 7;
    assert.deepEqual(state, {
      game: 'mancala', starter, turn: starter, winner: 0, draw: false,
      board: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], moves: [],
      last: -1, landing: -1, captured: 0, extra: false, swept: 0,
    });
    assert.deepEqual(legalMancala(state), [0, 1, 2, 3, 4, 5].map(i => i + offset));
    const next = checkMove(state, offset + 2);
    assert.equal(next.turn, starter);
    assert.equal(next.extra, true);
    assert.equal(next.landing, offset + 6);
    assert.deepEqual(next.board.slice(offset, offset + 7), [4, 4, 0, 5, 5, 5, 1]);
    assert.deepEqual(next.moves, [offset + 2]);
    assert.equal(state.board[offset + 2], 4);
    assert.equal(stepMancala(next, offset + 2), null);
    assert.throws(() => { next.turn = 2; }, TypeError);
    assert.throws(() => { next.board[3] = 10; }, TypeError);
    assert.throws(() => next.moves.pop(), TypeError);
    const wire = JSON.parse(JSON.stringify(next));
    const result = checkMove(wire, offset + 5);
    assert.equal(result.turn, 3 - starter);
    assert.deepEqual(wire, next);
    assert.equal(Object.isFrozen(wire.board), false);
    assert.equal(Object.isFrozen(wire.moves), false);
  }
});

test('invalid actions, empty pits, stores and opposing pits have no path and no move', () => {
  const state = stepMancala(createMancala(), 2);
  for (const invalid of [-1, 2, 6, 7, 12, 13, 14, 1.5, NaN, Infinity, [], {}, '0', true, null, undefined]) {
    assert.equal(stepMancala(state, invalid), null);
    assert.deepEqual(sowPath(state, invalid), []);
  }
  const ended = position([1, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 23]);
  assert.deepEqual(legalMancala(ended), []);
  assert.equal(stepMancala(ended, 0), null);
});

test('repeated laps skip the other store, revisit the source, and capture only on a single last stone', () => {
  const one = position([13, 0, 0, 0, 0, 0, 10, 1, 0, 0, 0, 0, 0, 24]);
  assert.deepEqual(sowPath(one, 0), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0]);
  const captured = checkMove(one, 0);
  assert.equal(captured.landing, 0);
  assert.equal(captured.captured, 2);
  assert.equal(captured.board[6], 13);
  assert.equal(captured.board[13], 24);
  const two = position([0, 0, 0, 0, 0, 1, 10, 26, 0, 0, 0, 0, 0, 11], 2);
  const lap = [8, 9, 10, 11, 12, 13, 0, 1, 2, 3, 4, 5, 7];
  assert.deepEqual(sowPath(two, 7), [...lap, ...lap]);
  const next = checkMove(two, 7);
  assert.equal(next.board[6], 10);
  assert.equal(next.board[13], 13);
  assert.equal(next.board[7], 2);
  assert.equal(next.captured, 0);
});

test('landing in an empty home pit captures the opposite stones and the arriving stone', () => {
  const capture = checkMove(position([1, 0, 2, 0, 0, 0, 17, 4, 0, 0, 0, 5, 0, 19]), 0);
  assert.equal(capture.captured, 6);
  assert.equal(capture.board[6], 23);
  assert.equal(capture.board[1], 0);
  assert.equal(capture.board[11], 0);
  assert.equal(capture.swept, 0);
  const emptyOpposite = checkMove(position([1, 0, 2, 0, 0, 0, 17, 9, 0, 0, 0, 0, 0, 19]), 0);
  assert.equal(emptyOpposite.captured, 0);
  assert.equal(emptyOpposite.board[1], 1);
  const occupied = checkMove(position([1, 1, 2, 0, 0, 0, 16, 4, 0, 0, 0, 5, 0, 19]), 0);
  assert.equal(occupied.captured, 0);
  assert.equal(occupied.board[1], 2);
  const away = checkMove(position([0, 0, 0, 0, 5, 3, 18, 0, 0, 2, 0, 0, 0, 20]), 5);
  assert.equal(away.landing, 8);
  assert.equal(away.board[4], 5);
  assert.equal(away.captured, 0);
});

test('sweep precedes extra turns and works when a capture empties either or both sides', () => {
  const tie = checkMove(position([0, 0, 0, 0, 0, 1, 23, 1, 1, 0, 0, 0, 0, 22]), 5);
  assert.equal(tie.landing, 6);
  assert.equal(tie.swept, 2);
  assert.equal(tie.draw, true);
  assert.equal(tie.winner, 0);
  const won = checkMove(position([1, 0, 2, 0, 0, 0, 18, 0, 0, 0, 0, 5, 0, 22]), 0);
  assert.equal(won.captured, 6);
  assert.equal(won.swept, 2);
  assert.equal(won.winner, 1);
  const lost = checkMove(position([1, 0, 0, 0, 0, 0, 15, 7, 0, 0, 0, 6, 0, 19]), 0);
  assert.equal(lost.captured, 7);
  assert.equal(lost.swept, 7);
  assert.equal(lost.winner, 2);
  const both = checkMove(position([1, 0, 0, 0, 0, 0, 21, 0, 0, 0, 0, 2, 0, 24]), 0);
  assert.equal(both.swept, 0);
  assert.equal(both.draw, true);
  for (const state of [tie, won, lost, both]) checkFinished(state);
});

test('compact and full saves replay legal moves, reject mismatches and drop unknown data', () => {
  for (const starter of [1, 2]) {
    let state = createMancala(starter);
    for (let i = 0; i < 7; i++) state = stepMancala(state, legalMancala(state)[0]);
    const compact = { game: 'mancala', starter, moves: state.moves };
    assert.deepEqual(restoreMancala(compact), state);
    assert.deepEqual(restoreMancala({ ...state, unknown: true }), state);
    for (const invalid of [null, [], 0, {}, { ...compact, game: 'other' }, { ...compact, moves: null },
      { ...compact, starter: '1' }, { ...compact, moves: [13] }, { ...compact, moves: ['0'] },
      { ...state, board: state.board.slice(1) }, { ...state, board: Array(14).fill(0) },
      { ...state, turn: 3 - state.turn }, { ...state, winner: 2 }, { ...state, draw: true },
      { ...state, last: 14 }, { ...state, landing: 14 }, { ...state, extra: !state.extra },
      { ...state, swept: -1 }, { ...state, captured: -1 }]) {
      assert.equal(restoreMancala(invalid), null);
    }
  }
});

test('every possible handful from every pit agrees with the independent scorer', () => {
  for (let seat = 1; seat <= 2; seat++) {
    for (let pit = seat === 1 ? 0 : 7; pit < (seat === 1 ? 6 : 13); pit++) {
      for (let stones = 1; stones < 48; stones++) {
        const board = Array(14).fill(0);
        board[pit] = stones;
        board[12 - pit] = 48 - stones;
        checkMove(position(board, seat), pit);
      }
    }
  }
});

test('independent scoring verifies 500 seeded matches through sweeps, captures and chained turns', () => {
  const random = randomSource(7361);
  const outcomes = new Set();
  let chained = 0;
  for (let round = 0; round < 500; round++) {
    let state = createMancala(1 + round % 2);
    while (!state.winner && !state.draw) {
      const first = state.turn === 1 ? 0 : 7;
      const moves = state.board.slice(first, first + 6).flatMap((n, i) => n ? [i + first] : []);
      assert.deepEqual(legalMancala(state), moves);
      const next = checkMove(state, moves[Math.floor(random() * moves.length)]);
      if (state.extra && next.extra) chained++;
      state = next;
    }
    checkFinished(state);
    outcomes.add(state.winner);
    assert.deepEqual(restoreMancala(JSON.parse(JSON.stringify(state))), state);
    assert.equal(restoreMancala({ ...state, moves: [...state.moves, 1] }), null);
  }
  assert.deepEqual(outcomes, new Set([0, 1, 2]));
  assert.ok(chained > 0);
});

test('bots honor legal choices, forced wins, free openings, and strategic sacrifices', () => {
  const win = position([1, 0, 2, 0, 0, 0, 18, 0, 0, 0, 0, 5, 0, 22]);
  const forced = position([0, 0, 0, 0, 0, 1, 23, 1, 1, 0, 0, 0, 0, 22]);
  for (const level of ['easy', 'medium', 'hard']) {
    assert.equal(chooseMancala(win, level, () => 0.5), 0);
    assert.equal(chooseMancala(forced, level), 5);
  }
  assert.equal(chooseMancala(createMancala()), 2);
  assert.equal(chooseMancala(createMancala(2)), 9);
  assert.equal(chooseMancala(createMancala(), 'easy', () => 0), 0);
  // Seat two can take two stones at pit 7 for a draw. Pit 12 instead
  // earns a free turn that forces a 25–23 win against perfect defense.
  const choice = position([2, 0, 0, 0, 1, 0, 21, 1, 0, 0, 1, 0, 1, 21], 2);
  assert.equal(stepMancala(choice, 7).captured, 2);
  assert.equal(chooseMancala(choice, 'hard'), 12);
  const defense = position([1, 0, 0, 0, 0, 0, 22, 0, 1, 0, 0, 0, 2, 22], 2);
  assert.equal(chooseMancala(defense), 8);
});

test('Hard matches exhaustive optimal scoring in seeded endgames with four to six stones left', () => {
  const random = randomSource(1901);
  const exact = new Map();
  function solve(state) {
    if (state.winner || state.draw) return state.board[6] - state.board[13];
    const key = state.turn + '/' + state.board.join(',');
    if (exact.has(key)) return exact.get(key);
    const first = state.turn === 1 ? 0 : 7;
    const scores = [];
    for (let pit = first; pit < first + 6; pit++) {
      if (state.board[pit]) scores.push(solve(reference(state, pit)));
    }
    const value = state.turn === 1 ? Math.max(...scores) : Math.min(...scores);
    exact.set(key, value);
    return value;
  }
  for (let round = 0; round < 240; round++) {
    const stones = 4 + round % 3;
    const board = Array(14).fill(0);
    board[6] = Math.floor((48 - stones) / 2);
    board[13] = 48 - stones - board[6];
    board[0] = board[7] = 1;
    for (let i = 2; i < stones; i++) board[Math.floor(random() * 6) + (random() > 0.5 ? 7 : 0)]++;
    const state = position(board, 1 + round % 2);
    const move = chooseMancala(state, 'hard');
    assert.equal(solve(reference(state, move)), solve(state), board.join(','));
  }
});

test('a time-limited search still returns a legal move without altering its source', t => {
  const state = stepMancala(createMancala(), 2);
  let time = 0;
  const timer = t.mock.method(performance, 'now', () => (time += 1000));
  assert.ok(legalMancala(state).includes(chooseMancala(state)));
  assert.ok(timer.mock.callCount() >= 2);
  assert.deepEqual(state, stepMancala(createMancala(), 2));
});

test('the animated stones keep their identity through every drop, capture and sweep', () => {
  const random = randomSource(341);
  const ids = Array.from({length:48}, (_,i)=>i);
  for (let round = 0; round < 100; round++) {
    let state = createMancala(round % 2 + 1);
    let previous = stonePiles(state);
    while (!state.winner && !state.draw) {
      const legal = legalMancala(state);
      const pit = legal[Math.floor(random()*legal.length)];
      const path = sowPath(state,pit);
      const next = stepMancala(state,pit);
      const piles = stonePiles(next);
      assert.deepEqual(piles.map(list=>list.length),next.board);
      assert.deepEqual(piles.flat().sort((a,b)=>a-b),ids);
      for (const [i,target] of path.entries()) {
        const claimed = next.captured && (target===next.landing || target===12-next.landing);
        const destination = claimed ? state.turn*7-1 : next.swept ? (target<7?6:13) : target;
        assert.ok(piles[destination].includes(previous[pit][i]));
      }
      previous = piles;
      state = next;
    }
  }
  assert.throws(()=>stonePiles({starter:1,moves:[6]}),RangeError);
});
