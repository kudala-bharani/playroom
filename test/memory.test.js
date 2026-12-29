import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemory, stepMemory, clearMemory, memoryView, restoreMemory, chooseMemory,
} from '../lib/memory.js';

const wire = value => JSON.parse(JSON.stringify(value));
const levels = ['easy', 'medium', 'hard'];
const viewKeys = [
  'game', 'size', 'count', 'starter', 'turn', 'winner', 'draw', 'owners',
  'open', 'points', 'attempts', 'last', 'faces', 'flips',
].sort();

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A known layout for scenarios. Consecutive indices 0/1, 2/3, ... are pairs.
function ordered(count = 2, starter = 1, size = 6) {
  const initial = createMemory(count, starter, size, () => 0);
  const cards = Array.from({ length: 2 * size }, (_, i) => i >> 1);
  const state = restoreMemory({ ...initial, cards });
  assert.ok(state);
  return state;
}

function run(position, ...steps) {
  for (const step of steps) {
    const next = step === 'hide' ? clearMemory(position) : stepMemory(position, step);
    assert.ok(next, 'unexpected rejection of ' + step);
    position = next;
  }
  return position;
}

function checkFrozen(state) {
  assert.ok(Object.isFrozen(state));
  for (const field of Object.values(state)) {
    if (!Array.isArray(field)) continue;
    assert.ok(Object.isFrozen(field));
    assert.throws(() => { field[0] = -1; }, TypeError);
  }
}

function checkView(position) {
  const view = memoryView(position);
  assert.deepEqual(Object.keys(view).sort(), viewKeys);
  assert.equal(view.flips, position.moves.length);
  for (const key of viewKeys) {
    if (key !== 'faces' && key !== 'flips') assert.deepEqual(view[key], position[key]);
  }
  assert.deepEqual(view.faces, position.cards.map((fruit, i) =>
    position.owners[i] || position.open.includes(i) ? fruit : -1));
  return view;
}

test('Memory validates its player count, starting seat, board sizes and random source', () => {
  const defaults = createMemory(1);
  assert.equal(defaults.game, 'memory');
  assert.equal(defaults.size, 8);
  assert.equal(defaults.starter, 1);
  assert.equal(defaults.last, -1);
  assert.equal(defaults.attempts, 0);
  assert.deepEqual(defaults.moves, []);
  assert.deepEqual(defaults.open, []);
  assert.deepEqual(defaults.owners, Array(16).fill(0));
  assert.deepEqual(checkView(defaults).faces, Array(16).fill(-1));
  for (const count of [undefined, 0, 5, NaN, 2.5, '2', null, true]) {
    assert.throws(() => createMemory(count), RangeError);
  }
  for (const starter of [0, 4, 1.5, '2', null, true]) {
    assert.throws(() => createMemory(3, starter), RangeError);
  }
  for (const size of [0, 4, 7, 9, 10, 13, 6.5, '8', null, Infinity]) {
    assert.throws(() => createMemory(2, 1, size), RangeError);
  }
  for (const sample of [-0.1, 1, NaN, Infinity, '0.5']) {
    assert.throws(() => createMemory(1, 1, 6, () => sample), RangeError);
  }
});

test('all configurations deal distinct pairs from the full fruit pool and reproduce a seeded game', () => {
  for (const size of [6, 8, 12]) {
    const seen = new Set();
    const deals = new Set();
    for (const count of [1, 2, 3, 4]) {
      for (let starter = 1; starter <= count; starter++) {
        const seed = size * 101 + count * 11 + starter;
        const game = createMemory(count, starter, size, randomSource(seed));
        assert.deepEqual(game, createMemory(count, starter, size, randomSource(seed)));
        assert.equal(game.turn, starter);
        assert.equal(game.starter, starter);
        assert.equal(game.cards.length, size * 2);
        assert.equal(new Set(game.cards).size, size);
        assert.deepEqual(game.points, Array(count).fill(0));
        deals.add(game.cards.join(' '));
        for (const fruit of game.cards) {
          seen.add(fruit);
          assert.ok(Number.isInteger(fruit) && fruit >= 0 && fruit < 12);
          assert.equal(game.cards.filter(card => card === fruit).length, 2);
        }
      }
    }
    assert.equal(seen.size, 12);
    assert.equal(deals.size, 10);
  }
});

test('secure deals reject every surplus byte in fruit selection and Fisher–Yates shuffling', t => {
  // A size-six game chooses from pools of 12..7, then shuffles 12..2.
  const sizes = [12, 11, 10, 9, 8, 7, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
  const bytes = [];
  for (const size of sizes) {
    const limit = 256 - 256 % size;
    for (let bad = limit; bad < 256; bad++) bytes.push(bad);
    bytes.push(limit - 1);
  }
  let reads = 0;
  t.mock.method(crypto, 'getRandomValues', output => {
    assert.equal(output.byteLength, 1);
    assert.ok(reads < bytes.length);
    return output.fill(bytes[reads++]);
  });
  t.mock.method(Math, 'random', () => { throw new Error('deals must use secure randomness'); });
  const dealt = createMemory(2, 1, 6);
  assert.equal(reads, bytes.length);
  assert.deepEqual(dealt.cards, [11, 11, 10, 10, 9, 9, 8, 8, 7, 7, 6, 6]);
  assert.deepEqual(dealt, createMemory(2, 1, 6, () => 0.99999));
  assert.deepEqual(restoreMemory(wire(dealt)), dealt);
});

test('a pair scores once and retains the turn, a mismatch blocks input until explicitly cleared', () => {
  const start = ordered(3, 3);
  const first = run(start, 0);
  assert.deepEqual(first.open, [0]);
  assert.equal(first.attempts, 0);
  assert.equal(first.last, 0);
  assert.equal(checkView(first).faces[0], 0);
  assert.equal(stepMemory(first, 0), null);
  assert.equal(clearMemory(first), null);

  const matched = run(first, 1);
  assert.deepEqual(matched.open, []);
  assert.deepEqual(matched.points, [0, 0, 1]);
  assert.deepEqual(matched.owners.slice(0, 2), [3, 3]);
  assert.equal(matched.turn, 3);
  assert.equal(matched.attempts, 1);
  assert.equal(clearMemory(matched), null);
  assert.equal(stepMemory(matched, 0), null);
  assert.equal(stepMemory(matched, 1), null);

  const missed = run(matched, 4, 2);
  assert.equal(missed.turn, 3);
  assert.equal(missed.attempts, 2);
  assert.deepEqual(missed.open, [4, 2]);
  assert.deepEqual(checkView(missed).faces.slice(0, 6), [0, 0, 1, -1, 2, -1]);
  for (let i = 0; i < 12; i++) assert.equal(stepMemory(missed, i), null);
  for (const level of levels) assert.equal(chooseMemory(missed, level), null);

  const hidden = run(missed, 'hide');
  assert.equal(hidden.turn, 1);
  assert.equal(hidden.last, 2);
  assert.equal(hidden.attempts, 2);
  assert.deepEqual(hidden.moves, [0, 1, 4, 2]);
  assert.deepEqual(hidden.open, []);
  assert.deepEqual(checkView(hidden).faces.slice(0, 6), [0, 0, -1, -1, -1, -1]);
  assert.equal(clearMemory(hidden), null);
  const next = run(hidden, 2, 3, 4, 5);
  assert.equal(next.turn, 1);
  assert.deepEqual(next.points, [2, 0, 1]);
  assert.deepEqual(next.owners.slice(0, 6), [3, 3, 1, 1, 1, 1]);
});

test('bad indices do nothing, and frozen state and public views never alias mutable input', () => {
  const start = ordered();
  for (const index of [undefined, null, '1', 12, -1, 3.5, true, [], {}, NaN, Infinity]) {
    assert.equal(stepMemory(start, index), null);
  }
  const raw = wire(start);
  const hidden = run(raw, 0, 2, 'hide');
  const before = wire(hidden);
  const shown = memoryView({ ...raw, deckSeed: 'private', otherHands: [1, 2] });
  assert.deepEqual(Object.keys(shown).sort(), viewKeys);
  assert.deepEqual(raw, start);
  for (const state of [start, run(start, 0), run(start, 0, 1), run(start, 0, 2), hidden,
    restoreMemory(wire(hidden)), shown]) checkFrozen(state);
  for (const field of ['cards', 'moves', 'points', 'open', 'owners']) raw[field][0] = 77;
  assert.deepEqual(hidden, before);
  assert.deepEqual(shown, memoryView(start));
});

test('solo play distinguishes pending and cleared misses and ends with the sole player winning', () => {
  const missed = run(ordered(1), 0, 3);
  const hidden = run(missed, 'hide');
  assert.deepEqual(hidden.moves, missed.moves);
  assert.equal(hidden.turn, missed.turn);
  assert.deepEqual(restoreMemory(wire(missed)), missed);
  assert.deepEqual(restoreMemory(wire(hidden)), hidden);
  const finished = run(hidden, ...hidden.cards.keys());
  assert.equal(finished.winner, 1);
  assert.equal(finished.draw, false);
  assert.equal(finished.attempts, 7);
  assert.deepEqual(finished.points, [6]);
  assert.deepEqual(checkView(finished).faces, finished.cards);
  assert.deepEqual(restoreMemory(wire(finished)), finished);
  for (const level of levels) assert.equal(chooseMemory(finished, level), null);
  assert.equal(stepMemory(finished, 2), null);
  assert.equal(clearMemory(finished), null);
});

test('only a tie for the top score is a draw and the final scorer need not be the winner', () => {
  // Each entry is the number of pairs captured before a deliberate miss.
  for (const [counts, winner, draw] of [
    [[4, 2], 1, false], [[3, 3], 0, true], [[2, 2, 2], 0, true],
    [[1, 1, 1, 3], 4, false], [[1, 1, 2, 2], 0, true],
  ]) {
    let state = ordered(counts.length);
    let index = 0;
    for (const [seat, pairs] of counts.entries()) {
      if (seat) state = run(state, index, index + 2, 'hide');
      assert.equal(state.turn, seat + 1);
      for (let i = 0; i < pairs; i++) {
        assert.equal(state.winner, 0);
        assert.equal(state.draw, false);
        state = run(state, index++, index++);
      }
    }
    assert.deepEqual(state.points, counts);
    assert.equal(state.winner, winner);
    assert.equal(state.draw, draw);
    assert.equal(chooseMemory(state), null);
    assert.equal(stepMemory(state, 1), null);
    assert.deepEqual(restoreMemory(wire(state)), state);
  }
});

test('restoration rejects invalid deals, illegal moves and tampered derived fields', () => {
  const state = run(ordered(2), 0, 1, 2, 4, 'hide', 5, 4, 3);
  assert.deepEqual(restoreMemory({ ...wire(state), unknown: 'ignored' }), state);
  for (const input of [null, false, 'bad', 42, [], {}, memoryView(state)]) {
    assert.equal(restoreMemory(input), null);
  }
  for (const patch of [
    { game: 'other' }, { size: 8 }, { count: 3 }, { starter: 2 }, { turn: 1 }, { last: 2 },
    { cards: null }, { cards: Array(12).fill(4) }, { cards: new Array(12) },
    { cards: state.cards.slice(1) }, { cards: [11, ...state.cards.slice(1)] },
    { cards: [-1, ...state.cards.slice(1)] }, { cards: [12, ...state.cards.slice(1)] },
    { cards: ['0', ...state.cards.slice(1)] }, { cards: [0.5, ...state.cards.slice(1)] },
    { moves: null }, { moves: [0, 0], attempts: 1 }, { moves: [0, 1, 0], attempts: 1 },
    { moves: [12], attempts: 0 }, { moves: [true], attempts: 0 },
    { attempts: 4 }, { points: [1, 0] }, { owners: Array(12).fill(0) },
    { owners: new Array(12) }, { winner: 2 }, { draw: true }, { open: [] },
    { open: [2] }, { open: [3, 4] }, { open: null },
  ]) assert.equal(restoreMemory({ ...state, ...patch }), null);
  const pending = run(ordered(2), 0, 2);
  assert.equal(restoreMemory({ ...pending, open: [2, 0] }), null);
  assert.equal(restoreMemory({ ...pending, open: [] }), null);
  assert.equal(restoreMemory({ ...pending, open: [0, 2, 3] }), null);
  const final = run(ordered(1), ...Array(12).keys());
  assert.equal(restoreMemory({ ...final, last: 0, moves: [...final.moves, 0] }), null);
});

test('a long legal history replays without reshuffling or recursive calls', () => {
  const start = ordered(2);
  const moves = Array.from({ length: 30_000 }, (_, i) => i % 2 === 0 ? 1 : 3);
  const saved = { ...start, moves, attempts: 15_000, last: 3 };
  assert.deepEqual(restoreMemory(saved), saved);
});

test('bots and public views never read an unseen face, even when the hidden deal is permuted', () => {
  let state = ordered(4, 1, 12);
  const random = randomSource(3791);
  for (let step = 0; step < 100; step++) {
    const seen = new Set(state.moves);
    const unknown = state.cards.flatMap((_, i) => seen.has(i) ? [] : [i]);
    const permuted = wire(state);
    unknown.forEach((index, i) => {
      permuted.cards[index] = state.cards[unknown[unknown.length - i - 1]];
    });
    assert.deepEqual(restoreMemory(permuted), permuted);
    const guarded = {
      ...state,
      cards: new Proxy(state.cards, {
        get(target, name, receiver) {
          if (typeof name === 'string' && /^\d+$/.test(name)) {
            assert.ok(seen.has(Number(name)), 'read of hidden tile ' + name);
          }
          return Reflect.get(target, name, receiver);
        },
      }),
    };
    assert.deepEqual(memoryView(guarded), memoryView(permuted));
    for (const level of levels) {
      for (const sample of [0, 0.45, 0.77, 0.99999]) {
        assert.equal(chooseMemory(guarded, level, () => sample),
          chooseMemory(permuted, level, () => sample));
      }
    }
    if (state.winner || state.draw) break;
    state = state.open.length === 2 ? clearMemory(state) : stepMemory(state, chooseMemory(state, 'hard', random));
  }
  assert.ok(state.winner || state.draw);
});

test('Hard recalls old pairs exposed by other players and never guesses over a known match', () => {
  let state = run(ordered(4, 1, 12), 0, 2, 'hide', 1, 4, 'hide');
  for (let i = 0; i < 5; i++) state = run(state, 6, 8, 'hide');
  const first = chooseMemory(state);
  assert.ok(first === 0 || first === 1);
  assert.equal(chooseMemory(state, 'medium', () => 0.999), 23);
  assert.equal(chooseMemory(state, 'easy', () => 0.999), 23);
  const opened = run(state, first);
  assert.equal(chooseMemory(opened, 'hard', () => 0.999), 1 - first);
  const claimed = run(opened, 1 - first);
  assert.equal(claimed.points[state.turn - 1], 1);
  assert.ok(!state.moves.includes(chooseMemory(claimed, 'hard', () => 0)));
  assert.equal(chooseMemory(run(claimed, 3)), 2);
});

test('all levels finish under seeded and constant choices without repeating a failed pair', () => {
  const totals = { easy: 0, medium: 0, hard: 0 };
  for (const level of levels) {
    for (const count of [1, 2, 3, 4]) {
      for (const size of [6, 8, 12]) {
        for (let seed = 0; seed < 8; seed++) {
          const pick = seed === 0 ? () => 0 : seed === 1 ? () => 0.999 : randomSource(seed * 73);
          let state = createMemory(count, 1 + seed % count, size, randomSource(31 * seed + count));
          const misses = new Set();
          while (!state.winner && !state.draw) {
            const before = wire(state);
            const index = chooseMemory(before, level, pick);
            assert.deepEqual(before, state);
            if (state.open.length === 2) {
              assert.equal(index, null);
              const key = state.open.slice().sort().join('-');
              assert.ok(!misses.has(key));
              misses.add(key);
              state = clearMemory(state);
            } else {
              assert.equal(state.owners[index], 0);
              assert.ok(!state.open.includes(index));
              state = stepMemory(state, index);
            }
            assert.ok(state.attempts <= size * (2 * size - 1));
            assert.equal(state.attempts, Math.floor(state.moves.length / 2));
            assert.equal(state.points.reduce((a, b) => a + b, 0) * 2, state.owners.filter(Boolean).length);
          }
          assert.equal(state.points.reduce((a, b) => a + b, 0), size);
          assert.deepEqual(restoreMemory(wire(state)), state);
          if (level === 'hard') assert.ok(state.attempts <= size * 2);
          totals[level] += state.attempts;
        }
      }
    }
  }
  assert.ok(totals.hard < totals.medium && totals.medium < totals.easy);
});
