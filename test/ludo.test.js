import test from 'node:test';
import assert from 'node:assert/strict';
import {
  choosePawn, colorsFor, createLudo, legalPawns, moveLudo, rollDie, rollLudo, trackIndex,
} from '../lib/ludo.js';

const COLORS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function fixture(pawns, seat = 1) {
  return { ...createLudo(pawns.length, seat), pawns };
}

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test('Ludo seats use opposite colors for two players and have 51 distinct shared squares', () => {
  for (const count of [2, 3, 4]) {
    assert.deepEqual(colorsFor(count), COLORS[count]);
    colorsFor(count).reverse();
    assert.deepEqual(colorsFor(count), COLORS[count]);
    for (let seat = 1; seat <= count; seat++) {
      const start = 13 * COLORS[count][seat - 1];
      const path = Array.from({ length: 51 }, (_, steps) => trackIndex(seat, count, steps));
      assert.equal(path[0], start);
      assert.equal(path[50], (start + 50) % 52);
      assert.equal(new Set(path).size, 51);
      assert.ok(!path.includes((start + 51) % 52));
      for (const steps of [-1, 51, 52, 53, 54, 55, 56, 57, 1.5, NaN]) {
        assert.equal(trackIndex(seat, count, steps), -1);
      }
    }
    assert.equal(trackIndex(0, count, 0), -1);
    assert.equal(trackIndex(count + 1, count, 0), -1);
  }
});

test('Ludo validates player counts, seats, die faces, pawn IDs and action order', () => {
  for (const count of [1, 5, 3.5, '3', NaN, null]) {
    assert.throws(() => createLudo(count), RangeError);
    assert.throws(() => colorsFor(count), RangeError);
  }
  for (const seat of [0, 4, 2.5, '2', NaN]) {
    assert.throws(() => createLudo(3, seat), RangeError);
  }
  const start = createLudo(3, 2);
  assert.deepEqual(start, {
    game: 'ludo', count: 3, starter: 2, turn: 2, winner: 0, die: 0, sixes: 0, rolls: 0,
    pawns: [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]], last: null,
  });
  for (const face of [-1, 0, 2.5, 7, NaN, Infinity, '6', true, [], null, undefined]) {
    assert.equal(rollLudo(start, face), null);
  }
  assert.deepEqual(legalPawns(start), []);
  assert.equal(choosePawn(start), null);
  assert.equal(moveLudo(start, 0), null);
  const pending = rollLudo(fixture([[8, 9, 55, -1], [-1, -1, -1, -1]]), 2);
  assert.deepEqual(legalPawns(pending), [0, 1]);
  assert.equal(rollLudo(pending, 1), null);
  for (const pawn of [-1, 0.5, 2, 3, 4, NaN, '0', false, [], null, undefined]) {
    assert.equal(moveLudo(pending, pawn), null);
  }
});

test('the die discards all four surplus bytes and maps exactly 42 bytes to each face', t => {
  let sample = 252;
  const rng = t.mock.method(crypto, 'getRandomValues', bytes => {
    assert.ok(sample < 508);
    bytes[0] = sample++;
    return bytes;
  });
  const counts = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 252; i++) counts[rollDie() - 1]++;
  assert.deepEqual(counts, [42, 42, 42, 42, 42, 42]);
  assert.equal(rng.mock.callCount(), 256);
});

test('six launches automatically, a second offers a choice and a third forfeits only that roll', () => {
  const passed = rollLudo(createLudo(2), 1);
  assert.equal(passed.turn, 2);
  assert.deepEqual(passed.last, {
    seat: 1, pawn: -1, from: -1, to: -1, die: 1, captured: [], reason: 'pass',
  });
  const launched = rollLudo(passed, 6);
  assert.deepEqual(launched.pawns[1], [0, -1, -1, -1]);
  assert.equal(launched.turn, 2);
  assert.equal(launched.sixes, 1);
  assert.equal(launched.die, 0);
  assert.deepEqual(launched.last, {
    seat: 2, pawn: 0, from: -1, to: 0, die: 6, captured: [], reason: 'move',
  });
  const pending = rollLudo(launched, 6);
  assert.equal(pending.die, 6);
  assert.equal(pending.sixes, 2);
  assert.equal(pending.last.reason, 'choose');
  assert.equal(pending.last.pawn, -1);
  assert.deepEqual(legalPawns(pending), [0, 1, 2, 3]);
  const stacked = moveLudo(pending, 3);
  assert.deepEqual(stacked.pawns[1], [0, -1, -1, 0]);
  assert.equal(stacked.rolls, 3);
  assert.equal(stacked.turn, 2);
  const triple = rollLudo(stacked, 6);
  assert.equal(triple.rolls, 4);
  assert.equal(triple.turn, 1);
  assert.equal(triple.sixes, 0);
  assert.equal(triple.die, 0);
  assert.equal(triple.last.reason, 'triple');
  assert.equal(triple.last.seat, 2);
  assert.deepEqual(triple.pawns, stacked.pawns);
});

test('a common origin auto-moves the lowest legal ID, while own pawns can form stacks', () => {
  const stacked = fixture([[56, 20, 20, 55], [-1, -1, -1, -1]]);
  const next = rollLudo(stacked, 2);
  assert.equal(next.last.pawn, 1);
  assert.deepEqual(next.pawns[0], [56, 22, 20, 55]);
  const pending = rollLudo(fixture([[5, 7, 7, 56], [-1, -1, -1, -1]]), 2);
  const together = moveLudo(pending, 0);
  assert.deepEqual(together.pawns[0], [7, 7, 7, 56]);
  assert.deepEqual(together.last.captured, []);
  assert.equal(together.turn, 2);
});

test('all eight safe squares allow opponents to coexist and all other track landings capture', () => {
  for (let target = 0; target < 52; target++) {
    const active = target === 0 || target === 51 ? 2 : 1;
    const attacker = (52 + target - 13 * (active - 1)) % 52;
    const victim = (52 + target - 26) % 52 === 51 ? 4 : 3;
    const defender = (52 + target - 13 * (victim - 1)) % 52;
    const start = Array.from({ length: 4 }, () => [-1, -1, -1, -1]);
    start[active - 1][0] = attacker - 1;
    start[victim - 1][0] = defender;
    const next = rollLudo(fixture(start, active), 1);
    assert.equal(next.pawns[active - 1][0], attacker);
    assert.equal(next.pawns[victim - 1][0], SAFE.has(target) ? defender : -1);
    assert.deepEqual(next.last.captured, SAFE.has(target) ? [] : [victim]);
    assert.equal(next.turn, SAFE.has(target) ? active + 1 : active);
  }
});

test('wrapped landing captures every rival in a stack, ignoring pawns passed on the way', () => {
  const state = fixture([
    [4, 4, 2, 3], [43, -1, 51, 56], [30, -1, -1, -1], [12, 56, 56, -1],
  ], 4);
  const next = rollLudo(state, 5);
  assert.deepEqual(next.pawns, [
    [-1, -1, 2, 3], [-1, -1, 51, 56], [-1, -1, -1, -1], [17, 56, 56, -1],
  ]);
  assert.deepEqual(next.last.captured, [1, 1, 2, 3]);
  assert.equal(next.turn, 4);
  assert.equal(rollLudo(next, 1).turn, 1);
});

test('captures and home entries grant a single bonus, with six streaks reset by other faces', () => {
  const start = fixture([[1, 56, 56, 56], [33, 54, -1, -1]]);
  const captured = rollLudo(start, 6);
  assert.equal(captured.sixes, 1);
  assert.equal(captured.turn, 1);
  assert.deepEqual(captured.last.captured, [2]);
  assert.equal(rollLudo(captured, 2).turn, 2);
  const ready = { ...fixture([[54, 55, 56, 56], [51, -1, 56, 56]]), sixes: 2 };
  const finished = rollLudo(ready, 2);
  assert.equal(finished.winner, 0);
  assert.equal(finished.turn, 1);
  assert.equal(finished.sixes, 0);
  assert.deepEqual(finished.pawns[0], [56, 55, 56, 56]);
  const tooFar = rollLudo(finished, 6);
  assert.equal(tooFar.last.reason, 'pass');
  assert.equal(tooFar.turn, 2);
  assert.deepEqual(tooFar.pawns, finished.pawns);
  const won = rollLudo(finished, 1);
  assert.equal(won.winner, 1);
  assert.equal(won.turn, 1);
  assert.deepEqual(won.pawns[0], [56, 56, 56, 56]);
  assert.deepEqual(legalPawns(won), []);
  assert.equal(rollLudo(won, 1), null);
  assert.equal(moveLudo(won, 0), null);
  assert.equal(choosePawn(won), null);
});

test('each home lane is private and needs an exact finish', () => {
  for (let die = 1; die <= 6; die++) {
    const state = fixture([[50, 56, 56, 56], [25, 51, 56, -1]]);
    const next = rollLudo(state, die);
    assert.equal(next.pawns[0][0], 50 + die);
    assert.deepEqual(next.pawns[1], state.pawns[1]);
    assert.deepEqual(next.last.captured, []);
    assert.equal(next.winner, die === 6 ? 1 : 0);
  }
});

test('moves and rolls preserve wire positions and deeply freeze their own snapshots', () => {
  const state = JSON.parse(JSON.stringify(createLudo(4)));
  const first = rollLudo(state, 6);
  const choice = rollLudo(first, 6);
  const wire = JSON.parse(JSON.stringify(choice));
  const next = moveLudo(wire, 0);
  assert.deepEqual(state, createLudo(4));
  assert.deepEqual(choice, wire);
  assert.deepEqual(next, moveLudo(choice, 0));
  assert.equal(Object.isFrozen(state.pawns[0]), false);
  assert.equal(Object.isFrozen(wire.pawns[1]), false);
  for (const result of [first, choice, next]) {
    assert.throws(() => { result.pawns[0][0] = 5; }, TypeError);
    assert.throws(() => { result.pawns.pop(); }, TypeError);
    assert.throws(() => { result.turn = 3; }, TypeError);
    assert.throws(() => { result.last.pawn = 4; }, TypeError);
    assert.throws(() => { result.last.captured.push(1); }, TypeError);
  }
});

test('Ludo bot prioritizes finishes, captures, escaping danger, launches and home lanes', () => {
  const examples = [
    [[[54, 5, 7, 56], [33, 56, -1, -1]], 2, 0],
    [[[46, 1, -1, 4], [33, -1, -1, -1]], 6, 1],
    [[[15, 32, 56, 56], [4, -1, -1, -1]], 5, 1],
    [[[12, -1, -1, 56], [56, -1, -1, -1]], 6, 1],
    [[[47, 22, -1, 56], [56, -1, -1, -1]], 4, 0],
  ];
  for (const [rows, die, best] of examples) {
    const pending = rollLudo(fixture(rows), die);
    assert.equal(pending.last.reason, 'choose');
    assert.equal(choosePawn(pending, () => 0.5), best);
  }
});

test('complete seeded games respect turn order, auto-moves, captures, and exact wins in every seat', () => {
  const random = seededRandom(1217);
  for (const count of [2, 3, 4]) {
    for (let starter = 1; starter <= count; starter++) {
      for (let game = 0; game < 12; game++) {
        let state = createLudo(count, starter);
        while (!state.winner) {
          assert.ok(state.rolls < 3000);
          const die = Math.floor(random() * 6) + 1;
          const seat = state.turn;
          const row = state.pawns[seat - 1];
          const legal = row.flatMap((s, i) => (s < 0 ? die === 6 : 56 - s >= die) ? [i] : []);
          const triple = die === 6 && state.sixes === 2;
          const passed = triple || !legal.length;
          const choice = !passed && new Set(legal.map(i => row[i])).size > 1;
          let next = rollLudo(state, die);
          assert.equal(next.die, choice ? die : 0);
          if (choice) {
            assert.deepEqual(legalPawns(next), legal);
            const pawn = game % 2 ? choosePawn(next, random) : legal[Math.floor(random() * legal.length)];
            assert.ok(legal.includes(pawn));
            next = moveLudo(next, pawn);
            assert.equal(next.last.pawn, pawn);
          } else if (!passed) {
            assert.equal(next.last.pawn, legal[0]);
          }
          assert.equal(next.rolls, state.rolls + 1);
          assert.equal(next.last.seat, seat);
          assert.equal(next.last.die, die);
          assert.equal(next.last.reason, triple ? 'triple' : passed ? 'pass' : 'move');
          const expected = state.pawns.map(row => row.slice());
          const captured = [];
          if (!passed) {
            const id = next.last.pawn;
            const to = row[id] === -1 ? 0 : row[id] + die;
            assert.equal(next.last.from, row[id]);
            assert.equal(next.last.to, to);
            expected[seat - 1][id] = to;
            const path = COLORS[count].map(c => 13 * c);
            const square = (to + path[seat - 1]) % 52;
            if (to < 51 && !SAFE.has(square)) {
              for (let i = 0; i < count; i++) {
                if (i === seat - 1) continue;
                const distance = (square - path[i] + 52) % 52;
                if (distance >= 51) continue;
                for (let k = 0; k < 4; k++) {
                  if (expected[i][k] !== distance) continue;
                  expected[i][k] = -1;
                  captured.push(i + 1);
                }
              }
            }
          }
          const bonus = !passed && (die === 6 || captured.length || next.last.to === 56);
          assert.equal(next.turn, bonus ? seat : seat % count + 1);
          assert.deepEqual(next.pawns, expected);
          assert.deepEqual(next.last.captured, captured);
          assert.equal(next.winner, expected[seat - 1].every(s => s === 56) ? seat : 0);
          assert.equal(next.sixes, bonus && die === 6 && !next.winner ? state.sixes + 1 : 0);
          state = next;
        }
      }
    }
  }
});
