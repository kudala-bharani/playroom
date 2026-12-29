import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoxes, stepBoxes, restoreBoxes, chooseBoxes } from '../lib/boxes.js';

function generator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function shuffle(array, random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

const wire = position => JSON.parse(JSON.stringify(position));
const empty = position => position.edges.flatMap((seat, i) => seat ? [] : [i]);

function replay(moves, count = 2, starter = 1, size = 3) {
  let position = createBoxes(count, starter, size);
  for (const edge of moves) {
    position = stepBoxes(position, edge);
    assert.ok(position, 'edge ' + edge + ' should be legal');
  }
  return position;
}

// Independent scorer: look up edges by their grid endpoints, scan the whole
// board after every move and award every newly surrounded cell to the mover.
function geometry(size) {
  const faces = [];
  const h = (x, y) => y * size + x;
  const v = (x, y) => size * (size + 1) + y * (size + 1) + x;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      faces.push([h(x, y), v(x + 1, y), h(x, y + 1), v(x, y)]);
    }
  }
  return faces;
}

test('Boxes constructors, edge validation, frozen arrays and wire compatibility', () => {
  const initial = createBoxes(3);
  assert.deepEqual(initial, {
    game: 'boxes', count: 3, size: 4, starter: 1, turn: 1, winner: 0, draw: false,
    points: [0, 0, 0], edges: Array(40).fill(0), cells: Array(16).fill(0), moves: [], last: -1,
  });
  for (const count of [0, 1, 5, 2.2, '2', null, NaN, Infinity]) {
    assert.throws(() => createBoxes(count), RangeError);
  }
  for (const starter of [0, -1, 4, 1.2, null, true, '2', Infinity]) {
    assert.throws(() => createBoxes(3, starter), RangeError);
  }
  for (const size of [0, 2, 6, 4.5, '3', null, NaN, Infinity]) {
    assert.throws(() => createBoxes(2, 1, size), RangeError);
  }
  for (const edge of [-1, 40, 0.5, NaN, Infinity, '1', null, undefined, true, {}, []]) {
    assert.equal(stepBoxes(initial, edge), null);
  }
  const saved = wire(initial);
  const next = stepBoxes(saved, 39);
  assert.deepEqual(saved, initial);
  assert.deepEqual(next, stepBoxes(initial, 39));
  assert.equal(next.edges[39], 1);
  assert.equal(next.turn, 2);
  assert.equal(stepBoxes(next, 39), null);
  for (const state of [initial, next, restoreBoxes(wire(next))]) {
    assert.ok(Object.isFrozen(state));
    for (const field of ['edges', 'cells', 'points', 'moves']) {
      assert.ok(Object.isFrozen(state[field]));
      assert.throws(() => { state[field][0] = 9; }, TypeError);
    }
  }
  saved.edges[0] = 3;
  assert.equal(next.edges[0], 0);
});

test('closing either orientation of a shared edge scores both boxes and retains the turn', () => {
  for (const [setup, edge, secondCell] of [
    [[0, 3, 12, 1, 4, 14], 13, 1],
    [[0, 12, 13, 6, 16, 17], 3, 3],
  ]) {
    const before = replay(setup, 4, 2);
    assert.deepEqual(before.points, [0, 0, 0, 0]);
    assert.equal(before.turn, 4);
    const after = stepBoxes(before, edge);
    assert.deepEqual(after.points, [0, 0, 0, 2]);
    assert.equal(after.cells[0], 4);
    assert.equal(after.cells[secondCell], 4);
    assert.equal(after.turn, 4);
    assert.equal(stepBoxes(after, 2).turn, 1);
    assert.equal(stepBoxes(after, edge), null);
  }
});

test('a chain can score repeatedly without passing, even across the final move', () => {
  const before = replay([0, 1, 2, 3, 4, 5, 12]);
  let current = before;
  for (const edge of [13, 14, 15]) {
    current = stepBoxes(current, edge);
    assert.equal(current.turn, before.turn);
    assert.equal(current.points[before.turn - 1], edge - 12);
  }
  assert.equal(current.winner, 0);
  assert.equal(current.draw, false);
  assert.equal(stepBoxes(current, 6).turn, 3 - before.turn);

  let finish = withOpenEdges(3, [13, 14, 15]);
  const scorer = finish.turn;
  for (const edge of [13, 14, 15]) {
    finish = stepBoxes(finish, edge);
    assert.equal(finish.turn, scorer);
  }
  assert.ok(finish.winner);
});

test('all sizes, seat counts and starters match an independent full-board scorer', () => {
  const random = generator(4443);
  let tiedLeaders = false;
  let lowerTie = false;
  let lastPlayerLost = false;
  let doubleFinish = false;
  for (const size of [3, 4, 5]) {
    const faces = geometry(size);
    for (const count of [2, 3, 4]) {
      for (let starter = 1; starter <= count; starter++) {
        for (let sample = 0; sample < 12; sample++) {
          let state = createBoxes(count, starter, size);
          const order = shuffle(empty(state), random);
          const owners = Array(order.length).fill(0);
          const cells = Array(size * size).fill(0);
          const scores = Array(count).fill(0);
          let actor = starter;
          let captured = 0;
          for (const [index, edge] of order.entries()) {
            owners[edge] = actor;
            captured = 0;
            faces.forEach((face, cell) => {
              if (!cells[cell] && face.every(i => owners[i])) {
                cells[cell] = actor;
                captured++;
              }
            });
            scores[actor - 1] += captured;
            if (!captured) actor = actor % count + 1;
            state = stepBoxes(state, edge);
            assert.equal(state.turn, actor);
            assert.equal(state.last, edge);
            assert.deepEqual(state.edges, owners);
            assert.deepEqual(state.cells, cells);
            assert.deepEqual(state.points, scores);
            assert.deepEqual(state.moves, order.slice(0, index + 1));
            if (index < order.length - 1) {
              assert.equal(state.winner, 0);
              assert.equal(state.draw, false);
            }
          }
          const leaders = scores.flatMap((score, i) => score === Math.max(...scores) ? [i + 1] : []);
          assert.equal(state.winner, leaders.length === 1 ? leaders[0] : 0);
          assert.equal(state.draw, leaders.length > 1);
          assert.equal(scores.reduce((a, b) => a + b), size * size);
          assert.equal(stepBoxes(state, order[0]), null);
          assert.deepEqual(restoreBoxes(wire(state)), state);
          for (const level of ['easy', 'medium', 'hard']) assert.equal(chooseBoxes(state, level), null);
          tiedLeaders ||= leaders.length > 1 && leaders.length < count;
          lowerTie ||= leaders.length === 1 && new Set(scores).size < count;
          lastPlayerLost ||= !leaders.includes(actor);
          doubleFinish ||= captured === 2;
        }
      }
    }
  }
  assert.ok(tiedLeaders && lowerTie && lastPlayerLost && doubleFinish);
});

test('restoration verifies the history, ownership, points, turn and completion flags', () => {
  const state = replay([0, 3, 12, 13, 1, 4, 14, 6, 17], 3, 2);
  assert.deepEqual(restoreBoxes({ ...wire(state), unrelated: 'ignore' }), state);
  for (let i = 0; i <= state.moves.length; i++) {
    const prefix = replay(state.moves.slice(0, i), 3, 2);
    assert.deepEqual(restoreBoxes(wire(prefix)), prefix);
  }
  for (const value of [null, 'bad', false, 0, [], {}, { game: 'boxes' }]) assert.equal(restoreBoxes(value), null);
  for (const patch of [
    { game: 'other' }, { count: 2 }, { size: 4 }, { starter: 1 }, { turn: 9 },
    { winner: 2 }, { draw: true }, { last: 0 }, { points: [9, 0, 0] }, { points: null },
    { moves: '123' }, { moves: [0, 0] }, { moves: [-1] }, { moves: [24] }, { moves: [1.5] },
    { moves: state.moves.slice(1) }, { moves: Array(25).fill(0) }, { moves: new Array(4) },
    { edges: Array(24).fill(1) }, { cells: Array(9).fill(2) }, { cells: new Array(9) },
  ]) {
    assert.equal(restoreBoxes({ ...state, ...patch }), null);
  }
});

function withOpenEdges(size, edges, count = 2) {
  const initial = createBoxes(count, 1, size);
  const played = empty(initial).filter(edge => !edges.includes(edge));
  return replay(played, count, 1, size);
}

test('the bots distinguish open play, a third-side giveaway and a free double', () => {
  const risk = replay([0, 3]);
  const double = replay([0, 3, 12, 1, 4, 14]);
  for (const level of ['medium', 'hard']) {
    for (const sample of [0, 0.25, 0.5, 0.75, 0.99999]) {
      const choice = chooseBoxes(risk, level, () => sample);
      assert.ok(empty(risk).includes(choice));
      assert.ok(![12, 13].includes(choice));
      assert.equal(chooseBoxes(double, level, () => sample), 13);
    }
  }
  assert.equal(chooseBoxes(double, 'easy', () => 0), empty(double)[0]);
  assert.equal(chooseBoxes(double, 'easy', () => 0.99), 13);
  assert.equal(chooseBoxes(double), 13);
});

test('hard keeps chain control by leaving two boxes or four in an opened loop', () => {
  // A two-box tail above an unopened run of three. Taking both immediately
  // leaves the opponent three. Playing the outside edge gives two to win three.
  const two = withOpenEdges(3, [14, 15, 16, 17, 18, 19]);
  assert.equal(chooseBoxes(two, 'medium', () => 0), 14);
  assert.equal(chooseBoxes(two, 'hard'), 15);
  const sacrifice = stepBoxes(two, 15);
  assert.equal(sacrifice.turn, 3 - two.turn);
  const collected = stepBoxes(sacrifice, 14);
  assert.equal(collected.turn, sacrifice.turn);
  assert.equal(collected.points[sacrifice.turn - 1], two.points[sacrifice.turn - 1] + 2);

  // A four-box path with both ends open and another run of eight below it.
  const four = withOpenEdges(4, [21, 22, 23, 30, 31, 32, 33, 15, 35, 36, 37, 38]);
  assert.equal(chooseBoxes(four, 'hard'), 22);

  // A longer snake crosses the bottom four rows of a 5×5 board. These two
  // positions exceed the full search threshold and exercise chain pruning.
  const snake = [36, 37, 38, 39, 40, 14, 43, 44, 45, 46, 15, 49, 50, 51, 52, 24, 54, 55, 56, 57, 58];
  assert.equal(chooseBoxes(withOpenEdges(5, [34, 35, ...snake])), 35);
  assert.equal(chooseBoxes(withOpenEdges(5, [31, 32, 33, ...snake])), 32);
  // With nothing else to open, take every box instead of handing any back.
  assert.equal(chooseBoxes(withOpenEdges(3, [14, 15])), 14);
  assert.ok([21, 23].includes(chooseBoxes(withOpenEdges(4, [21, 22, 23]))));
});

// Independent two-player solver. Every choice is explored without bitsets or
// pruning. The objective is final score difference from the active seat.
function optimalEdges(position) {
  const faces = geometry(position.size);
  const memo = new Map();
  function evaluate(open) {
    if (!open.length) return { score: 0, best: [] };
    const key = open.join(',');
    if (memo.has(key)) return memo.get(key);
    const result = { score: -Infinity, best: [] };
    for (const edge of open) {
      const rest = open.filter(other => other !== edge);
      const gain = faces.filter(face => face.includes(edge) &&
        !face.some(side => rest.includes(side))).length;
      const next = evaluate(rest).score;
      const score = gain ? gain + next : -next;
      if (score > result.score) { result.score = score; result.best = []; }
      if (score === result.score) result.best.push(edge);
    }
    memo.set(key, result);
    return result;
  }
  return evaluate(empty(position)).best;
}

test('hard agrees with exhaustive two-player endgames on each board size', () => {
  const random = generator(88139);
  for (const size of [3, 4, 5]) {
    for (let remaining = 2; remaining <= 11; remaining++) {
      const order = shuffle(empty(createBoxes(2, 1, size)), random);
      const state = replay(order.slice(0, -remaining), 2, remaining % 2 + 1, size);
      const best = optimalEdges(state);
      for (const sample of [0, 0.51, 0.9999]) {
        const choice = chooseBoxes(state, 'hard', () => sample);
        assert.ok(best.includes(choice), 'expected ' + best + ' for ' + remaining + ' edges, got ' + choice);
      }
    }
  }
  // The largest exact search also needs to consider non-scoring alternatives.
  const state = withOpenEdges(3, [0, 4, 5, 7, 9, 10, 11, 12, 14, 15, 16, 20, 22, 23]);
  assert.ok(optimalEdges(state).includes(chooseBoxes(state, 'hard', random)));
});

test('mixed bots on every board produce legal, repeatable full games and do not mutate wire positions', () => {
  for (const size of [3, 4, 5]) {
    for (const count of [2, 3, 4]) {
      const seed = count * 11 + size;
      const a = generator(seed);
      const b = generator(seed);
      let state = createBoxes(count, count, size);
      while (!state.winner && !state.draw) {
        const level = ['easy', 'medium', 'hard'][state.moves.length % 3];
        const copy = wire(state);
        const move = chooseBoxes(copy, level, a);
        assert.deepEqual(copy, state);
        assert.equal(move, chooseBoxes(state, level, b));
        assert.ok(empty(state).includes(move));
        state = stepBoxes(state, move);
      }
      assert.equal(state.moves.length, 2 * size * (size + 1));
      assert.deepEqual(restoreBoxes(wire(state)), state);
    }
  }
});

test('hard finishes ahead of a safe greedy opponent across seeded, alternating starts', () => {
  const random = generator(6691);
  for (const size of [3, 4, 5]) {
    let total = 0;
    for (let run = 0; run < 8; run++) {
      let state = createBoxes(2, run % 2 + 1, size);
      while (!state.winner && !state.draw) {
        const level = state.turn === 1 ? 'hard' : 'medium';
        state = stepBoxes(state, chooseBoxes(state, level, random));
      }
      total += state.points[0] - state.points[1];
    }
    assert.ok(total > 0);
  }
});
